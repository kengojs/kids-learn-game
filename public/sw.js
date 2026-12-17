/* 语灵勇者 service worker: keeps the art, voice and built scripts on the device, so a second visit opens almost at once
   (the web build only; main.ts registers it). Pictures and voice clips keep their names across releases, so each one is
   served from the device at once and, at most every REFRESH_MS, asked again in the background: a changed picture shows
   on the next visit. Built scripts carry a content hash in their name and never change. The page, the content tables,
   sw.js and the API are never kept here (always fresh from the server). */
const CACHE = 'yl-files-v1';
const REFRESH_MS = 12 * 60 * 60 * 1000;
const STAMP = 'x-yl-cached-at';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('yl-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

/** a built script, style or font: its name carries a content hash (assets/<name>-<hash>.<ext>) */
const hashed = p => /\/assets\/[^/]+-[A-Za-z0-9_-]{8}\.(?:js|css|woff2?)$/.test(p);
/** a picture or voice clip */
const media = p => /\/(?:assets|audio)\//.test(p) && /\.(?:png|jpe?g|webp|gif|mp3|ogg|m4a|wav)$/.test(p);

async function store(cache, req, res) {
  if (!res || res.status !== 200 || res.type !== 'basic') return;
  const headers = new Headers(res.headers);
  headers.set(STAMP, String(Date.now()));
  const body = await res.blob();
  await cache.put(req, new Response(body, { status: 200, statusText: res.statusText, headers }));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  const p = url.pathname;
  if (!hashed(p) && !media(p)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: false });
    if (hit) {
      const at = Number(hit.headers.get(STAMP) || 0);
      if (!hashed(p) && Date.now() - at > REFRESH_MS) {
        // ask again in the background ("unchanged" answers are cheap); the stored copy answers now
        e.waitUntil(fetch(req, { cache: 'no-cache' }).then(res => store(cache, req, res.clone())).catch(() => {}));
      }
      return hit;
    }
    const res = await fetch(req);
    e.waitUntil(store(cache, req, res.clone()).catch(() => {}));
    return res;
  })());
});
