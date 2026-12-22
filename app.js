/* global Engine */
import { makeScene, SETS } from './scene.js';
const $ = i => document.getElementById(i), Sim = Engine(), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const p2 = n => String(n).padStart(2, '0'), fmt = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

// ---------- real draws ----------
// draws.csv holds every result, balls in draw order. tools/update_draws.py adds new ones after each draw.
async function load() {
  const url = 'draws.csv?t=' + Math.floor(Date.now() / 6e5); // skip copies older than 10 minutes
  for (let i = 0; i < 3; i++) try { const r = await fetch(url); if (r.ok) return await r.text(); } catch (_) { await new Promise(f => setTimeout(f, 800)); }
  $('stat').textContent = 'The real draws didn’t load. Check your connection and refresh.'; throw new Error('draws.csv did not load');
}
const real = (await load()).trim().split('\n').slice(1).map(l => { const [d, ...n] = l.trim().split(','), [y, m, k] = d.split('-').map(Number); return { d: new Date(y, m - 1, k), n: n.map(Number) }; });
const total = real.length.toLocaleString('en-US'), hits = (a, b) => a.filter(n => b.includes(n));
const best = o => { let b = -1, w = null; for (const r of real) { const h = hits(o, r.n).length; if (h >= b) { b = h; w = r; } } return [b, w]; };
const words = real.map(r => r.d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toLowerCase().replace(/,/g, '').split(' '));
function list(keep) {
  const q = $('find').value.toLowerCase().match(/[a-z0-9]+/g) || [], date = q.some(w => /[a-z]/.test(w) || +w > 58);
  const ok = real.map((r, i) => i).filter(i => q.every(w => date ? words[i].some(x => /^\d{1,2}$/.test(w) ? x == +w : x.startsWith(w)) : real[i].n.includes(+w))).reverse();
  let h = q.length ? '' : `<option value="all">All ${total} real draws</option>`, y = 0;
  for (const i of ok) { const Y = real[i].d.getFullYear(); if (Y != y) { h += (y ? '</optgroup>' : '') + `<optgroup label="${Y}">`; y = Y; } h += `<option value="${i}">${fmt(real[i].d)}:  ${real[i].n.map(p2).join(' ')}</option>`; }
  if (!ok.length) h = '<option value="all">No draw found, comparing with all</option>';
  $('real').innerHTML = h + (y ? '</optgroup>' : '');
  if (keep != null && [...$('real').options].some(o => o.value == keep)) $('real').value = keep;
  $('found').textContent = !q.length ? `Updated through ${fmt(real.at(-1).d)}` : ok.length ? `${ok.length.toLocaleString('en-US')} draw${ok.length == 1 ? '' : 's'} found` : 'Try a month, a year, or numbers from 1 to 58';
}
list(); if ($('count')) $('count').textContent = total;

// ---------- settings ----------
const U = { dp: v => (+v).toFixed(1) + ' Pa', hpa: v => (+v).toFixed(1) + ' hPa', t0: v => '9:00:' + (v / 1000).toFixed(3).padStart(6, '0'), mix: v => v + ' s', spread: v => '±' + (+v).toFixed(2) + ' g' };
let ballset = 1;
const cfg = () => ({ ...Object.fromEntries(Object.keys(U).map(k => [k, +$(k).value])), set: ballset });
const labels = () => { for (const k in U) { const e = $(k); $('o_' + k).textContent = U[k](e.value); e.style.setProperty('--p', 100 * (e.value - e.min) / (e.max - e.min) + '%'); } };
$('sets').innerHTML = SETS.map(([n, c], i) => `<button data-s="${i + 1}" style="--c:${c}" aria-label="${n} balls"></button>`).join('') + '<button class="lk" data-s="7">Winning set</button>';
const paintSets = () => { for (const b of $('sets').children) b.setAttribute('aria-pressed', b.dataset.s == ballset); scene?.set(SETS[ballset - 1]?.[1] || '#ffd98a'); };

// ---------- scene ----------
let scene = null; try { scene = makeScene($('cv')); } catch (e) { $('view').innerHTML = '<p class="soft" style="padding-top:30%">This browser can’t show the 3D machine, but the draw still runs.</p>'; }
const mq = matchMedia('(prefers-color-scheme:dark)'), theme = () => { const t = document.documentElement.dataset.theme; scene?.theme(t ? t == 'dark' : mq.matches); };
mq.addEventListener('change', theme); const mo = new MutationObserver(theme); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); theme();

// ---------- recorded match: positions every 0.04 s, in tenths of a millimetre ----------
const MT = [[37, 8.292], [4, 9.293], [30, 10.404], [25, 11.608], [43, 12.610], [49, 13.678]]; let tape = null;
class Tape {
  constructor() { const F = () => new Float64Array(58); Object.assign(this, { x: F(), y: F(), z: F(), vx: F(), vy: F(), vz: F(), live: new Uint8Array(58).fill(1), out: [], t: 0, c: { mix: 8 } }); }
  step() {
    this.t += .001; for (const [n, s] of MT) if (this.t >= s && this.live[n - 1]) { this.live[n - 1] = 0; this.out.push(n); }
    const f = this.t / .04, i = Math.min(tape.length - 1, f | 0), j = Math.min(tape.length - 1, i + 1), u = Math.min(1, f - i), a = tape[i], b = tape[j];
    for (let k = 0; k < 58; k++) { const o = k * 3, gone = b[o + 1] > 9000; if (gone && a[o + 1] > 9000) continue; ['x', 'y', 'z'].forEach((c, m) => { const d = gone ? 0 : b[o + m] - a[o + m]; this[c][k] = (a[o + m] + d * u) / 1e4; if (j > i) this['v' + c][k] = d / 400; }); }
  }
  get done() { return this.out.length > 5; }
  // hand over to the live physics so the balls can settle after the last one is drawn
  sim() { const s = new Sim({ dp: 250, hpa: 1011, t0: 0, mix: 8, spread: .2, set: 7, seed: 1 }); for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'live']) s[k].set(this[k]); s.out = this.out; s.t = this.t; return s; }
}

// ---------- one draw ----------
let seed = 1 + Math.random() * 2e9 | 0, A, B = null, twin = false, speed = 1, over = false, near = null, idle = still, rest = 0;
const all = () => $('real').value == 'all', target = () => all() ? near || { n: [] } : real[+$('real').value];
function slots(id, o) { const el = $(id); if (el.children.length != 6) el.innerHTML = '<i></i>'.repeat(6); [...el.children].forEach((e, i) => { e.textContent = o[i] ?? ''; e.className = o[i] ? 'on' + (target().n.includes(o[i]) ? ' hit' : '') : ''; }); }
const trays = () => { slots('tray', A.out); if (B) slots('tray2', B.out); };
function begin(a, b) { A = a; B = b; over = false; near = null; rest = 0; scene?.reset(); $('twinbox').hidden = !b; $('more').hidden = !!b; trays(); $('more').textContent = ''; }
function start(go = true) { idle = !go; begin(new Sim({ ...cfg(), seed }), twin ? new Sim({ ...cfg(), seed, nudge: 1e-9 }) : null); if (idle) $('stat').textContent = 'Ready when you are'; }
function result() {
  const [b, w] = best(A.out); near = w; const h = hits(A.out, target().n).length;
  $('stat').textContent = all() ? `${b} of 6 matched ${fmt(w.d)}` : `${h} of 6 matched ${fmt(target().d)}`;
  $('more').textContent = all() ? `The closest of all ${total} real draws` : w == target() ? (b == 6 ? 'A perfect match' : 'No real draw came closer') : `Closest ever: ${b} of 6, on ${fmt(w.d)}`; trays();
}
const top = () => document.querySelector('.hero').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
const fresh = () => { seed = 1 + Math.random() * 2e9 | 0; start(); };
const setTwin = v => { twin = v; $('twin').setAttribute('aria-pressed', v); };
$('new').onclick = fresh; $('again').onclick = () => A instanceof Sim && !A.taped ? start() : watch();
$('twin').onclick = () => { setTwin(!twin); start(); }; $('trytwin').onclick = () => { setTwin(true); fresh(); top(); };
$('fast').onclick = () => { speed = speed == 1 ? 4 : 1; $('fast').setAttribute('aria-pressed', speed > 1); };
const panel = v => { $('panel').hidden = !v; $('set-open').setAttribute('aria-expanded', v); };
$('set-open').onclick = () => panel($('panel').hidden); $('set-close').onclick = () => { panel(false); $('set-open').focus(); };
addEventListener('keydown', e => { if (e.key == 'Escape' && !$('panel').hidden) panel(false); });
for (const k in U) { $(k).addEventListener('input', labels); $(k).addEventListener('change', () => { labels(); start(); resetBatch(); }); }
$('sets').onclick = e => { const b = e.target.closest('button'); if (!b) return; ballset = +b.dataset.s; paintSets(); start(); resetBatch(); };
const pick = () => { if (over) result(); else trays(); resetBatch(); };
$('real').onchange = pick; $('find').addEventListener('input', () => { const k = $('real').value; list(k); if ($('real').value != k) pick(); });
async function watch() {
  const e = $('hit'); if (!tape) { e.textContent = 'Loading…'; try { tape = await (await fetch('hit.json')).json(); } catch (_) { e.textContent = 'Couldn’t load it. Try again'; return; } e.textContent = 'Watch the match'; }
  $('find').value = ''; list(real.findIndex(q => q.d.getFullYear() == 2024 && q.d.getMonth() == 7 && q.d.getDate() == 11)); resetBatch(); setTwin(false); idle = false; begin(new Tape(), null); top();
}
$('hit').onclick = watch;

let last = 0;
function advance(n) {
  while (n-- > 0) {
    if (over) { // blower off, balls settle
      if (rest > 3500) return; rest++; for (const s of [A, B]) if (s) { s.open = 1e9; s.V *= .9965; s.step(); } continue;
    }
    const a = A.out.length, b = B ? B.out.length : 0; if (!A.done) A.step(); if (B && !B.done) B.step();
    if (A.out.length > a) { scene?.launch(A.out[a] - 1); trays(); } if (B && B.out.length > b) trays();
    if (A.done && (!B || B.done)) { over = true; result(); if (A instanceof Tape) { A = A.sim(); A.taped = true; } }
  }
}
function frame(now) {
  const el = Math.min(40, now - last || 16); last = now; if (!idle) advance(Math.round(el * speed));
  if (!idle && !over) $('stat').textContent = A.t < A.c.mix ? 'Mixing' : A.out.length ? `${A.out.length} of 6 drawn` : 'Tube open';
  if (B && !idle) {
    if (over) $('gap').textContent = `The twin shares ${hits(A.out, B.out).length} of 6 numbers. It started one nanometre away.`;
    else { let s = 0, c = 0; for (let i = 0; i < 58; i++) if (A.live[i] && B.live[i]) { s += Math.hypot(A.x[i] - B.x[i], A.y[i] - B.y[i], A.z[i] - B.z[i]); c++; } s /= c; $('gap').textContent = 'Twin is ' + (s < 1e-6 ? (s * 1e9).toFixed(2) + ' nanometres' : s < 1e-3 ? (s * 1e6).toFixed(0) + ' micrometres' : (s * 100).toFixed(1) + ' cm') + ' apart'; }
  }
  scene?.draw(A, B, el / 1000, still ? 0 : 1, !idle && rest < 3000); requestAnimationFrame(frame);
}

// ---------- run nonstop ----------
let ws = [], bn = 0, cnt, close; const C = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; }, pk = k => C(6, k) * C(52, 6 - k) / C(58, 6);
const luck = v => v >= 10 ? Math.round(v).toLocaleString('en-US') : v >= .1 ? v.toFixed(1) : v >= .001 ? v.toFixed(3) : v ? 'under 0.001' : '0';
function bars() { const mx = Math.max(1, ...cnt), m = bn * (all() ? real.length : 1); $('bars').innerHTML = cnt.map((c, k) => `<div><span>${k} match${k == 1 ? '' : 'es'}</span><span>${c.toLocaleString('en-US')} <small>luck: ${luck(m * pk(k))}</small></span><b style="--w:${c ? Math.max(1, 100 * c / mx) : 0}%"></b></div>`).join(''); }
function stop() { ws.forEach(w => w.terminate()); ws = []; $('run').textContent = 'Run nonstop'; }
function resetBatch() { stop(); bn = 0; close = [-1]; cnt = Array(7).fill(0); bars(); $('bstat').textContent = 'Uses your settings and a fresh night each time.'; }
$('run').onclick = () => {
  if (ws.length) return stop();
  const url = URL.createObjectURL(new Blob([`const Sim=(${Engine})();onmessage=e=>{let s=e.data.seed;for(;;){const a=new Sim({...e.data.c,seed:s});while(!a.done)a.step();postMessage(a.out);s=s*31+7|0}}`], { type: 'text/javascript' }));
  $('run').textContent = 'Stop'; if (!bn) $('bstat').textContent = 'Running the first draws…';
  for (let i = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)); i > 0; i--) {
    const w = new Worker(url); w.onmessage = e => {
      if (e.data.length < 6) return; bn++; if (all()) for (const q of real) cnt[hits(e.data, q.n).length]++; else cnt[hits(e.data, target().n).length]++;
      const b = best(e.data); if (b[0] > close[0]) close = b; bars(); $('bstat').textContent = `${bn.toLocaleString('en-US')} draw${bn == 1 ? '' : 's'} so far. Closest: ${close[0]} of 6, on ${fmt(close[1].d)}.`;
    }; w.postMessage({ c: cfg(), seed: Math.random() * 2e9 | 0 }); ws.push(w);
  }
};

// ---------- nanometre chart: average gap between two machines that start 1 nm apart, log10 metres, every 0.25 s ----------
const TWIN = [-10.76, -6.7, -2.96, -2.14, -1.32, -0.88, -0.75, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73, -0.72, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73, -0.73];
{ const sv = $('tw'), draw = () => { const w = sv.clientWidth, h = 260, l = 58, b = 30, x = s => l + s / 7.75 * (w - l - 6), y = v => 12 + (-v) / 13 * (h - b - 12), yb = y(Math.log10(.02)); let o = ''; for (const [v, t] of [[0, '1 m'], [-3, '1 mm'], [-6, '1 µm'], [-9, '1 nm']]) o += `<line x1="${l}" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${l - 12}" y="${y(v) + 5}" text-anchor="end">${t}</text>`; for (let s = 0; s < 8; s += 2) o += `<text x="${x(s)}" y="${h - 4}" text-anchor="middle">${s} s</text>`; o += `<line x1="${l}" x2="${w}" y1="${yb}" y2="${yb}" stroke="var(--soft)" stroke-dasharray="3 5"/><text x="${w}" y="${yb + 20}" text-anchor="end">half a ball apart</text><polyline fill="none" stroke="var(--ink)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" points="${TWIN.map((v, i) => x(i * .25) + ',' + y(v)).join(' ')}"/>`; sv.innerHTML = o; }; const ro = new ResizeObserver(draw); ro.observe(sv); }

// ---------- start, keeping settings if the page reloads ----------
const boot = d => { for (const k in d?.c || {}) if ($(k)) $(k).value = d.c[k]; ballset = d?.c?.set || 1; labels(); paintSets(); resetBatch(); start(!still); requestAnimationFrame(frame); };
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ c: cfg() })); if (hot?.ready) hot.ready(boot); else boot(hot?.data);
