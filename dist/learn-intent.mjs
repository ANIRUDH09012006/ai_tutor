export function detectIntent(input){
 const s=String(input||'').normalize('NFKC').toLowerCase().trim().replace(/[.!?]+$/,'').replace(/^(?:please|can you|could you|would you)\s+/,'').replace(/\s+please$/,'').replace(/\s+/g,' ');
 if(/^(?:next|yes|go next|move on|move to (?:the )?next(?: (?:page|topic|lesson))?|(?:explain|teach|start|show|go to|continue to) (?:the )?next(?: (?:page|topic|lesson))?(?: in my notes)?|next (?:page|topic|lesson)|आगे|अगला पेज)$/.test(s))return 'next';
 if(/^(?:start|begin|resume|continue|(?:start|begin|resume|continue) (?:the |my )?(?:course|lesson|learning|studying|study)|teach (?:the )?current page(?: in my notes)?|start from where (?:i|we) left off|शुरू करो)$/.test(s))return 'start';
 if(/^(?:no|again|explain again|repeat|reexplain|re-explain|(?:explain|teach) (?:this|the current|same) (?:page|topic|lesson)(?: again)?(?: more clearly and in detail)?|i (?:did not|didn't|dont|don't) understand(?: this)?|no,? explain again)$/.test(s))return 'again';
 if(/^(?:hi|hello|hey|thanks|thank you|good morning|good evening)$/.test(s))return 'conversation';
 if(/\b(?:page|pg\.?|p\.)\s*#?\s*\d+/.test(s))return 'reference';
 if(/\b(?:quiz|test me|ask me questions|practice questions|assessment)\b/.test(s))return 'assessment';
 if(/\b(?:what have (?:we|i) (?:covered|studied|learned)|recap|revise|review (?:what|the course|previous))\b/.test(s))return 'review';
 if(/\b(?:derive|derivation|prove|calculate|solve)\b/.test(s))return 'math';
 if(/\b(?:example|illustrate|application)\b/.test(s))return 'example';
 return 'question';
}
export const isLessonIntent=i=>['next','start','again'].includes(i);
export function explainedPage(book,page){
 if(!page)return false;const key=page.materialId+':'+page.page;
 return (book.messages?.main||[]).some(m=>m.lesson&&(m.pageKey===key||(m.visual?.materialId===page.materialId&&m.visual?.page===page.page)));
}
export function navigationAction(intent,book,page){
 return intent==='next'&&explainedPage(book,page)?'advance':isLessonIntent(intent)?'teach':'none';
}
export function recordSignal(book,page,type){
 if(!page)return;const key=page.materialId+':'+page.page;
 const signals=book.learningSignals??={};const v=signals[key]??={reexplanations:0,confirmed:false};
 if(type==='again')v.reexplanations++;if(type==='confirmed')v.confirmed=true;
}
export function buildMemory(book,query){
 const terms=s=>new Set(String(s||'').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[]);
 const q=terms(query);
 const turns=Object.entries(book.messages||{}).flatMap(([channel,items])=>items.slice(-250).map(m=>({...m,channel}))).filter(m=>['learner','tutor'].includes(m.kind));
 const relevant=turns.map((m,i)=>({m,i,score:[...terms(m.text)].filter(t=>q.has(t)).length})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||b.i-a.i).slice(0,6).map(({m})=>({role:m.kind,channel:m.channel,text:String(m.text).slice(0,1400),pageKey:m.pageKey}));
 return {relevant,difficulties:Object.entries(book.learningSignals||{}).slice(-30),concepts:(book.plan?.topics||[]).slice(-60).map(t=>({title:String(t.title).slice(0,150),source:String(t.source).slice(0,150)})),completedCount:book.completedPages?.length||0};
}
export function contextualQuery(question,history,topic){
 const s=String(question||'');
 return s.length<55||/\b(?:it|this|that|these|those|they|above|previous)\b/i.test(s)?[s,topic,...history.slice(-3).map(t=>String(t.text||'').slice(0,650))].filter(Boolean).join('\n').slice(0,2500):s;
}
export function intentPrompt(i){return ({next:'Teach the selected current page, not a later page.',start:'Teach or resume the selected page.',again:'Rebuild the same lesson using different examples and simpler intermediate steps.',math:'Show calculations, intermediate algebra, units and assumptions.',example:'Provide a worked example of the requested concept.',assessment:'Ask challenging grounded questions without revealing solutions unless requested.',review:'Review completed sources; distinguish covered from unstudied material.',reference:'Answer about the explicitly referenced page without advancing.',conversation:'Respond naturally and briefly.'})[i]||'Answer the precise question, resolving contextual references.';}
