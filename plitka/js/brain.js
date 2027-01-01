// "Neurons": a map of the notes in Obsidian. Topics (notes that others link to) are cells, the notes around them are the bright branch tips,
// and links between topics are fibres with light running along them.
// The card reads titles and links only (learn.js writes the searches, brain-full.js reads and edits a note on the full screen), through the "Local REST API" add-on in Obsidian, on this computer. The add-on's key has its own place in Store
// (`brainKey`): never in the card's data, a backup, a layout or the phone sync. The last map is kept in `brain`, for when Obsidian is closed.
(() => {
  const ADDRESS = 'http://127.0.0.1:27123', ORIGINS = { origins: [ADDRESS.replace(/:\d+$/, '') + '/*'] };
  const CELLS = 9, TIPS = 150, EVERY = 60e3, CHANGED = 'torii:brain';
  const nameOf = (path) => path.split('/').pop().replace(/\.md$/i, '');

  // ---------- Obsidian ----------
  async function call(path, init, key) {
    let r;
    try { r = await fetch(ADDRESS + path, { ...init, cache: 'no-store', signal: AbortSignal.timeout(8000), headers: { Authorization: 'Bearer ' + key, ...init?.headers } }); } catch { throw Object.assign(new Error('closed'), { closed: true }); }
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('key'), { key: true });
    if (!r.ok) throw Object.assign(new Error('Obsidian answered ' + r.status), { status: r.status });
    return r;
  }
  // one question for the whole vault: each note's path, time of change and links. No note text is asked for
  async function readNotes(key) {
    const ask = { merge: [{ var: 'path' }, { var: 'stat.mtime' }, { var: 'links' }] };
    const r = await call('/search/', { method: 'POST', headers: { 'Content-Type': 'application/vnd.olrapi.jsonlogic+json' }, body: JSON.stringify(ask) }, key);
    return clean((await r.json()).map(x => x?.result));
  }
  // [[path, time, link, link…], …]
  const clean = (raw) => (Array.isArray(raw) ? raw : []).filter(n => Array.isArray(n) && typeof n[0] === 'string' && /\.md$/i.test(n[0]))
    .map(n => [n[0], +n[1] || 0, ...new Set(n.slice(2).filter(l => typeof l === 'string' && l !== n[0]))]).sort((a, b) => (a[0] < b[0] ? -1 : 1));

  const SAMPLE = (() => {
    const tree = { 'Daily hub': ['Widgets', 'Phone page', 'Colors', 'Morning', 'Layout'], Stocks: ['Opening bell', 'Watchlist', 'Volume', 'Charts', 'Risk'], 'AI prompts': ['Good prompts', 'Examples', 'Research'], GitHub: ['Branch', 'Pull request', 'Merge', 'Fork'],
      Workouts: ['30 minutes', 'Stretching', 'Running'], Ideas: ['Brain map', 'Travel', 'Music', 'Side project'], Reading: ['Books', 'Articles', 'Quotes'] };
    const more = { Stocks: ['Daily hub'], 'AI prompts': ['Daily hub', 'Ideas'], GitHub: ['Daily hub'], Workouts: ['Daily hub'], Ideas: ['Daily hub'], Reading: ['Ideas', 'AI prompts'] }, f = (n) => n + '.md';
    return clean(Object.entries(tree).flatMap(([t, kids]) => [[f(t), 0, ...(more[t] || []).map(f)], ...kids.map(k => [f(k), 0, f(t)])]));
  })();

  // ---------- from notes to cells ----------
  function shape(notes) {
    const all = new Map(notes.map(([path, time, ...links]) => [path, { path, time, name: nameOf(path), links, near: new Set(), into: 0, cell: -1 }]));
    for (const n of all.values()) { n.links = n.links.filter(l => all.has(l)); for (const l of n.links) { const o = all.get(l); o.into++; o.near.add(n.path); n.near.add(l); } }
    const list = [...all.values()], rank = list.filter(n => n.near.size).sort((a, b) => b.into - a.into || b.near.size - a.near.size || (a.path < b.path ? -1 : 1));
    let top = rank.filter(n => n.into > 1).slice(0, CELLS);
    if (!top.length) top = rank.slice(0, 1);
    if (!top.length) top = [...list].sort((a, b) => b.time - a.time).slice(0, 6); // nothing is linked yet
    const cells = top.map((n, i) => { n.cell = i; return { ...n, kids: [], i }; });
    // every other note hangs on the topic it names first, or on the topic of a note it is linked with
    let wave = top;
    while (wave.length) {
      const next = new Map();
      for (const n of wave) for (const p of n.near) { const o = all.get(p); if (o.cell < 0 && !next.has(p)) next.set(p, o); }
      for (const o of next.values()) { const by = [...o.links, ...o.near].map(p => all.get(p)).find(x => x.cell >= 0 && !next.has(x.path)); o.to = by.cell; }
      for (const o of next.values()) { o.cell = o.to; cells[o.cell].kids.push(o); }
      wave = [...next.values()];
    }
    const loose = list.filter(n => n.cell < 0), ties = new Map();
    for (const n of list) for (const l of n.links) { const a = n.cell, b = all.get(l).cell; if (a < 0 || b < 0 || a === b) continue; const k = Math.min(a, b) * 100 + Math.max(a, b); ties.set(k, (ties.get(k) || 0) + 1); }
    const room = Math.max(4, Math.floor(TIPS / cells.length));
    for (const c of cells) { c.all = c.kids.length; c.kids = c.kids.sort((a, b) => b.time - a.time).slice(0, room).sort((a, b) => (a.path < b.path ? -1 : 1)); }
    return { cells, loose: loose.slice(0, 60), ties: [...ties].map(([k, n]) => [Math.floor(k / 100), k % 100, n]) };
  }

  // ---------- where everything goes, as 3D shapes ----------
  // The card is 2 units high and 2 * wide units wide. FLOATS per corner: place 3, direction 3, color 3, u, phase, cell, other cell, light
  const TUBE = 14, DOT = 13;
  const dice = (text) => { let s = 2166136261; for (const c of text) s = Math.imul(s ^ c.codePointAt(0), 16777619); return () => { s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 | 0; const t = Math.imul(s ^ (s >>> 13), 3266489909); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; }; };
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  async function build(map, wide, going) {
    let since = performance.now();
    const rest = async () => { if (performance.now() - since < 9) return; await new Promise(r => setTimeout(r)); since = performance.now(); };
    const k = Math.min(1, wide / 1.3), tubes = [], dots = [], spots = [], runs = [], { cells, ties } = map;
    const tie = (a, b) => ties.find(t => t[0] === Math.min(a, b) && t[1] === Math.max(a, b))?.[2] || 0;
    // the largest topic in the middle, the others around it, linked ones side by side
    const ring = [], left = cells.slice(1).map(c => c.i);
    while (left.length) { const last = ring.at(-1); left.sort((a, b) => (last == null ? 0 : tie(last, b) - tie(last, a)) || a - b); ring.push(left.shift()); }
    for (const c of cells) {
      const d = dice(c.path), at = ring.indexOf(c.i), a = Math.PI * (.86 - 2 * at / ring.length) + (d() - .5) * .22, far = at % 2 && ring.length > 5 ? .9 : 1;
      c.r = (c.i ? .088 : .125) * k + .021 * k * Math.sqrt(Math.min(20, c.all));
      c.pos = c.i ? [Math.cos(a) * (wide - .36 * k) * .84 * far, Math.sin(a) * .62 * far + .05, (d() - .5) * .5] : [0, .04, .12];
    }
    const corner = (p, n, col, u, ph, a, b, light) => tubes.push(p[0], p[1], p[2], n[0], n[1], n[2], col, u, ph, a, b, light, 0, 0);
    function tube(path, radius, col, o) { // path(t) → place, radius(t)
      const { segs = 16, sides = 6, ph = 0, a, b = a, light = 1 } = o, rings = [];
      let side = null;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs, p = path(t), dir = unit(add(path(Math.min(1, t + .02)), path(Math.max(0, t - .02)), -1));
        side = unit(side ? add(side, dir, -dot(side, dir)) : cross(dir, Math.abs(dir[2]) < .9 ? [0, 0, 1] : [0, 1, 0]));
        const up = cross(dir, side), r = radius(t);
        rings.push(Array.from({ length: sides + 1 }, (_, j) => { const w = j / sides * Math.PI * 2, n = add([side[0] * Math.cos(w), side[1] * Math.cos(w), side[2] * Math.cos(w)], up, Math.sin(w)); return [add(p, n, r), n, t]; }));
      }
      for (let i = 0; i < segs; i++) for (let j = 0; j < sides; j++) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const q = rings[i + x][j + y]; corner(q[0], q[1], col, q[2], ph, a, b, light); }
    }
    const glow = (p, size, col, cell, light, ph, u = 0) => { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) dots.push(p[0], p[1], p[2], x, y, size, col, cell, light, ph, u, 0, 0); };

    for (const c of cells) {
      await rest(); if (!going()) return null;
      const d = dice(c.path + '*'), dimmer = 1 / (1 + c.kids.length * .018), n = c.kids.length, thin = Math.max(0, 9 - n), roots = [], out = unit([c.pos[0], c.pos[1], 0]), base = d() * 6.28;
      let free = 1.1 * k; for (const o of cells) if (o !== c) free = Math.min(free, Math.hypot(o.pos[0] - c.pos[0], o.pos[1] - c.pos[1]) * .82);
      for (let i = 0; i < n + thin; i++) {
        const kid = i % Math.ceil((n + thin) / Math.max(1, n)) === 0 || n + thin - i <= 0, w = base + (i + (d() - .5) * .6) / (n + thin) * 6.283;
        roots.push({ kid, dir: unit(add([Math.cos(w), Math.sin(w), (d() - .5) * 1.1], out, c.i ? .22 : 0)) });
      }
      // as many bright branches as there are notes, whatever the spacing came to
      let have = roots.filter(r => r.kid).length;
      for (const r of roots) { if (have > n && r.kid) { r.kid = false; have--; } else if (have < n && !r.kid) { r.kid = true; have++; } }
      let next = 0;
      for (const r of roots) {
        const kid = r.kid ? c.kids[next++] : null, e = dice(kid ? kid.path : c.path + next + r.dir[0]), v = r.dir, turn = unit(cross(v, [e() - .5, e() - .5, 1]));
        let len = c.r + Math.max(.13 * k, Math.min(free - c.r * .6, (kid ? .33 : .22) * k + e() * .24 * k + Math.min(.16, n * .006) * k));
        const stop = (q, lim) => (Math.abs(q) > lim ? lim / Math.abs(q) : 1), end = add(c.pos, v, len);
        len *= Math.max(.5, Math.min(stop(end[0], wide - .09), stop(end[1], .86)));
        const bend = (e() < .5 ? -1 : 1) * (.16 + e() * .3) * len, wig = .020 * k, f1 = 6 + e() * 5, f2 = e() * 6, ph = e();
        const path = (t) => add(add(c.pos, v, c.r * .93 + (len - c.r * .93) * t), turn, bend * t * t + Math.sin(t * f1 + f2) * wig * t);
        const thick = (kid ? .0125 : .0075) * k;
        tube(path, (t) => thick * ((1 - t) ** 1.4 * .95 + .30), c.i, { segs: 22, ph, a: c.i, light: (kid ? 1.1 : .6) * dimmer });
        // small side branches
        for (let s = 0; s < (n > 60 ? 1 : 3); s++) {
          const t0 = .3 + e() * .5, p0 = path(t0), dir = unit(add(add(v, turn, (s ? -1 : 1) * (.6 + e() * .6)), [0, 0, e() - .5])), l = len * (.2 + e() * .26), twig = (t) => add(add(p0, dir, l * t), v, l * .8 * t * t);
          tube(twig, (t) => thick * (.42 * (1 - t) + .2), c.i, { ph: ph + .3, a: c.i, light: .62, segs: 9, sides: 5 });
          glow(twig(1), .011 * k, c.i, c.i, .55, e(), 1);
        }
        if (kid) { const tip = path(1); spots.push({ pos: tip, note: kid, cell: c.i }); glow(tip, .046 * k * (.55 + .45 * dimmer), c.i, c.i, 1.5 * dimmer, ph, 1);
        await rest(); }
      }
      body(c, roots, d);
      glow(c.pos, c.r * .74, c.i, c.i, 1.7, d()); glow(c.pos, c.r * 2.4, c.i, c.i, .2, d(), .5);
      spots.push({ pos: c.pos, note: c, cell: c.i, r: c.r });
    }
    // the cell itself: a ball drawn out toward its branches
    function body(c, roots, d) {
      const U = 30, V = 18, f = [d() * 9, d() * 9, d() * 9], grid = [];
      for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
        const a = i / U * 2 * Math.PI, b = j / V * Math.PI, n = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)];
        let r = 1 + .035 * (Math.sin(n[0] * 2.6 + f[0]) + Math.sin(n[1] * 3.1 + f[1]) + Math.sin(n[2] * 2.4 + f[2])), pull = 0;
        for (const q of roots) pull = Math.max(pull, (q.kid ? .15 : .08) * Math.exp((dot(n, q.dir) - 1) * 12));
        grid.push(add(c.pos, n, c.r * (r * .96 + pull)));
      }
      const at = (i, j) => grid[Math.max(0, Math.min(V, j)) * (U + 1) + (i + U) % U];
      const face = (i, j) => { const n = unit(cross(add(at(i, j + 1), at(i, j - 1), -1), add(at(i + 1, j), at(i - 1, j), -1))), o = add(at(i, j), c.pos, -1); return dot(n, o) < 0 ? [-n[0], -n[1], -n[2]] : n; };
      for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) corner(at(i + x, j + y), face(i + x, j + y), c.i, -1, 0, c.i, c.i, 1);
    }
    for (const [a, b, n] of ties) {
      await rest();
      const A = cells[a], B = cells[b], d = dice(A.path + B.path), v = add(B.pos, A.pos, -1), len = Math.hypot(...v), dir = unit(v), side = unit(cross(dir, [0, 0, 1])), up = cross(side, dir), arch = (d() - .5) * .34 * len;
      for (let s = 0; s < Math.min(4, 1 + n); s++) {
        const o = d() * 6.28, f = 4 + d() * 4, w = (.022 + .02 * d()) * k, ph = d();
        const way = (t) => { const h = Math.sin(Math.PI * t); return add(add(add(A.pos, v, t), side, h * arch + h * w * Math.sin(t * f + o)), up, h * w * Math.cos(t * f * .8 + o) * 1.6); };
        if (s < 2) for (let q = 0; q < 2; q++) runs.push({ way, a, b, ph: ph + q / 2 + d() * .2, pace: (s ? -1 : 1) * (.05 + d() * .03) / Math.max(.5, len), size: .034 * k });
        tube(way, (t) => .0042 * k * (1 + 1.5 * Math.abs(2 * t - 1) ** 6), a, { segs: 34, sides: 5, ph, a, b, light: 1.25 });
      }
    }
    const d = dice('dust');
    for (const n of map.loose) { const p = [(d() * 2 - 1) * (wide - .12), d() * 1.6 - .78, d() - .7]; spots.push({ pos: p, note: n, cell: -1 }); glow(p, .026 * k, 6, -1, .9, d()); glow(p, .07 * k, 6, -1, .25, d()); }
    for (let i = 0; i < 90; i++) glow([(d() * 2 - 1) * wide * 1.1, d() * 2.2 - 1.1, d() * 1.8 - 1.3], .005 + d() * .008, 6, -1, .1 + d() * .34, d(), 2);
    return { tubes: new Float32Array(tubes), dots: new Float32Array(dots), spots, runs };
  }

  // ---------- drawing ----------
  const FAR = 4.6; // how far the camera stands
  const MOVE = `uniform vec2 look;uniform float wide,time,zoom;uniform vec3 mid;
vec4 put(vec3 p){p-=mid;float c=cos(look.x),s=sin(look.x);p=vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);c=cos(look.y);s=sin(look.y);p=vec3(p.x,p.y*c-p.z*s,p.z*c+p.y*s);return vec4(p.x*zoom/wide,p.y*zoom,0.,max(.15,1.-p.z/${FAR.toFixed(1)}));}
vec3 sway(float u,float ph){float t=time*.7+ph*40.;return vec3(sin(t),cos(t*.83),sin(t*.61))*.011*u*u;}`;
  const COLOR = 'uniform vec3 ink[9];vec3 hue(float i){return ink[int(i)%9];}uniform float hot,heat;float lit(float a,float b){return hot<0.?1.:mix(1.,(abs(a-hot)<.5||abs(b-hot)<.5)?1.35:.28,heat);}';
  const TV = `#version 300 es
precision highp float;layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec3 x;layout(location=3)in vec3 y;out vec3 N,E,C;out float U,P,L;${MOVE}${COLOR}
void main(){float u=x.y;vec3 q=p+(u<0.?vec3(0):y.x==y.y?sway(u,x.z):sway(sin(u*3.14159),x.z));gl_Position=put(q);float c=cos(look.x),s=sin(look.x);N=vec3(n.x*c+n.z*s,n.y,n.z*c-n.x*s);E=vec3(0,0,1);U=u;P=x.z;
C=y.x==y.y?hue(x.x):hue(y.y);L=y.z*lit(y.x,y.y)*clamp(1.+q.z*.55,.45,1.4);if(y.x!=y.y)L*=1.3;}`;
  const TF = `#version 300 es
precision highp float;in vec3 N,E,C;in float U,P,L;out vec4 o;uniform float time;
void main(){float f=1.-abs(dot(normalize(N),E)),v;vec3 c;
if(U<0.){v=.15+.42*pow(f,2.);c=mix(C,vec3(1),.35*pow(f,6.));}
else{float w=fract(time*.11+P)*1.5-.25,z=exp(-pow((U-w)*13.,2.));v=.24+.36*f+z*.35;c=mix(C,vec3(1),.25*z);}
o=vec4(c*v*L*.6,1);}`;
  const DV = `#version 300 es
precision highp float;layout(location=0)in vec3 p;layout(location=1)in vec3 q;layout(location=2)in vec3 x;layout(location=3)in vec2 y;out vec2 Q;out vec3 C;out float K;${MOVE}${COLOR}
void main(){Q=q.xy;vec3 a=p;float b=1.;if(y.y>1.5){a+=vec3(sin(time*.11+y.x*50.),cos(time*.09+y.x*80.),0)*.05;b=.55+.45*sin(time*.9+y.x*60.);}else{a+=sway(y.y,y.x);b=.86+.14*sin(time*1.3+y.x*30.);}
vec4 s=put(a);s.xy+=q.xy*q.z*zoom/vec2(wide,1);gl_Position=s;C=hue(x.x)*x.z*b*lit(x.y,x.y)*.6;K=y.y==1.||y.y==0.?1.:0.;}`;
  const DF = `#version 300 es
precision highp float;in vec2 Q;in vec3 C;in float K;out vec4 o;void main(){float r=dot(Q,Q),m=smoothstep(.34,.22,r);o=vec4(mix(C*max(0.,exp(-r*3.6)-.027),mix(C,vec3(.6),.3)*m+C*.35*max(0.,1.-r)*(1.-m),K),1);}`;
  const QV = '#version 300 es\nlayout(location=0)in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}';
  const BF = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D img;uniform vec2 way;
void main(){vec3 c=texture(img,v).rgb*.204;c+=(texture(img,v+way*1.41).rgb+texture(img,v-way*1.41).rgb)*.304;c+=(texture(img,v+way*3.29).rgb+texture(img,v-way*3.29).rgb)*.094;o=vec4(c,1);}`;
  const EF = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D img,b1,b2;
void main(){vec3 c=texture(img,v).rgb*1.55+texture(b1,v).rgb*.75+texture(b2,v).rgb*.95;float m=dot(c,vec3(.3,.5,.2));c=max(vec3(0),mix(vec3(m),c,1.4));c=1.-exp(-c*1.15);o=vec4(c,max(c.r,max(c.g,c.b)));}`;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const rgb = (css) => { const m = /^#(..)(..)(..)$/.exec(css.trim()); return m ? m.slice(1).map(x => parseInt(x, 16) / 255) : [.3, .6, 1]; }, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  // onFrame(place) after each picture: place(point) → [x, y] in pixels of the card
  function drawing(canvas, onFrame) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh); } gl.linkProgram(p); return { p, at: {} }; };
    const P = { tube: prog(TV, TF), dot: prog(DV, DF), blur: prog(QV, BF), end: prog(QV, EF) }, fast = gl.getExtension('KHR_parallel_shader_compile');
    const U = (q, n) => (q.at[n] !== undefined ? q.at[n] : q.at[n] = gl.getUniformLocation(q.p, n));
    const shapeOf = (sizes, per) => { const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); let at = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, per * 4, at * 4); at += n; }); return { vao, buf, n: 0, per }; };
    const tubes = shapeOf([3, 3, 3, 3], TUBE), dots = shapeOf([3, 3, 3, 2], DOT), beads = shapeOf([3, 3, 3, 2], DOT), full = shapeOf([2], 2);
    const fill = (s, data) => { gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); s.n = data.length / s.per; };
    fill(full, new Float32Array([-1, -1, 3, -1, -1, 3]));
    let runs = [], W = 0, H = 0, soft = null, room = {}, alive = true, ok = false, raf = 0, last = 0, time = Math.random() * 60, ink = null, inkAt = -1e9, hot = -1, heat = 0, goal = 0, look = [0, 0], aim = [0, 0], wide = 1.5, near = false, resting = false;
    // the big map (brain-full.js): turned by hand, zoomed, with `mid` in the middle. On the card all of it stays at rest
    const view = { turn: [0, 0], zoom: 1, mid: [0, 0, 0] }, goalView = { turn: [0, 0], zoom: 1, mid: [0, 0, 0] };
    const target = (w, h) => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, q, gl.LINEAR); for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
    function size(w, h) {
      for (const r of Object.values(room)) { gl.deleteTexture(r.t); gl.deleteFramebuffer(r.f); }
      if (soft) { gl.deleteRenderbuffer(soft.r); gl.deleteFramebuffer(soft.f); }
      canvas.width = W = w; canvas.height = H = h;
      soft = { r: gl.createRenderbuffer(), f: gl.createFramebuffer() };
      gl.bindRenderbuffer(gl.RENDERBUFFER, soft.r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), gl.RGBA8, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, soft.f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, soft.r);
      const q = (d) => [Math.max(1, w >> d), Math.max(1, h >> d)];
      room = { all: target(w, h), a: target(...q(2)), a2: target(...q(2)), b: target(...q(4)), b2: target(...q(4)) };
    }
    const pass = (q, to, imgs, way) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : W, to ? to.h : H); gl.useProgram(q.p); imgs.forEach(([n, r], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, r.t); gl.uniform1i(U(q, n), i); }); if (way) gl.uniform2f(U(q, 'way'), ...way); gl.bindVertexArray(full.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const place = (p) => { let [x, y, z] = add(p, view.mid, -1), c = Math.cos(look[0]), s = Math.sin(look[0]); [x, z] = [x * c + z * s, z * c - x * s]; c = Math.cos(look[1]); s = Math.sin(look[1]); [y, z] = [y * c - z * s, z * c + y * s]; const w = Math.max(.15, 1 - z / FAR) / view.zoom, r = Math.min(2, devicePixelRatio || 1); return [(x / wide / w * .5 + .5) * W / r, (.5 - y / w * .5) * H / r]; };
    function draw(now) {
      raf = 0;
      if (!alive || !ok || resting) return;
      const gap = now - last, busy = near || heat > .02;
      if (gap < (busy ? 14 : 30)) return next();
      last = now;
      const dt = Math.min(.1, gap / 1000), r = Math.min(2, devicePixelRatio || 1), w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r);
      if (w < 2 || h < 2 || !tubes.n) return next();
      if (w !== W || h !== H) size(w, h);
      if (now - inkAt > 1500) { inkAt = now; const s = getComputedStyle(canvas), [a, b, c, d] = [1, 2, 3, 4].map(i => rgb(s.getPropertyValue(`--c${i}`))), white = [1, 1, 1], pink = [1, .37, .66];
        ink = new Float32Array([mix(b, white, .62), b, c, a, d, mix(c, pink, .7), mix(a, white, .38), mix(b, d, .5), mix(a, c, .5)].flat()); }
      if (!still.matches) time += dt;
      heat += (goal - heat) * Math.min(1, dt * 9);
      const want = still.matches ? [0, 0] : [Math.sin(time * .17) * .13 + aim[0] * .16, Math.sin(time * .13) * .05 + aim[1] * .09];
      const quick = still.matches ? 1 : Math.min(1, dt * 7), ease = (a, b) => a.map((v, i) => v + (b[i] - v) * quick), was = view.turn;
      view.turn = ease(was, goalView.turn); view.mid = ease(view.mid, goalView.mid); view.zoom += (goalView.zoom - view.zoom) * quick;
      look = look.map((v, i) => { const own = v - was[i]; return own + (want[i] - own) * Math.min(1, dt * 3) + view.turn[i]; });
      const moving = new Float32Array(runs.length * 6 * DOT); let m = 0;
      for (const q of runs) { const u = (((time * q.pace + q.ph) % 1) + 1) % 1, p = q.way(u), on = Math.min(1, Math.min(u, 1 - u) * 9), id = hot === q.b ? q.b : q.a;
        for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { moving.set([p[0], p[1], p[2], x, y, q.size * (.5 + .5 * on), q.b, id, 1.5 * on, q.ph, 0], m); m += DOT; } }
      fill(beads, moving);
      gl.bindFramebuffer(gl.FRAMEBUFFER, soft.f); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (const [q, s] of [[P.tube, tubes], [P.dot, dots], [P.dot, beads]]) { if (!s.n) continue; gl.useProgram(q.p); gl.uniform2f(U(q, 'look'), ...look); gl.uniform1f(U(q, 'wide'), wide); gl.uniform1f(U(q, 'zoom'), view.zoom); gl.uniform3f(U(q, 'mid'), ...view.mid); gl.uniform1f(U(q, 'time'), time); gl.uniform1f(U(q, 'hot'), hot); gl.uniform1f(U(q, 'heat'), heat); gl.uniform3fv(U(q, 'ink'), ink); gl.bindVertexArray(s.vao); gl.drawArrays(gl.TRIANGLES, 0, s.n); }
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, soft.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, room.all.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      const { all, a, a2, b, b2 } = room;
      pass(P.blur, a2, [['img', all]], [2 / W, 0]); pass(P.blur, a, [['img', a2]], [0, 1 / a.h]); pass(P.blur, a2, [['img', a]], [2 / a.w, 0]); pass(P.blur, a, [['img', a2]], [0, 2 / a.h]);
      pass(P.blur, b2, [['img', a]], [1 / b.w, 0]); pass(P.blur, b, [['img', b2]], [0, 1 / b.h]); pass(P.blur, b2, [['img', b]], [2 / b.w, 0]); pass(P.blur, b, [['img', b2]], [0, 2 / b.h]);
      pass(P.end, null, [['img', all], ['b1', a], ['b2', b]]);
      onFrame(place, Math.min(2, devicePixelRatio || 1));
      canvas.parentElement.classList.add('live');
      if (!still.matches || heat !== goal && Math.abs(heat - goal) > .01) next();
    }
    const next = () => { if (alive && ok && !resting && !raf) raf = requestAnimationFrame(draw); };
    const ready = () => { if (!alive) return; if (fast && Object.values(P).some(q => !gl.getProgramParameter(q.p, fast.COMPLETION_STATUS_KHR))) return setTimeout(ready, 40);
      const bad = Object.entries(P).find(([, q]) => !gl.getProgramParameter(q.p, gl.LINK_STATUS));
      if (bad) { console.warn('[brain]', bad[0], gl.getProgramInfoLog(bad[1].p), gl.getAttachedShaders(bad[1].p).map(s => gl.getShaderInfoLog(s)).join('\n')); canvas.parentElement.classList.add('flat'); return; }
      ok = true; next(); };
    setTimeout(ready, 30);
    canvas.addEventListener('webglcontextlost', () => { ok = false; canvas.parentElement.classList.remove('live'); });
    const ro = new ResizeObserver(() => { last = 0; next(); }); ro.observe(canvas);
    return {
      show(g, w) { wide = w; gl.bindVertexArray(null); fill(tubes, g.tubes); fill(dots, g.dots); runs = g.runs; last = 0; next(); },
      light(cell) { if (cell >= 0) hot = cell; goal = cell >= 0 ? 1 : 0; next(); },
      aim(x, y, on) { aim = [x, y]; near = on; next(); }, place,
      rest(on) { resting = on; last = 0; next(); },
      get zoom() { return view.zoom; },
      turn(x, y) { const t = goalView.turn; goalView.turn = [t[0] + x, Math.max(-1.2, Math.min(1.2, t[1] + y))]; last = 0; next(); },
      // x, y: where the mouse is, -1…1; that place stays under it
      scale(by, x = 0, y = 0) {
        const z = goalView.zoom, n = goalView.zoom = Math.max(.7, Math.min(6, z * by)), k = 1 / z - 1 / n, u = x * wide * k, v = y * k, [a, b] = look;
        const q = [u, v * Math.cos(b), -v * Math.sin(b)], m = add(goalView.mid, [q[0] * Math.cos(a) - q[2] * Math.sin(a), q[1], q[2] * Math.cos(a) + q[0] * Math.sin(a)]), lim = Math.max(0, 1 - .8 / n);
        goalView.mid = [Math.max(-wide * lim, Math.min(wide * lim, m[0])), Math.max(-lim, Math.min(lim, m[1])), Math.max(-.6, Math.min(.6, m[2]))]; last = 0; next();
      },
      whole() { goalView.turn = [0, 0]; goalView.mid = [0, 0, 0]; goalView.zoom = 1; last = 0; next(); },
      fly(p, zoom) { goalView.mid = [...p]; goalView.zoom = zoom ?? goalView.zoom; last = 0; next(); },
      destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
    };
  }

  // ---------- the window to connect ----------
  function connect(ctx) {
    const from = document.activeElement, box = h('form', { class: 'modal brain-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Connect Obsidian', translate: 'no' }), back = h('div', { class: 'modal-backdrop open' }, box);
    const close = () => { back.remove(); window.removeEventListener('keydown', key, true); from?.focus?.({ preventScroll: true }); };
    const key = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); } };
    const field = h('input', { type: 'password', class: 'brain-key', id: 'brain-key', placeholder: 'Paste the key here', autocomplete: 'off', spellcheck: 'false' });
    const note = h('p', { class: 'brain-note', role: 'status' }), go = h('button', { type: 'submit', class: 'pill pill-accent' }, 'Connect');
    box.append(h('h3', {}, 'Connect Obsidian'),
      h('ol', { class: 'brain-steps' }, h('li', {}, 'In Obsidian, press ⌘ , and open ', h('b', {}, 'Local REST API'), ' at the bottom left.'), h('li', {}, 'Turn on ', h('b', {}, 'Enable non-encrypted (HTTP) server'), '. It only answers programs on this Mac.'), h('li', {}, 'Copy the ', h('b', {}, 'API key'), ' and paste it here.')),
      h('label', { for: 'brain-key' }, 'API key'), field, note,
      h('p', { class: 'brain-small' }, 'The key stays in this browser. The map reads note titles and links. A note’s text is read only when you open it here, and changed only when you press Save. Searches from your hub are saved as new notes: the brain button in the search bar pauses that.'),
      h('div', { class: 'modal-actions' }, h('button', { type: 'button', class: 'pill', onclick: close }, 'Cancel'), go));
    box.addEventListener('submit', async (e) => {
      e.preventDefault();
      const value = field.value.trim().replace(/^(Authorization:\s*)?Bearer\s+/i, '');
      if (!/^[\x21-\x7e]{16,}$/.test(value)) { note.textContent = value ? 'That does not look like the whole key. Copy it again.' : 'Paste the key first.'; return field.focus(); }
      go.disabled = true; note.textContent = 'Asking Obsidian…';
      try {
        // Chrome asks once; an older loaded copy of the extension does not know this address yet
        if (Store.hasChrome && chrome.permissions?.request) await chrome.permissions.request(ORIGINS).catch(() => {});
        const notes = await readNotes(value);
        await Store.set('brainKey', value); await Store.set('brain', { at: Date.now(), notes });
        window.dispatchEvent(new Event(CHANGED)); close(); ctx.toast(notes.length === 1 ? 'Connected: 1 note' : `Connected: ${notes.length} notes`);
      } catch (err) {
        go.disabled = false;
        note.textContent = err.key ? 'Obsidian did not accept that key. Copy it again.' : err.closed ? 'No answer. Check that Obsidian is open and step 2 is turned on.' : 'That did not work: ' + err.message;
      }
    });
    back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
    window.addEventListener('keydown', key, true);
    document.body.append(back); field.focus();
  }

  window.Brain = { call, shape, nameOf, CHANGED, build, drawing, readNotes, clean, SAMPLE, connect };

  // ---------- the card ----------
  Widgets.brain = {
    title: 'Neurons',
    size: { w: 10, h: 8 }, min: { w: 5, h: 4 },
    defaults: { glass: true },
    settings: [GLASS_SETTING],
    render(body, data, ctx) {
      let alive = true, art = null, map = null, geo = null, key = '', shown = '', shownWide = 0, over = null, timer = 0, lastRun = 0, sizing = 0;
      const canvas = h('canvas', { 'aria-hidden': 'true' }), names = h('div', { class: 'brain-names' }), tip = h('div', { class: 'brain-tip', hidden: true }), foot = h('div', { class: 'brain-foot' });
      const root = h('div', { class: 'w-brain', translate: 'no' }, canvas, names, tip, foot);
      body.append(root);

      const openNote = async (n) => {
        if (!key) return connect(ctx);
        try { await call('/open/' + n.path.split('/').map(encodeURIComponent).join('/'), { method: 'POST' }, key); ctx.toast(`“${n.name}” is open in Obsidian`); } catch (e) { ctx.toast(e.closed ? 'Open Obsidian first' : 'Obsidian could not open that note'); }
      };
      function point(spot) { // light up what is under the mouse
        if (spot === over) return;
        over = spot; root.classList.toggle('on', !!spot); tip.hidden = !spot; art?.light(spot ? spot.cell : -1);
        for (const b of names.children) b.classList.toggle('dim', !!spot && spot.cell >= 0 && +b.dataset.i !== spot.cell);
        if (!spot) return;
        const n = spot.note, near = [...n.near].map(nameOf), text = near.length ? `Linked with ${near.slice(0, 4).join(', ')}${near.length > 4 ? ` and ${near.length - 4} more` : ''}` : 'Not linked yet';
        tip.replaceChildren(h('b', {}, n.name), h('span', {}, text)); follow(art.place);
      }
      function follow(place) {
        for (const b of names.children) { const c = map.cells[+b.dataset.i], [x, y] = place(c.pos), [, y2] = place([c.pos[0], c.pos[1] - c.r, c.pos[2]]); b.style.transform = `translate(${x.toFixed(1)}px, ${(y2 + 5).toFixed(1)}px) translateX(-50%)`; if (!y) b.style.transform = ''; }
        if (!over) return;
        const [x, y] = place(over.pos), w = tip.offsetWidth, t = tip.offsetHeight, W = root.clientWidth, up = y - t - 16;
        tip.style.transform = `translate(${Math.max(6, Math.min(W - w - 6, x - w / 2)).toFixed(1)}px, ${(up > 4 ? up : y + 20).toFixed(1)}px)`;
      }
      const under = (e) => {
        if (!geo || !art) return null;
        const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, unitPx = r.height / 2; let best = null, d0 = 1e9;
        for (const s of geo.spots) { const [a, b] = art.place(s.pos), d = Math.hypot(a - x, b - y) - (s.r ? s.r * unitPx * .8 : 0), lim = s.r ? 4 : 18; if (d < lim && d < d0) { d0 = d; best = s; } }
        return best;
      };
      canvas.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); art?.aim((e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1, true); const s = under(e); canvas.style.cursor = s ? 'pointer' : ''; point(s); });
      root.addEventListener('pointerleave', () => { art?.aim(0, 0, false); point(null); });
      const big = (note) => BrainFull.open({ from: root, toast: ctx.toast, note: key ? note : null });
      canvas.addEventListener('click', (e) => big(under(e)?.note.path)); ctx.full?.(() => big());
      const covered = (e) => art?.rest(e.detail); window.addEventListener('torii:full', covered); // no drawing under a full-screen window

      let turn = 0;
      async function paint(notes) {
        const r = canvas.clientWidth / (canvas.clientHeight || 1), text = JSON.stringify(notes);
        if (!alive || !art || !canvas.clientWidth || (text === shown && Math.abs(r - shownWide) < .01)) return;
        const mine = ++turn, m = shape(notes), g = await build(m, r, () => alive && mine === turn);
        if (!g || !alive || mine !== turn) return;
        point(null); map = m; geo = g; shown = text; shownWide = r;
        names.replaceChildren(...map.cells.map(c => h('button', { type: 'button', class: 'brain-name' + (c.i ? '' : ' big'), 'data-i': c.i, onclick: () => big(c.path), onpointerenter: () => point(geo.spots.find(s => s.note === c)), onfocus: (e) => { if (e.currentTarget.matches(':focus-visible')) point(geo.spots.find(s => s.note === c)); }, onblur: () => point(null) }, c.name)));
        art.show(geo, r);
      }
      const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`, link = (text, fn) => h('button', { type: 'button', class: 'brain-link', onclick: fn }, text);
      const say = (...x) => foot.replaceChildren(...x), ago = (at) => { const m = Math.round((Date.now() - at) / 60e3); return m < 2 ? 'just now' : m < 60 ? `${m} minutes ago` : m < 2880 ? count(Math.round(m / 60), 'hour') + ' ago' : count(Math.round(m / 1440), 'day') + ' ago'; };
      let notes = SAMPLE;
      const tied = (list) => list.reduce((s, n) => s + n.length - 2, 0);
      async function run() {
        clearTimeout(timer);
        if (!alive || document.hidden) return;
        lastRun = Date.now();
        const had = await Store.getMany({ brainKey: '', brain: null });
        if (!alive) return;
        key = typeof had.brainKey === 'string' ? had.brainKey : '';
        if (!key) { notes = SAMPLE; await paint(notes); if (!alive) return; say(h('span', {}, 'Sample notes'), link('Connect Obsidian', () => connect(ctx))); return; }
        const old = clean(had.brain?.notes);
        if (old.length) { notes = old; await paint(notes); if (!alive) return; if (!foot.childNodes.length) say(h('span', {}, `${count(notes.length, 'note')}, ${count(tied(notes), 'link')}`)); }
        try {
          const fresh = await readNotes(key);
          if (!alive) return;
          if (JSON.stringify(fresh) !== JSON.stringify(old)) await Store.set('brain', { at: Date.now(), notes: fresh });
          notes = fresh; await paint(notes); if (!alive) return;
          say(h('span', {}, notes.length ? `${count(notes.length, 'note')}, ${count(tied(notes), 'link')}` : 'No notes yet. Write one in Obsidian and it grows here.'));
        } catch (e) {
          if (!alive) return;
          if (!old.length) { notes = SAMPLE; await paint(notes); if (!alive) return; }
          if (e.key) say(h('span', {}, 'Obsidian wants a new key'), link('Connect again', () => connect(ctx)));
          else say(h('span', {}, old.length ? `Obsidian is closed. Map from ${ago(had.brain.at)}` : 'Sample notes. Open Obsidian to see yours.'), link('Try again', run));
        }
        clearTimeout(timer); timer = setTimeout(run, EVERY);
      }
      const seen = () => { if (!document.hidden && Date.now() - lastRun > 3000) run(); };
      const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200)); // the rest of the new tab comes first
      idle(() => {
        if (!alive) return;
        art = drawing(canvas, (place) => { if (map) follow(place); });
        if (!art) { root.classList.add('flat'); return say(h('span', {}, 'This browser cannot draw in 3D')); }
        run();
      }, { timeout: 1500 });
      const ro = new ResizeObserver(() => { clearTimeout(sizing); sizing = setTimeout(() => paint(notes), 160); }); ro.observe(canvas);
      document.addEventListener('visibilitychange', seen); window.addEventListener(CHANGED, run);
      ctx.menu((e) => {
        const s = e && e.target === canvas ? under(e) : null;
        return [...(s && key ? [[`Open “${s.note.name}” in Obsidian`, () => openNote(s.note)], null] : []), ...(key ? [['Refresh', run], ['Use another key', () => connect(ctx)], ['Disconnect Obsidian', async () => { await Store.set('brainKey', ''); await Store.set('brain', null); await window.Searches?.clear(); window.dispatchEvent(new Event(CHANGED)); ctx.toast('Obsidian disconnected. Your notes are untouched.'); }, 'danger']] : [['Connect Obsidian', () => connect(ctx)]])];
      });
      return { destroy() { alive = false; clearTimeout(timer); clearTimeout(sizing); ro.disconnect(); document.removeEventListener('visibilitychange', seen); window.removeEventListener(CHANGED, run); window.removeEventListener('torii:full', covered); art?.destroy(); } };
    },
  };
  Object.assign(Widgets.brain, { group: 'work', desc: 'Your Obsidian notes as glowing, linked neurons', icon: WI(`<circle cx="12" cy="12" r="3.600" ${F}/><circle cx="12" cy="12" r="3.600"/><path d="M9.300 9.600 5.500 6M14.800 9.800 19 7M12.800 15.500 14.500 20M8.800 13.600 4.500 16"/><circle cx="4.700" cy="5.200" r="1.200" fill="currentColor"/><circle cx="19.800" cy="6.500" r="1.200" fill="currentColor"/><circle cx="14.800" cy="20.800" r="1.200" fill="currentColor"/><circle cx="3.600" cy="16.500" r="1.200" fill="currentColor"/>`) });
})();
