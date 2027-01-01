// Looks: color palettes for the whole hub, the big time ring behind the cards, edge light that follows the mouse,
// and large link tiles with names. Loaded after my-hub.js and before app.js. Styles are in css/looks.css.
const Looks = (() => {
  // c — four neon colors shared out between the cards; base — color of the dark glass; ln — which two draw stock charts (never red or green: those mean down and up); points — the background (first one is the darkest)
  const P = (...list) => list.map(([x, y, color]) => ({ x, y, color }));
  const LIST = [
    { id: 'reactor', ln: [0, 2], title: 'Reactor', c: ['#4c9dff', '#22e4ff', '#9a85ff', '#37f0b8'], base: '5, 12, 36',
      points: P([.5, .5, '#020612'], [.04, .06, '#1242d8'], [.97, .12, '#0092b8'], [.12, .98, '#3b1fa8'], [.9, .92, '#062a6e']) },
    { id: 'aurora', ln: [1, 2], title: 'Aurora', c: ['#2ff5b0', '#38cbff', '#b995ff', '#d3ff5e'], base: '3, 20, 28',
      points: P([.5, .55, '#010c12'], [.06, .05, '#00936b'], [.95, .1, '#0a5fc0'], [.1, .97, '#06506e'], [.9, .95, '#4a2aa0']) },
    { id: 'nebula', ln: [2, 0], title: 'Nebula', c: ['#c285ff', '#ff6bc9', '#62a8ff', '#ffb765'], base: '18, 9, 40',
      points: P([.5, .5, '#08031a'], [.05, .08, '#6a1fc4'], [.95, .08, '#b0206f'], [.1, .96, '#1c3bb0'], [.9, .95, '#45107e']) },
    { id: 'solar', ln: [0, 1], title: 'Blue fire', c: ['#55a8ff', '#ffab45', '#ff7a6b', '#ffe26a'], base: '8, 13, 34',
      points: P([.5, .45, '#040817'], [.05, .08, '#1450c8'], [.96, .95, '#c25410'], [.1, .96, '#0d2f7c'], [.93, .1, '#3a2470']) },
    { id: 'redline', ln: [3, 2], title: 'Redline', c: ['#ff6476', '#ffa05a', '#c8a2ff', '#70d0ff'], base: '26, 8, 20',
      points: P([.5, .5, '#0d0308'], [.05, .08, '#a3123a'], [.95, .1, '#5a1a8e'], [.1, .96, '#4c0d24'], [.9, .95, '#8a2a12']) },
    { id: 'stealth', ln: [1, 0], title: 'Stealth', c: ['#e3edfb', '#8fc1ff', '#b6c2d6', '#7fe3ff'], base: '13, 16, 22',
      points: P([.5, .5, '#050608'], [.05, .06, '#2b3442'], [.95, .1, '#1c3a55'], [.1, .96, '#1a1e28'], [.9, .95, '#2e3340']) },
    { id: 'classic', ln: [0, 1], title: 'Soft glass', c: ['#5aa9ff', '#96b8ff', '#5aa9ff', '#96b8ff'], preset: 'my-blue' }, // the look before 1.2
  ];
  const FX = { ...Mesh.FX_DEFAULTS, vignette: .45, bloom: .2, particles: .35 };
  const get = (id) => LIST.find(l => l.id === id);
  const presetId = (l) => l.preset || 'look-' + l.id;
  Mesh.PRESETS.unshift(...LIST.filter(l => l.points).map(l => ({ id: presetId(l), title: l.title, mode: 'mesh', warp: .6, speed: .35, grain: .2, density: .5, points: l.points })));

  // ---------- the ring: outer arc — the day, middle — the hour, inner — the minute ----------
  const C = 500, TAU = Math.PI * 2;
  const ticks = (n, r, len, skip) => Array.from({ length: n }, (_, i) => {
    if (skip && i % skip === 0) return '';
    const a = i / n * TAU, s = Math.sin(a), c = -Math.cos(a);
    return `M${(C + s * r).toFixed(1)} ${(C + c * r).toFixed(1)}L${(C + s * (r - len)).toFixed(1)} ${(C + c * (r - len)).toFixed(1)}`;
  }).join('');
  const ring = (cls, r) => `<circle class="rail" cx="500" cy="500" r="${r}"/><circle class="arc ${cls}" cx="500" cy="500" r="${r}" pathLength="100" transform="rotate(-90 500 500)"/>`;
  let hud = null, timer = 0;
  function build() {
    hud = h('div', { class: 'hud', html: `<svg viewBox="0 0 1000 1000"><path class="tk" d="${ticks(120, 488, 9, 5)}"/><path class="tk big" d="${ticks(24, 488, 20)}"/>` +
      `${ring('day', 448)}${ring('hour', 404)}${ring('min', 364)}<circle class="dash" cx="500" cy="500" r="330"/><path class="tk" d="${ticks(60, 312, 7)}"/>` +
      `<g class="hand"><path d="M500 46L508 30H492Z"/><circle cx="500" cy="136" r="6"/></g></svg>` });
    document.getElementById('bg-mesh').after(hud);
  }
  function tick() {
    clearTimeout(timer);
    if (!hud || hud.hidden || document.hidden) return;
    const d = new Date(), s = d.getSeconds(), m = d.getMinutes() + s / 60, hr = d.getHours() + m / 60;
    const set = (k, v) => hud.style.setProperty(k, v.toFixed(2));
    set('--day', hr / 24 * 100); set('--hour', m / 60 * 100); set('--min', s / 60 * 100);
    hud.querySelector('.hand').setAttribute('transform', `rotate(${s * 6} 500 500)`);
    // one small step a second: the glass above is blurred again only then, not on every frame
    timer = setTimeout(tick, moving ? 1000 - Date.now() % 1000 + 15 : 60000);
  }
  document.addEventListener('visibilitychange', tick);

  let moving = true;
  function apply(id, motion) {
    const l = get(id) || LIST[0], neon = !!l.base, b = document.body;
    b.classList.toggle('neon', neon);
    l.c.forEach((c, i) => b.style.setProperty(`--c${i + 1}`, c));
    l.ln.forEach((n, i) => b.style.setProperty(`--ln${i + 1}`, l.c[n]));
    if (neon) b.style.setProperty('--base', l.base);
    moving = motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (neon && !hud) build();
    if (hud) hud.hidden = !neon;
    tick();
  }

  // settings saved before looks existed: take the new look, but leave a background the owner picked
  function upgrade(s, fromPreset) {
    if (s.bgImage || s.mesh.preset !== 'my-blue') return;
    s.mesh = { ...s.mesh, ...fromPreset(Mesh.PRESETS[0]) };
    s.accent = LIST[0].c[0];
    s.fx = { ...FX };
  }

  // ---------- light on the card edges near the mouse ----------
  let mouse = null, lit = new Set();
  const glow = () => {
    const e = mouse; mouse = null;
    if (!document.body.classList.contains('neon')) return;
    const cards = [...document.querySelectorAll('.grid-stack-item > .w, .grid-stack-item-content > .w, .w.glass')];
    const rects = cards.map(c => (c.closest('.grid-stack-item') || c).getBoundingClientRect()), now = new Set();
    cards.forEach((c, i) => {
      const r = rects[i], dx = Math.max(r.left - e.x, 0, e.x - r.right), dy = Math.max(r.top - e.y, 0, e.y - r.bottom);
      if (dx * dx + dy * dy > 240 * 240) return;
      c.style.setProperty('--px', (e.x - r.left).toFixed(0) + 'px'); c.style.setProperty('--py', (e.y - r.top).toFixed(0) + 'px');
      now.add(c);
    });
    for (const c of lit) if (!now.has(c)) { c.style.removeProperty('--px'); c.style.removeProperty('--py'); }
    lit = now;
  };
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (!mouse) requestAnimationFrame(glow);
    mouse = { x: e.clientX, y: e.clientY };
  }, { passive: true });

  // ---------- links: big icon with its name, sized to fill the card ----------
  const style = Widgets.links.settings.find(f => f.key === 'style');
  style.options = [['cards', 'Big with names'], ...style.options];
  Widgets.links.defaults.style = 'cards';
  const pen = document.createElement('canvas').getContext('2d');
  // shares items out so that every row is full: 7 in two rows are 4 and 3, and both reach the edges
  function spread(items, rows) {
    const n = items.length;
    let i = 0;
    for (let r = 0; r < rows; r++) for (let k = Math.ceil((n - i) / (rows - r)), e = i + k; i < e; i++) items[i].style.setProperty('--k', k);
  }
  // tries every number of columns and both forms (name beside or under the icon); the largest icon wins
  function fitLinks(wrap) {
    const links = [...wrap.querySelectorAll('.link')], W = wrap.clientWidth - 20, H = wrap.clientHeight - 20, n = links.length;
    if (!n || W < 30 || H < 20) return;
    pen.font = `700 100px ${getComputedStyle(wrap).fontFamily}`;
    const full = Math.min(9, Math.max(...links.map(a => pen.measureText(a.textContent.trim()).width)) / 100 + .1); // longest name, in em
    const G = 8;
    let best = null;
    // first with whole names, then with long names shortened, then icons alone (the name shows on hover)
    for (const [step, form, text, pad, air] of [[0, '', full, 34, 16], [0, 'tight', full, 26, 9], [1, 'tight', Math.min(full, 4.2), 26, 9], [2, 'bare', 0, 8, 6]]) if (!best || best.step === step) for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols), w = (W - G * (cols - 1)) / cols, hh = (H - G * (rows - 1)) / rows;
      for (const side of form === 'bare' ? [true] : [true, false]) for (let ico = 84; ico >= 22; ico -= 2) {
        const font = Math.max(13, Math.min(19, ico * .36)), ok = side ? ico + 10 <= hh && ico + pad + text * font <= w : ico + font * 1.3 + air <= hh && Math.max(ico + 12, text * font + 10) <= w;
        if (!ok) continue;
        const empty = cols * rows - n, score = ico - (empty ? 40 / cols : 0) + (side ? 0 : 3) - (form ? 6 : 0);
        if (!best || score > best.score) best = { cols, side, ico, font, score, form, step };
        break;
      }
    }
    // no room for everything: readable rows, and the card scrolls
    if (!best) { const cols = Math.max(1, Math.floor(W / (62 + full * 13))); best = { cols, side: true, ico: 26, font: 13 }; }
    wrap.classList.toggle('under', !best.side);
    for (const f of ['tight', 'bare']) wrap.classList.toggle(f, best.form === f);
    spread(links, Math.ceil(n / best.cols));
    wrap.classList.toggle('one', best.cols === 1);
    wrap.style.cssText += `;--rows:${Math.ceil(n / best.cols)};--ico:${best.ico}px;--f:${best.font.toFixed(1)}px`;
  }
  const render = Widgets.links.render;
  Widgets.links.render = function (body, data, ctx) {
    // cards saved before this existed: switch to the big style once, then the card's own setting decides
    if (!data.hubBig) { data.hubBig = true; data.style = 'cards'; setTimeout(() => ctx.save()); }
    const inst = render.call(this, body, data, ctx), wrap = body.querySelector('.w-links');
    if (data.style !== 'cards' || !wrap) return inst;
    const ro = new ResizeObserver(() => fitLinks(wrap));
    ro.observe(wrap);
    return { destroy() { ro.disconnect(); inst?.destroy?.(); } };
  };

  return { LIST, FX, get, presetId, apply, upgrade, spread };
})();
