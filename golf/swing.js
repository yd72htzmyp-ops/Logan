/* The golf maths. No browser APIs here, so it can be tested in Node.
   A frame is {t, p:[33 {x,y,v}] in pixels, w:[33 {x,y,z}] in metres}. */

export const NOSE = 0, L_EAR = 7, R_EAR = 8, L_SH = 11, R_SH = 12, L_EL = 13, R_EL = 14, L_WR = 15, R_WR = 16,
  L_HIP = 23, R_HIP = 24, L_KN = 25, R_KN = 26, L_AN = 27, R_AN = 28;
export const JOINTS = [L_SH, R_SH, L_EL, R_EL, L_WR, R_WR, L_HIP, R_HIP, L_KN, R_KN, L_AN, R_AN];

const DEG = 180 / Math.PI;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a, b) => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z || 0) + (b.z || 0)) / 2});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

export function hands(f) {
  const a = f.p[L_WR], b = f.p[R_WR], va = a.v + .05, vb = b.v + .05;
  return {x: (a.x * va + b.x * vb) / (va + vb), y: (a.y * va + b.y * vb) / (va + vb)};
}
export const midHip = f => mid(f.p[L_HIP], f.p[R_HIP]);
export const midSh = f => mid(f.p[L_SH], f.p[R_SH]);
export const head = f => mid(f.p[L_EAR], f.p[R_EAR]);
const torsoLen = frames => median(frames.map(f => dist(midHip(f), midSh(f))));

function handSeries(frames, torso) {
  const xy = frames.map(hands), n = frames.length;
  const h = frames.map((f, i) => (midHip(f).y - xy[i].y) / torso);   // 0 = hip height, 1 = shoulder height
  const v = frames.map((f, i) => {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    return b > a ? dist(xy[a], xy[b]) / torso / Math.max(1e-3, frames[b].t - frames[a].t) : 0;
  });
  return {xy, h, v};
}

/* Pass 1, on the quick scan. A full swing is hands low, high (top), low (impact), high (finish),
   with the second trip much faster than the first. That speed test is what rejects
   "finish, walk back, set up again", which has the same low/high pattern. */
export function findSwings(frames) {
  if (frames.length < 8) return [];
  const torso = torsoLen(frames), {h, v} = handSeries(frames, torso), runs = [];
  h.forEach((y, i) => {
    const k = y > .7 ? 'H' : y < .32 ? 'L' : null;
    if (!k) return;
    const r = runs[runs.length - 1];
    if (r && r.k === k) r.b = i; else runs.push({k, a: i, b: i});
  });
  const out = [], vmax = (a, b) => Math.max(...v.slice(a, b + 1)), T = i => frames[i].t;
  // a clip that is cut off just after the hit still counts: treat its end as the finish
  const tail = runs[runs.length - 1], prev = runs[runs.length - 2];
  if (tail?.k === 'L' && prev?.k === 'H' && T(tail.b) - T(prev.b) < 2.5) runs.push({k: 'H', a: frames.length - 1, b: frames.length - 1});
  for (let i = 1; i + 2 < runs.length; i++) {
    const L1 = runs[i - 1], H1 = runs[i], L2 = runs[i + 1], H2 = runs[i + 2];
    if (H1.k !== 'H') continue;
    const down = vmax(H1.b, H2.a), up = vmax(L1.b, H1.a), through = T(H2.a) - T(H1.b), rise = T(H1.b) - T(L1.b);
    if (down < 1.2 * up || through > 1.2 * rise) continue;
    const slow = clamp(through / .32, 1, 8);
    out.push({rise: T(L1.b), topEnd: T(H1.b), low: [T(L2.a), T(L2.b)], through: T(H2.a), slow,
      from: Math.max(frames[0].t, T(L1.b) - 1.3 * slow, i > 1 ? T(L1.a) : -1e9),
      to: Math.min(frames[frames.length - 1].t, T(H2.a) + 1.1 * slow)});
    i += 2;   // this swing's finish can never be the next swing's top
  }
  return out;
}

export function smooth(frames) {
  const n = frames.length;
  return frames.map((f, i) => {
    const a = frames[Math.max(0, i - 1)], b = frames[Math.min(n - 1, i + 1)];
    if (b.t - a.t > .12) return f;
    const mix = (k, dims) => f[k].map((q, j) => {
      const o = {...q};
      for (const d of dims) o[d] = (a[k][j][d] + 2 * q[d] + b[k][j][d]) / 4;
      return o;
    });
    return {...f, p: mix('p', ['x', 'y']), w: mix('w', ['x', 'y', 'z'])};
  });
}

/* Pass 2, on every frame of one swing: when it starts, tops out, hits and finishes. */
export function findEvents(frames, s) {
  const torso = torsoLen(frames), {xy, h, v} = handSeries(frames, torso), k = s.slow, n = frames.length;
  const at = t => { let b = 0; for (let i = 1; i < n; i++) if (Math.abs(frames[i].t - t) < Math.abs(frames[b].t - t)) b = i; return b; };
  const iRise = at(s.rise), iDown = at(s.topEnd), iThru = at(s.through);
  const vmax = Math.max(...v.slice(iDown, iThru + 1));

  // The hands hang at the top for a few frames, so take the middle of that pause, not its highest frame.
  const hs = h.map((q, i) => {
    let sum = q, c = 1;
    for (const d of [-1, 1]) for (let j = i + d; j >= 0 && j < n && Math.abs(frames[j].t - frames[i].t) <= .036 * k; j += d) { sum += h[j]; c++; }
    return sum / c;
  });
  let peak = iRise;
  for (let i = iRise; i <= iDown; i++) if (hs[i] > hs[peak]) peak = i;
  let p0 = peak, p1 = peak;
  while (p0 > iRise && hs[p0 - 1] > hs[peak] - .02) p0--;
  while (p1 < iThru && hs[p1 + 1] > hs[peak] - .02) p1++;
  const top = at((frames[p0].t + frames[p1].t) / 2);

  // Start: where the hands leave their resting place. Distance is used, not speed, because at
  // 30 frames a second the tracker's jitter looks just like a slow takeaway.
  let go = iRise;
  while (go > 0 && v[go] > .08 * vmax) go--;
  const restA = at(frames[go].t - .45 * k), restB = Math.max(restA, at(frames[go].t - .15 * k)), rest = xy.slice(restA, restB + 1);
  const home = {x: median(rest.map(q => q.x)), y: median(rest.map(q => q.y))};
  let left = iRise;
  while (left > restB && dist(xy[left], home) > .045 * torso) left--;
  const start = Math.min(top - 1, at(frames[left].t - .05 * k));
  const back = Math.max(0, at(frames[start].t - .15 * k));
  const addr = {x: median(xy.slice(back, start + 1).map(q => q.x)), y: median(xy.slice(back, start + 1).map(q => q.y))};

  let impact = at((s.low[0] + s.low[1]) / 2), best = 1e9;
  for (let i = top + 1; i <= iThru; i++) {
    const d = dist(xy[i], addr);
    if (h[i] < .6 && d < best) { best = d; impact = i; }
  }
  let finish = n - 1;
  for (let i = iThru; i < n; i++) if (v[i] < .06 * vmax) { finish = i; break; }
  return {start, top, impact, finish, impactT: frames[impact].t};
}

/* Rejects walking about, a camera being moved, or a cut in the video that looked like a swing. */
export function believable(frames, ev, ppi, sawBall) {
  const E = eventTimes(frames, ev), ratio = (E.top - E.start) / (E.impact - E.top), h0 = head(frames[ev.start]);
  let far = 0;
  for (let i = ev.start; i <= ev.impact; i++) far = Math.max(far, dist(head(frames[i]), h0) / ppi);
  return far < 14 && (sawBall ? ratio > 1 : ratio > 1.4 && ratio < 9);
}

export const eventTimes = (frames, ev) => ({start: frames[ev.start].t, top: frames[ev.top].t, impact: ev.impactT, finish: frames[ev.finish].t});

/* Ankle to knee to hip to shoulder is 77.9% of standing height (Winter's body-segment table). */
export function pixelsPerInch(frames, heightIn) {
  const len = frames.map(f => {
    const side = (h, k, a) => dist(f.p[h], f.p[k]) + dist(f.p[k], f.p[a]);
    return Math.max(side(L_HIP, L_KN, L_AN), side(R_HIP, R_KN, R_AN)) + dist(midHip(f), midSh(f));
  });
  return pct(len, .85) / (.779 * heightIn);
}

export const guessView = f => dist(f.p[L_SH], f.p[R_SH]) / dist(midHip(f), midSh(f)) > .5 ? 'face' : 'line';

const flex = (h, k, a) => {
  const u = [h.x - k.x, h.y - k.y, (h.z || 0) - (k.z || 0)], w = [a.x - k.x, a.y - k.y, (a.z || 0) - (k.z || 0)];
  const dot = u[0] * w[0] + u[1] * w[1] + u[2] * w[2];
  return 180 - Math.acos(clamp(dot / Math.hypot(...u) / Math.hypot(...w), -1, 1)) * DEG;
};
const flat = q => ({x: q.x, y: q.y});
export const heading = (w, l, r) => Math.atan2(w[r].z - w[l].z, w[r].x - w[l].x) * DEG;
export const wrap = d => ((d + 540) % 360) - 180;

/* Everything that can be read off one frame. Down the line the spine and knees bend across the
   picture, so the flat image is the better source; face-on they bend towards the camera, so the
   tracker's own depth guess has to be used, and those numbers are marked as estimates. */
export function pose(f, view) {
  const P = f.p, W = f.w, hip = view === 'line' ? midHip(f) : mid(W[L_HIP], W[R_HIP]), sh = view === 'line' ? midSh(f) : mid(W[L_SH], W[R_SH]);
  const lean = view === 'line' ? Math.abs(sh.x - hip.x) : Math.abs(sh.z - hip.z);
  const g = view === 'line' ? i => flat(P[i]) : i => W[i];
  return {
    spine: Math.atan2(lean, hip.y - sh.y) * DEG,
    knee: (flex(g(L_HIP), g(L_KN), g(L_AN)) + flex(g(R_HIP), g(R_KN), g(R_AN))) / 2,
    head: head(f),
  };
}

const around = (frames, i, r, view) => {
  const ps = frames.slice(Math.max(0, i - r), i + r + 1).map(f => pose(f, view));
  return {spine: median(ps.map(q => q.spine)), knee: median(ps.map(q => q.knee)),
    head: {x: median(ps.map(q => q.head.x)), y: median(ps.map(q => q.head.y))}};
};

export function measure(frames, ev, opt) {
  const {view, ppi} = opt, a = around(frames, Math.max(0, ev.start - 1), 2, view), im = around(frames, ev.impact, 1, view);
  const E = eventTimes(frames, ev), bs = E.top - E.start, ds = E.impact - E.top;
  let headMove = 0;
  for (let i = ev.start; i <= ev.impact; i++) headMove = Math.max(headMove, dist(head(frames[i]), a.head) / ppi);
  return {
    base: a,
    m: {tempo: ds > 0 ? bs / ds : NaN, head: headMove, spine: a.spine, spineChange: im.spine - a.spine, knee: a.knee,
      hip: opt.turn?.hip ?? NaN, shoulder: opt.turn?.shoulder ?? NaN},
    back: bs, down: ds, slowed: ds > .5,
  };
}

/* What the panel shows while the video plays. */
export function live(f, base, view, ppi) {
  const q = pose(f, view);
  return {spine: q.spine, knee: q.knee, head: dist(q.head, base.head) / ppi};
}

/* The pose at any moment, blended from the tracked frames on either side. */
export function poseAt(frames, t) {
  let a = 0, b = frames.length - 1;
  if (t <= frames[0].t) return frames[0];
  if (t >= frames[b].t) return frames[b];
  while (b - a > 1) { const c = (a + b) >> 1; frames[c].t <= t ? a = c : b = c; }
  const A = frames[a], B = frames[b], k = (t - A.t) / (B.t - A.t || 1), mixer = dims => (q, j, arr) => {
    const o = {...q}, r = (arr === A.p ? B.p : B.w)[j];
    for (const d of dims) o[d] = q[d] + (r[d] - q[d]) * k;
    return o;
  };
  return {t, p: A.p.map(mixer(['x', 'y', 'v'])), w: A.w.map(mixer(['x', 'y', 'z']))};
}
