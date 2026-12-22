// The Results section: tonight's draws, then the chosen game's latest result, past draws and number counts.
import { GAMES, game, label, fmt, num, results, manila, nights, night, finder, drawTime, jackpot, special, money } from './games.js?v=12';
const $ = i => document.getElementById(i), day = { weekday: 'short', month: 'short', day: 'numeric' };
export const balls = (n, win) => n.map(x => `<i class="on${win && win.includes(x) ? ' hit' : ''}">${x}</i>`).join('');
let id = '658', real = [], find = null, shown = 12, span = 'all', open = () => {};

// ---------- tonight ----------
// Result sites show the last draw's jackpot as tonight's. If someone won it, tonight starts over, so say that instead
const pot = (j, last, x) => x ? `<strong>${money(x.p)}</strong><small>${x.n}</small>` : !j || j.d != last || j.w == null ? '' : j.w ? `<strong>Starts over</strong><small>${money(j.p)} was won ${fmt(j.d, { weekday: 'long' })}</small>` : `<strong>${money(j.p)}+</strong><small>Nobody won ${fmt(j.d, { weekday: 'long' })}</small>`;
export async function tonight() {
  const { day: t, hour } = manila(), dow = new Date(t + 'T00:00:00Z').getUTCDay(), on = GAMES.filter(g => g.days.includes(dow));
  const rows = await Promise.all(on.map(async g => { try { const R = await results(g.id); return [g, R.find(r => r.d == t), await jackpot(g.id), R.at(-1).d, await special(g.id, t)]; } catch (_) { return [g, null]; } }));
  $('tonight').innerHTML = rows.map(([g, r, j, last, x]) => `<button data-g="${g.id}"><b>${label(g.id)}</b><span>${g.name}</span>${r ? `<span class="balls">${balls(r.n)}</span>` : pot(j, last, x) + (hour >= 21 ? '<em>Waiting for the result</em>' : pot(j, last, x) ? '' : '<em>Draws at 9 PM</em>')}</button>`).join('');
  $('potnote').hidden = !rows.some(([, r, j, last, x]) => !r && !x && pot(j, last));
  $('today').textContent = fmt(t, { weekday: 'long', month: 'long', day: 'numeric' }) + ', 9 PM';
  for (const b of $('tabs').children) b.classList.toggle('live', on.some(g => g.id == b.dataset.g));
}

// ---------- latest and past draws ----------
function past() {
  const q = $('hfind').value, y = $('hyear').value, i = q.trim() ? find(q) : real.map((_, k) => k), L = i.filter(k => !y || real[k].d.startsWith(y)).reverse();
  const nums = /[a-z]/i.test(q) ? [] : (q.match(/\d+/g) || []).map(Number).filter(n => n <= game(id).n);
  $('hist').innerHTML = L.slice(0, shown).map(k => `<li><span>${fmt(real[k].d, y ? day : undefined)}</span><span class="balls">${balls(real[k].n, nums)}</span></li>`).join('');
  $('hnote').textContent = !L.length ? 'No draw found. Try a month, a year, or numbers.' : q || y ? `${num(L.length)} draw${L.length == 1 ? '' : 's'} found` : `${num(L.length)} draws since ${real[0].d.slice(0, 4)}`;
  $('hmore').hidden = L.length <= shown;
}
function counts() {
  const n = game(id).n, year = real.at(-1).d.slice(0, 4), L = span == 'all' ? real : span == 'year' ? real.filter(r => r.d.startsWith(year)) : real.slice(-100), c = Array(n + 1).fill(0), last = Array(n + 1).fill(-1), pair = new Map();
  for (const r of L) { const s = [...r.n].sort((a, b) => a - b); s.forEach((a, i) => { c[a]++; for (let j = i + 1; j < 6; j++) { const k = a * 100 + s[j]; pair.set(k, (pair.get(k) || 0) + 1); } }); }
  real.forEach((r, i) => r.n.forEach(x => last[x] = i));
  const all = Array.from({ length: n }, (_, i) => i + 1), top = [...all].sort((a, b) => c[b] - c[a] || a - b).slice(0, 6), low = [...all].sort((a, b) => c[a] - c[b] || a - b).slice(0, 6), wait = [...all].sort((a, b) => last[a] - last[b]).slice(0, 6), mx = Math.max(...c, 1);
  const set = (t, L, f, hit) => `<div><h4>${t}</h4><ul>${L.map(x => `<li><i class="on${hit ? ' hit' : ''}">${x}</i><span>${f(x)}</span></li>`).join('')}</ul></div>`;
  const ago = x => { const g = real.length - 1 - last[x]; return last[x] < 0 ? 'never' : g ? `${g} ago` : 'latest'; };
  $('ranks').innerHTML = set('Most drawn', top, x => c[x] + '×', true) + set('Least drawn', low, x => c[x] + '×') + set('Longest wait, in draws', wait, ago);
  $('heat').innerHTML = all.map(x => `<li class="${top.includes(x) ? 'hot' : ''}" style="--h:${100 * c[x] / mx}%"><b>${x}</b><span>${c[x]}</span></li>`).join('');
  const m = L.length * 6 / n, s = 2 * Math.sqrt(m * (1 - 6 / n)), P = [...pair].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k / 100 | 0} and ${k % 100} (${v}×)`);
  $('pairs').textContent = `Pairs drawn together most: ${P.join(', ')}.`;
  $('fair').textContent = `Over ${num(L.length)} draws, luck alone puts most numbers between ${Math.max(0, Math.round(m - s))} and ${Math.round(m + s)}. Past counts don’t change the odds of the next draw.`;
}
function next() {
  const d = nights(id, 1)[0], r = real.at(-1), t = manila(), due = game(id).days.includes(new Date(t.day + 'T00:00:00Z').getUTCDay()) && t.hour >= 21 && r?.d < t.day;
  $('next').textContent = due ? 'Tonight’s result isn’t in yet. This page checks by itself.' : `Next draw: ${night(d).replace('Tonight', 'tonight')} at 9 PM`;
  const g = id; if (!due) special(g, d).then(x => { if (x && g == id && $('next').textContent.startsWith('Next')) $('next').textContent += `, for a ${money(x.p)} ${x.n}`; });
}
function render() {
  const r = real.at(-1); $('last').innerHTML = r.n.map(x => `<i class="on">${x}</i>`).join(''); $('lastday').textContent = fmt(r.d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const y = $('hyear').value; $('hyear').innerHTML = '<option value="">All years</option>' + [...new Set(real.map(x => x.d.slice(0, 4)))].reverse().map(v => `<option>${v}</option>`).join(''); $('hyear').value = y || '';
  next(); past(); counts(); const g = id; $('pot').textContent = ''; jackpot(g).then(j => { if (g == id && j?.d == r.d) $('pot').textContent = `Jackpot ₱${j.p.toLocaleString('en-US', { minimumFractionDigits: 2 })}${j.w == null ? '' : j.w ? `, won by ${j.w}` : ', no winner'}`; });
}
export async function setResultsGame(g) {
  const same = g == id && real.length; id = g; for (const b of $('tabs').children) { b.setAttribute('aria-selected', b.dataset.g == g); b.tabIndex = b.dataset.g == g ? 0 : -1; }
  $('rname').textContent = `${label(g)} ${game(g).name}`; $('rpanel').setAttribute('aria-labelledby', 'tab' + g); if (!same) { $('hfind').value = ''; $('hyear').value = ''; shown = 12; }
  try { const r = await results(g); if (id != g) return; real = r; find = finder(r, game(g).n); render(); $('rpanel').classList.remove('bad'); }
  catch (_) { if (id == g) { real = []; $('rpanel').classList.add('bad'); $('lastday').textContent = 'The results didn’t load. Check your connection and refresh.'; } }
}
export function initResults(openGame) {
  open = openGame;
  $('tabs').innerHTML = GAMES.map(g => `<button role="tab" id="tab${g.id}" data-g="${g.id}" aria-controls="rpanel">6/${g.n}</button>`).join('');
  $('tabs').onclick = e => { const b = e.target.closest('button'); if (b) open(b.dataset.g); };
  $('tabs').onkeydown = e => { const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!s) return; const i = (GAMES.findIndex(g => g.id == id) + s + 5) % 5; open(GAMES[i].id); $('tabs').children[i].focus(); };
  $('tonight').onclick = e => { const b = e.target.closest('button'); if (b) open(b.dataset.g); };
  $('hfind').oninput = $('hyear').onchange = () => { shown = 12; if (real.length) past(); }; $('hmore').onclick = () => { shown += 24; past(); };
  $('span').onclick = e => { const b = e.target.closest('button'); if (!b) return; span = b.dataset.s; for (const x of $('span').children) x.setAttribute('aria-pressed', x == b); if (real.length) counts(); };
  $('view2').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('rcols').dataset.v = b.dataset.v; for (const x of $('view2').children) x.setAttribute('aria-pressed', x == b); };
  drawTime.addEventListener('news', e => { tonight(); if (e.detail == id) setResultsGame(id); }); drawTime.addEventListener('clock', () => { tonight(); if (real.length) next(); });
  tonight();
}
