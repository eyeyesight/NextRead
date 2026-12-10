// Only completed analysis data is retained. Form state, keys and files never enter storage.
const STORAGE_KEY = 'nextread.analysis.v1';
const strings = 'title doi raw_reference source_name resolution_status openalex_id work_type open_access_url primary_topic field source_issn_l semantic_scholar_id sjr_quartile sjr_categories sjr_match_method'.split(' ');
const numbers = 'resolution_confidence year citation_count fwci citation_percentile author_h_index_median author_h_index_max author_metadata_coverage source_h_index source_2yr_mean_citedness semantic_similarity local_pagerank local_in_degree local_connectivity field_impact_score local_network_score semantic_relevance_score influential_citation_score author_impact_score source_impact_score priority_score evidence_coverage sjr_score sjr_year'.split(' ');
const stringList = value => Array.isArray(value) && value.every(item => typeof item === 'string');
const record = value => value && typeof value === 'object' && !Array.isArray(value);

function pick(value, fields, valid) {
  return Object.fromEntries(fields.filter(key => value[key] === null || valid(value[key])).map(key => [key, value[key]]));
}

function paper(value) {
  if (!record(value)) throw new Error('Invalid paper');
  return {
    ...pick(value, strings, v => typeof v === 'string'),
    ...pick(value, numbers, Number.isFinite),
    ...pick(value, ['is_retracted','is_open_access','is_influential_citation'], v => typeof v === 'boolean'),
    ...pick(value, ['authors','referenced_works','source_issns'], stringList),
  };
}

function snapshot(result) {
  if (!record(result) || !record(result.seed) || !Array.isArray(result.references) ||
      !result.references.length || result.references.length > 300 || !stringList(result.warnings) ||
      !record(result.stats) || !Number.isFinite(result.stats.references_resolved) ||
      !record(result.provider_states)) throw new Error('Invalid analysis');
  return {
    seed: {...pick(result.seed, ['title','doi'], v => typeof v === 'string'),
      ...pick(result.seed, ['year'], Number.isFinite), ...pick(result.seed, ['authors'], stringList)},
    references: result.references.map(paper),
    warnings: result.warnings,
    provider_states: pick(result.provider_states, ['crossref','openalex','semantic'], v => typeof v === 'string'),
    stats: {...pick(result.stats, ['reference_source'], v => typeof v === 'string'),
      ...pick(result.stats, ['references_extracted','references_resolved','sjr_year'], Number.isFinite),
      pdf_comparison: record(result.stats.pdf_comparison) ? pick(result.stats.pdf_comparison,
        ['pdf_dois','crossref_dois','shared_dois'], Number.isFinite) : null},
  };
}

export function loadResult(storage) {
  try {
    const cached = JSON.parse((storage ?? window.sessionStorage).getItem(STORAGE_KEY));
    return cached?.version === 1 ? snapshot(cached.result) : null;
  } catch { return null; }
}

export function clearResult(storage) {
  try { (storage ?? window.sessionStorage).removeItem(STORAGE_KEY); return true; }
  catch { return false; }
}

export function saveResult(result, storage) {
  try {
    (storage ?? window.sessionStorage).setItem(STORAGE_KEY, JSON.stringify({version:1, result:snapshot(result)}));
    return true;
  } catch {
    // Do not restore a stale analysis if saving its replacement failed.
    clearResult(storage);
    return false;
  }
}
