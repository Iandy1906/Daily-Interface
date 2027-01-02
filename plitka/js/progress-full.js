// The Tasks and Habits cards on the full screen: glass orbs that fill with light as things get done. Loaded after pages.js and full.js, on the hub only.
// Tasks: one orb, a ring with one piece per task, beams from the tasks that are done, and the last 7 days (data.log, see TaskLog in widgets-more.js).
// Habits: an orb per habit filled by this week, its seven days around it, and the last 30 days.
// The window changes the card's own data and redraws the card; a change from the phone comes back the same way (torii:list). Styles: css/progress-full.css.
const Progress = (() => {
  const TAU = Math.PI * 2, FRAME = 1000 / 32, EVENT = 'torii:list';
  const rgb = (c) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), rgba = (c, a) => `rgba(${rgb(c)},${a})`;
  const back = (n, from = new Date()) => { const d = new Date(from); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
  const ago = (key) => Math.round((back(0) - new Date(key + 'T12:00')) / 864e5); // days since a day
  const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
  const day = (d, o) => d.toLocaleDateString(I18N.locale(), o);
  const up = (good, text) => h('span', { class: good ? 'pf-up' : 'pf-dn' }, text);
  const cards = new Map(); // card id → its newest { data, ctx }: a redraw makes new ones

  // ---------- the glass ball with glowing liquid ----------
  // L — how high the liquid stands, A — how strong the waves are, a and b — its two colors, g — the dark glass
  const SHADER = `precision highp float;uniform vec2 R;uniform float T,L,A;uniform vec3 a,b,g;
float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float w(vec2 q){return A*(sin(q.x*4.+T*2.1)*.5+sin(q.y*5.-T*1.7+q.x*2.)*.35+sin((q.x+q.y)*9.+T*3.1)*.15);}
void main(){vec2 p=(gl_FragCoord.xy/R*2.-1.)*1.35;float r=length(p),px=2.7/R.x;vec3 c=a*exp(-max(r-1.,0.)*7.5)*.5;float al=exp(-max(r-1.,0.)*7.5)*.25;c*=smoothstep(1.35,1.15,r);al*=smoothstep(1.35,1.15,r);
if(r<1.){float t=.3;vec3 d=vec3(0,-sin(t),-cos(t)),u=vec3(0,cos(t),-sin(t)),o=vec3(p.x,0,0)+u*p.y;float z=sqrt(1.-r*r);vec3 P0=o-d*z,N=P0;float ds=2.*z/20.,tr=1.;vec3 I=g*.35;float hit=0.;vec3 S=P0;float was=P0.y-L-w(P0.xz);
for(int i=0;i<20;i++){vec3 q=P0+d*ds*(float(i)+.5+.5*h(vec3(p*91.,1.)));float y=q.y-L-w(q.xz);if(y<0.){if(was>0.&&hit==0.){hit=1.;vec3 s0=q-d*ds*1.6,s1=q;for(int j=0;j<7;j++){vec3 m=(s0+s1)*.5;if(m.y-L-w(m.xz)>0.)s0=m;else s1=m;}S=s1;}vec3 k=q*vec3(2.4,1.7,2.4)+vec3(sin(q.y*3.+T*.5)*.5,-T*.32,T*.12);float f=n(k)*.62+n(k*2.3+4.)*.38;float v=1.-smoothstep(.0,.16,abs(f-.5)),den=(.55+.9*f)*ds*1.7;vec3 e=a*(.10+.34*f)+mix(a,b,.55)*pow(v,3.)*1.15+b*pow(smoothstep(.55,.8,f),2.)*1.3+b*exp(y*9.)*.55+a*exp(-dot(q+vec3(0,.35,0),q+vec3(0,.35,0))*5.)*.5;I+=tr*den*e;tr*=exp(-den*.95);}was=y;}
if(hit>.5){float e=.02;vec3 m=normalize(vec3(w(S.xz)-w(S.xz+vec2(e,0)),e,w(S.xz)-w(S.xz+vec2(0,e))));float sp=pow(max(dot(reflect(d,m),normalize(vec3(-.35,.8,-.45))),0.),18.);float l=length(S.xz);I=I*.8+b*.16+mix(a,b,.6)*pow(clamp(.5+.5*m.x*3.,0.,1.),2.)*.3+vec3(1)*sp*.5;I+=(b*.85+.15)*smoothstep(.93,1.,length(S))*1.1;}
for(int i=0;i<12;i++){float k=float(i),s=.02+.022*fract(k*.73),x=sin(k*2.4)*.62+sin(T*1.3+k)*.03,lo=-sqrt(1.-x*x)*.93,y=mix(lo,L*.95,fract(T*(.07+.05*fract(k*.41))+k*.37));if(L>lo){float q=length(p-vec2(x,y));I+=mix(b,vec3(1),.6)*(smoothstep(px*1.6,0.,abs(q-s))*.55+smoothstep(s,0.,q)*.16);}}
float fr=pow(1.-max(dot(N,-d),0.),2.4);I+=mix(a,vec3(1),.08)*fr*1.05;vec3 rf=reflect(d,N);float an=atan(p.y,p.x);I+=vec3(1)*smoothstep(.055,0.,abs(r-.885))*smoothstep(.62,.1,abs(an-2.25))*.75+vec3(1)*smoothstep(.04,0.,abs(r-.9))*smoothstep(.16,.02,abs(an-1.36))*.5+mix(a,vec3(1),.3)*smoothstep(.03,0.,abs(r-.91))*smoothstep(.7,.1,abs(an+.75))*.4;I+=b*pow(max(dot(N,normalize(vec3(.55,-.75,.3))),0.),7.)*.55;I+=a*smoothstep(.07,0.,abs(r-.975))*.55;
float lm=max(I.r,max(I.g,I.b));I*=(1.-exp(-lm*1.35))/max(lm,.001);I+=max(lm-1.3,0.)*.18;float ed=smoothstep(1.,1.-px*1.5,r);c=mix(c,I,ed);al=mix(al,.93,ed);}
gl_FragColor=vec4(c,clamp(max(al,max(c.r,max(c.g,c.b))*.6),0.,1.));}`;
  function glass() {
    const c = document.createElement('canvas'), gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return null;
    const later = gl.getExtension('KHR_parallel_shader_compile'), pr = gl.createProgram();
    for (const [t, text] of [[gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}'], [gl.FRAGMENT_SHADER, SHADER]]) { const s = gl.createShader(t); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(pr, s); }
    gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr);
    let U = null, bad = false;
    // asked only when the graphics card has finished, so opening never freezes
    function ready() {
      if (U || bad || gl.isContextLost()) return !!U && !gl.isContextLost();
      if (later && !gl.getProgramParameter(pr, later.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { bad = true; console.warn('[progress]', gl.getProgramInfoLog(pr)); return false; }
      gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      U = Object.fromEntries([...'RTLAabg'].map(k => [k, gl.getUniformLocation(pr, k)]));
      return true;
    }
    return {
      ready, broken: () => bad || gl.isContextLost(),
      draw(g, x, y, r, o, time, c1, c2, base) {
        const n = Math.min(720, Math.round(r * 2.7 * Math.min(1.5, devicePixelRatio || 1))), one = (v) => v / 255;
        if (c.width !== n) c.width = c.height = n;
        gl.viewport(0, 0, n, n); gl.uniform2f(U.R, n, n); gl.uniform1f(U.T, time); gl.uniform1f(U.L, -1.08 + 2.1 * Math.max(0, Math.min(1.02, o.v))); gl.uniform1f(U.A, Math.min(.22, o.a));
        gl.uniform3fv(U.a, rgb(c1).map(one)); gl.uniform3fv(U.b, rgb(c2).map(one)); gl.uniform3fv(U.g, base.map(one));
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
        g.drawImage(c, x - r * 1.35, y - r * 1.35, r * 2.7, r * 2.7);
      },
      end: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
    };
  }
  // no WebGL, or the shader is still being built: a flat ball with the same level
  function plain(g, x, y, r, o, c1, c2) {
    g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.fillStyle = rgba(c1, .1); g.fillRect(x - r, y - r, r * 2, r * 2);
    const top = y + r - 2 * r * Math.max(0, Math.min(1, o.v)), f = g.createLinearGradient(0, top, 0, y + r); f.addColorStop(0, rgba(c2, .75)); f.addColorStop(1, rgba(c1, .5)); g.fillStyle = f; g.fillRect(x - r, top, r * 2, y + r - top);
    g.restore(); stroke(g, c1, 2, .8, () => g.arc(x, y, r, 0, TAU));
  }
  const stroke = (g, c, width, alpha, path) => { g.strokeStyle = rgba(c, alpha); g.lineWidth = width; g.beginPath(); path(); g.stroke(); };
  // the light it floats over
  function floor(g, x, y, r, c) {
    const d = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.25); d.addColorStop(0, rgba(c, .5)); d.addColorStop(1, rgba(c, 0));
    g.globalCompositeOperation = 'lighter'; g.save(); g.translate(x, y); g.scale(1, .17); g.fillStyle = d; g.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6); g.restore();
    [.62, .86, 1.12].forEach((k, i) => stroke(g, c, 1.5, .6 - .17 * i, () => g.ellipse(x, y, r * k, r * k * .17, 0, 0, TAU))); g.globalCompositeOperation = 'source-over';
  }
  const level = () => ({ v: 0, to: 0, speed: 0, a: .14 }); // liquid on a spring; a — waves, they settle
  const splash = (o) => { o.a = .2; };

  // ---------- what both windows share ----------
  // view(box, tools) → { paint(), measure(), draw(g, dt, now), levels() }
  function show(id, label, from, view) {
    Full.open({ label, cls: 'pf', from, make(box, close) {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches || !cards.get(id).ctx.settings().motion, ball = glass(), fx = h('canvas', { class: 'pf-fx', 'aria-hidden': 'true' });
      const now = { time: 3, c: [], base: [5, 12, 36], still, today: dayKey() };
      let raf = 0, last = 0, colors = 0, alive = true, dirty = true;
      function palette() {
        const s = getComputedStyle(box), c = [1, 2, 3, 4].map(i => s.getPropertyValue('--c' + i).trim()).map(x => /^#[0-9a-f]{6}$/i.test(x) ? x : '#4c9dff');
        const base = s.getPropertyValue('--base').split(',').map(Number);
        if (base.length === 3 && base.every(Number.isFinite)) now.base = base;
        if (c.join() !== now.c.join()) { now.c = c; dirty = true; }
      }
      now.ball = (g, x, y, r, o, c1, c2) => ball?.ready() ? ball.draw(g, x, y, r, o, now.time, c1, c2, now.base) : plain(g, x, y, r, o, c1, c2);
      const tools = {
        now, close, fx,
        data: () => cards.get(id).data, toast: (...a) => cards.get(id).ctx.toast(...a),
        save() { const { ctx } = cards.get(id); ctx.save(); ctx.rerender(); }, // the card redraws and tells this window (EVENT)
        redraw() { dirty = true; },
        closer: () => h('button', { type: 'button', class: 'fb', onclick: close }, 'Close'),
        // where an element is, in the canvas's own pixels (the window may still be growing out of its card)
        at(e) { const a = e.getBoundingClientRect(), b = fx.getBoundingClientRect(), k = fx.clientWidth / (b.width || 1); return { x: (a.x - b.x) * k, y: (a.y - b.y) * k, w: a.width * k, h: a.height * k }; },
      };
      const v = view(box, tools);
      box.prepend(fx);
      const size = () => { const d = Math.min(2, devicePixelRatio || 1); fx.width = Math.round(fx.clientWidth * d); fx.height = Math.round(fx.clientHeight * d); fx.getContext('2d').setTransform(d, 0, 0, d, 0, 0); v.fit?.(); v.measure(); dirty = true; frame(performance.now()); };
      function frame(t) {
        if (t - colors > 1000) { colors = t; palette(); if (dayKey() !== now.today) { now.today = dayKey(); update(); } }
        const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); last = t;
        for (const o of v.levels()) if (still) { o.v = o.to; o.a = .03; } else { o.speed += ((o.to - o.v) * 26 - o.speed * 5.2) * dt; o.v += o.speed * dt; o.a += (.028 - o.a) * dt * 1.1; }
        if (!still) now.time += dt;
        const g = fx.getContext('2d'); g.clearRect(0, 0, fx.clientWidth, fx.clientHeight); v.draw(g, dt, now);
        dirty = !!ball && !ball.ready() && !ball.broken();
      }
      function tick(t) { if (!alive) return; raf = requestAnimationFrame(tick); if (t - last < FRAME - 4) return; if (!still || dirty) frame(t); else if (t - colors > 1000) { colors = t; palette(); } }
      const update = () => { v.paint(); v.measure(); dirty = true; };
      const changed = (e) => { if (e.detail === id) cards.has(id) ? update() : close(); };
      palette(); v.paint();
      const ro = new ResizeObserver(size); ro.observe(fx);
      window.addEventListener(EVENT, changed); raf = requestAnimationFrame(tick);
      return { destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener(EVENT, changed); ball?.end(); } };
    } });
  }
  // ‹ 1/2 › when not everything fits
  function pager(flip) {
    const num = h('span'), btn = (d, name, sign) => h('button', { type: 'button', class: 'fb', 'aria-label': name, onclick: () => flip(d) }, sign);
    const a = btn(-1, 'Previous page', '‹'), b = btn(1, 'Next page', '›'), el = h('div', { class: 'pf-pages', hidden: true }, a, num, b);
    return { el, set(page, count) { el.hidden = count < 2; num.textContent = `${page + 1}/${count}`; a.disabled = page <= 0; b.disabled = page >= count - 1; } };
  }
  const adder = (text, add) => {
    const box = h('input', { type: 'text', class: 'pf-in', placeholder: '+ ' + text, 'aria-label': text, maxlength: '200', spellcheck: 'false' });
    box.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.isComposing || !box.value.trim()) return; const t = box.value.trim(); box.value = ''; add(t); });
    return box;
  };
  // rows of small lights: columns → [{ cls, title, label, lights: [color or null] }]
  const lights = (el, columns) => el.replaceChildren(...columns.map(c => h('div', { class: c.cls || '', title: c.title }, ...c.lights.map(k => { const i = h('i', { class: k.on ? 'on' : '' }); if (k.color) i.style.setProperty('--k', k.color); return i; }), h('small', {}, c.label))));

  // ---------- tasks ----------
  const tasks = (box, t) => {
    const say = h('p'), big = h('b'), small = h('span'), num = h('div', { class: 'pf-num' }, big, small), hold = h('div', { class: 'pf-hold' }, num), list = h('div', { class: 'pf-list' });
    const week = h('div', { class: 'pf-led wide' }), total = h('p'), orb = level(), lit = new Map(), pages = pager((d) => { page += d; draw(); });
    let page = 0, per = 7, sig = '', rows = [], parts = [], flash = 0, started = false, go = '', O = null, spots = [];
    const input = adder('Add a task', (text) => { const it = { id: uid(), text, done: false }; t.data().items.push(it); go = it.id; t.save(); });
    const side = h('div', { class: 'pf-side' }, list, h('div', { class: 'pf-add' }, input, pages.el));
    box.classList.add('pf-tasks');
    box.append(h('header', { class: 'pf-head' }, h('div', {}, h('h1', {}, 'Today'), say), t.closer()), h('div', { class: 'pf-mid' }, hold, side), h('footer', { class: 'pf-foot' }, h('div', {}, h('h3', {}, 'Last 7 days'), total), week));
    Pages.wheel(side, (d) => { if (!pages.el.hidden) { page += d; draw(); } });
    const mine = () => t.data().items.filter(i => !i.done || i.on === t.now.today); // what was finished on other days is over
    const draw = () => { api.paint(); api.measure(); t.redraw(); };
    const api = {
      fit() { const was = per; per = Math.max(2, Math.floor((side.clientHeight - 68) / 50)); if (per !== was) { sig = ''; api.paint(); } },
      levels: () => [orb],
      paint() {
        const all = mine(), today = t.now.today, log = t.data().log || {}, ids = log[today] || [], gone = ids.filter(id => !all.some(i => i.id === id)); // finished and already cleared away
        const done = ids.length, count = all.filter(i => !i.done).length + done, left = count - done;
        parts = [...gone.map(id => ({ id, done: true })), ...all];
        const to = count ? done / count : 0;
        if (started && to > orb.to + .001) { splash(orb); flash = 1; }
        orb.to = to; started = true;
        big.textContent = `${done}/${count}`; big.classList.toggle('long', big.textContent.length > 4); small.textContent = count && !left ? 'all done' : 'done today';
        say.textContent = !count ? 'Nothing here yet. Add a task and it fills the orb.' : !left ? 'Everything is done. Full power.' : `${many(left, 'task')} left. Each one fills the orb.`;
        const n = Math.max(1, Math.ceil(all.length / per));
        if (go) { const i = all.findIndex(x => x.id === go); if (i >= 0) page = Math.floor(i / per); go = ''; }
        page = Math.max(0, Math.min(n - 1, page)); pages.set(page, n);
        const shown = all.slice(page * per, page * per + per), s = shown.map(i => i.id).join() + page;
        if (s !== sig) {
          sig = s;
          rows = shown.map((i, k) => {
            const find = () => t.data().items.find(x => x.id === i.id), text = h('span');
            const main = h('button', { type: 'button', class: 'pf-task', onclick: () => { const it = find(); if (it) { it.done = !it.done; TaskLog.stamp(t.data()); t.save(); } } }, h('i'), text, h('em', {}, String(page * per + k + 1).padStart(2, '0')));
            const del = h('button', { type: 'button', class: 'pf-x', title: 'Delete', 'aria-label': 'Delete', html: SVG.x, onclick: () => {
              const d = t.data(), at = d.items.findIndex(x => x.id === i.id), it = d.items[at]; if (!it) return;
              d.items.splice(at, 1); t.save(); input.focus({ preventScroll: true });
              t.toast('Task deleted', 'Undo', () => { t.data().items.splice(at, 0, it); t.save(); });
            } });
            return { id: i.id, text, main, el: h('div', { class: 'pf-row' }, main, del) };
          });
          list.replaceChildren(...rows.map(r => r.el));
        }
        shown.forEach((i, k) => { const r = rows[k]; if (r.text.textContent !== i.text) { r.text.textContent = i.text; r.main.title = i.text; } r.main.classList.toggle('on', !!i.done); r.main.setAttribute('aria-pressed', !!i.done); });
        const days = [6, 5, 4, 3, 2, 1, 0].map(b => { const d = back(b), v = (log[dayKey(d)] || []).length; return { d, v, now: !b }; }), sum = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += (log[dayKey(back(i))] || []).length; return s; };
        const most = Math.max(...days.map(x => x.v)), top = Math.max(7, Math.min(12, most)), k = most > top ? top / most : 1;
        lights(week, days.map(x => ({ cls: x.now ? 'now' : '', title: `${day(x.d, { weekday: 'long', month: 'short', day: 'numeric' })}: ${many(x.v, 'task')} done`, label: `${x.now ? 'Today' : day(x.d, { weekday: 'short' })} · ${x.v}`, lights: Array.from({ length: top }, (_, j) => ({ on: top - j <= Math.ceil(x.v * k) })) })));
        const w = sum(0, 7), before = sum(7, 14), since = t.data().since, age = since ? ago(since) : 0;
        total.replaceChildren(...(age >= 13 ? [`${many(w, 'task')} done, `, w === before ? 'the same as' : up(w > before, `${Math.abs(w - before)} ${w > before ? 'more' : 'fewer'}`), w === before ? ' the week before' : ' than the week before'] : [`${many(w, 'task')} done. Counting since ${age ? day(new Date(since + 'T12:00'), { month: 'short', day: 'numeric' }) : 'today'}.`]));
      },
      measure() {
        const a = t.at(hold); const r = Math.max(40, Math.min(a.w * .35, a.h * .385)); O = { x: a.x + a.w * .5, y: a.y + a.h * .485, r, floor: a.y + a.h - r * .22 };
        num.style.setProperty('--r', O.r + 'px');
        spots = rows.map(r => { const b = t.at(r.main); return { id: r.id, x: b.x + 4, y: b.y + b.h / 2 }; });
      },
      draw(g, dt, { c, time, still, ball }) {
        if (!O) return;
        const { x, y, r } = O; flash = still ? 0 : Math.max(0, flash - dt * .8);
        for (const p of parts) { const was = lit.get(p.id) ?? (p.done ? 1 : 0), to = p.done ? 1 : 0; lit.set(p.id, still ? to : was + (to - was) * Math.min(1, dt * 5)); }
        floor(g, x, O.floor, r * 1.1, c[0]); g.globalCompositeOperation = 'lighter';
        spots.forEach((s, i) => {
          const on = lit.get(s.id) || 0, an = (i - (spots.length - 1) / 2) * Math.min(.27, 1.9 / spots.length), x1 = x + Math.cos(an) * r * 1.2, y1 = y + Math.sin(an) * r * 1.2, mx = (x1 + s.x) / 2, path = () => { g.moveTo(x1, y1); g.bezierCurveTo(mx, y1, mx, s.y, s.x, s.y); };
          stroke(g, c[0], 1.2, .3, path);
          if (on < .02) return;
          stroke(g, c[0], 9, .16 * on, path); stroke(g, c[1], 2.4, .9 * on, path);
          // two sparks run from the task into the orb
          for (let k = 0; k < 14; k++) {
            const u = 1 - ((time * .28 + (k % 2) / 2 + i * .13 - (k >> 1) * .012 + 1) % 1), v = 1 - u, z = 1 - (k >> 1) / 8, px = v * v * v * x1 + 3 * v * v * u * mx + 3 * v * u * u * mx + u * u * u * s.x, py = v * v * v * y1 + 3 * v * v * u * y1 + 3 * v * u * u * s.y + u * u * u * s.y;
            g.fillStyle = `rgba(255,255,255,${.75 * z * on})`; g.beginPath(); g.arc(px, py, 2.6 * z, 0, TAU); g.fill(); g.fillStyle = rgba(c[1], .13 * z * on); g.beginPath(); g.arc(px, py, 7 * z, 0, TAU); g.fill();
          }
        });
        // the ring: one piece per task
        const n = parts.length || 1, gap = n === 1 ? 0 : Math.min(.07, TAU / n * .3);
        for (let i = 0; i < n; i++) {
          const on = lit.get(parts[i]?.id) || 0, a = -Math.PI / 2 + i / n * TAU + gap / 2, e = a + TAU / n - gap, path = () => g.arc(x, y, r * 1.15, a, e);
          g.lineCap = n > 24 ? 'butt' : 'round'; stroke(g, c[0], 7, .16, path); if (on > .02) { stroke(g, c[1], 17, .2 * on, path); stroke(g, c[1], 7, on, path); } g.lineCap = 'butt';
        }
        stroke(g, c[0], 1.2, .5, () => { for (let i = 0; i < 90; i++) { const a = i / 90 * TAU + (still ? 0 : time * .03), e = i % 5 ? 1.25 : 1.275; g.moveTo(x + Math.cos(a) * r * 1.235, y + Math.sin(a) * r * 1.235); g.lineTo(x + Math.cos(a) * r * e, y + Math.sin(a) * r * e); } });
        if (flash) stroke(g, c[1], 5 * flash, flash, () => g.arc(x, y, r * (1.15 + (1 - flash) * .45), 0, TAU));
        g.globalCompositeOperation = 'source-over'; ball(g, x, y, r, orb, c[0], c[1]);
      },
    };
    return api;
  };

  // ---------- habits ----------
  const MIX = [3, 0, 1, 2]; // the second color of each habit's liquid, kept close to its own
  const soft = (x, y) => '#' + rgb(x).map((v, i) => Math.round(v * .68 + rgb(y)[i] * .17 + 255 * .15).toString(16).padStart(2, '0')).join('');
  const streak = (hb) => { let n = 0, i = hb.days[dayKey(back(0))] ? 0 : 1; while (hb.days[dayKey(back(i))]) { n++; i++; } return n; };
  const habits = (box, t) => {
    const say = h('p'), score = h('b'), note = h('p'), mid = h('div', { class: 'pf-orbs' }), month = h('div', { class: 'pf-led thin' }), pages = pager((d) => { page += d; draw(); }), orbs = new Map(), since = h('h3');
    let page = 0, per = 3, sig = '', shown = [], go = '', started = false;
    const input = adder('Add a habit', (name) => { const hb = { id: uid(), name, days: {} }; t.data().habits.push(hb); go = hb.id; save(); });
    const save = () => { const old = dayKey(back(60)); for (const hb of t.data().habits) for (const k in hb.days) if (k < old) delete hb.days[k]; t.save(); }; // 60 days, as on the card
    box.classList.add('pf-habits');
    box.append(h('header', { class: 'pf-head' }, h('div', {}, h('h1', {}, 'Habits'), say), h('div', { class: 'pf-add' }, input, pages.el), h('div', { class: 'pf-score' }, score, note), t.closer()), mid, h('footer', { class: 'pf-foot' }, h('div', {}, h('h3', {}, 'Last 30 days'), h('p', {}, 'One light for each habit you did.')), month));
    Pages.wheel(mid, (d) => { if (!pages.el.hidden) { page += d; draw(); } });
    const draw = () => { api.paint(); api.measure(); t.redraw(); };
    const api = {
      fit() { const was = per; per = Math.max(1, Math.min(5, Math.floor(mid.clientWidth / 215))); if (per !== was) { sig = ''; api.paint(); } },
      levels: () => shown.map(s => s.o),
      paint() {
        const list = t.data().habits, today = t.now.today, days = weekDays(), n = Math.max(1, Math.ceil(list.length / per));
        if (go) { const i = list.findIndex(x => x.id === go); if (i >= 0) page = Math.floor(i / per); go = ''; }
        page = Math.max(0, Math.min(n - 1, page)); pages.set(page, n);
        const part = list.slice(page * per, page * per + per), s = [today, page, ...part.map(x => x.id)].join();
        if (s !== sig) {
          sig = s;
          shown = part.map((x, k) => {
            const find = () => t.data().habits.find(y => y.id === x.id), i = page * per + k, o = orbs.get(x.id) || level(), num = h('b'), name = h('b'), run = h('span');
            orbs.set(x.id, o);
            const dots = days.map((d) => {
              const key = dayKey(d), b = h('button', { type: 'button', class: 'pf-day' + (key === today ? ' today' : ''), onclick: () => { const hb = find(); if (!hb) return; if (hb.days[key]) delete hb.days[key]; else hb.days[key] = true; save(); } }, day(d, { weekday: 'narrow' }));
              b.disabled = key > today; return { key, b, name: day(d, { weekday: 'long' }) };
            });
            const del = h('button', { type: 'button', class: 'pf-x', title: 'Delete', 'aria-label': 'Delete', html: SVG.x, onclick: () => {
              const d = t.data(), at = d.habits.findIndex(y => y.id === x.id), hb = d.habits[at]; if (!hb) return;
              d.habits.splice(at, 1); save(); input.focus({ preventScroll: true });
              t.toast('Habit deleted', 'Undo', () => { t.data().habits.splice(at, 0, hb); save(); });
            } });
            const middle = h('div', { class: 'pf-num' }, num, h('span', {}, 'this week')), el = h('div', { class: 'pf-habit' }, middle, ...dots.map(d => d.b), h('div', { class: 'pf-cap' }, h('div', {}, name, del), run));
            el.style.setProperty('--k', `var(--c${i % 4 + 1})`);
            return { id: x.id, i, o, el, num, name, run, dots, on: [], place: null };
          });
          mid.replaceChildren(...(shown.length ? shown.map(x => x.el) : [h('p', { class: 'pf-none' }, 'No habits yet. Add one at the top and it gets its own orb.')]));
          mid.style.setProperty('--n', shown.length || 1);
        }
        shown.forEach((x, k) => {
          const hb = part[k], v = x.dots.filter(d => hb.days[d.key]).length, run = streak(hb), to = v / 7;
          if (started && to > x.o.to + .001) splash(x.o);
          x.o.to = to; x.num.textContent = v + '/7'; if (x.name.textContent !== hb.name) { x.name.textContent = hb.name; x.name.title = hb.name; }
          x.on = x.dots.map(d => !!hb.days[d.key]);
          x.dots.forEach((d, j) => { d.b.classList.toggle('on', x.on[j]); d.b.setAttribute('aria-pressed', x.on[j]); d.b.setAttribute('aria-label', `${hb.name}, ${d.name}${d.key === today ? ', today' : ''}`); });
          x.run.replaceChildren(...(run ? [h('u', {}, many(run, 'day')), ' in a row'] : ['Light up today to start a streak']));
        });
        started = true;
        const lit = list.filter(x => x.days[today]).length;
        say.textContent = !list.length ? '' : lit === list.length ? (lit === 1 ? 'Lit for today.' : 'All of them are lit today.') : `${lit} of ${list.length} lit today. Click the big day to light it.`;
        // counted from a habit's first day, so a new one does not start with a bad score
        const keys = (a, b) => Array.from({ length: b - a }, (_, i) => dayKey(back(a + i))), ages = list.map(x => { const first = Object.keys(x.days).sort()[0]; return first ? ago(first) + 1 : 0; });
        const rate = (a, b) => { let got = 0, of = 0; list.forEach((x, i) => { const e = Math.min(b, ages[i]); if (e > a) { got += keys(a, e).filter(k => x.days[k]).length; of += e - a; } }); return of ? Math.round(got / of * 100) : 0; };
        const p = rate(0, 30), most = Math.min(30, Math.max(0, ...ages)), known = ages.length && ages.every(a => a >= 45), was = known ? rate(30, 60) : 0;
        score.textContent = most ? p + '%' : ''; note.replaceChildren(...(!most ? [] : [most < 30 ? (most === 1 ? 'of today' : `of your first ${most} days`) : 'of the last 30 days', ...(known ? [', ', p === was ? 'same as before' : up(p > was, `${p > was ? 'up' : 'down'} from ${was}%`)] : [])]));
        lights(month, Array.from({ length: 30 }, (_, j) => { const b = 29 - j, d = back(b), key = dayKey(d), did = list.filter(x => x.days[key]); return { cls: b ? '' : 'now', title: `${day(d, { weekday: 'short', month: 'short', day: 'numeric' })}: ${did.map(x => x.name).join(', ') || 'nothing'}`, label: b ? (j % 7 === 1 ? day(d, { month: 'numeric', day: 'numeric' }) : '') : 'Today', lights: list.map((x, i) => ({ on: !!x.days[key], color: `var(--c${i % 4 + 1})` })) }; }));
      },
      measure() {
        const spots = shown.map(s => t.at(s.el)); // all reading first, then writing
        shown.forEach((s, k) => {
          const a = spots[k], r = Math.max(34, Math.min(a.w * .285, (a.h - 84) * .355)), x = a.x + a.w / 2, tall = Math.min(a.h - 84, r / .355), spare = (a.h - 84 - tall) / 2, y = a.y + spare + tall * .485, ring = r * 1.27; // many orbs are small: orb, light and name stay together in the middle
          s.place = { x, y, r, ring, floor: a.y + spare + tall + 2 }; s.el.style.setProperty('--low', spare + 4 + 'px'); s.el.style.setProperty('--r', r + 'px'); s.el.style.setProperty('--y', y - a.y + 'px');
          s.dots.forEach((d, i) => { const an = -Math.PI / 2 + i / 7 * TAU; d.b.style.transform = `translate(${(a.w / 2 + Math.cos(an) * ring).toFixed(1)}px, ${(y - a.y + Math.sin(an) * ring).toFixed(1)}px)`; });
        });
      },
      draw(g, dt, { c, today, ball }) {
        for (const s of shown) {
          if (!s.place) continue;
          const { x, y, r, ring } = s.place, k = s.i % 4, at = (i) => -Math.PI / 2 + i / 7 * TAU;
          floor(g, x, s.place.floor, r * .95, c[k]); g.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 7; i++) { const path = () => g.arc(x, y, ring, at(i), at(i + 1)); stroke(g, c[k], 2, .28, path); if (i < 6 && s.on[i] && s.on[i + 1]) { stroke(g, c[k], 13, .2, path); stroke(g, c[k], 4, .95, path); } }
          g.globalCompositeOperation = 'source-over'; ball(g, x, y, r, s.o, c[k], soft(c[k], c[MIX[k]]));
        }
      },
    };
    return api;
  };

  // ---------- the cards ----------
  // skip — parts of the card where a click means something else
  function offer(type, label, view, skip) {
    const render = Widgets[type].render;
    Widgets[type].render = function (body, data, ctx) {
      const inst = render.call(this, body, data, ctx), me = { data, ctx };
      cards.set(ctx.id, me);
      ctx.full?.((e) => { if (!e?.target?.closest?.(skip)) show(ctx.id, label, body.closest('.w') || body, view); });
      window.dispatchEvent(new CustomEvent(EVENT, { detail: ctx.id }));
      return { ...inst, destroy() { if (cards.get(ctx.id) === me) queueMicrotask(() => { if (cards.get(ctx.id) === me) cards.delete(ctx.id); }); inst?.destroy?.(); } };
    };
  }
  offer('todo', 'Tasks', tasks, '.todo-item'); // a double click edits a task, and tasks can be dragged
  offer('habits', 'Habits', habits, '.hb-dot, .hb-streak, .hb-dn');
  return { show };
})();
