// Deja la app guardada para abrirla sin internet. Solo toca su propia caché.
const V = "compras-v3", LEC = "compras-lector-1", SHARED = "compras-compartido", FILES = ["./", "index.html", "calc.js", "factura.js", "captura.js", "app.js", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "no-cache" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("compras-") && ![V, LEC, SHARED].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method === "POST" && u.searchParams.has("compartir")) {
    e.respondWith((async () => {
      try {
        const files = (await e.request.formData()).getAll("files").filter(f => f && f.size), c = await caches.open(SHARED);
        for (const k of await c.keys()) await c.delete(k);
        for (let i = 0; i < Math.min(files.length, 20); i++) await c.put("./compartido/" + i, new Response(files[i], { headers: { "content-type": files[i].type || "image/jpeg" } }));
      } catch {}
      return Response.redirect("./?compartido", 303);
    })()); return;
  }
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // El lector pesa 6 MB: se descarga una vez y se queda guardado.
  if (u.pathname.includes("/lector/")) { e.respondWith(caches.open(LEC).then(async c => { const h = await c.match(e.request); if (h) return h; const r = await fetch(e.request); if (r.ok) await c.put(e.request, r.clone()); return r; })); return; }
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then(k => k.put(e.request, c))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
