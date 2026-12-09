import Papa from 'papaparse';
const titleKey = value => String(value || '').normalize('NFKD').replace(/[^\x00-\x7F]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const issnKey = value => String(value || '').toUpperCase().replace(/[^0-9X]/g, '');
export function parseSjr(text, filename) {
  const parsed = Papa.parse(text.replace(/^\uFEFF/, ''), { header:true, delimiter:';', skipEmptyLines:'greedy' });
  const fields = parsed.meta.fields || [];
  if (!['Title','Issn','SJR','SJR Best Quartile'].every(field => fields.includes(field)) || parsed.errors.length) throw new Error('SJR 檔案格式不符，請選擇 SCImago 官方分號分隔 CSV。');
  const year = Number(fields.join(' ').match(/Total Docs\. \((20\d{2})\)/)?.[1] || filename.match(/(?:19|20)\d{2}/)?.[0]);
  if (!year) throw new Error('無法確認 SJR 年份，請保留下載檔名中的年份。');
  const byTitle = new Map(), byIssn = new Map();
  for (const row of parsed.data) {
    if (!row.Title?.trim()) continue;
    byTitle.set(titleKey(row.Title), row);
    for (const issn of (row.Issn || '').split(',')) if (issnKey(issn)) byIssn.set(issnKey(issn), row);
  }
  if (!byTitle.size) throw new Error('SJR 檔案沒有期刊資料。');
  return { year, byTitle, byIssn };
}
export function applySjr(papers, sjr) {
  if (!sjr) return;
  for (const p of papers) {
    let row = [p.source_issn_l, ...(p.source_issns || [])].map(id => sjr.byIssn.get(issnKey(id))).find(Boolean);
    const method = row ? 'issn' : 'title';
    row ||= sjr.byTitle.get(titleKey(p.source_name));
    if (!row) continue;
    const value = Number(String(row.SJR || '').replace(',', '.'));
    Object.assign(p, { sjr_score: row.SJR && Number.isFinite(value) ? value : null,
      sjr_quartile: /^Q[1-4]$/.test(row['SJR Best Quartile']) ? row['SJR Best Quartile'] : null,
      sjr_year: sjr.year, sjr_categories: row.Categories, sjr_match_method: method });
  }
}
