// Keeps a copy of the page on the phone so it opens with no signal. Scores are handled by store.js, not here.
// Raise V here and every ?v= in index.html together on each publish, so nobody gets a mix of old and new files.
const V = 13, CACHE = 'rc-' + V, FILES = ['./', 'index.html', ...['style.css', 'config.js', 'scoring.js', 'store.js', 'courses.js', 'app.js'].map(f => `${f}?v=${V}`)];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {      // lettering: keep the first copy
    e.respondWith(caches.open(CACHE).then(async c => await c.match(e.request) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))); return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin || /^\/(events|_sim)/.test(u.pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), saved = await c.match(e.request, { ignoreSearch: true });
    // Always ask the site for changes: browsers would otherwise reuse an old copy for 10 minutes.
    const net = fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!saved) return net;
    net.catch(() => {});
    return Promise.race([net, new Promise(r => setTimeout(r, 2500))]).then(r => r || saved, () => saved);
  })());
});
