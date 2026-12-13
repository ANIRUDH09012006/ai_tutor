// Local PDF.js viewer with page placeholders, bounded lazy rendering, and
// a native browser fallback. No document leaves the local application.
let libraryPromise;
function loadLibrary(){
  return libraryPromise??=import('/_tutor/pdfjs/build/pdf.mjs').then(lib=>{
    lib.GlobalWorkerOptions.workerSrc='/_tutor/pdfjs/build/pdf.worker.mjs';
    return lib;
  });
}
export function createPdfViewer(host){
  let state=null;
  const scrollTo=(s,page,behavior='auto')=>{
    const slot=s.slots?.[page-1];
    if(!slot||state!==s)return;
    host.scrollTo({top:host.scrollTop+slot.getBoundingClientRect().top-host.getBoundingClientRect().top-8,behavior});
  };
  function clear(){
    const s=state;state=null;
    if(s){
      s.observer?.disconnect();s.resizeObserver?.disconnect();
      for(const task of s.tasks?.values()||[])try{task.cancel();}catch{}
      if(s.loadingTask)Promise.resolve(s.loadingTask.destroy()).catch(()=>{});
    }
    host.classList.remove('pdf-scroll');host.replaceChildren();
  }
  function native(s){
    if(state!==s)return;
    s.fallback=true;s.observer?.disconnect();s.resizeObserver?.disconnect();
    for(const task of s.tasks?.values()||[])try{task.cancel();}catch{}
    if(s.loadingTask)Promise.resolve(s.loadingTask.destroy()).catch(()=>{});
    host.classList.remove('pdf-scroll');
    const iframe=host.ownerDocument.createElement('iframe');
    // Reload the native plugin on explicit page changes even on browsers that
    // ignore fragment-only changes within an existing PDF frame.
    iframe.src=s.base+'?viewPage='+s.target+'&v='+s.revision+'#page='+s.target+'&view=FitH';
    iframe.title=s.label;host.replaceChildren(iframe);
  }
  function requestPage(s,page,force=false){
    if(state!==s||s.fallback||!s.doc||!s.slots?.[page-1])return;
    if(s.ready.has(page)&&!force||s.pending.has(page))return;
    s.pending.add(page);if(force)s.queue.unshift(page);else s.queue.push(page);
    pump(s);
  }
  function pump(s){
    while(state===s&&!s.fallback&&s.running<2&&s.queue.length){
      const page=s.queue.shift();s.running++;
      draw(s,page).catch(()=>{if(state===s&&!s.fallback){const label=s.slots?.[page-1]?.querySelector('.pdf-sheet-label');if(label)label.textContent='Page '+page+' — open original PDF if this page cannot render.';}}).finally(()=>{
        s.pending.delete(page);s.running--;pump(s);
      });
    }
  }
  async function draw(s,page){
    const pdfPage=await s.doc.getPage(page);
    if(state!==s||s.fallback)return;
    const slot=s.slots[page-1];
    const initial=pdfPage.getViewport({scale:1});
    slot.style.aspectRatio=String(initial.width/initial.height);
    const width=Math.max(200,slot.clientWidth);
    const scale=Math.min(3,width/initial.width*Math.min(globalThis.devicePixelRatio||1,2),Math.sqrt(3000000/(initial.width*initial.height)));
    const viewport=pdfPage.getViewport({scale});
    const canvas=host.ownerDocument.createElement('canvas');
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    canvas.setAttribute('aria-label','PDF page '+page);
    const task=pdfPage.render({canvas,canvasContext:canvas.getContext('2d'),viewport});
    s.tasks.set(page,task);
    try{await task.promise;}finally{s.tasks.delete(page);}
    if(state!==s||s.fallback)return;
    slot.querySelector('canvas')?.remove();slot.prepend(canvas);slot.dataset.ready='true';
    s.ready.delete(page);s.ready.add(page);
    // Bound the number of retained full-resolution canvases.
    while(s.ready.size>12){
      const victim=[...s.ready].find(n=>n!==s.target&&!s.visible.has(n));
      if(victim===undefined)break;
      const old=s.slots[victim-1];old.querySelector('canvas')?.remove();delete old.dataset.ready;s.ready.delete(victim);
    }
    if(s.target===page&&s.alignPending){s.alignPending=false;scrollTo(s,page);}
  }
  async function open(s){
    try{
      const lib=await loadLibrary();if(state!==s)return;
      s.loadingTask=lib.getDocument({url:s.base,isEvalSupported:false,enableXfa:false,
        cMapUrl:'/_tutor/pdfjs/cmaps/',cMapPacked:true,standardFontDataUrl:'/_tutor/pdfjs/standard_fonts/',wasmUrl:'/_tutor/pdfjs/wasm/'});
      s.doc=await s.loadingTask.promise;if(state!==s)return;
      if(s.target>s.doc.numPages||s.doc.numPages>2000)throw Error('Page unavailable or document too large');
      const first=await s.doc.getPage(s.target);if(state!==s)return;
      const view=first.getViewport({scale:1}),ratio=view.width/view.height;
      const fragment=host.ownerDocument.createDocumentFragment();s.slots=[];
      for(let i=1;i<=s.doc.numPages;i++){
        const el=host.ownerDocument.createElement('div');el.className='pdf-sheet';el.dataset.page=String(i);el.style.aspectRatio=String(ratio);
        const label=host.ownerDocument.createElement('span');label.className='pdf-sheet-label';label.textContent='Page '+i;el.append(label);
        fragment.append(el);s.slots.push(el);
      }
      host.classList.add('pdf-scroll');host.replaceChildren(fragment);
      s.observer=new IntersectionObserver(entries=>{
        if(state!==s)return;
        for(const e of entries){
          const p=Number(e.target.dataset.page);
          if(e.isIntersecting){s.visible.add(p);requestPage(s,p);}
          else s.visible.delete(p);
        }
      },{root:host,rootMargin:'150px 0px'});
      for(const slot of s.slots)s.observer.observe(slot);
      jump(s,s.target);
    }catch{if(state===s)native(s);}
  }
  function jump(s,page){
    s.target=page;s.revision++;
    if(s.fallback){native(s);return;}
    if(!s.slots)return;
    if(!s.slots[page-1]){native(s);return;}
    for(const slot of s.slots)delete slot.dataset.current;
    s.slots[page-1].dataset.current='true';
    s.alignPending=!s.ready.has(page);
    scrollTo(s,page);requestPage(s,page,true);
  }
  return {
    show(url,visual,force=false){
      const base=url.split('#')[0],page=visual.page;
      if(state&&state.base===base){
        state.label=visual.label;
        if(state.target!==page||force)jump(state,page);
        return;
      }
      clear();
      if(visual.type!=='pdf'){
        const img=host.ownerDocument.createElement('img');img.src=base;img.alt=visual.label;img.title=visual.label;host.append(img);
        state={base,target:page,label:visual.label,image:true};return;
      }
      const s={base,target:page,label:visual.label,revision:0,slots:null,queue:[],pending:new Set(),ready:new Set(),visible:new Set(),tasks:new Map(),running:0};
      state=s;
      const loading=host.ownerDocument.createElement('p');loading.className='pdf-loading';loading.textContent='Opening PDF · page '+page+'…';host.append(loading);
      open(s);
    },
    clear
  };
}
