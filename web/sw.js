const V = 'gloss-__V__', PRE = __PRE__;
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(PRE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== 'shared' && k !== 'voice-v1').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (u.origin !== location.origin || /^\/(api|auth)\//.test(u.pathname)) return;
  if (e.request.method === 'POST' && u.pathname === '/share') { e.respondWith((async () => { const f = (await e.request.formData()).get('book'); if (f) await (await caches.open('shared')).put('/shared-book', new Response(f, {headers: {'x-name': encodeURIComponent(f.name || 'book.epub')}})); return Response.redirect('/?shared=1', 303); })()); return; }
  if (e.request.method !== 'GET') return;
  if (u.pathname.startsWith('/voice/v1/')) {
    e.respondWith((async () => {
      const cache = await caches.open('voice-v1'), saved = await cache.match(e.request);
      if (saved && !u.pathname.endsWith('.js')) return saved;
      try {
        const response = await fetch(e.request);
        if (response.ok) await cache.put(e.request, response.clone()).catch(() => {});
        return response;
      } catch (err) { if (saved) return saved; throw err; }
    })());
    return;
  }
  if (/^\/(privacy|support)(\.html)?$/.test(u.pathname)) return; // Plain pages, not the app.
  if (e.request.mode === 'navigate') { const c = () => caches.match('/', {cacheName: V}); e.respondWith((async () => { return (await c()) || fetch(e.request); })()); return; }
  e.respondWith(caches.match(e.request, {cacheName: V}).then(r => r || fetch(e.request).then(x => { if (x.ok && /^\/(a|f|icons|samples|pdf)\//.test(u.pathname)) { const y = x.clone(); caches.open(V).then(c => c.put(e.request, y)); } return x; })));
});

// Cache only the static model assets. No passage, recording or account data.
let preparing;
self.addEventListener('message', event => {
  if (event.data !== 'prepare-offline-voice') return;
  preparing ??= (async () => {
    const cache = await caches.open('voice-v1');
    for (const file of __VOICE_FILES__) {
      const url = '/voice/v1/' + file;
      if (!await cache.match(url)) await cache.add(url);
    }
  })().finally(() => { preparing = null; });
  event.waitUntil(preparing.catch(() => {}));
});
