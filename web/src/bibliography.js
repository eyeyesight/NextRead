export function normalize(value = '') {
  return String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}
export function doi(value) {
  let text = String(value ?? '');
  try { text = decodeURIComponent(text); } catch { /* malformed percent escapes are not identifiers */ }
  let found = text.match(/10\.\d{4,9}\/[^\s<>"#?]+/i)?.[0].replace(/[.,;:]+$/, '');
  if (!found) return null;
  while (found.endsWith(')') && (found.match(/\)/g) || []).length > (found.match(/\(/g) || []).length) found = found.slice(0,-1);
  return found.toLowerCase();
}
// Normalized Indel similarity, as used by RapidFuzz's ratio in the Python app.
export function similarity(a, b) {
  a = normalize(a); b = normalize(b);
  if (a === b) return 1;
  if (!a || !b) return 0;
  const row = new Uint32Array(b.length + 1);
  for (const x of a) {
    let previous = 0;
    for (let j = 1; j <= b.length; j++) {
      const current = row[j];
      row[j] = x === b[j - 1] ? previous + 1 : Math.max(row[j], row[j - 1]);
      previous = current;
    }
  }
  return 2 * row[b.length] / (a.length + b.length);
}
export const yearOf = item => (item.published || item.issued)?.['date-parts']?.[0]?.[0] ?? null;
export const authorsOf = item => (item.author || []).map(a => [a.given, a.family].filter(Boolean).join(' '));
export const seedOf = item => ({ title: item.title?.[0] || '', doi: doi(item.DOI), year: yearOf(item), authors: authorsOf(item) });
export function referencesOf(work) {
  return (work.reference || []).map(item => ({
    raw_reference: item.unstructured || ['author','year','article-title','volume-title','journal-title','volume','first-page','DOI'].map(k => item[k]).filter(Boolean).join(' '),
    title: item['article-title'] || item['volume-title'] || '', doi: doi(item.DOI),
    year: /^\d{4}$/.test(String(item.year)) ? Number(item.year) : null,
    authors: item.author ? [item.author] : [], source_name: item['journal-title'] || '',
    resolution_status: doi(item.DOI) ? 'exact_doi' : 'unresolved',
  }));
}
export function pickSource(title, items) {
  const unique = [...new Map(items.filter(i => doi(i.DOI)).map(i => [doi(i.DOI), i])).values()];
  const scores = unique.map(item => ({ item, score: similarity(title, item.title?.[0]) })).sort((a,b) => b.score - a.score);
  if (!scores.length || scores[0].score < 0.90) throw new Error('沒有找到足夠接近的論文標題，請改輸入 DOI。');
  if (scores[1]?.score >= 0.90 && scores[0].score - scores[1].score < 0.03) throw new Error('有多篇論文符合標題，請輸入原始論文 DOI 以確認身分。');
  return scores[0].item;
}
export function scoreReference(paper, candidate) {
  const title = normalize(candidate.title?.[0]);
  const year = yearOf(candidate);
  const family = normalize(candidate.author?.[0]?.family);
  const phrase = (text, part) => part && ` ${text} `.includes(` ${part} `);
  if (!normalize(paper.title)) {
    const raw = normalize(paper.raw_reference);
    if (title.split(' ').length < 4 && (title.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu) || []).length < 12) return 0;
    const start = raw.indexOf(title);
    if (!phrase(raw, title) || !year || (paper.year && paper.year !== year) || !new RegExp(`\\b${year}[a-z]?\\b`).test(raw.slice(0,start) + raw.slice(start+title.length))) return 0;
    if (family.length < 2 || !phrase(raw.slice(0,start), family)) return 0;
    if (paper.authors?.length && normalize(paper.authors[0]).split(' ').at(-1) !== family) return 0;
    return 0.95 + (phrase(raw, normalize(candidate['container-title']?.[0])) ? 0.05 : 0);
  }
  const y = paper.year && year ? paper.year === year ? 1 : Math.abs(paper.year - year) === 1 ? .5 : 0 : 0;
  const author = paper.authors?.length && family ? similarity(normalize(paper.authors[0]).split(' ').at(-1), family) : 0;
  const source = paper.source_name && candidate['container-title']?.[0] ? similarity(paper.source_name, candidate['container-title'][0]) : 0;
  return .65 * similarity(paper.title, title) + .15 * y + .15 * author + .05 * source;
}
export function applyCandidate(paper, items) {
  const candidates = [...new Map(items.filter(i => doi(i.DOI)).map(i => [doi(i.DOI),i])).values()];
  const sorted = candidates.map(item => ({ item, score: scoreReference(paper,item) })).sort((a,b) => b.score - a.score);
  if (!sorted[0] || sorted[0].score < .72) return;
  if (!paper.title && sorted[1]?.score >= .72 && sorted[0].score - sorted[1].score < .03) return;
  const {item, score} = sorted[0];
  Object.assign(paper, { doi: doi(item.DOI), title: item.title?.[0] || paper.title,
    year: paper.year || yearOf(item), authors: paper.authors?.length ? paper.authors : authorsOf(item),
    source_name: item['container-title']?.[0] || paper.source_name,
    resolution_status: score >= .85 ? 'high_confidence' : 'medium_confidence', resolution_confidence: score,
  });
}
export function titleOnPage(title, page) {
  const target = normalize(title);
  return target.length >= 25 && normalize(page).includes(target);
}
export function numberedReferences(text) {
  const rows = []; let current = [], previous = 0;
  for (const line of text.split('\n')) {
    const match = line.match(/^\s*(?:\[(\d{1,3})\]|(\d{1,3})[.)])\s+[^\d\s]/);
    const number = match ? Number(match[1] || match[2]) : null;
    if (number === 1 && !current.length) { current = [line.trim()]; previous = 1; }
    else if (number != null && current.length && previous < number && number <= previous + 3) {
      rows.push(current.join(' ')); current = [line.trim()]; previous = number;
    } else if (number != null && current.length && number <= previous) break;
    else if (current.length) current.push(line.trim());
  }
  if (current.length) rows.push(current.join(' '));
  return rows;
}
export function pdfReferences(pages, links) {
  let start = -1, offset = 0;
  pages.forEach((page, i) => {
    for (const match of page.matchAll(/^\s*(references|bibliography|works cited|literature cited)\s*$/gim)) {
      start = i; offset = match.index + match[0].length;
    }
  });
  if (start < 0) throw new Error('PDF 找不到 References 標題；請改輸入 DOI，或使用 GROBID 本機版。');
  const raws = numberedReferences([pages[start].slice(offset), ...pages.slice(start+1)].join('\n'));
  if (raws.length < 10) throw new Error('PDF 未辨識出完整的編號式參考文獻區段（至少 10 筆）。請使用 DOI 查詢或 GROBID 本機版。');
  const compact = text => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const assigned = raws.map(() => new Set());
  const candidates = new Set(links.slice(start).flat().map(doi).filter(Boolean));
  for (const id of candidates) {
    const matches = raws.map((raw,i) => compact(raw).includes(compact(id)) ? i : -1).filter(i => i >= 0);
    if (matches.length === 1) assigned[matches[0]].add(id);
  }
  return raws.map((raw, i) => ({ raw_reference: raw, title: '', authors: [],
    doi: assigned[i].size === 1 ? [...assigned[i]][0] : null, resolution_status: assigned[i].size === 1 ? 'exact_doi' : 'unresolved',
  }));
}
