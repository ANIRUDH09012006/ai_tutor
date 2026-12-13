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
// A user-started session may span multiple browser recognition instances.
// Stop and permission/navigation failures cancel any queued automatic restart.
let activeSession=null;
export function isDictating(field){return Boolean(activeSession&&(!field||activeSession.field===field));}
export function stopDictation({discardPending=false}={}){
  activeSession?.stop(discardPending);
}
export function installDictation(win,button,field,getLanguage,status){
  const report=text=>{status.textContent=text;button.title=text;};
  const idle=()=>{button.textContent='🎙';button.setAttribute('aria-pressed','false');button.setAttribute('aria-label','Start voice input');};
  button.addEventListener('click',()=>{
    if(activeSession){stopDictation();return;}
    const Recognition=win.SpeechRecognition||win.webkitSpeechRecognition;
    if(!Recognition){report('Voice input unavailable in this browser. Try Chrome or Edge.');return;}
    const session={field,wanted:true,recognition:null,timer:null,stopTimer:null,discard:false,failures:0,stop};
    activeSession=session;
    const language=getLanguage()==='hi'?'hi-IN':'en-IN';
    button.textContent='■';button.setAttribute('aria-pressed','true');button.setAttribute('aria-label','Stop voice input');
    function finish(message='Voice input stopped.'){
      session.wanted=false;
      if(session.timer!==null)win.clearTimeout(session.timer);
      if(session.stopTimer!==null)win.clearTimeout(session.stopTimer);
      if(activeSession===session){activeSession=null;idle();report(message);}
    }
    function stop(discard=false){
      session.wanted=false;session.discard=discard;
      if(session.timer!==null){win.clearTimeout(session.timer);session.timer=null;}
      if(!session.recognition){finish();return;}
      report('Stopping microphone…');
      try{discard?session.recognition.abort():session.recognition.stop();}
      catch{finish();return;}
      // A browser that fails to send onend must not lock the microphone UI.
      if(activeSession===session)session.stopTimer=win.setTimeout(()=>{
        session.discard=true;
        try{session.recognition?.abort();}catch{}
        finish();
      },2000);
      if(discard)finish();
    }
    function retry(delay){
      if(!session.wanted||activeSession!==session)return;
      session.timer=win.setTimeout(()=>{session.timer=null;start();},delay);
    }
    function start(){
      if(!session.wanted||activeSession!==session)return;
      let recognition;
      try{recognition=new Recognition();}catch{finish('Microphone could not be initialized.');return;}
      session.recognition=recognition;
      recognition.lang=language;
      recognition.continuous=true;recognition.interimResults=false;
      const seen=new Set();
      let terminalError=null, began=Date.now();
      recognition.onstart=()=>{if(activeSession===session&&session.wanted)report('Listening… click the microphone to stop.');};
      recognition.onresult=e=>{
        if(activeSession!==session||session.discard||session.recognition!==recognition)return;
        const parts=[];
        for(let i=e.resultIndex??0;i<e.results.length;i++){
          const r=e.results[i];if(!r.isFinal||seen.has(i))continue;
          seen.add(i);parts.push(r[0].transcript);
        }
        const text=parts.join(' ').trim();
        if(!text)return;
        session.failures=0;
        const start=field.selectionStart??field.value.length,end=field.selectionEnd??start;
        const insertion=(start&&!/\s$/.test(field.value.slice(0,start))?' ':'')+text;
        // Never silently discard an existing draft, or submit it automatically.
        const max=field.maxLength>0?field.maxLength:Infinity;
        if(field.value.length-(end-start)+insertion.length>max){
          session.discard=true;stop(true);report('Message limit reached. Send or shorten the draft, then start voice input again.');return;
        }
        field.setRangeText(insertion,start,end,'end');
        field.dispatchEvent(new win.Event('input',{bubbles:true}));
      };
      recognition.onerror=e=>{
        if(activeSession!==session)return;
        if(['no-speech','network'].includes(e.error)){
          if(e.error==='network')session.failures++;
          report(e.error==='network'?'Speech service interrupted. Reconnecting…':'Listening… waiting for speech.');
          return;
        }
        if(e.error==='aborted'&&!session.wanted)return;
        terminalError='Voice input stopped: '+(e.error||'recognition error');
        session.wanted=false;
        // Some permission errors do not emit onend.
        session.discard=true;try{recognition.abort();}catch{}finish(terminalError);
      };
      recognition.onend=()=>{
        if(activeSession!==session||session.recognition!==recognition)return;
        session.recognition=null;
        if(!session.wanted){finish(terminalError||'Voice input stopped.');return;}
        if(Date.now()-began<300&&!seen.size)session.failures++;
        if(session.failures>=5){finish('Speech recognition could not reconnect. Check microphone or network access.');return;}
        report('Listening… reconnecting after a pause.');
        retry(session.failures?Math.min(2000,250*session.failures):180);
      };
      try{recognition.start();report('Listening… click the microphone to stop.');}
      catch{session.recognition=null;if(++session.failures>=5)finish('Microphone could not start. Check browser permissions.');else retry(350*session.failures);}
    }
    start();
  });
}

// Resolve explicit page mentions only when the notebook identifies the document.
// An ambiguous multi-document request must never move to a guessed PDF.
export function referencedPage(text,files,preferred){
  const message=String(text||'');
  const hits=[...message.matchAll(/\b(?:page|pg\.?|p\.)\s*#?\s*(\d{1,5})\b/gi)];
  if(hits.length!==1||/\b(?:pages|pp\.)\s*\d/i.test(message)||/^\s*(?:[-–,]|\band\b)\s*\d/.test(message.slice(hits[0].index+hits[0][0].length)))return null;
  const page=Number(hits[0][1]);
  if(page<1)return null;
  const PDFs=files.filter(f=>f.type==='pdf'&&f.visualStored);
  const lower=message.toLowerCase();
  const named=PDFs.filter(f=>lower.includes(String(f.name||'').toLowerCase())&&f.name);
  if(named.length>1)return null;
  const file=named[0]||PDFs.find(f=>f.id===preferred?.materialId)||(PDFs.length===1?PDFs[0]:null);
  if(!file||!(file.pageNumbers||Array.from({length:file.pages},(_,i)=>i+1)).includes(page))return null;
  return {materialId:file.id,page,label:file.name+' · p. '+page,type:file.type};
}
