import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkText, buildPassages, rankLexical, retrieve, cosine } from '../../retrieval.mjs';
import { selectModel, thinkingConfig, findCitation, groundedReply } from '../../tutor-intelligence.mjs';

test('chunking retains original spans and covers entire source',()=>{
  const text=('Heading\n\nEquation: Q = m c ΔT\nCode: x++;\n').repeat(160);
  const chunks=chunkText(text);
  assert.ok(chunks.length>1);
  assert.equal(chunks[0].start,0);
  assert.equal(chunks.at(-1).end,text.length);
  chunks.forEach((c,i)=>{assert.equal(c.text,text.slice(c.start,c.end));if(i)assert.ok(c.start<=chunks[i-1].end);});
});
test('BM25 prioritizes rare exact concepts and supports short symbols',async()=>{
  const passages=buildPassages([{id:'a',name:'Notes',pages:[{page:1,text:'General motion and energy.'},{page:2,text:'Fourier conduction: q = k A dT/dx.'},{page:3,text:'Momentum and velocity.'}]}]);
  assert.equal(rankLexical(passages,'Explain Fourier conduction and q')[0].passage.page,2);
  assert.equal((await retrieve(passages,{question:'Fourier conduction',embeddingModel:'off'}))[0].page,2);
});
test('semantic similarity and model routing',()=>{
  assert.equal(cosine([1,0],[1,0]),1);
  assert.equal(cosine([1,0],[0,1]),0);
  assert.equal(selectModel(true,'deep',{GEMINI_TEXT_MODEL:'base',GEMINI_LESSON_MODEL:'lesson',GEMINI_DEEP_MODEL:'deep'}),'deep');
  assert.deepEqual(thinkingConfig('gemini-3.5-flash','deep',{GEMINI_THINKING_LEVEL:'high'}),{thinkingConfig:{thinkingLevel:'high'}});
  assert.deepEqual(thinkingConfig('other','deep',{GEMINI_THINKING_LEVEL:'high'}),{});
});
test('a lesson cannot cite a different page or invented quote',()=>{
  const page={label:'A',text:'actual evidence'};
  const other={label:'A',text:'another statement'};
  const reply={kind:'lesson',answer:'explanation',quote:'another statement'};
  assert.equal(findCitation(reply,[other],page),null);
  assert.equal(groundedReply(reply,[other],page,null),false);
  assert.equal(groundedReply({...reply,quote:'actual evidence'},[other],page,null),true);
  assert.equal(groundedReply({...reply,quote:'',addedExplanation:42},[other],page,null),false);
});
test('embedding outage falls back to lexical search',async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=async()=>({ok:false});
  try{
    const passages=buildPassages([{id:'b',name:'B',pages:[{page:1,text:'Entropy'},{page:2,text:'Conservation of mass'}]}]);
    assert.equal((await retrieve(passages,{question:'entropy',apiKey:'mock',embeddingModel:'gemini-embedding-001'}))[0].page,1);
  }finally{globalThis.fetch=original;}
});
