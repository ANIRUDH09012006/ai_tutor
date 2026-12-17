import { createHash } from 'node:crypto';

const STOP = new Set('a an the is are was were be been being to of in on at by with from as and or for that this it its you your what which who how why can could would should do does did explain tell me please about'.split(' '));
export function tokens(text = '') {
  return (String(text).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+|[=±∑∫∂]/gu) || [])
    .filter(t => !STOP.has(t))
    .map(t => t.length > 4 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0,-1) : t);
}

// Keep exact source substrings, including punctuation, code, equations and whitespace.
export function chunkText(text, target = 1800, overlap = 220) {
  if (!text.trim()) return [];
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + target);
    if (end < text.length) {
      const window = text.slice(start + Math.floor(target * 0.6), end);
      const boundary = Math.max(window.lastIndexOf('\n\n'), window.lastIndexOf('\n'), window.lastIndexOf('. '), window.lastIndexOf('; '));
      if (boundary >= 0) end = start + Math.floor(target * 0.6) + boundary + 1;
      else {
        const space = window.lastIndexOf(' ');
        if (space >= 0) end = start + Math.floor(target * 0.6) + space + 1;
      }
      if (/[\uD800-\uDBFF]/.test(text[end-1])) end++;
    }
    const value = text.slice(start, end);
    if (value.trim()) chunks.push({ text: value, start, end });
    if (end === text.length) break;
    start = Math.max(start + 1, end - Math.min(overlap, Math.floor((end-start)/3)));
    if (/[\uDC00-\uDFFF]/.test(text[start])) start--;
  }
  return chunks;
}

export function buildPassages(files) {
  return files.flatMap(file => file.pages.flatMap(page =>
    chunkText(page.text).map((chunk, index) => ({
      ...chunk, id: file.id + ':' + page.page + ':' + index, chunkIndex: index,
      label: file.name + ' · p. ' + page.page,
      materialId: file.id, type: file.type, page: page.page, visualStored: file.visualStored
    }))));
}
export function rankLexical(passages, question, context = '', currentSource = '', extraQueries = []) {
  if (!passages.length) return [];
  const docs = passages.map(p => tokens(p.label + ' ' + p.text));
  const avg = docs.reduce((sum,d) => sum + d.length,0) / docs.length || 1;
  const df = new Map();
  const counts = docs.map(d => {
    const c = new Map();
    for (const t of d) c.set(t,(c.get(t)||0)+1);
    for (const t of c.keys()) df.set(t,(df.get(t)||0)+1);
    return c;
  });
  const queries = [question, ...extraQueries.slice(0,4)].map(q=>[...new Set(tokens(q))]);
  const ctx = [...new Set(tokens(context))].slice(0,100);
  function bm25(q, i) {
    return q.reduce((score,t) => {
      const tf = counts[i].get(t)||0;
      const idf = Math.log(1+(docs.length-(df.get(t)||0)+0.5)/((df.get(t)||0)+0.5));
      return score + idf * tf * 2.2/(tf + 1.2*(0.25+0.75*docs[i].length/avg));
    },0);
  }
  return passages.map((passage,i) => ({
    passage, index:i, score: Math.max(...queries.map(q=>bm25(q,i))) + 0.25*bm25(ctx,i) + (currentSource && currentSource===passage.label ? 0.6 : 0)
  })).sort((a,b)=>b.score-a.score || a.index-b.index);
}

const cache = new Map();
const CACHE_LIMIT = 384;
const digest = (model, text) => createHash('sha256').update(model).update('\0').update(text).digest('hex');
function store(key,value) {
  if (cache.has(key)) cache.delete(key);
  cache.set(key,value);
  while(cache.size>CACHE_LIMIT) cache.delete(cache.keys().next().value);
}
const vector = v => Array.isArray(v) && v.length > 0 && v.every(Number.isFinite);
export function cosine(a,b) {
  if (!vector(a) || !vector(b) || a.length!==b.length) return -1;
  let dot=0, aa=0, bb=0;
  for(let i=0;i<a.length;i++){ dot+=a[i]*b[i]; aa+=a[i]*a[i]; bb+=b[i]*b[i]; }
  return aa&&bb ? dot/Math.sqrt(aa*bb) : -1;
}
async function embed(apiKey, model, requests, signal) {
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':batchEmbedContents',{
    method:'POST',redirect:'error',signal,
    headers:{'content-type':'application/json','x-goog-api-key':apiKey},
    body:JSON.stringify({requests:requests.map(({text,taskType})=>({model:'models/'+model,content:{parts:[{text}]},taskType}))})
  });
  if(!response.ok) throw new Error('Embedding unavailable');
  const values=(await response.json()).embeddings?.map(x=>x.values);
  if(!Array.isArray(values)||values.length!==requests.length||values.some(v=>!vector(v))) throw new Error('Invalid embeddings');
  return values;
}
// A bounded semantic candidate pool keeps free-tier latency/quota predictable.
// Small notebooks search every chunk; large ones use BM25 candidates plus evenly spaced samples.
export async function retrieveDetailed(passages, { question, context='', currentSource='', extraQueries=[], apiKey, embeddingModel, limit=8, semanticLimit=48, embedderFn }={}) {
  const lexical=rankLexical(passages,question,context,currentSource,extraQueries);
  if(!lexical.length) return {results:[],mode:'bm25',embeddingStatus:'disabled',fallbackReason:null};
  let ranked=lexical;
  const semanticConfigured=Boolean(apiKey&&embeddingModel&&embeddingModel!=='off');
  let embeddingStatus=semanticConfigured?'failed':'disabled';
  let fallbackReason=semanticConfigured?'embedding_request_failed':null;
  if(apiKey && embeddingModel && embeddingModel!=='off') {
    try {
      const capacity=Math.max(8,Math.min(64,semanticLimit));
      const pool=lexical.length<=capacity ? lexical : [...lexical.slice(0,Math.floor(capacity*0.75))];
      const seen=new Set(pool.map(x=>x.index));
      if(lexical.length>capacity) {
        for(let i=0;i<capacity && pool.length<capacity;i++){
          const index=Math.floor(i*passages.length/capacity);
          if(!seen.has(index)){pool.push(lexical.find(x=>x.index===index));seen.add(index);}
        }
      }
      const model=embeddingModel.replace(/^models\//,'');
      const missing=pool.filter(x=>!cache.has(digest(model,x.passage.label+'\n'+x.passage.text)));
      const query=[question,...extraQueries.slice(0,3),context.slice(-600)].filter(Boolean).join('\n').slice(0,4000);
      const requests=[{text:query,taskType:'RETRIEVAL_QUERY'},...missing.map(x=>({text:x.passage.label+'\n'+x.passage.text,taskType:'RETRIEVAL_DOCUMENT'}))];
      const embedder=typeof embedderFn==='function'?embedderFn:embed;
      const [q,...values]=await embedder(apiKey,model,requests,AbortSignal.timeout(8000));
      missing.forEach((x,i)=>store(digest(model,x.passage.label+'\n'+x.passage.text),values[i]));
      const semantic=pool.map(x=>({...x,similarity:cosine(q,cache.get(digest(model,x.passage.label+'\n'+x.passage.text)))}))
        .sort((a,b)=>b.similarity-a.similarity||a.index-b.index);
      const semRank=new Map(semantic.map((x,i)=>[x.index,i]));
      // Reciprocal rank fusion avoids comparing raw BM25 and cosine scales.
      ranked=lexical.map((x,i)=>({...x,score:(x.score>0?1/(30+i):0)+(semRank.has(x.index)?1.2/(30+semRank.get(x.index)):0)}))
        .sort((a,b)=>b.score-a.score||a.index-b.index);
      embeddingStatus='used';
      fallbackReason=null;
    } catch { /* Keep the app available while exposing fallback status to diagnostics and benchmarks. */ }
  }
  const chosen=[], used=new Set(), pages=new Map();
  for(const item of ranked) {
    if(chosen.length>=limit) break;
    if(item.score<=0 && chosen.length) continue;
    const p=item.passage, key=(p.materialId||p.label)+':'+(p.page||0);
    if((pages.get(key)||0)>=3) continue;
    chosen.push(p);used.add(item.index);pages.set(key,(pages.get(key)||0)+1);
  }
  // Reserve room for immediate adjacent context, where definitions and derivations span chunks.
  if(chosen.length<limit && chosen.length){
    const seed=passages.indexOf(chosen[0]);
    for(const i of [seed-1,seed+1]){
      const p=passages[i];
      if(p&&!used.has(i)&&p.materialId===chosen[0].materialId&&p.page===chosen[0].page&&chosen.length<limit){
        chosen.push(p);used.add(i);
      }
    }
  }
  return {results:chosen,mode:embeddingStatus==='used'?'hybrid':'bm25',embeddingStatus,fallbackReason};
}

// Backward-compatible application API. Call retrieveDetailed when benchmark
// tooling needs to distinguish real semantic retrieval from lexical fallback.
export async function retrieve(passages, options={}) {
  return (await retrieveDetailed(passages,options)).results;
}
