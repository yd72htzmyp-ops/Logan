/* The coach video: 1080 by 1350, lines on the clip, a panel on the right, sound kept. */
import {CanvasSink, CanvasSource, EncodedPacketSink, EncodedAudioPacketSource, Output, Mp4OutputFormat, BufferTarget, getFirstEncodableVideoCodec} from './vendor/mediabunny.min.mjs';
import * as S from './swing.js';
import * as B from './bench.js';
import * as D from './draw.js';

const W = 1080, H = 1350, PANEL = 372, LEFT = W - PANEL, C = D.C;
const font = (w, s) => `${w} ${s}px Archivo, system-ui, sans-serif`;

/* Choose the part of the picture that holds the golfer and the whole club. */
function frameOn(v, size, session) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const add = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
  for (const s of session.swings) {
    for (const f of s.a.frames) for (const p of f.p) add(p.x, p.y);
    for (const q of s.a.club) if (q.ok) add(q.x, q.y);
    if (s.a.ball) add(s.a.ball.x, s.a.ball.y);
  }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(size.w, x1); y1 = Math.min(size.h, y1);
  const asp = LEFT / H, w = Math.min(Math.max(size.w, (y1 - y0) * asp), Math.max((x1 - x0) * 1.12, (y1 - y0) * 1.12 * asp, size.w * .3)), h = w / asp;
  const fit = (c, len, full) => len >= full ? (full - len) / 2 : Math.max(0, Math.min(full - len, c - len / 2));
  return {x: fit((x0 + x1) / 2, w, size.w), y: fit((y0 + y1) / 2, h, size.h), w, h, k: LEFT / w};
}

function text(x, s, px, py, f, col, align = 'left', max) { x.font = f; x.fillStyle = col; x.textAlign = align; x.fillText(s, px, py, max); }

const WHEN = {start: s => s.E.start, top: s => s.E.top, impact: s => s.E.impact};

function panel(x, t, f, cur, session) {
  x.fillStyle = C.panel; x.fillRect(LEFT, 0, PANEL, H);
  x.fillStyle = C.accent; x.fillRect(LEFT, 0, 4, H);
  const l = LEFT + 30, r = W - 26, many = session.swings.length > 1;
  text(x, 'Golf', l, 84, font(800, 62), C.ink);
  text(x, session.view === 'line' ? 'From behind' : 'Face-on', l, 122, font(500, 25), C.dim);
  text(x, many ? `Swing ${cur.n} of ${session.swings.length}` : 'Your swing', l, 190, font(700, 34), C.accent);

  const base = cur.base, on = t >= cur.E.start - .3 && t <= cur.E.finish + 1.2 * cur.a.slow, now = S.live(f, base, session.view, cur.a.ppi);
  const rows = [['Spine angle', `${now.spine.toFixed(0)}°`], ['Knee bend', `${now.knee.toFixed(0)}°`], ['Head moved', on ? `${now.head.toFixed(1)} in` : '–']];
  text(x, 'Live', l, 252, font(700, 25), C.dim);
  rows.forEach(([n, v], i) => { const y = 304 + i * 62; text(x, n, l, y, font(500, 27), C.ink); text(x, v, r, y + 3, font(800, 40), C.ink, 'right'); });
  x.fillStyle = C.line; x.fillRect(l, 466, r - l, 2);
  text(x, 'Checks', l, 514, font(700, 25), C.dim);
  B.METRICS.forEach((m, i) => {
    const y = 566 + i * 82, v = cur.m[m.id], known = t >= WHEN[m.when](cur) && isFinite(v);
    D.mark(x, l + 17, y - 1, 17, known ? B.colour(m, v) : 'none');
    text(x, m.name, l + 48, y - 7, font(600, 24), known ? C.ink : C.dim, 'left', r - l - 48);
    text(x, known ? B.show(m, v) + (B.isEst(m, session.view) ? ' (estimate)' : '') : '', l + 48, y + 23, font(700, 24), C.ink);
  });
  if (many) {
    const done = session.swings.filter(s => t >= s.flash), n = k => done.filter(s => s.result === k).length;
    x.fillStyle = C.line; x.fillRect(l, 1150, r - l, 2);
    [['GOOD', 'Good', 'green'], ['OKAY', 'Okay', 'yellow'], ['POOR', 'Poor', 'red']].forEach(([k, name, col], i) => {
      const cx = l + (r - l) * (i + .5) / 3;
      text(x, String(n(k)), cx, 1238, font(800, 62), C.ink, 'center'); D.mark(x, cx - 38, 1276, 9, col); text(x, name, cx - 23, 1285, font(600, 24), C.dim);
    });
  }
  if (session.brand) text(x, session.brand, (l + r) / 2, 1326, font(600, 21), C.dim, 'center', r - l);
}

function summary(x, session) {
  const sw = session.swings, n = k => sw.filter(s => s.result === k).length, ch = B.change(sw);
  x.fillStyle = C.bg; x.fillRect(0, 0, W, H); x.fillStyle = C.accent; x.fillRect(0, 0, W, 14);
  text(x, 'Session summary', 80, 150, font(800, 72), C.ink);
  text(x, `${sw.length} swings, average score`, 80, 216, font(500, 34), C.dim);
  text(x, String(session.score), 72, 470, font(800, 270), C.accent);
  [['GOOD', 'Good', 'green'], ['OKAY', 'Okay', 'yellow'], ['POOR', 'Poor', 'red']].forEach(([k, name, col], i) => {
    const px = 80 + i * 310; text(x, String(n(k)), px, 660, font(800, 110), C.ink); D.mark(x, px + 14, 700, 14, col); text(x, name, px + 40, 712, font(600, 34), C.dim);
  });
  x.fillStyle = C.line; x.fillRect(80, 770, W - 160, 2);
  text(x, 'Best streak of good swings', 80, 850, font(500, 36), C.dim); text(x, String(B.streak(sw)), W - 80, 856, font(800, 56), C.ink, 'right');
  if (ch) {
    const tag = ch.n === 10 ? ['First 10', 'Last 10'] : [`First ${ch.n}`, `Last ${ch.n}`];
    text(x, 'How your form changed', 80, 960, font(500, 36), C.dim);
    [[tag[0], ch.from, ch.a], [tag[1], ch.to, ch.b]].forEach(([name, sc, v], i) => {
      const px = 80 + i * 470; text(x, name, px, 1030, font(700, 36), C.accent); text(x, `Score ${sc}`, px, 1092, font(800, 52), C.ink);
      text(x, `${ch.k.name} ${B.show(ch.k, v)}`, px, 1140, font(500, 30), C.dim, 'left', 440);
    });
  } else text(x, 'Film 4 or more swings to see how your form changes.', 80, 960, font(500, 32), C.dim);
  if (session.brand) text(x, session.brand, W / 2, 1290, font(600, 30), C.dim, 'center');
}

export async function makeVideo(v, size, session, onProgress, stop) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const x = canvas.getContext('2d', {alpha: false}), many = session.swings.length > 1, box = frameOn(v, size, session);
  const total = v.dur + (many ? 5 : 0), bitrate = Math.min(7e6, 180e6 * 8 / total);   // long sessions stay under about 180 MB
  const codec = await getFirstEncodableVideoCodec(['avc', 'hevc', 'vp9'], {width: W, height: H, bitrate});
  if (!codec) throw new Error('This browser cannot save video. Update your phone, or try Safari or Chrome.');
  const out = new Output({format: new Mp4OutputFormat({fastStart: 'in-memory'}), target: new BufferTarget()});
  const src = new CanvasSource(canvas, {codec, bitrate, keyFrameInterval: 2});
  out.addVideoTrack(src);
  let audio = null;
  try {
    const at = await v.input.getPrimaryAudioTrack(), ac = at && await at.getCodec();
    if (ac && out.format.getSupportedCodecs().includes(ac)) { audio = {track: at, src: new EncodedAudioPacketSource(ac), cfg: await at.getDecoderConfig()}; out.addAudioTrack(audio.src); }
  } catch (e) { audio = null; }
  await out.start();
  const sound = (async () => {
    if (!audio) return;
    let first = true;
    for await (const p of new EncodedPacketSink(audio.track).packets()) {
      const ts = p.timestamp - v.t0;
      if (ts < 0) continue;
      await audio.src.add(p.clone({timestamp: ts}), first ? {decoderConfig: audio.cfg} : undefined); first = false;
    }
    audio.src.close();
  })();

  const px = Math.min(v.W, Math.round(size.w * box.k)), sink = new CanvasSink(v.track, {width: px, height: Math.round(px * v.H / v.W), fit: 'fill', poolSize: 2});
  const u = 1 / box.k * 1.25, sw = session.swings; let last = -1, n = 0, prev = null;
  const tiny = document.createElement('canvas'), tx = tiny.getContext('2d'); tiny.width = 24; tiny.height = Math.round(24 * v.H / v.W);
  const step = 1 / 30.5, iter = sink.canvases(v.t0, v.end);
  const paint = c => {
    const t = c.timestamp;
    x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
    x.save(); x.beginPath(); x.rect(0, 0, LEFT, H); x.clip();
    if (box.y < 0 || box.x < 0) {   // the picture does not fill the space: put a soft, dark copy of it behind
      const q = Math.max(LEFT / tiny.width, H / tiny.height) * 1.02;
      tx.drawImage(c.canvas, 0, 0, tiny.width, tiny.height); x.imageSmoothingQuality = 'high';
      x.drawImage(tiny, (LEFT - tiny.width * q) / 2, (H - tiny.height * q) / 2, tiny.width * q, tiny.height * q);
      x.fillStyle = 'rgba(13,19,16,.55)'; x.fillRect(0, 0, LEFT, H);
    }
    x.scale(box.k, box.k); x.translate(-box.x, -box.y);
    x.drawImage(c.canvas, 0, 0, size.w, size.h);
    const cur = sw.find((s, i) => i === sw.length - 1 || t < Math.max(s.E.finish, (s.E.finish + sw[i + 1].E.start) / 2)) || sw[0];
    const own = t >= cur.a.frames[0].t && t <= cur.a.frames[cur.a.frames.length - 1].t, f = S.poseAt(own ? cur.a.frames : session.scan, t);
    if (t <= cur.E.finish + 1.5 * cur.a.slow) D.path(x, cur.a, t, u);
    D.body(x, f, u);
    D.club(x, D.nearest(cur.a.club, t), u);
    if (cur.a.ball && own && t < cur.E.impact) D.ball(x, cur.a.ball, u);
    x.restore();
    panel(x, t, f, cur, session);
    const hot = sw.find(s => t >= s.flash && t < s.flash + 1);
    if (hot) {
      const col = {GOOD: 'green', OKAY: 'yellow', POOR: 'red'}[hot.result], cx = LEFT / 2;
      x.fillStyle = 'rgba(13,19,16,.82)'; x.fillRect(0, 470, LEFT, 330); x.fillStyle = C[col]; x.fillRect(0, 470, LEFT, 8); x.fillRect(0, 792, LEFT, 8);
      text(x, `Swing ${hot.n}`, cx, 548, font(600, 44), C.ink, 'center'); text(x, {GOOD: 'Good', OKAY: 'Okay', POOR: 'Poor'}[hot.result], cx, 690, font(800, 150), C[col], 'center'); text(x, `Score ${hot.score}`, cx, 758, font(700, 46), C.ink, 'center');
    }
  };
  // each frame is held until the next one that is kept, so the length matches the clip exactly
  for await (const c of iter) {
    if (stop?.()) { await out.cancel(); throw new Error('stopped'); }
    if (last >= 0 && c.timestamp - last < step) continue;
    if (prev !== null) await src.add(prev - v.t0, c.timestamp - prev);
    last = prev = c.timestamp;
    paint(c);
    if (++n % 5 === 0) { onProgress?.((c.timestamp - v.t0) / v.dur, canvas); await new Promise(r => setTimeout(r)); }
  }
  await src.add(prev - v.t0, Math.max(.01, v.end - prev));
  if (many) { summary(x, session); for (let i = 0; i < 50; i++) await src.add(v.dur + i / 10, .1); }
  src.close();
  await sound; await out.finalize();
  return {blob: new Blob([out.target.buffer], {type: 'video/mp4'}), codec};
}
