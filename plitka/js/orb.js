// The prompt orb: press it, say what you need in plain words, and get back a prompt an AI understands well.
// The recording becomes text at /hear, the text a prompt at /think (server/worker.js, needs the sync code: Sync.post).
// The orb: scattered sparks are loose thoughts. They ripple with the voice, and fall into three neat orbits while the prompt is written.
(() => {
  const RATE = 16000, LONGEST = 90; // seconds of speech
  const MIC = '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/></svg>';
  const fail = (text, extra) => Object.assign(new Error(text), { say: text, ...extra });

  // ---------- microphone ----------
  let mic = null; // one recording at a time: { stop() → base64 WAV, cancel(), level() }
  async function listen(onLimit) {
    mic?.cancel();
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw fail('This browser cannot record. Type it instead.');
    const ac = new AudioContext(); // made inside the press, or an iPhone keeps it silent
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) {
      ac.close();
      throw e.name === 'NotFoundError' ? fail('No microphone found. Type it instead.') : fail('The microphone is blocked. Allow it for this page, or type instead.', { blocked: true });
    }
    ac.resume?.();
    const meter = ac.createAnalyser(), data = new Float32Array(1024), parts = [], rec = new MediaRecorder(stream);
    meter.fftSize = 1024; ac.createMediaStreamSource(stream).connect(meter);
    let peak = 0, over = false;
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.start();
    const limit = setTimeout(() => onLimit(), LONGEST * 1000);
    const end = () => { over = true; clearTimeout(limit); for (const t of stream.getTracks()) t.stop(); if (mic === me) mic = null; };
    const me = {
      at: Date.now(),
      level() { if (over) return 0; meter.getFloatTimeDomainData(data); let s = 0; for (const v of data) s += v * v; const l = Math.min(1, Math.sqrt(s / data.length) * 7); peak = Math.max(peak, l); return l; },
      cancel() { if (over) return; rec.ondataavailable = null; if (rec.state !== 'inactive') rec.stop(); end(); ac.close(); },
      async stop() {
        if (over) throw fail('');
        me.level();
        const done = new Promise(r => { rec.onstop = r; });
        rec.stop(); await done; end();
        try {
          if (Date.now() - me.at < 700) throw fail('That was too quick. Tap, talk, then tap again.');
          if (peak < .02) throw fail('I did not hear anything. Check the microphone, or type it.');
          return await wav(await ac.decodeAudioData(await new Blob(parts, { type: rec.mimeType }).arrayBuffer()).catch(() => { throw fail('The recording did not work. Try again, or type it.'); }));
        } finally { ac.close(); }
      },
    };
    return mic = me;
  }
  // phones and browsers record in different formats; a plain 16 kHz WAV is understood everywhere
  async function wav(audio) {
    const n = Math.min(Math.ceil(audio.duration * RATE), (LONGEST + 2) * RATE), off = new OfflineAudioContext(1, n, RATE), src = off.createBufferSource();
    src.buffer = audio; src.connect(off.destination); src.start();
    const pcm = (await off.startRendering()).getChannelData(0), buf = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(buf);
    const text = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
    text(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
    return new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.readAsDataURL(new Blob([buf])); });
  }

  // ---------- the two requests ----------
  async function post(path, body, type) {
    let r;
    try { r = await Sync.post(path, body, type); } catch { throw fail('No connection. Your words are kept: try again in a moment.'); }
    const out = await r.json().catch(() => null);
    if (r.ok && out) return out;
    const at = new Date(); at.setUTCHours(24, 0, 0, 0);
    throw fail(out?.error === 'spent' ? `Today’s free AI is used up. It starts again at ${at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`
      : out?.error === 'code' ? 'Connect this device first: the orb uses your sync code.' : out?.error === 'long' ? 'That is too long. Say it in a shorter way.'
      : !out ? 'The orb is not online yet. Publish the newest version first.' : 'The AI did not answer. Try again.');
  }
  const hear = async (audio) => { const { text } = await post('/hear', audio, 'text/plain'); if (!/[a-z0-9]{2}/i.test(text)) throw fail('I could not make out any words. Try again, a little closer.'); return text; };
  const think = async (ask) => (await post('/think', JSON.stringify(ask), 'application/json')).prompt;

  // ---------- the orb ----------
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  function sparks(canvas, level) {
    const N = 84, g = canvas.getContext('2d'), golden = Math.PI * (3 - Math.sqrt(5));
    const dots = Array.from({ length: N }, (_, i) => {
      const y = 1 - (i + .5) / N * 2, r = Math.sqrt(1 - y * y), a = i * golden, far = .35 + .6 * ((i * .7549) % 1), o = i % 3, t = Math.floor(i / 3) / (N / 3) * Math.PI * 2;
      // loose place, place on one of three orbits, color, a beat of its own
      const tilt = [[1, 0, 0, 0, .34, .94], [.5, .87, 0, -.81, .47, .34], [.5, -.87, 0, .81, .47, .34]][o], c = Math.cos(t), s = Math.sin(t);
      return { a: [Math.cos(a) * r * far, y * far, Math.sin(a) * r * far], b: [(c * tilt[0] + s * tilt[3]) * .86, (c * tilt[1] + s * tilt[4]) * .86, (c * tilt[2] + s * tilt[5]) * .86], o, k: i * 1.7 };
    });
    let order = 0, loud = 0, turn = 0, last = 0, raf = 0, size = 0, ink = [], inkAt = 0, mode = 'idle', alive = true;
    const GOAL = { idle: 0, listen: 0, think: 1, done: 1 }, SPIN = { idle: .12, listen: .3, think: 1.5, done: .22 };
    function draw(now) {
      raf = 0;
      if (!alive) return;
      const gap = now - last;
      if (gap < (mode === 'idle' || mode === 'done' ? 48 : 24) && !still.matches) return next();
      last = now;
      const dt = Math.min(.1, gap / 1000), px = canvas.clientWidth, dpr = Math.min(2, devicePixelRatio || 1);
      if (!px) return next();
      if (size !== px * dpr) canvas.width = canvas.height = size = px * dpr;
      if (now - inkAt > 1500 || !ink.length) { inkAt = now; const s = getComputedStyle(canvas); ink = [1, 2, 3].map(i => s.getPropertyValue(`--c${i}`).trim() || '#8fc1ff'); }
      order = still.matches ? GOAL[mode] : order + (GOAL[mode] - order) * Math.min(1, dt * 2.6);
      loud += ((mode === 'listen' ? level() : 0) - loud) * Math.min(1, dt * 12);
      if (!still.matches) turn += dt * SPIN[mode];
      const R = size * .4, mid = size / 2, cy = Math.cos(turn), sy = Math.sin(turn), ease = order * order * (3 - 2 * order), t = now / 1000;
      g.clearRect(0, 0, size, size);
      const at = dots.map((d) => {
        const w = still.matches ? 0 : (1 - ease) * .05, out = 1 + loud * (.28 + .3 * Math.sin(d.k + t * 9)) * (1 - ease);
        const [x, y, z] = d.a.map((v, i) => (v + (d.b[i] - v) * ease) * out + Math.sin(t * (.6 + i * .13) + d.k) * w);
        const X = x * cy + z * sy, Z = z * cy - x * sy, near = 1 / (1.9 - Z * .6) * 1.9;
        return { x: mid + X * R * near, y: mid + y * R * near, z: Z, d };
      });
      // threads: between neighbors while loose, along the orbit once in order
      g.lineWidth = Math.max(1, size / 420);
      const reach = R * (.36 + loud * .16);
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
        const a = at[i], b = at[j], q = Math.hypot(a.x - b.x, a.y - b.y), mate = a.d.o === b.d.o && (j - i === 3 || j - i > N - 4);
        const v = (q < reach ? (1 - q / reach) * .5 * (1 - ease) : 0) + (mate ? .6 * ease : 0);
        if (v < .03) continue;
        g.globalAlpha = v * (.55 + .45 * (a.z + 1) / 2); g.strokeStyle = ink[a.d.o]; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
      for (const p of at) {
        const f = (p.z + 1) / 2, r = size * (.0055 + .0075 * f) * (1 + loud * .9);
        g.fillStyle = ink[p.d.o]; g.globalAlpha = .16 + .2 * f; g.beginPath(); g.arc(p.x, p.y, r * 2.6, 0, 7); g.fill();
        g.globalAlpha = .45 + .55 * f; g.fillStyle = f > .6 ? '#fff' : ink[p.d.o]; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
      canvas.closest('.orb-ball').style.setProperty('--loud', loud.toFixed(3));
      next();
    }
    const next = () => { if (alive && !raf && !(still.matches && last && mode !== 'listen')) raf = requestAnimationFrame(draw); };
    next();
    const ro = new ResizeObserver(() => { if (still.matches) { last = 0; next(); } }); ro.observe(canvas);
    return { set(m) { mode = m; if (still.matches) last = 0; next(); }, destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); } };
  }

  // ---------- the window with the prompt ----------
  const btn = (text, onclick, cls = '') => h('button', { type: 'button', class: 'pill ' + cls, onclick }, text);
  let shut = null;
  // item: { said, prompt } or nothing (then it asks for typed words). keep(item) saves it in the card
  function open(item, keep) {
    shut?.();
    const box = h('div', { class: 'modal orb-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Prompt', translate: 'no' }), back = h('div', { class: 'modal-backdrop open' }, box), from = document.activeElement;
    let rec = null, tick = 0, gone = false, work = 0;
    const close = shut = () => { if (gone) return; gone = true; shut = null; clearInterval(tick); rec?.cancel(); back.remove(); window.removeEventListener('keydown', key, true); from?.focus?.({ preventScroll: true }); };
    const key = (e) => { if (e.key !== 'Escape') return; e.stopImmediatePropagation(); if (e.target.matches?.('.orb-fill')) return e.target.replaceWith(blank(e.target.dataset.name)); close(); };
    const note = h('p', { class: 'orb-note', role: 'status' });
    const wait = (on, text = '') => { box.classList.toggle('busy', on); note.textContent = text; for (const b of box.querySelectorAll('[data-go]')) b.disabled = on; };

    const blank = (name) => h('button', { type: 'button', class: 'orb-blank', 'data-name': name, title: 'Fill this in', onclick: (e) => {
      const i = h('input', { type: 'text', class: 'orb-fill', 'data-name': name, placeholder: name, 'aria-label': name, autocomplete: 'off', size: Math.max(8, Math.min(34, name.length)) });
      const done = () => { if (!i.isConnected) return; const v = i.value.trim(); if (!v) return i.replaceWith(blank(name)); item.prompt = item.prompt.split(`[${name}]`).join(v); keep(item); paint(); };
      i.addEventListener('keydown', (x) => { if (x.key === 'Enter') { x.preventDefault(); done(); } });
      i.addEventListener('blur', () => setTimeout(done)); // after a press on another button has landed
      e.currentTarget.replaceWith(i); i.focus();
    } }, `[${name}]`);
    const pretty = (text) => text.split(/(<\/?[a-z][a-z_]*>|\[[^\[\]\n]{2,90}\])/g).filter(Boolean).map(p => /^<\/?[a-z]/.test(p) ? h('span', { class: 'orb-tag' }, p) : /^\[.+\]$/.test(p) ? blank(p.slice(1, -1)) : p);

    // a round microphone button that puts what it hears into a field
    function voice(field, label) {
      const b = h('button', { type: 'button', class: 'orb-mic', 'aria-label': label, title: label, html: MIC, 'data-go': '', onclick: async () => {
        try {
          if (rec) {
            const r = rec; rec = null; clearInterval(tick); b.classList.remove('on'); wait(true, 'Turning your words into text…');
            const text = await hear(await r.stop());
            if (gone) return;
            wait(false); field.value = (field.value.trim() + ' ' + text).trim(); field.focus();
            return;
          }
          rec = await listen(() => { if (rec) b.click(); });
          if (gone) return rec.cancel();
          b.classList.add('on'); note.textContent = 'Listening. Press the microphone again when you’re done.';
          tick = setInterval(() => b.style.setProperty('--loud', rec?.level() || 0), 80);
        } catch (e) { rec = null; clearInterval(tick); b.classList.remove('on'); if (!gone) wait(false, e.say ?? 'That did not work. Try again.'); }
      } });
      return b;
    }
    async function write(ask, next) {
      const mine = ++work;
      wait(true, ask.change ? 'Changing your prompt…' : 'Writing your prompt…');
      try {
        const prompt = await think(ask);
        if (gone || mine !== work) return;
        item = { said: ask.said, prompt }; keep(item, next); wait(false); paint();
      } catch (e) { if (!gone) wait(false, e.say ?? 'That did not work. Try again.'); }
    }
    function typing(start = '') {
      const field = h('textarea', { class: 'orb-text', rows: 5, placeholder: 'Say it like you would to a friend. It can be messy.', 'aria-label': 'What you need', maxlength: 8000 }); field.value = start;
      const go = () => { const said = field.value.trim(); if (said) write({ said }, true); else note.textContent = 'Type a few words first.'; };
      field.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(); } });
      note.textContent = '';
      box.replaceChildren(h('h3', {}, 'What do you need?'), h('div', { class: 'orb-row' }, field, voice(field, 'Talk instead')), note,
        h('div', { class: 'modal-actions' }, btn('Cancel', close), h('button', { type: 'button', class: 'pill pill-accent', 'data-go': '', onclick: go }, 'Write my prompt')));
      field.focus();
    }
    function paint() {
      const copy = btn('Copy prompt', async () => {
        try { await navigator.clipboard.writeText(item.prompt); copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy prompt'; }, 1800); } catch { note.textContent = 'Could not copy. Select the text and copy it by hand.'; }
      }, 'pill-accent');
      const field = h('input', { type: 'text', class: 'orb-line', placeholder: 'Change something: shorter, for my boss…', 'aria-label': 'What to change', autocomplete: 'off', enterkeyhint: 'send', maxlength: 2000 });
      const blanks = new Set([...item.prompt.matchAll(/\[([^\[\]\n]{2,90})\]/g)].map(m => m[1])).size;
      note.textContent = blanks ? `${blanks === 1 ? 'One blank needs' : `${blanks} blanks need`} you: tap the highlighted text to fill it in.` : '';
      box.replaceChildren(h('h3', {}, 'Your prompt'),
        h('p', { class: 'orb-said' }, h('span', {}, `You said: “${item.said}”`), h('button', { type: 'button', class: 'orb-link', onclick: () => typing(item.said) }, 'Edit')),
        h('div', { class: 'orb-prompt', tabindex: '0' }, pretty(item.prompt)), note,
        h('form', { class: 'orb-row', onsubmit: (e) => { e.preventDefault(); const change = field.value.trim(); if (change) write({ said: item.said, prompt: item.prompt, change }); } }, field, voice(field, 'Say what to change'), h('button', { type: 'submit', class: 'pill', 'data-go': '' }, 'Change')),
        h('div', { class: 'modal-actions' }, btn('Close', close), copy));
      copy.focus({ preventScroll: true });
    }
    back.addEventListener('mousedown', (e) => { if (e.target === back && !rec && !box.classList.contains('busy')) close(); });
    window.addEventListener('keydown', key, true);
    document.body.append(back);
    if (item?.prompt) paint(); else typing(item?.said);
  }

  // ---------- the card ----------
  Widgets.orb = {
    title: 'Prompt orb',
    size: { w: 6, h: 6 }, min: { w: 3, h: 3 },
    defaults: { glass: true, past: [] },
    settings: [GLASS_SETTING],
    render(body, data, ctx) {
      data.past = (Array.isArray(data.past) ? data.past : []).filter(x => typeof x?.said === 'string' && typeof x.prompt === 'string').slice(0, 8);
      let rec = null, state = 'idle', alive = true, tick = 0, kept = null;
      const say = h('p', { class: 'orb-say', role: 'status' }), canvas = h('canvas', { 'aria-hidden': 'true' }), foot = h('div', { class: 'orb-foot' });
      const ball = h('button', { type: 'button', class: 'orb-ball' }, h('span', { class: 'orb-ring' }), h('span', { class: 'orb-ring two' }), h('span', { class: 'orb-glass' }, canvas));
      const root = h('div', { class: 'w-orb', translate: 'no' }, ball, say, foot);
      body.append(root);
      const art = sparks(canvas, () => rec?.level() || 0);
      // a changed prompt takes the place of the one before it; a new one goes on top
      const keep = (item, fresh) => { if (fresh || !kept) data.past.unshift(item); else data.past[Math.max(0, data.past.indexOf(kept))] = item; kept = item; data.past.length = Math.min(8, data.past.length); ctx.save(); if (alive) links(); };
      const show = (item) => { kept = item; open({ ...item }, keep); };
      const type = (said) => { kept = null; open(said ? { said } : null, keep); };
      function links(extra) {
        foot.replaceChildren(...(extra ? [extra] : []), h('button', { type: 'button', class: 'orb-link', onclick: () => needCode() || type() }, 'Type instead'), ...(data.past.length ? [h('button', { type: 'button', class: 'orb-link', onclick: () => show(data.past[0]) }, 'Last prompt')] : []));
      }
      function set(s, text) { state = s; root.dataset.state = s; art.set(s); say.textContent = text; ball.setAttribute('aria-label', s === 'listen' ? 'Done talking' : 'Talk to the prompt orb'); ball.disabled = s === 'think'; }
      const rest = (text = 'Tap and say what you need') => set('idle', text);
      function needCode() {
        if (Sync.on) return false;
        rest('Connect your phone and Mac first. The orb uses the same code.');
        links(h('button', { type: 'button', class: 'orb-link strong', onclick: () => ctx.connect ? ctx.connect() : Sync.open() }, 'Connect'));
        return true;
      }
      const clock = () => { const s = Math.floor((Date.now() - rec.at) / 1000); say.textContent = `Listening ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}. Tap when you’re done`; };
      async function press() {
        if (state === 'think') return;
        let said = '';
        try {
          if (!rec) {
            if (needCode()) return;
            links(); set('think', 'Opening the microphone…');
            const r = await listen(() => { if (rec) press(); });
            if (!alive) return r.cancel();
            rec = r; set('listen', ''); clock(); tick = setInterval(clock, 500);
            return;
          }
          const r = rec; rec = null; clearInterval(tick);
          set('think', 'Turning your words into text…');
          said = await hear(await r.stop());
          if (!alive) return;
          say.textContent = 'Writing your prompt…';
          const item = { said, prompt: await think({ said }) };
          kept = null; keep(item, true);
          if (!alive) return;
          set('done', 'Your prompt is ready'); setTimeout(() => { if (alive && state === 'done') rest(); }, 6000);
          show(item);
        } catch (e) {
          rec = null; clearInterval(tick);
          if (!alive) return;
          rest(e.say || 'That did not work. Try again.');
          if (said) links(h('button', { type: 'button', class: 'orb-link strong', onclick: () => type(said) }, 'See your words'));
          // Chrome sometimes never asks on the new tab page itself; the same page as an ordinary tab does ask
          else if (e.blocked && Store.hasChrome && chrome.tabs?.create) links(h('button', { type: 'button', class: 'orb-link strong', onclick: () => chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html') }) }, 'Open as a tab to allow it'));
        }
      }
      ball.addEventListener('click', press);
      ctx.menu(() => [['Type instead', () => needCode() || type()], ...(rec ? [['Stop without writing', () => { rec?.cancel(); rec = null; clearInterval(tick); rest(); }]] : []),
        ...(data.past.length ? [null, ...data.past.map(p => [p.said.length > 42 ? p.said.slice(0, 40).trimEnd() + '…' : p.said, () => show(p)]), null, ['Forget these prompts', () => { const was = data.past; data.past = []; ctx.save(); links(); ctx.toast('Prompts forgotten', 'Вернуть', () => { data.past = was; ctx.save(); if (alive) links(); }); }, 'danger']] : [])]);
      links(); rest();
      return { destroy() { alive = false; clearInterval(tick); rec?.cancel(); art.destroy(); } };
    },
  };
  Object.assign(Widgets.orb, { group: 'work', desc: 'Say it in plain words, get a strong AI prompt', icon: WI(`<circle cx="12" cy="12" r="8.500" ${F}/><circle cx="12" cy="12" r="8.500"/><ellipse cx="12" cy="12" rx="8.500" ry="3.200" transform="rotate(-28 12 12)"/><circle cx="12" cy="12" r="1.600" fill="currentColor"/>`) });
})();
