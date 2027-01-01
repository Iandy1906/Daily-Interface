// Searches that go into the Obsidian brain: a list per day ("Searches Jan 1, 2027"), and a small card that turns the last search into a note.
// Only for the hub's own search bar, and only once Obsidian is connected on the Neurons card. Private searches, web addresses and sums never get here
// (see search() in widgets.js). Everything waits in the key `searches` until Obsidian is open. That key is in no backup, layout or sync.
// It only makes new notes and adds lines to its own day note: a note that is already there is never opened or changed.
//   searches = { on, wait: [{ q, at } | { note: { title, text, topic, fresh }, at } | { learned: 'note name', at }], ask: { q, at, seen } | null }
(() => {
  const KEY = 'searches', MAX = 1000, DAY = 864e5, CHANGED = 'torii:searches';
  const lock = (name, fn) => navigator.locks ? navigator.locks.request('torii-' + name, fn) : fn();
  const load = async () => { const s = await Store.get(KEY, null); return { on: s?.on !== false, wait: Array.isArray(s?.wait) ? s.wait : [], ask: s?.ask?.q ? s.ask : null }; };
  // several hub tabs may be open: every change reads the newest state first
  const change = (fn) => lock('searches', async () => { const s = await load(); fn(s); await Store.set(KEY, s); return s; });
  const keyOf = async () => { const k = await Store.get('brainKey', ''); return typeof k === 'string' ? k : ''; };

  // ---------- writing to Obsidian ----------
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dayOf = (at) => { const d = new Date(at); return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`; };
  const timeOf = (at) => { const d = new Date(at), t = d.getHours(); return `${t % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${t < 12 ? 'AM' : 'PM'}`; };
  const oneLine = (s) => String(s).replace(/\s+/g, ' ').trim();
  const plain = (s) => s.replace(/[\\`*_[\]<>#$%=~|^]/g, '\\$&'); // a search is words, not links, tags or formatting
  const fileName = (s) => oneLine(String(s).replace(/[\\/:*?"<>|#^[\]\x00-\x1f]/g, ' ')).replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 90).trim();
  const at = (name) => '/vault/' + encodeURIComponent(name + '.md');
  const TEXT = { 'Content-Type': 'text/markdown' };
  // true: made. false: a note with that name is already there, and stays as it is
  async function make(name, text, key) {
    try { await Brain.call(at(name), { method: 'PUT', headers: { ...TEXT, 'If-None-Match': '*' }, body: text }, key); return true; } catch (e) { if (e.status === 412) return false; throw e; }
  }
  async function writeNote({ title, text, topic, fresh }, when, key) {
    if (topic && fresh && topic.toLowerCase() !== title.toLowerCase()) await make(topic, 'A topic in my brain.\n', key);
    for (let i = 0; i < 20; i++) { const name = i ? `${title} (${dayOf(when)}${i > 1 ? ' ' + i : ''})` : title; if (await make(name, `${text}\n\n${topic && topic.toLowerCase() !== name.toLowerCase() ? `Part of [[${topic}]]. ` : ''}Looked up on ${dayOf(when)}.\n`, key)) return name; }
    throw new Error('name');
  }
  // what is waiting goes in, oldest first. Each part leaves the list only once Obsidian has it
  const flush = () => lock('searches-send', async () => {
    const key = await keyOf();
    if (!key) return 'off';
    let wrote = false, state = 'ok';
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    try {
      for (const item of (await load()).wait.filter(w => w.note)) {
        const learned = await writeNote(item.note, item.at, key); wrote = true;
        await change(s => { const i = s.wait.findIndex(w => same(w, item)); if (i >= 0) s.wait[i] = { learned, at: item.at }; });
      }
      const days = new Map();
      for (const w of (await load()).wait) if (!w.note) days.set(dayOf(w.at), [...(days.get(dayOf(w.at)) || []), w]);
      for (const [day, list] of days) {
        const lines = list.map(w => `- ${timeOf(w.at)} ${w.learned ? `Learned: [[${w.learned}]]` : plain(w.q)}\n`).join(''), name = 'Searches ' + day;
        if (!await make(name, 'What I looked up from my hub.\n\n' + lines, key)) await Brain.call(at(name), { method: 'POST', headers: TEXT, body: lines }, key);
        wrote = true;
        await change(s => { s.wait = s.wait.filter(w => !list.some(l => same(l, w))); });
      }
    } catch (e) { state = e.closed ? 'closed' : e.key ? 'key' : 'failed'; if (state === 'failed') console.warn('[searches]', e); }
    if (wrote) window.dispatchEvent(new Event(Brain.CHANGED)); // the Neurons card looks again
    return state;
  });

  // ---------- from the search bar ----------
  // resolves once the search is stored, so the page may be left. `leaving`: this page is about to go, the next hub page sends it
  async function add(q, leaving) {
    q = oneLine(q).slice(0, 300);
    if (!q || !await keyOf()) return;
    let kept = false;
    await change(s => {
      if (!s.on) return;
      const now = Date.now(), last = s.wait.at(-1)?.q || s.ask?.q, lastAt = s.wait.at(-1)?.at || s.ask?.at || 0;
      kept = true;
      if (last !== q || now - lastAt > 6e5) s.wait = [...s.wait, { q, at: now }].slice(-MAX);
      s.ask = { q, at: now, seen: s.ask?.q === q && s.ask.seen && now - s.ask.at < DAY };
    });
    if (!kept) return;
    last = { q, at: Date.now() };
    if (!leaving) { if (!card?.querySelector('.learn-text').value.trim()) card?.remove(); flush(); }
  }

  // ---------- the button in the search bar ----------
  const ICON = '<svg viewBox="0 0 24 24"><path d="M12 5.500a3 3 0 0 0-5.800 1A3.200 3.200 0 0 0 4 9.600c0 .9.400 1.700 1 2.300a3.300 3.300 0 0 0 .6 4.300A3.200 3.200 0 0 0 12 18z"/><path d="M12 5.500a3 3 0 0 1 5.800 1A3.200 3.200 0 0 1 20 9.600c0 .9-.4 1.700-1 2.300a3.300 3.300 0 0 1-.6 4.300A3.200 3.200 0 0 1 12 18z"/><path d="M8.500 10.500h1.500M14 10.500h1.500M8.800 14.300H10M14 14.300h1.200"/></svg>';
  function button(ctx) {
    const b = h('button', { type: 'button', class: 'search-ghost search-brain', tabindex: '-1', hidden: true, html: ICON });
    const paint = async () => {
      const [key, s] = [await keyOf(), await load()];
      b.hidden = !key; b.classList.toggle('on', s.on); b.setAttribute('aria-pressed', s.on);
      b.title = s.on ? 'Searches are saved in your brain. Click to pause' : 'Saving is paused. Click to save searches in your brain';
      b.setAttribute('aria-label', 'Save searches in my brain');
    };
    b.addEventListener('click', async () => {
      const s = await change(x => { x.on = !x.on; if (!x.on) x.ask = null; });
      if (!s.on) card?.remove();
      window.dispatchEvent(new Event(CHANGED)); ctx.toast(s.on ? 'Searches are saved in your brain' : 'Paused. New searches are not saved');
    });
    paint(); window.addEventListener(CHANGED, paint); window.addEventListener('torii:brain', paint); document.addEventListener('visibilitychange', paint);
    return { el: b, destroy() { window.removeEventListener(CHANGED, paint); window.removeEventListener('torii:brain', paint); document.removeEventListener('visibilitychange', paint); } };
  }
  // for the right-click menu: the question again, after it was skipped or missed
  let last = null;
  const menu = (ctx) => last ? [[`Write what I learned: “${last.q.length > 32 ? last.q.slice(0, 31) + '…' : last.q}”`, () => show(last, ctx.toast, true)]] : [];

  // ---------- the question ----------
  const SMALL = new Set('a an and are at be best can do does for from how i in is it my of on or that the this to vs what when where which who why with'.split(' '));
  const words = (s) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1 && !SMALL.has(w)).map(w => w.length > 3 ? w.replace(/(ing|es|s)$/, '') : w);
  // the map's topics, the one that fits the search first
  async function topics(q) {
    const notes = (await Store.get('brain', null))?.notes, asked = new Set(words(q));
    if (!Array.isArray(notes) || !notes.length) return { list: [], best: '', names: [] };
    const cells = Brain.shape(notes).cells.filter(c => c.into > 1 && !/^Searches \w{3} \d/.test(c.name));
    const hits = (s) => words(s).filter(w => asked.has(w)).length;
    const list = cells.map(c => ({ name: c.name, n: hits(c.name) * 3 + Math.max(0, ...c.kids.map(k => hits(k.name))) })).sort((a, b) => b.n - a.n);
    return { list: list.slice(0, 6).map(t => t.name), best: list[0]?.n ? list[0].name : '', names: notes.map(n => Brain.nameOf(n[0])) };
  }
  let card = null;
  async function show(ask, toast, byHand) {
    if (card?.isConnected && !byHand) return;
    const { list, best, names } = await topics(ask.q);
    card?.remove();
    let topic = best, fresh = false;
    const from = document.activeElement;
    const title = h('input', { type: 'text', class: 'learn-title', 'aria-label': 'Name of the note', maxlength: '90', autocomplete: 'off', value: ask.q[0].toUpperCase() + ask.q.slice(1, 90) });
    const text = h('textarea', { class: 'learn-text', rows: '2', maxlength: '4000', 'aria-label': 'What did you learn?', placeholder: 'What did you learn? One line is enough' });
    const own = h('input', { type: 'text', class: 'learn-own', 'aria-label': 'New topic', maxlength: '60', autocomplete: 'off', placeholder: 'New topic', hidden: true });
    const row = h('div', { class: 'learn-topics', role: 'group', 'aria-label': 'Topic' }), note = h('p', { class: 'learn-note', role: 'status' });
    const chip = (name, on, fn) => h('button', { type: 'button', class: 'learn-chip' + (on ? ' on' : ''), 'aria-pressed': on, onclick: fn }, name);
    const paint = () => row.replaceChildren(...list.map(n => chip(n, !fresh && topic === n, () => { fresh = false; topic = topic === n ? '' : n; own.hidden = true; paint(); })), chip('+ New', fresh, () => { fresh = !fresh; topic = ''; own.hidden = !fresh; paint(); if (fresh) own.focus(); }));
    paint();
    const el = card = h('form', { class: 'learn', 'aria-label': 'Write what you learned', translate: 'no' }, h('span', { class: 'learn-head' }, 'You looked up'), title, text, row, own, note,
      h('div', { class: 'learn-actions' }, h('button', { type: 'button', class: 'pill', onclick: () => done() }, 'Skip'), h('button', { type: 'submit', class: 'pill pill-accent' }, 'Save note')));
    const close = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 250); if (card === el) card = null; if (el.contains(document.activeElement)) from?.focus?.({ preventScroll: true }); };
    const done = () => { close(); return change(s => { if (s.ask?.at === ask.at) s.ask.seen = true; }); };
    el.addEventListener('keydown', (e) => {
      e.stopPropagation(); // the hub has one-letter shortcuts
      if (e.key === 'Escape') { e.preventDefault(); done(); }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.matches('input, textarea')) { e.preventDefault(); el.requestSubmit(); }
    });
    el.addEventListener('input', () => { note.textContent = ''; });
    let busy = false;
    el.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const name = fileName(title.value), body = text.value.trim();
      if (!name) { note.textContent = 'Give the note a name first.'; return title.focus(); }
      if (!body) { note.textContent = 'Write one line first, or press Skip.'; return text.focus(); }
      const typed = fresh ? fileName(own.value) : topic;
      if (fresh && !typed) { note.textContent = 'Name the new topic, or pick one.'; return own.focus(); }
      const known = fresh && names.find(n => n.toLowerCase() === typed.toLowerCase()), to = known || typed;
      busy = true;
      await change(s => { s.wait = [...s.wait, { note: { title: name, text: body, topic: to, fresh: fresh && !known }, at: Date.now() }].slice(-MAX); });
      await done();
      const r = await flush();
      toast(r === 'ok' ? 'Saved in your brain' : r === 'closed' ? 'Saved. It goes into your brain when Obsidian is open' : r === 'key' ? 'Saved here. Obsidian wants a new key: see the Neurons card' : 'Saved here. Obsidian did not take it yet');
    });
    document.body.append(el); requestAnimationFrame(() => el.classList.add('on'));
    if (byHand) text.focus();
    // looked at for a few seconds: it stays on this page until it is answered, and does not come up on another one
    else setTimeout(() => { if (el.isConnected && !document.hidden) change(s => { if (s.ask?.at === ask.at) s.ask.seen = true; }); }, 5000);
  }

  // ---------- whenever the hub comes into view ----------
  let toastFn = () => {}, timer = 0;
  async function look() {
    clearTimeout(timer);
    if (document.hidden || !await keyOf()) { last = null; return; }
    const s = await load(), ask = s.on && s.ask && Date.now() - s.ask.at < DAY ? s.ask : null;
    last = ask;
    if (ask && !ask.seen && !document.body.classList.contains('editing') && !document.querySelector('.donate-ask, .modal-backdrop.open, .full-back')) show(ask, toastFn);
    if (s.wait.length && await flush() !== 'ok') timer = setTimeout(look, 60e3); // Obsidian is closed: try again while the hub is in view
  }
  const start = () => (window.requestIdleCallback || ((fn) => setTimeout(fn, 300)))(look, { timeout: 2500 });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
  window.addEventListener('torii:brain', async () => { if (!await keyOf()) { card?.remove(); last = null; } });

  // Obsidian was disconnected: nothing that was waiting stays behind
  const clear = () => change(s => { s.wait = []; s.ask = null; });

  window.Searches = { add, button, menu, clear, start(toast) { toastFn = toast; start(); } };
})();
