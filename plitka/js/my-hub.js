// My additions to Torii: blue look, 3D tilt, "Artifact" and "Web page" widgets.
// Loaded after Torii's widgets and before app.js. Styles are in css/my-hub.css.
(() => {
  // ---------- blue background, used by default (PRESETS[0]) and listed first in Settings ----------
  Mesh.PRESETS.unshift({
    id: 'my-blue', title: 'Deep blue', mode: 'mesh', warp: 0.6, speed: 0.2, grain: 0.12, density: 0.5, points: [
      { x: 0.7, y: 0.45, color: '#0a2358' }, { x: 0.1, y: 0.1, color: '#0d2f78' },
      { x: 0.92, y: 0.9, color: '#2f74dd' }, { x: 0.3, y: 0.95, color: '#1b4fae' }, { x: 0.9, y: 0.08, color: '#081a45' }],
  });

  // every widget is a card by default, so all of them get the 3D edge
  for (const type of ['clock', 'weather', 'notes', 'todo', 'links', 'habits', 'pomodoro', 'countdown', 'word', 'topsites', 'recent']) {
    if (Widgets[type]) Widgets[type].defaults.glass = true;
  }
  Widgets.links.defaults.links = [
    { title: 'Gmail', url: 'https://mail.google.com' }, { title: 'Calendar', url: 'https://calendar.google.com' },
    { title: 'Drive', url: 'https://drive.google.com' }, { title: 'YouTube', url: 'https://www.youtube.com' },
    { title: 'GitHub', url: 'https://github.com' }, { title: 'Claude', url: 'https://claude.ai' },
  ];
  if (new Intl.DateTimeFormat([], { hour: 'numeric' }).resolvedOptions().hour12) Widgets.clock.defaults.format = '12';

  // ---------- widgets ----------
  // only real web links: never javascript:, file: or similar
  const webUrl = (raw) => {
    try { const u = new URL(normalizeUrl(raw)); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; }
  };
  const isClaude = (url) => /(^|\.)claude\.ai$/.test(new URL(url).hostname);

  function edit(title, data, ctx) {
    ctx.modal({
      title,
      fields: [
        { key: 'url', label: 'Link', type: 'text', value: data.url || '', placeholder: 'https://', required: true },
        { key: 'title', label: 'Name', type: 'text', value: data.title || '' },
      ],
      submit: 'Save',
      onSubmit: (v) => {
        const url = webUrl(v.url);
        if (!url) return ctx.toast('That is not a web link');
        data.url = url; data.title = v.title.trim(); ctx.save(); ctx.rerender();
      },
    });
  }
  const setup = (text, onclick) => h('button', { type: 'button', class: 'mh-setup', onclick }, h('span', { class: 'mh-key' }, '+'), h('b', {}, text));
  const opener = (url, data) => {
    const name = data.title || hostOf(url);
    return h('a', { class: 'mh-open', href: url, target: '_blank', rel: 'noopener', translate: 'no' },
      h('span', { class: 'mh-key' }, name[0].toUpperCase()),
      h('span', { class: 'mh-text' }, h('b', {}, name), h('small', {}, isClaude(url) ? 'Open artifact' : 'Open')));
  };
  const FIELDS = [{ key: 'title', label: 'Name', type: 'text' }, { key: 'url', label: 'Link', type: 'text', placeholder: 'https://' }, GLASS_SETTING];

  Widgets.artifact = {
    title: 'Artifact',
    size: { w: 6, h: 4 }, min: { w: 3, h: 2 },
    defaults: { glass: true, title: '', url: '' },
    settings: FIELDS,
    render(body, data, ctx) {
      const change = () => edit('Artifact or app', data, ctx);
      ctx.menu(() => [['Change link', change]]);
      const url = webUrl(data.url);
      body.append(url ? opener(url, data) : setup('Add an artifact or app', change));
    },
  };

  Widgets.webpage = {
    title: 'Web page',
    size: { w: 9, h: 6 }, min: { w: 4, h: 3 },
    defaults: { glass: true, title: '', url: '' },
    settings: FIELDS,
    render(body, data, ctx) {
      const change = () => edit('Web page', data, ctx);
      ctx.menu(() => [['Change link', change]]);
      const url = webUrl(data.url);
      if (!url) return void body.append(setup('Add a web page', change));
      // Claude does not allow its pages inside other pages, so show a button instead of an empty frame
      if (isClaude(url)) return void body.append(opener(url, data));
      // a page from this same address must not reach the hub's own saved data
      const own = new URL(url).origin === location.origin;
      const frame = h('iframe', {
        class: 'mh-frame', src: url, title: data.title || hostOf(url), loading: 'lazy', referrerpolicy: 'no-referrer',
        sandbox: 'allow-scripts allow-forms allow-popups' + (own ? '' : ' allow-same-origin'),
      });
      body.append(h('div', { class: 'mh-page', translate: 'no' },
        h('a', { class: 'mh-bar', href: url, target: '_blank', rel: 'noopener' }, data.title || hostOf(url), h('span', {}, '↗')), frame));
    },
  };

  // entries in the "+ Widget" menu
  Object.assign(Widgets.artifact, { group: 'nav', desc: 'Big button for an artifact or app', icon: WI(`<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" ${F}/><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>`) });
  Object.assign(Widgets.webpage, { group: 'nav', desc: 'A live web page inside a card', icon: WI(`<rect x="3" y="4" width="18" height="16" rx="3" ${F}/><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M6.5 6.6h.01M9 6.6h.01"/>`) });

  // ---------- 3D: cards lean toward the mouse ----------
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const MAX = 6; // degrees
  let card = null;
  const rest = () => { card?.classList.remove('mh-tilt'); for (const p of ['--rx', '--ry', '--mx', '--my']) card?.style.removeProperty(p); card = null; };
  document.addEventListener('pointermove', (e) => {
    // flat while arranging, dragging or typing, and for the search bar
    const item = e.pointerType === 'mouse' && !e.buttons && !document.body.classList.contains('editing')
      ? e.target.closest?.('.grid-stack-item') : null;
    const next = item?.querySelector('.w.glass:not([data-type="search"]):not([data-type="webpage"])');
    if (next !== card) rest();
    if (!next || next.contains(document.activeElement) && document.activeElement.matches('input, textarea, [contenteditable]')) return rest();
    card = next;
    const r = item.getBoundingClientRect(); // the grid cell itself never tilts, so this stays steady
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    card.classList.add('mh-tilt');
    card.style.setProperty('--rx', ((0.5 - y) * 2 * MAX).toFixed(2) + 'deg');
    card.style.setProperty('--ry', ((x - 0.5) * 2 * MAX).toFixed(2) + 'deg');
    card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
    card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
  }, { passive: true });
  document.addEventListener('pointerdown', rest, { passive: true });
  document.documentElement.addEventListener('pointerleave', rest);
})();
