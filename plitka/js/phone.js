// The hub on a phone: the same widgets as newtab.html in one column, with tabs at the bottom.
// phone.html loads this instead of app.js. It works as an ordinary web page and inside the extension.
// Everything is saved in one key, `phone`: { look, name, greetings, lang, widgets: [{ id, type, data }] } (same widget shape as the hub).
(async () => {
  const KEY = 'phone';
  const SCREENS = {
    today: ['Today', ['clock', 'weather', 'habits', 'todo', 'links'], '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>'],
    stocks: ['Stocks', ['market', 'bell', 'watchlist', 'bellweek'], '<path d="M4 4v16h16M8 15l3.500-4 3 2.500L20 7"/>'],
    body: ['Body', ['muscles'], '<circle cx="12" cy="4.500" r="2.500"/><path d="M19.500 15.500L16 9H8l-3.500 6.500M8 21.500L9 15 8 9M16 21.500L15 15l1-6M9 15h6"/>'],
    orb: ['Prompt', ['orb'], '<circle cx="12" cy="12" r="8.500"/><ellipse cx="12" cy="12" rx="8.500" ry="3.200" transform="rotate(-28 12 12)"/><circle cx="12" cy="12" r="1"/>'],
    notes: ['Notes', ['notes'], '<path d="M6 3h9l4 4v14H6zM9.500 11h6M9.500 14.500h6M9.500 18h4"/>'],
    colors: ['Settings', [], '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>'],
  };
  const TYPES = Object.values(SCREENS).flatMap(s => s[1]);
  // what a phone card always looks like, whatever the card on the Mac is set to
  const FIXED = { clock: { glass: false, style: 'digital', greeting: true, date: true, align: 'middle-center' }, weather: { view: 'now', side: 'left' }, todo: { title: 'Tasks' }, notes: { title: 'Notes' } };
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

  // ---------- saved data ----------
  // the first card of each kind from the hub in this browser (other layouts too). Only reads the hub, never changes it
  async function fromHub() {
    if (!Store.hasChrome) return { widgets: [] };
    const { settings: s, widgets, scenes } = await Store.getMany({ settings: {}, widgets: [], scenes: null });
    const all = Array.isArray(widgets) ? [...widgets] : [];
    for (const sc of scenes?.list || []) if (sc.id !== scenes.active) all.push(...((await Store.get('scene:' + sc.id, null))?.widgets || []));
    return { look: s.look, name: s.name, greetings: s.greetings, lang: s.lang, widgets: TYPES.map(t => all.find(w => w?.type === t)).filter(Boolean) };
  }
  function clean(raw) {
    const s = raw && typeof raw === 'object' ? structuredClone(raw) : {}, list = Array.isArray(s.widgets) ? s.widgets : [];
    return {
      look: Looks.get(s.look)?.id || Looks.LIST[0].id, name: typeof s.name === 'string' ? s.name : '', greetings: Array.isArray(s.greetings) ? s.greetings : [], lang: s.lang || 'auto',
      widgets: TYPES.map((type) => {
        const w = list.find(x => x?.type === type), d = { ...structuredClone(Widgets[type].defaults), ...(type === 'habits' ? { habits: [] } : {}) }; // no sample habits
        // a saved value of the wrong kind (text where a list should be) is dropped instead of breaking the page
        for (const [k, v] of Object.entries(w?.data && typeof w.data === 'object' ? w.data : {})) if (!Array.isArray(d[k]) || Array.isArray(v)) d[k] = v;
        return { id: typeof w?.id === 'string' ? w.id : 'w-' + type, type, data: { ...d, ...FIXED[type] } };
      }),
    };
  }
  const saved = await Store.getMany({ [KEY]: null, linkIcons: {} });
  let state = clean(saved[KEY] || await fromHub());
  const save = () => Store.set(KEY, state);
  if (!saved[KEY]) save();
  LinkIcons.load(saved.linkIcons);
  await I18N.setLang(state.lang);

  // ---------- colors and background ----------
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let mesh = null;
  function paintLook() {
    const l = Looks.get(state.look), { id, title, ...p } = Mesh.PRESETS.find(x => x.id === Looks.presetId(l));
    Looks.apply(l.id, !reduced);
    const root = document.documentElement.style, bg = document.getElementById('bg');
    for (const [k, v] of Object.entries({ '--accent': l.c[0], '--glass-blur': '14px', '--glass-tone': .25, '--radius': '20px' })) root.setProperty(k, v);
    bg.style.setProperty('--grain', p.grain * .4);
    bg.style.background = Mesh.cssPreview(p);
    // a slow, smooth background: few frames a second look the same and spare the battery
    mesh ??= Mesh.create(document.getElementById('bg-mesh'), { scale: .3, fps: 12, onReady: () => document.body.classList.add('mesh-on') });
    mesh?.set({ clear: null, duo: ['#120c24', '#ffd2a8'], anim: 'none', animAmt: .5, ...p, speed: reduced ? 0 : p.speed, fx: { ...(l.base ? Looks.FX : Mesh.FX_DEFAULTS), mouse: false, still: reduced } });
    document.body.classList.toggle('no-webgl', !mesh);
  }

  // ---------- messages and forms ----------
  const toasts = h('div', { class: 'toasts' });
  document.body.append(toasts);
  function toast(text, actionText, action) {
    const close = () => { clearTimeout(timer); t.classList.remove('show'); setTimeout(() => t.remove(), 350); };
    const t = h('div', { class: 'toast', role: 'status' }, h('span', {}, text), actionText ? h('button', { type: 'button', class: 'toast-btn', onclick: () => { action(); close(); } }, actionText) : null);
    const timer = setTimeout(close, actionText ? 6000 : 3000);
    toasts.replaceChildren(t);
    requestAnimationFrame(() => t.classList.add('show'));
  }
  const modal = document.getElementById('modal'), form = document.getElementById('modal-form');
  let back = null;
  const closeModal = () => { if (!modal.classList.contains('open')) return; document.activeElement?.blur(); modal.classList.remove('open'); back?.focus?.({ preventScroll: true }); };
  function openModal({ title, fields, submit = 'Save', onSubmit }) {
    back = document.activeElement;
    document.getElementById('modal-title').textContent = title;
    const get = {};
    form.replaceChildren(...fields.map((f) => {
      let el;
      if (f.type === 'select') { el = h('select', { class: 'ph-field' }, f.options.map(([v, t]) => h('option', { value: v, selected: v === f.value }, t))); get[f.key] = () => el.value; }
      else if (f.type === 'toggle') { el = h('input', { type: 'checkbox', checked: !!f.value }); get[f.key] = () => el.checked; }
      else if (f.type === 'color') { el = h('input', { type: 'color', class: 'ph-field', value: f.value }); get[f.key] = () => el.value; }
      else { el = h('input', { type: 'text', class: 'ph-field', value: f.value || '', placeholder: f.placeholder, required: f.required, autocapitalize: /url|text/.test(f.key) ? 'none' : null, autocomplete: 'off', enterkeyhint: 'done' }); get[f.key] = () => el.value; }
      return h('label', { class: 'ph-label' + (f.type === 'toggle' ? ' row' : '') }, h('span', {}, f.label), el);
    }), h('div', { class: 'modal-actions' }, h('button', { type: 'button', class: 'pill', onclick: closeModal }, 'Cancel'), h('button', { type: 'submit', class: 'pill pill-accent' }, submit)));
    form.onsubmit = (e) => { e.preventDefault(); const v = Object.fromEntries(Object.entries(get).map(([k, g]) => [k, g()])); closeModal(); onSubmit(v); };
    modal.classList.add('open');
    form.querySelector('input[type=text]')?.focus();
  }
  modal.addEventListener('pointerdown', (e) => { if (e.target === modal) closeModal(); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  // ---------- cards ----------
  const live = new Map(); // type → { item, el, body, inst, menu }; only the cards on screen
  const setCity = (item) => openModal({
    title: 'Weather', submit: 'Save',
    fields: [{ key: 'city', label: 'City', type: 'text', value: item.data.city, placeholder: 'Phoenix', required: true }, { key: 'units', label: 'Units', type: 'select', value: item.data.units, options: [['f', '°F, mph'], ['c', '°C, m/s']] }],
    onSubmit: (v) => { item.data.city = v.city.trim(); item.data.units = v.units; save(); render(item); },
  });
  const setup = (text, onclick) => h('button', { type: 'button', class: 'mh-setup', onclick }, h('span', { class: 'mh-key' }, '+'), h('b', {}, text));

  // lists make their card taller, so the page moves and the card does not; very long ones turn pages inside
  const TALL = {
    habits: (d) => 92 + 33 * Math.min(8, d.habits.length),
    todo: (d) => 62 + 33 * Math.min(8, d.items.length) + (d.items.some(i => i.done) ? 26 : 0),
    watchlist: (d) => d.items.length ? 66 + 47 * Math.min(8, d.items.length) : 128,
    market: (d) => 14 + 74 * Math.ceil((d.items.length + 1) / 3),
  };
  const size = (rec) => { if (TALL[rec.item.type]) rec.el.style.setProperty('--need', Math.round(TALL[rec.item.type](rec.item.data)) + 'px'); };

  function render(item) {
    const rec = live.get(item.type);
    if (!rec) return;
    size(rec);
    rec.inst?.destroy?.();
    rec.inst = rec.menu = null;
    rec.body.replaceChildren();
    if (item.type === 'weather' && !item.data.city) return void rec.body.append(setup('Set your city', () => setCity(item)));
    const ctx = {
      id: item.id, settings: () => state, save: () => { size(rec); return save(); }, saveNow: save, rerender: () => render(item), modal: openModal, toast,
      connect: openSettings, menu: (fn) => { rec.menu = fn; }, setBackground() {},
    };
    rec.inst = Widgets[item.type].render(rec.body, item.data, ctx) || null;
    if (item.type === 'links' && !item.data.links.length) rec.body.replaceChildren(setup('Add a link', () => rec.menu({ target: rec.body })[0][1]()));
    for (const i of rec.body.querySelectorAll('input[type=text]')) i.enterKeyHint = 'done';
  }
  function menuOf(rec, target) {
    const { type, data } = rec.item, pick = (k, v) => () => { data[k] = v; save(); render(rec.item); };
    // these two have one fixed form here, so the hub's list of views is left out
    if (type === 'weather') return [['Change city', () => setCity(rec.item)]];
    if (type === 'clock') return [['12-hour', pick('format', '12'), data.format === '12' ? 'checked' : ''], ['24-hour', pick('format', '24'), data.format === '24' ? 'checked' : '']];
    return rec.menu?.({ target }) || [];
  }

  // ---------- screens ----------
  const screen = document.getElementById('screen'), tabs = document.getElementById('tabs');
  let now = null;
  function leave() {
    const had = live.size;
    for (const r of live.values()) r.inst?.destroy?.();
    live.clear();
    if (had) save(); // notes hand over their last words when they close
  }
  function syncPanel() {
    const box = h('div', { class: 'ph-panel ph-tips ph-sync', translate: 'no' }), note = h('p', { class: 'sync-note', role: 'status' });
    const paint = () => {
      // the preview inside the extension shares the hub's own connection: it is turned on and off there
      if (Store.hasChrome) return box.replaceChildren(h('b', {}, 'Sync'), h('p', {}, Sync.on ? 'This preview follows your hub.' : 'This is a preview. To connect your real phone, press “Sync with my phone” in the corner of your hub.'));
      if (Sync.on) {
        note.textContent = Sync.when();
        let sure = false;
        const end = h('button', { type: 'button', class: 'pill', onclick: async () => { if (!sure) { sure = true; end.textContent = 'Disconnect? Your lists stay here'; return; } await Sync.stop(false); } }, 'Disconnect this phone');
        return box.replaceChildren(h('b', {}, 'Synced with my Mac'), h('p', {}, 'Tasks, habits, workouts, notes, links and stocks are the same on both. Colors stay separate.'), note, end);
      }
      const input = h('input', { type: 'text', class: 'sync-input', placeholder: 'XXXX-XXXX-XXXX-XXXX-XXXX', 'aria-label': 'Code from your Mac', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'done' });
      const go = h('button', { type: 'submit', class: 'pill pill-accent' }, 'Connect');
      note.textContent = Sync.gone ? 'Syncing was turned off on your Mac. Your lists are still here.' : '';
      box.replaceChildren(h('b', {}, 'Sync with my Mac'), h('p', {}, 'On your Mac, press “Sync with my phone” in the bottom right corner of your hub. It asks for this address:'),
        h('p', { class: 'sync-host' }, location.host), h('p', {}, 'Then it shows a code. Type the code here:'),
        h('form', { onsubmit: async (e) => {
          e.preventDefault(); go.disabled = true; note.textContent = 'Connecting…';
          const err = await Sync.join(input.value);
          go.disabled = false;
          if (err) note.textContent = err; else { input.blur(); toast('Connected to your Mac'); }
        } }, input, note, go));
    };
    let was = null;
    const on = () => {
      if (!box.isConnected) return window.removeEventListener('torii:sync', on);
      const now = `${Sync.on}${Sync.gone}`;
      if (now !== was) { was = now; paint(); } else if (Sync.on) note.textContent = Sync.when();
    };
    was = `${Sync.on}${Sync.gone}`; paint();
    window.addEventListener('torii:sync', on);
    return box;
  }
  function colors() {
    const list = h('div', { class: 'ph-looks', role: 'radiogroup', 'aria-label': 'Colors' }, Looks.LIST.map(l => h('button', {
      type: 'button', class: 'look-item', role: 'radio', 'aria-checked': String(l.id === state.look),
      onclick: () => { state.look = l.id; save(); paintLook(); for (const [i, b] of [...list.children].entries()) b.setAttribute('aria-checked', String(Looks.LIST[i] === l)); },
    }, h('span', { class: 'look-dots' }, l.c.map(c => h('i', { style: `background:${c}` }))), l.title)));
    return [
      h('h1', {}, 'Settings'), syncPanel(), h('div', { class: 'ph-panel' }, list),
      h('div', { class: 'ph-panel ph-tips' }, h('b', {}, 'Good to know'),
        h('p', {}, 'Hold your finger on a task, habit, link or stock to change or remove it. Hold the weather to change the city.'),
        h('p', {}, 'Slide along a stock chart to read its prices.'),
        h('p', {}, 'Swipe a list sideways when it has more than one page.')),
      ...(Store.hasChrome && !Sync.on ? [h('div', { class: 'ph-panel ph-tips' }, h('b', {}, 'Not synced yet'),
        h('p', {}, 'This page has its own copy of your tasks, habits, workouts, notes, links and stock lists. Changes here do not reach your hub.'),
        h('button', { type: 'button', class: 'pill', onclick: async () => {
          const was = state;
          state = clean(await fromHub()); save(); paintLook(); show('colors');
          toast('Copied from your hub', 'Undo', () => { state = was; save(); paintLook(); show(now); });
        } }, 'Copy from my hub again'))] : []),
    ];
  }
  const openSettings = () => tabs.querySelector('[data-tab=colors]').click();
  function show(id) {
    leave();
    now = id;
    screen.dataset.screen = id;
    screen.scrollTop = 0;
    for (const b of tabs.children) b.toggleAttribute('aria-current', b.dataset.tab === id);
    if (id === 'colors') return screen.replaceChildren(...colors());
    const items = SCREENS[id][1].map(t => state.widgets.find(w => w.type === t));
    screen.replaceChildren(...items.map((item) => {
      const body = h('div', { class: 'w-body' });
      const el = h('section', { class: 'ph-card', 'data-type': item.type }, h('div', { class: 'w' + (item.data.glass ? ' glass' : ''), 'data-type': item.type }, body));
      live.set(item.type, { item, el, body, inst: null, menu: null });
      return el;
    }));
    if (id === 'today') screen.children[0].append(h('button', { type: 'button', class: 'ph-gear', 'aria-label': 'Settings', html: svg(SCREENS.colors[2]), onclick: openSettings }));
    if (id === 'today' && !Sync.on && !Store.hasChrome) screen.children[0].after(h('button', { type: 'button', class: 'ph-connect', translate: 'no', onclick: openSettings }, 'Sync with my Mac'));
    items.forEach(render); // on the page first: the cards measure themselves
  }
  tabs.append(...Object.entries(SCREENS).map(([id, [name, , d]]) => h('button', { type: 'button', 'data-tab': id, onclick: () => { if (now === id) screen.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' }); else { history.replaceState(null, '', '#' + id); show(id); } } }, h('span', { html: svg(d) }), name)));
  window.addEventListener('torii:linkicons', () => { const r = live.get('links'); if (r) render(r.item); });

  // ---------- touch: hold for the menu, swipe for the next page ----------
  let hold = null, held = false;
  const cardAt = (t) => live.get(t.closest?.('.ph-card')?.dataset.type);
  function openMenu(target, x, y) {
    const rec = cardAt(target);
    // text fields keep the phone's own menu (paste, select); a large chart is for sliding along
    if (!rec || target.closest('input, textarea, .st-stock .st-hit, .orb-ball, .mu-stage, .mu-over')) return false;
    const items = menuOf(rec, target);
    if (!items.length) return false;
    popMenu(x, y, items);
    return true;
  }
  const drop = () => { clearTimeout(hold?.timer); hold = null; };
  screen.addEventListener('pointerdown', (e) => {
    drop(); held = false;
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    hold = { x: e.clientX, y: e.clientY, t: e.target, timer: setTimeout(() => { if (hold && openMenu(hold.t, hold.x, hold.y)) { held = true; navigator.vibrate?.(10); } if (hold) hold.t = null; }, 480) };
  });
  screen.addEventListener('pointermove', (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 9) clearTimeout(hold.timer); });
  screen.addEventListener('pointercancel', drop);
  screen.addEventListener('pointerup', (e) => {
    const s = hold;
    drop();
    if (!s?.t || held) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.6 || s.t.closest('.st-hit, .mu-stage, .mu-over, input, textarea')) return;
    const btns = cardAt(s.t)?.body.querySelectorAll('.pg-nav:not([hidden]) .pg-btn');
    if (btns?.length) { btns[dx < 0 ? 1 : 0].click(); held = true; setTimeout(() => { held = false; }, 50); }
  });
  // lifting the finger after a hold must not also press what is under it
  screen.addEventListener('touchend', (e) => { if (held && e.cancelable) e.preventDefault(); }, { passive: false });
  screen.addEventListener('click', (e) => { if (held) { held = false; e.preventDefault(); e.stopPropagation(); } }, true);
  screen.addEventListener('contextmenu', (e) => { if (held || openMenu(e.target, e.clientX, e.clientY)) e.preventDefault(); });
  screen.addEventListener('dragstart', (e) => { e.preventDefault(); e.stopPropagation(); }, true); // otherwise holding a task starts dragging it

  // ---------- keyboard: the page shrinks to the part that is still visible ----------
  const vv = window.visualViewport;
  const typing = () => document.activeElement?.matches?.('input[type=text], textarea');
  function fit() {
    const open = vv && innerHeight - vv.height > 120;
    document.documentElement.style.setProperty('--ph-h', open ? vv.height + 'px' : '');
    document.body.classList.toggle('typing', !!typing());
    if (open) scrollTo(0, 0);
    if (typing()) document.activeElement.closest('.ph-card')?.scrollIntoView({ block: 'nearest' });
  }
  vv?.addEventListener('resize', fit);
  document.addEventListener('focusin', fit);
  document.addEventListener('focusout', () => setTimeout(fit));

  // leaving the app: keep what was typed in the last moment
  document.addEventListener('visibilitychange', () => {
    const r = live.get('notes'), ta = r?.body.querySelector('textarea');
    if (document.hidden && ta) { r.item.data.text = ta.value; save(); }
  });

  Sync.start({
    auto: true, // every list here takes part
    lists: () => state.widgets.map(it => ({ type: it.type, data: it.data, body: live.get(it.type)?.body, draw: () => render(it) })),
    save,
  });
  if (/^https?:$/.test(location.protocol)) {
    navigator.serviceWorker?.register('sw.js').catch(() => {}); // opens without a signal
    navigator.storage?.persist?.(); // please do not clear the lists when space runs low
  }
  window.addEventListener('torii:sync', () => { if (Sync.on) screen.querySelector('.ph-connect')?.remove(); });
  paintLook();
  show(SCREENS[location.hash.slice(1)] ? location.hash.slice(1) : 'today');
})();
