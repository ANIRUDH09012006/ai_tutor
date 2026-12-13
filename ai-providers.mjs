// Provider configuration is server-only. Cross-provider document sharing is opt-in.
export function providers(env,model){
 const list=[];
 if(env.GEMINI_API_KEY?.trim())list.push({name:'gemini',model,key:env.GEMINI_API_KEY.trim()});
 if(env.AI_ALLOW_EXTERNAL_FALLBACK==='yes'){
  const configured=[
   ['openai','https://api.openai.com/v1/chat/completions','OPENAI'],
   ['grok','https://api.x.ai/v1/chat/completions','XAI'],
   ['groq','https://api.groq.com/openai/v1/chat/completions','GROQ'],
   ['deepseek','https://api.deepseek.com/chat/completions','DEEPSEEK'],
   ['claude','https://api.anthropic.com/v1/messages','ANTHROPIC']
  ];
  for(const [name,url,prefix] of configured){
   const key=env[prefix+'_API_KEY']?.trim(),model=env[prefix+'_MODEL']?.trim();
   if(key&&model)list.push({name,url,key,model});
  }
 }
 const primary=env.AI_PRIMARY_PROVIDER?.trim();
 return primary?list.sort((a,b)=>Number(b.name===primary)-Number(a.name===primary)):list;
}
export async function generate(provider,payload,{timeout=55000,fetcher=fetch}={}){
 const system=payload.systemInstruction.parts.map(p=>p.text).join('\n');
 const parts=payload.contents[0].parts;
 let url,headers={'content-type':'application/json'},body;
 if(provider.name==='gemini'){
  url='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(provider.model)+':generateContent';
  headers['x-goog-api-key']=provider.key;body=payload;
 }else{
  // Alternative providers use extracted text only. Never silently pretend to see diagrams.
  if(parts.some(p=>p.inlineData)&&!JSON.parse(parts[0].text).CURRENT_PAGE?.text?.trim())throw Error('visual-only page requires Gemini');
  const text=parts.filter(p=>p.text).map(p=>p.text).join('\n');
  const format='Return one JSON object with kind, answer, addedExplanation (optional), quote. Do not wrap it in Markdown. Original image/PDF bytes are not available to you; use extracted text only and acknowledge missing visuals.';
  if(provider.name==='claude'){
   url=provider.url;headers['x-api-key']=provider.key;headers['anthropic-version']='2023-06-01';
   body={model:provider.model,max_tokens:8000,system:system+'\n'+format,messages:[{role:'user',content:text}]};
  }else{
   url=provider.url;headers.authorization='Bearer '+provider.key;
   body={model:provider.model,messages:[{role:'system',content:system+'\n'+format},{role:'user',content:text}],max_tokens:8000};
  }
 }
 const response=await fetcher(url,{method:'POST',redirect:'error',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(timeout)});
 if(!response.ok){const e=Error('Provider HTTP '+response.status);e.status=response.status;await response.body?.cancel();throw e;}
 const data=await response.json();
 const output=provider.name==='gemini'?data.candidates?.[0]?.content?.parts?.filter(p=>!p.thought).map(p=>p.text||'').join(''):provider.name==='claude'?data.content?.filter(p=>p.type==='text').map(p=>p.text).join(''):data.choices?.[0]?.message?.content;
 let reply=null;try{reply=JSON.parse(String(output||'').trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,''));}catch{}
 const usage=data.usageMetadata||data.usage||{};
 return {reply,tokens:{input:usage.promptTokenCount??usage.prompt_tokens??usage.input_tokens??null,output:usage.candidatesTokenCount??usage.completion_tokens??usage.output_tokens??null}};
}
