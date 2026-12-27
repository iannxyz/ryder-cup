// Keeps a copy of the page on the phone so it opens with no signal. Scores are handled by store.js, not here.
const CACHE = 'rc-5', FILES = ['./', 'index.html', 'style.css', 'config.js', 'scoring.js', 'store.js', 'app.js'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {      // lettering: keep the first copy
    e.respondWith(caches.open(CACHE).then(async c => await c.match(e.request) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))); return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin || /^\/(events|_sim)/.test(u.pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), saved = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!saved) return net;
    net.catch(() => {});
    return Promise.race([net, new Promise(r => setTimeout(r, 2500))]).then(r => r || saved, () => saved);
  })());
});
