// Syncing tasks, habits, workouts, notes, links, stock lists and the Opening Bell stocks between the hub and the phone, through server/worker.js (/sync).
// The Mac makes a secret code once; the phone types it in. From the code each device makes a room name and a key (HKDF);
// everything is scrambled here with AES-GCM, so the server only ever holds a package it cannot open.
//
// How changes are put together: every synced card keeps in data.sync.base what it looked like after the last sync. What differs
// from it now was changed here; that goes on top of the newest package, and the result comes back to the card. The base is saved
// inside the card, so an old tab that saves late can never look like "the owner deleted everything".
// The package: { key: [value, time] }. <letter>/<id> — an item is there (null: deleted), then its fields, like /text, /done, /d/<day>; <letter>/order.
// n/text — the note; b/<day> — the Opening Bell stocks of a day.
const Sync = (() => {
  const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', SIZE = 20; // 100 bits; no O, I, L or U, so it is easy to copy by hand
  const EVERY = 10000, KEEP = 90 * 864e5;
  // ids(list) → [[id, item]]. Links, stocks and days have no id of their own: what they are is the id (natural)
  const safe = encodeURIComponent, plain = (id) => decodeURIComponent(id.split('|')[0]); // no / or , in an id
  const byId = (list) => list.map(o => [String(o.id), o]);
  const KINDS = {
    todo: { p: 't', list: 'items', name: 'text', ids: byId, make: (id) => ({ id }), read: (o, f, k) => { f[k + '/done'] = !!o.done; if (o.done && o.on) f[k + '/on'] = o.on; },
      write: (o, f, k) => { o.done = f[k + '/done'] === true; if (o.done) o.on = f[k + '/on'] || ''; else delete o.on; } }, // on — the day it was finished
    habits: {
      p: 'h', list: 'habits', name: 'name', ids: byId, make: (id) => ({ id }),
      read: (o, f, k) => { for (const d in o.days || {}) if (o.days[d]) f[`${k}/d/${d}`] = true; },
      write: (o, f, k) => { const at = k + '/d/'; o.days = Object.fromEntries(Object.keys(f).filter(x => f[x] && x.startsWith(at)).map(x => [x.slice(at.length), true])); },
    },
    // workouts and sore marks in one list (muscles.js)
    muscles: {
      p: 'g', list: 'items', name: 'name', natural: true, ids: byId, make: (id) => ({ id }),
      read: (o, f, k) => { f[k + '/day'] = o.day; if (o.lv) f[k + '/lv'] = o.lv; else f[k + '/m'] = (o.m || []).join(); for (const x of ['s', 'r', 't']) if (o[x]) f[k + '/' + x] = o[x]; },
      write: (o, f, k) => { o.day = f[k + '/day'] || ''; if (f[k + '/lv']) { o.lv = f[k + '/lv']; delete o.name; } else o.m = split(f[k + '/m']); for (const x of ['s', 'r', 't']) if (f[k + '/' + x]) o[x] = f[k + '/' + x]; else delete o[x]; },
    },
    links: {
      p: 'l', list: 'links', name: 'title', natural: true, make: (id) => ({ title: '', url: plain(id) }),
      ids: (list) => { const n = {}; return list.map((o) => { const id = safe(o.url); n[id] = (n[id] || 0) + 1; return [n[id] > 1 ? `${id}|${n[id]}` : id, o]; }); }, // the same address twice
    },
    watchlist: { p: 'w', list: 'items', name: 'n', natural: true, ids: (list) => list.map(o => [safe(o.t), o]), make: (id) => ({ t: plain(id), n: '' }) },
    market: { p: 'm', list: 'items', natural: true, ids: (list) => list.map(t => [safe(t), t]), make: plain },
    notes: { p: 'n', note: true },
    bell: { p: 'b', days: true, natural: true }, // not a card: the Opening Bell stocks of each day, { days: { '2027-01-04': [...] } }
  };
  const CARDS = Object.keys(KINDS).filter(t => t !== 'bell');

  // ---------- code and scrambling ----------
  const tidy = (s) => String(s).toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
  const valid = (c) => c.length === SIZE && [...c].every(x => LETTERS.includes(x));
  const pretty = (c) => c.match(/.{4}/g).join('-');
  const newCode = () => [...crypto.getRandomValues(new Uint8Array(SIZE))].map(b => LETTERS[b & 31]).join('');
  async function keysOf(code) {
    const text = new TextEncoder(), root = await crypto.subtle.importKey('raw', text.encode(code), 'HKDF', false, ['deriveBits', 'deriveKey']);
    const how = (info) => ({ name: 'HKDF', hash: 'SHA-256', salt: text.encode('my-hub-sync-1'), info: text.encode(info) });
    const room = [...new Uint8Array(await crypto.subtle.deriveBits(how('room'), root, 256))].map(b => b.toString(16).padStart(2, '0')).join('');
    return { code, room, key: await crypto.subtle.deriveKey(how('key'), root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) };
  }
  const pipe = (data, through) => new Response(new Blob([data]).stream().pipeThrough(through)).arrayBuffer();
  async function seal(k, doc) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), plain = await pipe(JSON.stringify(doc), new CompressionStream('gzip'));
    return new Blob([iv, await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.key, plain)]).arrayBuffer();
  }
  async function unseal(k, buf) {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k.key, buf.slice(12));
    return JSON.parse(new TextDecoder().decode(await pipe(plain, new DecompressionStream('gzip'))));
  }
  const call = (url, k, method, version = 0, body = null) => fetch(url + '/sync', { method, body, headers: { Authorization: 'Bearer ' + k.room, 'X-Version': String(version) }, cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(12000) });

  // ---------- a card as flat keys, and back ----------
  function flat(type, data) {
    const K = KINDS[type], f = {};
    if (K.note) return { 'n/text': String(data.text || '').replace(/\r\n?/g, '\n') };
    if (K.days) { for (const d in data.days) f['b/' + d] = JSON.stringify(data.days[d]); return f; }
    const list = K.ids(Array.isArray(data[K.list]) ? data[K.list] : []);
    for (const [id, o] of list) { const k = `${K.p}/${id}`; f[k] = 1; if (K.name) f[`${k}/${K.name}`] = String(o[K.name] ?? ''); K.read?.(o, f, k); }
    f[K.p + '/order'] = list.map(([id]) => id).join();
    return f;
  }
  const split = (s) => s ? s.split(',') : [];
  const same = (a, b) => { const x = Object.keys(a); return x.length === Object.keys(b).length && x.every(k => a[k] === b[k]); };
  const isItem = (k) => k.split('/').length === 2 && !k.endsWith('/order');
  const live = (rec, p) => Object.keys(rec).filter(k => k.startsWith(p + '/') && isItem(k) && rec[k][0] !== null).map(k => k.slice(2));
  // what the package says this card should look like
  function view(type, rec) {
    const { p, name, note, days } = KINDS[type];
    if (note) return { 'n/text': rec['n/text']?.[0] ?? '' };
    const ids = live(rec, p), order = split(rec[p + '/order']?.[0]).filter(id => ids.includes(id)), f = {};
    for (const id of ids) if (!order.includes(id)) order.push(id);
    const set = new Set(ids);
    for (const k in rec) { const id = k.split('/')[1]; if (k.startsWith(p + '/') && set.has(id) && rec[k][0] !== null) f[k] = rec[k][0]; }
    if (days) return f;
    if (name) for (const id of ids) f[`${p}/${id}/${name}`] ??= '';
    if (type === 'todo') for (const id of ids) f[`${p}/${id}/done`] ??= false;
    f[p + '/order'] = order.join();
    return f;
  }
  // objects of tasks that stay are kept: open menus and "Undo" still point at them
  function write(type, data, f) {
    const K = KINDS[type];
    if (K.note) { data.text = f['n/text']; return; }
    if (K.days) { data.days = Object.fromEntries(Object.keys(f).sort().map(k => [k.slice(2), JSON.parse(f[k])])); return; }
    const old = new Map(K.ids(data[K.list] || []));
    data[K.list] = split(f[K.p + '/order']).map((id) => { const o = old.get(id) ?? K.make(id), k = `${K.p}/${id}`; if (K.name) o[K.name] = f[`${k}/${K.name}`]; K.write?.(o, f, k); return o; });
  }
  // a note changed on both sides: lines changed in different places are both taken; the same place keeps both versions, one after the other
  function blend(base, mine, theirs) {
    if (mine === theirs || theirs === base) return mine;
    if (mine === base) return theirs;
    const B = base.split('\n'), M = mine.split('\n'), T = theirs.split('\n');
    const span = (X) => { let a = 0, z = 0; while (a < B.length && a < X.length && B[a] === X[a]) a++; while (z < B.length - a && z < X.length - a && B[B.length - 1 - z] === X[X.length - 1 - z]) z++; return [a, B.length - z]; };
    const [a, b] = span(M), [c, d] = span(T), part = (X, from, to) => X.slice(from, X.length - (B.length - to));
    if (b < c || (b === c && a < b && c < d)) return [...B.slice(0, a), ...part(M, a, b), ...B.slice(b, c), ...part(T, c, d), ...B.slice(d)].join('\n');
    if (d < a || (d === a && a < b && c < d)) return [...B.slice(0, c), ...part(T, c, d), ...B.slice(d, a), ...part(M, a, b), ...B.slice(b)].join('\n');
    const x = Math.min(a, c), y = Math.max(b, d), m = part(M, x, y), t = part(T, x, y), has = (long, short) => long.join('\n').includes(short.join('\n'));
    return [...B.slice(0, x), ...(has(m, t) ? m : has(t, m) ? t : [...t, ...m]), ...B.slice(y)].join('\n');
  }
  // the first time a card joins: a task or habit both devices have under the same name becomes one
  function adopt(type, data, rec) {
    const K = KINDS[type];
    if (K.natural || K.note) return;
    const norm = (s) => String(s ?? '').trim().toLowerCase(), here = new Set((data[K.list] || []).map(o => o.id));
    const free = live(rec, K.p).filter(id => !here.has(id));
    for (const o of data[K.list] || []) {
      if (rec[`${K.p}/${o.id}`]) continue;
      const i = free.findIndex(id => norm(rec[`${K.p}/${id}/${K.name}`]?.[0]) === norm(o[K.name]));
      if (i >= 0) o.id = free.splice(i, 1)[0];
    }
  }
  // puts the changes made here on top of rec; true if there were any
  function merge(type, rec, now, base) {
    const { p, natural, note } = KINDS[type], t = Date.now(), ok = p + '/order';
    let changed = false;
    const set = (k, v) => { if (rec[k] && rec[k][0] === v) return; rec[k] = [v, t]; changed = true; };
    if (note) {
      const k = 'n/text', there = rec[k]?.[0] ?? '', mine = now[k];
      if (base) set(k, blend(base[k], mine, there)); else if (mine.trim() && !there.includes(mine)) set(k, there.trim() ? `${there}\n\n${mine}` : mine);
      return changed;
    }
    for (const k in now) if (k !== ok && (base ? now[k] !== base[k] : !(k in rec) || (natural && rec[k][0] === null))) set(k, now[k]);
    for (const k in base || {}) {
      if (k in now || k === ok) continue;
      if (isItem(k)) { set(k, null); for (const x in rec) if (x.startsWith(k + '/')) delete rec[x]; } else if (`${p}/${k.split('/')[1]}` in now) set(k, null);
    }
    if (!(ok in now)) return changed;
    const mine = split(now[ok]), was = base ? split(base[ok]).filter(id => mine.includes(id)).join() : split(rec[ok]?.[0]).join();
    if (base ? was !== now[ok] : !was && mine.length) set(ok, [...mine, ...live(rec, p).filter(id => !mine.includes(id))].join());
    return changed;
  }
  function prune(rec) {
    for (const k in rec) {
      const [p, id] = k.split('/');
      if ((rec[k][0] === null && Date.now() - rec[k][1] > KEEP) || (id !== 'order' && !(`${p}/${id}` in rec))) delete rec[k];
    }
  }

  // ---------- one round ----------
  // host: { auto, lists() → [{ type, data, body (null when not on screen), draw() }], save() }
  let host = null, cfg = null, keys = null, doc = null, busy = null, again = false, wait = 0, gen = 0, timer = 0;
  const status = { at: 0, error: '' };
  const tell = () => window.dispatchEvent(new Event('torii:sync'));
  // On the phone every card takes part. On the Mac the first card of each kind joins by itself, once (cfg.seen); others with a right click
  const marked = () => host.lists().filter(l => CARDS.includes(l.type) && l.data.sync);
  async function enlist() {
    const all = host.lists().filter(l => CARDS.includes(l.type)), seen = { ...cfg.seen };
    for (const l of all) if (host.auto || (!seen[l.type] && !all.some(x => x.type === l.type && x.data.sync))) { l.data.sync ??= {}; seen[l.type] = 1; }
    for (const l of all) if (l.data.sync) seen[l.type] = 1;
    if (Object.keys(seen).length !== Object.keys(cfg.seen || {}).length) { cfg.seen = seen; await Store.set('sync', cfg); }
  }
  let lastKey = 0;
  document.addEventListener('input', () => { lastKey = Date.now(); }, true);
  const noteOf = (l) => l.body?.querySelector('textarea');
  // do not change a card under the owner's fingers; it waits for the next round
  function typing(l) {
    const at = document.activeElement;
    if (l.type === 'notes') { const ta = noteOf(l); return !!ta && (ta.value !== flat('notes', l.data)['n/text'] || (ta === at && Date.now() - lastKey < 4000)); }
    if (document.querySelector('.modal-backdrop.open:not(.sync-back), .inspector')) return true; // a form may hold the old list
    if (l.body?.querySelector('.mu-side.picking, .mu-over:not([hidden])') && (l.body.querySelector('.mu-side.picking') || l.body.contains(document.activeElement))) return true; // a workout being put together
    return !!l.body && [...l.body.querySelectorAll('input[type=text]')].some(x => x === at || (x.classList.contains('pg-input') && x.value.trim()));
  }
  function draw(l) {
    const ta = l.type === 'notes' && noteOf(l);
    if (!ta) return l.draw();
    const at = ta.selectionStart, top = ta.scrollTop; // the note stays open: a redraw would put the old text back
    ta.value = l.data.text;
    if (ta === document.activeElement) ta.setSelectionRange(at, at);
    ta.scrollTop = top;
    ta.dispatchEvent(new Event('scroll'));
  }
  const baseOf = (l) => l.data.sync.room === keys.room.slice(0, 12) ? l.data.sync.base : null; // another code: start from nothing

  async function round() {
    const mine = gen;
    cfg = await Store.get('sync', null); // another tab may have connected or stopped
    if (mine !== gen || !cfg || cfg.gone) { if (!cfg) doc = null; return; }
    if (keys?.code !== cfg.code) { keys = await keysOf(cfg.code); doc = null; }
    for (let n = 0; n < 5; n++) {
      const r = await call(cfg.url, keys, 'GET', doc?.v || 0);
      if (r.status === 404 && cfg.fresh) doc = { v: 0, rec: {} };
      else if (r.status === 404) { if (mine === gen) { cfg = { ...cfg, gone: true }; doc = null; await Store.set('sync', cfg); } return; }
      else if (r.status === 200) doc = { v: +r.headers.get('X-Version'), rec: await unseal(keys, await r.arrayBuffer()) };
      else if (r.status !== 204 || !doc) throw new Error('status ' + r.status);
      if (mine !== gen) return;

      await enlist();
      if (Store.hasChrome) await Stocks.Days.sync(); // the morning's stocks, even when their card is on another layout
      const days = { type: 'bell', data: { days: await Stocks.Days.get(), sync: await Store.get('bellSync', {}) } };
      const lists = [...marked(), days], rec = structuredClone(doc.rec);
      let changed = !!cfg.fresh;
      const sent = lists.map((l) => {
        let base = baseOf(l);
        if (!base && CARDS.includes(l.type) && Object.keys(rec).some(k => k.startsWith(KINDS[l.type].p + '/')) && same(flat(l.type, l.data), flat(l.type, Widgets[l.type].defaults))) base = flat(l.type, l.data); // never touched: the samples are not the owner's
        if (!base) adopt(l.type, l.data, rec);
        const now = flat(l.type, l.data);
        if (merge(l.type, rec, now, base)) changed = true;
        return now;
      });
      if (changed) {
        prune(rec);
        const p = await call(cfg.url, keys, 'PUT', doc.v, await seal(keys, rec));
        if (mine !== gen) return;
        if (p.status === 409) continue; // the other device was faster: take its version and try again
        if (p.status === 507) throw new Error('full');
        if (p.status !== 200) throw new Error('status ' + p.status);
        doc = { v: +p.headers.get('X-Version'), rec };
        if (cfg.fresh) { delete cfg.fresh; await Store.set('sync', cfg); }
      }
      let dirty = false;
      days.data.days = await Stocks.Days.get();
      const before = JSON.stringify(days.data.sync);
      let newDays = false;
      const still = new Set(host.lists().map(l => l.data));
      lists.forEach((l, i) => {
        if (l !== days && (!still.has(l.data) || !l.data.sync)) return;
        const keep = (base) => { if (l !== days && (!baseOf(l) || !same(baseOf(l), base))) dirty = true; l.data.sync = { room: keys.room.slice(0, 12), base }; };
        const want = view(l.type, doc.rec);
        if (!same(flat(l.type, l.data), sent[i])) { keep(sent[i]); again = true; return; } // changed while we were talking: next round
        if (same(want, sent[i])) return keep(want);
        if (l === days) { write('bell', l.data, want); newDays = true; return keep(want); }
        if (typing(l)) return keep(sent[i]);
        write(l.type, l.data, want); keep(want); draw(l);
      });
      if (dirty) host.save();
      if (newDays) await Stocks.Days.put(days.data.days);
      if (JSON.stringify(days.data.sync) !== before) await Store.set('bellSync', days.data.sync);
      status.at = Date.now(); status.error = ''; wait = 0;
      return;
    }
    throw new Error('busy');
  }
  // one round at a time; a call during a round asks for one more
  function run() {
    if (!host) return Promise.resolve();
    if (busy) { again = true; return busy; }
    return busy = (async () => {
      try { do { again = false; await round(); } while (again); } catch (e) {
        console.info('[sync]', e?.message);
        status.error = e?.message === 'full' ? 'The online store is full.' : e?.name === 'OperationError' ? 'The online copy could not be opened with this code.' : 'No connection. Your changes are saved here and will sync later.';
        wait = Date.now() + 20000;
      } finally { busy = null; tell(); }
    })();
  }
  const pending = () => cfg && !cfg.gone && keys && marked().some(l => { const b = baseOf(l); return !b || !same(flat(l.type, l.data), b); });
  const soon = (ms) => { clearTimeout(timer); timer = setTimeout(run, ms); };

  async function start(h) {
    host = h;
    cfg = await Store.get('sync', null);
    window.addEventListener('torii:saved', (e) => { if (cfg && (e.detail === 'bellDays' || (['widgets', 'phone'].includes(e.detail) && pending()))) soon(500); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden || pending()) run(); });
    window.addEventListener('online', run);
    document.addEventListener('focusout', () => { if (cfg) soon(300); });
    setInterval(() => { if (!document.hidden && Date.now() > wait) run(); }, EVERY);
    await run();
  }

  // ---------- connecting ----------
  const address = (s) => { try { const u = new URL(/^https?:/i.test(s.trim()) ? s.trim() : 'https://' + s.trim()); return u.protocol === 'https:' || u.hostname === 'localhost' ? u.origin : ''; } catch { return ''; } };
  async function connect(next) {
    await busy;
    gen++; doc = null; keys = null; wait = 0; status.error = '';
    await Store.set('sync', cfg = next);
    await run();
    return status.error;
  }
  // the Mac: makes the code. Returns an error text or ''
  async function create(text) {
    const url = address(text);
    if (!url) return 'That does not look like a web address.';
    const code = newCode(), k = await keysOf(code), r = await call(url, k, 'GET').catch(() => null);
    if (r?.status !== 404 || !r.headers.has('Content-Type') || !r.headers.get('Content-Type').startsWith('application/octet-stream')) return 'No syncing found at that address. Check it, and make sure the newest version is published.';
    return connect({ url, code, fresh: true });
  }
  // the phone: uses it
  async function join(text, url = location.origin) {
    const code = tidy(text);
    if (!valid(code)) return `The code has ${SIZE} letters and numbers.`;
    const r = await call(url, await keysOf(code), 'GET').catch(() => null);
    if (!r) return 'No connection. Try again.';
    if (r.status === 404) return 'No such code. Compare it with the one on your Mac.';
    if (r.status !== 200) return 'The online store did not answer. Try again later.';
    return connect({ url, code });
  }
  async function stop(erase) {
    await busy;
    const was = cfg;
    if (erase && was && !was.gone) {
      const r = await call(was.url, await keysOf(was.code), 'DELETE').catch(() => null);
      if (!r?.ok) return 'No connection, so the online copy is still there. Try again.';
    }
    gen++; cfg = doc = keys = null; status.at = 0; status.error = '';
    await Store.remove('sync'); await Store.remove('bellSync');
    for (const l of host.lists()) delete l.data.sync;
    host.save(); tell();
    return '';
  }

  const when = () => status.error || (status.at ? `Last synced ${new Date(status.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Connecting…');

  // ---------- the window on the Mac ----------
  function open() {
    const box = h('div', { class: 'modal sync-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Sync with my phone', translate: 'no' }), back = h('div', { class: 'modal-backdrop open sync-back' }, box), from = document.activeElement;
    const close = () => { back.remove(); window.removeEventListener('torii:sync', line); window.removeEventListener('keydown', key, true); from?.focus?.({ preventScroll: true }); };
    const key = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); } };
    const note = h('p', { class: 'sync-note', role: 'status' });
    const line = () => { if (!box.isConnected) return; if (cfg?.gone || (box.dataset.on && !cfg)) return paint(); if (box.dataset.on) note.textContent = when(); };
    const btn = (text, onclick, cls = '') => h('button', { type: 'button', class: 'pill ' + cls, onclick }, text);
    function paint() {
      const on = cfg && !cfg.gone;
      note.textContent = '';
      if (on) {
        box.dataset.on = '1';
        const shown = pretty(cfg.code);
        let sure = false;
        const end = btn('Stop syncing', async () => {
          if (!sure) { sure = true; end.textContent = 'Stop and erase the online copy?'; return; }
          end.disabled = true;
          const err = await stop(true);
          if (err) { end.disabled = false; note.textContent = err; } else paint();
        });
        box.replaceChildren(h('h3', {}, 'Sync with my phone'),
          h('p', {}, 'On your phone, open your hub page, tap “Sync with my Mac” and type this code:'),
          h('div', { class: 'sync-code' }, shown),
          h('p', {}, 'Keep it to yourself. Anyone with this code can read and change your lists and notes.'), note,
          h('div', { class: 'modal-actions' }, end, btn('Copy code', () => navigator.clipboard.writeText(shown).then(() => { note.textContent = 'Copied'; }, () => { note.textContent = 'Could not copy. Type it by hand.'; })), btn('Done', close, 'pill-accent')));
        note.textContent = when();
        return;
      }
      delete box.dataset.on;
      const input = h('input', { type: 'text', class: 'sync-input', placeholder: 'daily-interface.yourname.workers.dev', 'aria-label': 'Address of your phone page', autocomplete: 'off', spellcheck: 'false', value: cfg?.url || '' });
      const go = h('button', { type: 'submit', class: 'pill pill-accent' }, 'Make a code');
      box.replaceChildren(h('h3', {}, 'Sync with my phone'), h('form', { onsubmit: async (e) => {
        e.preventDefault(); go.disabled = true; note.textContent = 'Connecting…';
        const err = await create(input.value);
        go.disabled = false;
        if (err && !(cfg && !cfg.gone)) note.textContent = err; else paint();
      } },
      h('p', {}, 'Your tasks, habits, workouts, notes, links and stocks will be the same here and on your phone. They are scrambled before they leave this computer.'),
      h('label', { class: 'sync-label' }, 'Address of your phone page (on the phone it is under Settings)', input), note,
      h('div', { class: 'modal-actions' }, btn('Cancel', close), go)));
      input.focus();
    }
    back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
    window.addEventListener('keydown', key, true); window.addEventListener('torii:sync', line);
    document.body.append(back); paint(); box.querySelector('input, .pill-accent')?.focus();
  }

  // right click on a task list or habits card on the Mac: take part in syncing or not
  for (const type of CARDS) {
    const render = Widgets[type].render;
    Widgets[type].render = function (body, data, ctx) {
      return render.call(this, body, data, { ...ctx, menu: (fn) => ctx.menu((e) => {
        const own = fn(e);
        if (!cfg || cfg.gone || host.auto || e.target.closest('input, textarea')) return own;
        const flip = data.sync ? ['Stop syncing this card', () => { delete data.sync; ctx.save(); }] : ['Sync with my phone', () => { data.sync = {}; ctx.save(); run(); }];
        return [...own, ...(own.length ? [null] : []), flip];
      }) });
    };
  }

  // for the prompt orb: the same address and the same proof as syncing
  async function post(path, body, type) {
    if (!cfg || cfg.gone) throw new Error('not connected');
    const k = keys?.code === cfg.code ? keys : await keysOf(cfg.code);
    return fetch(cfg.url + path, { method: 'POST', body, headers: { Authorization: 'Bearer ' + k.room, 'Content-Type': type }, cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(60000) });
  }

  return { start, open, join, stop, when, post, get on() { return !!cfg && !cfg.gone; }, get gone() { return !!cfg?.gone; }, _: { flat, view, merge, adopt, write, blend, prune, seal, unseal, keysOf, tidy, valid, run } };
})();
