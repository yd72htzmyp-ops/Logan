/* Reads the video and finds the body, the ball and the club. Everything runs on this device. */
import {Input, BlobSource, ALL_FORMATS, CanvasSink} from './vendor/mediabunny.min.mjs';
import {PoseLandmarker} from './vendor/vision_bundle.mjs';
import * as S from './swing.js';

const here = p => new URL(p, import.meta.url).href;
let model, model3d, clock = 0;

/* Kept in the browser's cache after the first visit, so later sessions start quickly. */
async function getModel(name, size, onProgress) {
  const url = here('vendor/' + name);
  let box; try { box = await caches.open('swing-coach-models-1'); } catch (e) {}
  const kept = await box?.match(url).catch(() => null);
  if (kept) return new Uint8Array(await kept.arrayBuffer());
  const res = await fetch(url);
  if (!res.ok) throw new Error('The body tracker could not be downloaded. Check your connection and try again.');
  const parts = [], rd = res.body.getReader();
  for (let got = 0, r; !(r = await rd.read()).done;) { parts.push(r.value); got += r.value.length; onProgress?.(Math.min(1, got / size)); }
  const blob = new Blob(parts);
  try { await box?.put(url, new Response(blob)); } catch (e) {}
  return new Uint8Array(await blob.arrayBuffer());
}

async function build(bytes, runningMode) {
  const files = {wasmLoaderPath: here('vendor/vision_wasm_internal.js'), wasmBinaryPath: here('vendor/vision_wasm_internal.wasm')};
  const make = delegate => PoseLandmarker.createFromOptions(files, {baseOptions: {modelAssetBuffer: bytes.slice(), delegate}, runningMode, numPoses: 1});
  try { return await make('GPU'); } catch (e) { console.warn('GPU tracking unavailable, using CPU', e); return make('CPU'); }
}

/* Two trackers: a quick one for every frame, and a bigger one, much better at depth, that only
   looks at setup and the top of the swing to work out how far the hips and shoulders turned. */
export async function loadModel(onProgress) {
  if (!model) model = await build(await getModel('pose_landmarker_full.task', 9398198, p => onProgress?.(p * .25)), 'VIDEO');
  if (!model3d) model3d = await build(await getModel('pose_landmarker_heavy.task', 30664242, p => onProgress?.(.25 + p * .75)), 'IMAGE');
}

export async function openVideo(file) {
  const input = new Input({source: new BlobSource(file), formats: ALL_FORMATS});
  let track;
  try { track = await input.getPrimaryVideoTrack(); } catch (e) { throw new Error('This file could not be read as a video.'); }
  if (!track) throw new Error('This file has no video in it.');
  if (typeof VideoDecoder === 'undefined') throw new Error('This browser is too old to read video. Update your phone, or try Safari or Chrome.');
  if (!await track.canDecode()) throw new Error('This browser cannot play this kind of video. Try Safari on an iPhone, or save the clip as "Most Compatible".');
  const W = await track.getDisplayWidth(), H = await track.getDisplayHeight(), t0 = await track.getFirstTimestamp();
  const end = await track.computeDuration(), stats = await track.computePacketStats(200);
  return {file, input, track, W, H, t0, end, dur: end - t0, fps: stats.averagePacketRate || 30, name: file.name};
}

/* The working copy is small: the tracker shrinks its input anyway, and it keeps phones cool. */
function workSize(v) { const k = Math.min(1, 860 / Math.max(v.W, v.H)); return {w: Math.round(v.W * k), h: Math.round(v.H * k)}; }

function detect(canvas, step) {
  clock += step;
  const r = model.detectForVideo(canvas, clock);
  const p = r.landmarks[0], w = r.worldLandmarks[0];
  const out = p && {p: p.map(q => ({x: q.x * canvas.width, y: q.y * canvas.height, v: q.visibility ?? 1})), w: w.map(q => ({x: q.x, y: q.y, z: q.z}))};
  r.close?.();
  return out;
}

const breathe = () => new Promise(r => setTimeout(r));

/* Pass 1: every third frame, but never more than 12 a second (120 fps clips would crawl). */
export async function scan(v, onProgress, stop) {
  const {w, h} = workSize(v), sink = new CanvasSink(v.track, {width: w, height: h, fit: 'fill', poolSize: 2});
  const step = Math.max(3 / v.fps, 1 / 12), times = [];
  for (let t = v.t0; t < v.end; t += step) times.push(t);
  const out = []; let i = 0, last = -1;
  for await (const c of sink.canvasesAtTimestamps(times)) {
    i++;
    if (stop?.()) throw new Error('stopped');
    if (!c || c.timestamp === last) continue;
    last = c.timestamp;
    const d = detect(c.canvas, 100);
    if (d) out.push({t: c.timestamp, ...d});
    if (i % 4 === 0) { onProgress?.(i / times.length, c.canvas, d); await breathe(); }
  }
  return {frames: out, seen: i ? out.length / i : 0, w, h};
}

const GH = 600;   // height of the grey copies used for ball and club

/* Pass 2: one swing, frame by frame. High frame rates are used in full where it matters,
   from the top of the swing to just after impact, and thinned to 30 a second elsewhere. */
async function dense(v, s, size, onProgress, stop) {
  const sink = new CanvasSink(v.track, {width: size.w, height: size.h, fit: 'fill', poolSize: 2});
  const k = Math.min(1, GH / Math.max(size.h, size.w)), gw = Math.round(size.w * k), gh = Math.round(size.h * k);
  const g = new OffscreenCanvas(gw, gh).getContext('2d', {willReadFrequently: true});
  const fine = [s.topEnd - .35 * s.slow, s.through + .1 * s.slow], frames = [], grey = [];
  let last = -1;
  for await (const c of sink.canvases(s.from, s.to + .001)) {
    if (stop?.()) throw new Error('stopped');
    const gap = c.timestamp >= fine[0] && c.timestamp <= fine[1] ? 1 / 125 : 1 / 31;
    if (last >= 0 && c.timestamp - last < gap * .98) continue;
    last = c.timestamp;
    if (!frames.length) { detect(c.canvas, 5000); detect(c.canvas, 100); }   // let the tracker settle on the first frame
    const d = detect(c.canvas, 100);   // a big time step keeps the tracker's own smoothing from lagging fast hands
    if (!d) continue;
    g.drawImage(c.canvas, 0, 0, gw, gh);
    const px = g.getImageData(0, 0, gw, gh).data, y = new Uint8Array(gw * gh);
    for (let i = 0, j = 0; i < y.length; i++, j += 4) y[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
    frames.push({t: c.timestamp, ...d}); grey.push(y);
    if (frames.length % 5 === 0) { onProgress?.((c.timestamp - s.from) / (s.to - s.from), c.canvas, d); await breathe(); }
  }
  return {frames: S.smooth(frames), grey, gw, gh, k};
}

export async function measureTurn(v, a, size) {
  const sink = new CanvasSink(v.track, {width: size.w, height: size.h, fit: 'fill'}), F = a.frames, f0 = F[a.ev.start];
  // The depth model reads a golfer facing left (a left-hander from behind) badly, so mirror them.
  const mirror = S.guessView(f0) === 'line' && S.hands(f0).x < S.midHip(f0).x, m = new OffscreenCanvas(size.w, size.h), mx = m.getContext('2d');
  if (mirror) { mx.translate(size.w, 0); mx.scale(-1, 1); }
  const look = async i => {
    const out = [];
    for (const o of [-4, -2, 0, 2]) {
      const c = await sink.getCanvas(F[Math.max(0, Math.min(F.length - 1, i + o))].t + 1e-4), r = c && (mirror && mx.drawImage(c.canvas, 0, 0), model3d.detect(mirror ? m : c.canvas)), w = r?.worldLandmarks[0];
      if (w) out.push({hip: S.heading(w, S.L_HIP, S.R_HIP), sh: S.heading(w, S.L_SH, S.R_SH)});
      r?.close?.();
    }
    return out;
  };
  const A = await look(a.ev.start), T = await look(a.ev.top);
  if (!A.length || !T.length) return null;
  const turn = k => S.median(A.flatMap(x => T.map(y => Math.abs(S.wrap(y[k] - x[k])))));
  return {hip: turn('hip'), shoulder: turn('sh')};
}

/* The ball: a small bright spot on the ground that is there at setup and gone afterwards.
   The moment it goes is a far better impact time than anything the body can give. */
function findBall(d, ev) {
  const {frames, grey, gw, gh, k} = d, f = frames[ev.start], P = f.p;
  const ankle = Math.max(P[S.L_AN].y, P[S.R_AN].y) * k, body = ankle - Math.min(P[S.L_SH].y, P[S.R_SH].y) * k;
  const ax = (P[S.L_AN].x + P[S.R_AN].x) / 2 * k;
  const x0 = Math.max(4, ax - body * 1.1 | 0), x1 = Math.min(gw - 5, ax + body * 1.1 | 0);
  const y0 = Math.max(4, ankle - body * .22 | 0), y1 = Math.min(gh - 5, ankle + body * .3 | 0);
  if (y1 - y0 < 6) return null;
  const pick = (from, to) => { const n = Math.min(5, to - from + 1), a = []; for (let i = 0; i < n; i++) a.push(grey[from + Math.round(i * (to - from) / Math.max(1, n - 1))]); return a; };
  const med = (set, o) => { const s = set.map(g => g[o]).sort((a, b) => a - b); return s[s.length >> 1]; };
  // "before" is taken during the backswing, when the club is out of the way
  const before = pick(Math.round((ev.start + ev.top) / 2), ev.top), after = pick(Math.min(grey.length - 1, Math.max(ev.finish - 3, ev.impact + 2)), grey.length - 1);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, drop = new Float32Array(w * h), A = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y + y0) * gw + x + x0; A[y * w + x] = med(before, o); drop[y * w + x] = A[y * w + x] - med(after, o); }
  const seen = new Uint8Array(w * h), maxD = Math.max(5, body * .05), feet = [S.L_AN, S.R_AN, 29, 30, 31, 32].map(i => ({x: P[i].x * k, y: P[i].y * k}));
  let best = null;
  for (let i = 0; i < drop.length; i++) {
    if (seen[i] || drop[i] < 28) continue;
    const q = [i]; seen[i] = 1; let n = 0, sx = 0, sy = 0, sum = 0, a = w, b = 0, c = h, e = 0;
    while (q.length) {
      const o = q.pop(), x = o % w, y = o / w | 0;
      n++; sx += x; sy += y; sum += drop[o]; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); e = Math.max(e, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy, O = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && !seen[O] && drop[O] >= 28) { seen[O] = 1; q.push(O); } }
    }
    const bw = b - a + 1, bh = e - c + 1, cx = sx / n + x0, cy = sy / n + y0;
    if (n < 3 || bw > maxD || bh > maxD || n < .45 * bw * bh || Math.max(bw, bh) > 2.6 * Math.min(bw, bh)) continue;
    if (feet.some(q => Math.hypot(q.x - cx, q.y - cy) < body * .06)) continue;
    const score = sum / n * Math.sqrt(n);
    if (!best || score > best.score) best = {score, x: cx, y: cy, r: Math.max(bw, bh) / 2, contrast: sum / n};
  }
  if (!best || best.contrast < 34) return null;
  const R = Math.max(1, Math.round(best.r * .7)), lvl = g => { let s = 0, n = 0; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { s += g[(Math.round(best.y) + y) * gw + Math.round(best.x) + x]; n++; } return s / n; };
  const L = grey.map(lvl), hi = S.median(L.slice(Math.round((ev.start + ev.top) / 2), ev.top + 1)), lo = S.median(L.slice(Math.min(L.length - 1, ev.finish - 2))), cut = (hi + lo) / 2;
  if (hi - lo < 20) return null;
  let gone = L.length - 1;
  while (gone > ev.top && L[gone] < cut) gone--;
  gone++;
  const T = i => frames[i]?.t ?? 1e9;
  if (gone >= L.length || Math.abs(T(gone) - T(ev.impact)) > .35 * (T(ev.impact) - T(ev.top)) + .07) return null;
  return {x: best.x / k, y: best.y / k, r: Math.max(best.r / k, 3), gone, goneT: (T(gone) + T(gone - 1)) / 2};
}

/* The club: for each frame, look along 120 directions out from the hands for a thin line or
   for movement, then choose the smoothest run of directions through the whole swing. */
function findClub(d, ev, ppi, slow) {
  const {frames, grey, gw, gh, k} = d, NA = 120, len = 46 * ppi * k, r0 = 5 * ppi * k, i0 = Math.max(1, ev.start - 2), i1 = Math.min(frames.length - 2, ev.finish + 3);
  const cells = [], steps = Math.max(20, Math.round((len - r0) / 1.5));
  const seg = (px, py, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy + 1e-6))); return Math.hypot(px - a.x - u * dx, py - a.y - u * dy); };
  const BONES = [[S.L_SH, S.R_SH, 4], [S.L_HIP, S.R_HIP, 5], [S.L_SH, S.L_HIP, 5], [S.R_SH, S.R_HIP, 5], [S.L_HIP, S.L_KN, 4.2], [S.R_HIP, S.R_KN, 4.2], [S.L_KN, S.L_AN, 3.4], [S.R_KN, S.R_AN, 3.4], [S.L_SH, S.L_EL, 3], [S.R_SH, S.R_EL, 3], [S.L_EL, S.L_WR, 2.4], [S.R_EL, S.R_WR, 2.4], [S.NOSE, S.L_EAR, 5], [S.NOSE, S.R_EAR, 5]];
  for (let i = i0; i <= i1; i++) {
    const f = frames[i], g = grey[i], gp = grey[i - 1], gn = grey[i + 1], hd = S.hands(f), hx = hd.x * k, hy = hd.y * k;
    const bones = BONES.map(([a, b, r]) => [{x: f.p[a].x * k, y: f.p[a].y * k}, {x: f.p[b].x * k, y: f.p[b].y * k}, r * ppi * k]);
    const row = [];
    for (let a = 0; a < NA; a++) {
      const th = a / NA * 2 * Math.PI, cx = Math.cos(th), sy = Math.sin(th), nx = -sy, ny = cx;
      let run = 0, bestRun = 0, end = 0;
      for (let s = 0; s < steps; s++) {
        const r = r0 + (len - r0) * s / steps, x = hx + cx * r, y = hy + sy * r;
        if (x < 4 || y < 4 || x > gw - 5 || y > gh - 5) break;
        if (bones.some(b => seg(x, y, b[0], b[1]) < b[2])) { run -= .12; continue; }
        // allow the ray to bend by a pixel or two, since the hands are only roughly placed
        let e = 0;
        for (let o = -2; o <= 2; o++) {
          const X = Math.round(x + nx * o), Y = Math.round(y + ny * o), at = (q, m) => q[Math.round(Y + ny * m) * gw + Math.round(X + nx * m)];
          const c = at(g, 0), l = at(g, 3) - c, rr = at(g, -3) - c, line = l * rr > 0 ? Math.min(Math.abs(l), Math.abs(rr)) : 0;
          const mv = Math.min(Math.abs(c - gp[Y * gw + X]), Math.abs(c - gn[Y * gw + X]));
          e = Math.max(e, Math.min(1, line / 26) * .6 + Math.min(1, mv / 26) * .9);
        }
        run += Math.min(1, e) - .38;
        if (run > bestRun) { bestRun = run; end = r; }
      }
      row.push({s: bestRun / steps, r: end});
    }
    cells.push(row);
  }
  // Second look around the chosen direction in half-degree steps, to lay the line on the shaft
  // itself and run it out to the club head.
  const sharpen = (i, th0, was) => {
    const f = frames[i], g = grey[i], gp = grey[i - 1], gn = grey[i + 1], hd = S.hands(f), hx = hd.x * k, hy = hd.y * k; let best = null;
    for (let a = -10; a <= 10; a++) {
      const th = th0 + a * Math.PI / 360, cx = Math.cos(th), sy = Math.sin(th); let run = 0, top = 0, end = 0;
      for (let r = r0; r < len * 1.08; r += 1) {
        const X = Math.round(hx + cx * r), Y = Math.round(hy + sy * r);
        if (X < 4 || Y < 4 || X > gw - 5 || Y > gh - 5) break;
        const c = g[Y * gw + X], at = m => g[Math.round(Y + cx * m) * gw + Math.round(X - sy * m)] - c, l = at(3), q = at(-3);
        const line = l * q > 0 ? Math.min(Math.abs(l), Math.abs(q)) : 0, mv = Math.min(Math.abs(c - gp[Y * gw + X]), Math.abs(c - gn[Y * gw + X]));
        run += Math.min(1, Math.min(1, line / 26) * .7 + Math.min(1, mv / 26) * .7) - .3;
        if (run > top) { top = run; end = r; }
      }
      if (!best || top > best.top) best = {top, th, end};
    }
    return best.end > was.r * .8 ? [best.th, {s: was.s, r: Math.max(best.end, was.r)}] : [th0, was];
  };
  // Viterbi
  const cost = cells.map(() => new Float32Array(NA)), from = cells.map(() => new Int16Array(NA)), D = Math.round(NA * .27);
  cells[0].forEach((c, a) => cost[0][a] = c.s);
  for (let i = 1; i < cells.length; i++) for (let a = 0; a < NA; a++) {
    let b = -1e9, w = 0;
    for (let q = -D; q <= D; q++) { const p = (a + q + NA) % NA, c = cost[i - 1][p] - Math.abs(q) * .0035; if (c > b) { b = c; w = p; } }
    cost[i][a] = b + cells[i][a].s; from[i][a] = w;
  }
  let a = cost[cost.length - 1].reduce((m, c, i, arr) => c > arr[m] ? i : m, 0);
  const path = new Array(cells.length);
  for (let i = cells.length - 1; i >= 0; i--) { path[i] = a; a = from[i][a]; }
  const pts = path.map((a, j) => {
    const f = frames[i0 + j], hd = S.hands(f), [th, c] = sharpen(i0 + j, a / NA * 2 * Math.PI, cells[j][a]);
    return {t: frames[i0 + j].t, s: c.s, len: c.r / k / ppi, hx: hd.x, hy: hd.y, x: hd.x + Math.cos(th) * c.r / k, y: hd.y + Math.sin(th) * c.r / k};
  });
  pts.forEach(p => p.ok = p.s > .12 && p.len > 16);
  // bridge short gaps, where the shaft crosses the body, so the path reads as one curve
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].ok || !pts[i - 1].ok) continue;
    let j = i; while (j < pts.length && !pts[j].ok) j++;
    const A = pts[i - 1], B = pts[j];
    if (B && B.t - A.t < .16 * slow) {
      const ta = Math.atan2(A.y - A.hy, A.x - A.hx), d = Math.atan2(B.y - B.hy, B.x - B.hx) - ta, turn = Math.atan2(Math.sin(d), Math.cos(d)), ra = Math.hypot(A.x - A.hx, A.y - A.hy), rb = Math.hypot(B.x - B.hx, B.y - B.hy);
      if (Math.abs(turn) < 1.9) for (let m = i; m < j; m++) { const q = pts[m], u = (q.t - A.t) / (B.t - A.t), th = ta + turn * u, r = ra + (rb - ra) * u; q.fill = true; q.x = q.hx + Math.cos(th) * r; q.y = q.hy + Math.sin(th) * r; }
    }
    i = j;
  }
  return pts;
}

export async function analyseSwing(v, s, size, opt, onProgress, stop) {
  const d = await dense(v, s, size, onProgress, stop);
  if (d.frames.length < 12) return null;
  const ev = S.findEvents(d.frames, s);
  if (ev.top <= ev.start || ev.impact <= ev.top) return null;
  const ball = findBall(d, ev);
  if (ball) { ev.impact = ball.gone; ev.impactT = ball.goneT; }
  const ppi = S.pixelsPerInch(d.frames, opt.heightIn), club = findClub(d, ev, ppi, s.slow), out = {frames: d.frames, ev, ball, club, ppi, slow: s.slow};
  if (!S.believable(d.frames, ev, ppi, !!ball)) return null;
  out.turn = await measureTurn(v, out, size);
  return out;
}

export async function still(v, t, width) {
  const h = Math.round(width * v.H / v.W), sink = new CanvasSink(v.track, {width, height: h, fit: 'fill'});
  return (await sink.getCanvas(Math.max(v.t0, t)))?.canvas;
}
