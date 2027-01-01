// Runs on Cloudflare in front of the phone page: gives out phone.html at "/", and fetches stock prices,
// because Yahoo Finance does not answer ordinary web pages directly. Keeps nothing and knows nothing about the owner.
const YAHOO = 'https://query1.finance.yahoo.com';
// only the two requests stocks.js makes, nothing else: this must not become an open door to other addresses
const PATH = /^\/v8\/finance\/(chart\/(\^|%5E)?[A-Za-z0-9]([A-Za-z0-9.-]|=|%3D){0,11}|spark)$/;
const PARAMS = ['interval', 'range', 'period1', 'period2', 'includePrePost', 'symbols'];
const json = (status, text) => new Response(JSON.stringify({ error: text }), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

async function prices(request, url, ctx) {
  if (request.method !== 'GET') return json(405, 'GET only');
  if (request.headers.get('Sec-Fetch-Site') !== 'same-origin') return json(403, 'Only for the hub');
  const path = url.pathname.slice('/prices'.length);
  if (!PATH.test(path)) return json(404, 'Unknown');
  const ask = new URL(YAHOO + path);
  for (const k of PARAMS) { const v = url.searchParams.get(k); if (v && v.length < 400) ask.searchParams.set(k, v); }

  // one answer serves every request in the next few seconds, so Yahoo is asked less often
  const key = new Request(ask), cache = caches.default, hit = await cache.match(key);
  if (hit) return hit;
  let r;
  try {
    r = await fetch(ask, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  } catch { return json(504, 'No answer from Yahoo'); }
  if (!r.ok) return json(r.status, 'Yahoo said ' + r.status); // 429: the page waits two minutes and tries again
  const out = new Response(r.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=8' } });
  ctx.waitUntil(cache.put(key, out.clone()));
  return out;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/prices/')) return prices(request, url, ctx);
    if (url.pathname === '/') {
      const page = await env.ASSETS.fetch(new Request(new URL('/phone.html', url), request));
      const out = new Response(page.body, page);
      out.headers.set('X-Robots-Tag', 'noindex'); // not for search engines
      out.headers.set('X-Frame-Options', 'DENY');
      return out;
    }
    return new Response('Not found', { status: 404 });
  },
};
