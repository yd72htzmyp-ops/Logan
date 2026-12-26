import * as T from './track.js';
import * as S from './swing.js';
import * as B from './bench.js';
import * as D from './draw.js';
import {makeVideo} from './video.js';
import {makeReport} from './report.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const store = {get(k, d) { try { return JSON.parse(localStorage.getItem('swingcoach.' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('swingcoach.' + k, JSON.stringify(v)); } catch (e) {} }};
const SCREENS = ['setup', 'work', 'check', 'result'];
const go = id => { SCREENS.forEach(s => $(s).hidden = s !== id); scrollTo(0, 0); };

let v, size, scan, swings = [], sel = 0, session, stopped = false, busy = false, videoUrl;

/* ---------- setup ---------- */
$('inch').innerHTML = Array.from({length: 12}, (_, i) => `<option${i === 3 ? ' selected' : ''}>${i}</option>`).join('');
const people = store.get('players', {});
function fillPlayers() { $('players').innerHTML = Object.keys(people).map(n => `<option value="${esc(n)}">`).join(''); }
function usePlayer(n) { const p = people[n]; if (p) { $('ft').value = p.h / 12 | 0; $('inch').value = p.h % 12; $('view').value = p.view || 'auto'; } }
{
  const last = store.get('last', {}); $('brand').value = last.brand || '';
  if (last.name) { $('name').value = last.name; usePlayer(last.name); }
  fillPlayers();
}
$('name').addEventListener('change', () => { usePlayer($('name').value.trim()); drawHistory(); });
const heightIn = () => +$('ft').value * 12 + +$('inch').value;

function drawHistory() {
  const n = $('name').value.trim(), all = store.get('history', []), h = (n ? all.filter(s => s.name === n) : all).slice(-12).reverse();
  $('history').hidden = !h.length;
  $('hist').innerHTML = h.length ? `<table><tr><th>Date</th><th>Player</th><th>Swings</th><th>Score</th></tr>${h.map(s => `<tr><td>${esc(s.date)}</td><td>${esc(s.name || 'Player')}</td><td>${+s.n}</td><td class="num">${+s.score}</td></tr>`).join('')}</table>` : '';
}
drawHistory();
const fail = m => { $('err').textContent = m; $('err').hidden = !m; };

$('file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) analyse(f); });
$('form').addEventListener('submit', e => e.preventDefault());
for (const k of ['dragover', 'dragleave', 'drop']) $('drop').addEventListener(k, e => { e.preventDefault(); $('drop').classList.toggle('over', k === 'dragover'); if (k === 'drop' && e.dataTransfer.files[0]) analyse(e.dataTransfer.files[0]); });
$('cancel').onclick = () => { stopped = true; $('workNote').textContent = 'Stopping'; };
document.querySelectorAll('.again').forEach(b => b.onclick = () => go('setup'));

function working(title, note = '') { go('work'); $('workTitle').textContent = title; $('workNote').textContent = note; $('bar').value = 0; $('preview').hidden = true; }
function preview(canvas, pose) {
  const c = $('preview'); c.hidden = false;
  if (c.width !== canvas.width) c.width = canvas.width;
  if (c.height !== canvas.height) c.height = canvas.height;
  const x = c.getContext('2d'); x.drawImage(canvas, 0, 0); if (pose) D.body(x, pose, canvas.height / 640);
}
async function awake(fn) { let l; try { l = await navigator.wakeLock?.request('screen'); } catch (e) {} try { return await fn(); } finally { l?.release().catch(() => {}); } }

/* ---------- tracking ---------- */
async function analyse(file) {
  if (busy) return;
  busy = true; stopped = false; fail(''); const stop = () => stopped, h = heightIn();
  try {
    await awake(async () => {
      working('Getting the tracker ready', 'About 55 MB the first time. After that it is saved on this device.');
      await T.loadModel(p => $('bar').value = p);
      v?.input.dispose?.(); v = await T.openVideo(file);
      working('Finding your swings', 'Keep this page open.');
      const sc = await T.scan(v, (p, c, d) => { $('bar').value = p; preview(c, d); }, stop);
      size = {w: sc.w, h: sc.h}; scan = sc.frames;
      if (sc.seen < .3) throw new Error('I could not see a person for most of this video. Film with your whole body in the picture.');
      const found = S.findSwings(scan);
      swings = [];
      for (let i = 0; i < found.length; i++) {
        $('workTitle').textContent = found.length > 1 ? `Tracking swing ${i + 1} of ${found.length}` : 'Tracking your swing frame by frame';
        const a = await T.analyseSwing(v, found[i], size, {heightIn: h}, (p, c, d) => { $('bar').value = (i + p) / found.length; preview(c, d); }, stop);
        if (a) swings.push({a});
        if (stopped) throw new Error('stopped');
      }
      if (!swings.length) throw new Error('I could not find a full swing in this video. The hands need to go up above the shoulders, down through the ball and up again. Film from before you start until you finish.');
    });
    const name = $('name').value.trim();
    if (name) { people[name] = {h, view: $('view').value}; store.set('players', people); fillPlayers(); }
    store.set('last', {name, brand: $('brand').value.trim()});
    sel = 0; showCheck();
  } catch (e) {
    go('setup'); if (e.message !== 'stopped') { console.error(e); fail(e.message || 'Something went wrong with this video. Try another one.'); }
  } finally { busy = false; }
}

/* ---------- check ---------- */
const MOMENTS = [['start', 'Setup'], ['top', 'Top'], ['impact', 'Impact']];
async function paintStill(cv, s, key, width) {
  const f = s.a.frames[s.a.ev[key]], im = await T.still(v, f.t + 1e-4, width);
  cv.width = im.width; cv.height = im.height;
  const x = cv.getContext('2d'); x.drawImage(im, 0, 0); x.scale(width / size.w, width / size.w);
  const u = size.h / 640; D.body(x, f, u); D.club(x, s.a.club.find(q => q.t === f.t), u);
  if (s.a.ball && f.t <= s.a.ball.goneT + .02) D.ball(x, s.a.ball, u);
}
function showCheck() {
  go('check');
  $('pick').hidden = swings.length < 2;
  $('pick').innerHTML = swings.map((_, i) => `<button aria-pressed="${i === sel}" data-i="${i}">Swing ${i + 1}</button>`).join('');
  $('frames').innerHTML = MOMENTS.map(([k, n]) => `<figure><canvas data-k="${k}" role="img" aria-label="${n} frame with lines on the body"></canvas><figcaption><button data-k="${k}" data-d="-1" aria-label="${n}, one frame back">‹</button>${n}<button data-k="${k}" data-d="1" aria-label="${n}, one frame forward">›</button></figcaption></figure>`).join('');
  for (const c of $('frames').querySelectorAll('canvas')) paintStill(c, swings[sel], c.dataset.k, Math.min(720, v.W));
}
$('pick').onclick = e => { const b = e.target.closest('button'); if (b) { sel = +b.dataset.i; showCheck(); } };
$('frames').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  const {a} = swings[sel], k = b.dataset.k, i = a.ev[k] + +b.dataset.d, n = a.frames.length;
  const lim = {start: [0, a.ev.top - 1], top: [a.ev.start + 1, a.ev.impact - 1], impact: [a.ev.top + 1, n - 1]}[k];
  if (i < lim[0] || i > lim[1]) return;
  a.ev[k] = i; if (k === 'impact') { a.ev.impactT = a.frames[i].t; if (a.ev.finish < i) a.ev.finish = i; } else a.moved = true;
  await paintStill($('frames').querySelector(`canvas[data-k=${k}]`), swings[sel], k, Math.min(720, v.W));
};
$('drop1').onclick = () => { swings.splice(sel, 1); sel = Math.max(0, sel - 1); if (swings.length) showCheck(); else { go('setup'); fail('No swings left in that video. Try another one.'); } };
$('ok').onclick = async () => {
  $('ok').disabled = true;
  try { for (const s of swings) if (s.a.moved) { s.a.turn = await T.measureTurn(v, s.a, size) || s.a.turn; s.a.moved = false; } measureAll(); }
  finally { $('ok').disabled = false; }
};

/* ---------- numbers ---------- */
function measureAll() {
  let view = $('view').value;
  if (view === 'auto') { const g = swings.map(s => S.guessView(s.a.frames[s.a.ev.start])); view = g.filter(q => q === 'face').length > g.length / 2 ? 'face' : 'line'; }
  // one scale for the whole session: the camera does not move, so the middle value is steadier
  const ppi = S.median(swings.map(s => S.pixelsPerInch(s.a.frames, heightIn())));
  swings.forEach((s, i) => {
    s.a.ppi = ppi; s.n = i + 1; s.E = S.eventTimes(s.a.frames, s.a.ev);
    Object.assign(s, S.measure(s.a.frames, s.a.ev, {view, ppi, turn: s.a.turn})); Object.assign(s, B.scoreSwing(s.m));
    s.flash = Math.max(s.E.impact, Math.min(s.E.finish, v.end - 1));
  });
  const avg = B.average(swings), rank = [...swings].sort((a, b) => b.score - a.score);
  session = {name: $('name').value.trim(), brand: $('brand').value.trim(), view, swings, scan, avg, score: Math.round(swings.reduce((a, s) => a + s.score, 0) / swings.length),
    best: rank[0], worst: rank[rank.length - 1], date: new Date().toLocaleDateString(undefined, {year: 'numeric', month: 'long', day: 'numeric'})};
  const h = store.get('history', []).filter(x => x.key !== v.key); v.key ||= Date.now();
  h.push({key: v.key, name: session.name, date: session.date, n: swings.length, score: session.score, avg}); store.set('history', h.slice(-200)); drawHistory();
  showResult();
}

const SIGN = {green: '✓', yellow: '–', red: '✕', none: ''};
const tag = (c, w) => `<span class="tag"><span class="dot ${c}" aria-hidden="true">${SIGN[c]}</span>${w}</span>`;
const RES = {GOOD: ['green', 'Good'], OKAY: ['yellow', 'Okay'], POOR: ['red', 'Poor']};

function showResult() {
  const {avg, view, best, worst} = session, tip = B.coach(avg), tw = B.twin(avg.tempo), many = swings.length > 1, ch = B.change(swings), src = [...new Set(B.METRICS.map(m => m.src).join('') + 'H')].sort();
  const slow = swings.some(s => s.slowed), noBall = swings.filter(s => !s.a.ball).length;
  $('result').innerHTML = `
  <div class="hero"><b>${session.score}</b><p>${many ? `Average score out of 100 for ${swings.length} swings` : 'Score out of 100 for this swing'}<br><span class="dim">${esc(session.name || 'Player')}, filmed ${view === 'line' ? 'from behind' : 'face-on'}</span></p></div>
  ${slow ? '<p class="note">This clip looks like slo-mo. The tempo ratio is right only if the whole clip is slowed by the same amount, and the times below are clip times, not real ones. Film at normal speed for a sure number.</p>' : ''}
  ${!slow && v.fps < 50 ? `<p class="note">This clip has ${Math.round(v.fps)} frames a second, so the tempo could be off by about half a point. Film at 60 or 120 for a sharper number.</p>` : ''}
  ${noBall ? `<p class="note">No ball was seen leaving in ${many ? noBall + ' of the swings' : 'this swing'}, so impact is judged from your hands and the tempo is less exact. ${many ? 'These may be practice swings.' : 'It may be a practice swing.'}</p>` : ''}
  ${view === 'face' ? '<p class="note">Filmed face-on, the spine and knee numbers are estimates. Film from behind for exact ones.</p>' : '<p class="note">Filmed from behind, head movement shows up, down and towards the ball. Film face-on to see side to side.</p>'}
  <h2>${many ? 'Every swing' : 'Your numbers'}</h2>
  <div class="scroll"><table class="swings"><thead><tr><th>Swing</th><th>Result</th><th>Score</th>${B.METRICS.map(m => `<th>${m.name}</th>`).join('')}<th>Back</th><th>Down</th></tr></thead><tbody>
  ${swings.map(s => `<tr><td class="num">${s.n}${many && best.score !== worst.score ? s === best ? ' (best)' : s === worst ? ' (worst)' : '' : ''}</td><td>${tag(...RES[s.result])}</td><td class="num">${s.score}</td>${B.METRICS.map(m => `<td class="num">${B.show(m, s.m[m.id])}</td>`).join('')}<td class="num">${s.back.toFixed(2)} s</td><td class="num">${s.down.toFixed(2)} s</td></tr>`).join('')}</tbody></table></div>
  ${many && best.score !== worst.score ? `<p class="big">${B.compareLine(best, worst)}</p>` : ''}
  ${many ? `<p>Best streak of good swings: <b>${B.streak(swings)}</b>.${ch ? ` Your score went from <b>${ch.from}</b> in the first ${ch.n} to <b>${ch.to}</b> in the last ${ch.n}. ${ch.k.name} changed most, from ${B.show(ch.k, ch.a)} to ${B.show(ch.k, ch.b)}.` : ''}</p>` : ''}
  <h2>You against the pros</h2>
  <table class="vs"><thead><tr><th>Check</th><th>You</th><th>Average amateur</th><th>Pro</th><th>Mark</th></tr></thead><tbody>
  ${B.METRICS.map(m => { const c = B.colour(m, avg[m.id]); return `<tr><td>${m.name}${B.isEst(m, view) ? ' <span class="dim">(estimate)</span>' : ''}</td><td class="num">${B.show(m, avg[m.id])}</td><td>${m.am}</td><td>${m.pro}</td><td>${tag(c, B.WORD[c])}</td></tr>`; }).join('')}</tbody></table>
  ${tw ? `<h2>Who you swing like</h2><p class="big">${tw.line1}<br>${tw.line2}</p>` : ''}
  <h2>2 strong points</h2><ol class="big">${tip.strong.map(s => `<li>${s}</li>`).join('')}</ol>
  <h2>The 1 fix that helps most</h2><p class="big">${tip.fix}</p>
  <h2>3 drills for next week</h2><ol>${tip.drills.map(([a, b]) => `<li>${a}. <b>${b}</b></li>`).join('')}</ol>
  <h2>Take it with you</h2>
  <div class="row"><button id="mkVideo">Make the coach video</button><button id="mkPdf">Make the PDF report</button><button class="ghost" id="back">Back to the frames</button><button class="ghost" id="fresh">New video</button></div>
  <div id="saved" aria-live="polite"></div>
  <details><summary>What the numbers mean and where they come from</summary>
  <ul>${B.METRICS.map(m => `<li><b>${m.name}</b>: ${m.what}. Good zone here: ${B.show(m, m.green[0])} to ${B.show(m, m.green[1])}.</li>`).join('')}</ul>
  <p class="src">Pro and amateur numbers are quoted from the sources below. Sources measure in different ways, so treat them as a guide. The good zones are set by this app around those numbers.</p>
  <ul class="src">${src.map(k => `<li><a href="${B.SOURCES[k][1]}" target="_blank" rel="noopener">${B.SOURCES[k][0]}</a></li>`).join('')}</ul></details>`;
  $('mkVideo').onclick = exportVideo; $('mkPdf').onclick = exportPdf; $('back').onclick = showCheck; $('fresh').onclick = () => go('setup');
  go('result');
}

/* ---------- saving ---------- */
const fileName = ext => `${(session.name || 'golf').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'golf'}-swing-${new Date().toLocaleDateString('en-CA')}.${ext}`;
const hosted = window.claude?.use ? window.claude.use('downloads').catch(() => null) : null;
async function save(blob, name) {
  if (hosted) { const d = await hosted; if (d) { try { await d.save({filename: name, data: blob}); } catch (e) { if (e.code !== 'declined') throw new Error(e.message || 'Saving is not available here.'); } return; } }
  const file = new File([blob], name, {type: blob.type});
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({files: [file]})) { try { await navigator.share({files: [file]}); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function offer(id, html, blob, name) {
  let box = $(id); if (!box) { box = document.createElement('div'); box.id = id; $('saved').append(box); }
  box.innerHTML = html + `<div class="row"><button>Save ${name.endsWith('mp4') ? 'the video' : 'the PDF'}</button></div><p class="err" hidden></p>`;
  const er = box.querySelector('.err'); box.querySelector('button').onclick = async () => { er.hidden = true; try { await save(blob, name); } catch (e) { er.textContent = e.message; er.hidden = false; } };
  box.scrollIntoView({block: 'nearest'});
}
const trouble = m => { const p = document.createElement('p'); p.className = 'err'; p.textContent = m; $('saved').append(p); };

async function exportVideo() {
  if (busy) return; busy = true; stopped = false;
  try {
    working('Making your coach video', 'Keep this page open until it is done.');
    const r = await awake(() => makeVideo(v, size, session, (p, c) => { $('bar').value = p; preview(c); }, () => stopped));
    go('result'); if (videoUrl) URL.revokeObjectURL(videoUrl); videoUrl = URL.createObjectURL(r.blob);
    offer('outVideo', `<video src="${videoUrl}" controls playsinline></video>`, r.blob, fileName('mp4'));
  } catch (e) { go('result'); if (e.message !== 'stopped') { console.error(e); trouble(e.message); } } finally { busy = false; }
}
async function exportPdf() {
  if (busy) return; busy = true; $('mkPdf').disabled = true;
  try {
    const s = session.best, stills = [];
    for (const [k, name] of MOMENTS) {
      const c = document.createElement('canvas'); await paintStill(c, s, k, 540);
      // crop to the golfer so the small frames read well
      const q = 540 / size.w, xs = [], ys = [];
      for (const e of ['start', 'top', 'impact']) { const g = s.a.frames[s.a.ev[e]]; for (const p of g.p) { xs.push(p.x * q); ys.push(p.y * q); } const cl = s.a.club.find(z => z.t === g.t && z.ok); if (cl) { xs.push(cl.x * q); ys.push(cl.y * q); } }
      const asp = 32 / 60, x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const w = Math.max((x1 - x0) * 1.1, (y1 - y0) * 1.1 * asp), h = w / asp, out = document.createElement('canvas'); out.width = 400; out.height = 750;
      const x = out.getContext('2d'); x.fillStyle = D.C.panel; x.fillRect(0, 0, 400, 750); x.drawImage(c, (x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - h / 2, w, h, 0, 0, 400, 750);
      stills.push({name, url: out.toDataURL('image/jpeg', .86)});
    }
    const blob = await makeReport(session, stills);
    offer('outPdf', '<p>Your one-page report is ready.</p>', blob, fileName('pdf'));
  } catch (e) { console.error(e); trouble(e.message); } finally { busy = false; $('mkPdf').disabled = false; }
}
