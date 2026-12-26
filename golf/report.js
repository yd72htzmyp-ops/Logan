/* One-page player report, A4. */
import * as B from './bench.js';
import {C} from './draw.js';

let lib;
const load = () => lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('vendor/jspdf.umd.min.js', import.meta.url).href; s.onload = () => ok(window.jspdf.jsPDF); s.onerror = () => { lib = null; no(new Error('The report maker could not be loaded.')); }; document.head.append(s); });

export async function makeReport(session, stills) {
  const JsPDF = await load(), d = new JsPDF({unit: 'mm', format: 'a4', compress: true}), L = 14, R = 196;
  const put = (s, x, y, size, col = C.ink, style = 'normal', o = {}) => { d.setFont('helvetica', style); d.setFontSize(size); d.setTextColor(col); d.text(s, x, y, o); };
  const wrap = (s, x, y, w, size, col = C.ink, style = 'normal', gap = .43) => { d.setFont('helvetica', style); d.setFontSize(size); const l = d.splitTextToSize(s, w); d.setTextColor(col); d.text(l, x, y, {lineHeightFactor: gap / .353}); return y + l.length * size * gap; };
  const {swings, avg, view} = session, tip = B.coach(avg), many = swings.length > 1;
  d.setFillColor(C.bg); d.rect(0, 0, 210, 297, 'F'); d.setFillColor(C.accent); d.rect(0, 0, 210, 3, 'F');

  put(session.name || 'Player', L, 22, 30, C.ink, 'bold', {maxWidth: 120});
  put(`Golf, filmed ${view === 'line' ? 'from behind' : 'face-on'}`, L, 30, 12, C.dim); put(session.date, L, 36.5, 12, C.dim);
  put(String(session.score), R, 30, 58, C.accent, 'bold', {align: 'right'});
  put(many ? `session score out of 100, ${swings.length} swings` : 'swing score out of 100', R, 37, 10, C.dim, 'normal', {align: 'right'});

  let y = 48; const X = [L, 72, 104, 140, 176];
  ['', 'You', 'Average amateur', 'Pro', ''].forEach((h, i) => put(h, X[i], y, 9.5, C.dim, 'bold'));
  put('Against the pros', L, y, 12, C.ink, 'bold');
  for (const m of B.METRICS) {
    y += 8; d.setDrawColor(C.line); d.setLineWidth(.2); d.line(L, y - 5.4, R, y - 5.4);
    const c = B.colour(m, avg[m.id]);
    put(m.name, L, y, 10); put(B.show(m, avg[m.id]) + (B.isEst(m, view) ? ' *' : ''), X[1], y, 10.5, C.ink, 'bold');
    put(m.am, X[2], y, 9, C.dim); put(m.pro, X[3], y, 9, C.dim);
    d.setFillColor(C[c]); d.circle(X[4], y - 1.2, 1.5, 'F'); put(B.WORD[c], X[4] + 3, y, 8.5);
  }
  y += 5.5; put('* estimate: a phone camera sees turn less exactly than angles. "No solid number" means we found no good published figure.', L, y, 7.5, C.dim);

  // chart on the left, three stills on the right
  y += 9; const top = y, ch = 58;
  put(many ? 'Score for each swing' : 'Points for each check', L, top, 12, C.ink, 'bold');
  const base = top + ch, h = ch - 10, cw = 72;
  if (many) {
    [0, 50, 100].forEach(g => { d.setDrawColor(C.line); d.line(L + 7, base - h * g / 100, L + cw, base - h * g / 100); put(String(g), L + 5, base - h * g / 100 + 1, 7, C.dim, 'normal', {align: 'right'}); });
    const n = swings.length, slot = (cw - 8) / n, w = Math.min(9, slot * .72), hi = Math.max(...swings.map(s => s.score));
    swings.forEach((s, i) => {
      const x = L + 8 + slot * (i + .5) - w / 2, bh = Math.max(.6, h * s.score / 100);
      d.setFillColor(C.accent); d.rect(x, base - bh, w, bh, 'F');
      if (n <= 12 || i === 0 || i === n - 1) put(String(s.n), x + w / 2, base + 4, 7, C.dim, 'normal', {align: 'center'});
      if (n <= 8 || s.score === hi) put(String(s.score), x + w / 2, base - bh - 1.2, 7.5, C.ink, 'bold', {align: 'center'});
    });
  } else B.METRICS.forEach((m, i) => {
    const p = B.points(m, avg[m.id]), yy = top + 9 + i * 7.4; put(m.name, L, yy, 7.5, C.dim);
    d.setFillColor(C.line); d.rect(L + 34, yy - 2.4, 30, 2.6, 'F'); if (p) { d.setFillColor(C.accent); d.rect(L + 34, yy - 2.4, 30 * p, 2.6, 'F'); }
    put(p === null ? '–' : String(Math.round(p * 100)), L + 72, yy, 7.5, C.ink, 'bold', {align: 'right'});
  });
  const sx = 94, sw = (R - sx - 6) / 3, sh = ch + 2;
  stills.forEach((s, i) => { const x = sx + i * (sw + 3); d.addImage(s.url, 'JPEG', x, top - 4, sw, sh, undefined, 'FAST'); put(s.name, x, top + sh, 8.5, C.dim); });

  y = top + ch + 15; const half = 86;
  put('2 strong points', L, y, 12, C.accent, 'bold'); put('1 main fix', L + 96, y, 12, C.accent, 'bold');
  let a = y + 6.5; tip.strong.forEach((s, i) => { a = wrap(`${i + 1}. ${s}`, L, a, half, 11) + 2; });
  const b = wrap(tip.fix, L + 96, y + 6.5, half, 11);
  y = Math.max(a, b) + 6;
  put('3 drills for next week', L, y, 12, C.accent, 'bold'); y += 7;
  tip.drills.forEach(([name, reps], i) => { put(String(i + 1), L, y, 12, C.accent, 'bold'); const e = wrap(name + '.', L + 7, y, 118, 11); wrap(reps, L + 132, y, 50, 11, C.ink, 'bold'); y = Math.max(e, y + 4.5) + 2.5; });
  put('Do the drills 3 days next week.', L, y + 1, 9.5, C.dim);
  d.setDrawColor(C.line); d.line(L, 284, R, 284);
  put(session.brand || 'Swing Coach', L, 290, 10, C.ink, 'bold'); put('Practice tips only, not medical advice.', R, 290, 8, C.dim, 'normal', {align: 'right'});
  return d.output('blob');
}
