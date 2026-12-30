// Sube el número en cada versión: así el teléfono sabe que hay una nueva.
const C='az-beauty-salon-v6',F=['./','index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'}))))));
// La versión nueva espera hasta que se toca "Actualizar".
self.addEventListener('message',e=>{if(e.data==='actualizar')self.skipWaiting()});
// Solo borra cachés de esta app: en el mismo dominio hay otras.
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('az-beauty-salon-')&&n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=e.request.url;if(e.request.method!=='GET'||!u.startsWith(self.registration.scope)||u.includes('version.json'))return;
e.respondWith(caches.open(C).then(c=>c.match(e.request,{ignoreSearch:true})).then(h=>h||fetch(e.request)))});
