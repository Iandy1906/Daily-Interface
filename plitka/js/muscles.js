// The "Workouts" card (type `muscles`): a 3D body to click. Sore muscles glow warm, trained ones in the palette's color. Used by the hub, its full screen and the phone.
// data.items is one list, so syncing stays simple: a workout is { id, day, name, m: [muscles] }, a sore mark is { id: 'sore-chest', day, lv: 1..3 }.
// Sets, weights and ranks: strength.js. The body: plitka/img/body.bin, made by scripts/body (BodyParts3D, CC BY 4.0; one half, mirrored here). Styles: css/muscles.css.
const Muscles = (() => {
  // in the order of the model. back: seen from behind
  const LIST = [['chest', 'Chest'], ['shoulders', 'Shoulders'], ['rear-delts', 'Rear shoulders', 1], ['biceps', 'Biceps'], ['triceps', 'Triceps', 1], ['forearms', 'Forearms'], ['traps', 'Traps', 1], ['upper-back', 'Upper back', 1], ['lats', 'Lats', 1], ['lower-back', 'Lower back', 1],
    ['abs', 'Abs'], ['obliques', 'Obliques'], ['glutes', 'Glutes', 1], ['quads', 'Quads'], ['hamstrings', 'Hamstrings', 1], ['inner-thighs', 'Inner thighs'], ['calves', 'Calves', 1], ['shins', 'Shins'], ['neck', 'Neck']].map(([id, name, back]) => ({ id, name, back: !!back }));
  const AT = Object.fromEntries(LIST.map((m, i) => [m.id, i])), ALL = LIST.map(m => m.id);
  const PLANS = [
    ['Push', ['chest', 'shoulders', 'triceps']], ['Pull', ['lats', 'upper-back', 'rear-delts', 'traps', 'biceps', 'forearms']], ['Legs', ['quads', 'hamstrings', 'glutes', 'calves', 'inner-thighs']],
    ['Core', ['abs', 'obliques', 'lower-back']], ['Upper body', ['chest', 'shoulders', 'rear-delts', 'biceps', 'triceps', 'lats', 'upper-back', 'traps']], ['Full body', ALL.filter(m => !['neck', 'shins', 'forearms'].includes(m))], ['Run', ['quads', 'hamstrings', 'glutes', 'calves', 'shins']],
  ];
  const LEVELS = ['Fine', 'A bit', 'Sore', 'Very'], SAY = ['', 'a bit sore', 'sore', 'very sore'], HEAT = [null, '#ffd24a', '#ff7a1f', '#ff2436'];
  const KEEP = 1100, EVENT = 'torii:muscles', BIN = 'img/body.bin';
  const hex = (c) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
  // trained muscles take the palette's first cool color: in a warm palette they would look sore
  const cool = (c) => { const [r, g, b] = hex(c), hi = Math.max(r, g, b), d = hi - Math.min(r, g, b); if (d < .15) return false; const hue = 60 * (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4); return hue > 130 && hue < 265; };
  const noon = (n = 0) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
  const ago = (key) => Math.round((noon() - new Date(key + 'T12:00')) / 864e5);
  const when = (n) => n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
  const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

  // ---------- the lists ----------
  const isMark = (o) => o.id.startsWith('sore-'), isWork = (o) => !isMark(o) && o.id !== 'me';
  function tidy(data) {
    const old = dayKey(noon(KEEP)), seen = new Set();
    data.items = (Array.isArray(data.items) ? data.items : []).filter((o) => {
      if (!o || typeof o.id !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(o.day) || (o.day < old && o.id !== 'me') || seen.has(o.id)) return false;
      seen.add(o.id);
      if (isMark(o)) return o.id.slice(5) in AT && o.lv >= 1 && o.lv <= 3 && level(o) > 0;
      o.m = (Array.isArray(o.m) ? o.m : []).filter(m => m in AT); o.name = String(o.name || 'Workout');
      if (o.s) o.s = Strength.write(Strength.read(o.s)); if (!o.s) delete o.s;
      return true;
    });
  }
  // a mark stays as it is for a day, then drops one level a day, so nothing glows forever
  const level = (o) => Math.max(0, o.lv - Math.max(0, ago(o.day) - 1));
  const sore = (data, id) => { const o = data.items.find(x => x.id === 'sore-' + id); return o ? level(o) : 0; };
  const works = (data) => data.items.filter(isWork).reverse().sort((a, b) => b.day.localeCompare(a.day)); // newest first
  const trained = (data, id) => { const n = data.items.filter(o => isWork(o) && o.m.includes(id)).map(o => ago(o.day)); return n.length ? Math.max(0, Math.min(...n)) : null; }; // days since, or null
  function setSore(data, id, lv) {
    data.items = data.items.filter(o => o.id !== 'sore-' + id);
    if (lv) data.items.push({ id: 'sore-' + id, day: dayKey(), lv });
  }

  // ---------- the body ----------
  // the file: 4 numbers (points, corners, and how many of each belong to the muscles), points of 10 bytes, corners of 2
  let model = null;
  const load = () => model ??= fetch(BIN).then((r) => { if (!r.ok) throw new Error('no model'); return r.arrayBuffer(); }).then(unpack).catch((e) => { model = null; throw e; });
  function unpack(buf) {
    const v = new DataView(buf), [n, c, hn, hc] = [0, 4, 8, 12].map(i => v.getUint32(i, true)), P = new Int16Array((n + hn) * 3), E = new Uint8Array((n + hn) * 4), I = new Uint16Array(c + hc), F = new Float32Array((n + hn) * 3), src = new Uint16Array(buf.slice(16 + n * 10));
    for (let i = 0; i < n + hn; i++) {
      const at = 16 + (i < n ? i : i - n) * 10, x = v.getInt16(at, true);
      P[i * 3] = i < n ? x : -x; P[i * 3 + 1] = v.getInt16(at + 4, true); P[i * 3 + 2] = -v.getInt16(at + 2, true); // y up, the front towards the viewer
      for (let k = 0; k < 4; k++) E[i * 4 + k] = v.getUint8(at + 6 + k); // soft shadow, muscle (0: none), across, along
    }
    I.set(src);
    for (let i = 0; i < hc; i += 3) { I[c + i] = src[i] + n; I[c + i + 1] = src[i + 2] + n; I[c + i + 2] = src[i + 1] + n; }
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, d = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[d] - P[a], wy = P[d + 1] - P[a + 1], wz = P[d + 2] - P[a + 2];
      const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx;
      for (const e of [a, b, d]) { F[e] += x; F[e + 1] += y; F[e + 2] += z; }
    }
    const N = new Int8Array((n + hn) * 4);
    for (let i = 0; i < n + hn; i++) { const x = F[i * 3], y = F[i * 3 + 1], z = F[i * 3 + 2], l = 127 / (Math.hypot(x, y, z) || 1); N[i * 4] = x * l; N[i * 4 + 1] = y * l; N[i * 4 + 2] = z * l; }
    return { P, N, E, I };
  }
  const VS = `#version 300 es
layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec4 e;uniform mat3 M;uniform vec4 V;uniform float puff;uniform vec4 C[21];uniform vec2 S[21];out vec3 N;out vec3 T;out float Y;flat out int G;flat out vec4 K;flat out vec2 H;
void main(){vec3 q=p*2.04796875;Y=q.y;q+=normalize(n)*puff;q.y-=.9;q=M*q;N=M*n;G=int(e.y*255.+.5);K=C[G];H=S[G];T=vec3(e.z,e.w,e.x);float w=1.-q.z*.17;gl_Position=vec4(q.x*V.x+V.z*w,q.y*V.y+V.w*w,-q.z*.5,w);if(puff>0.&&H.x<.02)gl_Position=vec4(2,2,2,1);}`;
  const FS = `#version 300 es
precision highp float;in vec3 N;in vec3 T;in float Y;flat in int G;flat in vec4 K;flat in vec2 H;uniform vec3 a,b,g;uniform float time,puff,scan,theme;out vec4 o;
void main(){vec3 n=normalize(N);float f=max(n.z,0.),pulse=.5+.5*sin(time*2.6);
if(puff>0.){o=vec4(K.rgb*H.x*pow(f,1.6)*(.2+.1*pulse),0);return;}
vec3 L=normalize(vec3(-.45,.62,.72));float d=max(dot(n,L),0.),back=max(dot(n,normalize(vec3(.8,.1,-.2))),0.),s=pow(max(dot(n,normalize(L+vec3(0,0,1))),0.),30.),rim=pow(1.-f,3.),ao=T.z*T.z*.8+.2;
vec3 bone=mix(vec3(.80,.80,.78),g*2.+a*.25+.22,theme),rest=mix(vec3(.74,.47,.45),g*2.2+a*.26+.1,theme),c=G==0?bone:mix(rest,bone,T.x*.85);float k=K.a*(1.-T.x*.45);c=mix(c,K.rgb*.74,k*.9);if(G==20)c=mix(c,bone,.22);
c=c*(.24+.95*d+.16*f+.22*back*mix(vec3(1),b,.6))*ao+s*(.17+.1*T.x)*ao+b*rim*.5*ao;c+=K.rgb*k*H.x*(.1+.14*pulse)*ao;c+=(vec3(.24)+b*.08)*H.y;
float z=abs(Y-scan);c+=b*(smoothstep(.012,0.,z)*.55+smoothstep(.16,0.,z)*.12)*step(0.,scan);float m=max(c.r,max(c.g,c.b));if(m>1.)c=mix(c/m,vec3(1),min((m-1.)*.08,.3));o=vec4(c,1);}`;
  const PICK = `#version 300 es
precision mediump float;in vec3 T;flat in int G;out vec4 o;void main(){o=vec4(float(G)/255.,0,0,1);}`;

  // one canvas with a body (or two: front and back). state.paint(C, S) gives the colors
  function figure(canvas, data) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) return null;
    const later = gl.getExtension('KHR_parallel_shader_compile');
    const make = (fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); } gl.linkProgram(p); return p; };
    const main = make(FS), pick = make(PICK), U = new Map(), at = (p, k) => { const m = U.get(p) || U.set(p, {}).get(p); return m[k] ??= gl.getUniformLocation(p, k); };
    const C = new Float32Array(84), S = new Float32Array(42), dot = new Uint8Array(4);
    let fb = null, bad = false, built = false;
    function ready() {
      if (built || bad || gl.isContextLost()) return built && !gl.isContextLost();
      if (later && !(gl.getProgramParameter(main, later.COMPLETION_STATUS_KHR) && gl.getProgramParameter(pick, later.COMPLETION_STATUS_KHR))) return false;
      for (const p of [main, pick]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { bad = true; console.warn('[muscles]', gl.getProgramInfoLog(p)); return false; }
      const put = (i, d, size, type) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, type, true, size === 3 ? 0 : 4, 0); };
      put(0, data.P, 3, gl.SHORT); put(1, data.N, 4, gl.BYTE); put(2, data.E, 4, gl.UNSIGNED_BYTE);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.I, gl.STATIC_DRAW);
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 1, 1);
      fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0);
      return built = true;
    }
    function turn(p, yaw, pitch) {
      const s = Math.sin(yaw), c = Math.cos(yaw), x = Math.sin(pitch), y = Math.cos(pitch);
      gl.uniformMatrix3fv(at(p, 'M'), false, [c, x * s, -y * s, 0, y, x, s, -x * c, y * c]);
    }
    const all = () => gl.drawElements(gl.TRIANGLES, data.I.length, gl.UNSIGNED_SHORT, 0);
    return {
      ready, C, S, broken: () => bad || gl.isContextLost(),
      // views: [{ x, yaw }] with x in -1..1 and the size of a body in kx, ky
      draw(s, c) {
        gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(main);
        gl.uniform4fv(at(main, 'C'), C); gl.uniform2fv(at(main, 'S'), S); gl.uniform3fv(at(main, 'a'), c.a); gl.uniform3fv(at(main, 'b'), c.b); gl.uniform3fv(at(main, 'g'), c.g); gl.uniform1f(at(main, 'time'), s.time); gl.uniform1f(at(main, 'scan'), s.scan); gl.uniform1f(at(main, 'theme'), s.theme);
        const glow = S.some((v, i) => i % 2 === 0 && v > .02);
        for (const v of s.views) {
          gl.uniform4f(at(main, 'V'), s.kx, s.ky, v.x, s.y); turn(main, v.yaw, s.pitch); gl.uniform1f(at(main, 'puff'), 0); all();
          if (!glow) continue;
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
          for (const k of [.006, .014, .026]) { gl.uniform1f(at(main, 'puff'), k); all(); }
          gl.depthMask(true); gl.disable(gl.BLEND);
        }
      },
      // the muscle under a point of the canvas: only that one pixel is drawn
      under(s, x, y) {
        if (!ready()) return 0;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(-Math.round(x), -Math.round(canvas.height - y), canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(pick); gl.uniform1f(at(pick, 'puff'), 0);
        for (const v of s.views) { gl.uniform4f(at(pick, 'V'), s.kx, s.ky, v.x, s.y); turn(pick, v.yaw, s.pitch); all(); }
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        return dot[0] > LIST.length ? 0 : dot[0]; // bones, hands and the head are no muscle to click
      },
      end: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
    };
  }

  // ---------- the body with its buttons: the same on a card and on the full screen ----------
  // t: { data(), save(), toast(), motion(), big }
  function stage(t, picked) {
    const canvas = h('canvas', { 'aria-hidden': 'true' }), pop = h('div', { class: 'mu-pop', hidden: true }), tag = h('div', { class: 'mu-tag', hidden: true }), floors = [h('i', { class: 'mu-floor' }), h('i', { class: 'mu-floor' })];
    const flip = h('button', { type: 'button', class: 'mu-flip', title: 'Turn around', 'aria-label': 'Turn the body around', html: '<svg viewBox="0 0 24 24"><path d="M4 12a8 4 0 1 0 5-3.700"/><path d="M10.500 4.500L8.500 8.300l4 1.700"/></svg>', onclick: () => { s.to += Math.PI; wake(); } });
    const el = h('div', { class: 'mu-stage' }, ...floors, canvas, flip, tag, pop);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)'), still = () => reduced.matches || !t.motion();
    const s = { yaw: -.32, to: -.32, pitch: .03, views: [], kx: 1, ky: 1, y: 0, time: 0, scan: -1, zoom: 1, theme: 0 }, colors = { a: [0, 0, 0], b: [0, 0, 0], g: [0, 0, 0] };
    let fig = null, alive = true, raf = 0, last = 0, seen = 0, dirty = true, double = false, sel = -1, hot = 0, covered = false, rested = 0, from = 0, palette = '';
    const now = new Float32Array(21), shown = new Map(); // colors move softly to where they should be
    const wake = () => { dirty = true; rested = performance.now(); if (!raf && alive) raf = requestAnimationFrame(tick); };

    function paint() {
      const data = t.data(), pick = picked(), ranked = t.mode() === 'rank' && Strength.ranks(data).R;
      s.theme = data.skin === 'theme' ? 1 : 0;
      for (const [i, m] of LIST.entries()) {
        const lv = sore(data, m.id), n = trained(data, m.id), on = pick?.has(m.id);
        const q = ranked?.[m.id];
        shown.set(i + 1, ranked && !pick ? q ? { c: q.color, v: .92, glow: [0, 0, .12, .2, .4, .7][q.tier] } : { c: null, v: 0, glow: 0 } : pick ? { c: on ? 'b' : null, v: on ? .9 : 0, glow: on ? .7 : 0 } : lv ? { c: HEAT[lv], v: .72 + .09 * lv, glow: [0, .3, .6, 1][lv] } : n !== null && n < 3 ? { c: 'b', v: [1, .74, .46][n], glow: [.5, .25, .1][n] } : { c: null, v: 0, glow: 0 });
      }
      panel(); wake();
    }
    // the small window for the chosen muscle
    function panel() {
      const m = LIST[sel];
      pop.hidden = !m || !!picked();
      if (pop.hidden) return;
      const data = t.data(), lv = sore(data, m.id), n = trained(data, m.id);
      if (t.mode() === 'rank') return pop.replaceChildren(rankOf(data, m));
      pop.replaceChildren(
        h('div', { class: 'mu-name' }, h('b', {}, m.name), h('span', {}, n === null ? 'Not trained yet' : 'Trained ' + when(n))),
        h('div', { class: 'mu-levels', role: 'group', 'aria-label': `How sore: ${m.name}` }, LEVELS.map((x, i) => { const b = h('button', { type: 'button', 'aria-pressed': String(lv === i), title: i ? `${m.name}: ${SAY[i]}` : `${m.name}: not sore`, onclick: () => { setSore(t.data(), m.id, i); t.save(); if (!t.big) setTimeout(() => { if (alive && LIST[sel] === m) choose(-1); }, 900); } }, h('i'), h('span', {}, x)); if (i) b.style.setProperty('--k', HEAT[i]); return b; })));
    }
    function choose(i, show) {
      sel = i;
      if (show && LIST[i] && !double) { const want = LIST[i].back ? Math.PI - .3 : -.3; s.to = want + Math.round((s.to - want) / (Math.PI * 2)) * Math.PI * 2; }
      panel(); wake();
    }
    function size() {
      const w = el.clientWidth, H = el.clientHeight, d = Math.min(2, devicePixelRatio || 1);
      if (!w || !H) return;
      canvas.width = Math.round(w * d); canvas.height = Math.round(H * d);
      double = !t.big && w / H > .94; el.classList.toggle('two', double);
      const room = double ? w / 2 : w, low = t.big ? 40 : 0, k = Math.min((H - 14 - low * 1.4) / 1.9, room / .86) * s.zoom;
      s.kx = 2 * k / w; s.ky = 2 * k / H; s.y = low / H - .01;
      floors.forEach((f, i) => { f.hidden = i > 0 && !double; f.style.cssText = `left:${double ? 25 + 50 * i : 50}%;top:${(H - low) / 2 + k * .905}px;width:${k * .74}px;height:${k * .12}px`; });
      draw(performance.now());
    }
    const views = () => { const sway = still() || s.drag ? 0 : Math.sin(s.time * .45) * .16; s.views = double ? [{ x: -.5, yaw: s.yaw + sway }, { x: .5, yaw: s.yaw + sway + Math.PI }] : [{ x: 0, yaw: s.yaw + sway }]; };
    function look() {
      const c = getComputedStyle(el), neon = document.body.classList.contains('neon'), get = (k, other) => { const v = c.getPropertyValue(k).trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : other; };
      const a = get(neon ? '--c1' : '--accent', '#4c9dff'), b = [...(neon ? ['--c2', '--c1', '--c3', '--c4'].map(k => get(k, a)) : [a]), '#56b4ff'].find(cool), g = c.getPropertyValue('--base').split(',').map(Number), key = a + b + g;
      if (key === palette) return;
      palette = key; el.parentElement?.style.setProperty('--t', b); colors.a = hex(a); colors.b = hex(b); if (g.length === 3 && g.every(Number.isFinite)) colors.g = g.map(x => x / 255); dirty = true;
    }
    function draw(time) {
      if (!fig?.ready()) return;
      if (time - seen > 1000) { seen = time; look(); }
      const dt = Math.min(.05, Math.max(0, (time - last) / 1000)); last = time;
      const calm = still();
      if (!calm) s.time += dt;
      s.yaw = calm || Math.abs(s.to - s.yaw) < .001 ? s.to : s.yaw + (s.to - s.yaw) * Math.min(1, dt * 9);
      from ||= time; const age = (time - from) / 1000, cycle = s.time % 9; s.scan = calm ? -1 : age < 1.4 ? 1.9 * (1 - age / 1.4) : cycle > 7 ? 1.9 * (cycle - 7) / 2 : -1;
      let moving = s.yaw !== s.to;
      for (const [g, x] of shown) {
        const k = calm ? 1 : Math.min(1, dt * 7); now[g] += (x.v - now[g]) * k; if (Math.abs(x.v - now[g]) > .01) moving = true; else now[g] = x.v;
        if (x.c) fig.C.set(x.c === 'b' ? colors.b : hex(x.c), g * 4);
        fig.C[g * 4 + 3] = now[g]; fig.S[g * 2] = x.v ? x.glow * now[g] / x.v : 0; fig.S[g * 2 + 1] = g === sel + 1 && !picked() ? 1 : g === hot ? .55 : 0;
      }
      views(); fig.draw(s, colors); dirty = moving; el.classList.add('live');
    }
    function tick(time) {
      raf = 0;
      if (!alive || covered || document.hidden) return;
      const wait = time - rested < 2500 || dirty ? 1000 / 40 : 1000 / 22; // slower when nobody touches it
      if (!still() || dirty || !fig?.ready()) { if (time - last >= wait - 4) draw(time); raf = requestAnimationFrame(tick); } else if (time - seen > 1000) { raf = requestAnimationFrame(tick); look(); seen = time; }
    }

    // ---------- turning and choosing ----------
    const where = (e) => { const r = canvas.getBoundingClientRect(), k = canvas.width / (r.width || 1); return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
    const hit = (e) => { views(); return fig?.under(s, ...where(e)) || 0; };
    const name = (g) => { hot = g; canvas.style.cursor = g ? 'pointer' : ''; tag.hidden = !g || (g === sel + 1 && !pop.hidden); if (g) tag.textContent = LIST[g - 1].name; wake(); };
    let down = null, hovering = false;
    canvas.addEventListener('pointerdown', (e) => { if (e.button) return; down = { x: e.clientX, y: e.clientY, yaw: s.to, pitch: s.pitch, moved: false }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      if (down) {
        const dx = e.clientX - down.x, dy = e.clientY - down.y;
        if (!down.moved && Math.hypot(dx, dy) < 5) return;
        down.moved = s.drag = true; s.to = s.yaw = down.yaw + dx * .011; if (e.pointerType === 'mouse' || t.big) s.pitch = Math.max(-.4, Math.min(.4, down.pitch + dy * .004)); if (hot) name(0); wake();
      } else if (e.pointerType === 'mouse' && !hovering) { hovering = true; requestAnimationFrame(() => { hovering = false; if (!alive || down) return; const g = hit(e); if (g !== hot) name(g); }); }
    });
    const up = (e) => {
      const d = down; down = null; s.drag = false; wake();
      if (!d || d.moved || e.type === 'pointercancel') return;
      const g = hit(e), pick = picked();
      if (pick) { if (g) t.toggle(LIST[g - 1].id); return; }
      if (e.pointerType !== 'mouse') hot = 0;
      choose(g ? g - 1 : -1); tag.hidden = true;
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => { if (hot) name(0); });
    if (t.big) canvas.addEventListener('wheel', (e) => { e.preventDefault(); s.zoom = Math.max(1, Math.min(2.4, s.zoom * Math.exp(-e.deltaY * .0015))); size(); }, { passive: false });
    const back = () => { if (!document.hidden) wake(); };
    document.addEventListener('visibilitychange', back);
    const cover = (e) => { covered = e.detail && !t.big; if (!covered) wake(); };
    window.addEventListener('torii:full', cover);
    const ro = new ResizeObserver(size);
    load().then((data) => {
      if (!alive) return;
      fig = figure(canvas, data);
      if (!fig) throw new Error('no WebGL');
      look(); ro.observe(el); wake();
    }).catch((e) => {
      if (!alive) return;
      console.info('[muscles]', e?.message);
      el.classList.add('flat'); // no 3D here: the same muscles as buttons
      el.prepend(h('div', { class: 'mu-flat' }, LIST.map((m, i) => h('button', { type: 'button', onclick: () => picked() ? t.toggle(m.id) : choose(i) }, m.name))));
    });
    return { el, paint, choose, at: () => LIST[sel]?.id, turn: (yaw) => { s.to = yaw + Math.round((s.to - yaw) / (Math.PI * 2)) * Math.PI * 2; s.pitch = .03; s.zoom = 1; size(); wake(); },
      destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', back); window.removeEventListener('torii:full', cover); fig?.end(); } };
  }

  // ---------- body + words ----------
  const cards = new Map(); // card id → its newest { data, ctx, from }
  const btn = (text, onclick, cls = '', more = {}) => h('button', { type: 'button', class: 'mu-btn ' + cls, onclick, ...more }, text);
  const tint = (el, c) => { el.style.setProperty('--k', c); return el; };
  const badge = (r, cls = '') => tint(h('span', { class: 'mu-badge ' + cls }, h('i'), r.name), r.color);
  const bar = (r) => { const b = tint(h('span', { class: 'mu-bar' }, h('u')), r.color); b.style.setProperty('--v', Math.max(.03, r.done)); return b; };
  // where a muscle stands and what comes next
  function rankOf(data, m) {
    const { R, me } = Strength.ranks(data), r = R[m.id], tries = Object.values(Strength.EX).filter(x => x.main.includes(m.id)).slice(0, 3).map(x => x.name);
    if (!r) return h('div', { class: 'mu-rank' }, h('div', { class: 'mu-name' }, h('b', {}, m.name), h('span', {}, 'No rank yet')), h('p', {}, !me.g || !me.w ? 'Add your body weight in the tier list first.' : tries.length ? `Log a set of ${tries.join(', ')}.` : 'No exercise here has a rank.'));
    const next = Strength.goal(r, me), x = Strength.EX[r.ex];
    return h('div', { class: 'mu-rank' }, h('div', { class: 'mu-name' }, h('b', {}, m.name), badge(r)), bar(r), h('p', {}, `${r.k < 1 ? 'Helped by' : 'From'} ${x.name}, ${Strength.say(x, r.set, me.kg)}`), next && h('p', {}, h('b', {}, `${next.next}: `), `${x.name} ${next.text}`));
  }

  function build(id, big, toast, start = {}) {
    let pick = null, back = 0, page = 0; // pick — muscles of the workout being put together
    let tab = start.tab || 'train', log = start.log || '', ex = '', every = false, over = '', shownEx = '';
    const typed = { w: '', r: '' }, data = () => cards.get(id).data, hub = () => !!cards.get(id).ctx.full;
    const t = { big, data, toast, motion: () => cards.get(id).ctx.settings().motion !== false,
      mode: () => big ? tab === 'ranks' ? 'rank' : 'sore' : data().view === 'rank' ? 'rank' : 'sore',
      save() { tidy(data()); cards.get(id).ctx.save(); window.dispatchEvent(new CustomEvent(EVENT, { detail: id })); },
      toggle(m) { pick.has(m) ? pick.delete(m) : pick.add(m); paint(); } };
    const st = stage(t, () => pick), side = h('div', { class: 'mu-side' }), cover = h('div', { class: 'mu-over', hidden: true });
    const workout = () => data().items.find(o => o.id === log && isWork(o));
    // a card on the hub opens the full screen for more; the phone covers the card
    function more(what) { if (big) { tab = what.tab || 'train'; if (what.log) openLog(what.log); paint(); } else if (hub()) open(id, cards.get(id).from, what); else { over = what.tab || 'log'; if (what.log) openLog(what.log); paint(); } }
    function openLog(x) { log = x; ex = ''; every = false; }
    function addWorkout(name, m) {
      const o = { id: 'w' + uid(), day: dayKey(noon(back)), name, m: [...m] }; data().items.push(o); pick = null; back = 0; t.save();
      toast(`${name} added`, 'Undo', () => { data().items = data().items.filter(i => i.id !== o.id); t.save(); });
      more({ log: o.id });
    }
    function drop(o) {
      data().items = data().items.filter(x => x.id !== o.id); t.save();
      toast('Workout removed', 'Undo', () => { data().items.push(o); t.save(); });
    }
    const startPick = () => { pick = new Set(); st.choose(-1); paint(); side.querySelector('input')?.focus({ preventScroll: true }); };
    const plans = () => [...PLANS.map(([n, m]) => [n, () => addWorkout(n, m)]), null, ['Choose muscles…', startPick]];
    const names = () => pick.size ? LIST.filter(m => pick.has(m.id)).map(m => m.name).join(', ') : '';
    const input = (key, props) => h('input', { type: 'text', class: 'mu-in', autocomplete: 'off', spellcheck: 'false', 'data-k': key, ...props });
    function pickRow() {
      const was = side.querySelector('[data-k=name]')?.value || '', i = input('name', { placeholder: 'Name it', 'aria-label': 'Name of the workout', maxlength: '40', value: was });
      const go = () => { if (pick.size) addWorkout(i.value.trim() || 'Workout', ALL.filter(m => pick.has(m))); };
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) go(); else if (e.key === 'Escape') { e.stopPropagation(); pick = null; paint(); } });
      return [i, h('div', { class: 'mu-row' }, btn('Cancel', () => { pick = null; paint(); }), btn('Save', go, 'go', { disabled: !pick.size }))];
    }

    // ---------- sets ----------
    function addSet(o, x) {
      const m = Strength.me(data()), w = typed.w.trim() === '' ? (x.reps ? 0 : NaN) : Strength.toLb(+typed.w.replace(',', '.'), m.kg), r = Math.round(+typed.r);
      if (!(w >= 0 && w <= 3000) || (!x.reps && !w)) return toast('Type the weight first');
      if (!(r >= 1 && r <= 500)) return toast('Type how many reps');
      const before = Strength.ranks(data()), old = before.B[x.id], list = Strength.read(o.s), mine = list.find(([i]) => i === x.id);
      if (mine) mine[1].push([w, r]); else list.push([x.id, [[w, r]]]);
      o.s = Strength.write(list); o.m = ALL.filter(g => o.m.includes(g) || x.main.includes(g)); t.save();
      const after = Strength.ranks(data()), won = after.B[x.id].v > (old?.v ?? 0) + 1e-6, up = LIST.filter(g => after.R[g.id] && after.R[g.id].name !== before.R[g.id]?.name);
      if (won && (old || up.length)) toast(up.length ? `${old ? 'New best! ' : ''}${up.slice(0, 2).map(g => `${g.name}: ${after.R[g.id].name}`).join(', ')}` : `New best: ${Strength.say(x, [w, r], m.kg)}`);
    }
    function logger(o) {
      const all = Object.values(Strength.EX), done = Strength.read(o.s), m = Strength.me(data()), past = works(data()).filter(w => w !== o && w.s);
      const often = {}; for (const w of past) for (const [i] of Strength.read(w.s)) often[i] = (often[i] || 0) + 1;
      const fits = all.filter(x => x.main.some(g => o.m.includes(g))), order = (l) => l.sort((a, b) => (often[b.id] || 0) - (often[a.id] || 0));
      if (!ex || !Strength.EX[ex]) ex = (done.at(-1)?.[0]) || order([...fits])[0]?.id || 'bench';
      const x = Strength.EX[ex], list = every ? all : [...new Set([x, ...done.map(([i]) => Strength.EX[i]), ...order([...fits])])].slice(0, 8), last = past.map(w => [w, Strength.read(w.s).find(([i]) => i === ex)]).find(q => q[1]), best = Strength.bests(data())[ex];
      if (shownEx !== log + ex) { shownEx = log + ex; const from = done.find(([i]) => i === ex)?.[1].at(-1) || last?.[1][1][0]; typed.w = from && from[0] ? Strength.show(from[0], m.kg) : ''; typed.r = from ? String(from[1]) : ''; }
      const step = (k, d) => () => { const v = Math.max(0, (+typed[k].replace(',', '.') || 0) + d); typed[k] = String(Math.round(v * 10) / 10); paint(); };
      const num = (k, name, unit, d) => { const i = input(k, { inputmode: 'decimal', 'aria-label': name, value: typed[k], placeholder: '0', maxlength: '6' }); i.addEventListener('input', () => { typed[k] = i.value; }); i.addEventListener('focus', () => i.select()); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') addSet(o, x); }); return h('div', { class: 'mu-num' }, h('span', {}, name), h('div', {}, btn('−', step(k, -d), '', { 'aria-label': `Less ${name}` }), h('label', {}, i, h('small', {}, unit)), btn('+', step(k, d), '', { 'aria-label': `More ${name}` }))); };
      return h('div', { class: 'mu-log' },
        h('div', { class: 'mu-exs' + (every ? ' every' : '') }, list.map(y => btn(y.name, () => { ex = y.id; every = false; paint(); }, '', { 'aria-pressed': String(y.id === ex) })), btn(every ? 'Fewer' : 'All exercises', () => { every = !every; paint(); }, 'dash')),
        h('div', { class: 'mu-entry' },
          h('p', { class: 'mu-hint' }, h('b', {}, x.name), ` ${[x.each && 'weight of one dumbbell', x.reps && 'weight only if you add some', last && `last time ${last[1][1].slice(0, 4).map(y => Strength.say(x, y, m.kg)).join(', ')}`, best && `best ${Strength.say(x, best.set, m.kg)}`].filter(Boolean).join(' · ')}`),
          h('div', { class: 'mu-nums' }, num('w', x.reps ? 'Added weight' : 'Weight', m.kg ? 'kg' : 'lb', m.kg ? 2.5 : 5), num('r', 'Reps', 'reps', 1), btn('Add set', () => addSet(o, x), 'go mu-set'))),
        h('div', { class: 'mu-sets' }, done.length ? done.map(([i, l]) => h('div', {}, h('button', { type: 'button', class: 'mu-exname', onclick: () => { ex = i; paint(); } }, Strength.EX[i].name), h('span', {}, l.map((y, n) => h('button', { type: 'button', class: 'mu-pill' + (Strength.bests(data())[i]?.set.join() === y.join() ? ' best' : ''), title: 'Click to remove', 'aria-label': `Remove ${Strength.say(Strength.EX[i], y, m.kg)}`, onclick: () => { const was = o.s, s = Strength.read(o.s); s.find(q => q[0] === i)[1].splice(n, 1); o.s = Strength.write(s); t.save(); toast('Set removed', 'Undo', () => { const w = data().items.find(q => q.id === o.id); if (w) { w.s = was; t.save(); } }); } }, Strength.say(Strength.EX[i], y, m.kg)))))) : h('p', {}, 'Your sets show up here. Click one to remove it.')));
    }

    // ---------- ranks ----------
    function weigh() {
      const m = Strength.me(data()), i = input('bw', { inputmode: 'decimal', value: m.w ? Strength.show(m.w, m.kg) : '', placeholder: m.kg ? '80' : '175', 'aria-label': 'Your body weight', maxlength: '5' });
      const keep = () => { const w = Strength.toLb(+i.value.replace(',', '.') || 0, m.kg); if (w !== m.w && (w === 0 || (w > 40 && w < 1000))) { Strength.setMe(data(), { w }); t.save(); } };
      i.addEventListener('change', keep); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { keep(); i.blur(); } });
      const two = (label, opts) => h('div', { class: 'mu-two-way', role: 'group', 'aria-label': label }, opts.map(([name, on, go]) => btn(name, () => { keep(); go(); t.save(); }, '', { 'aria-pressed': String(on) })));
      return h('div', { class: 'mu-weigh' }, h('span', {}, 'I weigh'), i, two('Unit', [['lb', !m.kg, () => Strength.setMe(data(), { kg: false })], ['kg', m.kg, () => Strength.setMe(data(), { kg: true })]]), h('span', {}, 'compare with'), two('Compare with', [['Men', m.g === 'm', () => Strength.setMe(data(), { g: 'm' })], ['Women', m.g === 'f', () => Strength.setMe(data(), { g: 'f' })]]));
    }
    function tiers() {
      const q = Strength.ranks(data()), ready = q.me.g && q.me.w, can = new Set(Object.values(Strength.EX).flatMap(x => x.main)), none = LIST.filter(m => !q.R[m.id] && can.has(m.id));
      const chip = (m) => { const r = q.R[m.id]; return h('button', { type: 'button', class: 'mu-tchip', onclick: () => st.choose(AT[m.id], true) }, h('b', {}, m.name), r && h('small', {}, r.name.split(' ')[1]), r && bar(r)); };
      const rows = Strength.TIERS.map((x, i) => tint(h('div', { class: 'mu-tier' + (LIST.some(m => q.R[m.id]?.tier === i) ? '' : ' empty') }, h('b', {}, x.name), h('div', {}, LIST.filter(m => q.R[m.id]?.tier === i).sort((a, b) => q.R[b.id].l - q.R[a.id].l).map(chip))), x.color)).reverse();
      return [h('div', { class: 'mu-tiers' }, rows, h('div', { class: 'mu-tier none' }, h('b', {}, 'No rank'), h('div', {}, ready ? none.length ? none.map(chip) : 'Every muscle has one.' : 'Type your body weight and who to compare with. Ranks come from your sets.'))),
        h('p', { class: 'mu-note' }, 'A rank is your best set as an estimated one-rep max, next to your body weight. Levels: strengthlevel.com. Body: BodyParts3D, © DBCLS, CC BY 4.0 (changed).')];
    }
    function overall() { const q = Strength.ranks(data()); return q.all ? h('div', { class: 'mu-overall' }, badge(q.all, 'big'), h('span', {}, `average of ${many(q.n, 'muscle')}`)) : h('div', { class: 'mu-overall' }, h('b', {}, 'No ranks yet')); }

    // ---------- what the card says ----------
    function paint() {
      const d = data(); tidy(d); st.paint();
      if (log && !workout()) log = '';
      if (big) return paintBig();
      side.classList.toggle('picking', !!pick);
      st.el.querySelector('.mu-mode').setAttribute('aria-pressed', String(t.mode() === 'rank'));
      const at = document.activeElement?.closest?.('.mu-over, .mu-side') && document.activeElement.dataset.k;
      const o = workout(); if (over === 'log' && !o) over = '';
      cover.hidden = !over;
      if (over) { const scroll = cover.scrollTop; cover.replaceChildren(h('div', { class: 'f-row' }, h('b', { class: 'mu-title' }, over === 'log' ? `${o.name}, ${when(ago(o.day))}` : 'Muscle ranks'), h('span', { class: 'f-gap' }), btn('Done', () => { over = ''; paint(); }, 'go')), ...(over === 'log' ? [logger(o)] : [overall(), weigh(), ...tiers()])); cover.scrollTop = scroll; }
      if (pick) { const row = pickRow(); side.replaceChildren(h('div', { class: 'mu-head' }, h('b', {}, 'Click the muscles'), h('span', {}, names() || 'They light up as you choose')), ...row); }
      else small(d);
      if (at) [...cover.querySelectorAll('input'), ...side.querySelectorAll('input')].find(i => i.dataset.k === at)?.focus({ preventScroll: true });
    }
    const days = (list, n) => Array.from({ length: n }, (_, i) => { const at = noon(n - 1 - i), key = dayKey(at); return { at, key, all: list.filter(o => o.day === key) }; });
    const soreChip = (m) => tint(h('button', { type: 'button', class: 'mu-chip', title: `${m.name}: ${SAY[m.lv]}`, onclick: () => st.choose(m.i, true) }, h('i'), m.name), HEAT[m.lv]);
    const facts = (d) => ({ list: works(d), hurt: LIST.map((m, i) => ({ ...m, i, lv: sore(d, m.id) })).filter(m => m.lv).sort((a, b) => b.lv - a.lv), rested: LIST.map((m, i) => ({ ...m, i, n: trained(d, m.id) })).filter(m => m.n !== null && m.n >= 3 && !sore(d, m.id)).sort((a, b) => b.n - a.n) });
    function small(d) {
      const { list, hurt, rested } = facts(d), last = list[0], open = (e) => { const r = e.currentTarget.getBoundingClientRect(); popMenu(r.left, r.bottom + 6, plans()); };
      const week = h('div', { class: 'mu-week' }, days(list, 7).map((x, i) => h('div', { class: (x.all.length ? 'on' : '') + (i === 6 ? ' now' : ''), title: `${x.at.toLocaleDateString(I18N.locale(), { weekday: 'long', month: 'short', day: 'numeric' })}: ${x.all.map(o => o.name).join(', ') || 'rest'}` }, h('i'), h('small', {}, x.at.toLocaleDateString(I18N.locale(), { weekday: 'narrow' })))));
      const today = last && ago(last.day) === 0 ? last : null, foot = [h('div', { class: 'mu-plans' }, ...(today ? [btn(Strength.count(today) ? `${today.name}: ${many(Strength.count(today), 'set')}` : `${today.name}: add sets`, () => more({ log: today.id }), 'go')] : PLANS.slice(0, 4).map(([n, m]) => btn(n, () => addWorkout(n, m)))), btn(today ? '+ Workout' : 'More…', open)), today && !Strength.count(today) ? btn('Add sets', () => more({ log: today.id }), 'go mu-add') : btn('+ Workout', open, 'go mu-add')];
      if (t.mode() === 'rank') {
        const q = Strength.ranks(d), top = LIST.filter(m => q.R[m.id]).sort((a, b) => q.R[b.id].l - q.R[a.id].l);
        return side.replaceChildren(h('div', { class: 'mu-head' }, q.all ? badge(q.all, 'big') : h('b', {}, 'No ranks yet'), h('span', {}, q.all ? `Best: ${top[0].name}` : q.me.w && q.me.g ? 'Add sets to a workout' : 'Start with your body weight')),
          h('div', { class: 'mu-chips' }, top.slice(0, 6).map(m => tint(h('button', { type: 'button', class: 'mu-chip', title: `${m.name}: ${q.R[m.id].name}`, onclick: () => st.choose(AT[m.id], true) }, h('i'), m.name), q.R[m.id].color))), h('div', { class: 'mu-plans' }, btn('Tier list', () => more({ tab: 'ranks' }), 'go'), btn('+ Workout', open)), btn('Tier list', () => more({ tab: 'ranks' }), 'go mu-add'));
      }
      side.replaceChildren(h('div', { class: 'mu-head' }, h('b', {}, hurt.length ? many(hurt.length, 'muscle') + ' sore' : list.length ? 'Nothing sore' : 'Your body'), h('span', {}, last ? `${last.name}, ${when(ago(last.day))}` : 'Click a muscle, or add a workout')), week,
        h('div', { class: 'mu-chips' }, hurt.length ? hurt.map(soreChip) : rested.slice(0, 4).map(m => h('button', { type: 'button', class: 'mu-chip', title: `${m.name}: trained ${when(m.n)}`, onclick: () => st.choose(m.i, true) }, h('i'), `${m.name} rested`))), ...foot);
    }

    // ---------- the full screen ----------
    function paintBig() {
      const d = data(), { list, hurt, rested } = facts(d), last = list[0], at = side.contains(document.activeElement) && document.activeElement.dataset.k, o = workout(), q = Strength.ranks(d);
      const go = (x) => () => { tab = x; st.choose(-1); paint(); }, title = tab === 'ranks' ? q.all ? q.all.name : 'Muscle ranks' : tab === 'history' ? many(list.length, 'workout') : hurt.length ? many(hurt.length, 'muscle') + ' sore' : list.length ? 'Nothing sore' : 'Your body';
      const sub = tab === 'ranks' ? q.all ? `Your average over ${many(q.n, 'muscle')}` : 'Bronze, Silver, Gold, Platinum, Diamond, Legend' : last ? `${last.name}, ${when(ago(last.day))}` : 'Click a muscle, or add a workout';
      const old = side.querySelector('.mu-sets')?.scrollTop || 0;
      const body = tab === 'ranks' ? [h('div', { class: 'f-card mu-me' }, weigh()), h('div', { class: 'f-card mu-list-card' }, ...tiers())] : tab === 'history' ? history(list, d) : train(o, hurt, rested, list);
      side.replaceChildren(h('div', { class: 'mu-top' }, h('div', {}, h('h1', tab === 'ranks' && q.all ? { style: `color:${q.all.color}` } : {}, title), h('p', {}, sub)), h('div', { class: 'f-row' }, h('div', { class: 'mu-tabs', role: 'group', 'aria-label': 'Pages' }, [['train', 'Train'], ['ranks', 'Ranks'], ['history', 'History']].map(([k, n]) => btn(n, go(k), '', { 'aria-pressed': String(tab === k) }))), h('button', { type: 'button', class: 'fb', onclick: () => t.close() }, 'Close'))), ...body);
      st.el.querySelector('.mu-key')?.replaceChildren(...(tab === 'ranks' ? Strength.TIERS.map(x => [x.color, x.name]) : [['var(--t)', 'Trained'], [HEAT[1], 'A bit sore'], [HEAT[2], 'Sore'], [HEAT[3], 'Very sore']]).map(([c, n]) => tint(h('span', {}, h('i'), n), c)));
      const sets = side.querySelector('.mu-sets'); if (sets) sets.scrollTop = old;
      if (at) [...side.querySelectorAll('input')].find(i => i.dataset.k === at)?.focus({ preventScroll: true });
    }
    function train(o, hurt, rested, list) {
      const dayPick = h('div', { class: 'mu-days', role: 'group', 'aria-label': 'Which day' }, [0, 1, 2].map(n => btn(['Today', 'Yesterday', '2 days ago'][n], () => { back = n; paint(); }, '', { 'aria-pressed': String(back === n) })));
      const box = pick ? h('div', { class: 'f-card mu-new' }, h('div', { class: 'f-row' }, h('h3', {}, 'New workout'), h('p', { class: 'mu-names', role: 'status' }, names() || 'Click the muscles on the body'), dayPick), h('div', { class: 'mu-row' }, ...pickRow()))
        : o ? h('div', { class: 'f-card mu-new grow' }, h('div', { class: 'f-row' }, h('h3', {}, `${o.name}, ${when(ago(o.day))}`), h('span', { class: 'f-gap' }), btn('Done', () => { log = ''; paint(); }, 'go')), logger(o))
        : h('div', { class: 'f-card mu-new' }, h('div', { class: 'f-row' }, h('h3', {}, 'Add a workout'), h('span', { class: 'f-gap' }), dayPick), h('div', { class: 'mu-row' }, PLANS.map(([n, m]) => btn(n, () => addWorkout(n, m))), btn('Choose muscles…', startPick, 'dash')));
      const recent = !o && !pick && h('div', { class: 'f-card mu-list grow' }, h('h3', {}, 'Lately'), list.length ? list.slice(0, 6).map(work) : h('p', {}, 'Pick a workout above, then add your sets.'));
      return [box, ...(recent ? [recent] : []), h('div', { class: 'mu-two' }, h('div', { class: 'f-card' }, h('h3', {}, 'Sore now'), h('div', { class: 'mu-chips' }, hurt.length ? hurt.map(soreChip) : h('p', {}, 'Nothing. Click a muscle on the body to mark it.'))),
        h('div', { class: 'f-card' }, h('h3', {}, 'Rested 3 days or more'), h('div', { class: 'mu-chips' }, rested.length ? rested.slice(0, 7).map(m => h('button', { type: 'button', class: 'mu-chip', title: `Trained ${when(m.n)}`, onclick: () => st.choose(m.i, true) }, h('i'), `${m.name} · ${m.n}d`)) : h('p', {}, list.length ? 'Everything you trained is still recent.' : 'Shows up after your first workouts.'))))];
    }
    const work = (o) => { const n = Strength.count(o); return h('div', { class: 'mu-work' }, h('button', { type: 'button', class: 'mu-exname', title: n ? Strength.read(o.s).map(([i, l]) => `${Strength.EX[i].name}: ${l.length}`).join(', ') : 'Add sets', onclick: () => { tab = 'train'; openLog(o.id); paint(); } }, o.name), h('small', {}, n ? many(n, 'set') : 'add sets'), h('span', {}, when(ago(o.day))), h('button', { type: 'button', class: 'pf-x', 'aria-label': `Remove ${o.name}`, html: SVG.x, onclick: () => drop(o) })); };
    // the best set of each day for one exercise, as a line
    let line = '';
    function progress(d, list) {
      const B = Strength.bests(d), m = Strength.me(d), used = {}; for (const o of list) for (const [i, l] of Strength.read(o.s)) (used[i] ??= []).push([o.day, l.reduce((a, y) => { const v = Strength.worth(Strength.EX[i], y, m.w); return v > a.v ? { v, y } : a; }, { v: -1 })]);
      const ids = Object.keys(used).sort((a, b) => used[b].length - used[a].length).slice(0, 5);
      if (!ids.length) return h('div', { class: 'f-card' }, h('h3', {}, 'Progress'), h('p', {}, 'Your best lifts draw a line here once you log sets.'));
      if (!ids.includes(line)) line = ids[0];
      const x = Strength.EX[line], pts = used[line].reverse(), lo = Math.min(...pts.map(p => p[1].v)), hi = Math.max(...pts.map(p => p[1].v)), t0 = Date.parse(pts[0][0]), t1 = Date.parse(pts.at(-1)[0]), X = (p) => t1 > t0 ? 1 + 98 * (Date.parse(p[0]) - t0) / (t1 - t0) : 50, Y = (p) => hi > lo ? 88 - 76 * (p[1].v - lo) / (hi - lo) : 50;
      const plot = h('div', { class: 'mu-plot' }, h('div', { html: `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="${pts.map(p => X(p).toFixed(1) + ',' + Y(p).toFixed(1)).join(' ')}" vector-effect="non-scaling-stroke"/></svg>` }), pts.map(p => { const e = h('i', { title: `${new Date(p[0] + 'T12:00').toLocaleDateString(I18N.locale(), { month: 'short', day: 'numeric' })}: ${Strength.say(x, p[1].y, m.kg)}` }); e.style.left = X(p) + '%'; e.style.top = Y(p) + '%'; return e; }));
      return h('div', { class: 'f-card mu-prog' }, h('div', { class: 'f-row' }, h('h3', {}, 'Progress'), h('div', { class: 'mu-row' }, ids.map(i => btn(Strength.EX[i].name, () => { line = i; paint(); }, 'sm', { 'aria-pressed': String(i === line) })))), plot, h('p', {}, `Best: ${Strength.say(x, B[line].set, m.kg)}, ${when(ago(B[line].day))}`));
    }
    function history(list, d) {
      const month = days(list, 28), count = LIST.slice(0, 18).map((m, i) => ({ ...m, i, n: list.filter(o => ago(o.day) < 28 && o.m.includes(m.id)).length, lv: sore(d, m.id) })), top = Math.max(1, ...count.map(m => m.n)); // 18: all but the neck
      const per = 4, pages = Math.max(1, Math.ceil(list.length / per)); page = Math.min(page, pages - 1);
      return [progress(d, list), h('div', { class: 'f-card mu-often' }, h('h3', {}, 'How often, last 4 weeks'), h('div', { class: 'mu-bars' }, count.map((m) => { const b = h('button', { type: 'button', title: `${m.name}: ${many(m.n, 'workout')}`, onclick: () => st.choose(m.i, true) }, h('span', {}, m.name), h('i', {}, h('u')), h('b', {}, m.n || '–')); b.style.setProperty('--v', m.n / top); return m.lv ? tint(b, HEAT[m.lv]) : b; }))),
        h('div', { class: 'mu-two' }, h('div', { class: 'f-card' }, h('h3', {}, `${many(month.filter(x => x.all.length).length, 'training day')} in 4 weeks`), h('div', { class: 'mu-cal' }, month.map((x, i) => h('i', { class: (x.all.length ? 'on' : '') + (i === 27 ? ' now' : ''), title: `${x.at.toLocaleDateString(I18N.locale(), { month: 'short', day: 'numeric' })}: ${x.all.map(o => o.name).join(', ') || 'rest'}` }, x.at.getDate())))),
          h('div', { class: 'f-card mu-list' }, h('div', { class: 'f-row' }, h('h3', {}, 'Workouts'), h('span', { class: 'f-gap' }), ...(pages > 1 ? [btn('‹', () => { page--; paint(); }, 'sm', { disabled: !page, 'aria-label': 'Newer' }), h('span', {}, `${page + 1}/${pages}`), btn('›', () => { page++; paint(); }, 'sm', { disabled: page === pages - 1, 'aria-label': 'Older' })] : [])), ...(list.length ? list.slice(page * per, page * per + per).map(work) : [h('p', {}, 'None yet.')])))];
    }
    if (!big) st.el.append(h('button', { type: 'button', class: 'mu-flip mu-mode', title: 'Ranks or soreness', 'aria-label': 'Show ranks on the body', html: '<svg viewBox="0 0 24 24"><path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H5c0 3 1 4 3 4M16 6h3c0 3-1 4-3 4M12 14v4M8.500 20h7"/></svg>', onclick: () => { data().view = data().view === 'rank' ? 'sore' : 'rank'; st.choose(-1); cards.get(id).ctx.save(); paint(); } }));
    const changed = (e) => { if (e.detail !== id) return; cards.has(id) ? paint() : t.close?.(); };
    window.addEventListener(EVENT, changed);
    return { t, st, side, cover, paint, plans, more, stop: () => { if (pick) pick = null; else if (log && big) log = ''; else return false; paint(); return true; }, destroy() { window.removeEventListener(EVENT, changed); st.destroy(); } };
  }

  function open(id, from, start) {
    Full.open({ label: 'Workouts', cls: 'mu-full', from, make(box, close) {
      const v = build(id, true, (...a) => cards.get(id).ctx.toast(...a), start), b = (text, yaw) => h('button', { type: 'button', class: 'fb', onclick: () => v.st.turn(yaw) }, text);
      v.t.close = close;
      v.st.el.append(h('div', { class: 'mu-sides' }, b('Front', 0), b('Side', -Math.PI / 2), b('Back', Math.PI)), h('div', { class: 'mu-key' }));
      box.append(v.st.el, v.side); v.paint();
      return { escape: v.stop, destroy: v.destroy };
    } });
  }

  Widgets.muscles = {
    title: 'Workouts', group: 'work', desc: 'Sets, weights, sore muscles and ranks on a 3D body',
    icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="4.500" r="2.500"/><path d="M8 9h8l3.500 6.500M8 9l-3.500 6.500M8 9l1 6-1 6.500M16 9l-1 6 1 6.500M9 15h6" /></svg>',
    size: { w: 7, h: 6 }, min: { w: 3, h: 3 },
    defaults: { glass: true, skin: 'real', view: 'sore', items: [] },
    settings: [{ key: 'skin', label: 'Muscle color', type: 'select', options: [['real', 'Natural'], ['theme', 'Palette']] }, GLASS_SETTING],
    render(body, data, ctx) {
      tidy(data); cards.set(ctx.id, { data, ctx, from: body.closest('.w') || body });
      const v = build(ctx.id, false, ctx.toast), box = h('div', { class: 'w-mus', translate: 'no' }, v.st.el, v.side, v.cover);
      body.append(box); v.paint();
      window.dispatchEvent(new CustomEvent(EVENT, { detail: ctx.id })); // an open full screen follows, also after a sync
      ctx.menu((e) => e.target.closest('input') ? [] : [...v.plans(), ['Tier list', () => v.more({ tab: 'ranks' })], null, ['Nothing is sore', () => { const was = data.items; data.items = data.items.filter(o => !isMark(o)); v.t.save(); ctx.toast('Sore marks cleared', 'Undo', () => { data.items = was; v.t.save(); }); }]]);
      ctx.full?.(() => open(ctx.id, body.closest('.w') || body));
      return { destroy() { v.destroy(); if (cards.get(ctx.id)?.data === data && !body.isConnected) cards.delete(ctx.id); } };
    },
  };
  return { LIST, PLANS, tidy, level, sore, trained };
})();
