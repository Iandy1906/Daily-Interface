// The prompt orb: press it, say what you need in plain words, and get back a prompt an AI understands well.
// The recording becomes text at /hear, the text a prompt at /think (server/worker.js, needs the sync code: Sync.post).
// The orb: three bands of light inside glass. They ripple with the voice and wind up tight while the prompt is written.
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
  // Modeled and rendered in Blender (scripts/orb-blender.py): three bands of silk turning inside a glass ball. img/orb-silk.webp holds the 64 moments
  // of the turn, one band per color channel, so the bands take the colors of the chosen look. img/orb-glass.webp is the glass around them.
  // The drawing below mixes neighboring moments, bends them like a lens, ripples with the voice and winds up while the prompt is written
  const still = matchMedia('(prefers-reduced-motion: reduce)'), BIG = 1.36; // the canvas is this much larger than the ball, for the light around it
  const VS = '#version 300 es\nin vec2 a;out vec2 v;void main(){v=a;gl_Position=vec4(a,0,1);}';
  const FS = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D silk,glass;uniform float f,time,loud,wind,done,px;uniform vec3 c1,c2,c3;
const float R=.924;
float band(vec2 p,int i,float lod){p=clamp(p,-.985,.985)*vec2(.5,-.5)+.5;float k=mod(f,64.),n=floor(k);vec2 a=vec2(mod(n,8.),floor(n/8.)),m=vec2(mod(n+1.,8.),floor(mod(n+1.,64.)/8.));
  return mix(textureLod(silk,(a+p)/8.,lod)[i],textureLod(silk,(m+p)/8.,lod)[i],k-n);}
vec2 turn(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(p.x*c-p.y*s,p.x*s+p.y*c);}
void main(){
  vec2 q=v*${BIG}*R;float r=length(q)/R,ang=atan(q.y,q.x);
  vec2 s=q*(.9+.13*r*r*r);                                                    // lens
  s*=1.-loud*(.10+.075*sin(r*10.-time*9.+sin(ang*3.)*1.3));                   // voice: swells, with rings running outward
  s=turn(s,wind*(1.-smoothstep(0.,1.,r))*2.4);                                // thinking: wound tighter toward the middle
  vec2 p1=turn(s,loud*.22+time*.05),p2=turn(s,-loud*.26-time*.04)*(1.+wind*.12),p3=turn(s,loud*.12)*(1.-loud*.06);
  float lod=max(0.,log2(448./px));
  vec3 b=vec3(band(p1,0,lod),band(p2,1,lod),band(p3,2,lod)),g=vec3(band(p1,0,4.6),band(p2,1,4.6),band(p3,2,4.6));
  b=b*b*(1.25+loud*1.3+wind*.7+done*.9);g=g*g*(.5+loud*1.6+wind*.9+done*1.5);
  vec3 l=c1*b.r+c2*b.g+c3*b.b+(c1*g.r+c2*g.g+c3*g.b)*.9;
  l+=vec3(1)*pow(max(0.,b.r+b.g+b.b-.9),1.5)*.22;                            // crossings burn toward white
  l+=mix(c2,vec3(1),.5)*exp(-r*r*(26.-loud*12.))*(.05+loud*.6+wind*.5+done*.45); // the spark in the middle
  float edge=1./(px*.5*R),in_=1.-smoothstep(1.-edge*1.5,1.,r);
  vec3 w=texture(glass,q*vec2(.5,-.5)/1.05+.5).rgb;float y=dot(w,vec3(.3,.55,.15))*mix(.5,1.,smoothstep(-.75,-.1,q.y));y*=mix(1.,smoothstep(.26,.68,q.y)*1.35,1.-smoothstep(.2,.3,length(q-vec2(-.27,.467))));
  vec3 tint=mix(c3,c2,smoothstep(-.7,.7,q.y*.7+q.x*.5));
  vec3 shell=y*mix(mix(tint,c1,smoothstep(.2,-.9,q.y)*.6),vec3(1),smoothstep(.1,.85,y)*.75)*1.15;
  float rim=pow(smoothstep(.8,1.,r),3.);shell+=tint*rim*(.3+loud*.6+.6*wind*pow(.5+.5*cos(ang-time*3.2),6.)+done*.4);
  float m=dot(l,vec3(.3,.5,.2));l=max(vec3(0),mix(vec3(m),l,1.22));l=1.-exp(-l*1.35);l=pow(l,vec3(.62));
  vec3 col=vec3(.008,.018,.05)*(1.2-r)+l*(1.-rim*.35);col=1.-(1.-clamp(col,0.,1.))*(1.-clamp(shell,0.,1.));
  float far=max(0.,r-1.),halo=exp(-far*(9.-loud*4.))*(.3+loud*.45+wind*.2+done*.35)*(1.-smoothstep(.2,.35,far));
  float al=mix(.93,1.,max(col.r,max(col.g,col.b)));
  o=vec4(col*in_+mix(c1,tint,.6)*halo*(1.-in_),mix(halo*.55,al,in_));
}`;
  let files = null; // both pictures, fetched once for all cards; the big one in strips, so handing it to the graphics chip never holds up the page
  const picture = async (n) => createImageBitmap(await (await fetch(`img/orb-${n}.webp`)).blob(), { colorSpaceConversion: 'none' });
  const pictures = () => files ??= (async () => {
    const [silk, glass] = await Promise.all([picture('silk'), picture('glass')]), strips = [], hi = silk.height / 16;
    for (let i = 0; i < 16; i++) strips.push(await createImageBitmap(silk, 0, i * hi, silk.width, hi));
    silk.close();
    return [strips, [glass]];
  })().catch((e) => { files = null; throw e; });
  const rgb = (css) => { const m = /^#(..)(..)(..)$/.exec(css.trim()); return m ? m.slice(1).map(x => (parseInt(x, 16) / 255) ** 2) : [.3, .6, 1]; };

  function glassOrb(canvas, level) {
    const ball = canvas.closest('.orb-ball'), GOAL = { think: 1 }, SPEED = { idle: 6, listen: 11, think: 30, done: 8 };
    let gl = null, ready = false, at = {}, mode = 'idle', alive = true, raf = 0, last = 0, loud = 0, wind = 0, done = 0, pace = 6, f = Math.random() * 64, time = 0, ink = null, inkAt = -1e9, size = 0;
    const stop = () => { cancelAnimationFrame(raf); raf = 0; ready = false; ball.classList.remove('live'); }; // the still picture shows instead
    canvas.addEventListener('webglcontextlost', stop);
    async function start() {
      const sets = await pictures(), turn = () => new Promise(r => setTimeout(r, 16));
      if (!alive) return;
      gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
      if (!gl) return;
      const prog = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('[orb]', gl.getProgramInfoLog(prog) || gl.getAttachedShaders(prog).map(s => gl.getShaderInfoLog(s)).join('\n')); gl = null; return; }
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      for (const n of ['silk', 'glass', 'f', 'time', 'loud', 'wind', 'done', 'px', 'c1', 'c2', 'c3']) at[n] = gl.getUniformLocation(prog, n);
      for (const [i, strips] of sets.entries()) {
        const { width: w, height: hi } = strips[0], all = hi * strips.length, tex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, all))) + 1, gl.RGBA8, w, all);
        for (const [k, img] of strips.entries()) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, k * hi, gl.RGBA, gl.UNSIGNED_BYTE, img); await turn(); if (!alive) return; }
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
      }
      gl.uniform1i(at.silk, 0); gl.uniform1i(at.glass, 1);
      ready = true; next();
    }
    function draw(now) {
      raf = 0;
      if (!alive || !ready) return;
      const gap = now - last, calm = mode === 'idle' && loud < .01 && wind < .01;
      if (gap < (calm ? 30 : 14)) return next();
      last = now;
      const dt = Math.min(.1, gap / 1000), w = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio || 1));
      if (!w) return next();
      if (size !== w) { canvas.width = canvas.height = size = w; gl.viewport(0, 0, w, w); }
      if (now - inkAt > 1500) { inkAt = now; const s = getComputedStyle(canvas); ink = [1, 2, 3].map(i => rgb(s.getPropertyValue(`--c${i}`))); }
      const hear = mode === 'listen' ? level() : 0;
      loud += (hear - loud) * Math.min(1, dt * (hear > loud ? 16 : 6)); wind += ((GOAL[mode] || 0) - wind) * Math.min(1, dt * 1.8);
      done += ((mode === 'done' ? 1 : 0) - done) * Math.min(1, dt * 3); pace += (SPEED[mode] + loud * 16 - pace) * Math.min(1, dt * 3);
      if (!still.matches) { f = (f + dt * pace) % 64; time += dt; }
      gl.uniform1f(at.f, f); gl.uniform1f(at.time, time); gl.uniform1f(at.loud, loud); gl.uniform1f(at.wind, still.matches ? 0 : wind); gl.uniform1f(at.done, done); gl.uniform1f(at.px, w / BIG);
      ink.forEach((c, i) => gl.uniform3fv(at['c' + (i + 1)], c));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      ball.classList.add('live'); ball.style.setProperty('--loud', loud.toFixed(3));
      next();
    }
    // with reduced motion it only moves while listening
    const next = () => { if (alive && ready && !raf && !(still.matches && last && mode !== 'listen' && loud < .01)) raf = requestAnimationFrame(draw); };
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200)); // the rest of the new tab comes first
    idle(() => { if (alive) start().catch((e) => console.warn('[orb]', e)); }, { timeout: 1500 });
    const ro = new ResizeObserver(() => { if (still.matches) { last = 0; next(); } }); ro.observe(canvas);
    return { set(m) { mode = m; if (still.matches) last = 0; next(); }, destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } };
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
      const ball = h('button', { type: 'button', class: 'orb-ball' }, canvas);
      const root = h('div', { class: 'w-orb', translate: 'no' }, ball, say, foot);
      body.append(root);
      const art = glassOrb(canvas, () => rec?.level() || 0);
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
