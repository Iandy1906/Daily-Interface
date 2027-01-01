// Stock cards: Opening Bell (with level alerts), past Opening Bells, My watchlist, market strip.
// Prices: Yahoo Finance (unofficial feed, no key). Needs access to one address, asked for with a button in the card.
// Loaded after my-hub.js and before app.js. Styles are in css/stocks.css.
const Stocks = (() => {
  const MIN = 60000, DAY = 864e5;

  // ---------- market clock, counted in New York time; shown in this computer's time zone ----------
  const SHUT = ['2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24',
    '2028-01-17', '2028-02-21', '2028-04-14', '2028-05-29', '2028-06-19', '2028-07-04', '2028-09-04', '2028-11-23', '2028-12-25'];
  const EARLY = ['2026-12-24', '2027-11-26', '2028-07-03', '2028-11-24']; // closes at 1 PM New York time
  const nyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
  const ny = (t) => { const o = Object.fromEntries(nyFmt.formatToParts(t).map(p => [p.type, p.value])); return { d: `${o.year}-${o.month}-${o.day}`, h: +o.hour }; };
  // New York date and time → timestamp (summer and winter time)
  const at = (d, hh, mm = 0) => { const t = Date.parse(d + 'T00:00:00Z') + (hh + 5) * 60 * MIN + mm * MIN; return ny(t).h === hh ? t : t - 60 * MIN; };
  const shift = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);
  const trades = (d) => { const w = new Date(d + 'T12:00:00Z').getUTCDay(); return w > 0 && w < 6 && !SHUT.includes(d); };
  const bellOf = (d) => at(d, 9, 30);
  const closeOf = (d) => at(d, EARLY.includes(d) ? 13 : 16);
  // the trading day on screen: a new one starts at 4 AM New York time, when trading before the bell begins
  function today(now = Date.now()) { let d = ny(now).d; while (!trades(d) || at(d, 4) > now) d = shift(d, -1); return d; }
  function phase(now = Date.now()) {
    const d = today(now);
    let n = d;
    do n = shift(n, 1); while (!trades(n));
    if (now < bellOf(d)) return { s: 'pre', next: bellOf(d) };
    if (now < closeOf(d)) return { s: 'open', next: closeOf(d) };
    return { s: now < closeOf(d) + 4 * 60 * MIN ? 'after' : 'closed', next: bellOf(n) };
  }

  const fmtTime = (t) => new Date(t).toLocaleTimeString(I18N.locale(), { hour: 'numeric', minute: '2-digit' });
  const fmtDay = (d, o) => new Date(d + 'T12:00:00').toLocaleDateString(I18N.locale(), o);
  const money = (v) => Number.isFinite(v) ? v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(v) < 1 ? 4 : 2 }) : '—';
  const usd = (t, v) => (t[0] === '^' ? '' : '$') + money(v); // an index is counted in points
  const volume = (v) => v.toLocaleString('en-US', { notation: v < 1e4 ? 'standard' : 'compact', maximumFractionDigits: 1 });
  const change = (now, was) => Number.isFinite(now) && was > 0 ? (now / was - 1) * 100 : NaN;
  const pct = (v) => Number.isFinite(v) ? h('span', { class: 'st-pct ' + (v < 0 ? 'dn' : 'up') }, `${v < 0 ? '▼' : '▲'} ${Math.abs(v).toFixed(2)}%`) : h('span', { class: 'st-pct' }, '—');

  // ---------- prices ----------
  const YAHOO = 'https://query1.finance.yahoo.com', ORIGINS = { origins: [YAHOO + '/*'] };
  // the extension asks Yahoo itself; a web page is not allowed to, so there server/worker.js asks for it
  const BASE = /^https?:$/.test(location.protocol) ? '/prices' : YAHOO;
  const allowed = () => chrome.permissions?.contains ? chrome.permissions.contains(ORIGINS) : Promise.resolve(true);
  const cache = new Map(); // url → { at, v, p }; shared by all cards
  let pausedUntil = 0;
  const fail = (code) => Object.assign(new Error(code), { code });

  async function load(url, maxAge, parse) {
    const c = cache.get(url) || {};
    if (c.p) return c.p;
    if (c.v && Date.now() - c.at < maxAge) return c.v;
    if (Date.now() < pausedUntil) { if (c.v) return c.v; throw fail('busy'); }
    c.p = (async () => {
      const r = await fetch(BASE + url, { signal: AbortSignal.timeout(10000), credentials: 'omit' });
      if (r.status === 429) { pausedUntil = Date.now() + 2 * MIN; throw fail('busy'); } // too many requests: wait two minutes
      if (r.status === 404 || r.status === 400) throw fail('unknown');
      if (!r.ok) throw fail('http ' + r.status);
      c.v = parse(await r.json()); c.at = Date.now();
      return c.v;
    })().finally(() => { c.p = null; });
    cache.set(url, c);
    return c.p;
  }

  const sym = (t) => encodeURIComponent(t);
  function parseChart(j) {
    const r = j.chart?.result?.[0];
    if (!r) throw fail('unknown');
    const q = r.indicators?.quote?.[0] || {};
    const bars = (r.timestamp || []).map((t, i) => ({ t: t * 1000, o: q.open?.[i], h: q.high?.[i], l: q.low?.[i], c: q.close?.[i], v: q.volume?.[i] || 0 }))
      .filter(b => [b.o, b.h, b.l, b.c].every(Number.isFinite));
    return { meta: r.meta, bars };
  }
  const daily = (t) => load(`/v8/finance/chart/${sym(t)}?interval=1d&range=1mo`, 30 * MIN, (j) => parseChart(j).bars.map(b => ({ d: ny(b.t).d, c: b.c })));

  // one stock on one day. Live: minute by minute; a past day: every five minutes
  async function quote(t, d = null, maxAge = 10000) {
    const range = d ? `interval=5m&period1=${at(d, 4) / 1000}&period2=${at(d, 20) / 1000}` : 'interval=1m&range=1d';
    const [{ meta, bars }, days] = await Promise.all([
      load(`/v8/finance/chart/${sym(t)}?${range}&includePrePost=true`, d ? DAY : maxAge, parseChart), daily(t).catch(() => [])]);
    const day = d || (bars.length ? ny(bars.at(-1).t).d : today()), bell = bellOf(day), close = closeOf(day);
    const pre = bars.filter(b => b.t < bell), reg = bars.filter(b => b.t >= bell && b.t < close), post = bars.filter(b => b.t >= close);
    // Yahoo's own "previous close" is wrong for past days, so it comes from the daily closes
    const prev = days.filter(x => x.d < day).at(-1)?.c ?? (d ? NaN : meta.chartPreviousClose);
    const price = d ? days.find(x => x.d === day)?.c ?? reg.at(-1)?.c : reg.length ? meta.regularMarketPrice : pre.at(-1)?.c ?? meta.regularMarketPrice;
    return {
      t, label: label(t), day, bell, close, pre, reg, prev, price, name: meta.shortName || meta.longName || t,
      last: !d && reg.length ? meta.regularMarketTime * 1000 : bars.at(-1)?.t, after: !d && post.length && t[0] !== '^' ? post.at(-1).c : null,
      hi: pre.length ? Math.max(...pre.map(b => b.h)) : NaN, lo: pre.length ? Math.min(...pre.map(b => b.l)) : NaN,
    };
  }
  // many symbols in one request: price, change and a small line
  const many = (list, maxAge = 10000) => !list.length ? Promise.resolve({}) : load(`/v8/finance/spark?symbols=${list.map(sym).join(',')}&range=1d&interval=5m`, maxAge, (j) =>
    Object.fromEntries(Object.entries(j).filter(([, v]) => v?.close).map(([k, v]) => {
      const line = v.close.filter(Number.isFinite);
      const bars = (v.timestamp || []).map((t, i) => ({ t: t * 1000, c: v.close[i] })).filter(b => Number.isFinite(b.c));
      return [k, { price: line.at(-1), prev: v.chartPreviousClose ?? v.previousClose, line, bars }];
    })));

  // ---------- above, between or below the prices from before the bell ----------
  const zoneOf = (v, q) => v > q.hi ? 'up' : v < q.lo ? 'dn' : 'mid';
  // the last time it changed zone. Two one-minute closes in a row count, so a single jump does not
  function crossing(q) {
    if (!(q.hi >= q.lo) || q.reg.length < 2) return null;
    let z = zoneOf(q.reg[0].c, q), out = null;
    for (let i = 1; i < q.reg.length; i++) {
      const n = zoneOf(q.reg[i].c, q);
      if (n === z || n !== zoneOf(q.reg[i - 1].c, q)) continue;
      out = { t: q.reg[i].t + MIN, text: n === 'up' ? 'Rose above its high from before the bell' : n === 'dn' ? 'Fell below its low from before the bell'
        : z === 'up' ? 'Slipped back under its high from before the bell' : 'Climbed back over its low from before the bell' };
      z = n;
    }
    return out;
  }
  function zoneBar(q) {
    if (!(q.hi >= q.lo) || !q.reg.length) return null;
    const z = zoneOf(q.price, q), x = z === 'up' ? 88 : z === 'dn' ? 12 : 25 + 50 * (q.price - q.lo) / (q.hi - q.lo || 1);
    return h('div', { class: 'st-zone', role: 'img', 'aria-label': `${q.t} is ${{ up: 'above', mid: 'between', dn: 'below' }[z]} its before-the-bell prices` },
      ...[['dn', 'Below'], ['mid', 'Between'], ['up', 'Above']].map(([k, n]) => h('span', { class: k + (k === z ? ' on' : '') }, n)), h('i', { style: `left:${x.toFixed(1)}%` }));
  }

  // ---------- chart: price line, volume, levels; details under the cursor ----------
  let tip = null;
  const hideTip = () => { tip?.remove(); tip = null; };
  function showTip(q, b, x, y) {
    if (!tip) document.body.append(tip = h('div', { class: 'st-tip', translate: 'no' }));
    const row = (k, v) => h('div', {}, h('span', {}, k), h('b', {}, v));
    const c = change(b.c, q.prev);
    tip.replaceChildren(h('div', { class: 'st-tip-h' }, `${q.label || q.t}, ${fmtTime(b.t)}`), h('div', { class: 'st-tip-p' }, usd(q.t, b.c), pct(c)),
      ...(b.o ? [row('Open', money(b.o)), row('High', money(b.h)), row('Low', money(b.l)), row('Volume', b.t < q.bell || !q.reg.some(x => x.v) ? 'not reported' : volume(b.v))] : [h('div', { class: 'st-tip-h' }, 'Loading details…')]));
    const w = tip.offsetWidth, hh = tip.offsetHeight;
    tip.style.left = Math.max(8, x + 18 + w > innerWidth - 8 ? x - 18 - w : x + 18) + 'px';
    tip.style.top = Math.min(innerHeight - hh - 8, Math.max(8, y - hh / 2)) + 'px';
  }
  let charts = 0;
  // mini — the small one in the market strip: from the bell on, with a dashed line at yesterday's close
  function chart(mini = false) {
    const gid = 'st-g' + ++charts;
    const pic = h('div', { class: 'st-pic' }), dot = h('i', { class: 'st-dot', hidden: true }), line = h('i', { class: 'st-cross', hidden: true });
    const hit = h('div', { class: 'st-hit', tabindex: '0', role: 'img' });
    const el = h('div', { class: 'st-chart' }, pic, line, dot, hit);
    let q = null, geo = null, on = null; // on — what the cursor points at: { t, x, y }
    function draw() {
      const W = pic.clientWidth, H = pic.clientHeight;
      if (!q || W < (mini ? 20 : 40) || H < (mini ? 12 : 24)) return;
      const from = mini ? q.bell : q.bell - 60 * MIN, bars = [...q.pre, ...q.reg].filter(b => b.t >= from);
      if (!bars.length) { pic.replaceChildren(); geo = null; return; }
      const step = bars.length > 1 ? Math.max(MIN, Math.min(...bars.slice(1).map((b, i) => b.t - bars[i].t))) : MIN;
      const R = W > 200 && !mini ? 74 : 0, x1 = q.reg.length ? q.close : q.bell + 30 * MIN, PW = W - R;
      let hi = Math.max(...bars.map(b => b.c)), lo = Math.min(...bars.map(b => b.c));
      const span = hi - lo || hi * .002;
      const lv = (mini ? [['', q.prev]] : [['High', q.hi], ['Low', q.lo]]).filter(([, v]) => Number.isFinite(v) && v < hi + span * .8 && v > lo - span * .8);
      for (const [, v] of lv) { hi = Math.max(hi, v); lo = Math.min(lo, v); }
      const pad = mini ? 3 : 7, VH = H > 90 ? H * .2 : 0, X = (t) => (t - from) / (x1 - from) * PW, Y = (v) => pad + (hi - v) / (hi - lo || 1) * (H - 2 * pad - VH);
      const vols = bars.map(b => b.v).filter(Boolean).sort((a, b) => a - b), vm = vols[Math.floor(vols.length * .98)] || 1, // one huge minute must not flatten the rest
        bw = Math.max(1, step / (x1 - from) * PW * .7);
      const ys = lv.map(([, v]) => Y(v));
      if (ys.length === 2 && ys[1] - ys[0] < 15) { const m = (ys[0] + ys[1]) / 2; ys[0] = m - 7.5; ys[1] = m + 7.5; } // labels must not overlap
      const n = (v) => v.toFixed(1);
      // only numbers and fixed words go into this markup
      pic.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true"><rect class="pre" x="0" y="0" width="${n(X(q.bell))}" height="${H}"/>` +
        (VH ? `<path class="vol" d="${bars.filter(b => b.v).map(b => `M${n(X(b.t))} ${H}v${n(-Math.max(1, Math.min(1, b.v / vm) * VH))}`).join('')}" stroke-width="${n(bw)}"/>` : '') +
        lv.map(([k, v], i) => `<path class="lvl" d="M0 ${n(Y(v))}H${PW}"/>${R ? `<text x="${PW + 6}" y="${n(ys[i] + 4)}">${k} ${money(v)}</text>` : ''}`).join('') +
        `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-opacity=".42"/><stop offset="1"/></linearGradient></defs>` +
        `<polygon class="area" fill="url(#${gid})" points="${n(X(bars[0].t))},${H} ${bars.map(b => `${n(X(b.t))},${n(Y(b.c))}`).join(' ')} ${n(X(bars.at(-1).t))},${H}"/>` +
        `<polyline class="ln" points="${bars.map(b => `${n(X(b.t))},${n(Y(b.c))}`).join(' ')}"/></svg>`;
      geo = { X, Y, bars };
      hit.setAttribute('aria-label', `${q.label || q.t} price chart. Use the left and right arrow keys for details.${mini ? ' Press Enter for the big chart.' : ''}`);
      if (on) point(on);
    }
    function point(p) {
      if (!geo) return;
      on = p;
      const b = geo.bars.reduce((a, c) => Math.abs(c.t - p.t) < Math.abs(a.t - p.t) ? c : a);
      p.t = b.t;
      dot.hidden = line.hidden = false;
      const x = geo.X(b.t), y = geo.Y(b.c);
      line.style.left = dot.style.left = x + 'px'; dot.style.top = y + 'px';
      const r = hit.getBoundingClientRect();
      showTip(q, b, p.x ?? r.left + x, p.y ?? r.top + y);
    }
    const leave = () => { if (!on) return; on = null; dot.hidden = line.hidden = true; hideTip(); };
    const aim = (e) => {
      if (!geo) return;
      const near = geo.bars.reduce((a, c) => Math.abs(geo.X(c.t) - e.offsetX) < Math.abs(geo.X(a.t) - e.offsetX) ? c : a);
      point({ t: near.t, x: e.clientX, y: e.clientY });
    };
    hit.addEventListener('pointermove', aim);
    hit.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') aim(e); }); // a finger has no hover
    hit.addEventListener('pointercancel', leave); // the finger went on to move the page
    hit.addEventListener('pointerleave', leave);
    hit.addEventListener('blur', leave);
    hit.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!d || !geo) return;
      e.preventDefault(); e.stopPropagation();
      const i = on ? geo.bars.findIndex(b => b.t === on.t) + d * 5 : geo.bars.length - 1;
      point({ t: geo.bars[Math.min(geo.bars.length - 1, Math.max(0, i))].t });
    });
    const ro = new ResizeObserver(draw);
    ro.observe(pic);
    return { el, set(v) { q = v; draw(); }, destroy() { ro.disconnect(); leave(); } };
  }

  // the full screen (stock-full.js); on the phone there is none, and this answers false
  const goBig = (t, list, source, from, toast) => { if (!window.StockFull) return false; hideTip(); StockFull.open(t, { list, source, from, toast }); return true; };
  // a click on one stock's chart or numbers opens that stock
  const bigOn = (el, ctx, list, source, skip) => { if (window.StockFull) el.addEventListener('click', (e) => { const p = e.target.closest('.st-stock'); if (!p || document.body.classList.contains('editing') || (skip && e.target.closest(skip))) return; e.preventDefault(); goBig(p.dataset.t, list(), source(), p, ctx.toast); }); };

  // ---------- what every card needs: permission, refreshing, clean-up ----------
  const SAY = { busy: 'Yahoo Finance asked us to slow down. Trying again soon.', unknown: 'No stock with this ticker' };
  const say = (e) => SAY[e?.code] || 'No connection to prices. Trying again soon.';
  const GRANTED = 'torii:prices';
  // start(run) — once access is there; refresh: how often while the market trades
  function card(body, ctx, every, start) {
    let alive = true, timer = 0, lastRun = 0, run = null;
    const box = h('div', { class: 'st' });
    body.append(box);
    const wait = () => { const p = phase(), ms = { open: every, pre: every, after: MIN, closed: 10 * MIN }[p.s]; return Math.min(ms, Math.max(1000, p.next - Date.now() + 1500)); };
    const tick = async () => {
      clearTimeout(timer);
      if (!alive || document.hidden || !run) return;
      lastRun = Date.now();
      try { await run(); } catch (e) { console.info('[stocks]', e?.message); }
      if (alive) { clearTimeout(timer); timer = setTimeout(tick, wait()); }
    };
    const seen = () => { if (!document.hidden && Date.now() - lastRun > 3000) tick(); };
    const begin = async () => {
      if (run) return;
      const ok = await allowed().catch(() => false);
      if (!alive || run) return;
      if (ok) { box.replaceChildren(); run = start(box) || (() => {}); return tick(); }
      box.replaceChildren(h('div', { class: 'w-empty' }, h('div', { class: 'w-muted' }, 'Prices come from Yahoo Finance. Chrome needs your OK first.'),
        h('button', { type: 'button', class: 'pill small', onclick: async () => {
          const got = await chrome.permissions.request(ORIGINS).catch(() => { ctx.toast('Reload the extension in chrome://extensions and try again'); return false; });
          if (got) window.dispatchEvent(new Event(GRANTED));
        } }, 'Allow prices')));
    };
    document.addEventListener('visibilitychange', seen);
    window.addEventListener(GRANTED, begin);
    begin();
    return { tick, destroy() { alive = false; clearTimeout(timer); document.removeEventListener('visibilitychange', seen); window.removeEventListener(GRANTED, begin); } };
  }

  // ---------- the Opening Bell stocks of each day, shared by two cards: { '2027-01-04': [{ t, hi?, lo? }] } ----------
  const CHANGED = 'torii:belldays';
  const TICKER = /^[A-Z^][A-Z0-9.=-]{0,9}$/, DATE = /^\d{4}-\d{2}-\d{2}$/;
  const ticker = (s) => s.toUpperCase().replace(/^\$/, '').replace(/\.([AB])$/, '-$1'); // BRK.B is BRK-B at Yahoo
  const Days = {
    clean(raw) {
      const out = {};
      for (const [d, l] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
        if (!DATE.test(d) || !Array.isArray(l)) continue;
        const list = l.filter(x => TICKER.test(x?.t)).slice(0, 4).map(x => ({ t: x.t, ...(x.hi >= x.lo && x.lo > 0 ? { hi: +x.hi, lo: +x.lo } : {}) }));
        if (list.length) out[d] = list;
      }
      return out;
    },
    get: async () => Days.clean(await Store.get('bellDays', {})),
    async add(more) {
      const all = { ...await Days.get(), ...more }, old = shift(today(), -60);
      await Store.set('bellDays', Object.fromEntries(Object.entries(all).filter(([d]) => d >= old)));
      window.dispatchEvent(new Event(CHANGED));
    },
    async put(all) { await Store.set('bellDays', Days.clean(all)); window.dispatchEvent(new Event(CHANGED)); }, // from sync.js
    // bell-days.json, next to newtab.html: picks another program on this computer leaves for the hub (never in git).
    // Same shape as `bellDays`. A day that was typed or changed by hand is left alone
    sync() {
      if (Date.now() - Days.at < 30000) return Days.job;
      Days.at = Date.now();
      return Days.job = (async () => {
        const file = Days.clean(await fetch('bell-days.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({})));
        const seen = Days.clean(await Store.get('bellDaysFile', {})), mine = await Days.get(), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
        const fresh = Object.entries(file).filter(([d, l]) => d >= shift(today(), -60) && !same(l, seen[d]));
        if (!fresh.length) return;
        await Store.set('bellDaysFile', file);
        const take = fresh.filter(([d]) => !mine[d] || same(mine[d], seen[d]));
        if (take.length) await Days.add(Object.fromEntries(take));
      })();
    },
    at: 0, job: null,
  };
  // "AAPL MSFT", with levels "AAPL 210.50 208.10 MSFT …", or several days "2027-01-04 AAPL MSFT 2027-01-05 KO PEP"
  function parseDays(text, day) {
    const out = {};
    let d = day;
    for (const w of text.trim().split(/[\s,;]+/)) {
      const list = out[d] || [], x = list.at(-1), t = ticker(w);
      if (DATE.test(w)) { if (!trades(w) || w > today()) return null; d = w; }
      else if (/^\$?\d+(\.\d+)?$/.test(w)) { if (!x || x.lo) return null; x[x.hi ? 'lo' : 'hi'] = +w.replace('$', ''); }
      else if (TICKER.test(t)) { if (!list.some(y => y.t === t)) list.push({ t }); out[d] = list; }
      else return null;
    }
    const clean = Days.clean(out);
    return Object.keys(clean).length ? clean : null;
  }
  const editDay = (ctx, day, list = []) => ctx.modal({
    title: `Opening Bell stocks, ${fmtDay(day, { weekday: 'long', month: 'long', day: 'numeric' })}`,
    fields: [{ key: 'text', label: 'Tickers, up to 4', type: 'text', value: list.map(x => x.t).join(' '), placeholder: 'AAPL MSFT', required: true }],
    submit: 'Save',
    onSubmit: (v) => { const got = parseDays(v.text, day); if (got) Days.add(got); else ctx.toast('Type tickers with spaces between them, like AAPL MSFT'); },
  });

  // one stock with its chart. past — a past day, with what happened since
  function panel(s, past, every) {
    const name = h('span', { class: 'st-name' }), px = h('b', { class: 'st-px' }, '…'), ch = h('span'), note = h('div', { class: 'st-note', 'aria-live': 'polite' }), zone = h('div'), g = chart();
    const el = h('section', { class: 'st-stock', translate: 'no', 'data-t': s.t }, h('div', { class: 'st-row' }, h('strong', {}, INDEXES[s.t] || s.t), name), h('div', { class: 'st-row' }, px, ch), g.el, zone, note);
    return {
      el, destroy: g.destroy,
      async update(since) {
        try {
          const q = await quote(s.t, past, every - 1000);
          if (s.hi && s.lo) { q.hi = s.hi; q.lo = s.lo; }
          name.textContent = q.name; px.textContent = usd(q.t, q.price); ch.replaceChildren(pct(change(q.price, q.prev)));
          g.set(q);
          const stale = !past && q.day !== today(); // no trades yet this morning: the chart is still the day before
          const zb = stale ? null : zoneBar(q); zone.replaceChildren(...(zb ? [zb] : []));
          const x = stale ? null : crossing(q), hot = !past && phase().s === 'open' && x && Date.now() - x.t < 10 * MIN;
          el.classList.toggle('hot', !!hot);
          const now = since?.[s.t]?.price;
          const text = past ? (Number.isFinite(now) ? `Since that close: now $${money(now)}, ${change(now, q.price) < 0 ? 'down' : 'up'} ${Math.abs(change(now, q.price)).toFixed(1)}%` : '')
            : stale ? `No trades yet today. This is ${fmtDay(q.day, { weekday: 'long' })}` : !q.reg.length ? 'Before the bell' : x ? `${hot ? 'Alert: ' : ''}${x.text}, ${fmtTime(x.t)}` : '';
          const more = q.after && phase().s !== 'open' ? `After hours $${money(q.after)}` : '';
          const full = [text, more].filter(Boolean).join('. ');
          if (note.textContent !== full) note.textContent = full;
          return q;
        } catch (e) { note.textContent = say(e); if (e.code === 'unknown') px.textContent = '—'; return null; }
      },
    };
  }

  Widgets.bell = {
    title: 'Opening Bell',
    size: { w: 14, h: 6 }, min: { w: 6, h: 4 },
    defaults: { glass: true },
    settings: [GLASS_SETTING],
    render(body, data, ctx) {
      const EVERY = 15000;
      let panels = [], list = [], day = null, built = null;
      const clear = () => { panels.forEach(p => p.destroy()); panels = []; };
      const edit = () => editDay(ctx, today(), day === today() ? list : []);
      const c = card(body, ctx, EVERY, (box) => {
        const title = h('b'), upd = h('span', { class: 'st-dim' }), grid = h('div', { class: 'st-grid' });
        const head = h('div', { class: 'st-head' }, title, upd, h('button', { type: 'button', class: 'st-btn', onclick: edit }, 'Change stocks'));
        return async () => {
          await Days.sync(); day = today(); list = (await Days.get())[day] || [];
          const key = day + JSON.stringify(list);
          if (key !== built) {
            built = key; clear();
            if (!list.length) return void box.replaceChildren(h('button', { type: 'button', class: 'mh-setup', onclick: edit }, h('span', { class: 'mh-key' }, '+'), h('b', {}, `Add the Opening Bell stocks for ${fmtDay(day, { weekday: 'long' })}`)));
            title.textContent = `Opening Bell, ${fmtDay(day, { weekday: 'long' })}`;
            panels = list.map(s => panel(s, null, EVERY));
            grid.replaceChildren(...panels.map(p => p.el));
            box.replaceChildren(head, grid);
          }
          if (!panels.length) return;
          const qs = (await Promise.all(panels.map(p => p.update()))).filter(Boolean);
          if (!qs.length) return;
          const last = Math.max(...qs.map(q => q.last)), late = Math.round((Date.now() - last) / MIN);
          upd.textContent = phase().s === 'open' && late > 2 ? `Prices are ${late} min behind` : `Last price ${fmtTime(last)}`;
        };
      });
      window.addEventListener(CHANGED, c.tick);
      ctx.menu(() => [['Change stocks', edit], ['Refresh now', c.tick]]);
      const mine = () => list.map(s => s.t), source = () => 'from your Opening Bell';
      bigOn(body, ctx, mine, source); ctx.full?.(() => { list.length ? goBig(list[0].t, mine(), source(), body, ctx.toast) : edit(); });
      return { destroy() { clear(); c.destroy(); window.removeEventListener(CHANGED, c.tick); } };
    },
  };

  Widgets.bellweek = {
    title: 'Past Opening Bells',
    size: { w: 14, h: 5 }, min: { w: 6, h: 4 },
    defaults: { glass: true },
    settings: [GLASS_SETTING],
    render(body, data, ctx) {
      let panels = [], built = null, sel = null, mine = [];
      const clear = () => { panels.forEach(p => p.destroy()); panels = []; };
      const add = () => editDay(ctx, sel || shiftTrade(today()), []);
      const shiftTrade = (d) => { do d = shift(d, -1); while (!trades(d)); return d; };
      const c = card(body, ctx, MIN, (box) => {
        const tabs = h('div', { class: 'st-tabs', role: 'group', 'aria-label': 'Day' }), grid = h('div', { class: 'st-grid' });
        return async () => {
          await Days.sync();
          const all = await Days.get(), now = today(), days = Object.keys(all).filter(d => d < now && d >= shift(now, -7)).sort().reverse();
          if (!days.includes(sel)) sel = days[0] || null;
          const key = sel + JSON.stringify(days.map(d => [d, all[d]]));
          if (key !== built) {
            built = key; clear();
            if (!sel) return void box.replaceChildren(h('div', { class: 'w-empty' }, h('div', { class: 'w-muted' }, 'Your Opening Bell stocks move here the next trading day and stay for a week.'), h('button', { type: 'button', class: 'pill small', onclick: add }, 'Add past days')));
            tabs.replaceChildren(...days.map(d => h('button', { type: 'button', class: 'st-tab', 'aria-pressed': String(d === sel), onclick: () => { sel = d; c.tick(); } },
              h('b', {}, `${fmtDay(d, { weekday: 'short' })} ${+d.slice(8)}`), h('span', { translate: 'no' }, all[d].map(x => x.t).join(' ')))));
            mine = all[sel].map(s => s.t); panels = all[sel].map(s => panel(s, sel, MIN));
            grid.replaceChildren(...panels.map(p => p.el));
            box.replaceChildren(tabs, grid);
          }
          if (!panels.length) return;
          const since = await many(all[sel].map(x => x.t), MIN - 1000).catch(() => null);
          await Promise.all(panels.map(p => p.update(since)));
        };
      });
      window.addEventListener(CHANGED, c.tick);
      ctx.menu(() => [['Add past days', add], ['Refresh now', c.tick]]);
      const source = () => `from your Opening Bell on ${fmtDay(sel, { weekday: 'long' })}`;
      bigOn(body, ctx, () => mine, source); ctx.full?.(() => { sel && mine.length ? goBig(mine[0], mine, source(), body, ctx.toast) : add(); });
      return { destroy() { clear(); c.destroy(); window.removeEventListener(CHANGED, c.tick); } };
    },
  };

  const spark = (line, up) => {
    const hi = Math.max(...line), lo = Math.min(...line);
    return h('span', { class: 'st-spark ' + (up ? 'up' : 'dn'), html: line.length < 2 ? '' : `<svg viewBox="0 0 80 26" preserveAspectRatio="none" aria-hidden="true"><polyline points="${line.map((v, i) => `${(i / (line.length - 1) * 80).toFixed(1)},${(2 + (hi - v) / (hi - lo || 1) * 22).toFixed(1)}`).join(' ')}"/></svg>` });
  };

  Widgets.watchlist = {
    title: 'My watchlist',
    size: { w: 7, h: 7 }, min: { w: 4, h: 3 },
    defaults: { glass: true, items: [], open: null },
    settings: [GLASS_SETTING],
    render(body, data, ctx) {
      const EVERY = 30000;
      // saved data and backups are not trusted: keep only real tickers
      data.items = (Array.isArray(data.items) ? data.items : []).filter(x => TICKER.test(x?.t)).slice(0, 20).map(x => ({ t: x.t, n: String(x.n || '').slice(0, 60) }));
      let detail = null, pages = null, box = null;
      const tall = () => body.clientHeight >= 420; // room for the chart above the list; shorter cards open it in a window
      const close = () => { detail?.destroy(); detail = null; };
      const remove = (t) => {
        const i = data.items.findIndex(x => x.t === t);
        if (i < 0) return;
        data.items.splice(i, 1);
        if (data.open === t) data.open = null;
        ctx.save(); c.tick();
      };
      const c = card(body, ctx, EVERY, (el) => {
        box = el;
        const rows = h('div', { class: 'st-list' }), big = h('div', { class: 'st-big' });
        const input = h('input', { type: 'text', class: 'st-input', placeholder: 'Add a ticker and press Enter', 'aria-label': 'Add a ticker', maxlength: 11, autocomplete: 'off', spellcheck: 'false' });
        input.addEventListener('keydown', async (e) => {
          if (e.key !== 'Enter' || input.disabled) return;
          e.preventDefault();
          const t = ticker(input.value.trim());
          if (!t) return;
          if (!TICKER.test(t)) return ctx.toast('That does not look like a ticker');
          if (data.items.some(x => x.t === t)) return ctx.toast(`${t} is already on your list`);
          if (data.items.length >= 20) return ctx.toast('The list holds 20 stocks');
          input.disabled = true;
          try { const q = await quote(t); data.items.push({ t, n: q.name }); input.value = ''; ctx.save(); c.tick(); } catch (err) { ctx.toast(err.code === 'unknown' ? `No stock called ${t}` : say(err)); }
          input.disabled = false; input.focus();
        });
        const head = h('div', { class: 'st-head' }, h('b', {}, 'My watchlist'));
        box.replaceChildren(head, big, rows, input);
        pages = Pages.attach({ id: ctx.id, root: box, head, list: rows, input, add: 'Add a ticker', rows: () => [...rows.querySelectorAll('.st-item')].map(e => [e]) });
        return async () => {
          if (!data.items.length) { close(); big.replaceChildren(); return void rows.replaceChildren(h('div', { class: 'w-muted' }, 'Stocks you add show up here.')); }
          const open = tall() ? data.open : null;
          if ((detail?.t || null) !== open) { close(); big.replaceChildren(); if (open) { detail = Object.assign(panel({ t: open }, null, EVERY), { t: open }); big.append(detail.el); } }
          let got = {}, err = null;
          try { got = await many(data.items.map(x => x.t), EVERY - 1000); } catch (e) { err = e; }
          // a redraw must not take the keyboard focus away
          const f = document.activeElement?.closest?.('.st-item')?.dataset.t;
          rows.replaceChildren(...data.items.map(({ t, n }) => {
            const q = got[t], v = change(q?.price, q?.prev);
            return h('div', { class: 'st-item' + (open === t ? ' on' : ''), 'data-t': t, translate: 'no' },
              h('button', { type: 'button', class: 'st-pick', 'aria-expanded': String(open === t), onclick: (e) => { if (!tall()) return goBig(t, mine(), 'from your watchlist', e.currentTarget, ctx.toast) || openBig(t, box, () => remove(t), { from: 'watchlist', at: e.currentTarget }); data.open = data.open === t ? null : t; ctx.save(); c.tick(); } },
                h('span', { class: 'st-who' }, h('strong', {}, t), h('small', {}, n)), q ? spark(q.line, v >= 0) : null, h('span', { class: 'st-num' }, h('b', {}, q ? '$' + money(q.price) : '—'), pct(v))),
              h('button', { type: 'button', class: 'st-x', title: `Remove ${t}`, 'aria-label': `Remove ${t}`, onclick: () => remove(t) }, '×'));
          }));
          if (f) rows.querySelector(`[data-t="${CSS.escape(f)}"] .st-pick`)?.focus({ preventScroll: true });
          if (err) rows.append(h('div', { class: 'w-muted' }, say(err)));
          await detail?.update();
        };
      });
      const mine = () => data.items.map(x => x.t);
      bigOn(body, ctx, mine, () => 'from your watchlist');
      ctx.full?.(() => { if (mine().length) goBig(mine().includes(data.open) ? data.open : mine()[0], mine(), 'from your watchlist', body, ctx.toast); });
      ctx.menu((e) => { const t = e.target.closest('.st-item')?.dataset.t; return t ? [[`Remove ${t}`, () => remove(t), 'danger'], ['Refresh now', c.tick]] : [['Refresh now', c.tick]]; });
      return { destroy() { close(); pages?.destroy(); if (closeBig?.anchor === box) closeBig(); c.destroy(); } };
    },
  };

  // ---------- market strip: small tiles with a live chart; a click opens the big one ----------
  const INDEXES = { '^GSPC': 'S&P 500', '^IXIC': 'Nasdaq', '^DJI': 'Dow', '^RUT': 'Russell', '^NDX': 'Nasdaq 100', '^VIX': 'VIX' };
  // what people type for an index → its name at Yahoo
  const ALIAS = { SPX: '^GSPC', IXIC: '^IXIC', DJI: '^DJI', RUT: '^RUT', NDX: '^NDX', VIX: '^VIX' };
  const typed = (t) => Object.keys(ALIAS).find(k => ALIAS[k] === t) || t;
  const label = (t) => INDEXES[t] || t;
  const STRIP_MAX = 20; // as many as one request to Yahoo can hold

  let closeBig = null;
  // a large chart next to the tile, with everything the other stock cards show
  function openBig(t, anchor, onRemove, { from = 'strip', at = anchor } = {}) {
    const same = closeBig?.t === t;
    closeBig?.();
    if (same) return;
    const p = panel({ t }, null, 15000);
    const el = h('div', { class: 'st-pop', role: 'dialog', 'aria-label': `${label(t)} chart`, tabindex: '-1' }, p.el,
      h('button', { type: 'button', class: 'st-btn', onclick: () => { closeBig(); onRemove(); } }, `Remove from ${from}`));
    document.body.append(el);
    const r = at.getBoundingClientRect(), W = el.offsetWidth, H = el.offsetHeight;
    el.style.left = Math.max(8, Math.min(innerWidth - W - 8, r.left + r.width / 2 - W / 2)) + 'px';
    el.style.top = (r.bottom + 10 + H < innerHeight ? r.bottom + 10 : Math.max(8, r.top - H - 10)) + 'px';
    el.focus({ preventScroll: true });
    p.update();
    const timer = setInterval(() => { if (!document.hidden) p.update(); }, 15000);
    const onDown = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) closeBig?.(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); closeBig?.(); anchor.querySelector('.st-hit')?.focus({ preventScroll: true }); } };
    document.addEventListener('mousedown', onDown, true); window.addEventListener('keydown', onKey, true);
    closeBig = Object.assign(() => {
      clearInterval(timer); p.destroy(); el.remove(); closeBig = null;
      document.removeEventListener('mousedown', onDown, true); window.removeEventListener('keydown', onKey, true);
    }, { t, anchor });
  }

  // one tile. The line comes from the shared request; open, high, low and volume load when the cursor arrives
  function tile(t, onRemove, open = () => false) {
    const g = chart(true), nums = h('span', { class: 'st-row' }, '…'), text = h('div', { class: 'st-tx' }, h('small', {}, label(t)), nums);
    const el = h('div', { class: 'st-cell', 'data-t': t, translate: 'no' }, text, g.el);
    let base = null, full = null;
    const show = () => { if (base) g.set(full && full.day === base.day ? { ...base, reg: full.reg } : base); };
    const details = async () => {
      if (!base) return;
      try { full = await quote(t, base.day === today() ? null : base.day, 29000); show(); } catch (e) { console.info('[stocks]', e?.message); }
    };
    el.addEventListener('pointerenter', details);
    el.addEventListener('focusin', details);
    const more = () => open(t, el) || openBig(t, el, onRemove);
    el.addEventListener('click', (e) => { e.preventDefault(); more(); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); more(); } });
    return {
      el, text,
      set(q) {
        const v = change(q?.price, q?.prev), big = q?.price >= 1000;
        nums.replaceChildren(h('b', {}, !q ? '—' : big ? Math.round(q.price).toLocaleString('en-US') : money(q.price)), pct(v));
        el.classList.toggle('up', v >= 0); el.classList.toggle('dn', v < 0);
        if (!q?.bars.length) return;
        const day = ny(q.bars.at(-1).t).d;
        base = { t, label: label(t), day, bell: bellOf(day), close: closeOf(day), pre: [], reg: q.bars, prev: q.prev, price: q.price, hi: NaN, lo: NaN };
        show();
        if (full && el.matches(':hover, :focus-within')) details();
      },
      destroy() { if (closeBig?.anchor === el) closeBig(); g.destroy(); },
    };
  }

  Widgets.market = {
    title: 'Market strip',
    size: { w: 14, h: 2 }, min: { w: 2, h: 1 },
    defaults: { glass: true, items: ['^GSPC', '^IXIC', '^DJI', '^RUT', 'SPY', 'QQQ', 'SMH', 'GLD'] },
    settings: [GLASS_SETTING],
    render(body, data, ctx) {
      const clean = (l) => [...new Set((Array.isArray(l) ? l : []).filter(t => typeof t === 'string' && TICKER.test(t)))].slice(0, STRIP_MAX);
      data.items = clean(data.items);
      let clock = 0, ro = null, tiles = [], built = null;
      const clear = () => { tiles.forEach(x => x.destroy()); tiles = []; };
      const save = (list) => { data.items = clean(list); ctx.save(); c.tick(); };
      const remove = (t) => { const was = data.items; save(was.filter(x => x !== t)); ctx.toast(`${label(t)} removed`, 'Вернуть', () => save(was)); };
      const edit = (all) => ctx.modal({
        title: all ? 'Market strip list' : 'Add to the market strip',
        fields: [{ key: 'text', label: 'Stocks, ETFs or indexes, with spaces between them', type: 'text', value: all ? data.items.map(typed).join(' ') : '', placeholder: 'AAPL VTI XLF', required: true }],
        submit: 'Save',
        onSubmit: async (v) => {
          const list = v.text.trim().split(/[\s,;]+/).filter(Boolean).map(w => { const t = ticker(w); return ALIAS[t] || t; });
          const fresh = [...new Set(list)].filter(t => !data.items.includes(t)), bad = fresh.filter(t => !TICKER.test(t));
          let trouble = null;
          await Promise.all(fresh.filter(t => !bad.includes(t)).slice(0, STRIP_MAX).map(t => quote(t).catch(e => { if (e.code === 'unknown') bad.push(t); else trouble = e; })));
          if (trouble) return ctx.toast(say(trouble));
          if (bad.length) ctx.toast(`Not found: ${bad.join(', ').slice(0, 60)}`);
          const next = [...(all ? [] : data.items), ...list.filter(t => !bad.includes(t))];
          if (new Set(next).size > STRIP_MAX) ctx.toast(`The strip holds ${STRIP_MAX}`);
          if (next.length) save(next);
        },
      });
      const c = card(body, ctx, 30000, (box) => {
        box.classList.add('st-strip');
        const when = h('div', { class: 'st-tx' }), grid = h('div', { class: 'st-cells' });
        let page = 0, pages = 1;
        const go = (d) => { if (pages > 1) { page = (page + d + pages) % pages; fit(); } };
        const turn = h('button', { type: 'button', class: 'st-add st-turn', title: 'Next page', onclick: () => go(1) });
        const last = h('div', { class: 'st-cell st-when' }, when, h('button', { type: 'button', class: 'st-add', title: 'Add stocks or ETFs', 'aria-label': 'Add stocks or ETFs', onclick: () => edit(false) }, '+'), turn);
        const left = (ms) => { const m = Math.max(1, Math.ceil(ms / MIN)), hh = Math.floor(m / 60), d = Math.floor(hh / 24); return d ? `${d} d ${hh % 24} h` : hh ? `${hh} h ${m % 60} m` : `${m} min`; };
        const paint = () => {
          const p = phase(), soon = p.next - Date.now() < 18 * 60 * MIN;
          when.replaceChildren(h('small', {}, `${p.s === 'open' ? 'Closes' : 'Opens'} in ${left(p.next - Date.now())}`),
            h('span', { class: 'st-row' }, h('b', {}, `${soon ? '' : new Date(p.next).toLocaleDateString(I18N.locale(), { weekday: 'short' }) + ' '}${fmtTime(p.next)}`)));
        };
        // any size and shape: tries every number of columns and both forms (chart beside or under the numbers) and keeps the best.
        // Too small for all of them: pages of readable tiles, the clock stays on each page
        function fit() {
          const cs = getComputedStyle(box), W = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), H = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
          if (!grid.isConnected || W < 20 || H < 10) return;
          let cells = [...grid.children];
          const n = cells.length, G = 6;
          for (const e of cells) e.classList.remove('pg-off');
          grid.classList.add('measure');
          const em = Math.max(...tiles.map(x => x.text.offsetWidth), when.offsetWidth + 24) / 20; // widest text
          grid.classList.remove('measure');
          let best = null;
          for (let cols = 1; cols <= n; cols++) {
            const rows = Math.ceil(n / cols), w = (W - G * (cols - 1)) / cols - 14, hh = (H - G * (rows - 1)) / rows - 6;
            for (let f = 14; f >= 10.5; f -= .5) for (const form of ['side', 'stack', 'text']) {
              const tw = em * f, th = 2.5 * f, cw = form === 'side' ? w - tw - 8 : w, ch = form === 'side' ? hh : hh - th - 2;
              if (tw > w || th > hh || (form !== 'text' && (cw < 26 || ch < 16))) continue;
              const area = form === 'text' ? 0 : Math.sqrt(Math.min(cw, 260) * Math.min(ch, 110)), score = f * 5 + area + (area ? 30 : 0) - (n % rows ? 6 : 0);
              if (!best || score > best.score) best = { rows, f, form, score };
            }
          }
          grid.classList.toggle('over', !best); pages = 1;
          if (!best) {
            const f = Math.max(9.5, Math.min(11, (W - 16) / em)), tw = em * f + 14, rows = Math.max(1, Math.floor((H + G) / (2.5 * f + 6 + G)));
            const wide = Math.max(rows < 2 ? Math.min(2, Math.floor((W + G) / (tw + G))) : 1, Math.floor((W + G) / (tw + 34 + G)));
            // charts stay unless that means flipping through many pages
            let cols = (n - 1) / Math.max(1, rows * wide - 1) > 4 ? Math.max(wide, Math.floor((W + G) / (tw + G))) : wide;
            if (cols > 2 && (W - G * (cols - 1)) / cols < 116) cols--; // the clock needs its place
            const room = Math.max(1, rows * cols - 1);
            pages = Math.ceil((n - 1) / room); page = Math.min(page, pages - 1);
            const shown = tiles.slice(page * room, page * room + room).map(x => x.el), alone = rows * cols < 2; // a card for one tile has no place for the clock
            cells.forEach(e => e.classList.toggle('pg-off', e !== last && !shown.includes(e)));
            cells = [...shown, last];
            last.classList.toggle('slim', (W - G * (cols - 1)) / cols < tw + 72); last.classList.toggle('bare', (W - G * (cols - 1)) / cols < 116); last.classList.toggle('mini', alone);
            best = { rows: alone ? 1 : Math.min(rows, Math.ceil(cells.length / cols)), f, form: (W - G * (cols - 1)) / cols >= tw + 34 ? 'side' : 'text' };
          }
          grid.dataset.form = best.form; grid.style.fontSize = best.f + 'px';
          if (pages < 2) last.classList.remove('slim', 'mini', 'bare');
          turn.hidden = pages < 2; turn.textContent = last.classList.contains('slim') ? '›' : `${page + 1}/${pages} ›`; turn.title = `Page ${page + 1} of ${pages}. Show the next one`;
          Looks.spread(cells, best.rows);
          grid.style.setProperty('--rows', best.rows);
        }
        Pages.wheel(box, go);
        box.replaceChildren(grid);
        ro = new ResizeObserver(fit); ro.observe(box);
        document.fonts?.ready.then(fit);
        paint(); clock = setInterval(paint, 15000);
        return async () => {
          const key = data.items.join();
          if (key !== built) { built = key; clear(); tiles = data.items.map(t => tile(t, () => remove(t), (x, el) => goBig(x, data.items, 'from your market strip', el, ctx.toast))); grid.replaceChildren(...tiles.map(x => x.el), last); fit(); }
          try {
            const list = data.items, got = await many(list, 29000);
            if (list !== data.items) return;
            tiles.forEach((x, i) => x.set(got[list[i]]));
            box.title = ''; fit();
          } catch (e) { box.title = say(e); }
        };
      });
      ctx.full?.(() => { if (data.items.length) goBig(data.items[0], data.items, 'from your market strip', body, ctx.toast); });
      ctx.menu((e) => {
        const t = e.target.closest('.st-cell')?.dataset.t;
        return [['Add stocks or ETFs', () => edit(false)], ['Change the list or order', () => edit(true)], ['Refresh now', c.tick], ...(t ? [null, [`Remove ${label(t)}`, () => remove(t), 'danger']] : [])];
      });
      return { destroy() { clearInterval(clock); ro?.disconnect(); clear(); c.destroy(); } };
    },
  };

  const LINE = `<path d="M3 17l5-6 4 3 8-9"/>`;
  Object.assign(Widgets.bell, { group: 'info', desc: 'Your morning stocks with live levels and alerts', icon: WI(`<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" ${F}/><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4M12 5V3"/>`) });
  Object.assign(Widgets.bellweek, { group: 'info', desc: 'Opening Bell stocks from the past week', icon: WI(`<rect x="3" y="4" width="18" height="17" rx="3" ${F}/><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2.5V6M16 2.5V6M7 17l3-4 3 2 4-5"/>`) });
  Object.assign(Widgets.watchlist, { group: 'info', desc: 'Any stocks you want to keep an eye on', icon: WI(`<rect x="3" y="4" width="18" height="16" rx="3" ${F}/><path d="M3 7h6M3 12h6M3 17h6M12 8l3-3 2 2 4-3M12 19l3-3 2 2 4-3"/>`) });
  Object.assign(Widgets.market, { group: 'info', desc: 'The whole market and the next bell, in any shape', icon: WI(`<rect x="2" y="8" width="20" height="8" rx="3" ${F}/>${LINE}`) });

  // a ready-made page with all four cards ("+ Stocks" in the list of layouts)
  const page = () => {
    const list = [['market', 0, 0, 24, 1], ['bell', 0, 1, 16, 6], ['bellweek', 0, 7, 16, 5], ['watchlist', 16, 1, 8, 11]];
    return { widgets: list.map(([type]) => ({ id: 'w-' + type, type, data: {} })), layouts: { lg: Object.fromEntries(list.map(([t, x, y, w, hh]) => ['w-' + t, { x, y, w, h: hh }])) } };
  };
  const fmtHour = (t) => new Date(t).toLocaleTimeString(I18N.locale(), { hour: 'numeric' });
  // pieces for stock-full.js
  const parts = { load, sym, parseChart, quote, allowed, say, ny, phase, today, label, money, usd, volume, change, pct, fmtDay, fmtTime, fmtHour, many, spark };
  return { Days, page, phase, today, crossing, parseDays, quote, parts };
})();
