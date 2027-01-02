// The "Time and weather" card (type `sky`): the clock, the weather now, the path of the sun (at night, the moon) and the next hours.
// What shows depends on the room (css/sky.css). Weather comes from loadWeather() in widgets.js, shared with the Weather card. Styles: css/sky.css.
// Sky.merge(clock, weather) → the data of a card made from the two; app.js offers it with a right click on either one.
const Sky = (() => {
  const DAY = 1440, EVERY = 30 * 60000;
  const MOON = '<svg viewBox="0 0 24 24"><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/></svg>';
  const mins = (d) => d.getHours() * 60 + d.getMinutes();
  const sunTimes = (w) => { const a = new Date(w?.sunrise || NaN), b = new Date(w?.sunset || NaN); return isNaN(a) || isNaN(b) || a >= b ? null : { rise: mins(a), set: mins(b) }; }; // only the time of day counts: a saved day may be yesterday
  const night = (s, m) => !!s && (m < s.rise || m >= s.set);
  const icon = (code, dark) => dark && code <= 2 ? MOON : ICONS[weatherInfo(code)[1]];
  const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };

  // the arc is drawn in a 200 × 84 box: t = 0 on the left at the horizon, .5 at the top, 1 on the right
  const spot = (t) => [100 - 88 * Math.cos(Math.PI * t), 74 - 62 * Math.sin(Math.PI * t)];
  const path = (to) => { const n = Math.max(1, Math.round(48 * to)); return 'M' + Array.from({ length: n + 1 }, (_, i) => spot(to * i / n).map(v => v.toFixed(1)).join(' ')).join('L'); };
  const WHOLE = path(1);

  Widgets.sky = {
    title: 'Time and weather', group: 'time', desc: 'Clock, weather and the path of the sun',
    icon: '<svg viewBox="0 0 24 24"><path d="M3 17a9 9 0 0 1 18 0" /><path d="M2 20h20"/><circle cx="16.5" cy="9.5" r="3" fill="currentColor" fill-opacity=".3"/></svg>',
    size: { w: 12, h: 4 }, min: { w: 5, h: 2 },
    defaults: { glass: true, city: '', units: 'f', format: Widgets.clock.defaults.format, seconds: false, greeting: true, date: true },
    settings: [
      { key: 'city', label: 'City', type: 'text', placeholder: 'Your city' },
      { key: 'units', label: 'Units', type: 'select', options: [['f', '°F, mph'], ['c', '°C, m/s']] },
      { key: 'format', label: 'Формат', type: 'select', options: [['24', '24 часа'], ['12', '12 часов']] },
      { key: 'seconds', label: 'Секунды', type: 'toggle' },
      { key: 'greeting', label: 'Приветствие', type: 'toggle' },
      { key: 'date', label: 'Дата', type: 'toggle' },
      GLASS_SETTING,
    ],
    render(body, data, ctx) {
      const city = (data.city || '').trim(), h12 = data.format === '12';
      const clock = (m, short) => { const hr = Math.floor(m / 60) % 24, mm = String(Math.round(m % 60)).padStart(2, '0'); return h12 ? `${hr % 12 || 12}${short ? '' : ':' + mm} ${hr >= 12 ? 'PM' : 'AM'}` : `${String(hr).padStart(2, '0')}:${short ? '00' : mm}`; };
      const askCity = () => ctx.modal({
        title: 'City', fields: [{ key: 'city', label: 'City', type: 'text', value: city, required: true }], submit: 'Save',
        onSubmit: (v) => { if (v.city.trim()) { data.city = v.city.trim(); ctx.save(); ctx.rerender(); } },
      });

      const digits = h('span'), sec = h('span', { class: 'sky-sec' }), ampm = h('span', { class: 'sky-ampm' }), hi = h('b', { translate: 'no' }), date = h('span');
      const left = h('div', { class: 'sky-clock' }, h('div', { class: 'sky-time' }, digits, ...(data.seconds ? [sec] : []), ...(h12 ? [ampm] : [])), h('div', { class: 'sky-sub' }, ...(data.greeting ? [hi] : []), ...(data.date ? [date] : [])));
      const now = h('div', { class: 'sky-now' }), sun = h('div', { class: 'sky-sun', hidden: true }), hours = h('div', { class: 'sky-hours', hidden: true });
      const box = h('div', { class: 'w-sky' }, left, sun, now, hours);
      body.append(box);
      let w = null, note = '', at = 0, minute = -1, alive = true, retry = 0, tries = 0, busy = false;

      // ---------- the sky ----------
      function paintSun(m) {
        const s = sunTimes(w);
        sun.hidden = !s; box.classList.toggle('no-sun', !s);
        if (!s) return;
        const dark = night(s, m), from = dark ? s.set : s.rise, to = dark ? s.rise + DAY : s.set, pos = dark && m < s.rise ? m + DAY : m;
        const t = Math.max(0, Math.min(1, (pos - from) / (to - from))), [x, y] = spot(t).map(v => v.toFixed(1)), left = Math.max(1, to - pos), hr = Math.floor(left / 60);
        box.classList.toggle('is-night', dark);
        const id = 'sky-' + ctx.id;
        const disc = dark ? `<path class="orb" transform="translate(${x} ${y})" d="M3.5 4.9A7 7 0 1 1 3.5-4.9 5.6 5.6 0 0 0 3.5 4.9z"/>` : `<circle class="orb" cx="${x}" cy="${y}" r="6"/>`;
        sun.innerHTML = `<svg viewBox="0 0 200 84" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop class="f0" offset="0"/><stop class="f1" offset="1"/></linearGradient><radialGradient id="${id}g"><stop class="g0" offset="0"/><stop class="g1" offset="1"/></radialGradient></defs>` +
          `<path d="${path(t)}L${x} 74L12 74Z" class="area" fill="url(#${id})"/><path class="rail" d="${WHOLE}"/><path class="line" d="${path(t)}"/><path class="ground" d="M2 74H198"/><circle cx="${x}" cy="${y}" r="24" class="halo" fill="url(#${id}g)"/>${disc}</svg>`;
        sun.append(h('div', { class: 'sky-ends' }, h('span', {}, clock(from)), h('b', {}, `${dark ? 'Sunrise' : 'Sunset'} in ${hr ? hr + 'h ' : ''}${left % 60}m`), h('span', {}, clock(to % DAY))));
      }
      function paintWeather(m) {
        if (!w) return;
        const v = data.units === 'c' ? w : wxImperial(w), s = sunTimes(w), deg = (x) => Number.isFinite(x) ? Math.round(x) + '°' : '—';
        now.replaceChildren(
          h('div', { class: 'sky-ico', html: icon(v.code, night(s, m)) }),
          h('div', { class: 'sky-temp' }, deg(v.temp)),
          h('div', { class: 'sky-meta' },
            h('b', {}, weatherInfo(v.code)[0]),
            h('span', { class: 'sky-hl' }, `H ${deg(v.max)}  L ${deg(v.min)}`),
            h('span', { class: 'sky-more' + (note ? ' old' : '') }, note || `Feels ${deg(v.feels)}`)));
        now.title = `${v.place}${Number.isFinite(v.wind) ? ` · wind ${Math.round(v.wind)} ${data.units === 'c' ? 'm/s' : 'mph'}` : ''}${Number.isFinite(v.humidity) ? ` · humidity ${v.humidity}%` : ''}`;
        // every second hour from now on
        const list = (v.hours || []).filter(x => new Date(x.time).getTime() > Date.now() - 36e5).filter((_, i) => i % 2 === 0).slice(0, 9);
        hours.hidden = list.length < 4; box.classList.toggle('no-hours', hours.hidden);
        hours.replaceChildren(...list.map((x, i) => { const q = mins(new Date(x.time)); return h('div', { class: i ? '' : 'on', title: x.pop >= 20 ? `${x.pop}% chance of rain` : null }, h('span', {}, i ? clock(q, true) : 'Now'), h('i', { html: icon(x.code, night(s, q)) }), h('b', {}, deg(x.temp)), h('small', {}, x.pop >= 20 ? x.pop + '%' : '')); }));
      }
      function tick() {
        const d = new Date(), m = mins(d), hr = d.getHours();
        put(digits, `${h12 ? hr % 12 || 12 : String(hr).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`); put(ampm, hr >= 12 ? 'PM' : 'AM'); put(sec, String(d.getSeconds()).padStart(2, '0'));
        if (m === minute) return;
        minute = m;
        put(hi, pickGreeting(ctx.settings(), d)); put(date, d.toLocaleDateString(I18N.locale(), { weekday: 'long', day: 'numeric', month: 'long' }));
        if (w) { paintSun(m); paintWeather(m); }
        if (at && !document.hidden && Date.now() - at > EVERY && !retry) load(); // the hub stays open all day
      }

      // ---------- getting the weather ----------
      const say = (text) => now.replaceChildren(h('div', { class: 'sky-say' }, text));
      function show(x, text, when) { w = x; note = text; at = when; const m = mins(new Date()); paintSun(m); paintWeather(m); }
      const age = (when) => { const n = Math.floor((Date.now() - when) / 36e5); return n ? `${n}h ago` : ''; };
      function load(force) {
        if (busy) return;
        busy = true; clearTimeout(retry); retry = 0;
        loadWeather(city, force).then((r) => {
          if (!alive) return;
          show(r.w, r.stale ? ['Offline', age(r.at)].filter(Boolean).join(' · ') : '', r.at);
          if (r.stale) later(); else tries = 0;
        }).catch((e) => {
          if (!alive) return;
          if (e.code === 'notfound') return say(`City not found: ${city}`);
          if (!w) say('No weather right now');
          later();
        }).finally(() => { busy = false; });
      }
      const later = () => { retry = setTimeout(() => load(), Math.min(15000 * 2 ** tries++, 600000)); };
      const online = () => { if (city) { tries = 0; load(); } };
      const seen = () => { if (!document.hidden) { minute = -1; tick(); } };

      const set = (patch) => () => { Object.assign(data, patch); ctx.save(); ctx.rerender(); }, on = (x) => x ? 'checked' : '';
      ctx.menu(() => [
        ...(city ? [['Refresh the weather', () => load(true)]] : []), ['Change city', askCity], null,
        ['12 часов', set({ format: '12' }), on(h12)], ['24 часа', set({ format: '24' }), on(!h12)], ['Секунды', set({ seconds: !data.seconds }), on(data.seconds)], null,
        ['°F, mph', set({ units: 'f' }), on(data.units !== 'c')], ['°C, m/s', set({ units: 'c' }), on(data.units === 'c')],
      ]);

      box.classList.add('no-sun', 'no-hours');
      tick();
      const timer = setInterval(tick, 1000);
      document.addEventListener('visibilitychange', seen); window.addEventListener('online', online);
      if (!city) now.append(h('button', { type: 'button', class: 'sky-set', onclick: askCity }, 'Set your city'));
      else weatherCache(city).then((c) => { if (!alive) return; if (c && Date.now() - c.at < 24 * 36e5) show(c.w, age(c.at), c.at); load(); });
      return { destroy() { alive = false; clearInterval(timer); clearTimeout(retry); document.removeEventListener('visibilitychange', seen); window.removeEventListener('online', online); } };
    },
  };

  const pick = (from, keys) => Object.fromEntries(keys.filter(k => from?.[k] !== undefined).map(k => [k, from[k]]));
  const merge = (clock, weather) => ({ glass: true, ...pick(clock, ['format', 'seconds', 'greeting', 'date']), ...pick(weather, ['city', 'units']) });
  return { merge };
})();
