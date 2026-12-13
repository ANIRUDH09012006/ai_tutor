import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes, createHash } from 'node:crypto';
export const hosted=process.env.RENDER==='true'||Boolean(process.env.PUBLIC_ORIGIN);
export const scope=new AsyncLocalStorage();
const sessions=new Map();
let globalWindow={start:0,count:0},active=0;
export function allowed(request,port){
 const host=request.headers.host;
 const publicOrigin=process.env.PUBLIC_ORIGIN||process.env.RENDER_EXTERNAL_URL;
 const expected=hosted?publicOrigin:'http://'+host;
 if(hosted){if(!expected)return false;try{if(new URL(expected).host!==host)return false;}catch{return false;}}
 else if(!['localhost:'+port,'127.0.0.1:'+port].includes(host))return false;
 return request.method==='GET'?(!request.headers.origin||request.headers.origin===expected):request.headers.origin===expected;
}
export function scopedId(id){
 const session=scope.getStore();
 return session?createHash('sha256').update(session+':'+id).digest('hex'):id;
}
export async function withSession(request,response,port,handler){
 if(!hosted)return handler();
 const reject=(status,error)=>{response.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});response.end(JSON.stringify({error}));};
 if(!allowed(request,port))return reject(403,'Invalid application origin.');
 const now=Date.now();
 const cookie=(request.headers.cookie||'').match(/(?:^|;\s*)learn_session=([a-f0-9]{64})(?:;|$)/)?.[1];
 let session=cookie&&sessions.get(cookie);
 if(!session){
  for(const [k,v] of sessions)if(now-v.last>86400000)sessions.delete(k);
  if(sessions.size>=500)return reject(503,'Demo session capacity reached.');
  const id=randomBytes(32).toString('hex');session={id,last:now,start:now,count:0};
  sessions.set(id,session);
  response.setHeader('Set-Cookie','learn_session='+id+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400');
 }
 session.last=now;
 if(request.method!=='GET'){
  if(now-session.start>3600000){session.start=now;session.count=0;}
  if(now-globalWindow.start>3600000)globalWindow={start:now,count:0};
  if(session.count>=60||globalWindow.count>=300||active>=5)return reject(429,'Demo usage limit reached. Try later.');
  session.count++;globalWindow.count++;active++;
  try{return await scope.run(session.id,handler);}finally{active--;}
 }
 return scope.run(session.id,handler);
}
