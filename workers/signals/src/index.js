import {publicSnapshot,windowDays} from './feed.js';
const json=(value,status=200,cache='no-store')=>Response.json(value,{status,headers:{'Cache-Control':cache,'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'Referrer-Policy':'no-referrer'}});
async function authorized(request,secret) {
  if(typeof secret!=='string'||secret.length<32)return false;
  const supplied=request.headers.get('authorization')||'';
  if(supplied.length>256)return false;
  const hash=s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
  const [a,b]=await Promise.all([hash(supplied),hash('Bearer '+secret)]);
  const aa=new Uint8Array(a),bb=new Uint8Array(b);let difference=0;
  for(let i=0;i<aa.length;i++)difference|=aa[i]^bb[i];
  return difference===0;
}
async function boundedJSON(request) {
  if(!request.headers.get('content-type')?.includes('application/json'))throw Error('JSON required');
  if(!request.body)throw Error('Body required');
  const reader=request.body.getReader(),chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1000000){await reader.cancel();throw Error('Payload too large');}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return JSON.parse(new TextDecoder().decode(bytes));
}
export async function prune(db,now=Date.now()) {
  const {oldest,today}=windowDays(now);
  return db.prepare('DELETE FROM editions WHERE day<? OR day>?').bind(oldest,today).run();
}
export default {
  async fetch(request,env,ctx) {
    const path=new URL(request.url).pathname;
    if(path==='/signals/feed.json') {
      if(!['GET','HEAD'].includes(request.method))return json({error:'Read only'},405);
      try {
        const cache=globalThis.caches?.default;
        const key=new Request(new URL('/signals/feed.json',request.url));
        let response=cache&&await cache.match(key);
        if(!response){
          const {oldest,today}=windowDays();
          const rows=await env.DB.prepare('SELECT payload FROM editions WHERE day>=? AND day<=? ORDER BY day DESC LIMIT 7').bind(oldest,today).all();
          response=json(publicSnapshot(rows.results.map(r=>JSON.parse(r.payload))),200,'public, max-age=60');
          if(cache&&ctx)ctx.waitUntil(cache.put(key,response.clone()));
        }
        return request.method==='HEAD'?new Response(null,{status:response.status,headers:response.headers}):response;
      }catch{return json({error:'Feed temporarily unavailable'},503);}
    }
    if(path!=='/signals/publish')return json({error:'Not found'},404);
    if(request.method!=='PUT')return json({error:'Method not allowed'},405);
    if(!await authorized(request,env.SIGNALS_PUBLISH_TOKEN))return json({error:'Unauthorized'},401);
    let snapshot;
    try{const input=await boundedJSON(request);snapshot=publicSnapshot(input.editions);}catch{return json({error:'Invalid feed snapshot'},400);}
    try{
      const {oldest,today}=windowDays();
      await env.DB.batch([
        ...snapshot.editions.map(b=>env.DB.prepare('INSERT INTO editions(day,published_at,payload) VALUES(?,?,?) ON CONFLICT(day) DO UPDATE SET published_at=excluded.published_at,payload=excluded.payload WHERE excluded.published_at>=editions.published_at').bind(b.day,b.published_at,JSON.stringify(b))),
        env.DB.prepare('DELETE FROM editions WHERE day<? OR day>?').bind(oldest,today)
      ]);
      // A missed invalidation is harmless: the public cache lasts at most one minute.
      if(globalThis.caches?.default&&ctx)ctx.waitUntil(caches.default.delete(new Request(new URL('/signals/feed.json',request.url))));
      return json({published:true,editions:snapshot.editions.length});
    }catch{return json({error:'Feed storage unavailable'},503);}
  },
  async scheduled(_event,env){await prune(env.DB);}
};
