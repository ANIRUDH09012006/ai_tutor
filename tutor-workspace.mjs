// Progressive enhancement for the local prototype. Do not change unknown
// frontend state or reparent its components. If the side pane cannot be
// identified confidently, leave the existing PDF viewer visible.
const modes=[['beginner','Beginner'],['balanced','Medium-paced'],['accelerated','Quick'],['deep','Deep']];
export function canonicalPace(value){
  const key=String(value||'').toLowerCase().trim().replace(/[\s-]+/g,'_');
  return ({beginner:'beginner',balanced:'balanced',medium:'balanced',medium_paced:'balanced',quick:'accelerated',accelerated:'accelerated',fast:'accelerated',deep:'deep'})[key]||null;
}
export function visualUrl(notebookId,visual){
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(notebookId||'')||!/^[a-f0-9-]{36}$/.test(visual?.materialId||'')||!Number.isInteger(visual.page)||visual.page<1)return null;
  if(!['pdf','png','jpg','jpeg','webp'].includes(visual.type))return null;
  return '/api/notebooks/'+notebookId+'/visual/'+visual.materialId+(visual.type==='pdf'?'#page='+visual.page+'&view=FitH':'');
}
function visible(el){const r=el.getBoundingClientRect();return r.width>30&&r.height>10;}
function inputs(doc){
  return [...doc.querySelectorAll('textarea,input[type=text],input:not([type]),[contenteditable=true]')].filter(el=>{
    if(el.closest('[data-vt-workspace],dialog,[role=dialog]')||!visible(el)||el.disabled||el.readOnly)return false;
    const hint=[el.placeholder,el.getAttribute('aria-label'),el.name,el.id,el.className].join(' ');
    return el.tagName==='TEXTAREA'||/chat|message|question|ask|composer|tutor/i.test(hint);
  });
}
function identifySide(win,doc){
  if(win.innerWidth<760)return null;
  const fields=inputs(doc).filter(el=>el.getBoundingClientRect().left>win.innerWidth*.45).sort((a,b)=>b.getBoundingClientRect().left-a.getBoundingClientRect().left);
  const side=fields[0];if(!side)return null;
  const all=inputs(doc);
  // Prefer a clearly named side-tutor pane, then a tall right-column ancestor
  // containing only that composer. Never dock inside the main chat or body.
  let candidate=null;
  for(let el=side.parentElement;el&&el!==doc.body;el=el.parentElement){
    const r=el.getBoundingClientRect();
    if(r.left<win.innerWidth*.40||r.width>win.innerWidth*.58||all.some(x=>x!==side&&el.contains(x)))break;
    if(r.height<win.innerHeight*.36||r.width<180)continue;
    candidate=el;
    const hint=[el.id,el.className,el.getAttribute('aria-label')].join(' ');
    if(/side.?chat|side.?tutor|right.?pane|right.?panel/i.test(hint))return el;
  }
  return candidate;
}
function makeButton(doc,label,title,click){
  const b=doc.createElement('button');b.type='button';b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.addEventListener('click',click);return b;
}
export function installWorkspace(win){
  if(win.__veritasWorkspace)return;win.__veritasWorkspace=true;
  const doc=win.document;let current=null,closed=false,dock=null,side=null,paceOverride=null,scheduled=false,lastNotebook=null,latestMain=0,lastLanguage='en';
  const dockedPaths=new Set();
  let recognition=null,activeMic=null;
  const toolbar=doc.createElement('div');toolbar.className='vt-workspace-tools';toolbar.dataset.vtWorkspace='tools';
  const paceLabel=doc.createElement('label');paceLabel.textContent='Learning mode ';
  const selector=doc.createElement('select');selector.title='Override the lesson learning mode for new messages';
  for(const [value,label] of [['','Use notebook setting'],...modes]){const option=doc.createElement('option');option.value=value;option.textContent=label;selector.append(option);}
  selector.addEventListener('change',()=>{paceOverride=canonicalPace(selector.value);});
  paceLabel.append(selector);toolbar.append(paceLabel);
  const toggle=makeButton(doc,'Open PDF','Open or close the source viewer',()=>{closed=!closed;refreshDock();});
  toggle.hidden=true;toolbar.append(toggle);
  const status=doc.createElement('span');status.className='vt-workspace-status';status.setAttribute('role','status');toolbar.append(status);
  function ensureToolbar(){
    if(!doc.body||toolbar.isConnected)return;
    doc.body.append(toolbar);
  }
  function buildDock(){
    const panel=doc.createElement('section');panel.className='vt-source-dock';panel.dataset.vtWorkspace='pdf';
    panel.setAttribute('aria-label','Current lesson source');
    const header=doc.createElement('header'),title=doc.createElement('strong');title.className='vt-source-title';header.append(title);
    const close=makeButton(doc,'Close','Close PDF viewer',()=>{closed=true;refreshDock();});header.append(close);
    const frameHost=doc.createElement('div');frameHost.className='vt-source-body';
    panel.append(header,frameHost);return panel;
  }
  function restoreInline(){for(const el of doc.querySelectorAll('[data-vt-inline-hidden]')){el.removeAttribute('data-vt-inline-hidden');}}
  function hideInline(){
    if(!side?.isConnected||!dock?.isConnected)return;
    for(const el of doc.querySelectorAll('iframe,object,embed,img')){
      if(el.closest('[data-vt-workspace]'))continue;
      try{
        const attr=el.getAttribute('src')||el.getAttribute('data');if(!attr)continue;
        const url=new URL(attr,win.location.href);
        if(url.origin===win.location.origin&&dockedPaths.has(url.pathname))el.setAttribute('data-vt-inline-hidden','');
      }catch{}
    }
  }
  function refreshDock(){
    ensureToolbar();toggle.hidden=!current;
    toggle.textContent=closed?'Open PDF':'Close PDF';
    toggle.setAttribute('aria-expanded',String(Boolean(current&&!closed)));
    if(!current){dock?.remove();side?.classList.remove('vt-side-split');side=null;restoreInline();return;}
    if(closed&&dock?.isConnected&&side?.isConnected){dock.hidden=true;side.classList.remove('vt-side-split');dockedPaths.add(current.url.split('#')[0]);hideInline();return;}
    const target=identifySide(win,doc);
    if(!target){
      dock?.remove();side?.classList.remove('vt-side-split');side=null;restoreInline();
      status.textContent='Source viewer: existing layout retained';return;
    }
    if(side!==target||!dock?.isConnected){
      side?.classList.remove('vt-side-split');dock?.remove();side=target;dock=buildDock();
      // An in-flow panel preserves existing side-chat controls and handlers.
      side.prepend(dock);
    }
    dockedPaths.add(current.url.split('#')[0]);
    if(closed){dock.hidden=true;side.classList.remove('vt-side-split');hideInline();return;}
    dock.hidden=false;side.classList.add('vt-side-split');
    const title=dock.querySelector('.vt-source-title'),host=dock.querySelector('.vt-source-body');
    title.textContent=(current.label||'Source')+' · Page '+current.page;
    if(host.dataset.url!==current.url){
      const view=doc.createElement(current.type==='pdf'?'iframe':'img');
      view.title='Current lesson source, page '+current.page;
      if(current.type==='pdf')view.setAttribute('aria-label',view.title);
      else view.alt=view.title;
      view.src=current.url;host.replaceChildren(view);host.dataset.url=current.url;
    }
    status.textContent='';hideInline();
  }
  function setCurrent(notebookId,visual){
    const url=visualUrl(notebookId,visual);
    if(!url){current=null;refreshDock();return;}
    current={...visual,url};refreshDock();
  }
  function insertTranscript(field,text){
    if(!field.isConnected)return;
    field.focus();
    if(field.isContentEditable){
      const existing=field.textContent||'';field.textContent=existing+(existing?' ':'')+text;
    }else{
      const existing=field.value||'';
      const start=field.selectionStart??existing.length,end=field.selectionEnd??start;
      const insert=(start&&!/\s$/.test(existing.slice(0,start))?' ':'')+text;
      const value=existing.slice(0,start)+insert+existing.slice(end);
      const proto=field.tagName==='TEXTAREA'?win.HTMLTextAreaElement.prototype:win.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto,'value').set.call(field,value);
      try{field.setSelectionRange(start+insert.length,start+insert.length);}catch{}
    }
    field.dispatchEvent(new win.Event('input',{bubbles:true}));field.dispatchEvent(new win.Event('change',{bubbles:true}));
  }
  const mics=new Map();
  function micFor(field){
    if(mics.has(field))return;
    const button=makeButton(doc,'🎙','Dictate a voice note into this message',()=>{
      const SpeechRecognition=win.SpeechRecognition||win.webkitSpeechRecognition;
      if(!SpeechRecognition){status.textContent='Voice input unavailable in this browser. Try Chrome or Edge.';return;}
      if(recognition){try{recognition.stop();}catch{}return;}
      let r;try{r=new SpeechRecognition();}catch{status.textContent='Voice recognition could not start.';return;}
      recognition=r;activeMic=button;
      r.lang=lastLanguage==='hi'||/^hi/i.test(doc.documentElement.lang)?'hi-IN':'en-IN';
      r.continuous=false;r.interimResults=false;
      r.onresult=e=>{const text=Array.from(e.results).filter(x=>x.isFinal).map(x=>x[0].transcript).join(' ').trim();if(text)insertTranscript(field,text);};
      r.onerror=e=>{status.textContent='Voice input: '+(e.error||'recognition failed');};
      r.onend=()=>{recognition=null;activeMic=null;button.textContent='🎙';button.setAttribute('aria-pressed','false');};
      try{r.start();button.textContent='■';button.setAttribute('aria-pressed','true');status.textContent='Listening… click again to stop.';}catch{recognition=null;activeMic=null;status.textContent='Microphone could not start.';}
    });
    button.className='vt-mic';button.dataset.vtWorkspace='mic';button.setAttribute('aria-pressed','false');
    field.insertAdjacentElement('afterend',button);mics.set(field,button);
  }
  function refresh(){
    scheduled=false;ensureToolbar();
    for(const [field,button] of mics){if(!field.isConnected){button.remove();mics.delete(field);}}
    for(const field of inputs(doc))if(!mics.has(field)||!mics.get(field).isConnected){mics.delete(field);micFor(field);}
    if(current)refreshDock();
  }
  function schedule(){if(!scheduled){scheduled=true;win.setTimeout(refresh,100);}}
  // Capture the original client's chat request. Do not change response fields;
  // older clients still receive their evidence/visual metadata.
  const fetch=win.fetch.bind(win);
  win.fetch=async(input,options)=>{
    let data=null,isChat=false,seq=0;
    try{
      const url=new URL(typeof input==='string'||input instanceof win.URL?input:input.url,win.location.href);
      isChat=url.origin===win.location.origin&&url.pathname==='/api/chat';
      if(isChat&&typeof options?.body==='string'){
        data=JSON.parse(options.body);
        if(['en','hi'].includes(data.language))lastLanguage=data.language;
        if(paceOverride){data.pace=paceOverride;options={...options,body:JSON.stringify(data)};}
        if(data.notebookId!==lastNotebook){lastNotebook=data.notebookId;current=null;dockedPaths.clear();restoreInline();refreshDock();}
        if(data.target==='main')seq=++latestMain;
      }
    }catch{}
    const response=await fetch(input,options);
    if(isChat&&response.ok){
      try{
        const reply=await response.clone().json();
        if(typeof reply.answer==='string')win.dispatchEvent(new win.CustomEvent('veritas:reply',{detail:{answer:reply.answer}}));
        if(data?.target==='main'&&seq===latestMain&&data.notebookId===lastNotebook&&reply.lesson===true){
          setCurrent(data.notebookId,reply.visual);
        }
      }catch{}
    }
    return response;
  };
  new win.MutationObserver(records=>{
    if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&!n.closest?.('[data-vt-workspace]'))))schedule();
  }).observe(doc.documentElement,{childList:true,subtree:true});
  win.addEventListener('resize',schedule);
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',schedule,{once:true});else schedule();
}
if(typeof window!=='undefined'&&window.document)installWorkspace(window);
