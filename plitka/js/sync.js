// Syncing tasks and habits between the hub and the phone, through server/worker.js (/sync).
// The Mac makes a secret code once; the phone types it in. From the code each device makes a room name and a key (HKDF);
// everything is scrambled here with AES-GCM, so the server only ever holds a package it cannot open.
//
// How changes are put together: every synced card keeps in data.sync.base what it looked like after the last sync. What differs
// from it now was changed here; that goes on top of the newest package, and the result comes back to the card. The base is saved
// inside the card, so an old tab that saves late can never look like "the owner deleted everything".
// The package: { key: [value, time] }. t/<id> and h/<id> — a task or habit is there (null: deleted), then /text, /done, /name, /d/<day>; t/order, h/order.
const Sync = (() => {
  const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', SIZE = 20; // 100 bits; no O, I, L or U, so it is easy to copy by hand
  const EVERY = 10000, KEEP = 90 * 864e5;
  const KINDS = {
    todo: { p: 't', list: 'items', name: 'text', read: (o, f, k) => { f[k + '/done'] = !!o.done; }, write: (o, f, k) => { o.done = f[k + '/done'] === true; } },
    habits: {
      p: 'h', list: 'habits', name: 'name',
      read: (o, f, k) => { for (const d in o.days || {}) if (o.days[d]) f[`${k}/d/${d}`] = true; },
      write: (o, f, k) => { const at = k + '/d/'; o.days = Object.fromEntries(Object.keys(f).filter(x => f[x] && x.startsWith(at)).map(x => [x.slice(at.length), true])); },
    },
  };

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
    const K = KINDS[type], f = {}, list = Array.isArray(data[K.list]) ? data[K.list] : [];
    for (const o of list) { const k = `${K.p}/${o.id}`; f[k] = 1; f[`${k}/${K.name}`] = String(o[K.name] ?? ''); K.read(o, f, k); }
    f[K.p + '/order'] = list.map(o => o.id).join();
    return f;
  }
  const split = (s) => s ? s.split(',') : [];
  const same = (a, b) => { const x = Object.keys(a); return x.length === Object.keys(b).length && x.every(k => a[k] === b[k]); };
  const isItem = (k) => k.split('/').length === 2 && !k.endsWith('/order');
  const live = (rec, p) => Object.keys(rec).filter(k => k.startsWith(p + '/') && isItem(k) && rec[k][0] !== null).map(k => k.slice(2));
  // what the package says this card should look like
  function view(type, rec) {
    const { p, name } = KINDS[type], ids = live(rec, p), order = split(rec[p + '/order']?.[0]).filter(id => ids.includes(id)), f = {};
    for (const id of ids) if (!order.includes(id)) order.push(id);
    const set = new Set(ids);
    for (const k in rec) { const id = k.split('/')[1]; if (k.startsWith(p + '/') && set.has(id) && rec[k][0] !== null) f[k] = rec[k][0]; }
    for (const id of ids) f[`${p}/${id}/${name}`] ??= '';
    if (type === 'todo') for (const id of ids) f[`${p}/${id}/done`] ??= false;
    f[p + '/order'] = order.join();
    return f;
  }
  // objects of tasks that stay are kept: open menus and "Undo" still point at them
  function write(type, data, f) {
    const K = KINDS[type], old = new Map((data[K.list] || []).map(o => [o.id, o]));
    data[K.list] = split(f[K.p + '/order']).map((id) => { const o = old.get(id) || { id }, k = `${K.p}/${id}`; o[K.name] = f[`${k}/${K.name}`]; K.write(o, f, k); return o; });
  }
  // the first time a card joins: a task or habit both devices have under the same name becomes one
  function adopt(type, data, rec) {
    const K = KINDS[type], norm = (s) => String(s ?? '').trim().toLowerCase(), here = new Set((data[K.list] || []).map(o => o.id));
    const free = live(rec, K.p).filter(id => !here.has(id));
    for (const o of data[K.list] || []) {
      if (rec[`${K.p}/${o.id}`]) continue;
      const i = free.findIndex(id => norm(rec[`${K.p}/${id}/${K.name}`]?.[0]) === norm(o[K.name]));
      if (i >= 0) o.id = free.splice(i, 1)[0];
    }
  }
  // puts the changes made here on top of rec; true if there were any
  function merge(type, rec, now, base) {
    const { p } = KINDS[type], t = Date.now(), ok = p + '/order';
    let changed = false;
    const set = (k, v) => { if (rec[k] && rec[k][0] === v) return; rec[k] = [v, t]; changed = true; };
    for (const k in now) if (k !== ok && (base ? now[k] !== base[k] : !(k in rec))) set(k, now[k]);
    for (const k in base || {}) {
      if (k in now || k === ok) continue;
      if (isItem(k)) { set(k, null); for (const x in rec) if (x.startsWith(k + '/')) delete rec[x]; } else if (`${p}/${k.split('/')[1]}` in now) set(k, null);
    }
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
  // host: { auto, lists() → [{ type, data, draw(), typing() }], save() }
  let host = null, cfg = null, keys = null, doc = null, busy = null, again = false, wait = 0, gen = 0, timer = 0;
  const status = { at: 0, error: '' };
  const tell = () => window.dispatchEvent(new Event('torii:sync'));
  const marked = () => host.lists().filter((l) => {
    if (!KINDS[l.type]) return false;
    if (host.auto && !l.data.sync) l.data.sync = {};
    return !!l.data.sync;
  });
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

      const lists = marked(), rec = structuredClone(doc.rec);
      let changed = !!cfg.fresh;
      const sent = lists.map((l) => {
        const base = baseOf(l);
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
      const still = new Set(host.lists().map(l => l.data));
      lists.forEach((l, i) => {
        if (!still.has(l.data) || !l.data.sync) return;
        const keep = (base) => { if (!baseOf(l) || !same(baseOf(l), base)) dirty = true; l.data.sync = { room: keys.room.slice(0, 12), base }; };
        const want = view(l.type, doc.rec);
        if (!same(flat(l.type, l.data), sent[i])) { keep(sent[i]); again = true; return; } // changed while we were talking: next round
        if (same(want, sent[i])) return keep(want);
        if (l.typing()) return keep(sent[i]); // do not redraw under the owner's fingers; it waits for the next round
        write(l.type, l.data, want); keep(want); l.draw();
      });
      if (dirty) host.save();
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
    window.addEventListener('torii:saved', (e) => { if (['widgets', 'phone'].includes(e.detail) && pending()) soon(500); });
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
    // the first task list and the first habits card on the page; others can be added with a right click
    for (const type of Object.keys(KINDS)) { const l = host.lists().filter(x => x.type === type); if (!l.some(x => x.data.sync) && l[0]) l[0].data.sync = {}; }
    host.save();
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
    await Store.remove('sync');
    for (const l of host.lists()) delete l.data.sync;
    host.save(); tell();
    return '';
  }

  const when = () => status.error || (status.at ? `Last synced ${new Date(status.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'Connecting…');

  // ---------- the window on the Mac ----------
  function open() {
    const box = h('div', { class: 'modal sync-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Sync with my phone', translate: 'no' }), back = h('div', { class: 'modal-backdrop open' }, box), from = document.activeElement;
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
          h('p', {}, 'On your phone, open Settings, tap the box under “Sync with my Mac” and type this code:'),
          h('div', { class: 'sync-code' }, shown),
          h('p', {}, 'Keep it to yourself. Anyone with this code can read and change your tasks and habits.'), note,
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
      h('p', {}, 'Your tasks and habits will be the same here and on your phone. They are scrambled before they leave this computer.'),
      h('label', { class: 'sync-label' }, 'Address of your phone page', input), note,
      h('div', { class: 'modal-actions' }, btn('Cancel', close), go)));
      input.focus();
    }
    back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
    window.addEventListener('keydown', key, true); window.addEventListener('torii:sync', line);
    document.body.append(back); paint(); box.querySelector('input, .pill-accent')?.focus();
  }

  // right click on a task list or habits card on the Mac: take part in syncing or not
  for (const type of Object.keys(KINDS)) {
    const render = Widgets[type].render;
    Widgets[type].render = function (body, data, ctx) {
      return render.call(this, body, data, { ...ctx, menu: (fn) => ctx.menu((e) => {
        const own = fn(e);
        if (!cfg || cfg.gone || host.auto || e.target.closest('input')) return own;
        const flip = data.sync ? ['Stop syncing this card', () => { delete data.sync; ctx.save(); }] : ['Sync with my phone', () => { data.sync = {}; ctx.save(); run(); }];
        return [...own, ...(own.length ? [null] : []), flip];
      }) });
    };
  }

  return { start, open, join, stop, when, get on() { return !!cfg && !cfg.gone; }, get gone() { return !!cfg?.gone; }, _: { flat, view, merge, adopt, write, prune, seal, unseal, keysOf, tidy, valid, run } };
})();
