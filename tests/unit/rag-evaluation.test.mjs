import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPassages, retrieveDetailed } from '../../retrieval.mjs';
import { answerMetrics, latencyMetrics, retrievalMetrics, tokenF1 } from '../../eval/rag/metrics.mjs';

test('hybrid diagnostics distinguish semantic retrieval from lexical fallback',async()=>{
  const passages=buildPassages([{id:'fixture',name:'Fixture',type:'text',pages:[
    {page:1,text:'needle semantic target evidence'},
    {page:2,text:'needle needle needle lexical match'},
  ]}]);
  const lexical=await retrieveDetailed(passages,{question:'needle',embeddingModel:'off'});
  assert.equal(lexical.mode,'bm25');
  assert.equal(lexical.embeddingStatus,'disabled');
  const hybrid=await retrieveDetailed(passages,{question:'needle',apiKey:'test-key',embeddingModel:'test-rag-vector-a',embedderFn:async(_key,_model,requests)=>requests.map(request=>request.taskType==='RETRIEVAL_QUERY'||request.text.includes('semantic target')?[1,0]:[0,1])});
  assert.equal(hybrid.mode,'hybrid');
  assert.equal(hybrid.embeddingStatus,'used');
  assert.equal(hybrid.results[0].page,1);
  const failed=await retrieveDetailed(passages,{question:'needle',apiKey:'test-key',embeddingModel:'test-rag-vector-b',embedderFn:async()=>{throw Error('private provider error');}});
  assert.equal(failed.mode,'bm25');
  assert.equal(failed.embeddingStatus,'failed');
  assert.equal(failed.fallbackReason,'embedding_request_failed');
  assert.equal(failed.results[0].page,2);
});

test('retrieval metrics use source-level hits, recall, reciprocal rank, and nDCG',()=>{
  const metrics=retrievalMetrics([
    {expected:[{materialId:'a',page:1},{materialId:'a',page:2}],retrieved:[{materialId:'a',page:2},{materialId:'b',page:4},{materialId:'a',page:1}]},
    {expected:[{materialId:'b',page:1}],retrieved:[{materialId:'b',page:2}]},
  ],[1,3]);
  assert.equal(metrics.queries,2);
  assert.equal(metrics.hitAt1,0.5);
  assert.equal(metrics.recallAt3,0.5);
  assert.equal(metrics.mrrAt3,0.5);
  assert.ok(metrics.ndcgAt3>0&&metrics.ndcgAt3<1);
});

test('latency percentiles use nearest-rank and empty input stays null',()=>{
  assert.deepEqual(latencyMetrics([9,1,3,7,5]),{samples:5,meanMs:5,p50Ms:5,p95Ms:9,maxMs:9});
  assert.equal(latencyMetrics([]).p95Ms,null);
});

test('answer metrics separate exact quote validity, expected citation, abstention, and human review',()=>{
  const questions=[
    {id:'q1',expected:[{materialId:'a',page:1}],goldAnswer:'Heat flux follows the temperature gradient.',answerable:true},
    {id:'q2',expected:[],answerable:false},
  ];
  const answers=[
    {queryId:'q1',answer:'Heat flux follows the temperature gradient',quote:'Fourier conduction relates flux and temperature gradient.',materialId:'a',page:1,supportedClaims:2,checkedClaims:2,abstained:false},
    {queryId:'q2',answer:'I cannot find this in the source.',quote:'',abstained:true},
  ];
  const result=answerMetrics(questions,answers,[{id:'a',pages:[{page:1,text:'Fourier conduction relates flux and temperature gradient.'}]}]);
  assert.equal(result.exactMatch,1);
  assert.equal(result.tokenF1,1);
  assert.equal(result.exactQuotePrecision,1);
  assert.equal(result.expectedPageCitationAccuracy,1);
  assert.equal(result.abstention.f1,1);
  assert.equal(result.humanReviewedFaithfulness,1);
  assert.equal(tokenF1('one two','one three'),0.5);
});
