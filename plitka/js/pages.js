// Pages instead of scrolling for cards with lists (tasks, habits, watchlist, notes, market strip), and a typing box
// that stays hidden until "+" is pressed. Loaded after looks.js and before stocks.js. Styles are in css/pages.css.
const Pages = (() => {
  const memory = new Map(); // card id → page, so a redraw stays on the same page
  // ‹ 1/3 ›. flip(±1) is called by the arrows
  function pager(flip) {
    const num = h('span', { class: 'pg-num', 'aria-live': 'polite' });
    const btn = (d, name, sign) => h('button', { type: 'button', class: 'pg-btn', title: name, 'aria-label': name, onclick: () => flip(d) }, sign);
    const prev = btn(-1, 'Previous page', '‹'), next = btn(1, 'Next page', '›'), el = h('div', { class: 'pg-nav', hidden: true }, prev, num, next);
    return { el, set(page, count) { el.hidden = count < 2; num.textContent = `${page + 1}/${count}`; prev.disabled = page <= 0; next.disabled = page >= count - 1; } };
  }
  // the mouse wheel turns one page at a time
  function wheel(el, flip) {
    let last = 0;
    el.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) < 8 || e.timeStamp - last < 350) return;
      last = e.timeStamp;
      flip(Math.sign(e.deltaY));
    }, { passive: true });
  }

  // root — gets the classes; head — the title row; rows() — [[elements of one row], …]; newest(rows) — the row just added
  function attach({ id, root, head, list, input, rows, newest = (r) => r.at(-1), add, empty, sizes = [18] }) {
    let page = memory.get(id) || 0, count = 1;
    const nav = pager((d) => go(page + d));
    const plus = h('button', { type: 'button', class: 'pg-btn pg-add', title: add, 'aria-label': add, 'aria-expanded': 'false', onclick: () => root.classList.contains('adding') ? close() : open() }, '+');
    const hint = empty ? h('button', { type: 'button', class: 'pg-empty', onclick: () => open() }, empty) : null;
    head.append(h('div', { class: 'pg-tools' }, nav.el, plus));
    root.classList.add('pg-root'); list.classList.add('pg-list'); input.classList.add('pg-input');
    head.after(input);
    if (hint) list.after(hint);

    const focus = input.focus.bind(input);
    input.focus = (o) => { open(); focus(o); }; // other code (the right-click menu) may ask for the box too
    function open() { root.classList.add('adding'); plus.setAttribute('aria-expanded', 'true'); layout(); focus({ preventScroll: true }); }
    function close() { root.classList.remove('adding'); plus.setAttribute('aria-expanded', 'false'); input.value = ''; layout(); }
    plus.addEventListener('mousedown', (e) => e.preventDefault()); // otherwise the box closes on blur and the click opens it again
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); plus.focus({ preventScroll: true }); } });
    input.addEventListener('blur', () => { if (!input.value.trim() && !input.disabled && document.hasFocus()) close(); });

    const outside = (e) => { if (root.classList.contains('adding') && !input.value.trim() && !root.contains(e.target)) close(); };
    document.addEventListener('pointerdown', outside);

    let known = rows().length;
    function go(p) { page = Math.max(0, Math.min(count - 1, p)); memory.set(id, page); layout(); }
    function split(all, H) {
      const top = (r) => Math.min(...r.map(e => e.offsetTop)), bottom = (r) => Math.max(...r.map(e => e.offsetTop + e.offsetHeight));
      const box = all.map(r => [top(r), bottom(r)]), base = box[0][0], out = [];
      box.forEach(([t, b], i) => { const first = out.at(-1)?.[0]; if (first === undefined || b - box[first][0] + base > H + 1) out.push([i]); else out.at(-1).push(i); });
      return out;
    }
    function layout() {
      const all = rows(), H = list.clientHeight;
      if (hint) hint.hidden = all.length > 0 || root.classList.contains('adding');
      if (!all.length || H < 8) { count = 1; return nav.set(0, 1); }
      for (const r of all) for (const e of r) { e.classList.remove('pg-off'); e.style.removeProperty('--lines'); }
      // one very long task: as many lines as fit, the rest on hover
      for (const [e] of all) if (e.offsetHeight > H) { const t = e.querySelector('.todo-text'); if (t) { e.style.setProperty('--lines', Math.max(1, Math.floor((H - 12) / (parseFloat(getComputedStyle(t).fontSize) * 1.5)))); t.title = t.textContent; } }
      // slightly tighter rows are better than a second page
      const fit = (size) => { list.classList.toggle('pg-tight', size < 24); list.style.setProperty('--dot', size + 'px'); return split(all, H); };
      let pages = fit(26);
      for (const size of sizes) { if (pages.length < 2) break; pages = fit(size); }
      if (pages.length > 1) pages = fit(22);
      count = pages.length;
      if (all.length > known && root.classList.contains('adding')) page = pages.findIndex(p => p.includes(all.indexOf(newest(all))));
      known = all.length;
      page = Math.max(0, Math.min(page, count - 1));
      memory.set(id, page);
      all.forEach((r, i) => { if (!pages[page].includes(i)) for (const e of r) e.classList.add('pg-off'); });
      nav.set(page, count);
    }
    wheel(list, (d) => go(page + d));
    const mo = new MutationObserver(layout), ro = new ResizeObserver(layout);
    mo.observe(list, { childList: true }); ro.observe(list);
    document.fonts?.ready.then(layout);
    return { destroy() { mo.disconnect(); ro.disconnect(); document.removeEventListener('pointerdown', outside); } };
  }

  // notes: the same arrows turn the text by whole lines
  function text(body, ta) {
    const wrap = ta.parentElement;
    let head = wrap.querySelector('.w-label');
    const row = h('div', { class: 'w-head pg-head' });
    if (head) { head.replaceWith(row); row.append(head); } else { row.append(h('span')); wrap.prepend(row); }
    const nav = pager((d) => flip(d)), hold = h('div', { class: 'pg-text' });
    row.append(h('div', { class: 'pg-tools' }, nav.el));
    ta.replaceWith(hold); hold.append(ta);
    let H = 0;
    const last = () => Math.max(0, ta.scrollHeight - ta.clientHeight);
    const state = () => { const count = H ? Math.ceil((ta.scrollHeight - 2) / H) : 1; return { count, page: ta.scrollTop >= last() - 2 ? count - 1 : Math.floor((ta.scrollTop + 2) / H) }; };
    const paint = () => { const s = state(); row.classList.toggle('bare', !row.querySelector('.w-label') && s.count < 2); nav.set(s.page, s.count); };
    function flip(d) { const s = state(); ta.scrollTop = Math.max(0, Math.min(s.count - 1, s.page + d)) * H; paint(); }
    const size = () => {
      const lh = parseFloat(getComputedStyle(ta).lineHeight) || 22;
      H = Math.max(lh, Math.floor(hold.clientHeight / lh) * lh); // whole lines only: no half-cut text at the edge
      ta.style.height = H + 'px'; paint();
    };
    ta.addEventListener('input', paint); ta.addEventListener('scroll', paint);
    wheel(ta, flip);
    const ro = new ResizeObserver(size); ro.observe(hold);
    return { destroy: () => ro.disconnect() };
  }

  const wrap = (type, make) => {
    const render = Widgets[type].render;
    Widgets[type].render = function (body, data, ctx) {
      const inst = render.call(this, body, data, ctx), p = make(body, ctx);
      return { ...inst, destroy() { p.destroy(); inst?.destroy?.(); } };
    };
  };
  wrap('todo', (body, ctx) => attach({
    id: ctx.id, root: body.querySelector('.w-todo'), head: body.querySelector('.w-head'), list: body.querySelector('.todo-list'), input: body.querySelector('.todo-new'), add: 'Add a task', empty: '+ Add a task',
    rows: () => [...body.querySelectorAll('.todo-item')].map(e => [e]), newest: (r) => r.filter(([e]) => !e.classList.contains('done')).at(-1),
  }));
  wrap('habits', (body, ctx) => {
    const label = body.querySelector('.w-label'), head = h('div', { class: 'w-head' }), grid = body.querySelector('.hb-grid');
    label.replaceWith(head); head.append(label);
    return attach({ id: ctx.id, root: body.querySelector('.w-habits'), head, list: grid, input: body.querySelector('.todo-new'), add: 'Add a habit', empty: '+ Add a habit', sizes: [24, 22, 20, 17],
      // the first nine cells are the names of the days, then nine for each habit
      rows: () => { const c = [...grid.children].slice(9), out = []; for (let i = 0; i < c.length; i += 9) out.push(c.slice(i, i + 9)); return out; } });
  });
  wrap('notes', (body) => text(body, body.querySelector('.notes-text')));

  return { attach, wheel };
})();
