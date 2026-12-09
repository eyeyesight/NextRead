import { ApiClient, ApiError } from './http.js';
import { doi, normalize, seedOf, referencesOf, pickSource, applyCandidate, pdfReferences, titleOnPage } from './bibliography.js';
import { buildGraph, rank, cosine } from './ranking.js';
import { applySjr } from './sjr.js';

async function sourceWork(client, identifier) {
  let id = doi(identifier);
  if (!id) {
    const search = await client.get('crossref', '/works', {'query.title':identifier, rows:5});
    id = doi(pickSource(identifier, search.message?.items || []).DOI);
  }
  return (await client.get('crossref', `/works/${encodeURIComponent(id)}`)).message;
}

async function openalex(client, papers, signal, progress, warn) {
  const get = (entity, id) => client.get('openalex', `/${entity}/${encodeURIComponent(id)}`);
  for (let i = 0; i < papers.length; i++) {
    signal.throwIfAborted();
    const p = papers[i]; if (!p.doi) continue;
    progress(`取得 OpenAlex 指標：${i+1} / ${papers.length}`);
    try {
      const work = await get('works', `https://doi.org/${p.doi}`);
      const source = work.primary_location?.source || {};
      Object.assign(p, {
        openalex_id:work.id, title:work.title || p.title, year:work.publication_year || p.year,
        citation_count:work.cited_by_count, fwci:work.fwci, citation_percentile:work.citation_normalized_percentile?.value,
        referenced_works:work.referenced_works || [], work_type:work.type, is_retracted:work.is_retracted,
        is_open_access:work.open_access?.is_oa, open_access_url:work.open_access?.oa_url,
        primary_topic:work.primary_topic?.display_name, field:work.primary_topic?.field?.display_name,
        source_name:source.display_name || p.source_name, source_issn_l:source.issn_l, source_issns:source.issn || [],
      });
      const authors = work.authorships || [];
      if (authors.length) p.authors = authors.map(a => a.author?.display_name).filter(Boolean);
      const indices = [];
      for (const item of authors) {
        signal.throwIfAborted();
        if (!item.author?.id) continue;
        try {
          const author = await get('authors', item.author.id);
          if (Number.isFinite(author.summary_stats?.h_index)) indices.push(author.summary_stats.h_index);
        } catch (error) { signal.throwIfAborted(); warn(error.message); if (client.blocked.has('openalex')) break; }
      }
      if (indices.length) {
        indices.sort((a,b) => a-b);
        const mid = Math.floor(indices.length/2);
        p.author_h_index_median = indices.length % 2 ? indices[mid] : (indices[mid-1] + indices[mid])/2;
        p.author_h_index_max = indices.at(-1);
      }
      p.author_metadata_coverage = authors.length ? indices.length / authors.length : null;
      if (source.id && !client.blocked.has('openalex')) {
        try {
          const venue = await get('sources', source.id);
          p.source_h_index = venue.summary_stats?.h_index;
          p.source_2yr_mean_citedness = venue.summary_stats?.['2yr_mean_citedness'];
        } catch (error) { signal.throwIfAborted(); warn(error.message); }
      }
    } catch (error) { signal.throwIfAborted(); warn(error.message); }
    if (client.blocked.has('openalex')) break;
  }
}

async function semantic(client, seed, papers, signal, progress, warn) {
  const record = id => client.get('semantic', `/graph/v1/paper/${encodeURIComponent(id)}`, {fields:'title,url,embedding.specter_v2'});
  let source = null;
  if (seed.doi) {
    try { source = await record(`DOI:${seed.doi}`); }
    catch (error) { signal.throwIfAborted(); warn(error.message); }
  }
  const edges = new Map();
  if (source?.paperId) {
    try {
      let offset = 0;
      for (let page = 0; page < 20; page++) {
        const response = await client.get('semantic', `/graph/v1/paper/${encodeURIComponent(source.paperId)}/references`, {fields:'isInfluential,title',limit:1000,offset});
        for (const edge of response.data || []) {
          if (edge.citedPaper?.paperId && typeof edge.isInfluential === 'boolean') edges.set(edge.citedPaper.paperId,edge.isInfluential);
        }
        if (response.next == null || response.next <= offset) break;
        offset = response.next;
        if (page === 19) warn('Semantic Scholar 引用關係超出查詢上限，僅使用已確認的引用關係。');
      }
    } catch (error) { signal.throwIfAborted(); warn(error.message); }
  }
  if (!source?.embedding?.vector) warn('原始論文缺少可用的 SPECTER2 向量；語意相似度不計分。');
  if (!source?.paperId) warn('Semantic Scholar 尚未確認原始論文；具影響力引用不計分。');
  for (let i = 0; i < papers.length; i++) {
    signal.throwIfAborted();
    if (client.blocked.has('semantic')) break;
    const p = papers[i]; if (!p.doi) continue;
    progress(`取得 Semantic Scholar 資料：${i+1} / ${papers.length}（逐筆查詢）`);
    try {
      const item = await record(`DOI:${p.doi}`);
      p.semantic_scholar_id = item.paperId;
      p.semantic_similarity = cosine(source?.embedding?.vector,item.embedding?.vector);
      p.is_influential_citation = edges.get(item.paperId) ?? null;
      p.title ||= item.title;
    } catch (error) { signal.throwIfAborted(); warn(error.message); }
  }
}

export async function analyze({ identifier, pdfFile, keys, enabled, sjr, signal, progress = () => {}, client: suppliedClient, readPdf: suppliedReader }) {
  const client = suppliedClient || new ApiClient(keys, signal);
  const warnings = new Set();
  const warn = message => warnings.add(message);
  let pdf = null, work = null, seed = {title:'',doi:null,authors:[]};
  let papers = [], referenceSource = 'crossref', pdfPapers = null;
  const states = {crossref:'未啟用',openalex:'未啟用',semantic:'未啟用'};
  try {
    signal.throwIfAborted();
    if (!identifier.trim() && !pdfFile) throw new Error('請輸入 DOI／標題，或選擇 PDF。');
    if (pdfFile) {
      const reader = suppliedReader || (await import('./pdf.js')).readPdf;
      pdf = await reader(pdfFile, signal, progress);
    }
    if (identifier.trim()) {
      progress('正在 Crossref 核對原始論文');
      try { work = await sourceWork(client, identifier.trim()); }
      catch (error) {
        signal.throwIfAborted();
        // Identity ambiguity is never silently bypassed by selecting a PDF.
        if (!pdf || !(error instanceof ApiError)) throw error;
        warn(error.message); warn('Crossref 無法確認原始論文，本次僅使用 PDF 參考文獻。');
      }
    } else if (pdf) {
      const candidates = [...new Set([...(pdf.links[0] || []).map(doi), ...(pdf.pages[0].match(/10\.\d{4,9}\/[^\s<>"#?]+/gi) || []).map(doi)].filter(Boolean))];
      for (const candidate of candidates.slice(0,10)) {
        signal.throwIfAborted();
        try {
          const found = await sourceWork(client,candidate);
          if (titleOnPage(found.title?.[0],pdf.pages[0])) { work = found; break; }
        } catch (error) { signal.throwIfAborted(); if (client.blocked.has('crossref')) { warn(error.message); break; } }
      }
      if (!work) warn('無法從 PDF 確認原始論文 DOI；可補填 DOI 再分析。語意相似度與原始論文的引用影響力可能無法取得。');
    }
    if (work) {
      seed = seedOf(work); papers = referencesOf(work);
      if (pdf && !titleOnPage(seed.title,pdf.pages[0])) throw new Error('無法確認 PDF 與輸入論文一致。請核對 DOI 或移除 PDF，避免混用不同論文。');
    }
    if (pdf) {
      try { pdfPapers = pdfReferences(pdf.pages,pdf.links); }
      catch (error) { if (!papers.length) throw error; warn(error.message); }
      if (!papers.length && pdfPapers?.length) { papers = pdfPapers; referenceSource = 'numbered_pdf_text'; }
    }
    if (!papers.length) throw new Error('Crossref 沒有可用參考文獻清單。請選擇原文 PDF，或使用 GROBID 本機版抽取。');
    if (papers.length > 300) throw new Error(`這份清單有 ${papers.length} 筆參考文獻，超過網頁版的 300 筆上限，請使用本機版。`);
    if (referenceSource === 'crossref') warn('參考文獻來自出版者提交給 Crossref 的清單，可能缺漏；尚未與 PDF 完整核對。');
    else warn('參考文獻來自基本 PDF 文字解析，僅支援部分編號格式，請與原文核對。');
    if (enabled.crossref) {
      let failures = 0;
      for (let i = 0; i < papers.length; i++) {
        signal.throwIfAborted();
        const p = papers[i]; if (p.doi) continue;
        progress(`辨識參考文獻：${i+1} / ${papers.length}`);
        const query = p.raw_reference || [p.title,p.source_name,p.year].filter(Boolean).join(' ');
        if (!query.trim()) continue;
        try {
          const response = await client.get('crossref','/works',{'query.bibliographic':query,rows:5});
          applyCandidate(p,response.message?.items || []);
        } catch (error) { signal.throwIfAborted(); failures++; warn(error.message); if (client.blocked.has('crossref')) break; }
      }
      states.crossref = failures ? '部分查詢失敗' : '已完成辨識';
    }
    if (enabled.openalex) {
      await openalex(client,papers,signal,progress,warn);
      const count = papers.filter(p => p.openalex_id).length;
      states.openalex = `${count} / ${papers.length} 筆取得資料${client.blocked.has('openalex') ? '（查詢中止）' : ''}`;
    }
    if (enabled.semantic) {
      await semantic(client,seed,papers,signal,progress,warn);
      const count = papers.filter(p => p.semantic_scholar_id).length;
      states.semantic = `${count} / ${papers.length} 筆取得資料${client.blocked.has('semantic') ? '（查詢中止）' : ''}`;
    }
    signal.throwIfAborted();
    progress('正在計算引用網路與閱讀順序');
    buildGraph(papers); rank(papers); applySjr(papers,sjr);
    if (!sjr) warn('未載入 SJR CSV，期刊分區不顯示；不影響其他已取得指標。');
    const comparison = pdfPapers && work ? (() => {
      const pdfDois = new Set(pdfPapers.map(p => p.doi).filter(Boolean));
      const crossrefDois = new Set(referencesOf(work).map(p => p.doi).filter(Boolean));
      return { pdf_dois:pdfDois.size, crossref_dois:crossrefDois.size, shared_dois:[...pdfDois].filter(id => crossrefDois.has(id)).length };
    })() : null;
    return { seed, references:papers, warnings:[...warnings], provider_states:states,
      stats:{ reference_source:referenceSource, references_extracted:papers.length, references_resolved:papers.filter(p => p.doi).length, sjr_year:sjr?.year || null, pdf_comparison:comparison },
    };
  } finally { client.clear(); }
}
