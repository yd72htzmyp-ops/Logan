/* Drawing shared by the check frames, the coach video and the report. */
import * as S from './swing.js';
export const C = {bg: '#0d1310', panel: '#121a16', line: '#26322b', ink: '#f4f7f4', dim: '#9db0a4', accent: '#d8ff3e', body: '#ffffff', club: '#d8ff3e', back: '#5cc8ff',
  green: '#3ddc84', yellow: '#ffc93c', red: '#ff5d5d', none: '#62736a'};

const LIMBS = [[S.L_SH, S.L_EL], [S.L_EL, S.L_WR], [S.R_SH, S.R_EL], [S.R_EL, S.R_WR], [S.L_HIP, S.L_KN], [S.L_KN, S.L_AN], [S.R_HIP, S.R_KN], [S.R_KN, S.R_AN], [S.L_SH, S.R_SH], [S.L_HIP, S.R_HIP]];

/* Arms, back and legs, with a dot on each joint. u is one screen unit in picture pixels. */
export function body(x, f, u) {
  const line = (a, b, w, col) => { x.lineWidth = w; x.strokeStyle = col; x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke(); };
  const segs = LIMBS.map(([a, b]) => [f.p[a], f.p[b]]).concat([[S.midHip(f), S.midSh(f)]]);
  x.lineCap = x.lineJoin = 'round';
  for (const [a, b] of segs) line(a, b, 6 * u, 'rgba(0,0,0,.45)');
  segs.forEach(([a, b], i) => line(a, b, 3 * u, i === segs.length - 1 ? C.back : C.body));
  for (const j of S.JOINTS) {
    x.beginPath(); x.arc(f.p[j].x, f.p[j].y, 5 * u, 0, 7);
    x.fillStyle = C.accent; x.fill(); x.lineWidth = 1.6 * u; x.strokeStyle = '#0d1310'; x.stroke();
  }
}

export function club(x, q, u) {
  if (!q?.ok) return;
  x.lineCap = 'round'; x.lineWidth = 2.5 * u; x.strokeStyle = C.club; x.beginPath(); x.moveTo(q.hx, q.hy); x.lineTo(q.x, q.y); x.stroke();
  x.beginPath(); x.arc(q.x, q.y, 6 * u, 0, 7); x.stroke();
}

export function ball(x, b, u) {
  x.lineWidth = 2.5 * u; x.strokeStyle = '#ff8a3c'; x.beginPath(); x.arc(b.x, b.y, Math.max(b.r * 1.6, 9 * u), 0, 7); x.stroke();
}

function curve(x, pts) {
  if (pts.length < 2) return;
  x.beginPath(); x.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) x.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
  x.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y); x.stroke();
}

/* The path so far. The club head is drawn where it was seen; gaps are left as gaps, and the
   hands' path is drawn thinner underneath because that one is never lost. */
export function path(x, a, t, u) {
  const {start, top} = S.eventTimes(a.frames, a.ev);
  x.lineCap = x.lineJoin = 'round';
  const pts = a.club.filter(q => q.t >= start && q.t <= t);
  const part = (from, to, col, w, key) => {
    let run = [];
    x.strokeStyle = col; x.lineWidth = w;
    const flush = () => { curve(x, run); run = []; };
    for (const q of pts) {
      if (q.t < from || q.t > to) continue;
      if (key === 'hand') { run.push({x: q.hx, y: q.hy}); continue; }
      const p = run[run.length - 1];
      if (!(q.ok || q.fill) || (p && Math.hypot(p.x - q.x, p.y - q.y) > 34 * a.ppi)) flush();
      if (q.ok || q.fill) run.push(q);
    }
    flush();
  };
  part(start, 1e9, 'rgba(255,255,255,.5)', 2 * u, 'hand');
  part(start, top, C.back, 4 * u); part(top, 1e9, C.club, 5 * u);
}

export const nearest = (list, t) => { let b = null; for (const q of list) if (!b || Math.abs(q.t - t) < Math.abs(b.t - t)) b = q; return b && Math.abs(b.t - t) < .05 ? b : null; };

export function mark(x, cx, cy, r, col) {
  x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = C[col]; x.fill();
  x.strokeStyle = '#0d1310'; x.lineWidth = r * .24; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath();
  if (col === 'green') { x.moveTo(cx - r * .42, cy + r * .02); x.lineTo(cx - r * .1, cy + r * .36); x.lineTo(cx + r * .45, cy - r * .34); }
  else if (col === 'red') { x.moveTo(cx - r * .34, cy - r * .34); x.lineTo(cx + r * .34, cy + r * .34); x.moveTo(cx + r * .34, cy - r * .34); x.lineTo(cx - r * .34, cy + r * .34); }
  else if (col === 'yellow') { x.moveTo(cx - r * .38, cy); x.lineTo(cx + r * .38, cy); }
  x.stroke();
}
