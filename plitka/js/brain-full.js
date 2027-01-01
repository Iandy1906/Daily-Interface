// The brain on the full screen: the map to turn and zoom on the left, the chosen note to read and edit on the right.
// Notes come from Obsidian through Brain.call. Saving sends the version that was read (If-Match): if the note changed in the meantime,
// Obsidian refuses and nothing is overwritten. Note text only ever becomes DOM nodes, never markup.
const BrainFull = (() => {
  const B = window.Brain, url = (path) => '/vault/' + path.split('/').map(encodeURIComponent).join('/');

  // ---------- Markdown → nodes ----------
  // on: { link(target) → is there such a note, open(target), picture(name, img) }
  function markdown(text, on) {
    const ln = (to, label) => { const there = on.link(to); return h('button', { type: 'button', class: 'ln' + (there ? '' : ' none'), title: there ? '' : 'Not written yet', onclick: () => on.open(to) }, label); };
    const web = (href, label) => (/^(https?:|mailto:)/i.test(href) ? h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label) : /^[a-z][a-z0-9+.-]*:/i.test(href) ? h('span', {}, label) : ln(safe(href), label));
    const safe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
    const picture = (src, alt) => { const img = h('img', { alt: alt || src }); if (/^https?:/i.test(src)) return h('a', { href: src, target: '_blank', rel: 'noopener noreferrer' }, alt || 'Picture'); on.picture(src, img); return img; };
    const RULES = [
      [/\\([\\`*_{}[\]()#+\-.!~=|>$])/, m => m[1]],
      [/(`+)(.+?)\1(?!`)/, m => h('code', {}, m[2].trim())],
      [/!\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/, m => (/\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(m[1]) ? picture(m[1], /^\d/.test(m[2] || '') ? '' : m[2]) : ln(m[1], m[2] || m[1]))],
      [/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/, m => ln(m[1], m[2] || m[1].replace(/^#/, '').replace('#', ' > '))],
      [/!\[([^\]]*)\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/, m => picture(safe(m[2]), m[1])],
      [/\[([^\]]+)\]\(<?((?:[^()\s>]|\([^()]*\))+)>?(?:\s+"[^"]*")?\)/, m => web(m[2], inline(m[1]))],
      [/https?:\/\/[^\s<>)\]]*[^\s<>)\].,;:!?'"]/, m => web(m[0], m[0])],
      [/\*\*(?=\S)(.+?)(?<=\S)\*\*/, m => h('strong', {}, inline(m[1]))], [/(?<!\w)__(?=\S)(.+?)(?<=\S)__(?!\w)/, m => h('strong', {}, inline(m[1]))],
      [/~~(.+?)~~/, m => h('s', {}, inline(m[1]))], [/==(.+?)==/, m => h('mark', {}, inline(m[1]))],
      [/\*(?=\S)([^*]+?)(?<=\S)\*/, m => h('em', {}, inline(m[1]))], [/(?<!\w)_(?=\S)([^_]+?)(?<=\S)_(?!\w)/, m => h('em', {}, inline(m[1]))],
      [/(?<![\w&/#])#[\p{L}_/-][\p{L}\d_/-]*/u, m => h('span', { class: 'tag' }, m[0])],
    ];
    function inline(s) {
      const out = document.createDocumentFragment();
      while (s) {
        let best = null, by = null;
        for (const [re, make] of RULES) { const m = re.exec(s); if (m && (!best || m.index < best.index)) { best = m; by = make; } }
        if (!best) { out.append(s); break; }
        out.append(s.slice(0, best.index), by(best)); s = s.slice(best.index + best[0].length);
      }
      return out;
    }
    const lines = text.replace(/\r\n?/g, '\n').replace(/^---\n[\s\S]*?\n---(\n|$)/, '').replace(/%%[\s\S]*?%%/g, '').split('\n');
    const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/, FENCE = /^\s*(```+|~~~+)/, HEAD = /^(#{1,6})\s+(.+?)\s*#*$/, RULE = /^\s*([-*_])(\s*\1){2,}\s*$/, width = (s) => s.replace(/\t/g, '    ').length;
    const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
    const table = (i, all) => all[i]?.includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(all[i + 1] || '') && all[i + 1].includes('-');
    function blocks(all) {
      const out = document.createDocumentFragment(); let i = 0;
      const starts = (l, k) => !l.trim() || ITEM.test(l) || FENCE.test(l) || HEAD.test(l) || RULE.test(l) || /^\s*>/.test(l) || table(k, all);
      while (i < all.length) {
        const l = all[i]; let m;
        if (!l.trim()) i++;
        else if ((m = FENCE.exec(l))) { const code = []; i++; while (i < all.length && !all[i].trim().startsWith(m[1])) code.push(all[i++]); i++; out.append(h('pre', {}, h('code', {}, code.join('\n')))); }
        else if ((m = HEAD.exec(l))) { out.append(h('h' + Math.min(4, m[1].length + 1), {}, inline(m[2]))); i++; }
        else if (RULE.test(l)) { out.append(h('hr')); i++; }
        else if (/^\s*>/.test(l)) {
          const q = []; while (i < all.length && /^\s*>/.test(all[i])) q.push(all[i++].replace(/^\s*> ?/, ''));
          const c = /^\[!(\w+)\][+-]?\s*(.*)$/.exec(q[0]); if (c) q[0] = `**${c[2] || c[1][0].toUpperCase() + c[1].slice(1)}**`, q.splice(1, 0, '');
          out.append(h('blockquote', {}, blocks(q)));
        } else if (table(i, all)) {
          const row = (r, tag) => h('tr', {}, ...cells(r).map(c => h(tag, {}, inline(c)))), body = [row(all[i], 'th')]; i += 2;
          while (i < all.length && all[i].includes('|') && all[i].trim()) body.push(row(all[i++], 'td'));
          out.append(h('div', { class: 'tbl' }, h('table', {}, h('tbody', {}, ...body))));
        } else if ((m = ITEM.exec(l))) {
          const base = width(m[1]), num = /\d/.test(m[2]), list = h(num ? 'ol' : 'ul', num && parseInt(m[2]) !== 1 ? { start: parseInt(m[2]) } : {});
          while (i < all.length && (m = ITEM.exec(all[i])) && width(m[1]) <= base + 1 && /\d/.test(m[2]) === num) {
            const inner = []; let first = m[3]; i++;
            while (i < all.length) {
              const x = all[i], n = ITEM.exec(x);
              if (!x.trim()) { if (i + 1 < all.length && /^\s/.test(all[i + 1]) && width(/^\s*/.exec(all[i + 1])[0]) > base + 1) { inner.push(''); i++; continue; } break; }
              if (width(/^\s*/.exec(x)[0]) > base + 1) { inner.push(x); i++; } else if (!n && !starts(x, i) && !inner.length) { first += ' ' + x.trim(); i++; } else break;
            }
            const t = /^\[(.)\]\s+(.*)$/.exec(first), li = h('li', t ? { class: 'task' + (t[1] === ' ' ? '' : ' done') } : {}, inline(t ? t[2] : first));
            if (inner.length) { const d = Math.min(...inner.filter(x => x.trim()).map(x => /^\s*/.exec(x)[0].length)); li.append(blocks(inner.map(x => x.slice(d)))); }
            list.append(li);
            let k = i; while (k < all.length && !all[k].trim()) k++; if (k > i && ITEM.exec(all[k] || '') && width(ITEM.exec(all[k])[1]) <= base + 1 && width(ITEM.exec(all[k])[1]) >= base) i = k; // a gap between two items
          }
          out.append(list);
        } else {
          const p = h('p'); let first = true;
          do { if (!first) p.append(h('br')); p.append(inline(all[i].trim())); first = false; i++; } while (i < all.length && !starts(all[i], i));
          out.append(p);
        }
      }
      return out;
    }
    return h('div', { class: 'md' }, blocks(lines));
  }

  // ---------- the window ----------
  // note — path of the note to open at once
  function open({ from = null, toast = () => {}, note = null } = {}) {
    Full.open({ label: 'Your brain', cls: 'full-brain', from, make(box, close) {
      let alive = true, key = '', notes = [], index = new Map(), art = null, map = null, geo = null, over = null, now = null, seq = 0, turn = 0, edit = null, back = [], sizing = 0;
      const canvas = h('canvas', { 'aria-hidden': 'true' }), names = h('div', { class: 'brain-names' }), ring = h('i', { class: 'bf-ring', hidden: true }), tip = h('div', { class: 'brain-tip', hidden: true });
      const find = h('input', { type: 'text', placeholder: 'Find a note', 'aria-label': 'Find a note', spellcheck: 'false', autocomplete: 'off' }), hits = h('div', { class: 'bf-hits' });
      const fb = (text, fn, cls = '') => h('button', { type: 'button', class: 'fb ' + cls, onclick: fn }, text);
      const all = fb('Show the whole map', () => art?.whole()), help = h('div', { class: 'f-row bf-help' }, all, h('span', {}, 'Drag to turn, scroll to zoom'));
      const left = h('div', { class: 'bf-map' }, canvas, names, ring, tip, h('div', { class: 'bf-find' }, find, hits), help);
      const goBack = fb('← Back', () => { if (!leave()) return; const p = back.pop(); p ? show(p, false) : home(); }), pen = fb('Edit', () => startEdit()), save = fb('Save', () => store(), 'go'), stop = fb('Cancel', () => { if (leave()) { quit(); draw(); } });
      const warn = h('div', { class: 'bf-say', role: 'status', hidden: true }), page = h('div', { class: 'bf-page', tabindex: '-1' });
      const side = h('div', { class: 'bf-side' }, h('div', { class: 'f-row' }, goBack, h('span', { class: 'f-gap' }), pen, stop, save, fb('✕ Close', close)), warn, page);
      box.append(left, side);

      const say = (...x) => { warn.hidden = !x.length; warn.replaceChildren(...x); };
      const buttons = () => { goBack.hidden = !now || !!edit; pen.hidden = !now || !!edit || !key || now.version == null; save.hidden = stop.hidden = !edit; };
      const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`, day = (t) => (t ? new Date(t).toLocaleDateString(I18N.locale(), { month: 'short', day: 'numeric' }) : '');
      // "Name", "Folder/Name", "Name#Heading" → path. The shortest path wins, as in Obsidian
      const names2 = new Map();
      const where = (to) => { const t = to.split('#')[0].split('^')[0].trim().replace(/\.md$/i, '').toLowerCase(); return t ? names2.get(t) || null : now?.path || null; };
      function learn(list) {
        notes = list; index = new Map(list.map(n => [n[0], n])); names2.clear();
        for (const [p] of [...list].sort((a, b) => a[0].length - b[0].length)) { const full = p.replace(/\.md$/i, '').toLowerCase(); for (const k of [full, B.nameOf(p).toLowerCase()]) if (!names2.has(k)) names2.set(k, p); }
      }

      // ---------- right side ----------
      const row = (p) => h('button', { type: 'button', onclick: () => go(p) }, h('span', {}, B.nameOf(p)), h('small', {}, day(index.get(p)?.[1])));
      function home() {
        if (now) art?.whole();
        now = null; edit = null; seq++; say(); mark();
        const latest = [...notes].sort((a, b) => b[1] - a[1]).slice(0, 12).map(n => n[0]);
        page.replaceChildren(h('h1', {}, 'Your brain'), ...(key
          ? [h('p', { class: 'bf-muted' }, `${count(notes.length, 'note')}. Click a neuron to read it, or pick one you changed lately.`), h('div', { class: 'bf-list', style: 'margin-top:14px' }, ...latest.map(row))]
          : [h('p', { class: 'bf-muted', style: 'margin-bottom:16px' }, 'These are sample notes. Connect Obsidian to see and read yours.'), fb('Connect Obsidian', () => B.connect({ toast }), 'go')]));
        page.scrollTop = 0; buttons();
      }
      const trouble = (e, again) => (e.key ? [h('p', {}, 'Obsidian wants a new key.'), fb('Connect again', () => B.connect({ toast }), 'go')]
        : e.status === 404 ? [h('p', {}, 'This note is not in Obsidian any more. It may have been moved or renamed.')]
        : e.closed ? [h('p', { style: 'margin-bottom:14px' }, 'Obsidian is closed. Your notes live there, so open it (you can minimize it) and try again.'), h('div', { class: 'f-row' }, fb('Try again', again, 'go'), h('a', { class: 'fb', href: 'obsidian://open', style: 'text-decoration:none' }, 'Open Obsidian'))]
        : [h('p', { style: 'margin-bottom:14px' }, 'Obsidian could not show this note.'), fb('Try again', again, 'go')]);
      const go = (p) => { if (p === now?.path && !edit) return; if (!leave(() => go(p))) return; if (now) back.push(now); show({ path: p }, true); };
      async function show(to, fly) {
        const mine = ++seq, path = to.path, name = B.nameOf(path);
        edit = null; say(); now = { path, version: null, text: '', top: to.top }; mark(fly); buttons();
        page.replaceChildren(h('h1', {}, name), h('p', { class: 'bf-muted' }, key ? 'Opening…' : 'This is a sample note. Connect Obsidian to read yours here.')); page.scrollTop = 0;
        if (!key) return;
        try {
          const r = await B.call(url(path), { headers: { Accept: 'application/vnd.olrapi.note+json' } }, key), j = await r.json();
          if (!alive || mine !== seq) return;
          now.text = String(j.content ?? ''); now.version = typeof j.version === 'string' ? j.version : null;
          draw();
        } catch (e) { if (alive && mine === seq) { console.info('[brain]', e?.message); page.replaceChildren(h('h1', {}, name), ...trouble(e, () => show(to, false))); } }
      }
      function draw() {
        const name = B.nameOf(now.path), near = notes.filter(n => n[0] !== now.path && n.slice(2).includes(now.path)).map(n => n[0]).sort((a, b) => index.get(b)[1] - index.get(a)[1]);
        const text = now.text.replace(/^(---\n[\s\S]*?\n---\n)?\s*# +(.+?)\s*(\n|$)/, (m, f = '', t) => (t.trim() === name ? f : m)); // the title is shown already
        const md = markdown(text, { link: (t) => !!where(t), open: (t) => { const p = where(t); if (p) go(p); else toast(`“${t.split('#')[0]}” is not written yet`); }, picture });
        page.replaceChildren(h('h1', {}, name), md.childNodes.length ? md : h('p', { class: 'bf-muted' }, 'This note is empty.'),
          ...(near.length ? [h('div', { class: 'f-card' }, h('h3', {}, 'Notes that link here'), h('div', { class: 'f-row' }, ...near.slice(0, 40).map(p => fb(B.nameOf(p), () => go(p)))))] : []),
          h('p', { style: 'margin-top:20px' }, h('button', { type: 'button', class: 'brain-link', onclick: inObsidian }, 'Open in Obsidian')));
        page.scrollTop = now.top || 0; buttons();
      }
      page.addEventListener('scroll', () => { if (now) now.top = page.scrollTop; }, { passive: true });
      const inObsidian = () => B.call(url(now.path).replace('/vault/', '/open/'), { method: 'POST' }, key).then(() => toast('Open in Obsidian'), (e) => toast(e.closed ? 'Open Obsidian first' : 'Obsidian could not open that note'));
      // pictures need the key, so they are fetched and not linked; next to the note first, then from the top folder
      const blobs = [];
      async function picture(src, img) {
        const dir = now.path.includes('/') ? now.path.slice(0, now.path.lastIndexOf('/') + 1) : '';
        for (const p of new Set([dir + src, src])) {
          try { const b = await (await B.call(url(p.replace(/^\.\//, '')), {}, key)).blob(); if (!alive) return; const u = URL.createObjectURL(b.type.startsWith('image/') ? b : new Blob([b], { type: 'image/png' })); blobs.push(u); img.src = u; return; } catch { /* the next place */ }
        }
        img.replaceWith(h('span', { class: 'bf-muted' }, `Picture: ${src}`));
      }

      // ---------- editing ----------
      const dirty = () => !!edit && edit.value !== now.text.replace(/\r\n?/g, '\n');
      // false — there is unsaved text, and the question is on screen
      function leave(then) {
        if (!dirty()) { if (edit) { edit = null; page.hidden = false; side.querySelector('.bf-edit')?.remove(); } return true; }
        say('You have changes that are not saved.', h('div', { class: 'f-row' }, fb('Keep editing', () => { say(); edit?.focus(); }, 'go'), fb('Throw them away', () => { quit(); then ? then() : draw(); })));
        warn.querySelector('button').focus(); return false;
      }
      const quit = () => { edit = null; side.querySelector('.bf-edit')?.remove(); page.hidden = false; say(); buttons(); };
      function startEdit() {
        edit = h('textarea', { class: 'bf-edit', 'aria-label': `Text of ${B.nameOf(now.path)}`, spellcheck: 'true' }); edit.value = now.text;
        edit.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 's' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); store(); } });
        say(); page.hidden = true; side.append(edit); edit.focus(); edit.setSelectionRange(0, 0); edit.scrollTop = 0; buttons();
      }
      async function store() {
        if (!edit) return;
        if (!dirty()) return quit();
        const mine = now, field = edit, text = now.text.includes('\r\n') ? edit.value.replace(/\n/g, '\r\n') : edit.value;
        save.disabled = true; field.readOnly = true; say();
        try {
          await B.call(url(mine.path), { method: 'PUT', headers: { 'Content-Type': 'text/markdown', 'If-Match': `"${mine.version.replace(/^"|"$/g, '')}"` }, body: text }, key);
          toast('Saved in Obsidian'); if (!alive) return;
          quit(); await show({ path: mine.path, top: mine.top }, false); refresh(); window.dispatchEvent(new Event(B.CHANGED));
        } catch (e) {
          if (!alive) return;
          if (e.status === 412) say('This note changed in Obsidian while you were editing, so nothing was saved. Your text is still here.', h('div', { class: 'f-row' }, fb('Copy my text', () => navigator.clipboard.writeText(field.value).then(() => toast('Copied'), () => { field.focus(); field.select(); })), fb('Show the newer note', () => { quit(); show({ path: mine.path }, false); })));
          else say(e.closed ? 'Not saved: Obsidian is closed. Open it and press Save again. Your text is still here.' : e.key ? 'Not saved: Obsidian wants a new key.' : 'Not saved. Your text is still here, so try again in a moment.');
        } finally { save.disabled = false; field.readOnly = false; }
      }

      // ---------- the map ----------
      const spotOf = (path) => geo?.spots.find(s => s.note.path === path);
      function mark(fly) {
        const s = now && spotOf(now.path); ring.hidden = !s;
        art?.light(over ? over.cell : s ? s.cell : -1);
        for (const b of names.children) b.classList.toggle('dim', !!s && s.cell >= 0 && +b.dataset.c !== s.cell);
        if (s && fly) art?.fly(s.pos, Math.max(1.7, Math.min(2.6, art.zoom)));
      }
      const label = (b, s, place) => { const [x, y] = place(s.pos), low = s.r ? place([s.pos[0], s.pos[1] - s.r, s.pos[2]])[1] : y + 9; b.style.transform = `translate(${x.toFixed(1)}px, ${(low + 4).toFixed(1)}px) translateX(-50%)`; };
      function follow(place) {
        if (!geo) return;
        const near = art.zoom > 1.45; left.classList.toggle('near', near);
        for (const b of names.children) if (near || !b.classList.contains('kid')) label(b, b.spot, place);
        const s = now && spotOf(now.path); if (s) { const [x, y] = place(s.pos); ring.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; }
        if (over) { const [x, y] = place(over.pos), w = tip.offsetWidth, up = y - tip.offsetHeight - 18; tip.style.transform = `translate(${Math.max(6, Math.min(left.clientWidth - w - 6, x - w / 2)).toFixed(1)}px, ${(up > 4 ? up : y + 22).toFixed(1)}px)`; }
      }
      function point(s) {
        if (s === over) return;
        over = s; left.classList.toggle('on', !!s); tip.hidden = !s; mark();
        if (s) { tip.replaceChildren(h('b', {}, s.note.name), h('span', {}, s.note.near.size ? count(s.note.near.size, 'linked note') : 'Not linked yet')); follow(art.place); }
      }
      const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, r.width, r.height]; };
      function under(e) {
        if (!geo || !art) return null;
        const [x, y, , H] = at(e); let best = null, d0 = 1e9;
        for (const s of geo.spots) { const [a, b] = art.place(s.pos), d = Math.hypot(a - x, b - y) - (s.r ? s.r * H / 2 * art.zoom * .8 : 0), lim = s.r ? 4 : 18; if (d < lim && d < d0) { d0 = d; best = s; } }
        return best;
      }
      let grab = null; const fingers = new Map();
      canvas.addEventListener('pointerdown', (e) => { if (e.button) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); try { canvas.setPointerCapture(e.pointerId); } catch { /* a made-up event */ } if (fingers.size === 1) grab = { x: e.clientX, y: e.clientY, far: 0 }; hits.replaceChildren(); });
      canvas.addEventListener('pointermove', (e) => {
        if (fingers.has(e.pointerId)) {
          const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; }, was = fingers.size === 2 ? gap() : 0;
          fingers.set(e.pointerId, [e.clientX, e.clientY]);
          if (was) { art?.scale(gap() / was); if (grab) grab.far = 99; return; }
        }
        if (!grab) return point(e.pointerType === 'mouse' ? under(e) : null);
        const dx = e.clientX - grab.x, dy = e.clientY - grab.y; grab.far += Math.abs(dx) + Math.abs(dy); grab.x = e.clientX; grab.y = e.clientY;
        if (grab.far > 5) { point(null); left.classList.add('drag'); art?.turn(dx * .006, dy * .006); }
      });
      const drop = (e) => { fingers.delete(e.pointerId); const g = grab; if (!fingers.size) grab = null; left.classList.remove('drag'); return g; };
      canvas.addEventListener('pointerup', (e) => { const g = drop(e); if (g && g.far <= 5) { const s = under(e); if (s) go(s.note.path); } });
      canvas.addEventListener('pointercancel', drop); canvas.addEventListener('pointerleave', () => { if (!grab) point(null); });
      canvas.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y, w, t] = at(e); art?.scale(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 16 : 1))) * (e.ctrlKey ? .012 : .005)), x / w * 2 - 1, 1 - y / t * 2); }, { passive: false });
      let shown = '';
      async function paint() {
        const wide = canvas.clientWidth / (canvas.clientHeight || 1), text = wide.toFixed(2) + JSON.stringify(notes);
        if (!alive || !art || !canvas.clientWidth || text === shown) return;
        const mine = ++turn, m = B.shape(notes), g = await B.build(m, wide, () => alive && mine === turn);
        if (!g || !alive || mine !== turn) return;
        point(null); map = m; geo = g; shown = text;
        names.replaceChildren(...geo.spots.map(s => { const b = h('button', { type: 'button', tabindex: '-1', class: 'brain-name' + (s.r ? (s.cell ? '' : ' big') : ' kid'), onclick: () => go(s.note.path), onpointerenter: () => point(s) }, s.note.name); b.spot = s; b.dataset.c = s.cell; return b; }));
        art.show(geo, wide); mark(!!now);
      }

      // ---------- search ----------
      let pick = 0;
      function look() {
        const q = find.value.trim().toLowerCase(); pick = 0;
        if (!q) return hits.replaceChildren();
        const got = notes.map(n => [n[0], B.nameOf(n[0]).toLowerCase()]).map(([p, n]) => [p, n.startsWith(q) ? 0 : n.includes(' ' + q) ? 1 : n.includes(q) ? 2 : q.split(/\s+/).every(w => n.includes(w)) ? 3 : 9]).filter(x => x[1] < 9).sort((a, b) => a[1] - b[1] || a[0].length - b[0].length).slice(0, 9);
        hits.replaceChildren(...(got.length ? got.map(([p], i) => { const b = h('button', { type: 'button', class: 'bf-hit' + (i ? '' : ' at'), onclick: () => { find.value = ''; hits.replaceChildren(); go(p); } }, B.nameOf(p)); return b; }) : [h('p', {}, 'No note with that in its title')]));
      }
      find.addEventListener('input', look);
      find.addEventListener('keydown', (e) => {
        const l = [...hits.querySelectorAll('.bf-hit')], d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (d && l.length) { e.preventDefault(); pick = (pick + d + l.length) % l.length; l.forEach((b, i) => b.classList.toggle('at', i === pick)); l[pick].scrollIntoView({ block: 'nearest' }); }
        if (e.key === 'Enter' && l[pick]) { e.preventDefault(); l[pick].click(); }
      });

      // ---------- start ----------
      async function refresh() {
        const had = await Store.getMany({ brainKey: '', brain: null });
        if (!alive) return;
        const was = key; key = typeof had.brainKey === 'string' ? had.brainKey : '';
        const old = key ? B.clean(had.brain?.notes) : B.SAMPLE;
        if (!notes.length || was !== key) learn(old);
        if (!key) { if (!now) home(); return paint(); }
        if (!now) home();
        paint();
        try {
          const fresh = await B.readNotes(key);
          if (!alive) return;
          if (JSON.stringify(fresh) !== JSON.stringify(notes)) { learn(fresh); await Store.set('brain', { at: Date.now(), notes: fresh }); if (!alive) return; if (!now) home(); else if (now.version != null && !edit) draw(); paint(); }
        } catch (e) { if (!alive) return; console.info('[brain]', e?.message); if (!now) page.append(h('div', { class: 'f-card' }, ...trouble(e, refresh))); }
      }
      const changed = () => { if (!edit) refresh(); };
      (async () => {
        const had = await Store.getMany({ brainKey: '', brain: null }); if (!alive) return;
        key = typeof had.brainKey === 'string' ? had.brainKey : ''; learn(key ? B.clean(had.brain?.notes) : B.SAMPLE);
        if (note) show({ path: note }, false); else home();
        setTimeout(() => {
          if (!alive) return;
          art = B.drawing(canvas, follow);
          if (!art) help.replaceChildren(h('span', {}, 'This browser cannot draw in 3D. Use the search or the list.'));
          refresh();
        }, 60);
      })();
      const ro = new ResizeObserver(() => { clearTimeout(sizing); sizing = setTimeout(paint, 160); }); ro.observe(canvas);
      window.addEventListener(B.CHANGED, changed); buttons();
      return {
        leave: () => leave(() => close()),
        escape: (t) => { if (t === find && find.value) { find.value = ''; hits.replaceChildren(); return true; } return false; },
        destroy() { alive = false; clearTimeout(sizing); ro.disconnect(); window.removeEventListener(B.CHANGED, changed); art?.destroy(); blobs.forEach(u => URL.revokeObjectURL(u)); },
      };
    } });
  }
  return { open, markdown };
})();
window.BrainFull = BrainFull;
