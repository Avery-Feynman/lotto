/* global Engine */
import { makeScene, SETS } from './scene.js?v=15';
import { GAMES, game, label, fmt, p2, num, hits, results, finder, drawTime, watchDraws, best as closest } from './games.js?v=15';
import { initResults, setResultsGame } from './results.js?v=15';
import { initLines, setLinesGame } from './lines.js?v=15';
import { setSound, isOn, hush, blower, knocks, chime } from './sound.js?v=15';
const $ = i => document.getElementById(i), still = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---------- the chosen game ----------
let id = '658', N = 58, Sim = Engine(58, 'drum'), real = [], find = null, total = '';
const best = o => closest(real, o), sims = { drum58: Sim }, make = (n, k) => sims[k + n] ??= Engine(n, k);
function list(keep) {
  if (!real.length) { $('real').innerHTML = '<option value="all">Real draws not loaded</option>'; $('found').textContent = 'The real draws didn’t load. Check your connection and refresh.'; return; }
  const q = $('find').value.trim(), ok = (q ? find(q) : real.map((_, i) => i)).reverse();
  let h = q.length ? '' : `<option value="all">All ${total} real draws</option>`, y = 0;
  for (const i of ok) { const Y = real[i].d.slice(0, 4); if (Y != y) { h += (y ? '</optgroup>' : '') + `<optgroup label="${Y}">`; y = Y; } h += `<option value="${i}">${fmt(real[i].d)}:  ${real[i].n.map(p2).join(' ')}</option>`; }
  if (!ok.length) h = '<option value="all">No draw found, comparing with all</option>';
  $('real').innerHTML = h + (y ? '</optgroup>' : '');
  if (keep != null && [...$('real').options].some(o => o.value == keep)) $('real').value = keep;
  $('found').textContent = !q.length ? `Updated through ${fmt(real.at(-1).d)}` : ok.length ? `${num(ok.length)} draw${ok.length == 1 ? '' : 's'} found` : 'Try a month, a year, or numbers from 1 to ' + N;
}

// ---------- settings ----------
const U = { dp: v => (+v).toFixed(1) + ' Pa', hpa: v => (+v).toFixed(1) + ' hPa', t0: v => '9:00:' + (v / 1000).toFixed(3).padStart(6, '0'), mix: v => v + ' s', spread: v => '±' + (+v).toFixed(2) + ' g' };
let ballset = 1;
const cfg = () => ({ gap: game(id).gap, ...Object.fromEntries(Object.keys(U).map(k => [k, +$(k).value])), set: ballset });
const labels = () => { for (const k in U) { const e = $(k); $('o_' + k).textContent = U[k](e.value); e.style.setProperty('--p', 100 * (e.value - e.min) / (e.max - e.min) + '%'); } };
$('sets').innerHTML = SETS.map(([n, c], i) => `<button data-s="${i + 1}" style="--c:${c}" aria-label="${n} balls"></button>`).join('') + '<button class="lk" data-s="7">Winning set</button>';
const paintSets = () => { for (const b of $('sets').children) b.setAttribute('aria-pressed', b.dataset.s == ballset); scene?.set(SETS[ballset - 1]?.[1] || '#ffd98a'); };

// ---------- scene ----------
let scene = null; try { scene = makeScene($('cv')); } catch (e) { const p = document.createElement('p'); p.className = 'soft'; p.style.paddingTop = '30%'; p.textContent = 'This browser can’t show the 3D machine, but the draw still runs.'; $('cv').replaceWith(p); } // keep the sound button, which the rest of the page needs
const mq = matchMedia('(prefers-color-scheme:dark)'), theme = () => { const t = document.documentElement.dataset.theme; scene?.theme(t ? t == 'dark' : mq.matches); };
mq.addEventListener('change', theme); const mo = new MutationObserver(theme); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); theme();

// ---------- recorded match: positions every 0.04 s, in tenths of a millimetre ----------
const MT = [[37, 8.292], [4, 9.293], [30, 10.404], [25, 11.608], [43, 12.610], [49, 13.678]]; let tape = null;
class Tape {
  constructor() { const F = () => new Float64Array(58); Object.assign(this, { kind: 'classic', x: F(), y: F(), z: F(), vx: F(), vy: F(), vz: F(), live: new Uint8Array(58).fill(1), out: [], t: 0, V: 20, knocks: [], c: { mix: 8 } }); }
  step() {
    this.t += .001; for (const [n, s] of MT) if (this.t >= s && this.live[n - 1]) { this.live[n - 1] = 0; this.out.push(n); }
    const f = this.t / .04, i = Math.min(tape.length - 1, f | 0), j = Math.min(tape.length - 1, i + 1), u = Math.min(1, f - i), a = tape[i], b = tape[j];
    for (let k = 0; k < 58; k++) { const o = k * 3, gone = b[o + 1] > 9000; if (gone && a[o + 1] > 9000) continue; ['x', 'y', 'z'].forEach((c, m) => { const d = gone ? 0 : b[o + m] - a[o + m]; this[c][k] = (a[o + m] + d * u) / 1e4; if (j > i) this['v' + c][k] = d / 400; });
      const v = Math.hypot(this.vx[k], this.vy[k], this.vz[k]); if (this.sp && this.k0 != i && Math.abs(v - this.sp[k]) > .9) this.knocks.push(Math.abs(v - this.sp[k]), this.x[k], 0); if (this.k0 != i) (this.sp ??= new Float64Array(58))[k] = v; }
    this.k0 = i;
  }
  get done() { return this.out.length > 5; }
  // hand over to the live physics so the balls can settle after the last one is drawn
  sim() { const s = new (make(58, 'classic'))({ dp: 350, hpa: 1011, t0: 0, mix: 8, spread: .2, set: 7, seed: 1 }); for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'live']) s[k].set(this[k]); s.out = this.out; s.t = this.t; return s; }
}

// ---------- one draw ----------
let seed = 1 + Math.random() * 2e9 | 0, A, B = null, twin = false, speed = 1, over = false, near = null, idle = still, rest = 0;
const all = () => $('real').value == 'all', target = () => (all() ? near : real[+$('real').value]) || { n: [] };
function slots(id, o) { const el = $(id); if (el.children.length != 6) el.innerHTML = '<i></i>'.repeat(6); [...el.children].forEach((e, i) => { e.textContent = o[i] ?? ''; e.className = o[i] ? 'on' + (target().n.includes(o[i]) ? ' hit' : '') : ''; }); }
const trays = () => { slots('tray', A.out); if (B) slots('tray2', B.out); };
function begin(a, b) { A = a; B = b; over = false; near = null; rest = 0; scene?.shape(a.kind); scene?.reset(); $('twinbox').hidden = !b; $('more').hidden = !!b; trays(); $('more').textContent = ''; }
function start(go = true) { idle = !go; begin(new Sim({ ...cfg(), seed }), twin ? new Sim({ ...cfg(), seed, nudge: 1e-9 }) : null); if (idle) $('stat').textContent = 'Ready when you are'; }
function result() {
  if (!real.length) { $('stat').textContent = 'The real draws didn’t load. Refresh to compare.'; return; }
  const [b, w] = best(A.out); near = w; const h = hits(A.out, target().n).length;
  $('stat').textContent = all() ? `${b} of 6 matched ${fmt(w.d)}` : `${h} of 6 matched ${fmt(target().d)}`;
  $('more').textContent = all() ? `The closest of all ${total} real draws` : w == target() ? (b == 6 ? 'A perfect match' : 'No real draw came closer') : `Closest ever: ${b} of 6, on ${fmt(w.d)}`; trays();
}
const top = () => document.querySelector('.hero').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
const newSeed = () => { seed = 1 + Math.random() * 2e9 | 0; start(); };
const setTwin = v => { twin = v; $('twin').setAttribute('aria-pressed', v); };
$('new').onclick = newSeed; $('again').onclick = () => A instanceof Tape || A.taped ? watch() : start();
$('twin').onclick = () => { setTwin(!twin); start(); }; $('trytwin').onclick = () => { setTwin(true); newSeed(); top(); };
$('sound').onclick = () => { const v = !isOn(); setSound(v); $('sound').setAttribute('aria-pressed', v); $('sound').setAttribute('aria-label', v ? 'Turn sound off' : 'Turn sound on'); };
$('fast').onclick = () => { speed = speed == 1 ? 4 : 1; $('fast').setAttribute('aria-pressed', speed > 1); };
const panel = v => { $('panel').hidden = !v; $('set-open').setAttribute('aria-expanded', v); };
$('set-open').onclick = () => panel($('panel').hidden); $('set-close').onclick = () => { panel(false); $('set-open').focus(); };
addEventListener('keydown', e => { if (e.key == 'Escape' && !$('panel').hidden) panel(false); });
for (const k in U) { $(k).addEventListener('input', labels); $(k).addEventListener('change', () => { labels(); start(); resetBatch(); }); }
$('sets').onclick = e => { const b = e.target.closest('button'); if (!b) return; ballset = +b.dataset.s; paintSets(); start(); resetBatch(); };
const pick = () => { if (over) result(); else trays(); resetBatch(); };
$('real').onchange = pick; $('find').addEventListener('input', () => { if (!real.length) return; const k = $('real').value; list(k); if ($('real').value != k) pick(); });
async function watch() {
  const e = $('hit'); if (!tape) { e.textContent = 'Loading…'; try { tape = await (await fetch('hit.json')).json(); } catch (_) { e.textContent = 'Couldn’t load it. Try again'; return; } e.textContent = 'Watch the match'; }
  await setGame('658'); $('find').value = ''; list(real.findIndex(q => q.d == '2024-08-11')); resetBatch(); setTwin(false); idle = false; begin(new Tape(), null); top();
}
$('hit').onclick = watch;

let last = 0;
function advance(n) {
  while (n-- > 0) {
    if (over) { // blower off, balls settle
      if (rest > 3500) return; rest++; for (const s of [A, B]) if (s) { s.open = 1e9; s.V *= .9965; s.step(); } continue;
    }
    const a = A.out.length, b = B ? B.out.length : 0; if (!A.done) A.step(); if (B && !B.done) B.step();
    if (A.out.length > a) { scene?.launch(A.out[a] - 1, A instanceof Tape ? 0 : A.kind == 'drum' ? 1.5 : 5); chime(a); trays(); } if (B && B.out.length > b) trays();
    if (A.done && (!B || B.done)) { over = true; result(); if (A instanceof Tape) { A = A.sim(); A.taped = true; } }
  }
}
let seen = true, slow = 0, n60 = 0; const io = new IntersectionObserver(e => { seen = e.at(-1).isIntersecting; hush(!seen); }, { rootMargin: '80px' }); io.observe($('view'));
document.addEventListener('visibilitychange', () => hush(document.hidden || !seen));
function frame(now) {
  requestAnimationFrame(frame); const raw = now - last; last = now; if (!seen) return; // rest while the machine is off screen
  if (raw < 200 && ++n60 > 40) { slow = slow * .97 + raw * .03; if (n60 > 160 && slow > 26) { scene?.lighter(); n60 = 0; slow = 0; } }
  const el = Math.min(40, raw || 16); if (!idle) advance(Math.round(el * speed));
  if (!idle && !over) $('stat').textContent = A.t < A.c.mix ? 'Mixing' : A.out.length ? `${A.out.length} of 6 drawn` : 'Tube open';
  if (B && !idle) {
    if (over) $('gap').textContent = `The twin shares ${hits(A.out, B.out).length} of 6 numbers. It started one nanometre away.`;
    else { let s = 0, c = 0; for (let i = 0; i < N; i++) if (A.live[i] && B.live[i]) { s += Math.hypot(A.x[i] - B.x[i], A.y[i] - B.y[i], A.z[i] - B.z[i]); c++; } s /= c; $('gap').textContent = 'Twin is ' + (s < 1e-6 ? (s * 1e9).toFixed(2) + ' nanometres' : s < 1e-3 ? (s * 1e6).toFixed(0) + ' micrometres' : (s * 100).toFixed(1) + ' cm') + ' apart'; }
  }
  if (isOn()) { blower(idle || rest > 2500 ? 0 : A.V * Math.min(1, A.t / .4)); knocks(A.knocks); } A.knocks.length = 0; if (B) B.knocks.length = 0;
  scene?.draw(A, B, el / 1000, still ? 0 : 1, !idle && rest < 3000, speed);
}

// ---------- run nonstop ----------
let ws = [], code = null, bn = 0, cnt, close; const C = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; }, pk = k => C(6, k) * C(N - 6, 6 - k) / C(N, 6);
const luck = v => v >= 10 ? num(Math.round(v)) : v >= .1 ? v.toFixed(1) : v >= .001 ? v.toFixed(3) : v ? 'under 0.001' : '0';
function bars() { const mx = Math.max(1, ...cnt), m = bn * (all() ? real.length : 1); $('bars').innerHTML = cnt.map((c, k) => `<div><span>${k} match${k == 1 ? '' : 'es'}</span><span>${num(c)} <small>luck: ${luck(m * pk(k))}</small></span><b style="--w:${c ? Math.max(1, 100 * c / mx) : 0}%"></b></div>`).join(''); }
function stop() { ws.forEach(w => w.terminate()); ws = []; if (code) URL.revokeObjectURL(code); code = null; $('run').textContent = 'Run nonstop'; }
function resetBatch() { stop(); bn = 0; close = [-1]; cnt = Array(7).fill(0); bars(); $('bstat').textContent = 'Uses your settings and a fresh night each time, without the wait between balls.'; }
$('run').onclick = () => {
  if (ws.length) return stop(); if (!real.length) return;
  const url = code = URL.createObjectURL(new Blob([`const Sim=(${Engine})(${N},'${game(id).kind}');onmessage=e=>{let s=e.data.seed;for(;;){const a=new Sim({...e.data.c,seed:s});while(!a.done)a.step();postMessage(a.out);s=s*31+7|0}}`], { type: 'text/javascript' }));
  $('run').textContent = 'Stop'; if (!bn) $('bstat').textContent = 'Running the first draws…';
  for (let i = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)); i > 0; i--) {
    const w = new Worker(url); w.onmessage = e => {
      if (e.data.length < 6) return; bn++; if (all()) for (const q of real) cnt[hits(e.data, q.n).length]++; else cnt[hits(e.data, target().n).length]++;
      const b = best(e.data); if (b[0] > close[0]) close = b; bars(); $('bstat').textContent = `${num(bn)} draw${bn == 1 ? '' : 's'} so far. Closest: ${close[0]} of 6, on ${fmt(close[1].d)}.`;
    }; w.postMessage({ c: { ...cfg(), gap: 1 }, seed: Math.random() * 2e9 | 0 }); ws.push(w);
  }
};

// ---------- nanometre chart: average gap between two machines that start 1 nm apart, log10 metres, every 0.25 s ----------
const TWIN = [-10.76, -9.58, -8.17, -5.95, -3.36, -1.09, -0.65, -0.60, -0.60, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.59, -0.60, -0.59, -0.59, -0.59];
{ const sv = $('tw'), draw = () => { const w = sv.clientWidth, h = 260, l = 58, b = 30, x = s => l + s / 7.75 * (w - l - 6), y = v => 12 + (-v) / 13 * (h - b - 12), yb = y(Math.log10(.02)); let o = ''; for (const [v, t] of [[0, '1 m'], [-3, '1 mm'], [-6, '1 µm'], [-9, '1 nm']]) o += `<line x1="${l}" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${l - 12}" y="${y(v) + 5}" text-anchor="end">${t}</text>`; for (let s = 0; s < 8; s += 2) o += `<text x="${x(s)}" y="${h - 4}" text-anchor="middle">${s} s</text>`; o += `<line x1="${l}" x2="${w}" y1="${yb}" y2="${yb}" stroke="var(--soft)" stroke-dasharray="3 5"/><text x="${w}" y="${yb + 20}" text-anchor="end">half a ball apart</text><polyline fill="none" stroke="var(--ink)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" points="${TWIN.map((v, i) => x(i * .25) + ',' + y(v)).join(' ')}"/>`; sv.innerHTML = o; }; const ro = new ResizeObserver(draw); ro.observe(sv); }

// ---------- switch games ----------
$('games').innerHTML = GAMES.map(g => `<button data-g="${g.id}"><b>6/${g.n}</b><span>${g.name}</span></button>`).join('');
$('games').onclick = e => { const b = e.target.closest('button'); if (b) setGame(b.dataset.g); };
async function setGame(g, up) {
  if (up) top(); if (g == id && real.length) return;
  id = g; N = game(g).n; Sim = make(N, game(g).kind); real = []; if (g != '658' && ballset == 7) ballset = 1;
  for (const b of $('games').children) b.setAttribute('aria-pressed', b.dataset.g == g); for (const e of document.querySelectorAll('.gname')) e.textContent = label(g); $('nballs').textContent = N;
  document.title = `${label(g)} draw machine simulator | Feynman Studio`; try { localStorage.setItem('lotto-game', g); } catch (_) {}
  scene?.count(N); paintSets(); $('sets').lastChild.hidden = g != '658'; $('find').value = ''; $('find').placeholder = N < 47 ? 'Aug 2024, or 12 37' : 'Aug 2024, or 12 47'; setLinesGame(g); setResultsGame(g); start(!still); stop();
  try { const r = await results(g); if (id != g) return; real = r; } catch (_) { if (id == g) { $('found').textContent = 'The real draws didn’t load. Check your connection and refresh.'; } return; }
  find = finder(real, N); total = num(real.length);
  list(); $('count').textContent = total; $('since').textContent = real[0].d.slice(0, 4); resetBatch(); if (over) result();
}

// ---------- start, keeping settings if the page reloads ----------
const wanted = () => { const h = location.hash.slice(1); return game(h) ? h : null; };
drawTime.addEventListener('news', async e => { if (e.detail != id) return; real = await results(id); find = finder(real, N); total = num(real.length); $('count').textContent = total; const k = $('real').value; if (!ws.length) { list(k); } });
addEventListener('hashchange', () => { if (wanted()) setGame(wanted(), true); });
const boot = d => { for (const k in d?.c || {}) if ($(k)) $(k).value = d.c[k]; ballset = d?.c?.set || 1; let g = wanted() || d?.g; try { g ||= localStorage.getItem('lotto-game'); } catch (_) {} labels(); initResults(setGame); initLines(); import('./check.js?v=15').then(m => m.initCheck()).catch(e => console.warn('ticket check', e)); watchDraws(); setGame(game(g) ? g : '658'); requestAnimationFrame(frame); };
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ c: cfg(), g: id })); if (hot?.ready) hot.ready(boot); else boot(hot?.data);

// ---------- bottom bar on phones and tablets ----------
{ const links = [...document.querySelectorAll('#bar a[href^="#"]')], parts = links.map(a => $(a.hash.slice(1))); const mark = () => { const y = innerHeight * .4; let k = 0; parts.forEach((p, i) => { if (p.getBoundingClientRect().top <= y) k = i; }); links.forEach((a, i) => i == k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); }; let t = 0; addEventListener('scroll', () => { t ||= requestAnimationFrame(() => { t = 0; mark(); }); }, { passive: true }); mark(); }

// ---------- works offline after the first visit ----------
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
