import React, { useEffect, useRef, useState } from 'react';
import { analyze } from './analysis.js';
import { parseSjr } from './sjr.js';
import { csv, download, safeLink } from './export.js';
import { Button, Icon, ReadingIllustration } from './ui.jsx';

const REPO = 'https://github.com/eyeyesight/NextRead';
const LOCAL_GUIDE = `${REPO}#grobid-local`;
const number = (value, digits = 1) => value == null ? '—' : Number(value).toLocaleString('zh-TW', {maximumFractionDigits:digits});
const DIMENSIONS = [
  ['field_impact_score','領域影響力',30], ['local_network_score','清單內引用網路',25],
  ['semantic_relevance_score','語意相關性',25], ['influential_citation_score','具影響力引用',10],
  ['author_impact_score','作者指標',6], ['source_impact_score','發表來源指標',4],
];

function KeyInput({ service, label, value, onChange, help }) {
  const [visible,setVisible] = useState(false);
  return <div className="key-input">
    <label htmlFor={`${service}-key`}>{label} API Key <span className="optional">選填</span></label>
    <div className="input-action">
      <input id={`${service}-key`} name={`${service}-key`} type={visible ? 'text' : 'password'} autoComplete="off" spellCheck={false} value={value} onChange={e => onChange(e.target.value)} placeholder="貼上你自己的 Key…" maxLength={500} />
      <button type="button" className="text-button" aria-label={`${visible ? '隱藏' : '顯示'} ${label} Key`} aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? '隱藏' : '顯示'}</button>
    </div>
    <a href={help} target="_blank" rel="noreferrer">取得 {label} Key ↗</a>
  </div>;
}

function PaperDetail({ paper }) {
  const link = safeLink(paper.open_access_url);
  return <div className="paper-detail">
    <p>{paper.authors?.join('、') || '作者資料未提供'}</p>
    <dl>
      <div><dt>引用次數</dt><dd>{number(paper.citation_count,0)}</dd></div>
      <div><dt>FWCI</dt><dd>{number(paper.fwci,2)}</dd></div>
      <div><dt>Local PageRank</dt><dd>{number(paper.local_pagerank,5)}</dd></div>
      <div><dt>清單內被引次數</dt><dd>{number(paper.local_in_degree,0)}</dd></div>
      <div><dt>語意相似度</dt><dd>{number(paper.semantic_similarity,3)}</dd></div>
      <div><dt>具影響力引用</dt><dd>{paper.is_influential_citation == null ? '未取得' : paper.is_influential_citation ? '是' : '否'}</dd></div>
      <div><dt>作者 h-index 中位數</dt><dd>{number(paper.author_h_index_median)}</dd></div>
      <div><dt>作者 h-index 最高值</dt><dd>{number(paper.author_h_index_max,0)}</dd></div>
    </dl>
    <div className="dimensions">{DIMENSIONS.map(([field,label,weight]) => <div key={field}><span>{label} · {weight}%</span><strong>{paper[field] == null ? '缺少資料' : number(paper[field] * 100)}</strong></div>)}</div>
    {paper.raw_reference && <p className="raw-reference">原始書目：{paper.raw_reference}</p>}
    <p className="small">辨識：{({exact_doi:'DOI',high_confidence:'高信心書目比對',medium_confidence:'中信心書目比對',unresolved:'尚未確認'})[paper.resolution_status] || '尚未確認'}{paper.primary_topic ? ` · 主題：${paper.primary_topic}` : ''}</p>
    {paper.is_retracted && <p className="error">此文獻被標示為已撤稿，閱讀與引用前請核對。</p>}
    <div className="paper-links">{paper.doi && <a href={`https://doi.org/${encodeURIComponent(paper.doi)}`} target="_blank" rel="noreferrer">開啟 DOI ↗</a>}{link && <a href={link} target="_blank" rel="noreferrer">開放取用全文 ↗</a>}</div>
  </div>;
}

function Results({result}) {
  const [page,setPage] = useState(0);
  const [search,setSearch] = useState('');
  const [minimum,setMinimum] = useState(0);
  const [sort,setSort] = useState('priority_score');
  const papers = result.references.filter(p => `${p.title || ''} ${p.raw_reference || ''} ${p.doi || ''} ${(p.authors || []).join(' ')}`.toLowerCase().includes(search.toLowerCase()) && (p.evidence_coverage || 0) >= minimum)
    .sort((a,b) => (b[sort] ?? -1) - (a[sort] ?? -1));
  const pageCount = Math.max(1, Math.ceil(papers.length / 25));
  const currentPage = Math.min(page, pageCount - 1);
  const visiblePapers = papers.slice(currentPage * 25, (currentPage + 1) * 25);
  const scored = result.references.filter(p => p.priority_score != null);
  return <section className="results" aria-labelledby="results-heading">
    <div className="section-heading"><div><span className="eyebrow">YOUR READING LIST</span><h2 id="results-heading">{scored.length ? '參考文獻閱讀順序' : '參考文獻清單'}</h2></div><div className="exports">
      <button className="secondary" onClick={() => download(csv(result.references),'nextread.csv','text/csv;charset=utf-8')}>下載 CSV</button>
      <button className="secondary" onClick={() => download(JSON.stringify(result,null,2),'nextread.json','application/json')}>下載 JSON</button>
    </div></div>
    <div className="source-paper"><span>原始論文</span><h3>{result.seed.title || '尚未確認論文身分'}</h3><p>{result.seed.year || '年份未提供'}{result.seed.doi ? ` · ${result.seed.doi}` : ''}</p></div>
    <div className="stats"><div><strong>{result.references.length}</strong><span>參考文獻</span></div><div><strong>{result.stats.references_resolved}</strong><span>已確認 DOI</span></div><div><strong>{scored.length}</strong><span>可計算閱讀分數</span></div><div><strong>{number(result.references.reduce((s,p) => s+(p.evidence_coverage || 0),0)/result.references.length,0)}%</strong><span>平均證據涵蓋率</span></div></div>
    {!scored.length && <p className="notice">目前缺少足夠的學術指標，尚無法建議閱讀順序。你仍可檢視、匯出清單，或設定自己的 API Key 後重新分析。</p>}
    <details className="warnings"><summary>資料來源與限制（{result.warnings.length}）</summary><ul>{result.warnings.map((warning,i) => <li key={i}>{warning}</li>)}</ul>
      {result.stats.pdf_comparison && <p>PDF DOI 局部比對：{result.stats.pdf_comparison.pdf_dois} 筆 PDF DOI，{result.stats.pdf_comparison.crossref_dois} 筆 Crossref DOI，重疊 {result.stats.pdf_comparison.shared_dois} 筆；不代表清單完整一致。</p>}
      <p className="small">Crossref：{result.provider_states.crossref} · OpenAlex：{result.provider_states.openalex} · Semantic Scholar：{result.provider_states.semantic}</p>
    </details>
    <div className="filters"><label>搜尋清單<input type="search" value={search} name="reference-search" autoComplete="off" onChange={e=>{setSearch(e.target.value);setPage(0);}} placeholder="標題、作者或 DOI…" /></label>
      <label>排序<select value={sort} name="sort" onChange={e=>{setSort(e.target.value);setPage(0);}}><option value="priority_score">閱讀優先分數</option><option value="year">發表年份</option><option value="citation_count">引用次數</option><option value="evidence_coverage">證據涵蓋率</option></select></label>
      <label>最低證據涵蓋率<select value={minimum} name="coverage" onChange={e=>{setMinimum(Number(e.target.value));setPage(0);}}><option value="0">不限</option><option value="25">25%</option><option value="50">50%</option><option value="75">75%</option></select></label></div>
    <p className="small">顯示 {papers.length} / {result.references.length} 筆。匯出包含完整清單；展開標題可查看推薦依據。</p>
    <div className="table-scroll" role="region" aria-label="參考文獻列表，可水平捲動" tabIndex={0}><table><caption className="sr-only">參考文獻閱讀順序與證據涵蓋率</caption><thead><tr><th scope="col">文獻</th><th scope="col" aria-sort={sort === "year" ? "descending" : "none"}>年份</th><th scope="col" aria-sort={sort === "priority_score" ? "descending" : "none"}>閱讀分數</th><th scope="col" aria-sort={sort === "evidence_coverage" ? "descending" : "none"}>證據涵蓋</th><th scope="col">SJR</th></tr></thead><tbody>
      {visiblePapers.map((p,i) => <tr key={`${p.doi || p.raw_reference}-${i}`}><td><details><summary>{p.title || p.raw_reference || '未取得標題'}</summary><span className="venue">{p.source_name || '來源未提供'}</span><PaperDetail paper={p}/></details></td><td>{p.year || '—'}</td><td><span className="score">{number(p.priority_score)}</span></td><td>{number(p.evidence_coverage)}%</td><td>{p.sjr_quartile || '—'}{p.sjr_year && <small>{p.sjr_year}</small>}</td></tr>)}
    </tbody></table></div>
    {papers.length > 25 && <nav className="pagination" aria-label="文獻清單分頁"><Button disabled={currentPage === 0} onClick={()=>setPage(currentPage-1)}>上一頁</Button><span aria-live="polite">第 {currentPage+1} / {pageCount} 頁</span><Button disabled={currentPage+1 === pageCount} onClick={()=>setPage(currentPage+1)}>下一頁</Button></nav>}
    {!papers.length && <p className="empty">沒有符合篩選條件的文獻，請調整搜尋或涵蓋率。</p>}
    <p className="small">Reading Priority 僅用於比較這份清單，並非通用的學術品質分數。缺少資料的維度不計分，請搭配 Evidence Coverage 解讀。</p>
  </section>;
}

export default function App() {
  const [section,setSection] = useState(() => window.location.hash || '#analyze');
  useEffect(() => {
    const update = () => {
      setSection(window.location.hash || '#analyze');
      if (window.location.hash === '#services' && servicesPanel.current) servicesPanel.current.open = true;
    };
    update();
    window.addEventListener('hashchange',update);
    return () => window.removeEventListener('hashchange',update);
  }, []);
  const [dark,setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#131b17' : '#edf1ed');
  }, [dark]);
  const [identifier,setIdentifier] = useState('');
  const [pdfFile,setPdfFile] = useState(null);
  const [keys,setKeys] = useState({openalex:'',semantic:''});
  const [enabled,setEnabled] = useState({crossref:true,openalex:true,semantic:true});
  const [sjr,setSjr] = useState(null);
  const [loadingSjr,setLoadingSjr] = useState(false);
  const [busy,setBusy] = useState(false);
  const [progress,setProgress] = useState('');
  const [error,setError] = useState('');
  const [result,setResult] = useState(null);
  const controller = useRef(null);
  const resultRegion = useRef(null), errorRegion = useRef(null);
  useEffect(() => { if (result) resultRegion.current?.focus(); }, [result]);
  useEffect(() => { if (error) errorRegion.current?.focus(); }, [error]);
  const pdfInput = useRef(null), sjrInput = useRef(null), servicesPanel = useRef(null);
  const resetResult = () => {setResult(null); setError(''); setProgress('');};

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    resetResult(); setBusy(true);
    const abort = new AbortController(); controller.current = abort;
    try {
      const value = await analyze({identifier,pdfFile,keys:{openalex:keys.openalex.trim(),semantic:keys.semantic.trim()},enabled,sjr,signal:abort.signal,progress:setProgress});
      setResult(value); setProgress('分析完成');
    } catch (failure) {
      setError(abort.signal.aborted ? '已取消分析，沒有儲存本次結果。' : safeError(failure,keys));
      setProgress('');
    } finally {setBusy(false); controller.current = null;}
  }
  async function loadSjr(file) {
    resetResult(); setSjr(null); if (!file) return;
    if (file.size > 30 * 1024 * 1024) {setError('SJR CSV 上限為 30 MB。'); return;}
    setLoadingSjr(true);
    try { setSjr(parseSjr(await file.text(),file.name)); }
    catch (failure) {setError(failure.message); if(sjrInput.current) sjrInput.current.value='';}
    finally {setLoadingSjr(false);}
  }
  return <div className="app-shell">
    <a className="skip" href="#analyze">跳至分析表單</a>
    <aside className="sidebar" aria-label="工作區導覽">
      <a className="brand" href="#top" translate="no"><span className="brand-mark"><Icon name="book"/></span><span>NextRead<small>READING WORKSPACE</small></span></a>
      <span className="nav-label mono">WORKSPACE</span>
      <nav><a href="#analyze" aria-current={section === "#analyze" || section === "#top" ? "location" : undefined}><Icon name="search"/><span>論文分析<small>從 DOI 或 PDF 開始</small></span></a><a href="#reading-list" aria-current={section === "#reading-list" ? "location" : undefined}><Icon name="list"/><span>閱讀清單<small>{result ? `${result.references.length} 筆參考文獻` : '排序、篩選與匯出'}</small></span></a><a href="#services" aria-current={section === "#services" ? "location" : undefined} onClick={()=>{if(servicesPanel.current) servicesPanel.current.open=true;}}><Icon name="settings"/><span>資料服務<small>個人 API Key 與來源</small></span></a></nav>
      <div className="sidebar-bottom"><a href={LOCAL_GUIDE} target="_blank" rel="noreferrer"><Icon name="external"/><span>GROBID 本機版<small>查看安裝指引</small></span></a><div className="session-note"><span className="status-dot"/>目前瀏覽器工作階段<p>免登入。Key 只留在頁面記憶體，重新整理即清除。</p></div></div>
    </aside>
    <div className="app-content">
      <header className="topbar"><div><span className="mono">NEXTREAD / WEB</span><strong>研究閱讀工作區</strong></div><nav aria-label="網站操作"><span className="top-status"><span className="status-dot"/>瀏覽器直接執行</span><Button onClick={()=>setDark(!dark)} aria-label={dark ? '切換淺色模式' : '切換深色模式'}><Icon name={dark ? 'sun' : 'moon'}/><span>{dark ? '淺色' : '深色'}</span></Button><a className="secondary" href={REPO} target="_blank" rel="noreferrer"><Icon name="external"/>GitHub</a></nav></header>
      <main id="top">
        <div className="workspace-heading"><div><span className="eyebrow">RESEARCH / NEXTREAD</span><p>文獻探索</p></div><span className="workspace-limit"><strong>300</strong> 每次最多參考文獻數</span></div>
        <section className="intro"><div className="intro-copy"><span className="eyebrow accent">FOLLOW THE REFERENCES</span><h1>從一篇論文，<br/>找到下一篇。</h1><p>把參考文獻整理成有依據的閱讀順序。<br className="desktop-break"/>看見研究之間的關係，決定下一步讀什麼。</p><a className="intro-link" href="#analyze">開始探索文獻 <Icon name="arrow"/></a><div className="hero-notes"><span><Icon name="shield"/>PDF 留在瀏覽器</span><span><Icon name="settings"/>自備個人 Key</span></div></div><ReadingIllustration/></section>
        <ol className="workflow" aria-label="分析流程"><li><span>01</span><div><strong>選擇論文</strong><small>輸入 DOI、標題或選擇 PDF</small></div></li><li><span>02</span><div><strong>整合證據</strong><small>取得指標與文獻引用關係</small></div></li><li><span>03</span><div><strong>安排閱讀</strong><small>查看推薦依據，匯出清單</small></div></li></ol>
        <form id="analyze" onSubmit={submit}>
          <fieldset disabled={busy || loadingSjr} className="workspace"><legend className="sr-only">論文與資料服務設定</legend>
            <section className="panel paper-input"><div className="panel-heading"><div><span className="eyebrow">PAPER INPUT</span><h2>從你的論文開始</h2></div><Icon name="file"/></div><p className="panel-description">輸入一篇論文，探索它所引用的研究。</p>
              <label htmlFor="identifier">論文 DOI 或完整標題</label><input id="identifier" name="identifier" autoComplete="off" spellCheck={false} value={identifier} maxLength={1000} onChange={e=>{setIdentifier(e.target.value);resetResult();}} placeholder="例如 10.1038/nature12373…" />
              <button type="button" className="example text-button" onClick={()=>{setIdentifier('10.1038/nature12373');setPdfFile(null);if(pdfInput.current)pdfInput.current.value='';resetResult();}}>沒有論文在手邊？填入範例 DOI <Icon name="arrow"/></button>
              <div className="file-field"><div className="file-heading"><Icon name="file"/><label htmlFor="pdf">原文 PDF <span className="optional">選填</span></label></div><p>沒有 DOI 時可直接選擇 PDF；有 DOI 時可局部比對清單。</p><input ref={pdfInput} id="pdf" name="pdf" type="file" accept="application/pdf,.pdf" onChange={e=>{setPdfFile(e.target.files[0] || null);resetResult();}}/><span className="small">文字型 PDF · 最多 20 MB、150 頁</span>{pdfFile && <button type="button" className="text-button" onClick={()=>{setPdfFile(null);pdfInput.current.value='';resetResult();}}>移除 PDF</button>}</div>
              <div className="method-note"><Icon name="shield"/><p>PDF 在瀏覽器解析，不會上傳。書目查詢會送至對應資料服務。</p></div>
              <div className="submit-row"><div><strong>{busy ? '正在整理文獻' : identifier.trim() || pdfFile ? '已準備開始' : '等待原始論文'}</strong><span>{busy ? '較長清單可能需要數分鐘' : '可先使用公開額度，亦可設定自己的 Key'}</span></div><Button type="submit" variant="primary">{busy ? '分析中…' : '開始分析'}<Icon name="arrow"/></Button></div>
              {error && <div ref={errorRegion} tabIndex={-1} role="alert" className="error-box">{error}</div>}
            </section>
            <aside className="evidence-notes" id="method"><div className="evidence-heading"><span className="eyebrow">READING SIGNALS</span><h2>六種線索，<br/>一起衡量閱讀順序。</h2><p>不只看引用次數，也看文獻與你的研究有多相關。</p></div><dl>{DIMENSIONS.map(([,label,weight])=><div key={label}><dt>{label}</dt><dd>{weight}<span>%</span></dd></div>)}</dl><p className="evidence-footnote">缺少資料的維度不計分。請同時參考「證據涵蓋率」，判斷推薦依據是否充足。</p><a href={`${REPO}#scoring-methodology`} target="_blank" rel="noreferrer">了解計分方式 <Icon name="external"/></a></aside>
            <details ref={servicesPanel} className="panel services" id="services"><summary><span className="summary-title"><Icon name="settings"/><span>資料服務與 API Key<small>Crossref · OpenAlex · Semantic Scholar</small></span></span><span className="summary-hint">個人設定</span></summary><div className="services-body"><p className="panel-description">可先嘗試公開額度。若遇到授權或額度限制，請填入自己的 Key；只會傳給對應服務。</p><div className="service-grid">
              <div className="service"><label className="check"><input name="crossref" type="checkbox" checked={enabled.crossref} onChange={e=>{setEnabled({...enabled,crossref:e.target.checked});resetResult();}}/><strong>Crossref</strong><span>書目辨識</span></label><p className="small">不需 Key。此選項控制逐筆辨識；DOI／標題搜尋仍會使用 Crossref。</p><span className="service-note">出版者提交的參考文獻清單</span></div>
              {[['openalex','OpenAlex','學術指標與引用網路','https://openalex.org/settings/api'],['semantic','Semantic Scholar','語意相似度與引用影響力','https://www.semanticscholar.org/product/api#api-key']].map(([service,label,description,help])=><div className="service" key={service}><label className="check"><input name={service} type="checkbox" checked={enabled[service]} onChange={e=>{setEnabled({...enabled,[service]:e.target.checked});resetResult();}}/><strong>{label}</strong></label><p className="small">{description}</p><KeyInput service={service} label={label} value={keys[service]} help={help} onChange={value=>{setKeys({...keys,[service]:value});resetResult();}}/></div>)}
              </div><div className="key-policy"><p><Icon name="shield"/>Key 只留在目前頁面記憶體。不寫入 GitHub、網址或匯出檔，重新整理即清除。</p><button type="button" className="text-button" onClick={()=>setKeys({openalex:'',semantic:''})} disabled={!keys.openalex && !keys.semantic}>清除所有 Key</button></div></div></details>
            <details className="panel additional"><summary><span className="summary-title"><Icon name="book"/><span>SJR 期刊資料<small>載入自己的 SCImago CSV，補充期刊分區</small></span></span><span className="summary-hint">選填</span></summary><div className="additional-body"><p>CSV 僅在瀏覽器比對，不會上傳。沒有資料時仍可分析，期刊分區顯示為「—」。</p><label htmlFor="sjr">SCImago CSV（檔名保留年份）</label><input ref={sjrInput} id="sjr" name="sjr" type="file" accept=".csv,text/csv" onChange={e=>loadSjr(e.target.files[0])}/>{sjr && <p className="success">已載入 SJR {sjr.year} · {sjr.byTitle.size.toLocaleString()} 本期刊 <button className="text-button" type="button" onClick={()=>{setSjr(null);sjrInput.current.value='';resetResult();}}>移除</button></p>}<a href="https://www.scimagojr.com/journalrank.php" target="_blank" rel="noreferrer">前往 SCImago 下載 ↗</a></div></details>
          </fieldset>
        </form>
        {(busy || progress) && <div className="progress" role="status" aria-live="polite"><span>{progress || '準備分析…'}</span>{busy && <><progress aria-label="分析進行中"/><Button onClick={()=>controller.current?.abort()}>取消分析</Button></>}</div>}
        {loadingSjr && <p role="status">正在讀取 SJR CSV…</p>}
        <div id="reading-list" ref={resultRegion} tabIndex={-1}>{result ? <Results result={result}/> : <section className="empty-results"><div><span className="eyebrow">YOUR READING LIST</span><h2>閱讀清單</h2></div><div className="empty-message"><Icon name="list"/><div><h3>{busy ? '正在整理你的研究線索…' : '下一篇，從這裡開始。'}</h3><p>{busy ? '完成後會顯示文獻、分數與推薦依據。' : '分析完成後，這裡會顯示參考文獻與閱讀順序。'}</p></div></div></section>}</div>
        <section className="local-banner"><Icon name="book"/><div><span className="eyebrow">NEED MORE FROM YOUR PDF?</span><h2>複雜 PDF，交給 GROBID 本機版。</h2><p>基本解析適用於部分編號式清單。需要更完整的抽取時，依指引安裝 Python 與 Docker。</p></div><a className="secondary" href={LOCAL_GUIDE} target="_blank" rel="noreferrer">本機安裝指引 <Icon name="external"/></a></section>
      </main><footer><span translate="no">NextRead <span className="footer-divider">/</span> 開放原始碼研究工具</span><a href={`${REPO}/blob/main/docs/online-deployment.md`} target="_blank" rel="noreferrer">版本差異與資料處理 ↗</a><p>重新整理會清除 Key、檔案選擇與分析結果，離開前請先下載需要的清單。</p></footer>
    </div>
  </div>;
}

function safeError(error, keys) {
  let message = error instanceof Error ? error.message : '分析失敗，請重試。';
  for (const key of Object.values(keys).filter(Boolean)) message = message.replaceAll(key,'[已隱藏]');
  return message;
}
