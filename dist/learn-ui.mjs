export function normalizeLayout(value={}) {
  const clamp=(n,lo,hi,fallback)=>typeof n==='number'&&Number.isFinite(n)?Math.max(lo,Math.min(hi,Math.round(n))):fallback;
  return {main:clamp(value?.main,30,75,58),pdf:clamp(value?.pdf,25,75,48)};
}
export function normalizeMode(value) {
  const key=String(value||'').toLowerCase().trim().replace(/[\s-]+/g,'_');
  return ({beginner:'beginner',balanced:'balanced',medium:'balanced',medium_paced:'balanced',quick:'accelerated',fast:'accelerated',accelerated:'accelerated',deep:'deep'})[key]||'balanced';
}
export function sourceUrl(id,visual){
  if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id||'')||!/^[a-f0-9-]{36}$/.test(visual?.materialId||'')||!Number.isInteger(visual.page)||visual.page<1)return null;
  if(!['pdf','png','jpg','jpeg','webp'].includes(visual.type))return null;
  return '/api/notebooks/'+id+'/visual/'+visual.materialId+(visual.type==='pdf'?'#page='+visual.page+'&view=FitH':'');
}
export function bindSplitter(handle,container,axis,min,max,get,set) {
  const clamp=n=>Math.round(Math.max(min,Math.min(max,n)));
  let active=null;
  const move=e=>{
    if(e.pointerId!==active)return;
    const r=container.getBoundingClientRect();
    const ratio=axis==='x'?(e.clientX-r.left)/r.width:(e.clientY-r.top)/r.height;
    if(Number.isFinite(ratio))set(clamp(ratio*100));
  };
  handle.addEventListener('pointerdown',e=>{
    if(e.button!==0||handle.hidden)return;
    e.preventDefault();active=e.pointerId;handle.setPointerCapture(e.pointerId);
    container.classList.add('learn-resizing');move(e);
  });
  handle.addEventListener('pointermove',move);
  const end=e=>{if(e.pointerId===active){active=null;container.classList.remove('learn-resizing');}};
  for(const event of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(event,end);
  handle.addEventListener('keydown',e=>{
    const minus=axis==='x'?'ArrowLeft':'ArrowUp',plus=axis==='x'?'ArrowRight':'ArrowDown';
    if(![minus,plus,'Home','End'].includes(e.key))return;
    e.preventDefault();set(clamp(e.key==='Home'?min:e.key==='End'?max:get()+(e.key===minus?-3:3)));
  });
}
let activeRecognition=null;
export function installDictation(win,button,field,getLanguage,status){
  const report=text=>{status.textContent=text;button.title=text;};
  button.addEventListener('click',()=>{
    const Recognition=win.SpeechRecognition||win.webkitSpeechRecognition;
    if(!Recognition){report('Voice input unavailable in this browser. Try Chrome or Edge.');return;}
    if(activeRecognition){activeRecognition.stop();return;}
    const recognition=new Recognition();
    activeRecognition=recognition;
    recognition.lang=getLanguage()==='hi'?'hi-IN':'en-IN';
    recognition.continuous=false;recognition.interimResults=false;
    recognition.onresult=e=>{
      const text=Array.from(e.results).filter(r=>r.isFinal).map(r=>r[0].transcript).join(' ').trim();
      if(!text)return;
      const start=field.selectionStart??field.value.length,end=field.selectionEnd??start;
      const insertion=(start&&!/\s$/.test(field.value.slice(0,start))?' ':'')+text;
      field.setRangeText(insertion,start,end,'end');
      field.dispatchEvent(new win.Event('input',{bubbles:true}));field.focus();
    };
    recognition.onerror=e=>report('Voice input: '+e.error);
    recognition.onend=()=>{activeRecognition=null;button.textContent='🎙';button.setAttribute('aria-pressed','false');};
    try{recognition.start();button.textContent='■';button.setAttribute('aria-pressed','true');report('Listening. Click again to stop.');}
    catch{activeRecognition=null;report('Could not start microphone. Check browser permissions.');}
  });
}
