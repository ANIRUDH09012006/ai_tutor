// Stable material/page IDs preserve learning progress across additions and removals.
export const pageKey=p=>p ? p.materialId+':'+p.page : null;
const unique=values=>[...new Set(values)];
export function materialPages(files) {
  return files.flatMap(file=>(file.pageNumbers||Array.from({length:file.pages},(_,i)=>i+1)).map(page=>({
    materialId:file.id,page,label:file.name+' · p. '+page,unreadable:!file.visualStored&&file.unreadablePages?.includes(page)
  })));
}
function findAnchor(topic,pages){
  if(topic.sourceMaterialId&&Number.isInteger(topic.sourcePage))return pages.find(p=>p.materialId===topic.sourceMaterialId&&p.page===topic.sourcePage);
  const matches=pages.filter(p=>p.label===topic.source);
  return matches.length===1?matches[0]:null;
}
export function studyPages(book,files){
  const planned=new Set(book.plannedMaterialIds||[]);
  return materialPages(files).filter(p=>planned.has(p.materialId)&&!book.duplicateMaterials?.[p.materialId]);
}
export function unplannedIds(book,files){
  const planned=new Set(book.plannedMaterialIds||[]);
  return files.map(f=>f.id).filter(id=>!planned.has(id));
}
export function reconcileNotebook(book,files) {
  const pages=materialPages(files),ids=new Set(files.map(f=>f.id)),topics=Array.isArray(book.plan?.topics)?book.plan.topics:[];
  if(!Array.isArray(book.completedPages)){
    const n=book.planSaved?Math.max(0,Math.min(pages.length,Number.isInteger(book.pageIndex)?book.pageIndex:0)):0;
    book.completedPages=pages.slice(0,n).map(pageKey);
    book.skippedPages=[];
    for(const message of book.messages?.main||[]){
      if(message.lesson&&!message.pageKey)message.pageKey=message.visual?.materialId&&Number.isInteger(message.visual.page)?pageKey(message.visual):pageKey(pages[message.pageIndex]);
    }
  }
  book.completedPages=unique(book.completedPages||[]);
  book.skippedPages=unique(book.skippedPages||[]);
  for(const topic of topics){
    const anchor=findAnchor(topic,pages);
    if(anchor){topic.sourceMaterialId=anchor.materialId;topic.sourcePage=anchor.page;}
  }
  if(!Array.isArray(book.plannedMaterialIds)){
    // Legacy plans lack an input manifest; recover IDs from anchors and prior page progress.
    book.plannedMaterialIds=book.plan?unique([...topics.map(t=>t.sourceMaterialId).filter(Boolean),...pages.filter(p=>book.completedPages.includes(pageKey(p))).map(p=>p.materialId)]):[];
  }
  book.plannedMaterialIds=unique(book.plannedMaterialIds.filter(id=>ids.has(id)));
  const duplicates={};
  for(const [duplicate,original] of Object.entries(book.duplicateMaterials||{})){
    if(ids.has(duplicate)&&ids.has(original)&&book.plannedMaterialIds.includes(original)&&duplicate!==original)duplicates[duplicate]=original;
    else book.plannedMaterialIds=book.plannedMaterialIds.filter(id=>id!==duplicate);
  }
  book.duplicateMaterials=duplicates;
  if(book.plan){
    book.plan.topics=topics.filter(t=>!t.sourceMaterialId||ids.has(t.sourceMaterialId));
    book.topics=book.plan.topics.length;
  }
  const eligible=studyPages(book,files),completed=new Set(book.completedPages),skipped=new Set(book.skippedPages);
  const index=eligible.findIndex(p=>!completed.has(pageKey(p))&&!skipped.has(pageKey(p)));
  book.pageIndex=index<0?eligible.length:index;
  book.totalPages=eligible.length;
  book.studiedPageCount=eligible.filter(p=>completed.has(pageKey(p))).length;
  book.skippedPageCount=eligible.filter(p=>skipped.has(pageKey(p))&&!completed.has(pageKey(p))).length;
  if(eligible.length)book.theoryDone=Math.min(book.topics||0,Math.round((book.topics||0)*book.studiedPageCount/eligible.length));
  const next=eligible[book.pageIndex];
  if(next&&book.plan?.topics?.length){
    const relevant=book.plan.topics.map((t,i)=>({t,i})).filter(({t})=>t.sourceMaterialId===next.materialId);
    const anchor=relevant.filter(({t})=>t.sourcePage<=next.page).sort((a,b)=>b.t.sourcePage-a.t.sourcePage)[0]||relevant[0];
    book.topicIndex=anchor?.i??Math.min(Math.max(0,book.topicIndex||0),book.plan.topics.length-1);
  }
  return book;
}
export function applyPlanUpdate(book,update,files){
  const existing=book.plan?.topics||[];
  const keys=new Set(existing.map(t=>[t.sourceMaterialId||t.source,t.sourcePage||'',String(t.title).trim().toLowerCase()].join('|')));
  const additions=(update.plan?.topics||[]).filter(t=>{
    const key=[t.sourceMaterialId||t.source,t.sourcePage||'',String(t.title).trim().toLowerCase()].join('|');
    if(keys.has(key))return false;keys.add(key);return true;
  });
  const summary=book.plan?.summary||'',extension=String(update.plan?.summary||'').trim();
  book.plan={summary:summary&&extension&&extension!==summary?summary+'\n\n'+extension:summary||extension,topics:[...existing,...additions]};
  book.plannedMaterialIds=unique([...(book.plannedMaterialIds||[]),...(update.plannedMaterialIds||[])]);
  book.duplicateMaterials={...(book.duplicateMaterials||{}),...(update.duplicateMaterials||{})};
  book.planSaved=true;book.status='Plan ready';
  return reconcileNotebook(book,files);
}
export function finishPage(book,page,files,skip=false){
  const key=pageKey(page);
  if(key){
    const field=skip?'skippedPages':'completedPages';
    book[field]=unique([...(book[field]||[]),key]);
  }
  return reconcileNotebook(book,files);
}
export function planWindow(book,limit=18){
  const topics=book.planSaved?(book.plan?.topics||[]):[];
  const index=Math.min(Math.max(0,book.topicIndex||0),Math.max(0,topics.length-1));
  const start=Math.max(0,Math.min(index-3,Math.max(0,topics.length-limit)));
  return {plan:topics.slice(start,start+limit),topicIndex:index-start};
}
