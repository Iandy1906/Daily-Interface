// Exercises, sets and muscle ranks for the "Workouts" card (muscles.js). No drawing here.
// A workout keeps its sets in one line of text, o.s = 'bench:135x8,145x5;pullup:0x9' (pounds x reps), so it syncs as one value.
// { id: 'me', name: '180 m lb' } in the same list: body weight in pounds, who to compare with (m / f) and the unit to show.
// The five numbers of an exercise are Beginner … Elite of strengthlevel.com (whole community): one-rep max ÷ body weight, or reps. "Under one rep" is .5 here.
const Strength = (() => {
  const TIERS = [['Bronze', '#d98d52'], ['Silver', '#c5d2e6'], ['Gold', '#ffcf45'], ['Platinum', '#3fe6c4'], ['Diamond', '#58a6ff'], ['Legend', '#d36bff']].map(([name, color]) => ({ name, color }));
  const PART = ['III', 'II', 'I'], HELP = .8; // a muscle that only helps in an exercise gets part of its level
  const EX = {}, add = (id, name, main, help, men, women, how = '') => { EX[id] = { id, name, main: main.split(' '), help: help ? help.split(' ') : [], m: men.split(' ').map(Number), f: women.split(' ').map(Number), reps: how !== 'each' && how !== '', each: how === 'each', free: how === 'free' || how === 'secs', secs: how === 'secs' }; };
  add('bench', 'Bench press', 'chest', 'triceps shoulders', '.5 1 1.25 1.5 2', '.3 .5 .75 1.1 1.45');
  add('incline', 'Incline bench press', 'chest', 'shoulders triceps', '.5 .75 1 1.5 1.75', '.25 .4 .65 .95 1.25');
  add('dbbench', 'Dumbbell bench press', 'chest', 'triceps shoulders', '.2 .35 .5 .7 .9', '.1 .2 .3 .45 .6', 'each');
  add('fly', 'Dumbbell fly', 'chest', '', '.1 .2 .3 .45 .6', '.05 .1 .2 .25 .35', 'each');
  add('pushup', 'Push-ups', 'chest', 'triceps shoulders', '5 19 39 62 87', '.5 7 18 31 47', 'reps');
  add('dip', 'Dips', 'triceps chest', 'shoulders', '3 10 20 31 43', '.5 1 9 18 29', 'reps');
  add('press', 'Shoulder press', 'shoulders', 'triceps', '.35 .55 .8 1.05 1.35', '.2 .35 .5 .7 .95');
  add('lateral', 'Lateral raise', 'shoulders', '', '.05 .1 .2 .3 .45', '.05 .1 .15 .2 .3', 'each');
  add('pushdown', 'Triceps pushdown', 'triceps', '', '.25 .45 .7 1.05 1.4', '.15 .25 .45 .7 .95');
  add('skull', 'Lying triceps extension', 'triceps', '', '.2 .35 .55 .75 1', '.1 .2 .3 .5 .65');
  add('pullup', 'Pull-ups', 'lats', 'biceps upper-back', '.5 7 13 21 30', '.3 .6 6 12 19', 'reps');
  add('pulldown', 'Lat pulldown', 'lats', 'biceps upper-back', '.5 .75 1 1.5 1.75', '.35 .5 .75 .95 1.25');
  add('row', 'Barbell row', 'upper-back lats', 'biceps rear-delts lower-back', '.5 .75 1 1.5 1.75', '.3 .45 .7 .95 1.25');
  add('cablerow', 'Seated cable row', 'upper-back lats', 'biceps rear-delts', '.5 .75 1 1.5 1.75', '.35 .5 .75 1 1.3');
  add('facepull', 'Face pull', 'rear-delts', 'upper-back', '.2 .35 .6 .9 1.25', '.15 .3 .5 .75 1.05');
  add('reversefly', 'Reverse fly', 'rear-delts', 'upper-back', '.05 .1 .2 .35 .55', '.05 .1 .15 .25 .35', 'each');
  add('shrug', 'Barbell shrug', 'traps', 'forearms', '.5 1 1.5 2.25 3', '.25 .5 1 1.5 2.25');
  add('curl', 'Barbell curl', 'biceps', 'forearms', '.25 .4 .6 .8 1.05', '.1 .25 .4 .55 .75');
  add('dbcurl', 'Dumbbell curl', 'biceps', 'forearms', '.1 .15 .3 .4 .55', '.05 .1 .2 .3 .4', 'each');
  add('hammer', 'Hammer curl', 'biceps forearms', '', '.1 .2 .3 .4 .55', '.1 .15 .2 .25 .35', 'each');
  add('wrist', 'Wrist curl', 'forearms', '', '.1 .25 .55 .95 1.45', '.04 .15 .35 .7 1.15');
  add('squat', 'Squat', 'quads glutes', 'hamstrings lower-back inner-thighs', '.75 1.25 1.75 2.25 2.75', '.5 .75 1.25 1.75 2.25');
  add('legpress', 'Leg press', 'quads', 'glutes', '1.25 2 2.75 4 5.25', '.75 1.5 2.25 3.25 4.5');
  add('split', 'Bulgarian split squat', 'quads glutes', 'hamstrings', '.25 .5 .75 1.25 2', '.15 .35 .6 .9 1.3');
  add('legext', 'Leg extension', 'quads', '', '.5 1 1.25 1.75 2.5', '.25 .5 1 1.25 1.75');
  add('deadlift', 'Deadlift', 'lower-back hamstrings glutes', 'traps forearms quads', '1 1.5 2 2.5 3.25', '.75 1 1.5 2 2.5');
  add('rdl', 'Romanian deadlift', 'hamstrings', 'glutes lower-back', '.75 1 1.5 2 2.75', '.5 .75 1 1.5 2');
  add('legcurl', 'Leg curl', 'hamstrings', '', '.5 .75 1 1.5 2', '.3 .5 .75 1.05 1.4');
  add('thrust', 'Hip thrust', 'glutes', 'hamstrings', '.5 1.25 1.75 2.75 3.75', '.5 1 1.75 2.5 3.25');
  add('adduction', 'Hip adduction', 'inner-thighs', '', '.5 .75 1.25 2 2.5', '.25 .75 1 1.5 2');
  add('calfraise', 'Calf raise', 'calves', '', '.5 1 1.75 2.75 3.75', '.25 .75 1.25 2.25 3');
  add('backext', 'Back extension', 'lower-back', 'glutes', '4 15 29 45 63', '5 13 24 36 49', 'reps');
  add('cablecrunch', 'Cable crunch', 'abs', '', '.25 .5 .75 1.25 1.75', '.25 .5 .75 1.25 1.5');
  add('legraise', 'Hanging leg raise', 'abs', 'obliques', '.5 8 17 28 39', '.5 6 14 23 33', 'reps');
  add('situp', 'Sit-ups', 'abs', '', '5 25 54 90 133', '.5 15 41 76 117', 'reps');
  add('crunch', 'Crunches', 'abs', '', '1 22 50 85 126', '.5 14 41 75 116', 'reps');
  add('twist', 'Russian twist', 'obliques', 'abs', '.5 17 41 72 108', '.5 12 32 57 85', 'reps');
  add('neckcurl', 'Neck curl', 'neck', '', '.04 .15 .35 .7 1.15', '.03 .1 .3 .6 1');
  add('dbincline', 'Incline dumbbell press', 'chest', 'shoulders triceps', '.25 .35 .5 .65 .85', '.1 .2 .3 .45 .55', 'each');
  add('dbpress', 'Dumbbell shoulder press', 'shoulders', 'triceps', '.15 .25 .4 .55 .7', '.1 .15 .25 .35 .45', 'each');
  add('dbrow', 'Dumbbell row', 'upper-back lats', 'biceps rear-delts', '.2 .35 .55 .75 1', '.15 .25 .35 .45 .6', 'each');
  add('dbrdl', 'Dumbbell Romanian deadlift', 'hamstrings', 'glutes lower-back', '.2 .35 .55 .8 1.05', '.15 .3 .45 .65 .85', 'each');
  add('goblet', 'Goblet squat', 'quads glutes', 'inner-thighs', '.2 .35 .55 .75 1.05', '.15 .25 .4 .6 .8', 'each');
  add('dbsplit', 'Dumbbell split squat', 'quads glutes', 'hamstrings', '.15 .25 .4 .6 .85', '.1 .2 .35 .5 .65', 'each');
  add('lunge', 'Dumbbell lunge', 'quads glutes', 'hamstrings', '.1 .2 .4 .6 .8', '.1 .2 .3 .45 .65', 'each');
  add('dbshrug', 'Dumbbell shrug', 'traps', 'forearms', '.2 .35 .55 .8 1.1', '.1 .2 .4 .6 .85', 'each');
  add('dbcalf', 'Dumbbell calf raise', 'calves', '', '.1 .25 .45 .75 1.1', '.1 .2 .35 .55 .8', 'each');
  add('pullover', 'Dumbbell pullover', 'lats', 'chest', '.15 .3 .45 .65 .85', '.1 .2 .3 .4 .55', 'each');
  add('dbtri', 'Dumbbell triceps extension', 'triceps', '', '.05 .15 .25 .45 .6', '.05 .1 .2 .3 .4', 'each');
  add('chinup', 'Chin-ups', 'lats biceps', 'upper-back', '1 7 13 21 30', '.5 1 6 11 17', 'reps');
  // no common levels for these: they are logged and have a best set, but give no rank
  add('kbpress', 'Kettlebell press', 'shoulders', 'triceps', '', '', 'free');
  add('swing', 'Kettlebell swing', 'glutes hamstrings', 'lower-back', '', '', 'free');
  add('carry', 'Suitcase carry', 'forearms obliques', 'traps', '', '', 'secs');
  add('bandpush', 'Band triceps pushdown', 'triceps', '', '', '', 'free');
  add('bandface', 'Band face pull', 'rear-delts upper-back', '', '', '', 'free');
  add('bandapart', 'Band pull-apart', 'rear-delts upper-back', '', '', '', 'free');
  add('bandrow', 'Band row', 'upper-back lats', 'biceps', '', '', 'free');
  add('bandcurl', 'Band leg curl', 'hamstrings', '', '', '', 'free');
  add('bandwalk', 'Band side steps', 'glutes', '', '', '', 'free');
  add('stepup', 'Step-ups', 'quads glutes', '', '', '', 'free');
  add('bridge', 'One-leg glute bridge', 'glutes', 'hamstrings', '', '', 'free');
  add('toeraise', 'Toe raises', 'shins', '', '', '', 'free');
  add('squeeze', 'Kettlebell side lunge', 'inner-thighs glutes', 'quads', '', '', 'free');
  add('plank', 'Plank', 'abs', 'obliques', '', '', 'secs');
  add('sideplank', 'Side plank', 'obliques', 'abs', '', '', 'secs');
  add('deadbug', 'Dead bug', 'abs', '', '', '', 'free');
  // what an exercise needs: a space = and, a slash = or. Nothing listed = body weight only
  const NEED = { bench: 'barbell bench', incline: 'barbell bench', dbbench: 'db bench', fly: 'db bench', dip: 'dips', press: 'barbell', lateral: 'db', pushdown: 'cable', skull: 'barbell bench', pullup: 'bar', pulldown: 'cable', row: 'barbell', cablerow: 'cable', facepull: 'cable', reversefly: 'db', shrug: 'barbell', curl: 'barbell', dbcurl: 'db', hammer: 'db', wrist: 'barbell', squat: 'barbell', legpress: 'machine', split: 'barbell bench', legext: 'machine', deadlift: 'barbell', rdl: 'barbell', legcurl: 'machine', thrust: 'barbell bench', adduction: 'machine', calfraise: 'machine', backext: 'machine', cablecrunch: 'cable', legraise: 'bar', neckcurl: 'barbell',
    dbincline: 'db bench', dbpress: 'db', dbrow: 'db', dbrdl: 'db', goblet: 'db/kb', dbsplit: 'db bench', lunge: 'db', dbshrug: 'db', dbcalf: 'db', pullover: 'db bench', dbtri: 'db', chinup: 'bar', kbpress: 'kb', swing: 'kb', carry: 'kb/db', bandpush: 'band', bandface: 'band', bandapart: 'band', bandrow: 'band', bandcurl: 'band', bandwalk: 'band', stepup: 'bench', squeeze: 'kb/db' };
  for (const id in EX) EX[id].need = (NEED[id] || '').split(' ').filter(Boolean).map(x => x.split('/'));

  const KG = 2.2046226, round = (x) => Math.round(x * 100) / 100;
  // 'bench:135x8,145x5;…' → [['bench', [[135, 8], [145, 5]]], …]
  const read = (s) => String(s || '').split(';').map((x) => { const [id, l = ''] = x.split(':'); return [id, l.split(',').map(y => y.split('x').map(Number)).filter(y => y.length === 2 && y[0] >= 0 && y[0] <= 3000 && y[1] >= 1 && y[1] <= 500)]; }).filter(([id, l]) => l.length && (Object.hasOwn(EX, id) || (/^x\w+$/.test(id) && (EX[id] = { id, name: 'Exercise', main: ['abs'], help: [], reps: true, free: true, mine: true, off: true, need: [] })))); // an own exercise that has not arrived yet keeps its sets
  const write = (list) => list.filter(([, l]) => l.length).map(([id, l]) => `${id}:${l.map(x => x.join('x')).join()}`).join(';');
  const count = (o) => read(o.s).reduce((n, [, l]) => n + l.length, 0);
  function me(data) { const [w, g, u] = String(data.items.find(o => o.id === 'me')?.name || '').split(' '); return { w: +w > 0 ? +w : 0, g: g === 'm' || g === 'f' ? g : '', kg: u === 'kg' }; }
  function setMe(data, x) { const m = { ...me(data), ...x }; data.items = data.items.filter(o => o.id !== 'me'); data.items.push({ id: 'me', day: dayKey(), name: `${round(m.w)} ${m.g || '-'} ${m.kg ? 'kg' : 'lb'}`, m: [] }); }
  const show = (lb, kg) => String(Math.round((kg ? lb / KG : lb) * 10) / 10), toLb = (x, kg) => round(kg ? x * KG : x);
  // what a set is worth: the weight one could lift once (Epley's formula), or the reps without extra weight
  const once = (w, r) => r <= 1 ? w : w * (1 + Math.min(r, 30) / 30);
  const worth = (x, [w, r], bw) => x.reps ? (w && bw ? ((1 + w / bw) * (1 + r / 30) - 1) * 30 : r) : once(w, r);
  // 0 … 6: the whole part is the tier, the rest is the way to the next one
  function level(x, v, m) {
    if (x.free || !m.g || (!x.reps && !m.w)) return null;
    const b = x[m.g], s = x.reps ? v : v / m.w;
    if (s < b[0]) return s / b[0];
    for (let i = 1; i < 5; i++) if (s < b[i]) return i + (s - b[i - 1]) / (b[i] - b[i - 1]);
    return 5 + Math.min(.999, (s - b[4]) / (b[4] - b[3]));
  }
  const needed = (x, l, m) => { const b = x[m.g], i = Math.floor(l), v = l < 1 ? b[0] * l : i < 5 ? b[i - 1] + (b[i] - b[i - 1]) * (l - i) : b[4] + (b[4] - b[3]) * (l - 5); return x.reps ? v : v * m.w; };
  // the best set of every exercise: { id: { v, set, day } }
  function bests(data, before) { const B = {}, bw = me(data).w; for (const o of data.items) if (o.s && o !== before) for (const [id, l] of read(o.s)) for (const set of l) { const v = worth(EX[id], set, bw); if (!B[id] || v > B[id].v) B[id] = { v, set, day: o.day }; } return B; }
  const label = (l) => { const t = Math.min(5, Math.floor(l)), p = Math.min(2, Math.floor((l - t) * 3)); return { tier: t, name: `${TIERS[t].name} ${PART[p]}`, color: TIERS[t].color, done: (l - t) * 3 - p }; };
  function ranks(data) {
    const m = me(data), B = bests(data), R = {};
    for (const id in B) {
      const l = level(EX[id], B[id].v, m);
      if (l === null) continue;
      for (const [list, k] of [[EX[id].main, 1], [EX[id].help, HELP]]) for (const g of list) if (!R[g] || l * k > R[g].l) R[g] = { l: l * k, ex: id, k, ...B[id] };
    }
    for (const g in R) Object.assign(R[g], label(R[g].l));
    const all = Object.values(R);
    return { R, me: m, B, all: all.length ? label(all.reduce((n, x) => n + x.l, 0) / all.length) : null, n: all.length };
  }
  // the next step up for a muscle, as a set to beat
  function goal(r, m) {
    const x = EX[r.ex], want = (Math.floor(r.l * 3 + 1e-6) + 1) / 3 / r.k;
    if (want >= 5.99) return null;
    const v = needed(x, want, m), next = label(Math.min(5.99, want * r.k + 1e-6)).name;
    if (x.reps) return { next, text: `${Math.ceil(v - 1e-6)} reps` };
    const reps = Math.max(3, Math.min(10, r.set[1])), step = m.kg ? 2.5 : 5, lb = v / (1 + reps / 30), w = Math.ceil((m.kg ? lb / KG : lb) / step - 1e-6) * step;
    return { next, text: `${w} ${m.kg ? 'kg' : 'lb'} × ${reps}` };
  }
  const say = (x, [w, r], kg) => x.reps ? (w ? `${x.free ? '' : '+'}${show(w, kg)} × ${r}${x.secs ? ' sec' : ''}` : `${r} ${x.secs ? 'sec' : 'reps'}`) : `${show(w, kg)} × ${r}`;
  return { EX, TIERS, read, write, count, me, setMe, show, toLb, worth, level, bests, ranks, goal, label, say, needed };
})();
