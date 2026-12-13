import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileNotebook, applyPlanUpdate, finishPage, studyPages, unplannedIds, planWindow, pageKey } from '../../dist/learn-progress.mjs';
import { exactDuplicates } from '../../plan.mjs';
const A={id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',name:'A.pdf',pages:3,type:'pdf',visualStored:true};
const B={id:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',name:'B.pdf',pages:2,type:'pdf',visualStored:true};
const C={id:'cccccccc-cccc-cccc-cccc-cccccccccccc',name:'C.pdf',pages:3,type:'pdf',visualStored:true};
const topic=(file,page,title)=>({title,description:'Details',source:file.name+' · p. '+page,sourceMaterialId:file.id,sourcePage:page});
test('migration retains legacy page progress and old plan; adding PDF resumes existing page',()=>{
 const book={planSaved:true,plan:{summary:'Original',topics:[topic(A,1,'Original')]},pageIndex:2,practiceDone:2,mastery:1,messages:{main:[{lesson:true,pageIndex:1}]}};
 reconcileNotebook(book,[A]);
 assert.equal(book.studiedPageCount,2);
 assert.equal(book.messages.main[0].pageKey,A.id+':2');
 reconcileNotebook(book,[A,B]);
 assert.deepEqual(unplannedIds(book,[A,B]),[B.id]);
 applyPlanUpdate(book,{plan:{summary:'Extension',topics:[topic(B,1,'Extension')]},plannedMaterialIds:[B.id]},[A,B]);
 assert.equal(book.studiedPageCount,2);
 assert.equal(book.totalPages,5);
 assert.equal(pageKey(studyPages(book,[A,B])[book.pageIndex]),A.id+':3');
 assert.equal(book.practiceDone,2);
 assert.equal(book.mastery,1);
 assert.equal(book.plan.topics.length,2);
 finishPage(book,studyPages(book,[A,B])[book.pageIndex],[A,B]);
 assert.equal(pageKey(studyPages(book,[A,B])[book.pageIndex]),B.id+':1');
});
test('completed old notebook continues directly with new PDF',()=>{
 const book={planSaved:true,plan:{topics:[topic(A,1,'A')]},pageIndex:3};
 reconcileNotebook(book,[A]);
 applyPlanUpdate(book,{plan:{topics:[topic(B,1,'B')]},plannedMaterialIds:[B.id]},[A,B]);
 assert.equal(book.studiedPageCount,3);
 assert.equal(pageKey(studyPages(book,[A,B])[book.pageIndex]),B.id+':1');
});
test('exact duplicate materials do not create duplicate study pages',async()=>{
 const aliases=await exactDuplicates([A,B,C],[B.id,C.id],[A.id],async id=>Buffer.from(id===B.id?'different':'same PDF bytes'));
 assert.deepEqual(aliases,{[C.id]:A.id});
 const book={planSaved:true,plan:{topics:[topic(A,1,'A')]},pageIndex:3};
 reconcileNotebook(book,[A]);
 applyPlanUpdate(book,{plan:{topics:[topic(B,1,'B')]},plannedMaterialIds:[B.id,C.id],duplicateMaterials:aliases},[A,B,C]);
 assert.equal(book.totalPages,5);
 assert.equal(book.studiedPageCount,3);
 assert.deepEqual(unplannedIds(book,[A,B,C]),[]);
});
test('removing a file does not mark other pages complete or erase remaining progress',()=>{
 const book={planSaved:true,plan:{topics:[topic(A,1,'A'),topic(B,1,'B')]},plannedMaterialIds:[A.id,B.id],completedPages:[A.id+':1',B.id+':1']};
 reconcileNotebook(book,[B]);
 assert.equal(book.studiedPageCount,1);
 assert.equal(pageKey(studyPages(book,[B])[book.pageIndex]),B.id+':2');
});
test('a skipped unreadable page is not counted as understood',()=>{
 const book={planSaved:true,plan:{topics:[topic(A,1,'A')]},plannedMaterialIds:[A.id],completedPages:[]};
 reconcileNotebook(book,[A]);finishPage(book,studyPages(book,[A])[0],[A],true);
 assert.equal(book.studiedPageCount,0);
 assert.equal(book.skippedPageCount,1);
 assert.equal(book.pageIndex,1);
});
test('long plans send a bounded window containing the active topic',()=>{
 const book={planSaved:true,topicIndex:40,plan:{topics:Array.from({length:50},(_,i)=>({title:String(i)}))}};
 const window=planWindow(book);
 assert.equal(window.plan.length,18);
 assert.equal(window.plan[window.topicIndex].title,'40');
});
