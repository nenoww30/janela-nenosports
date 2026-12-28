/* Janela de Transferências PES 6 — service worker (PWA)
   Rede primeiro para o site continuar sempre atualizado; cache só como reserva (offline). */
const CACHE = 'janela-pes6-v3.10.1';
const SCOPE = new URL('./', self.location.href).href;
const INDEX = new URL('index.html', SCOPE).href;
const CORE = [
  SCOPE, INDEX,
  new URL('dados.json', SCOPE).href,
  new URL('manifest.webmanifest', SCOPE).href,
  new URL('logo.png', SCOPE).href,
  new URL('icon-192.png', SCOPE).href,
  new URL('icon-512.png', SCOPE).href,
  new URL('icon-maskable-192.png', SCOPE).href,
  new URL('icon-maskable-512.png', SCOPE).href,
  new URL('apple-touch-icon.png', SCOPE).href
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(CORE.map(async u => {
      try {
        const r = await fetch(u, { cache: 'reload' });
        if (r && r.ok) await c.put(u, r);
      } catch (_) { /* tenta os outros; o cache de rede continua valendo */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const ks = await caches.keys();
    await Promise.all(ks.filter(k => k.startsWith('janela-pes6-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return; // Firebase e CDN passam direto

  // abrir o site/app: tenta a rede; offline cai para o index guardado
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res && res.ok && res.type === 'basic') {
          const c = await caches.open(CACHE);
          await c.put(INDEX, res.clone());
        }
        return res;
      } catch (err) {
        const c = await caches.open(CACHE);
        const hit = await c.match(req, { ignoreSearch: true }) || await c.match(INDEX, { ignoreSearch: true }) || await c.match(SCOPE);
        if (hit) return hit;
        throw err;
      }
    })());
    return;
  }

  // escudos e imagens: cache primeiro (rápido), rede se faltar
  if (u.pathname.includes('/escudos/') || req.destination === 'image') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && res.ok && res.type === 'basic') await c.put(req, res.clone());
        return res;
      } catch (err) {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })());
    return;
  }

  // arquivos do site (dados.json, manifest, fontes etc.): rede primeiro, cache como reserva
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') {
        const c = await caches.open(CACHE);
        await c.put(req, res.clone());
      }
      return res;
    } catch (err) {
      const c = await caches.open(CACHE);
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
