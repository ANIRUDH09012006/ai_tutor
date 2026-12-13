export const topicKey=t=>[t.sourceMaterialId||'',t.sourcePage||'',t.title||''].join('|');
export function topicStats(book,t){
 const rows=(book.assessments||[]).filter(a=>a.topicKey===topicKey(t));
 const recent=rows.slice(-3);
 return {attempts:rows.length,score:recent.length?Math.round(recent.reduce((n,a)=>n+a.score,0)/recent.length):null};
}
export function weakTopics(book,topics){return topics.map(t=>({topic:t,...topicStats(book,t)})).filter(x=>x.score!==null&&x.score<70).sort((a,b)=>a.score-b.score);}
export function recordAssessment(book,topic,result,question,answer){
 const rows=book.assessments??=[];
 if(rows.some(a=>a.id===result.id))return false;
 rows.push({id:result.id,topicKey:topicKey(topic),score:result.score,question,answer,feedback:result,at:Date.now()});
 if(rows.length>300)rows.splice(0,rows.length-300);
 return true;
}
export function practiceStats(book){
 const topics=book.plan?.topics||[];
 return {done:topics.reduce((n,t)=>n+Math.min(3,topicStats(book,t).attempts),0),mastery:topics.filter(t=>{const s=topicStats(book,t);return s.attempts>=3&&s.score>=80;}).length};
}
