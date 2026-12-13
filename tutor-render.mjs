// Dependency-free progressive enhancement for the local, buildless prototype.
// Model content is untrusted: create elements and text nodes, never use innerHTML.
const NS = 'http://www.w3.org/1998/Math/MathML';
const symbols = {
  alpha:'α', beta:'β', gamma:'γ', delta:'δ', Delta:'Δ', epsilon:'ε', theta:'θ', lambda:'λ', mu:'μ', nu:'ν', pi:'π', rho:'ρ', sigma:'σ', Sigma:'Σ', tau:'τ', phi:'φ', omega:'ω', Omega:'Ω',
  times:'×', cdot:'·', div:'÷', pm:'±', mp:'∓', le:'≤', leq:'≤', ge:'≥', geq:'≥', neq:'≠', approx:'≈', infty:'∞', sum:'∑', int:'∫', partial:'∂', nabla:'∇', rightarrow:'→', to:'→', propto:'∝'
};
const node=(tag,...children)=>({tag,children});
const atom=(tag,value)=>({tag,value});
export function parseMath(source) {
  if (typeof source!=='string'||source.length>2000) throw Error('Formula too long');
  let i=0, depth=0;
  const skip=()=>{while(/\s/.test(source[i]||'')&&i<source.length)i++};
  function group() {
    skip(); if(source[i]!=='{') return primary();
    if(++depth>32)throw Error('Formula nesting too deep');
    i++;const value=row('}');if(source[i++]!=='}')throw Error('Unclosed group');depth--;return value;
  }
  function primary() {
    skip();const c=source[i++];
    if(!c)throw Error('Missing operand');
    if(c==='{'){i--;return group();}
    if(c==='\\') {
      const match=source.slice(i).match(/^[A-Za-z]+/);const cmd=match?.[0]||source[i++];if(match)i+=cmd.length;
      if(cmd==='frac'||cmd==='dfrac'||cmd==='tfrac')return node('mfrac',group(),group());
      if(cmd==='sqrt') {
        skip();if(source[i]==='['){i++;const index=row(']');if(source[i++]!==']')throw Error('Unclosed root');return node('mroot',group(),index);}
        return node('msqrt',group());
      }
      if(['left','right','big','Big','bigg','Bigg'].includes(cmd)) {
        skip(); if(source[i]==='.'){i++;return atom('mo','');}return primary();
      }
      if(['mathrm','mathbf','mathit','text','operatorname'].includes(cmd)){
        skip();if(source[i++]!=='{')throw Error('Expected text group');const end=source.indexOf('}',i);
        if(end<0||/[{}\\]/.test(source.slice(i,end)))throw Error('Unsupported text group');
        const value=source.slice(i,end);i=end+1;return atom(cmd==='text'?'mtext':'mi',value);
      }
      if(Object.hasOwn(symbols,cmd))return atom(/[A-Za-z]/.test(cmd[0])&&/^[α-ωΑ-Ω]$/u.test(symbols[cmd])?'mi':'mo',symbols[cmd]);
      if([',',';','!',' ',':'].includes(cmd))return atom('mtext',' ');
      if(['{','}','|','%','$','_'].includes(cmd))return atom('mo',cmd);
      throw Error('Unsupported command: '+cmd);
    }
    if(/[0-9]/.test(c)){
      const rest=source.slice(i).match(/^[0-9]*(?:\.[0-9]+)?/)[0];i+=rest.length;return atom('mn',c+rest);
    }
    if(/[\p{L}]/u.test(c))return atom('mi',c);
    if('+-−=×÷*/()[]|.,:;<>≤≥≠∑∫∞±%→'.includes(c))return atom('mo',c==='-'?'−':c);
    throw Error('Unsupported formula token: '+c);
  }
  function row(stop='') {
    const out=[];
    while(i<source.length){
      skip();if(i>=source.length||source[i]===stop)break;
      const before=i;let base=primary(),sub=null,sup=null;
      skip();
      while(source[i]==='_'||source[i]==='^'){
        const marker=source[i++],value=group();
        if(marker==='_'){if(sub)throw Error('Duplicate subscript');sub=value;}else{if(sup)throw Error('Duplicate superscript');sup=value;}
        skip();
      }
      if(sub&&sup)base=node('msubsup',base,sub,sup);else if(sub)base=node('msub',base,sub);else if(sup)base=node('msup',base,sup);
      out.push(base);if(i<=before)throw Error('Invalid formula');
    }
    return node('mrow',...out);
  }
  const result=row();if(i!==source.length)throw Error('Unexpected closing token');return result;
}
export function splitInline(text) {
  const parts=[], pattern=/\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|\*\*([^*\n]+)\*\*|\x60([^\x60\n]+)\x60/g;
  let last=0;
  for(const m of text.matchAll(pattern)){
    if(m.index>last)parts.push({type:'text',value:text.slice(last,m.index)});
    if(m[1]!==undefined||m[2]!==undefined||m[3]!==undefined||m[4]!==undefined)parts.push({type:'math',value:m[1]??m[2]??m[3]??m[4],raw:m[0],display:m[2]!==undefined||m[3]!==undefined});
    else parts.push({type:m[5]!==undefined?'bold':'code',value:m[5]??m[6]});
    last=m.index+m[0].length;
  }
  if(last<text.length)parts.push({type:'text',value:text.slice(last)});
  return parts;
}
function mathElement(doc,part){
  try{
    const build=ast=>{
      const el=doc.createElementNS(NS,ast.tag);
      if(ast.value!==undefined)el.textContent=ast.value;
      for(const child of ast.children||[])el.append(build(child));return el;
    };
    const math=doc.createElementNS(NS,'math');
    math.setAttribute('display',part.display?'block':'inline');
    math.setAttribute('aria-label',part.value);
    math.append(build(parseMath(part.value)));return math;
  }catch{
    const el=doc.createElement('span');el.className='vt-math-fallback';el.textContent=part.raw;return el;
  }
}
function appendInline(doc,parent,text){
  for(const p of splitInline(text)){
    if(p.type==='text')parent.append(doc.createTextNode(p.value));
    else if(p.type==='math')parent.append(mathElement(doc,p));
    else{const el=doc.createElement(p.type==='bold'?'strong':'code');if(p.type==='bold')appendInline(doc,el,p.value);else el.textContent=p.value;parent.append(el);}
  }
}
export function renderAnswer(doc,text){
  const fragment=doc.createDocumentFragment();
  // Keep multiline display formulas intact when splitting into blocks.
  const displays=[];
  text=text.replace(/\\\[[\s\S]+?\\\]|\$\$[\s\S]+?\$\$/g,m=>{displays.push(m);return '\n\uE000'+(displays.length-1)+'\uE001\n';});
  const lines=text.split(/\r?\n/);let paragraph=[],list=null,code=null;
  const flush=()=>{if(paragraph.length){const p=doc.createElement('p');appendInline(doc,p,paragraph.join(' '));fragment.append(p);paragraph=[];}};
  for(const raw of lines){
    const line=raw.trim();
    if(/^(\x60{3}|~{3})/.test(line)){
      if(code!==null){const pre=doc.createElement('pre'),el=doc.createElement('code');el.textContent=code.join('\n');pre.append(el);fragment.append(pre);code=null;}
      else{flush();list=null;code=[];}continue;
    }
    if(code!==null){code.push(raw.replace(/\uE000(\d+)\uE001/g,(_,n)=>displays[Number(n)]));continue;}
    if(!line){flush();list=null;continue;}
    const display=line.match(/^\uE000(\d+)\uE001$/);
    if(display){flush();list=null;const div=doc.createElement('div');div.className='vt-equation';appendInline(doc,div,displays[Number(display[1])]);fragment.append(div);continue;}
    const heading=line.match(/^(#{1,6})\s+(.+)$/);
    if(heading){flush();list=null;const h=doc.createElement('h'+Math.min(5,heading[1].length+1));appendInline(doc,h,heading[2]);fragment.append(h);continue;}
    const item=line.match(/^([-*•]|\d+[.)])\s+(.+)$/);
    if(item){flush();const ordered=/^\d/.test(item[1]);const tag=ordered?'ol':'ul';
      if(!list||list.tagName.toLowerCase()!==tag){list=doc.createElement(tag);if(ordered)list.start=parseInt(item[1],10);fragment.append(list);}
      const li=doc.createElement('li');appendInline(doc,li,item[2]);list.append(li);continue;
    }
    list=null;paragraph.push(line);
  }
  if(code!==null){const pre=doc.createElement('pre');pre.textContent=code.join('\n');fragment.append(pre);}flush();
  return fragment;
}
const normalize=s=>String(s||'').replace(/\s+/g,' ').trim();
const plain=s=>normalize(s.replace(/^\s*#{1,6}\s+/gm,'').replace(/\*\*/g,''));
// Some existing clients split replies into many individual paragraphs, so
// exact whole-message matching is not enough. Match raw marked text fragments
// against known answers, and keep any surrounding UI and event handlers intact.
export function belongsToReply(text, answers) {
  const value=normalize(text);
  if(!value || !/\*\*[^*\n]+\*\*|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]|\$\$[\s\S]+?\$\$/.test(value))return false;
  return [...answers].some(answer=>normalize(answer).includes(value));
}
function enhanceFragments(doc,answers) {
  if(!doc.body)return;
  const walker=doc.createTreeWalker(doc.body,4);
  const matched=[];
  for(let n=walker.nextNode();n;n=walker.nextNode()){
    const el=n.parentElement;
    if(!el||el.closest('script,style,textarea,input,select,option,button,a,pre,code,math,svg,[contenteditable],.vt-formatted,[data-vt-workspace]'))continue;
    const assistant=el.closest('[data-role="assistant"],[data-role="tutor"],[data-message-role="assistant"],[data-message-role="tutor"],.assistant-message,.tutor-message,.message.assistant,.message.tutor');
    if(belongsToReply(n.nodeValue,answers)||(assistant&&/\*\*[^*\n]+\*\*|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\]|\$\$[\s\S]+?\$\$/.test(n.nodeValue)))matched.push(n);
  }
  for(const n of matched){
    if(!n.isConnected)continue;
    const span=doc.createElement('span');span.className='vt-formatted vt-inline';
    appendInline(doc,span,n.nodeValue);n.replaceWith(span);
  }
}
function enhance(doc,answers) {
  // Only transform content that matches a known tutor reply, not arbitrary page text.
  const candidates=[...doc.querySelectorAll('article,section,div,p,span,li,pre,blockquote')].reverse();
  const unsafe='button,a,input,textarea,select,form,img,svg,iframe,video,audio,canvas,[contenteditable],math,.vt-formatted';
  for(const answer of answers){
    const full=normalize(answer), stripped=plain(answer);
    if(!full)continue;
    const target=candidates.find(el=>{
      if(!el.isConnected||el.closest('.vt-formatted,[contenteditable],textarea,pre,code,button')||el.querySelector(unsafe))return false;
      const value=normalize(el.textContent);if(value.length<Math.min(full.length,stripped.length)-8)return false;
      const shown=normalize(el.innerText||el.textContent);
      return [value,shown].some(v=>v===full||v===stripped);
    });
    if(target){
      // A wrapper with an independent citation, controls or other content will not match.
      const content=renderAnswer(doc,answer);
      const rich=doc.createElement('div');rich.className='vt-formatted';rich.append(content);
      if(['P','SPAN','LI'].includes(target.tagName)){
        if(target.tagName==='LI')target.replaceChildren(rich);else target.replaceWith(rich);
      }else{target.replaceChildren(rich);}
      continue;
    }
    // Older clients may create one element per Markdown line. Only enhance exact,
    // marker-containing leaf elements and leave existing headings/lists intact.
    const marked=new Set(answer.split(/\r?\n/).map(x=>x.trim()).filter(x=>/\*\*|\\[([]|\$\$/.test(x)));
    for(const el of candidates){
      if(!el.isConnected||el.children.length||el.closest('.vt-formatted,[contenteditable],textarea,pre,code,button,a'))continue;
      const value=el.textContent.trim();if(!marked.has(value))continue;
      const part=doc.createElement('span');part.className='vt-formatted vt-inline';
      appendInline(doc,part,value);el.replaceChildren(part);
    }
  }
  enhanceFragments(doc,answers);
}
export function installFormatting(win){
  if(win.__veritasRichText)return;win.__veritasRichText=true;
  const answers=new Set();let timer;
  const schedule=()=>{if(timer!==undefined)return;timer=win.setTimeout(()=>{timer=undefined;enhance(win.document,answers);},80);};
  const original=win.fetch.bind(win);
  win.fetch=async function(input,options){
    const response=await original(input,options);
    try{
      const url=new URL(typeof input==='string'||input instanceof URL?input:input.url,win.location.href);
      if(url.origin===win.location.origin&&url.pathname==='/api/chat'&&response.ok){
        const data=await response.clone().json();
        if(typeof data.answer==='string'&&data.answer.trim()&&data.answer.length<100000){
          answers.add(data.answer);while(answers.size>60)answers.delete(answers.values().next().value);schedule();
        }
      }
    }catch{/* Preserve the original response if formatting cannot be prepared. */}
    return response;
  };
  win.addEventListener('veritas:reply',event=>{const answer=event.detail?.answer;if(typeof answer==='string'){answers.add(answer);while(answers.size>60)answers.delete(answers.values().next().value);schedule();}});
  new win.MutationObserver(records=>{if(records.some(r=>r.addedNodes.length||r.type==='characterData'))schedule();})
    .observe(win.document.documentElement,{childList:true,subtree:true,characterData:true});
  schedule();
}
if(typeof window!=='undefined'&&window.document&&!window.document.documentElement.hasAttribute('data-learn-native'))installFormatting(window);
