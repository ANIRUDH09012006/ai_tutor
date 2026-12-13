import { topicKey, topicStats, weakTopics, recordAssessment, practiceStats } from './learn-assessment.mjs';
import { renderAnswer } from '/_tutor/format.mjs';
import { bindSplitter, normalizeLayout, sourceUrl, installDictation, stopDictation, isDictating, referencedPage } from './learn-ui.mjs';
import { pageKey, materialPages, reconcileNotebook, studyPages, unplannedIds, applyPlanUpdate, finishPage, planWindow } from './learn-progress.mjs';
import { createPdfViewer } from './learn-pdf.mjs';
import { detectIntent, navigationAction, buildMemory, recordSignal, isLessonIntent } from './learn-intent.mjs';

(() => {
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const key = 'veritas-tutor-notebooks-v1';
  function read(storageKey, fallback) {
    try {
      return JSON.parse(localStorage.getItem(storageKey)) ?? fallback;
    } catch {
      return fallback;
    }
  }

  const samples = [
    { id: 'calculus', title: 'Calculus foundations', topics: 6, status: 'Active', theoryDone: 2, practiceDone: 4, mastery: 1, ...read('veritas-tutor-demo-v1', {}) },
    { id: 'chemistry', title: 'Organic chemistry', topics: 8, status: 'Ready' },
    { id: 'cloud', title: 'Cloud certification', topics: 12, status: 'Draft' },
  ];
  const notebooks = read(key, samples);
  const pending = new Map();
  const materialCache = new Map();
  const planJobs = new Map();
  const uploading = new Set();
  const layoutKey = 'learn-workspace-layout-v1';
  let layout = normalizeLayout(read(layoutKey, {}));
  function applyLayout() {
    $('#splitWorkspace').style.setProperty('--main-ratio', layout.main + '%');
    $('#rightWorkspace').style.setProperty('--pdf-ratio', layout.pdf + '%');
    $('#columnSplitter').setAttribute('aria-valuenow', String(layout.main));
    $('#rowSplitter').setAttribute('aria-valuenow', String(layout.pdf));
    localStorage.setItem(layoutKey, JSON.stringify(layout));
  }
  bindSplitter($('#columnSplitter'), $('#splitWorkspace'), 'x', 30, 75, () => layout.main, value => { layout.main = value; applyLayout(); });
  bindSplitter($('#rowSplitter'), $('#rightWorkspace'), 'y', 25, 75, () => layout.pdf, value => { layout.pdf = value; applyLayout(); });
  applyLayout();
  const themeKey = 'veritas-tutor-theme';
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $('meta[name="theme-color"]').content = theme === 'dark' ? '#303a4c' : '#f7f8fa';
    for(const button of [$('#themeButton'),$('#deskThemeButton')]){
      button.textContent=theme==='dark'?'☀':'☾';
      button.title=theme==='dark'?'Switch to light mode':'Switch to dark mode';
      button.setAttribute('aria-label',button.title);
    }
  }
  applyTheme(read(themeKey, 'light') === 'dark' ? 'dark' : 'light');
  $('#themeButton').onclick = $('#deskThemeButton').onclick = () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(themeKey, JSON.stringify(theme));
    applyTheme(theme);
  };
  const panes = {
    main: { log: $('#mainMessages'), input: $('#mainInput'), send: $('#mainSend') },
    side: { log: $('#sideMessages'), input: $('#sideInput'), send: $('#sideSend') },
  };
  for (const pane of Object.values(panes)) {
    pane.sample = [...pane.log.childNodes].map((node) => node.cloneNode(true));
  }

  let active;
  const save = () => localStorage.setItem(key, JSON.stringify(notebooks));
  const pdfViewer=createPdfViewer($('#pdfContent'));
  let inspectedSource=null;
  let sourceShown=null;
  let followRevision=0;
  function validatedVisual(visual){
    if(!active||!visual)return null;
    const file=filesFor(active).find(f=>f.id===visual.materialId&&f.visualStored);
    if(!file||!(file.pageNumbers||Array.from({length:file.pages},(_,i)=>i+1)).includes(visual.page))return null;
    return {materialId:file.id,type:file.type,page:visual.page,label:file.name+' · p. '+visual.page};
  }
  function syncSource(force=false){
    const pane=$('#pdfPane'),right=$('#rightWorkspace');
    const page=active?.planSaved?currentPage(active):null;
    const visual=validatedVisual(inspectedSource)||validatedVisual(page);
    const url=visual&&sourceUrl(active.id,visual);
    const open=Boolean(url&&active?.pdfOpen!==false);
    const wasHidden=pane.hidden;
    $('#pdfToggle').disabled=!url;
    $('#pdfToggle').textContent=open?'Hide PDF':'Show PDF';
    $('#pdfToggle').setAttribute('aria-expanded',String(open));
    pane.hidden=!open;$('#rowSplitter').hidden=!open;right.classList.toggle('source-opened',open);
    if(!url){
      if(sourceShown)pdfViewer.clear();sourceShown=null;
      $('#pdfExternal').removeAttribute('href');return;
    }
    $('#pdfPageTitle').textContent=visual.label;$('#pdfExternal').href=url;
    if(open){pdfViewer.show(url,visual,force||wasHidden);sourceShown=url;}
  }
  function inspectSource(visual,{reopen=false}={}){
    const checked=validatedVisual(visual);
    if(!checked)return false;
    inspectedSource=checked;
    if(reopen){active.pdfOpen=true;save();}
    syncSource(true);return true;
  }
  function followLesson(){
    inspectedSource=null;syncSource(true);
  }
  function toggleSource(){
    if(!active||$('#pdfToggle').disabled)return;
    active.pdfOpen=$('#pdfPane').hidden;save();syncSource(true);
  }
  $('#pdfToggle').onclick=toggleSource;$('#pdfClose').onclick=toggleSource;
  const filesFor = book => materialCache.get(book.id)||[];
  const lessonPages = book => studyPages(book,filesFor(book));
  const currentPage = book => lessonPages(book)[book.pageIndex??0] ||
    (book.id==='calculus'&&materialCache.has(book.id)&&!filesFor(book).length&&!book.sampleDone ? {materialId:'sample',page:4,label:'Lecture 02 · p. 4'} : undefined);
  const currentTopic = book => book.planSaved ? book.plan?.topics[book.topicIndex??0] : undefined;
  const courseHeading = book => {
    if(!book.planSaved)return 'Course setup';
    if(!materialCache.has(book.id))return 'Loading your study material…';
    const page=currentPage(book);
    if(page)return (currentTopic(book)?.title||'Study material')+' · '+page.label;
    return unplannedIds(book,filesFor(book)).length?'Waiting for study-plan update':'Course pages complete';
  };
  const progress = book => {
    const theory=book.totalPages>0 ? (book.studiedPageCount||0)/book.totalPages : (book.topics?(book.theoryDone||0)/book.topics:0);
    const practice=book.topics?(book.practiceDone||0)/(book.topics*3):0;
    return Math.round(50*(Math.min(1,theory)+Math.min(1,practice)));
  };

  function syncPlanButtons(){
    if(!active)return;
    const waiting=materialCache.has(active.id)&&unplannedIds(active,filesFor(active)).length>0;
    const busy=planJobs.has(active.id);
    const button=$('#makePlanButton'), review=$('#plannerButton'), status=$('#planUpdateStatus');
    review.hidden=!active.plan||(!waiting&&!busy);
    review.textContent='Review existing plan';
    button.disabled=busy||uploading.has(active.id);
    button.textContent=busy?'Updating…':waiting&&active.plan?'Retry plan':active.plan?'Study plan':'Generate plan';
    button.title=busy?'Updating study plan':waiting&&active.plan?'Retry study plan update':active.plan?'Review study plan':'Generate study plan';
    button.setAttribute('aria-label',button.title);
    const message=busy?'Generating only the new material’s study plan. Existing progress is safe.':active.planError?active.planError:waiting?'New materials are waiting to be added to the study plan.':'';
    status.textContent=message;status.hidden=!message;
    $('#progressDetails').classList.toggle('has-update',Boolean(message));
    $('#progressDetails').querySelector('summary').title=message||'Show course progress details';
  }

  async function ensurePlan(book,{manual=false}={}){
    if(planJobs.has(book.id))return planJobs.get(book.id);
    if(!materialCache.has(book.id))return;
    if(!unplannedIds(book,filesFor(book)).length&&!(manual&&!book.plan&&book.id==='calculus'&&!filesFor(book).length))return;
    const task=(async()=>{
      try{
        // Snapshot only new IDs. A later upload may add another iteration.
        do{
          if(!notebooks.includes(book))return;
          const files=filesFor(book), ids=unplannedIds(book,files);
          const previousTopics=(book.plan?.topics||[]).slice(-100).map(({title,description,source})=>({title,description:String(description||'').slice(0,400),source}));
          const done=new Set(book.completedPages||[]);
          const completedSources=materialPages(files).filter(p=>done.has(pageKey(p))).map(p=>p.label).slice(-250);
          const payload={notebookId:book.id,language:book.language||'en',goal:book.goal||'',materialIds:ids,existingMaterialIds:book.plannedMaterialIds||[],previousTopics,completedSources};
          if(!ids.length&&manual&&!book.plan&&book.id==='calculus')delete payload.materialIds;
          const response=await fetch('./api/plan',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
          const data=await response.json();
          if(!response.ok)throw new Error(data.error||'Could not update study plan.');
          if(!notebooks.includes(book))return;
          const latest=filesFor(book);
          if(ids.some(id=>!latest.some(file=>file.id===id)))continue;
          applyPlanUpdate(book,data,latest);
          delete book.planError;
          save();
          if(active===book){
            renderMainIntro();renderProgress();
            if($('#planDialog').open)renderPlanDialog();
          }
        }while(unplannedIds(book,filesFor(book)).length);
      }catch(error){
        book.planError='Study plan update failed: '+error.message+' Your existing plan and progress were preserved. Use Retry plan update.';
        save();
        if(manual)alert(book.planError);
      }
    })();
    planJobs.set(book.id,task);
    if(active===book)syncPlanButtons();
    try{await task;}finally{
      planJobs.delete(book.id);
      if(active===book){syncPlanButtons();renderProgress();}
    }
  }

  function element(tag,className,content){
    const el=document.createElement(tag);
    if(className)el.className=className;
    if(content!==undefined)el.textContent=content;
    return el;
  }
  function renderLibrary(){
    const grid=$('#notebookGrid'),query=$('#librarySearch').value.trim().toLowerCase();
    grid.replaceChildren();
    $('#notebookCount').textContent=notebooks.length+' '+(notebooks.length===1?'notebook':'notebooks')+' in your workspace';
    const shown=notebooks.filter(book=>String(book.title).toLowerCase().includes(query));
    for(const book of shown){
      const card=element('button','notebook-card');
      const pct=progress(book);
      const top=element('div','notebook-card-top');
      const icon=element('span','notebook-icon');
      icon.setAttribute('aria-hidden','true');
      const status=element('span','notebook-status',pct===100?'Complete':book.planSaved?'In progress':book.status||'Draft');
      status.dataset.state=pct===100?'complete':book.planSaved?'active':'draft';
      top.append(icon,status);
      const title=element('strong','notebook-title',book.title);
      const details=element('small','notebook-detail',book.totalPages?book.totalPages+' pages · '+(book.topics||0)+' topics':(book.topics||0)+' topics');
      const footer=element('div','notebook-card-footer');
      footer.append(element('span','',pct+'% complete'),element('span','card-open','Open →'));
      const track=element('span','progress-track');track.setAttribute('aria-hidden','true');
      const fill=element('span','progress-fill');fill.style.display='block';fill.style.width=pct+'%';track.append(fill);
      card.append(top,title,details,track,footer);
      card.onclick=()=>navigate(book.id);
      const shell=element('div','notebook-card-shell');
      const remove=element('button','card-delete','Delete');
      remove.type='button';remove.setAttribute('aria-label','Delete '+book.title);remove.title='Delete notebook';
      remove.onclick=()=>deleteNotebook(book,remove);
      shell.append(card,remove);grid.append(shell);
    }
    if(!shown.length){
      const empty=element('div','library-empty');
      empty.append(element('strong','',query?'No matching notebooks':'Create your first notebook'),element('p','',query?'Try a different search.':'Add your notes or lecture slides to begin.'));
      if(!query){const b=element('button','primary-button','New notebook');b.onclick=()=>$('#newNotebook').click();empty.append(b);}
      grid.append(empty);
    }
  }
  $('#librarySearch').addEventListener('input',renderLibrary);

  function renderEmptyChat(target){
    const box=element('div',target==='main'?'chat-empty main-empty':'chat-empty side-empty');
    const badge=element('span','empty-icon');badge.setAttribute('aria-hidden','true');
    box.append(badge);
    if(target==='main'){
      box.append(element('h3','','Ready when you are.'),element('p','','Study your material step by step, with explanations, equations and source references.'));
      const button=element('button','primary-button',active?.planSaved?'Start studying':'Add study material');
      button.type='button';button.onclick=()=>active?.planSaved?sendMessage('main','Teach the current page in my notes.'):$('#materialsButton').click();
      box.append(button);
    }else{
      box.append(element('h3','','Follow your curiosity.'),element('p','','Ask why a formula works, compare ideas, or explore an example without interrupting the main lesson.'));
    }
    panes[target].log.append(box);
  }

  async function loadMaterials(book, {autoPlan=true}={}) {
    const response = await fetch(`./api/notebooks/${encodeURIComponent(book.id)}/materials`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not load materials.');
    if(!notebooks.includes(book))return;
    materialCache.set(book.id, data.materials);
    reconcileNotebook(book,data.materials); save();
    if (active === book) { renderMaterials(); renderMainIntro(); renderProgress(); }
    if(autoPlan&&!uploading.has(book.id))await ensurePlan(book);
  }

  function renderMainIntro() {
    if (!active) return;
    const log = panes.main.log;
    const oldScroll = log.scrollTop;
    $('#topicTitle').textContent = courseHeading(active);
    $('#sourceActions').hidden = true;
    syncPlanButtons();
    log.replaceChildren();
    const messages=active.messages?.main||[];
    if(!messages.length)renderEmptyChat('main');
    messages.forEach(message=>showMessage('main',message));
    log.scrollTop = oldScroll;
    updatePending('main');
    renderLessonControls();
    syncSource();
  }

  function renderMaterials() {
    const items = materialCache.get(active.id) || [];
    $('#materialCount').textContent = items.length;
    const list = $('#materialsList');
    list.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('p'); empty.textContent = 'No uploads yet.'; list.append(empty);
    }
    for (const item of items) {
      const row = document.createElement('div'); row.className = 'material-row';
      const label = document.createElement('span'); label.textContent = `${item.name} · ${item.pages} ${item.pages === 1 ? 'page' : 'pages'}${item.type === 'pdf' && !item.visualStored ? ' · re-upload to show original pages' : ''}`;
      const remove = document.createElement('button'); remove.className = 'danger-button'; remove.textContent = 'Remove';
      remove.onclick = async () => {
        if (!confirm(`Remove ${item.name} from this notebook?`)) return;
        const response = await fetch(`./api/notebooks/${encodeURIComponent(active.id)}/materials`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ materialId: item.id }) });
        if (!response.ok) { $('#uploadStatus').textContent = 'Could not remove this material.'; return; }
        await loadMaterials(active);
      };
      row.append(label, remove); list.append(row);
    }
    renderNotesPane();
  }

  function renderNotesPane() {
    if (!active) return;
    const items = materialCache.get(active.id) || [];
    const content = $('#notesContent'); content.replaceChildren();
    if (!items.length) { const empty = document.createElement('p'); empty.textContent = 'No notes yet. Add material to this notebook.'; content.append(empty); return; }
    for (const item of items) {
      const button = document.createElement('button'); button.className = 'note-entry'; button.textContent = `${item.name} · ${item.pages} page(s)`;
      button.onclick = async () => {
        content.replaceChildren();
        const loading = document.createElement('p'); loading.textContent = 'Opening notes…'; content.append(loading);
        try {
          const response = await fetch(`./api/notebooks/${encodeURIComponent(active.id)}/materials?materialId=${encodeURIComponent(item.id)}`);
          const data = await response.json(); if (!response.ok) throw new Error(data.error);
          content.replaceChildren();
          const back = document.createElement('button'); back.className = 'secondary-button'; back.textContent = '← All notes'; back.onclick = renderNotesPane; content.append(back);
          const title = document.createElement('h3'); title.textContent = item.name; content.append(title);
          for (const page of data.material.pages) {
            const heading = document.createElement('h4'); heading.textContent = `Page ${page.page}`;
            const text = document.createElement('p'); text.className = 'note-text'; text.textContent = page.text;
            content.append(heading, text);
          }
        } catch (error) { loading.textContent = error.message || 'Could not open notes.'; }
      };
      content.append(button);
    }
  }

  function setNotesPane(open) {
    if(open&&isDictating(panes.side.input))stopDictation({discardPending:true});
    $('#sideChatPane').hidden = open;
    $('#notesPane').hidden = !open;
    $('#notesPaneButton').setAttribute('aria-pressed', String(open));
    $('#notesPaneButton').textContent = open ? 'Explore Deeper Chat' : 'Notes';
    $('#notesPaneButton').title = open ? 'Return to the side chat' : 'Open uploaded notes';
    if (open) renderNotesPane();
  }

  function renderDiagnostics(){
    const d=active?.lastDiagnostics;$('#aiDiagnostics').textContent=d?JSON.stringify(d,null,2):'No AI requests yet.';
    const signals=Object.values(active?.learningSignals||{});$('#learningAnalytics').textContent='Confirmed pages: '+signals.filter(s=>s.confirmed).length+' · Re-explanations: '+signals.reduce((n,s)=>n+(s.reexplanations||0),0);
  }
  function renderProgress() {
    renderDiagnostics();
    if(active.plan){const s=practiceStats(active);active.practiceDone=s.done;active.mastery=s.mastery;}
    $('#overallProgress').textContent=progress(active)+'%';
    $('#progressFill').style.width=progress(active)+'%';
    $('#progressFill').parentElement.setAttribute('role','progressbar');
    $('#progressFill').parentElement.setAttribute('aria-label','Course progress');
    $('#progressFill').parentElement.setAttribute('aria-valuemin','0');
    $('#progressFill').parentElement.setAttribute('aria-valuemax','100');
    $('#progressFill').parentElement.setAttribute('aria-valuenow',String(progress(active)));
    const tracked=Array.isArray(active.completedPages);
    $('#theoryLabel').textContent=tracked?'pages studied':'theory covered';
    $('#theoryCount').textContent=tracked?(active.studiedPageCount||0)+'/'+(active.totalPages||0):(active.theoryDone||0)+'/'+active.topics;
    $('#practiceCount').textContent=(active.practiceDone||0)+'/'+(active.topics*3);
    $('#masteryCount').textContent=active.mastery||0;
    const count=active.totalPages||0,page=currentPage(active);
    const duplicateCount=Object.keys(active.duplicateMaterials||{}).length;
    $('#progressStatus').textContent=active.planSaved&&count
      ? (active.studiedPageCount||0)+' of '+count+' pages studied'+(page?' · next page '+page.page:' · no remaining assigned pages')+(active.skippedPageCount?' · '+active.skippedPageCount+' skipped':'')+(duplicateCount?' · '+duplicateCount+' duplicate file(s) omitted':'')
      : active.status||'Draft';
    syncPlanButtons();
  }

  function renderMode() {
    for (const button of $$('[data-mode]')) {
      const selected = button.dataset.mode === (active.mode ?? 'material');
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', selected);
    }
  }

  function showMessage(target, message) {
    panes[target].log.querySelector('.chat-empty')?.remove();
    const wrapper = document.createElement('div');
    wrapper.className = `message ${message.kind}`;
    const avatar = document.createElement('div');
    avatar.className = target === 'side' ? 'message-avatar side-avatar' : 'message-avatar';
    avatar.textContent = message.kind === 'learner' ? 'Y' : target === 'side' ? '✦' : 'L';
    avatar.setAttribute('aria-hidden','true');
    const body = document.createElement('div');
    body.className = 'message-body';
    const identity=element('div','message-identity',message.kind==='learner'?'You':message.kind==='notice'?'Notice':target==='side'?'Explore Deeper':'Learn');
    if(message.lesson)identity.append(element('span','lesson-tag','Lesson'));
    body.append(identity);
    const text = document.createElement('div');
    if (message.kind === 'tutor') {
      text.className = 'vt-formatted';
      text.append(renderAnswer(document, String(message.text || '')));
    } else {
      text.className = 'plain-message';
      text.textContent = message.text;
    }
    body.append(text);
    if (message.visual?.materialId) {
      const url = sourceUrl(active.id, message.visual);
      if (url) {
        const link = document.createElement('a');
        link.className = 'source-reference';
        link.href = url; link.target = '_blank'; link.rel = 'noopener';
        link.textContent = 'Source · ' + message.visual.label;
        link.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;if(inspectSource(message.visual,{reopen:true})){event.preventDefault();followRevision++;}});
        body.append(link);
      }
    }
    if (message.outside || message.evidence) {
      const citation = document.createElement('div');
      citation.className = 'evidence';
      citation.textContent = message.outside ? 'Beyond your material · model background knowledge' : message.evidence.label;
      if (message.evidence) {
        const quote = document.createElement('q');
        quote.textContent = message.evidence.quote;
        citation.append(quote);
      }
      body.append(citation);
    }
    wrapper.append(avatar, body);
    panes[target].log.append(wrapper);
    return wrapper;
  }

  function appendMessage(book, target, message) {
    const log = panes[target].log;
    const history = (book.messages ??= {});
    (history[target] ??= []).push(message);
    if (active === book) {
      const row=showMessage(target,message);
      if(message.kind==='tutor'){
        // Position the beginning of the newly generated answer inside its own pane.
        // Do not scroll the surrounding workspace or the PDF viewer.
        log.scrollTop=Math.max(0,log.scrollTop+row.getBoundingClientRect().top-log.getBoundingClientRect().top-12);
      }else{
        log.scrollTop=log.scrollHeight;
      }
    }
    save();
  }

  function updatePending(target) {
    const { log, send } = panes[target];
    log.querySelector('.chat-status')?.remove();
    const busy = pending.has(`${active.id}/${target}`);
    send.disabled = busy;
    if (busy) {
      const status = document.createElement('p');
      status.className = 'chat-status';
      status.setAttribute('role', 'status');
      status.append(element('span','thinking-dot'),element('span','','Preparing your explanation…'));
      log.append(status);
      log.scrollTop = log.scrollHeight;
    }
  }

  function renderRoute(focus = false) {
    stopDictation({discardPending:true});
    inspectedSource=null;followRevision++;
    if (active) {
      active.scroll = Object.fromEntries(Object.entries(panes).map(([name, pane]) => [name, pane.log.scrollTop]));
      save();
    }
    active = notebooks.find((book) => location.hash === `#notebook/${book.id}`);
    document.body.classList.toggle('notebook-open', Boolean(active));
    $('#library').hidden = Boolean(active);
    $('#notebookWorkspace').hidden = !active;
    if (!active) {
      syncSource();
      document.body.classList.remove('focus-mode');
      renderLibrary();
      if (focus) $('#libraryTitle').focus({ preventScroll: true });
      return;
    }

    setNotesPane(false);

    $('#notebookTitle').textContent = active.title;
    $('#notebookTitle').title = active.title;
    $('#progressDetails').open=false;
    $('#topicTitle').textContent = courseHeading(active);
    $('#sourceActions').hidden = true;
    syncPlanButtons();
    $('#languageSelect').value = active.language ?? 'en';
    renderProgress();
    renderMode();
    for (const [target, pane] of Object.entries(panes)) {
      pane.log.replaceChildren();
      pane.input.value = active.drafts?.[target] ?? '';
      const messages = active.messages?.[target] ?? [];
      if(!messages.length)renderEmptyChat(target);
      messages.forEach((message) => showMessage(target, message));
      pane.log.scrollTop = active.scroll?.[target] ?? (messages.length ? pane.log.scrollHeight : 0);
      updatePending(target);
    }
    renderLessonControls();
    renderMaterials();
    syncSource();
    loadMaterials(active).catch(() => { if (active) $('#uploadStatus').textContent = 'Could not load materials from the local server.'; });
    if (focus) $('#notebookTitle').focus({ preventScroll: true });
  }

  function navigate(id) {
    history.pushState(null, '', id ? `#notebook/${id}` : location.pathname + location.search);
    renderRoute(true);
  }

  $('#backToLibrary').onclick = () => navigate();
  $('#materialsButton').onclick = () => { $('#uploadStatus').textContent = ''; $('#materialsDialog').showModal(); loadMaterials(active).catch((error) => { $('#uploadStatus').textContent = error.message; }); };
  $('#notesPaneButton').onclick = () => setNotesPane($('#notesPane').hidden);
  $('#closeNotesPane').onclick = () => setNotesPane(false);
  $('#addNotesFromPane').onclick = () => $('#materialsButton').click();
  $('#pasteNotesButton').onclick=async()=>{
    const book=active,content=$('#pasteNotes').value.trim();if(!book||!content||uploading.has(book.id))return;
    const button=$('#pasteNotesButton');button.disabled=true;uploading.add(book.id);
    try{
      const r=await fetch('./api/notebooks/'+encodeURIComponent(book.id)+'/materials',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:($('#pasteTitle').value.trim()||'Pasted notes').slice(0,160),type:'txt',content})});
      const d=await r.json();if(!r.ok)throw Error(d.error);
      $('#pasteNotes').value='';$('#pasteTitle').value='';$('#uploadStatus').textContent='Notes saved. Generating study plan…';
      uploading.delete(book.id);await loadMaterials(book);
    }catch(e){$('#uploadStatus').textContent=e.message;}finally{uploading.delete(book.id);button.disabled=false;}
  };
  let assessmentBook=null,assessmentQuestion=null,assessmentBusy=false,weakMode=false;
  const assessmentTypes=['why','what-if','own-words','spot-the-mistake'];
  function eligibleTopics(book){return (book.plan?.topics||[]).filter(t=>filesFor(book).some(f=>f.id===t.sourceMaterialId&&(f.pageNumbers||[]).includes(t.sourcePage)));}
  function refreshAssessment(){
    const book=assessmentBook;if(!book)return;
    const topics=eligibleTopics(book),select=$('#assessmentTopic'),selected=select.value;
    select.replaceChildren();
    for(const t of topics){const opt=element('option','',t.title);opt.value=topicKey(t);select.append(opt);}
    if(topics.some(t=>topicKey(t)===selected))select.value=selected;
    const list=$('#weakTopicsList');list.replaceChildren();
    const weak=weakTopics(book,topics);
    $('#weakCount').textContent=weak.length+' weak topic(s) · '+topics.filter(t=>topicStats(book,t).attempts===0).length+' unassessed';
    for(const t of topics){
      const s=topicStats(book,t),row=element('div','assessment-topic-row'),button=element('button','secondary-button',t.title);
      button.type='button';button.disabled=assessmentBusy;button.onclick=()=>{select.value=topicKey(t);weakMode=false;generateQuestion();};
      row.append(button,element('span','',s.score===null?'Not assessed':s.score+'% · '+s.attempts+' attempt(s)'+(s.score<70?' · Weak':'')));list.append(row);
    }
    if(!topics.length)list.append(element('p','','Upload readable material and generate a study plan first.'));
    $('#practiceWeak').disabled=assessmentBusy||!weak.length;$('#newQuestion').disabled=assessmentBusy||!topics.length;
    $('#markAnswer').disabled=assessmentBusy||!assessmentQuestion||assessmentQuestion.marked;
    select.disabled=assessmentBusy;$('#assessmentLanguage').disabled=assessmentBusy||Boolean(assessmentQuestion&&!assessmentQuestion.marked);
  }
  async function assessmentRequest(body){
    const r=await fetch('./api/assessment',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    const d=await r.json();if(!r.ok)throw Error(d.error||'Assessment failed.');return d;
  }
  async function generateQuestion(){
    if(assessmentBusy||!assessmentBook)return;
    const book=assessmentBook,topics=eligibleTopics(book);
    if(weakMode){const weak=weakTopics(book,topics);if(!weak.length){weakMode=false;$('#assessmentStatus').textContent='No assessed weak topics remain. Practise any topic to continue.';refreshAssessment();return;}$('#assessmentTopic').value=topicKey(weak[0].topic);}
    const t=topics.find(t=>topicKey(t)===$('#assessmentTopic').value);if(!t)return;
    if(assessmentQuestion&&!assessmentQuestion.marked&&$('#assessmentAnswer').value.trim()&&!confirm('Replace this unanswered question and draft?'))return;
    const language=$('#assessmentLanguage').value;
    assessmentBusy=true;refreshAssessment();$('#assessmentStatus').textContent='Generating a source-grounded reasoning question…';
    try{
      const attempts=topicStats(book,t).attempts;
      const type=assessmentTypes[attempts%assessmentTypes.length];
      const data=await assessmentRequest({action:'question',notebookId:book.id,materialId:t.sourceMaterialId,page:t.sourcePage,topic:t.title,type,language,avoid:(book.assessments||[]).filter(a=>a.topicKey===topicKey(t)).slice(-5).map(a=>a.question)});
      assessmentQuestion={...data,topic:t,language};$('#assessmentQuestion').textContent=data.question;$('#assessmentQuestionSource').textContent=data.type+' · '+data.evidence.label;
      $('#assessmentAnswer').value='';$('#assessmentFeedback').replaceChildren();$('#assessmentWork').hidden=false;
      $('#assessmentStatus').textContent='Answer in your own words.';$('#assessmentAnswer').focus();
    }catch(e){$('#assessmentStatus').textContent=e.message;}finally{assessmentBusy=false;refreshAssessment();}
  }
  function openAssessment(){
    if(!active||assessmentBusy)return;
    assessmentBook=active;assessmentQuestion=null;weakMode=false;$('#assessmentLanguage').value=active.language||'en';$('#assessmentWork').hidden=true;$('#assessmentStatus').textContent='Choose a topic or practise your weak topics.';$('#assessmentFeedback').replaceChildren();
    $('#assessmentDialog').showModal();refreshAssessment();
    if(!materialCache.has(active.id))loadMaterials(active).then(refreshAssessment).catch(e=>{$('#assessmentStatus').textContent=e.message;});
  }
  $('#assessmentButton').onclick=openAssessment;
  $('#newQuestion').onclick=()=>generateQuestion();
  $('#assessmentTopic').onchange=()=>{weakMode=false;};
  $('#practiceWeak').onclick=()=>{weakMode=true;generateQuestion();};
  $('#markAnswer').onclick=async()=>{
    const q=assessmentQuestion,book=assessmentBook,answer=$('#assessmentAnswer').value.trim();if(!q||q.marked||assessmentBusy||!answer)return;
    assessmentBusy=true;refreshAssessment();$('#assessmentStatus').textContent='Marking your reasoning…';
    try{
      const result=await assessmentRequest({action:'mark',notebookId:book.id,id:q.id,language:q.language,answer});
      q.marked=true;recordAssessment(book,q.topic,result,q.question,answer);const s=practiceStats(book);book.practiceDone=s.done;book.mastery=s.mastery;save();
      const feedback=$('#assessmentFeedback');feedback.replaceChildren();
      const hi=q.language==='hi';feedback.append(element('h3','',result.score+' / 100'),element('strong','',hi?'क्या सही था':'What was right'),element('p','',result.right),element('strong','',hi?'क्या छूट गया':'What was missing'),element('p','',result.missing));
      for(const c of result.criteria)feedback.append(element('p','',c.points+'/2 · '+c.criterion+' — '+c.feedback));
      feedback.append(element('strong','',result.evidence.label),element('blockquote','','“'+result.evidence.quote+'”'));
      const view=element('button','secondary-button',hi?'स्रोत देखें':'View source page');view.onclick=()=>{if(active===book&&inspectSource(result.evidence,{reopen:true}))$('#assessmentDialog').close();};if(filesFor(book).find(f=>f.id===result.evidence.materialId)?.visualStored)feedback.append(view);
      $('#assessmentStatus').textContent=hi?'मूल्यांकन पूरा हुआ।':'Marked. Weak topics and progress updated.';
      if(active===book)renderProgress();
    }catch(e){$('#assessmentStatus').textContent=e.message;}finally{assessmentBusy=false;refreshAssessment();}
  };
  $('#assessmentDialog').addEventListener('cancel',e=>{if(assessmentBusy)e.preventDefault();});
  $('#assessmentClose').onclick=()=>{if(!assessmentBusy)$('#assessmentDialog').close();};
  $('#importWebsite').onclick = async () => {
    const address = $('#websiteUrl').value.trim(); if (!address||!active) return;
    const book=active;
    $('#uploadStatus').textContent = 'Importing website…';
    try {
      const response = await fetch(`./api/notebooks/${encodeURIComponent(book.id)}/materials`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: address.slice(0, 160), type: 'url', content: address }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      $('#uploadStatus').textContent = 'Website is ready. Updating study plan…'; $('#websiteUrl').value = ''; await loadMaterials(book);
    } catch (error) { $('#uploadStatus').textContent = error.message; }
  };
  const deletingNotebooks=new Set();
  async function deleteNotebook(book,button){
    if(!book||deletingNotebooks.has(book.id))return;
    if(planJobs.has(book.id)||uploading.has(book.id)||pending.has(book.id+'/main')||pending.has(book.id+'/side')){
      alert('Wait for the current upload, plan update or tutor reply to finish before deleting this notebook.');return;
    }
    if(!confirm('Delete “'+book.title+'” and all its uploaded materials and chats? This cannot be undone.'))return;
    deletingNotebooks.add(book.id);if(button)button.disabled=true;
    try{
      const response=await fetch('./api/notebooks/'+encodeURIComponent(book.id),{method:'DELETE'});
      if(!response.ok)throw Error('Could not delete the notebook.');
      const index=notebooks.indexOf(book);if(index>=0)notebooks.splice(index,1);
      materialCache.delete(book.id);save();
      if(active===book)navigate();else renderLibrary();
    }catch{alert('Could not delete the notebook. Try again.');}
    finally{deletingNotebooks.delete(book.id);if(button)button.disabled=false;}
  }
  $('#deleteNotebook').onclick=()=>deleteNotebook(active,$('#deleteNotebook'));

  $('#materialFiles').onchange = async (event) => {
    const book = active;
    const input = event.target;
    const files = [...input.files];
    if(!book||!files.length)return;
    input.disabled = true;
    uploading.add(book.id);syncPlanButtons();
    for (const file of files) {
      const type = file.name.toLowerCase().split('.').pop();
      if (!['pdf', 'docx', 'png', 'jpg', 'jpeg', 'webp', 'md', 'txt'].includes(type)) { $('#uploadStatus').textContent = `${file.name}: Unsupported file type.`; continue; }
      if (file.size > (['txt', 'md'].includes(type) ? 500_000 : 8_000_000)) { $('#uploadStatus').textContent = `${file.name}: File is too large.`; continue; }
      $('#uploadStatus').textContent = `Reading ${file.name}…`;
      try {
        const content = !['txt', 'md'].includes(type) ? await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = reject; reader.readAsDataURL(file); }) : await file.text();
        const response = await fetch(`./api/notebooks/${encodeURIComponent(book.id)}/materials`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: file.name, type, content }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Upload failed.');
        $('#uploadStatus').textContent = `${file.name} is ready. Preparing study plan…`;
        await loadMaterials(book,{autoPlan:false});
      } catch (error) { $('#uploadStatus').textContent = `${file.name}: ${error.message}`; }
    }
    input.value = ''; input.disabled = false;
    uploading.delete(book.id);
    await ensurePlan(book);
    if(active===book)$('#uploadStatus').textContent=book.planError||'Study materials and study plan are up to date.';
  };
  window.addEventListener('popstate', () => renderRoute(true));
  window.addEventListener('pagehide', () => {
    stopDictation({discardPending:true});
    if (!active) return;
    active.scroll = Object.fromEntries(Object.entries(panes).map(([name, pane]) => [name, pane.log.scrollTop]));
    save();
  });
  $('#newNotebook').onclick = () => $('#newNotebookDialog').showModal();
  $('#createNotebook').onclick = () => {
    const title = $('#newNotebookName').value.trim() || 'New study notebook';
    const book = { id: crypto.randomUUID(), title, goal: $('#newNotebookGoal').value.trim(), topics: 0, status: 'Draft' };
    notebooks.push(book);
    save();
    $('#newNotebookDialog').close();
    $('#newNotebookName').value = '';
    $('#newNotebookGoal').value = '';
    navigate(book.id);
  };
  for (const button of $$('[data-close]')) {
    button.onclick = () => $('#' + button.dataset.close).close();
  }
  $('#plannerButton').onclick = () => { renderPlanDialog(); $('#planDialog').showModal(); };
  $('#makePlanButton').onclick=async()=>{
    const book=active;if(!book)return;
    if(!materialCache.has(book.id))await loadMaterials(book,{autoPlan:false});
    if(unplannedIds(book,filesFor(book)).length||!book.plan)await ensurePlan(book,{manual:true});
    if(active!==book)return;
    if(book.plan){renderPlanDialog();$('#planDialog').showModal();}
    else if(!filesFor(book).length&&book.id!=='calculus')alert('Upload a PDF or other study material first.');
  };
  $('#savePlanButton').onclick=()=>{
    if(!active?.plan)return;
    active.planSaved=true;save();renderMainIntro();renderProgress();$('#planDialog').close();
  };
  function renderPlanDialog() {
    const roadmap = $('#roadmap'); roadmap.replaceChildren();
    const plan = active?.plan;
    $('#planStatus').textContent = active?.planSaved ? 'Automatically saved · your earlier progress is preserved.' : plan ? 'Review and save to begin teaching.' : 'No plan yet.';
    $('#savePlanButton').hidden = !plan || active?.planSaved;
    if (!plan) return;
    $('#planIntro').textContent = plan.summary || 'Proposed sequence based on your uploaded material.';
    plan.topics.forEach((topic, index) => {
      const row = document.createElement('div'); row.className = 'roadmap-item';
      const number = document.createElement('span'); number.textContent = String(index + 1).padStart(2, '0');
      const description = document.createElement('div');
      const title = document.createElement('strong'); title.textContent = topic.title;
      const detail = document.createElement('small'); detail.textContent = topic.description;
      const sourceStatus=document.createElement('span'); sourceStatus.className='topic-source-status';
      const done=new Set(active.completedPages||[]),anchor=topic.sourceMaterialId+':'+topic.sourcePage;
      sourceStatus.textContent=(topic.source||'')+(done.has(anchor)?' · source page studied':'');
      description.append(title, detail,sourceStatus); row.append(number, description); roadmap.append(row);
    });
  }
  $('#sourceButton').onclick = () => $('#sourceDialog').showModal();
  $('#languageSelect').onchange = (event) => { active.language = event.target.value; save(); };
  for (const button of $$('[data-mode]')) {
    button.onclick = () => { active.mode = button.dataset.mode; renderMode(); save(); };
  }

  function renderLessonControls() {
    panes.main.log.querySelector('.checkpoint')?.remove();
    if (!active.planSaved || !currentPage(active) || pending.has(`${active.id}/main`)) return;
    if (currentPage(active).unreadable) {
      const notice = document.createElement('div');
      notice.className = 'checkpoint';
      const message = document.createElement('p');
      message.textContent = `${currentPage(active).label} has no readable text or stored visual. Re-upload the PDF to recover this page.`;
      const skip = document.createElement('button');
      skip.className = 'checkpoint-button stop';
      skip.dataset.action = 'stop';
      skip.textContent = 'Skip this page for now';
      notice.append(message, skip);
      panes.main.log.append(notice);
      return;
    }
    const page=currentPage(active);
    if (!active.messages?.main?.some(message=>message.lesson&&(message.pageKey===pageKey(page)||(!message.pageKey&&message.visual?.materialId===page.materialId&&message.visual?.page===page.page)))) return;
    const template = panes.main.sample.find((node) => node.id === 'checkpoint');
    if (template) {
      const control = template.cloneNode(true);
      control.querySelector('.checkpoint-question strong').textContent = 'Do you understand this page?';
      control.querySelector('[data-action="next"]').textContent = 'Yes';
      panes.main.log.append(control);
    }
  }

  panes.main.log.addEventListener('click', (event) => {
    if (event.target.closest('.cite-button')) $('#sourceDialog').showModal();
    const button = event.target.closest('[data-action]');
    if (!button||!active||pending.has(active.id+'/main')) return;
    const { action } = button.dataset;
    if(!['next','again','stop'].includes(action))return;
    if(action==='stop'){
      finishPage(active,currentPage(active),filesFor(active),true);save();renderProgress();renderMainIntro();followLesson();return;
    }
    sendMessage('main',action==='again'?'Explain again':'Next');

  });

  for (const [target, pane] of Object.entries(panes)) {
    pane.input.oninput = () => { if (!active) return; (active.drafts ??= {})[target] = pane.input.value; save(); };
    installDictation(window, $('#'+target+'Mic'), pane.input, () => active?.language || 'en', $('#voiceStatus'));
    pane.send.onclick = () => sendMessage(target);
    pane.input.onkeydown = (event) => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        pane.send.click();
      }
    };
  }

  async function sendMessage(target, instruction) {
      const pane = panes[target];
      const book = active;
      if(!book)return;
      if(isDictating(pane.input)){
        $('#voiceStatus').textContent='Click the microphone to stop before sending.';
        $('#'+target+'Mic').title='Stop dictation before sending your message';return;
      }
      const value = instruction ?? pane.input.value.trim();
      const requestId = `${book.id}/${target}`;
      if (!value || pending.has(requestId)) return;
      const intent=detectIntent(value);
      if(target==='main'&&isLessonIntent(intent)&&!materialCache.has(book.id)){await loadMaterials(book);if(active!==book||pending.has(requestId))return;}
      if(target==='main'&&isLessonIntent(intent)&&!book.planSaved){appendMessage(book,target,{kind:'notice',text:'Upload materials first, or wait for the automatic study plan to finish.'});return;}
      if(target==='main'&&intent==='again')recordSignal(book,currentPage(book),'again');
      if(target==='main'&&navigationAction(intent,book,currentPage(book))==='advance'){
        const page=currentPage(book);recordSignal(book,page,'confirmed');
        if(page?.materialId==='sample'){book.sampleDone=true;book.theoryDone=book.topics;}else finishPage(book,page,filesFor(book),false);
        save();renderProgress();renderMainIntro();followLesson();
      }
      if(target==='main'&&isLessonIntent(intent)&&!currentPage(book)){appendMessage(book,target,{kind:'notice',text:'All assigned pages are complete. Add material or ask for a review.'});return;}
      const revision=++followRevision;
      const explicitPage=referencedPage(value,filesFor(book),inspectedSource||currentPage(book));
      if(explicitPage)inspectSource(explicitPage);
      else if(target==='main'&&(instruction||isLessonIntent(intent)))followLesson();
      const mode = target === 'main' ? 'material' : book.mode ?? 'material';
      const history = (book.messages?.[target] ?? [])
        .filter((message) => ['learner', 'tutor'].includes(message.kind) && message.mode === mode)
        .slice(-12).map((message) => ({ role: message.kind, text: message.text.slice(0, 1800) }));
      if (!instruction) {
        pane.input.value = '';
        (book.drafts ??= {})[target] = '';
      }
      pending.set(requestId, true);
      appendMessage(book, target, { text: value, kind: 'learner', mode });
      updatePending(target);
      if (target === 'main') renderLessonControls();
      let reply;
      const lessonPage=target==='main'&&book.planSaved?currentPage(book):null;
      const lessonIndex=book.pageIndex??0;
      const windowedPlan=target==='main'?planWindow(book):{plan:[],topicIndex:0};
      const done=new Set(book.completedPages||[]);
      const completedSources=materialPages(filesFor(book)).filter(p=>done.has(pageKey(p))).map(p=>p.label).slice(-100);
      try {
        const response = await fetch('./api/chat', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ notebookId: book.id, target, mode, language: book.language ?? 'en', pace: 'deep', message: value, history, ...windowedPlan, currentPage: lessonPage, referencedPage:explicitPage, completedSources, intent, memory:buildMemory(book,value), recentQuestions:history.filter(t=>t.role==='learner').slice(-4).map(t=>t.text) }),
        });
        const data = await response.json();
        if(data.diagnostics){book.lastDiagnostics=data.diagnostics;save();if(active===book)renderDiagnostics();}
      if (!response.ok || typeof data.answer !== 'string') {
          reply = { text: data.error ?? 'The tutor could not answer. Try again.', kind: 'notice' };
        } else {
          reply = { text: data.answer, evidence: data.evidence, visual: data.visual, outside: data.outside, kind: 'tutor', mode, lesson: data.lesson, topicIndex: book.topicIndex ?? 0, pageIndex:lessonIndex,pageKey:pageKey(lessonPage) };
        }
      } catch {
        reply = { text: 'The tutor server is unavailable. Open the preview from the Node server and try again.', kind: 'notice' };
      } finally {
        pending.delete(requestId);
        if (active === book) updatePending(target);
      }
      appendMessage(book, target, reply);
      if(active===book&&revision===followRevision){
        if(target==='main'&&reply.lesson)followLesson();
        else if(reply.visual&&!explicitPage)inspectSource(reply.visual);
        else syncSource();
      }
      if (active === book && target === 'main') {
        renderLessonControls();
      }
  }

  function setFocusMode(enabled) {
    document.body.classList.toggle('focus-mode', enabled);
    const label = enabled ? 'Exit full screen' : 'Enter full screen';
    $('#focusButton').querySelector('.sr-only').textContent = label;
    $('#focusButton').setAttribute('aria-label', label);
    $('#focusButton').title = label;
  }
  $('#focusButton').onclick = async () => {
    const enabled = !document.body.classList.contains('focus-mode');
    setFocusMode(enabled);
    try {
      if (enabled) await document.documentElement.requestFullscreen?.();
      else if (document.fullscreenElement) await document.exitFullscreen();
    } catch {
      // The in-page focus layout also works when fullscreen is unavailable.
    }
  };
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) setFocusMode(false);
  });
  document.addEventListener('click',event=>{
    for(const menu of [$('#progressDetails')])if(menu.open&&!menu.contains(event.target))menu.open=false;
  });
  for(const menu of [$('#progressDetails')])menu.addEventListener('toggle',()=>{
    if(menu.open)for(const other of [$('#progressDetails')])if(other!==menu)other.open=false;
  });
  document.addEventListener('keydown', (event) => {
    if(event.key!=='Escape')return;
    const open=[$('#progressDetails')].find(menu=>menu.open);
    if(open){open.open=false;open.querySelector('summary').focus();return;}
    if(!document.fullscreenElement)setFocusMode(false);
  });
  renderRoute();
})();
