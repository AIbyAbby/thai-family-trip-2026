const CACHE='thai-travel-v2-20261130-9';const ASSETS=['./','./index.html','./style.css','./data.js','./app.js','./manifest.webmanifest','./icon.svg','./chula-food-guide.png','./chula-food-map.jpg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('thai-travel-v2-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(self.registration.scope))return;e.respondWith(caches.open(CACHE).then(async c=>{const saved=await c.match(e.request);if(saved)return saved;try{return await fetch(e.request)}catch{return e.request.mode==='navigate'?(await c.match('./index.html')):Response.error()}}))});




