/* Benchmarks, grading and coaching words. Published numbers are quoted from the sources listed;
   where no solid number was found, the cell says so. The green and yellow zones are ours,
   drawn around the published numbers and widened for what a phone camera can measure. */

export const SOURCES = {
  A: ['MyGolfSpy: The ideal tempo is 3 to 1, myth or fact?', 'https://mygolfspy.com/news-opinion/the-ideal-tempo-is-3-to-1-myth-or-fact-heres-what-tour-players-do/'],
  B: ['Yale study by Grober and Cholewicki on swing tempo', 'https://arxiv.org/pdf/physics/0611291'],
  C: ['Golf Digest: advanced swing stats from Sportsbox AI', 'https://www.golfdigest.com/story/useful-golf-swingfacts-sportsbox-ai-graph'],
  D: ['McTeigue et al.: Spine and hip motion analysis during the golf swing', 'https://www.taylorfrancis.com/chapters/edit/10.4324/9780203474709-9/spine-hip-motion-analysis-golf-swing-mcteigue-lamb-mottram-pirozzolo'],
  E: ['Journal of Sports Science and Medicine: address position of elite golfers', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6243633/'],
  F: ['Matt Holman Golf: spine angle at setup and impact', 'https://www.mattholmangolf.com/single-post/2017/05/28/spine-angle-analysis'],
  G: ['Jacksonville Daily Record golf column: head movement', 'https://www.jaxdailyrecord.com/article/please-dont-keep-your-head-down'],
  H: ['Elite Tempo: tour swings timed by hand', 'https://elitetempo.app/tempos'],
};
const none = 'no solid number';

export const METRICS = [
  {id: 'tempo', name: 'Tempo', unit: ' to 1', dp: 1, green: [2.6, 4.6], pad: .5, am: '3.0, varies a lot', pro: '3.8 (2.7 to 5.1)', src: 'AB', when: 'impact',
    what: 'backswing time against downswing time',
    good: 'Your tempo is smooth. You take the club back slowly and swing down fast, like good players do.',
    diff: ['a quicker backswing for its downswing', 'a slower backswing for its downswing'],
    fix: ['Slow down your backswing. Right now it is too quick next to your downswing, so your body has no time to get ready.', 'Do not hang around on the way back. Your backswing takes very long next to your downswing.'],
    drills: [['Count "one, two, three" going back and "one" coming down', '10 slow swings, no ball'], ['Pause at the top for one second, then swing', '10 balls'], ['Hum one note the whole swing and keep it steady', '10 balls']]},
  {id: 'head', name: 'Head movement', unit: ' in', dp: 1, green: [0, 4.5], pad: 2, am: none, pro: '2 to 4 going back', src: 'G', when: 'impact',
    what: 'the furthest your head gets from where it started, up to impact',
    good: 'Your head stays quiet. That makes it easier to hit the middle of the club face.',
    diff: ['a quieter head', 'more head movement'],
    fix: ['', 'Keep your head steadier. It moves a lot before you hit the ball, so the club has to find the ball again each time.'],
    drills: [['Swing with your shadow in front of you and keep the head of the shadow on one spot', '10 swings, no ball'], ['Rest your forehead lightly on a wall cushion and turn your shoulders back and through', '15 turns'], ['Hit half swings and hold your finish until the ball lands', '15 balls']]},
  {id: 'shoulder', name: 'Shoulder turn', unit: '°', dp: 0, green: [75, 125], pad: 15, am: '87', pro: '87 to 98', src: 'CD', when: 'top', est: true,
    what: 'how far your shoulders turn by the top',
    good: 'You make a big shoulder turn. That is where easy power comes from.',
    diff: ['a smaller shoulder turn', 'a bigger shoulder turn'],
    fix: ['Turn your shoulders more. Try to get your back to face the target at the top.', 'Turn your shoulders a bit less, so you can stay in balance.'],
    drills: [['Cross your arms on your chest and turn until your front shoulder is over your back foot', '15 turns'], ['Hold a club across your shoulders and point it at the ball when you turn back', '15 turns'], ['Hit balls at half speed with your fullest turn', '15 balls']]},
  {id: 'hip', name: 'Hip turn', unit: '°', dp: 0, green: [28, 62], pad: 12, am: '53', pro: '40 to 55', src: 'CD', when: 'top', est: true,
    what: 'how far your hips turn by the top',
    good: 'Your hips turn the right amount going back.',
    diff: ['less hip turn', 'more hip turn'],
    fix: ['Let your hips turn more going back. Your back pocket should move behind you.', 'Keep your hips a little quieter going back, so your shoulders can stretch against them.'],
    drills: [['Stand with your back a few inches from a wall and touch it with your back pocket as you turn', '15 turns'], ['Pull your front foot back a little and make smooth swings', '10 balls'], ['Turn back, stop, check your belt buckle, then swing', '10 balls']]},
  {id: 'spine', name: 'Spine angle at setup', unit: '°', dp: 0, green: [33, 48], pad: 7, am: none, pro: '42', src: 'E', when: 'start', estFace: true,
    what: 'how far you lean over the ball',
    good: 'You set up with a good lean over the ball.',
    diff: ['a taller setup', 'more lean at setup'],
    fix: ['Lean over a little more from your hips when you set up. You are standing too tall.', 'Stand a little taller when you set up. You are leaning over too far.'],
    drills: [['Hold a club along your back so it touches your head and tailbone, then bow from the hips', '10 bows'], ['Set up in front of a mirror, side on, and check your lean', '10 setups'], ['Step away and set up again before every ball', '15 balls']]},
  {id: 'spineChange', name: 'Spine change by impact', unit: '°', dp: 0, sign: true, green: [-8, 6], pad: 5, am: 'more than a pro', pro: '2 less', src: 'F', when: 'impact', estFace: true,
    what: 'how much your lean changes between setup and the hit',
    good: 'You stay down through the ball. Your back keeps the same lean from start to hit.',
    diff: ['more standing up at impact', 'more dipping at impact'],
    fix: ['Stay down through the hit. You stand up before you reach the ball, so the club comes up too.', 'Try not to dip down as you hit. Keep the same lean you started with.'],
    drills: [['Put a chair behind you so your bottom touches it. Keep touching it as you swing', '15 slow swings, no ball'], ['Hit balls with your feet close together', '10 balls'], ['Swing to impact, stop, and check your back pockets still face behind you', '10 stops']]},
  {id: 'knee', name: 'Knee bend at setup', unit: '°', dp: 0, green: [14, 34], pad: 8, am: none, pro: '22 front, 24 back', src: 'E', when: 'start', estFace: true,
    what: 'how bent your knees are when you set up',
    good: 'Your knees have a nice soft bend at the start.',
    diff: ['straighter knees', 'more knee bend'],
    fix: ['Soften your knees a little when you set up. They are too straight.', 'Straighten your knees a little when you set up. You are sitting down too much.'],
    drills: [['Bounce gently on your toes, then settle before each swing', '10 setups'], ['Set up side on to a mirror and check your knees sit over your shoelaces', '10 setups'], ['Hit half swings and keep the same knee bend to the end', '15 balls']]},
];
export const METRIC = Object.fromEntries(METRICS.map(m => [m.id, m]));

export const show = (m, v) => !isFinite(v) ? '–' : (m.sign && v >= .5 ? '+' : '') + (v.toFixed(m.dp) === '-0' ? '0' : v.toFixed(m.dp)) + m.unit;
export const isEst = (m, view) => !!(m.est || (m.estFace && view === 'face'));

/* 1 inside the green zone, sliding to 0 well outside it. */
export function points(m, v) {
  if (!isFinite(v)) return null;
  const off = Math.max(m.green[0] - v, v - m.green[1], 0);
  return Math.max(0, 1 - off / (2 * m.pad));
}
export const colour = (m, v) => { const p = points(m, v); return p === null ? 'none' : p === 1 ? 'green' : p >= .5 ? 'yellow' : 'red'; };
export const WORD = {green: 'Good', yellow: 'Close', red: 'Work on it', none: 'Not measured'};

export function scoreSwing(m) {
  const ps = METRICS.map(k => points(k, m[k.id])).filter(p => p !== null);
  const score = Math.round(100 * ps.reduce((a, b) => a + b, 0) / ps.length);
  return {score, result: score >= 85 ? 'GOOD' : score >= 65 ? 'OKAY' : 'POOR'};
}

export const average = swings => Object.fromEntries(METRICS.map(k => {
  const v = swings.map(s => s.m[k.id]).filter(isFinite);
  return [k.id, v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN];
}));

/* The one thing that differs most, measured against how wide its good zone is. */
export function biggestDiff(a, b) {
  let best = null;
  for (const k of METRICS) {
    const pa = points(k, a[k.id]), pb = points(k, b[k.id]);
    if (pa === null || pb === null) continue;
    const gap = Math.abs(pa - pb) * 3 + Math.abs(a[k.id] - b[k.id]) / (k.green[1] - k.green[0]);
    if (!best || gap > best.gap) best = {k, gap};
  }
  return best.k;
}
export function compareLine(best, worst) {
  const k = biggestDiff(best.m, worst.m), d = worst.m[k.id] - best.m[k.id];
  return `The biggest difference is ${k.name.toLowerCase()}: swing ${best.n} had ${show(k, best.m[k.id])} and swing ${worst.n} had ${show(k, worst.m[k.id])}, so swing ${worst.n} had ${k.diff[d < 0 ? 0 : 1]}.`;
}

export function coach(avg) {
  const margin = k => Math.min(avg[k.id] - k.green[0], k.green[1] - avg[k.id]) / (k.green[1] - k.green[0]);
  const list = METRICS.filter(k => isFinite(avg[k.id])).map(k => ({k, p: points(k, avg[k.id]), g: k.id === 'head' ? (k.green[1] - avg.head) / k.green[1] : margin(k)}));
  list.sort((a, b) => b.p - a.p || b.g - a.g);
  const strong = list.filter(x => x.p === 1).slice(0, 2).map(x => x.k.good), last = list[list.length - 1], k = last.k;
  while (strong.length < 2) {
    const x = list[strong.length];
    strong.push(`${x.k.name} is one of your better numbers right now, at ${show(x.k, avg[x.k.id])}.`);
  }
  const low = avg[k.id] < (k.id === 'head' ? 0 : (k.green[0] + k.green[1]) / 2);
  return {strong, fix: last.p === 1 ? `Nothing is badly off. Every number is in the good zone. Keep working on ${k.name.toLowerCase()}, since it is the one closest to the edge.` : k.fix[low ? 0 : 1], fixId: k.id, drills: k.drills};
}

/* Single tour swings timed by hand (source H). Tempo is the only number published per player
   that this tool also measures well, so the match is on tempo alone and says so. */
const PROS = [['Phil Mickelson', 2.02], ['Rory McIlroy', 2.45], ['Scottie Scheffler', 2.6], ['Fred Couples', 3.34], ['Tiger Woods', 3.69], ['Cameron Young', 4.26]];
export function twin(tempo) {
  if (!isFinite(tempo)) return null;
  const [name, r] = [...PROS].sort((a, b) => Math.abs(a[1] - tempo) - Math.abs(b[1] - tempo))[0];
  return {name, line1: `Your rhythm is closest to ${name}.`, line2: `One timed ${name.split(' ')[1]} swing was ${r.toFixed(2)} to 1 and yours is ${tempo.toFixed(1)} to 1. This compares tempo only, not the whole swing.`};
}

/* First 10 against last 10; with fewer swings, first half against second half. */
export function change(swings) {
  if (swings.length < 4) return null;
  const n = Math.min(10, swings.length >> 1), a = average(swings.slice(0, n)), b = average(swings.slice(-n));
  const sc = s => Math.round(s.reduce((x, y) => x + y.score, 0) / s.length), k = biggestDiff(a, b);
  return {n, from: sc(swings.slice(0, n)), to: sc(swings.slice(-n)), k, a: a[k.id], b: b[k.id]};
}
export function streak(swings) { let c = 0, b = 0; for (const s of swings) { c = s.result === 'GOOD' ? c + 1 : 0; b = Math.max(b, c); } return b; }
