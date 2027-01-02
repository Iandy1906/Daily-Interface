// The week plan, equipment, runs and half marathon training of the "Workouts" card (muscles.js). No drawing here.
// All of it lives in the card's one list, so it syncs: { id: 'plan-0'..'plan-6' (Monday first), name, t: 'easy|dbbench:4x8-10;…' } only for days that were changed,
// { id: 'gear', t: JSON { own, vest } }, { id: 'x…', name, m, t: JSON { gear, secs, off } } = an own exercise, { id: 'race', t: JSON { date, from, week, long, goal } }.
// A run is a workout with o.r = 'miles x minutes x effort (1 easy … 3 hard)'.
const Coach = (() => {
  const GEAR = [['bar', 'Pull-up bar'], ['bench', 'Bench'], ['db', 'Dumbbells'], ['kb', 'Kettlebells'], ['band', 'Resistance bands'], ['vest', 'Weighted vest'], ['barbell', 'Barbell'], ['cable', 'Cable machine'], ['machine', 'Gym machines'], ['dips', 'Dip bars']];
  const START = [
    ['Push', '', 'dbbench:4x8-10;dbincline:3x10-12;dbpress:3x8-10;lateral:3x12-15;pushup:3x10-20;bandpush:3x12-15'],
    ['Pull', 'speed', 'pullup:4x5-8;dbrow:4x8-10;bandface:3x15-20;dbcurl:3x10-12;hammer:3x10-12'],
    ['Legs', '', 'goblet:4x8-12;dbrdl:4x8-12;dbsplit:3x8-10;swing:3x12-15;dbcalf:3x12-15;toeraise:2x15-20'],
    ['Shoulders and arms', 'easy', 'kbpress:3x6-10;chinup:3x6-10;reversefly:3x12-15;dbtri:3x10-12;bandapart:3x15-20'],
    ['Core and hips', '', 'plank:3x30-60;sideplank:3x20-40;legraise:3x8-12;bridge:3x10-12;bandwalk:2x12-15;carry:3x30-45'],
    ['Long run', 'long', ''], ['Rest', '', ''],
  ];
  const RUNS = { easy: 'Easy run', speed: 'Speed run', long: 'Long run', race: 'Half marathon' }, LEGS = ['quads', 'hamstrings', 'calves', 'shins', 'glutes'], HALF = 13.1, PEAK = 11;
  const at = (key) => new Date(key + 'T12:00'), plus = (key, n) => { const d = at(key); d.setDate(d.getDate() + n); return dayKey(d); }, apart = (a, b) => Math.round((at(b) - at(a)) / 864e5); // days from a to b
  const weekday = (key) => (at(key).getDay() + 6) % 7, monday = (key) => plus(key, -weekday(key));
  const find = (data, id) => data.items.find(o => o.id === id), json = (o) => { try { const x = JSON.parse(o?.t || ''); return x && typeof x === 'object' ? x : null; } catch { return null; } };
  function put(data, id, x) { const o = { ...find(data, id), id, day: dayKey(), m: [], ...x }; data.items = [...data.items.filter(i => i.id !== id), o]; }
  const num = (x, lo, hi, or = 0) => Number.isFinite(+x) ? Math.min(hi, Math.max(lo, +x)) : or;

  // ---------- equipment and own exercises ----------
  function gear(data) { const g = json(find(data, 'gear')) || {}; return { own: Array.isArray(g.own) ? g.own.filter(x => typeof x === 'string').slice(0, 40) : GEAR.slice(0, 6).map(x => x[0]), vest: num(g.vest, 0, 200) }; }
  const setGear = (data, x) => put(data, 'gear', { name: 'Equipment', t: JSON.stringify({ ...gear(data), ...x }) });
  const gearName = (id) => GEAR.find(x => x[0] === id)?.[1] || id;
  const can = (data, x) => { const { own } = gear(data); return !x.off && x.need.every(any => any.some(g => own.includes(g))); };
  // own exercises join the common list, so sets, plans and records treat them alike
  function learn(data) { for (const o of data.items) if (/^x/.test(o.id)) { const t = json(o) || {}; Strength.EX[o.id] = { id: o.id, name: String(o.name || 'Exercise'), main: o.m?.length ? o.m : ['abs'], help: [], reps: true, free: true, mine: true, secs: !!t.secs, off: !!t.off, need: t.gear ? [[String(t.gear)]] : [] }; } }
  function addExercise(data, name, m, g, secs) { const id = 'x' + uid(); put(data, id, { name, m, t: JSON.stringify({ gear: g, secs }) }); learn(data); return id; }
  function hideExercise(data, id) { const o = find(data, id); if (o) { put(data, id, { t: JSON.stringify({ ...json(o), off: true }) }); learn(data); } }

  // ---------- the week ----------
  const readList = (s) => String(s || '').split(';').map(x => { const q = x.match(/^(\w+):(\d+)x([\d-]+)$/); return q && Object.hasOwn(Strength.EX, q[1]) ? { id: q[1], sets: num(q[2], 1, 20), reps: q[3] } : null; }).filter(Boolean);
  function planDay(data, i) { const o = find(data, 'plan-' + i), [name, run, list] = o && typeof o.t === 'string' ? [o.name, ...o.t.split('|')] : START[i]; return { i, name: String(name || 'Workout'), run: run in RUNS && run !== 'race' ? run : '', list: readList(list), changed: !!o }; }
  const setDay = (data, i, x) => { const p = { ...planDay(data, i), ...x }; put(data, 'plan-' + i, { name: p.name, t: `${p.run}|${p.list.map(e => `${e.id}:${e.sets}x${e.reps}`).join(';')}` }); };
  const resetPlan = (data) => { data.items = data.items.filter(o => !/^plan-\d$/.test(o.id)); };
  const muscles = (list) => [...new Set(list.flatMap(e => Strength.EX[e.id].main))];
  const planFor = (data, o) => { if (o.r) return null; const d = planDay(data, weekday(o.day)); return d.name === o.name && d.list.length ? d : [0, 1, 2, 3, 4, 5, 6].map(i => planDay(data, i)).find(p => p.name === o.name && p.list.length) || null; };

  // ---------- running ----------
  const isRun = (o) => !!o.r;
  function readRun(o) { const [mi, min, eff] = String(o.r || '').split('x').map(Number); return mi > 0 && mi <= 200 ? { mi, min: min > 0 ? min : 0, eff: eff >= 1 && eff <= 3 ? eff : 1 } : null; }
  const clock = (min) => { const s = Math.round(min * 60), hh = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${hh ? hh + ':' + String(m).padStart(2, '0') : m}:${String(s % 60).padStart(2, '0')}`; };
  // '31' = minutes, '31:20' = minutes and seconds, '1:45:00' = with hours
  const minutes = (s) => { const p = String(s).trim().split(':'); if (!p[0] || p.length > 3 || p.some(x => !/^\d+([.,]\d+)?$/.test(x))) return 0; const n = p.map(x => +x.replace(',', '.')); return p.length === 3 ? n[0] * 60 + n[1] + n[2] / 60 : n[0] + (n[1] || 0) / 60; };
  const miles = (data, from, days = 7) => data.items.reduce((s, o) => { const n = o.r ? apart(from, o.day) : -1; return n >= 0 && n < days ? s + readRun(o).mi : s; }, 0);
  function race(data) { const r = json(find(data, 'race')); return r && /^\d{4}-\d\d-\d\d$/.test(r.date) && /^\d{4}-\d\d-\d\d$/.test(r.from) ? { date: r.date, from: r.from, week: num(r.week, 0, 100), long: num(r.long, 0, 20), goal: num(r.goal, 0, 400) } : null; }
  const setRace = (data, r) => r ? put(data, 'race', { name: 'Half marathon', t: JSON.stringify(r) }) : (data.items = data.items.filter(o => o.id !== 'race'));
  const half = (x) => Math.round(x * 2) / 2;
  // Every week until the race. The long run grows by a mile at most, every fourth week is lighter, the last two are easy (after Hal Higdon's 12-week half marathon plans).
  function training(data) {
    const r = race(data); if (!r) return [];
    const late = weekday(r.from) >= 3 && apart(r.from, r.date) > 14, first = plus(monday(r.from), late ? 7 : 0), n = Math.min(60, Math.max(1, apart(first, monday(r.date)) / 7 + 1)), easyWeek = (i) => i % 4 === 3 && i < n - 3;
    const begin = Math.min(PEAK + 1, Math.max(2, r.long)), steps = Math.max(0, Array.from({ length: Math.max(0, n - 2) }, (_, i) => i).filter(i => !easyWeek(i)).length - 1), top = Math.max(begin, Math.min(PEAK, begin + steps));
    const others = Math.max(1, [0, 1, 2, 3, 4, 5, 6].filter(i => ['easy', 'speed'].includes(planDay(data, i).run)).length);
    let k = 0, last = begin;
    return Array.from({ length: n }, (_, i) => {
      const kind = i === n - 1 ? 'race' : i === n - 2 ? 'taper' : easyWeek(i) ? 'light' : 'build';
      let long = kind === 'race' ? HALF : kind === 'taper' ? half(top * .6) : kind === 'light' ? half(last * .7) : last = half(begin + (steps ? (top - begin) * k++ / steps : 0));
      const base = Math.max(2, Math.min(5, 2 + (long - 3) * .4), Math.min(6, (r.week - begin) / others)), short = kind === 'race' ? 2 : half(base * (kind === 'build' ? 1 : .8));
      return { i, n, kind, start: plus(first, i * 7), long, short, top };
    });
  }
  function speedText(w) { if (!w || w.i < 2 || w.kind === 'race' || w.kind === 'light') return 'Easy pace, then 4 × 20 seconds fast'; const k = Math.min(6, 3 + Math.floor(w.i / 3)); return w.kind === 'taper' ? '10 min easy, 10 min comfortably hard, 10 min easy' : w.i % 2 ? `10 min easy, then ${k} × 3 min hard, 2 min easy between` : `10 min easy, ${Math.min(25, 10 + w.i)} min comfortably hard, 10 min easy`; }
  // the run planned for a day, or null
  function runOn(data, key, weeks = training(data)) {
    const r = race(data), kind = planDay(data, weekday(key)).run;
    if (r && key === r.date) return { kind: 'race', mi: HALF, text: 'Race day. Start slower than you want to.' };
    const w = weeks.find(x => { const n = apart(x.start, key); return n >= 0 && n < 7; });
    if (!kind || (w?.kind === 'race' && (kind === 'long' || key > plus(r.date, -2)))) return null;
    if (!w) return r && key > r.date && apart(r.date, key) < 14 ? null : { kind, mi: 0, text: kind === 'speed' ? speedText() : kind === 'long' ? 'Your longest of the week, slow enough to talk' : 'Slow enough to talk' };
    return { kind, mi: kind === 'long' ? w.long : kind === 'speed' && w.kind === 'build' && w.i > 1 ? Math.max(3, w.short) : w.short, text: kind === 'speed' ? speedText(w) : 'Slow enough to talk in full sentences' };
  }
  const planned = (data, w, weeks) => [0, 1, 2, 3, 4, 5, 6].map(i => { const key = plus(w.start, i); return { key, run: runOn(data, key, weeks) }; }).filter(x => x.run);

  // ---------- recovery ----------
  // lv: 2 ready for anything, 1 easy running only, 0 rest. A rule of thumb: 1 to 3 days between hard efforts, more after the race.
  function recovery(data, sore) {
    const today = dayKey(), why = []; let rest = 0, hard = 0; // days left without running, days left until the next hard run
    for (const o of data.items) {
      if (!/^w/.test(o.id)) continue;
      const n = apart(o.day, today); if (n < 0 || n > 14) continue;
      const r = o.r && readRun(o); let a = 0, b = 0, text = '';
      if (r) { if (r.mi >= 13) { a = 4; b = 14; } else if (r.mi >= 10) { a = 2; b = 3; } else if (r.mi >= 7 || r.eff === 3) { a = 1; b = 2; } else b = r.eff === 2 ? 2 : 1; text = `${Math.round(r.mi * 10) / 10} miles ${n ? n === 1 ? 'yesterday' : n + ' days ago' : 'today'}`; if (!n) a = Math.max(a, 1); }
      else if (o.m.includes('quads') || o.m.includes('hamstrings')) { b = 2; text = `${o.name} ${n ? n === 1 ? 'yesterday' : n + ' days ago' : 'today'}`; }
      if (b - n > 0) why.push([b - n, text]); rest = Math.max(rest, a - n); hard = Math.max(hard, b - n);
    }
    const legs = Math.max(...LEGS.map(sore));
    if (legs === 3) { rest = Math.max(rest, 1); hard = Math.max(hard, 2); why.push([9, 'very sore legs']); } else if (legs === 2) { hard = Math.max(hard, 1); why.push([9, 'sore legs']); }
    const week = miles(data, plus(today, -6)), before = miles(data, plus(today, -27), 21) / 3, jump = before >= 3 && week > before * 1.35 && week - before > 2;
    return { lv: rest > 0 ? 0 : hard > 0 ? 1 : 2, rest, hard, why: why.sort((a, b) => b[0] - a[0]).slice(0, 2).map(x => x[1]), week, before, jump, hardDay: plus(today, hard) };
  }
  return { GEAR, RUNS, LEGS, HALF, at, plus, apart, weekday, monday, find, gear, setGear, gearName, can, learn, addExercise, hideExercise, planDay, setDay, resetPlan, muscles, planFor, isRun, readRun, clock, minutes, miles, race, setRace, training, runOn, planned, recovery };
})();
