// The phone page without a signal: always the newest version when there is a connection, the saved one when there is not.
const NAME = 'hub-1', PAGE = 'phone.html';
const FONTS = ['fonts/manrope-latin-wght-normal.woff2', 'fonts/unbounded-latin-wght-normal.woff2'];
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(NAME), page = await fetch(PAGE, { cache: 'no-store' });
  const files = [...(await page.clone().text()).matchAll(/(?:src|href)="([^"#?]+)/g)].map(m => m[1]);
  await cache.put(PAGE, page);
  await Promise.all([...new Set([...files, ...FONTS])].map(f => cache.add(f).catch(() => {})));
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== NAME) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || /^\/(prices|sync)/.test(url.pathname)) return;
  const page = e.request.mode === 'navigate', key = page ? PAGE : e.request;
  if (page && !['/', '/' + PAGE].includes(url.pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(NAME);
    try {
      const r = await fetch(e.request, { signal: AbortSignal.timeout(5000) });
      if (r.ok) e.waitUntil(cache.put(key, r.clone()));
      return r;
    } catch (err) {
      const old = await cache.match(key, { ignoreSearch: true });
      if (old) return old;
      throw err;
    }
  })());
});
