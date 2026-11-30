// Cache only the public application shell. Never cache API data or recordings.
const CACHE='our-solution-landing-fixed-v8';
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/','/index.html','/fonts/HostGrotesk.ttf','/voice-orb.webp'])));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('our-solution-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api')||u.pathname==='/score')return;
 if(u.pathname==='/voice-orb.webp'||u.pathname.startsWith('/fonts/')||u.pathname.startsWith('/_next/static/')||u.pathname==='/'||u.pathname==='/index.html')e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r}).catch(()=>(u.pathname==="/" ? caches.match("/index.html") : caches.match(e.request))));
});
