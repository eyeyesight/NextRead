import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGraph, rank, percentiles, cosine } from '../src/ranking.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/python-ranking.json', import.meta.url),'utf8'));
for (let i=0;i<cases.length;i++) test(`Python parity: graph, six dimensions, coverage and ordering (${i})`,()=>{
  const {input,expected} = structuredClone(cases[i]);
  buildGraph(input); rank(input);
  assert.deepEqual(input.map(p=>p.title),expected.map(p=>p.title));
  const fields = ['priority_score','evidence_coverage','local_pagerank','local_in_degree','local_connectivity','field_impact_score','local_network_score','semantic_relevance_score','influential_citation_score','author_impact_score','source_impact_score'];
  input.forEach((p,j)=>fields.forEach(field=>{
    if (expected[j][field] == null) assert.equal(p[field] ?? null,null);
    else assert.ok(Math.abs(p[field]-expected[j][field]) < 1e-9,`${p.title} ${field}: ${p[field]} vs ${expected[j][field]}`);
  }));
});
test('missing data is not zero, ties have a midrank',()=>{
  assert.deepEqual(percentiles([null,4,4,9]),[null,.25,.25,1]);
  assert.deepEqual(percentiles([4,4]),[.5,.5]);
  const p={}; rank([p]); assert.equal(p.priority_score,null); assert.equal(p.evidence_coverage,0);
});
test('cosine rejects incompatible or zero vectors',()=>{
  assert.equal(cosine([0,0],[1,0]),null);
  assert.equal(cosine([1],[1,2]),null);
  assert.equal(cosine([1,0],[0,1]),0);
  assert.equal(cosine([1,0],[1,0]),1);
});
