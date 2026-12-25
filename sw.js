// Offline copy. Always asks the network first, so visitors get fresh results and new versions; the saved copy is only a fallback.
const NAME = 'lotto-15', V = '?v=15';
const FILES = ['./', 'lab.html', 'inter.woff2', 'icon.svg?v=15', 'manifest.webmanifest?v=15', ...['engine', 'main', 'lines', 'results', 'games', 'scene', 'stats', 'lab', 'sound', 'share', 'check', 'scan', 'three.module.min'].map(f => f + '.js' + V), ...['642', '645', '649', '655', '658'].map(g => `draws/${g}.csv`), 'draws/jackpots.json', 'draws/special.json', 'icon-v4-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then(c => Promise.allSettled(FILES.map(f => c.add(f))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('lotto-') && n != NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method != 'GET' || u.origin != location.origin) return;
  const key = u.pathname.includes('/draws/') || e.request.mode == 'navigate' ? u.origin + (u.pathname.endsWith('/index.html') ? u.pathname.slice(0, -10) : u.pathname) : e.request;
  const net = fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(NAME).then(c => c.put(key, copy))); } return r; });
  const saved = () => caches.open(NAME).then(c => c.match(key));
  const slow = new Promise(f => setTimeout(f, 4000)).then(saved); // on a very slow connection, show the saved copy
  e.respondWith(Promise.race([net.then(r => r.ok ? r : saved().then(s => s || r)), slow.then(s => s || net)]).catch(() => saved().then(s => s || Response.error())));
});
