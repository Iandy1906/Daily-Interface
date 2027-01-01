// One stock on the full screen: a chart from one day to one year, what the numbers say in plain words, key numbers,
// a comparison with the market, Yahoo's headlines and notes from the brain. Everything is worked out from prices and volume:
// facts about what happened, never advice. Loaded after stocks.js; the phone page does not use it.
const StockFull = (() => {
  const S = Stocks.parts, MIN = 60000;
  const RANGES = { '1D': 0, '1W': 0, '1M': 22, '6M': 126, '1Y': 252 };
  const years = (t, age = MIN) => S.load(`/v8/finance/chart/${S.sym(t)}?interval=1d&range=2y&events=div,splits`, age, (j) => {
    const e = j.chart?.result?.[0]?.events || {}, list = (o) => Object.values(o || {}).filter(x => x?.date).map(x => ({ ...x, at: x.date * 1000 }));
    return { ...S.parseChart(j), paid: list(e.dividends).filter(x => x.amount > 0), split: list(e.splits) };
  });
  const week = (t) => S.load(`/v8/finance/chart/${S.sym(t)}?interval=15m&range=5d`, 5 * MIN, S.parseChart);
  const similar = (t) => S.load(`/v6/finance/recommendationsbysymbol/${S.sym(t)}`, 60 * MIN, (j) => (j.finance?.result?.[0]?.recommendedSymbols || []).map(x => x?.symbol).filter(x => typeof x === 'string' && /^[A-Z][A-Z0-9.-]{0,9}$/.test(x)).slice(0, 5));
  // company reports: { profit, year, shares, cash, debt } → [{ d, v, cur }], oldest first
  const BOOKS = { quarterlyNetIncome: 'profit', trailingNetIncome: 'year', quarterlyOrdinarySharesNumber: 'shares', quarterlyCashAndCashEquivalents: 'cash', quarterlyTotalDebt: 'debt' };
  const books = (t) => { const day = Math.floor(Date.now() / 864e5) * 86400; return S.load(`/ws/fundamentals-timeseries/v1/finance/timeseries/${S.sym(t)}?type=${Object.keys(BOOKS)}&period1=${day - 800 * 86400}&period2=${day + 86400}`, 60 * MIN, (j) => {
    const out = { profit: [], year: [], shares: [], cash: [], debt: [] };
    for (const r of j.timeseries?.result || []) { const k = r.meta?.type?.[0]; if (BOOKS[k]) out[BOOKS[k]] = (r[k] || []).filter(x => Number.isFinite(x?.reportedValue?.raw)).map(x => ({ d: x.asOfDate, v: x.reportedValue.raw, cur: x.currencyCode })).sort((a, b) => (a.d < b.d ? -1 : 1)); }
    return out;
  }); };
  // headlines, and what kind of company it is
  const search = (t) => S.load(`/v1/finance/search?q=${S.sym(t)}&newsCount=10&quotesCount=4`, 10 * MIN, (j) => ({ about: (Array.isArray(j.quotes) ? j.quotes : []).find(q => q?.symbol === t) || {}, news: headlines(j) }));
  // some of Yahoo's answers come without the sector, so ask again (another address, past the cache)
  async function about(t) {
    let a = {};
    try { a = (await search(t)).about; for (const n of [2, 3, 5]) { if (a.sectorDisp || a.quoteType !== 'EQUITY') break; const b = await S.load(`/v1/finance/search?q=${S.sym(t)}&newsCount=0&quotesCount=${n}`, 60 * MIN, (j) => (Array.isArray(j.quotes) ? j.quotes : []).find(q => q?.symbol === t) || {}); if (b.symbol) a = b; } } catch { /* shown without it */ }
    return a;
  }
  const headlines = (j) => (Array.isArray(j.news) ? j.news : [])
    .filter(n => typeof n?.title === 'string' && /^https:\/\//.test(n.link)).map(n => ({ title: n.title, link: n.link, from: String(n.publisher || ''), at: n.providerPublishTime * 1000, about: n.relatedTickers || [] }));
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  // average of the last n closes up to bar i
  const avg = (bars, n, i = bars.length - 1) => (i + 1 >= n ? mean(bars.slice(i + 1 - n, i + 1).map(b => b.c)) : NaN);
  const one = (v) => Math.abs(v).toFixed(1) + '%', list = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0]);

  // ---------- facts. bars: daily, the last one is the newest trading day; q: the live quote ----------
  function facts(bars, q, normal) {
    const out = [], b = bars.at(-1), was = bars.at(-2), live = S.ny(b.t).d === q.day && q.reg.length > 0, open = live && S.phase().s === 'open' && q.day === S.today();
    if (!was) return out;
    const price = live ? q.price : b.c, move = S.change(price, was.c), gap = S.change(b.o, was.c), strong = (s) => h('b', {}, s);
    if (!q.reg.length && q.pre.length && Number.isFinite(q.price)) { const v = S.change(q.price, q.prev); out.push([strong(`${v < 0 ? 'Down' : 'Up'} ${one(v)} before the bell.`), ' The points below are about the last full day.']); }
    if (Math.abs(gap) >= 1) {
      const up = gap > 0, kept = up ? price >= b.o * .995 : price <= b.o * 1.005, gone = up ? price <= was.c : price >= was.c;
      out.push(['It ', strong(`gapped ${up ? 'up' : 'down'} ${one(gap)}`), ' at the open', kept ? (open ? ' and is holding it.' : ' and held it.') : gone ? ', then gave all of it back.' : ', then gave part of it back.']);
    } else out.push(['It opened close to the price of the day before, so there was no real gap.']);
    const usual = mean(bars.slice(-22, -1).map((x, i, a) => (i ? Math.abs(S.change(x.c, a[i - 1].c)) : 0)).slice(1));
    if (usual > 0 && Number.isFinite(move)) { const k = Math.abs(move) / usual; out.push(['It moved ', strong(one(move)), `. A usual day is ${one(usual)}, so this is `, k >= 2 ? strong('a big move for it.') : k >= .6 ? 'a normal day for it.' : 'a quiet day for it.']); }
    if (normal > 0 && b.v > 0) {
      const k = b.v / normal;
      if (open) out.push(k >= 1 ? ['It already traded ', strong(`${k.toFixed(1)} times`), ' the volume of a normal full day.'] : ['It traded ', strong(`${Math.round(k * 100)}%`), ' of a normal full day’s volume so far.']);
      else out.push(k >= 1.5 ? [strong(`${k.toFixed(1)} times`), ' its normal volume, so far more shares than usual changed hands.'] : k >= .7 ? ['Volume was about normal.'] : ['Only ', strong(`${Math.round(k * 100)}%`), ' of its normal volume, so there was little trading behind the move.']);
    }
    const above = [], below = []; for (const n of [20, 50, 200]) { const a = avg(bars, n); if (Number.isFinite(a)) (price >= a ? above : below).push(n); }
    const tail = (a) => `${list(a)}-day average${a.length > 1 ? 's' : ''}`;
    if (above.length || below.length) out.push(!below.length ? [strong('Above'), ` its ${tail(above)}.`] : !above.length ? [strong('Below'), ` its ${tail(below)}.`] : [strong('Above'), ` its ${tail(above)}, still `, strong('below'), ` its ${tail(below)}.`]);
    return out;
  }

  // ---------- chart ----------
  // set({ bars, t, prev, kind, avgs }) — bars carry a20 / a50 when they have averages; kind 'day' counts by the clock, others one step per bar
  function chart() {
    const gid = 'sf-g', pic = h('div', { class: 'sf-pic' }), dot = h('i', { class: 'st-dot', hidden: true }), line = h('i', { class: 'st-cross', hidden: true }), wait = h('div', { class: 'sf-wait' }), hit = h('div', { class: 'sf-hit', tabindex: '0', role: 'img' });
    const el = h('div', { class: 'sf-chart' }, pic, line, dot, hit, wait);
    let d = null, geo = null, on = -1, tip = null;
    const day = (t, o) => new Date(t).toLocaleDateString(I18N.locale(), o);
    function draw() {
      const W = pic.clientWidth, H = pic.clientHeight;
      if (!d || W < 80 || H < 80) return;
      const { bars, kind } = d, R = 62, PW = W - R, PH = H - 26, VH = bars.some(b => b.v) ? PH * .17 : 0, CH = PH - VH - (VH ? 14 : 0);
      if (bars.length < 2) { pic.replaceChildren(); geo = null; return; }
      const from = d.from ?? 0, to = d.to ?? 1, X = kind === 'day' ? (b) => (b.t - from) / (to - from) * PW : (b, i) => i / (bars.length - 1) * (PW - 6) + 2;
      const vals = bars.flatMap(b => [b.c, b.a20, b.a50]).concat(kind === 'day' ? d.prev : []).filter(Number.isFinite), hi0 = Math.max(...vals), lo0 = Math.min(...vals), pad = (hi0 - lo0 || hi0 * .01) * .05, hi = hi0 + pad, lo = lo0 - pad;
      const Y = (v) => (hi - v) / (hi - lo) * CH, n = (v) => v.toFixed(1), rough = (hi - lo) / 5, p10 = 10 ** Math.floor(Math.log10(rough)), step = [1, 2, 2.5, 5, 10].map(k => k * p10).find(k => k >= rough);
      const digits = step >= 1 ? (step % 1 ? 2 : 0) : Math.min(4, Math.ceil(-Math.log10(step)) + (step / p10 === 2.5 ? 1 : 0)), marks = []; for (let v = Math.ceil(lo / step) * step; v < hi; v += step) marks.push(v);
      const xs = bars.map(X), way = (k) => { let s = ''; bars.forEach((b, i) => { if (Number.isFinite(b[k])) s += `${s ? 'L' : 'M'}${n(xs[i])} ${n(Y(b[k]))}`; }); return s; };
      // labels along the bottom: where a new hour, day or month begins
      const name = kind === 'day' ? (b) => S.fmtHour(b.t) : (b) => day(b.t, kind === 'week' ? { weekday: 'short' } : kind === 'month' ? { month: 'short', day: 'numeric' } : { month: 'short' });
      const ticks = []; let had = null, end = -99; const every = kind === 'month' ? Math.ceil(bars.length / 6) : 1;
      bars.forEach((b, i) => { const t = name(b); if (t === had || (kind === 'month' && i % every)) return; const first = had === null; had = t; if ((first && kind !== 'month' && kind !== 'week') || xs[i] - end < 58 || xs[i] > PW - 24) return; end = xs[i]; ticks.push([xs[i], t]); });
      const vs = bars.map(b => b.v).filter(Boolean).sort((a, b) => a - b), vm = kind === 'day' ? vs[Math.floor(vs.length * .98)] || 1 : vs.at(-1) || 1, bw = Math.max(1, (kind === 'day' ? MIN / (to - from) * PW : PW / bars.length) * .68);
      // only numbers, dates and fixed words go into this markup
      pic.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--ln1)" stop-opacity=".34"/><stop offset="1" stop-color="var(--ln1)" stop-opacity="0"/></linearGradient></defs>`
        + (kind === 'day' ? `<rect class="pre" x="0" y="0" width="${n(Math.max(0, (d.bell - from) / (to - from) * PW))}" height="${n(PH)}"/>` : '')
        + marks.map(v => `<path class="gr" d="M0 ${n(Y(v))}H${PW}"/><text x="${PW + 8}" y="${n(Y(v) + 4)}">${d.t[0] === '^' ? '' : '$'}${v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}</text>`).join('')
        + (VH ? bars.map((b, i) => { const t = Math.max(1, Math.min(1, b.v / vm) * VH); return b.v ? `<rect class="${b.c >= (kind === 'day' || kind === 'week' ? b.o : bars[i - 1]?.c ?? b.o) ? 'vu' : 'vd'}" x="${n(xs[i] - bw / 2)}" y="${n(PH - t)}" width="${n(bw)}" height="${n(t)}"/>` : ''; }).join('') : '')
        + (kind === 'day' && Number.isFinite(d.prev) ? `<path class="pv" d="M0 ${n(Y(d.prev))}H${PW}"/>` : '')
        + `<path fill="url(#${gid})" d="${way('c')}L${n(xs.at(-1))} ${n(CH)}L${n(xs[0])} ${n(CH)}Z"/><path class="a50" d="${way('a50')}"/><path class="a20" d="${way('a20')}"/><path class="ln" d="${way('c')}"/>`
        + ticks.map(([x, t]) => `<text x="${n(x)}" y="${H - 5}" text-anchor="${x < 20 ? 'start' : 'middle'}">${t.replace(/[<&]/g, '')}</text>`).join('') + '</svg>';
      geo = { xs, Y, bars };
      if (on >= 0) point(Math.min(on, bars.length - 1));
    }
    function point(i, x, y) {
      if (!geo) return;
      on = i; const b = geo.bars[i], px = geo.xs[i], py = geo.Y(b.c), r = hit.getBoundingClientRect(), fine = d.kind === 'day' || d.kind === 'week', row = (k, v) => h('div', {}, h('span', {}, k), h('b', {}, v));
      dot.hidden = line.hidden = false; line.style.left = dot.style.left = px + 'px'; dot.style.top = py + 'px';
      if (!tip) document.body.append(tip = h('div', { class: 'st-tip sf-tip', translate: 'no' }));
      const base = d.kind === 'day' ? d.prev : d.kind === 'week' ? geo.bars[0].o : b.was, c = S.change(b.c, base);
      tip.replaceChildren(h('div', { class: 'st-tip-h' }, fine ? `${day(b.t, { weekday: 'short', month: 'short', day: 'numeric' })}, ${S.fmtTime(b.t)}` : day(b.t, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })),
        h('div', { class: 'st-tip-p' }, S.usd(d.t, b.c), S.pct(c)), row('Open', S.money(b.o)), row('High', S.money(b.h)), row('Low', S.money(b.l)), row('Volume', b.v ? S.volume(b.v) : 'not reported'),
        ...(d.avgs && Number.isFinite(b.a20) ? [row('20-day average', S.money(b.a20))] : []), ...(d.avgs && Number.isFinite(b.a50) ? [row('50-day average', S.money(b.a50))] : []));
      const cx = x ?? r.left + px, cy = y ?? r.top + py, w = tip.offsetWidth, t = tip.offsetHeight;
      tip.style.left = Math.max(8, cx + 18 + w > innerWidth - 8 ? cx - 18 - w : cx + 18) + 'px'; tip.style.top = Math.min(innerHeight - t - 8, Math.max(8, cy - t / 2)) + 'px';
    }
    const leave = () => { on = -1; dot.hidden = line.hidden = true; tip?.remove(); tip = null; };
    const aim = (e) => { if (!geo) return; const x = e.clientX - hit.getBoundingClientRect().left; let i = 0; geo.xs.forEach((v, k) => { if (Math.abs(v - x) < Math.abs(geo.xs[i] - x)) i = k; }); point(i, e.clientX, e.clientY); };
    hit.addEventListener('pointermove', aim); hit.addEventListener('pointerdown', aim); for (const k of ['pointerleave', 'pointercancel', 'blur']) hit.addEventListener(k, leave);
    hit.addEventListener('keydown', (e) => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!k || !geo) return; e.preventDefault(); point(on < 0 ? geo.bars.length - 1 : Math.max(0, Math.min(geo.bars.length - 1, on + k))); });
    const ro = new ResizeObserver(draw); ro.observe(pic);
    return { el, say: (t) => { wait.textContent = t; }, clear() { leave(); d = geo = null; pic.replaceChildren(); }, set(v) { d = v; wait.textContent = v.bars.length < 2 ? 'No trades to draw yet' : ''; hit.setAttribute('aria-label', `${S.label(v.t)} price chart. Use the left and right arrow keys for details.`); draw(); }, destroy() { ro.disconnect(); leave(); } };
  }

  // ---------- notes from the brain that fit this stock ----------
  async function related(t, name) {
    const { brainKey, brain } = await Store.getMany({ brainKey: '', brain: null }), all = brainKey && window.Brain ? Brain.clean(brain?.notes).map(n => n[0]) : [];
    if (!all.length) return [];
    const word = name.split(/[\s,.-]+/)[0].toLowerCase(), title = (re) => all.filter(p => re.test(Brain.nameOf(p))), plain = t.replace(/[^A-Z0-9]/g, '');
    const mine = new Set(all.filter(p => new RegExp(`\\b${plain}\\b`).test(Brain.nameOf(p)) || (word.length > 4 && Brain.nameOf(p).toLowerCase().split(/\W+/).includes(word))));
    try { // notes that mention the ticker in their text. Obsidian answers with names only
      const r = await Brain.call('/search/', { method: 'POST', headers: { 'Content-Type': 'application/vnd.olrapi.jsonlogic+json' }, body: JSON.stringify({ regexp: [`\\b${plain}\\b`, { var: 'content' }] }) }, brainKey);
      if (plain.length > 1) for (const x of await r.json()) if (x?.result === true && all.includes(x.filename)) mine.add(x.filename);
    } catch { /* closed: titles are enough */ }
    const ideas = [/\bgap/i, /\bvolume\b/i, /moving average/i, /opening (range|bell)/i].map(re => title(re).sort((a, b) => a.length - b.length)[0]).filter(Boolean);
    return [...new Set([...[...mine].slice(0, 5), ...ideas])].slice(0, 6);
  }

  // ---------- the window ----------
  let range = '6M', view = 'Today';
  const big = (v) => Math.abs(v).toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: Math.abs(v) >= 1e9 && Math.abs(v) < 1e10 ? 2 : 1 });
  const cash = (v, cur = 'USD') => (v < 0 ? '−' : '') + (cur === 'USD' ? '$' : cur + ' ') + big(v);
  // what gaps did in the past. rows: days that opened at least `least` % away from the last close
  function gaps(bars, least) {
    const of = (dir) => bars.slice(1).map((b, i) => ({ b, was: bars[i].c })).filter(x => S.change(x.b.o, x.was) * dir >= least);
    const sum = (l, dir) => ({ n: l.length, on: l.filter(({ b }) => (b.c - b.o) * dir > 0).length, filled: l.filter(({ b, was }) => (dir > 0 ? b.l <= was : b.h >= was)).length });
    return { up: sum(of(1), 1), dn: sum(of(-1), -1) };
  }
  // how far it moves for each 1% of the market, over the past year
  function pull(bars, market) {
    const m = new Map(market.slice(1).map((b, i) => [S.ny(b.t).d, S.change(b.c, market[i].c)])), pairs = bars.slice(-252).map((b, i, a) => (i ? [S.change(b.c, a[i - 1].c), m.get(S.ny(b.t).d)] : [])).filter(p => p.length && p.every(Number.isFinite));
    if (pairs.length < 100) return NaN;
    const x = mean(pairs.map(p => p[1])), y = mean(pairs.map(p => p[0]));
    return pairs.reduce((s, p) => s + (p[1] - x) * (p[0] - y), 0) / pairs.reduce((s, p) => s + (p[1] - x) ** 2, 0);
  }
  // list — tickers to switch between, source — "from your watchlist"
  async function open(t, { list: others = [t], source = '', from = null, toast = () => {} } = {}) {
    if (!await S.allowed().catch(() => false)) return toast('Press “Allow prices” on the card first');
    Full.open({ label: `${S.label(t)}, full screen`, cls: 'full-stock', from, make(box, close) {
      let alive = true, timer = 0, seq = 0, last = null;
      const title = h('h1'), price = h('div', { class: 'sf-price' }), chips = h('div', { class: 'f-row sf-chips', role: 'group', 'aria-label': 'Stock' }), g = chart(), body = h('div', { class: 'sf-body' });
      const key = h('div', { class: 'sf-key' }), ranges = h('div', { class: 'f-row', role: 'group', 'aria-label': 'Time' }, ...Object.keys(RANGES).map(k => h('button', { type: 'button', class: 'fb', 'data-k': k, onclick: () => { range = k; press(); g.clear(); g.say('Loading…'); plot(seq); } }, k)));
      const box1 = (k) => h('div', { class: 'f-card k' + k }), say = box1(1), nums = box1(2), bench = box1(3), heads = box1(2), brain = box1(4);
      const firm = box1(1), profit = box1(2), levels = box1(3), peers = box1(4), gap = box1(1), ways = box1(2), more = h('div', { class: 'sf-more' }, firm, profit, levels, peers, gap, ways);
      say.classList.add('sf-say');
      const tabs = h('div', { class: 'f-row sf-tabs', role: 'group', 'aria-label': 'Page' }, ...['Today', 'Company'].map(k => h('button', { type: 'button', class: 'fb', 'data-v': k, onclick: () => { view = k; turn(); } }, k)));
      const turn = () => { body.hidden = view !== 'Today'; more.hidden = !body.hidden; for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.v === view)); };
      body.append(h('div', { class: 'sf-col' }, h('div', { class: 'f-card sf-main' }, h('div', { class: 'f-row' }, ranges, h('span', { class: 'f-gap' }), key), g.el), h('div', { class: 'sf-pair' }, bench, heads, brain)), h('div', { class: 'sf-col' }, say, nums));
      box.append(h('div', { class: 'sf-head' }, h('div', {}, title, price), tabs, chips, h('button', { type: 'button', class: 'fb', onclick: close }, '✕ Close')), body, more);
      const chip = (x) => h('button', { type: 'button', class: 'fb', 'data-t': x, onclick: () => { if (x !== t) pick(x); } }, S.label(x));
      const press = () => { for (const b of ranges.children) b.setAttribute('aria-pressed', String(b.dataset.k === range)); const a = RANGES[range] > 0; key.replaceChildren(h('span', { style: '--k: var(--ln1)' }, 'Price'), ...(a ? [h('span', { class: 'a20', style: '--k: var(--ln2)' }, '20-day average'), h('span', { class: 'a50', style: '--k: var(--ln3)' }, '50-day average')] : range === '1D' ? [h('span', { class: 'a50', style: '--k: rgba(255,255,255,.6)' }, 'Close the day before')] : [])); };
      const card = (el, name, ...rest) => el.replaceChildren(h('h3', {}, name), ...rest), line = (k, ...v) => h('div', { class: 'sf-line' }, h('span', {}, k), h('b', {}, ...v));
      const signed = (v) => (Number.isFinite(v) ? h('span', { class: 'st-pct ' + (v < 0 ? 'dn' : 'up') }, `${v < 0 ? '−' : '+'}${one(v)}`) : '—');

      function pick(next) {
        t = next; seq++; last = null; clearTimeout(timer);
        for (const b of chips.children) b.setAttribute('aria-pressed', String(b.dataset.t === t));
        title.replaceChildren(S.label(t)); price.replaceChildren('Loading…'); g.clear(); g.say('Loading…'); body.scrollTop = 0;
        card(say, 'What the numbers say', h('p', { class: 'bf-muted' }, 'Loading…')); card(nums, 'Key numbers', h('p', { class: 'bf-muted' }, 'Loading…')); card(bench, 'Against the market', h('p', { class: 'bf-muted' }, 'Loading…')); card(heads, 'Headlines', h('p', { class: 'bf-muted' }, 'Loading…')); brain.hidden = true; profit.hidden = gap.hidden = peers.hidden = false; more.scrollTop = 0;
        for (const [el, n] of [[firm, 'About the company'], [profit, 'Profit each quarter'], [levels, 'Levels to know'], [peers, 'Similar stocks'], [gap, 'When it gapped before'], [ways, 'How it behaves']]) card(el, n, h('p', { class: 'bf-muted' }, 'Loading…'));
        run(seq); stories(seq);
      }
      async function plot(mine) {
        const k = range, n = RANGES[k], fits = () => alive && mine === seq && k === range;
        try {
          if (k === '1D') { const q = await S.quote(t, null, 14000); if (!fits()) return; const from = q.pre.length ? Math.max(q.pre[0].t, q.bell - 90 * MIN) : q.bell; g.set({ t, kind: 'day', bars: [...q.pre.filter(b => b.t >= from), ...q.reg], prev: q.prev, bell: q.bell, from, to: q.reg.length ? q.close : q.bell + 30 * MIN }); }
          else if (k === '1W') { const { bars } = await week(t); if (fits()) g.set({ t, kind: 'week', bars }); }
          else { const { bars } = await years(t); if (fits()) g.set({ t, kind: k === '1M' ? 'month' : 'year', avgs: true, bars: bars.map((b, i) => ({ ...b, was: bars[i - 1]?.c, a20: avg(bars, 20, i), a50: avg(bars, 50, i) })).slice(-n) }); }
        } catch (e) { if (fits()) g.say(S.say(e)); }
      }
      async function run(mine) {
        const ok = () => alive && mine === seq;
        try {
          const [q, { meta, bars, paid, split }] = await Promise.all([S.quote(t, null, 14000), years(t)]);
          if (!ok()) return;
          const b = bars.at(-1), live = q.reg.length > 0 && S.ny(b.t).d === q.day, full = bars.slice(-21, -1).map(x => x.v).filter(Boolean), normal = full.length ? mean(full) : NaN, now = S.phase().s;
          const name = meta.longName || q.name; if (last !== name) { title.replaceChildren(S.label(t) === t ? name : S.label(t), ' ', h('small', {}, S.label(t) === t ? t : name === S.label(t) ? '' : name)); }
          const when = q.day === S.today() && now === 'open' ? `at ${S.fmtTime(q.last)}` : !q.reg.length ? 'before the bell' : `${S.fmtDay(q.day, { month: 'short', day: 'numeric' })} close`;
          price.replaceChildren(h('b', {}, S.usd(t, q.price)), S.pct(S.change(q.price, q.prev)), h('span', {}, [when, source].filter(Boolean).join(', ')), ...(q.after && now !== 'open' ? [h('span', {}, `After hours ${S.usd(t, q.after)}`)] : []));
          const told = facts(bars, q, normal), d = S.ny(b.t).d;
          card(say, 'What the numbers say', h('ul', {}, ...told.map(x => h('li', {}, ...x))), h('p', { class: 'sf-small' }, `${live && now === 'open' ? 'So far today' : S.fmtDay(d, { weekday: 'long', month: 'short', day: 'numeric' })}. Facts from prices and volume, not advice.`));
          const yr = bars.slice(-252), hi = meta.fiftyTwoWeekHigh || Math.max(...yr.map(x => x.h)), lo = meta.fiftyTwoWeekLow || Math.min(...yr.map(x => x.l)), a200 = avg(bars, 200), at = Math.max(0, Math.min(1, (q.price - lo) / (hi - lo || 1)));
          card(nums, 'Key numbers', line('Day range', `${S.usd(t, b.l)} to ${S.usd(t, b.h)}`), ...(b.v ? [line('Volume', S.volume(b.v))] : []), ...(normal > 0 ? [line('Normal volume', S.volume(Math.round(normal)))] : []), line('200-day average', Number.isFinite(a200) ? S.usd(t, a200) : 'too new'),
            h('div', { class: 'sf-year' }, h('div', {}, h('span', {}, `Year low ${S.usd(t, lo)}`), h('span', {}, `High ${S.usd(t, hi)}`)), h('div', { class: 'sf-bar', role: 'img', 'aria-label': `${Math.round(at * 100)}% of the way from the low to the high of the year` }, h('i', { style: `left:${(at * 100).toFixed(1)}%` }))));
          habits(bars, q, live && now === 'open');
          if (last !== name) { last = name; against(mine, bars); company(mine, q, name, paid, split, live && now === 'open' ? bars.slice(0, -1) : bars); like(mine); related(t, t[0] === '^' ? S.label(t) : name).then((l) => { if (!ok() || !l.length) return; brain.hidden = false; card(brain, 'In your brain', h('div', { class: 'f-row' }, ...l.map(p => h('button', { type: 'button', class: 'fb', onclick: (e) => BrainFull.open({ from: e.currentTarget, toast, note: p }) }, Brain.nameOf(p))))); }).catch(e => console.info('[stock]', e?.message)); }
        } catch (e) { if (ok() && !last) { price.replaceChildren(S.say(e)); for (const [el, n] of [[say, 'What the numbers say'], [nums, 'Key numbers'], [bench, 'Against the market'], [levels, 'Levels to know'], [ways, 'How it behaves'], [firm, 'About the company']]) card(el, n, h('p', { class: 'bf-muted' }, 'No prices yet.')); profit.hidden = gap.hidden = peers.hidden = true; } }
        if (!ok()) return;
        await plot(mine);
        if (ok()) { clearTimeout(timer); timer = setTimeout(tick, S.phase().s === 'open' || S.phase().s === 'pre' ? 15000 : 5 * MIN); }
      }
      const tick = () => { clearTimeout(timer); if (!alive) return; if (document.hidden) return; run(seq); };
      // ---------- the company page ----------
      const when = (d, o = { month: 'short', day: 'numeric' }) => S.fmtDay(d, o);
      function habits(bars, q, open) {
        const now = Number.isFinite(q.price) ? q.price : bars.at(-1).c, done = open ? bars.slice(0, -1) : bars, y = done.at(-1), m = done.slice(-20), d = S.ny(y.t).d;
        const rows = [['20-day high', Math.max(...m.map(b => b.h))], [`High of ${when(d)}`, y.h], ['20-day average', avg(bars, 20)], ['50-day average', avg(bars, 50)], ['200-day average', avg(bars, 200)], [`Low of ${when(d)}`, y.l], ['20-day low', Math.min(...m.map(b => b.l))]].filter(r => Number.isFinite(r[1])).sort((a, b) => b[1] - a[1]);
        const at = rows.findIndex(r => r[1] < now), all = [...rows]; all.splice(at < 0 ? rows.length : at, 0, null);
        card(levels, 'Levels to know', ...all.map(r => { if (!r) { const l = line('Price now', S.usd(t, now)); l.classList.add('now'); return l; } const v = S.change(r[1], now); return line(r[0], S.usd(t, r[1]), ' ', h('small', {}, `${v < 0 ? '−' : '+'}${one(v)}`)); }));
        const moves = bars.slice(-253).map((b, i, a) => (i ? { d: S.ny(b.t).d, v: S.change(b.c, a[i - 1].c) } : null)).filter(Boolean), by = [...moves].sort((a, b) => b.v - a.v), l20 = moves.slice(-20), usual = mean(moves.slice(-21, -1).map(x => Math.abs(x.v))); // the 20 days before the newest one, as in facts()
        if (moves.length < 20) return card(ways, 'How it behaves', h('p', { class: 'bf-muted' }, 'Too new to tell.'));
        const day = (x) => [signed(x.v), ' ', h('small', {}, when(x.d))];
        card(ways, 'How it behaves', line('Usual daily move', one(usual), ' ', h('small', {}, `about ${t[0] === '^' ? '' : '$'}${(now * usual / 100).toFixed(2)}`)), line('Up days, last 20', `${l20.filter(x => x.v > 0).length} of 20`), line('Best day in a year', ...day(by[0])), line('Worst day in a year', ...day(by.at(-1))));
        ways.append(...(ways.extra?.t === t ? ways.extra.el : []));
      }
      async function company(mine, q, name, paid, split, bars) {
        const ok = () => alive && mine === seq, least = (() => { const g = gaps(bars, 2); return g.up.n + g.dn.n >= 8 ? 2 : 1; })(), g = gaps(bars, least);
        if (g.up.n + g.dn.n < 3) gap.hidden = true;
        else {
          const part = (title, x, dir) => (x.n ? [line(title, `${x.n} ${x.n === 1 ? 'time' : 'times'}`), h('p', { class: 'bf-muted' }, `${x.on} closed ${dir} the open, ${x.filled} filled the gap.`)] : [line(title, 'never')]);
          card(gap, 'When it gapped before', ...part(`Up ${least}% or more`, g.up, 'above'), ...part(`Down ${least}% or more`, g.dn, 'below'), h('p', { class: 'sf-small' }, 'Past two years. “Filled” means it traded back to the last close the same day. The past does not promise the next one.'));
        }
        const [info, b, m] = await Promise.all([about(t), books(t).catch(() => null), years(t === 'SPY' ? 'QQQ' : 'SPY', 5 * MIN).catch(() => null)]);
        if (!ok()) return;
        const beta = m ? pull(bars, m.bars) : NaN;
        if (Number.isFinite(beta) && !(t === '^GSPC')) { ways.extra = { t, el: [h('p', { class: 'sf-small' }, `When the market (${t === 'SPY' ? 'QQQ' : 'SPY'}) moved 1%, it moved about ${Math.abs(beta).toFixed(1)}% ${beta < 0 ? 'the other way' : 'the same way'} on average, over the past year.`)] }; ways.append(...ways.extra.el); }
        const fund = /etf|fund/i.test(info.quoteType || ''), index = t[0] === '^', p = b?.profit || [], rows = [];
        if (info.sectorDisp) rows.push(line('Sector', info.sectorDisp)); if (info.industryDisp && info.industryDisp !== info.sectorDisp) rows.push(line('Industry', info.industryDisp));
        if (info.exchDisp && !index) rows.push(line('Trades on', info.exchDisp));
        // size = shares × price. True only for plain US-style shares: a foreign company's US share can stand for several of its own, and "-B" shares for a part of one
        const n = b?.shares.at(-1), y = b?.year.at(-1), plain = /\b(inc|corp|corporation|co|company|companies|bancorp|llc)\b\.?(\s*\(the\))?$/i.test(name.trim()) && !/[-.]/.test(t) && (y || p.at(-1))?.cur === 'USD';
        if (plain && n?.v > 0 && !index && !fund) {
          const size = split.filter(x => S.ny(x.at).d > n.d).reduce((s, x) => s * (x.numerator / x.denominator || 1), n.v) * q.price;
          rows.push(line('Worth in total', `about ${cash(size)}`));
          if (y) rows.push(line('Price to yearly profit', ...(y.v > 0 ? [`${(size / y.v).toFixed(size / y.v < 100 ? 1 : 0)} times`, ' ', h('small', {}, 'P/E')] : ['no profit'])));
        }
        const year = paid.filter(x => x.at > Date.now() - 365 * 864e5).reduce((s, x) => s + x.amount, 0);
        if (!index) rows.push(line('Dividend, past year', ...(year > 0 && q.price > 0 ? [`${S.usd(t, year)} `, h('small', {}, `${(year / q.price * 100).toFixed(1)}% of the price`)] : ['none'])));
        const c = b?.cash.at(-1), d = b?.debt.at(-1); if (c) rows.push(line('Cash', cash(c.v, c.cur))); if (d) rows.push(line('Debt', cash(d.v, d.cur)));
        card(firm, index ? 'About this index' : fund ? 'About this fund' : 'About the company', ...(index ? [h('p', {}, 'An index follows the prices of many companies together. You cannot buy it directly, only funds that copy it.')] : fund ? [h('p', {}, 'A fund holds many investments, so one share is a small piece of all of them.')] : []), ...rows);
        if (p.length < 2) { profit.hidden = true; return; }
        const last5 = p.slice(-5), top = Math.max(...last5.map(x => Math.abs(x.v))) || 1, z = last5.at(-1), ago = p.find(x => Math.abs(Date.parse(z.d) - Date.parse(x.d) - 365 * 864e5) < 20 * 864e5), v = ago?.v > 0 ? S.change(Math.abs(z.v), ago.v) : NaN;
        const told = z.v < 0 ? `It lost ${cash(-z.v, z.cur)} in the quarter that ended in ${when(z.d, { month: 'short', year: 'numeric' })}${ago ? ago.v < 0 ? `, after a loss of ${cash(-ago.v, ago.cur)} a year earlier` : `, after a profit of ${cash(ago.v, ago.cur)} a year earlier` : ''}.`
          : `It earned ${cash(z.v, z.cur)} in the quarter that ended in ${when(z.d, { month: 'short', year: 'numeric' })}${Number.isFinite(v) ? `, ${v < 0 ? 'down' : 'up'} ${Math.abs(v).toFixed(0)}% from a year earlier` : ago ? `, after a loss of ${cash(-ago.v, ago.cur)} a year earlier` : ''}.`;
        card(profit, 'Profit each quarter', h('div', { class: 'sf-q', role: 'img', 'aria-label': last5.map(x => `${x.d}: ${cash(x.v, x.cur)}`).join(', ') }, ...last5.map(x => h('div', {}, h('span', {}, h('b', {}, cash(x.v, x.cur)), h('i', { class: x.v < 0 ? 'neg' : '', style: `--t:${(Math.abs(x.v) / top).toFixed(3)}` })), h('small', {}, when(x.d, { month: 'short', year: '2-digit' }))))), h('p', {}, told));
      }
      async function like(mine) {
        if (t[0] === '^') { peers.hidden = true; return; } // an index has no similar stocks
        try {
          const l = await similar(t); if (!l.length) throw new Error('none');
          const got = await S.many(l, 30000); if (!alive || mine !== seq) return;
          card(peers, 'Similar stocks', ...l.filter(x => got[x]).map(x => { const o = got[x], v = S.change(o.price, o.prev); return h('button', { type: 'button', class: 'sf-peer', title: `Open ${x}`, onclick: () => visit(x) }, h('strong', {}, x), S.spark(o.line, v >= 0), h('b', {}, S.usd(x, o.price)), S.pct(v)); }), h('p', { class: 'sf-small' }, 'Picked by Yahoo. Click one to open it.'));
        } catch { if (alive && mine === seq) peers.hidden = true; }
      }
      // a stock that was not on the card: it gets a button, so the way back is one click
      function visit(x) { if (![...chips.children].some(b => b.dataset.t === x)) { if (!chips.children.length) chips.append(chip(t)); chips.append(chip(x)); } pick(x); }
      async function against(mine, bars) {
        const other = t === 'SPY' ? 'QQQ' : 'SPY', back = (l, d) => { const i = l.findLastIndex(b => S.ny(b.t).d <= d); return i >= 0 ? l[i].c : NaN; };
        try {
          const o = (await years(other, 5 * MIN)).bars; if (!alive || mine !== seq) return;
          const end = S.ny(bars.at(-1).t).d, ago = (n) => { const x = new Date(end + 'T12:00:00Z'); if (n < 0) x.setUTCDate(x.getUTCDate() + n); else { const dd = x.getUTCDate(); x.setUTCMonth(x.getUTCMonth() - n); if (x.getUTCDate() !== dd) x.setUTCDate(0); } return x.toISOString().slice(0, 10); };
          card(bench, `Against the market (${other})`, ...[['1 week', -7], ['1 month', 1], ['3 months', 3], ['1 year', 12]].map(([k, n]) => { const d = ago(n), m = S.change(back(o, end), back(o, d)); return line(k, signed(S.change(bars.at(-1).c, back(bars, d))), ' ', h('small', {}, `${other} ${Number.isFinite(m) ? (m < 0 ? '−' : '+') + one(m) : '—'}`)); }));
        } catch (e) { if (alive && mine === seq) card(bench, 'Against the market', h('p', { class: 'bf-muted' }, S.say(e))); }
      }
      async function stories(mine) {
        try {
          const l = (await search(t)).news; if (!alive || mine !== seq) return;
          const own = l.filter(n => n.about.includes(t)), age = (at) => { const m = Math.max(1, Math.round((Date.now() - at) / MIN)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`; };
          const some = (own.length ? own : l).slice(0, 4);
          card(heads, 'Headlines', ...(some.length ? some.map(n => h('a', { class: 'sf-line', href: n.link, title: n.title, target: '_blank', rel: 'noopener noreferrer' }, h('span', {}, n.title), h('small', {}, n.from, n.from ? ', ' : '', age(n.at)))) : [h('p', { class: 'bf-muted' }, 'Nothing new about this one.')]));
        } catch (e) { if (alive && mine === seq) card(heads, 'Headlines', h('p', { class: 'bf-muted' }, 'Yahoo has no headlines right now.')); }
      }
      const all = [...new Set([...others, t])]; if (all.length > 1) chips.append(...all.map(chip));
      const seen = () => { if (!document.hidden) tick(); };
      document.addEventListener('visibilitychange', seen); press(); turn(); pick(t);
      return { destroy() { alive = false; clearTimeout(timer); g.destroy(); document.removeEventListener('visibilitychange', seen); } };
    } });
  }
  return { open, facts, gaps, pull };
})();
window.StockFull = StockFull;
