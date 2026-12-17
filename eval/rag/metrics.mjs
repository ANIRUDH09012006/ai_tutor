const refKey = value => `${value?.materialId ?? ''}:${Number(value?.page) || 0}`;
const sameRef = (a,b) => refKey(a) === refKey(b);

function uniqueRefs(values=[]) {
  const seen=new Set();
  return values.filter(value=>{
    const key=refKey(value);
    if(!value?.materialId||!Number.isInteger(Number(value.page))||seen.has(key))return false;
    seen.add(key);
    return true;
  });
}

const dcg = ranks => ranks.reduce((sum,rank)=>sum+1/Math.log2(rank+1),0);

export function retrievalMetrics(rows, ks=[1,3,5,8]) {
  const eligible=rows.filter(row=>uniqueRefs(row.expected).length>0);
  const result={queries:eligible.length,excludedWithoutExpectedSource:rows.length-eligible.length};
  for(const k of ks){
    let hits=0,relevant=0,reciprocal=0,ndcg=0;
    for(const row of eligible){
      const expected=uniqueRefs(row.expected);
      const foundRanks=[];
      const seen=new Set();
      (row.retrieved||[]).slice(0,k).forEach((item,index)=>{
        const key=refKey(item);
        if(expected.some(ref=>sameRef(ref,item))&&!seen.has(key)){
          foundRanks.push(index+1);
          seen.add(key);
        }
      });
      if(foundRanks.length)hits++;
      relevant+=foundRanks.length/expected.length;
      const first=foundRanks[0];
      if(first)reciprocal+=1/first;
      const ideal=Array.from({length:Math.min(k,expected.length)},(_,index)=>index+1);
      ndcg+=ideal.length?dcg(foundRanks)/dcg(ideal):0;
    }
    result[`hitAt${k}`]=eligible.length?hits/eligible.length:0;
    result[`recallAt${k}`]=eligible.length?relevant/eligible.length:0;
    result[`mrrAt${k}`]=eligible.length?reciprocal/eligible.length:0;
    result[`ndcgAt${k}`]=eligible.length?ndcg/eligible.length:0;
  }
  return result;
}

export function latencyMetrics(values=[]) {
  const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
  const percentile=p=>sorted.length?sorted[Math.max(0,Math.ceil(p*sorted.length)-1)]:null;
  return {
    samples:sorted.length,
    meanMs:sorted.length?sorted.reduce((sum,x)=>sum+x,0)/sorted.length:null,
    p50Ms:percentile(0.50),
    p95Ms:percentile(0.95),
    maxMs:sorted.at(-1)??null,
  };
}

const normalize=text=>String(text||'').normalize('NFKC').toLowerCase()
  .replace(/[\p{P}\p{S}]+/gu,' ').trim().split(/\s+/u).filter(Boolean);

export function tokenF1(prediction,reference) {
  const predicted=normalize(prediction),gold=normalize(reference);
  if(!predicted.length&&!gold.length)return 1;
  if(!predicted.length||!gold.length)return 0;
  const counts=new Map();
  for(const token of gold)counts.set(token,(counts.get(token)||0)+1);
  let overlap=0;
  for(const token of predicted){const count=counts.get(token)||0;if(count){overlap++;counts.set(token,count-1);}}
  if(!overlap)return 0;
  const precision=overlap/predicted.length,recall=overlap/gold.length;
  return 2*precision*recall/(precision+recall);
}

function binaryMetrics(truth,prediction) {
  let tp=0,fp=0,fn=0,tn=0;
  for(let i=0;i<truth.length;i++){
    if(truth[i]&&prediction[i])tp++;
    else if(!truth[i]&&prediction[i])fp++;
    else if(truth[i]&&!prediction[i])fn++;
    else tn++;
  }
  const precision=tp+fp?tp/(tp+fp):0;
  const recall=tp+fn?tp/(tp+fn):0;
  return {tp,fp,fn,tn,precision,recall,f1:precision+recall?2*precision*recall/(precision+recall):0};
}

// Answer rows are exported or manually transcribed from the real app. Faithfulness
// is counted only when a human has labeled claim support in the row.
export function answerMetrics(questions,answers,materials=[]) {
  const qById=new Map(questions.map(q=>[q.id,q]));
  const materialById=new Map(materials.map(m=>[m.id,m]));
  const matched=answers.map(answer=>({answer,question:qById.get(answer.queryId)}).question
    ? {answer,question:qById.get(answer.queryId)}:null).filter(Boolean);
  const scored=matched.filter(({answer,question})=>typeof question.goldAnswer==='string'&&typeof answer.answer==='string');
  const exact=scored.map(({answer,question})=>normalize(answer.answer).join(' ')==normalize(question.goldAnswer).join(' '));
  const f1=scored.map(({answer,question})=>tokenF1(answer.answer,question.goldAnswer));
  const cited=matched.filter(({answer})=>typeof answer.quote==='string'&&answer.quote.trim());
  const validCitation=cited.filter(({answer})=>{
    const material=materialById.get(answer.materialId);
    const page=material?.pages?.find(item=>Number(item.page)===Number(answer.page));
    return Boolean(page?.text?.includes(answer.quote));
  });
  const citationCorrect=cited.filter(({answer,question})=>uniqueRefs(question.expected).some(ref=>sameRef(ref,answer)));
  const abstention=matched.filter(({question})=>typeof question.answerable==='boolean');
  const abstentionScores=binaryMetrics(abstention.map(x=>!x.question.answerable),abstention.map(x=>x.answer.abstained===true));
  const manuallyReviewed=matched.filter(({answer})=>Number.isFinite(answer.supportedClaims)&&Number.isFinite(answer.checkedClaims)&&answer.checkedClaims>0);
  const supportedClaims=manuallyReviewed.reduce((sum,{answer})=>sum+Math.max(0,Math.min(answer.checkedClaims,answer.supportedClaims)),0);
  const checkedClaims=manuallyReviewed.reduce((sum,{answer})=>sum+answer.checkedClaims,0);
  return {
    answers:matched.length,
    exactMatch:scored.length?exact.filter(Boolean).length/scored.length:null,
    tokenF1:scored.length?f1.reduce((sum,x)=>sum+x,0)/scored.length:null,
    answerScoredCount:scored.length,
    citationCount:cited.length,
    exactQuotePrecision:cited.length?validCitation.length/cited.length:null,
    expectedPageCitationAccuracy:cited.length?citationCorrect.length/cited.length:null,
    abstention:abstention.length?abstentionScores:null,
    humanReviewedFaithfulness:checkedClaims?supportedClaims/checkedClaims:null,
    humanReviewedClaims:checkedClaims,
  };
}
