import test from 'node:test';
import assert from 'node:assert/strict';
import { loadResult, saveResult, clearResult } from '../src/result-storage.js';
import { analyze } from '../src/analysis.js';

function memoryStorage() {
  const data = new Map();
  return { data, getItem: key => data.get(key) ?? null, setItem: (key,value) => data.set(key,value), removeItem: key => data.delete(key) };
}
const result = {
  seed: { title:'測試論文', doi:'10.1234/source', authors:['作者'], year:2025 },
  references: [{title:'參考文獻', doi:null, authors:['研究者'], raw_reference:'原始書目',
    resolution_confidence:0.95, priority_score:72.5, evidence_coverage:65, semantic_similarity:null, is_retracted:false,
    referenced_works:['https://openalex.org/W1'], source_issns:['1234-5678'], sjr_quartile:'Q1', sjr_year:2024}],
  warnings:['資料可能缺漏'], provider_states:{crossref:'完成',openalex:'完成',semantic:'未啟用'},
  stats:{reference_source:'crossref',references_extracted:1,references_resolved:0,sjr_year:2024,
    pdf_comparison:{pdf_dois:2,crossref_dois:1,shared_dois:1}},
};

test('completed analysis survives reload with bibliographic, score and SJR data intact', () => {
  const storage = memoryStorage();
  assert.equal(saveResult(result,storage),true);
  assert.deepEqual(loadResult(storage),result);
  assert.equal(clearResult(storage),true);
  assert.equal(loadResult(storage),null);
});

test('storage allowlist excludes credentials, files and unknown fields at every level', () => {
  const storage = memoryStorage();
  const privateFields = {keys:{openalex:'fake-secret'},pdfFile:{name:'private.pdf'},sjrFile:{name:'private.csv'}};
  const contaminated = {...result,...privateFields,
    seed:{...result.seed,...privateFields}, references:result.references.map(p=>({...p,...privateFields})),
    stats:{...result.stats,...privateFields,pdf_comparison:{...result.stats.pdf_comparison,...privateFields}},
    provider_states:{...result.provider_states,...privateFields}};
  assert.equal(saveResult(contaminated,storage),true);
  assert.deepEqual(loadResult(storage),result);
  assert.doesNotMatch([...storage.data.values()][0],/fake-secret|private\.(pdf|csv)|pdfFile|sjrFile|keys/);
});

test('missing, corrupt, unsupported and invalid saved analyses do not break startup', () => {
  const storage = memoryStorage();
  assert.equal(loadResult(storage),null);
  for (const text of ['{', 'null', '{"version":99}', JSON.stringify({version:1,result:{...result,references:[null]}}),
    JSON.stringify({version:1,result:{...result,warnings:[{}]}}), JSON.stringify({version:1,result:{...result,stats:null}})]) {
    storage.setItem('nextread.analysis.v1',text);
    assert.equal(loadResult(storage),null);
  }
  assert.equal(saveResult({...result,references:Array(301).fill({})},storage),false);
});

test('unavailable storage fails safely and a quota error removes the stale result', () => {
  const denied = {getItem(){throw new Error('denied');},setItem(){throw new Error('denied');},removeItem(){throw new Error('denied');}};
  assert.equal(loadResult(denied),null);
  assert.equal(saveResult(result,denied),false);
  assert.equal(clearResult(denied),false);
  const storage = memoryStorage();
  saveResult(result,storage);
  storage.setItem = () => {throw new Error('quota');};
  assert.equal(saveResult(result,storage),false);
  assert.equal(loadResult(storage),null);
});

test('real analysis output round-trips without losing any current result fields', async () => {
  const client = {clear(){},blocked:new Set(),async get(){return {message:{DOI:'10.1234/source',title:['論文'],
    author:[{given:'A',family:'Writer'}],published:{'date-parts':[[2025]]},reference:[{DOI:'10.1234/ref','article-title':'參考文獻',year:'2024'}]}};}};
  const actual = await analyze({identifier:'10.1234/source',keys:{},enabled:{},signal:new AbortController().signal,client});
  const storage = memoryStorage();
  assert.equal(saveResult(actual,storage),true);
  assert.deepEqual(loadResult(storage),JSON.parse(JSON.stringify(actual)));
});
