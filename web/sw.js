const V = 'gloss-__V__', PRE = __PRE__;
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(PRE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'shared').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (u.origin !== location.origin || /^\/(api|auth)\//.test(u.pathname)) return;
  if (e.request.method === 'POST' && u.pathname === '/share') { e.respondWith((async () => { const f = (await e.request.formData()).get('book'); if (f) await (await caches.open('shared')).put('/shared-book', new Response(f, {headers: {'x-name': encodeURIComponent(f.name || 'book.epub')}})); return Response.redirect('/?shared=1', 303); })()); return; }
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') { const c = () => caches.match('/', {cacheName: V}); e.respondWith((async () => { if (u.searchParams.has('k') && !u.searchParams.has('home')) { try { return await fetch(e.request, {signal: AbortSignal.timeout(2500)}); } catch {} } return (await c()) || fetch(e.request); })()); return; }
  e.respondWith(caches.match(e.request, {cacheName: V}).then(r => r || fetch(e.request).then(x => { if (x.ok && /^\/(a|f|icons|samples)\//.test(u.pathname)) { const y = x.clone(); caches.open(V).then(c => c.put(e.request, y)); } return x; })));
});
