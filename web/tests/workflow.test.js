import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiClient, ApiError } from '../src/http.js';
import { analyze } from '../src/analysis.js';
import { doi, pickSource, applyCandidate, numberedReferences, pdfReferences } from '../src/bibliography.js';
import { csv, safeLink } from '../src/export.js';
import { parseSjr, applySjr } from '../src/sjr.js';

const work={DOI:'10.1234/source',title:['Example source paper about motor learning'],reference:[{DOI:'10.1234/ref','article-title':'A useful reference',year:'2020'}]};
function fakeClient(handler) {return {get:handler,blocked:new Map(),clear(){this.cleared=true;}};}
const args=()=>({identifier:'10.1234/source',enabled:{crossref:false,openalex:false,semantic:false},signal:new AbortController().signal});

test('DOI lookup, exports and missing evidence need no keys or backend',async()=>{
  const client=fakeClient(async()=>({message:work}));
  const result=await analyze({...args(),client});
  assert.equal(result.references.length,1); assert.equal(result.references[0].priority_score,null);
  assert.equal(result.stats.references_resolved,1); assert.ok(client.cleared);
  assert.match(csv(result.references),/A useful reference/);
  assert.ok(!JSON.stringify(result).includes('api_key'));
});
test('credentials stay in service-specific headers and redirects are forbidden',async()=>{
  const requests=[];
  const client=new ApiClient({openalex:'private-alex',semantic:'private-sem'},null,async(url,options)=>{
    requests.push({url,options}); return new Response('{}',{status:200});
  });
  await client.get('openalex','/works/test'); await client.get('semantic','/graph/v1/paper/test'); await client.get('crossref','/works/test');
  assert.equal(requests[0].options.headers.Authorization,'Bearer private-alex');
  assert.equal(requests[1].options.headers['x-api-key'],'private-sem');
  assert.deepEqual(Object.keys(requests[2].options.headers),['Accept']);
  for (const {url,options} of requests) {assert.ok(!url.includes('private-'));assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');}
  await assert.rejects(()=>client.get('openalex','https://evil.example/works'),/未知網站/);
  client.clear(); assert.equal(client.cache.size,0); assert.deepEqual(client.keys,{});
});
test('network errors never expose keys or raw response text',async()=>{
  const client=new ApiClient({openalex:'private-key'},null,async()=>{throw new Error('private-key at secret URL');});
  await assert.rejects(()=>client.get('openalex','/works'),error=>error instanceof ApiError && !error.message.includes('private-key'));
});
test('authorization failure stops repeated calls to that service',async()=>{
  let calls=0;const client=new ApiClient({},null,async()=>{calls++;return new Response('private response',{status:403});});
  await assert.rejects(()=>client.get('openalex','/works/1'),/授權失敗/);
  await assert.rejects(()=>client.get('openalex','/works/2'),/授權失敗/);
  assert.equal(calls,1);
});
test('cancel interrupts requests and clears all analysis credentials',async()=>{
  const controller=new AbortController();controller.abort();
  const client=fakeClient(()=>assert.fail('request after cancellation'));
  await assert.rejects(()=>analyze({...args(),signal:controller.signal,client}),{name:'AbortError'});
  assert.ok(client.cleared);
});
test('provider failure retains list and excludes absent metrics',async()=>{
  const client=fakeClient(async(service)=>{if(service==='crossref')return {message:work};throw new ApiError(service,403);});
  const result=await analyze({...args(),enabled:{openalex:true,semantic:true},client});
  assert.equal(result.references.length,1); assert.equal(result.references[0].evidence_coverage,0);
  assert.ok(result.warnings.some(w=>w.includes('授權失敗')));
});
test('reference limit never silently truncates the bibliography',async()=>{
  const client=fakeClient(async()=>({message:{...work,reference:Array(301).fill({DOI:'10.1234/ref'})}}));
  await assert.rejects(()=>analyze({...args(),client}),/300 筆/);assert.ok(client.cleared);
});
test('PDF must match the entered source before combining lists',async()=>{
  const client=fakeClient(async()=>({message:work}));
  await assert.rejects(()=>analyze({...args(),client,pdfFile:{},readPdf:async()=>({pages:['Different title'],links:[[]]})}),/避免混用/);
});
test('ambiguous title never selects the first result',()=>{
  assert.throws(()=>pickSource('Example source paper about motor learning',[work,{...work,DOI:'10.1234/other'}]),/多篇/);
  assert.equal(pickSource('Example source paper about motor learning',[work]).DOI,work.DOI);
});
test('raw bibliographic matching needs author, year and title evidence',()=>{
  const p={raw_reference:'Smith 2020. An important study about motor learning. Journal of Learning.'};
  const candidate={DOI:'10.1234/ref',title:['An important study about motor learning'],author:[{family:'Smith'}],published:{'date-parts':[[2020]]}};
  applyCandidate(p,[candidate]);assert.equal(p.doi,'10.1234/ref');
  const other={raw_reference:'Jones 2020. An important study about motor learning.'};applyCandidate(other,[candidate]);assert.equal(other.doi,undefined);
});
test('DOIs preserve balanced parentheses and remove citation punctuation',()=>{
  assert.equal(doi('https://doi.org/10.1234/ABC(2020).'),'10.1234/abc(2020)');
  assert.equal(doi('(10.1234/abc).'),'10.1234/abc');
  assert.equal(doi('a title'),null);
});
test('numbered PDF references only assign unambiguous DOI links',()=>{
  const text=Array.from({length:10},(_,i)=>`[${i+1}] Smith. Paper ${i}. ${i===0?'10.1234/abc':''}`).join('\n');
  assert.equal(numberedReferences(text).length,10);
  const papers=pdfReferences(['References\n'+text],[['https://doi.org/10.1234/abc']]);
  assert.equal(papers[0].doi,'10.1234/abc');assert.equal(papers[1].doi,null);
  assert.throws(()=>pdfReferences(['No bibliography'],[[]]),/References/);
});
test('CSV formulas and unsafe links do not execute',()=>{
  assert.match(csv([{title:'=HYPERLINK("bad")'}]),/'=HYPERLINK/);
  assert.equal(safeLink('javascript:alert(1)'),null);
  assert.equal(safeLink('https://example.org/paper'),'https://example.org/paper');
});
test('SJR is matched from the user file by ISSN',()=>{
  const sjr=parseSjr('Title;Issn;SJR;SJR Best Quartile;Total Docs. (2024)\nJournal;12345678;1,5;Q1;20','sjr.csv');
  const papers=[{source_issn_l:'1234-5678'}];applySjr(papers,sjr);
  assert.equal(papers[0].sjr_quartile,'Q1');assert.equal(papers[0].sjr_year,2024);assert.equal(papers[0].sjr_score,1.5);
  assert.throws(()=>parseSjr('Title,wrong\nJournal,no','sjr.csv'),/格式不符/);
});
