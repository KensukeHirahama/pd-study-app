// Service Worker: アプリ本体と学習データを事前キャッシュして、オフラインで動かす。
// version.js(build_data.py が生成)の版番号が変わると、新しいキャッシュに入れ替わる。
importScripts('version.js');

const CACHE = `pd-study-${self.APP_VERSION}`;
const SCOPE = self.registration.scope;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(self.PRECACHE.map(async (rel) => {
      const url = new URL(rel, SCOPE).href;
      const res = await fetch(new Request(url, { cache: 'reload' })); // ブラウザのHTTPキャッシュを使わずに取り直す
      if (!res.ok) throw new Error(`precache failed: ${url} ${res.status}`);
      await cache.put(url, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith('pd-study-') && k !== CACHE) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 外部のものは触らない(そもそも使っていない)
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && url.href.startsWith(SCOPE)) cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') {
        const fallback = await cache.match(new URL('index.html', SCOPE).href);
        if (fallback) return fallback;
      }
      throw err;
    }
  })());
});
