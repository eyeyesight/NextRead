// Same six dimensions and missing-evidence rules as core/ranking.py.
export const WEIGHTS = {
  field_impact: 0.30, local_network: 0.25, semantic_relevance: 0.25,
  influential_citation: 0.10, author_impact: 0.06, source_impact: 0.04,
};
const present = value => typeof value === 'number' && Number.isFinite(value);
const clamp = value => Math.max(0, Math.min(1, value));
const mean = (...values) => {
  const items = values.filter(present);
  return items.length ? items.reduce((a, b) => a + b, 0) / items.length : null;
};
const log = value => Math.log1p(Math.max(0, value));

export function percentiles(values, transform = value => value) {
  const sorted = values.filter(present).map(transform).sort((a, b) => a - b);
  return values.map(value => {
    if (!present(value)) return null;
    if (sorted[0] === sorted.at(-1)) return 0.5;
    const v = transform(value);
    const lower = sorted.filter(item => item < v).length;
    const equal = sorted.filter(item => item === v).length;
    return (lower + (equal - 1) / 2) / (sorted.length - 1);
  });
}

export function buildGraph(papers) {
  const nodes = new Map(papers.filter(p => p.openalex_id).map(p => [p.openalex_id, p]));
  const ids = [...nodes.keys()];
  if (!ids.length) return;
  const edges = ids.map(id => [...new Set(nodes.get(id).referenced_works || [])].filter(to => nodes.has(to)));
  const index = new Map(ids.map((id, i) => [id, i]));
  const incoming = ids.map(() => 0);
  edges.forEach(targets => targets.forEach(id => incoming[index.get(id)]++));
  const n = ids.length;
  let ranks = ids.map(() => 1 / n);
  for (let step = 0; step < 100; step++) {
    const dangling = ranks.reduce((sum, rank, i) => sum + (edges[i].length ? 0 : rank), 0);
    const next = ids.map(() => (1 - 0.85) / n + 0.85 * dangling / n);
    edges.forEach((targets, i) => targets.forEach(id => { next[index.get(id)] += 0.85 * ranks[i] / targets.length; }));
    const error = next.reduce((sum, rank, i) => sum + Math.abs(rank - ranks[i]), 0);
    ranks = next;
    if (error < n * 1e-6) break;
    if (step === 99) throw new Error('引用網路尚未收斂，請改用本機版分析此清單。');
  }
  for (const p of papers) {
    if (!p.openalex_id) continue;
    const i = index.get(p.openalex_id);
    p.local_pagerank = ranks[i];
    p.local_in_degree = incoming[i];
    p.local_connectivity = incoming[i] + edges[i].length;
  }
}

export function rank(papers) {
  const pct = (field, transform) => percentiles(papers.map(p => p[field]), transform);
  const fwci = pct('fwci', log), cites = pct('citation_count', log);
  const incoming = pct('local_in_degree', log), pageRank = pct('local_pagerank'), connections = pct('local_connectivity', log);
  const median = pct('author_h_index_median', log), maximum = pct('author_h_index_max', log);
  const sourceH = pct('source_h_index', log), sourceMean = pct('source_2yr_mean_citedness', log);
  papers.forEach((p, i) => {
    p.field_impact_score = present(p.citation_percentile) ? clamp(p.citation_percentile) : fwci[i] ?? cites[i];
    p.local_network_score = mean(incoming[i], pageRank[i], connections[i]);
    p.semantic_relevance_score = present(p.semantic_similarity) ? clamp((p.semantic_similarity + 1) / 2) : null;
    p.influential_citation_score = typeof p.is_influential_citation === 'boolean' ? Number(p.is_influential_citation) : null;
    p.author_impact_score = median[i] != null && maximum[i] != null ? 0.6097 * median[i] + 0.3903 * maximum[i] : null;
    p.source_impact_score = mean(sourceH[i], sourceMean[i]);
    let sum = 0, weight = 0;
    for (const [dimension, w] of Object.entries(WEIGHTS)) {
      if (present(p[`${dimension}_score`])) { sum += w * p[`${dimension}_score`]; weight += w; }
    }
    p.priority_score = weight ? Math.round(1000 * sum / weight) / 10 : null;
    p.evidence_coverage = Math.round(weight * 1000) / 10;
  });
  return papers.sort((a, b) => (b.priority_score ?? -1) - (a.priority_score ?? -1));
}

export function cosine(left, right) {
  if (!left?.length || left.length !== right?.length || !left.every(present) || !right.every(present)) return null;
  const a = Math.hypot(...left), b = Math.hypot(...right);
  return a && b ? left.reduce((sum, v, i) => sum + v * right[i], 0) / a / b : null;
}
