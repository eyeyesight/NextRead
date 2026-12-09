export const EXPORT_COLUMNS = ['title','doi','year','authors','source_name','priority_score','evidence_coverage','citation_count','fwci','local_pagerank','local_in_degree','semantic_similarity','is_influential_citation','author_h_index_median','author_h_index_max','source_h_index','sjr_quartile','sjr_year','resolution_status','raw_reference'];
export function csv(papers) {
  const cell = value => {
    let text = Array.isArray(value) ? value.join('; ') : String(value ?? '');
    if (/^[\s\u0000-\u001f]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"','""') + '"';
  };
  return '\uFEFF' + [EXPORT_COLUMNS.map(cell).join(','), ...papers.map(p => EXPORT_COLUMNS.map(key => cell(p[key])).join(','))].join('\r\n');
}
export function download(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename;
  anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function safeLink(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : null; }
  catch { return null; }
}
