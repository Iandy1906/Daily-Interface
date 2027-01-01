// Runs on Cloudflare in front of the phone page: gives out phone.html at "/", and fetches stock prices,
// because Yahoo Finance does not answer ordinary web pages directly.
// It also keeps one scrambled package for syncing. The key never comes here, so nobody can read the package on Cloudflare.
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

// ---------- syncing ----------
// The extension calls from its own address, so any origin may ask. What protects the data is the long secret in Authorization
// (made from the code on the devices) and the scrambling; there are no cookies.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, PUT, DELETE', 'Access-Control-Allow-Headers': 'Authorization, X-Version', 'Access-Control-Expose-Headers': 'X-Version', 'Access-Control-Max-Age': '86400' };
const MAX = 1_000_000, ROOMS = 5, STALE = 90 * 864e5;
const answer = (status, version = null, body = null) => new Response(body, { status, headers: { ...CORS, 'Cache-Control': 'no-store', 'Content-Type': 'application/octet-stream', ...(version === null ? {} : { 'X-Version': String(version) }) } });

async function sync(request, env) {
  if (request.method === 'OPTIONS') return answer(204);
  const room = request.headers.get('Authorization')?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
  if (!room) return answer(401);
  if (Number(request.headers.get('Content-Length')) > MAX) return answer(413);
  // one object holds everything: its requests run one after another, so two devices cannot overwrite each other
  return env.SYNC.get(env.SYNC.idFromName('hub')).fetch(request);
}

export class Sync {
  constructor(state) { this.store = state.storage; }
  // GET — the package, or 204 if the caller already has this version. PUT — a new one, only on top of the newest version (else 409).
  // DELETE — erase it. X-Version 0 in a PUT makes a new room
  async fetch(request) {
    const room = 'room:' + request.headers.get('Authorization').slice(7), version = Number(request.headers.get('X-Version')) || 0;
    const body = request.method === 'PUT' ? await request.arrayBuffer() : null; // read first: nothing may come between looking and writing
    if (body && (body.byteLength > MAX || body.byteLength < 29)) return answer(413);
    const now = await this.store.get(room);
    if (request.method === 'GET') return !now ? answer(404) : now.v === version ? answer(204, now.v) : answer(200, now.v, now.body);
    if (request.method === 'DELETE') { await this.store.delete(room); return answer(204); }
    if (request.method !== 'PUT') return answer(405);
    if (now ? now.v !== version : version) return answer(now ? 409 : 404, now?.v ?? null);
    if (!now) {
      // a stranger who finds the address must not fill the store: a few rooms, and only forgotten ones make way
      const all = [...await this.store.list({ prefix: 'room:' })];
      if (all.length >= ROOMS) {
        const old = all.filter(([, r]) => Date.now() - r.at > STALE).sort((a, b) => a[1].at - b[1].at)[0];
        if (!old) return answer(507);
        await this.store.delete(old[0]);
      }
    }
    await this.store.put(room, { v: version + 1, body, at: Date.now() });
    return answer(200, version + 1);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/prices/')) return prices(request, url, ctx);
    if (url.pathname === '/sync') return sync(request, env);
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
