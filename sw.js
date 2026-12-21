const CACHE='party-assist-v2.50-participantcompactrows';
const ASSETS=['./index.html','./style.css?v=2.50&rev=participantcompactrows','./app.js?v=2.50&rev=participantcompactrows','./handoff-lib.js?v=2.50&rev=participantcompactrows','./handoff.js?v=2.50&rev=participantcompactrows','./handoff-lib.js','./handoff.js','./HANDOFF-LICENSES.txt','./style.css','./app.js','./manifest.json','./icon-192.png','./icon-512.png'];
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'})));await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('party-assist-')&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('message',e=>{if(e.data==='SKIP_WAITING')self.skipWaiting()});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin||!u.pathname.startsWith(new URL(self.registration.scope).pathname))return;
 e.respondWith((async()=>{const c=await caches.open(CACHE);const nav=r.mode==='navigate';const key=nav?new URL('./index.html',self.registration.scope).href:r;try{const res=await fetch(r,{cache:'no-store'});if(res.ok){await c.put(key,res.clone());return res}if(res.status<500)return res}catch(err){}return (await c.match(key))||Response.error()})());
});
