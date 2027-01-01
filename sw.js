// Dulce Gustito: guarda la app en el teléfono para que abra sin internet
// y descarga la versión nueva en segundo plano cuando hay conexión.
const C = 'dulcegustito-v13';
const ASSETS = ['./', 'index.html', 'manifest.json', 'app.webmanifest', 'icon-192.png', 'icon-512.png', 'qrcode.js', 'bricolage.woff'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C && x !== 'dg-share').map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  // Archivo compartido desde Telegram (Compartir → Dulce Gustito): se guarda y la app lo carga al abrir
  if (r.method === 'POST' && new URL(r.url).search.includes('compartido')) {
    e.respondWith((async () => {
      try {
        const fd = await r.formData(); const f = fd.get('archivo');
        if (f) { const c = await caches.open('dg-share'); await c.put('compartido', new Response(await f.text())); }
      } catch (err) {}
      return Response.redirect('./index.html?recibido=1', 303);
    })());
    return;
  }
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  // Las otras apps de esta cuenta (cada una en su carpeta, como /Caja-kamila/) no son de Dulce Gustito: no tocarlas
  if (u.origin === location.origin && u.pathname.indexOf('/', 1) !== -1) return;
  // Letras de Google Fonts: se guardan para que la app se vea igual sin internet
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(C).then(async c => {
      const hit = await c.match(r);
      if (hit) return hit;
      try { const res = await fetch(r); if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone()); return res; }
      catch (err) { return new Response('', { status: 503 }); }
    }));
    return;
  }
  if (u.origin !== location.origin) return;
  e.respondWith(caches.open(C).then(async c => {
    const hit = (await c.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' ? await c.match('index.html') : null);
    // cache: 'no-cache' = pregunta siempre a GitHub si hay versión nueva (no usa la copia vieja del navegador)
    const net = fetch(r.mode === 'navigate' ? new Request(r.url, { cache: 'no-cache' }) : new Request(r, { cache: 'no-cache' })).then(res => {
      if (res && res.ok) { c.put(r, res.clone()); if (r.mode === 'navigate') c.put('index.html', res.clone()); }
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || new Response('Sin conexión', { status: 503 });
  }));
});

// Avisos de pedidos: llegan aunque la app esté cerrada
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (err) {}
  e.waitUntil((async () => {
    const R = self.registration, ya = async () => { try { return await R.getNotifications(); } catch (err) { return []; } };
    const nuevo = d.s || (await ya()).some(n => n.tag === d.g && n.data && n.data.s) ? 1 : 0;
    await R.showNotification(d.t || 'Dulce Gustito', { body: d.b || 'Hay cambios en los pedidos', tag: d.g || undefined, renotify: !!d.g, icon: 'icon-192.png', lang: 'es', data: { s: nuevo } });
    try {
      const n = Math.max((await ya()).filter(x => x.data && x.data.s).length, nuevo);
      if (n && self.navigator.setAppBadge) await self.navigator.setAppBadge(n);
    } catch (err) {}
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(L => {
    const w = L.find(x => { const p = new URL(x.url).pathname; return p === '/' || p === '/index.html'; });
    return w ? w.focus() : self.clients.openWindow('./index.html');
  }));
});
