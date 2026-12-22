// Latest results, and the visitor's own lines. Lines live only in this browser.
import { GAMES, game, label, fmt, p2, hits, results, best, manila, nights, night } from './games.js';
const $ = i => document.getElementById(i), KEY = 'lotto-lines-v1';
let mine = [], sel = [], id = '658', open = () => {}, gone = null;
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) mine = v.filter(l => game(l.g) && /^\d{4}-\d\d-\d\d$/.test(l.d) && Array.isArray(l.n) && l.n.length == 6 && l.n.every(Number.isInteger)); } catch (_) {} };
const write = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)); return true; } catch (_) { return false; } };
const say = (t, undo) => { $('said').textContent = t; if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = undo; $('said').append(' ', b); } };
const balls = (n, win) => n.map(x => `<i class="on${win && win.includes(x) ? ' hit' : ''}">${x}</i>`).join('');

async function latest() {
  const rows = await Promise.all(GAMES.map(async g => { try { return [g, (await results(g.id)).at(-1)]; } catch (_) { return [g, null]; } }));
  $('latest').innerHTML = rows.map(([g, r]) => `<button data-g="${g.id}" aria-label="Open 6/${g.n}"><span><b>6/${g.n}</b> <em>${g.name}</em></span><span class="when">${r ? fmt(r.d, { weekday: 'short', month: 'short', day: 'numeric' }) : 'Didn’t load'}</span><span class="balls">${r ? balls(r.n) : ''}</span></button>`).join('');
}

// ---------- pick a line ----------
function grid() {
  const n = game(id).n; if ($('grid').children.length != n) $('grid').innerHTML = Array.from({ length: n }, (_, i) => `<button data-n="${i + 1}">${i + 1}</button>`).join('');
  for (const b of $('grid').children) b.setAttribute('aria-pressed', sel.includes(+b.dataset.n));
  $('save').disabled = sel.length != 6; $('save').textContent = sel.length == 6 ? 'Save this line' : `Pick ${6 - sel.length} more`; $('clear').disabled = !sel.length; past();
}
async function past() {
  if (sel.length < 6) { $('past').textContent = ''; return; }
  const s = [...sel], g = id; try { const [b, w] = best(await results(g), s); if (g == id && s.join() == sel.join()) $('past').textContent = b == 6 ? `These six numbers were drawn on ${fmt(w.d)}.` : `Closest in history: ${b} of 6, on ${fmt(w.d)}.`; } catch (_) {}
}
function dates() { const keep = $('when').value, L = nights(id, 6); $('when').innerHTML = L.map(d => `<option value="${d}">${night(d)}</option>`).join(''); if (L.includes(keep)) $('when').value = keep; }
function add(list) {
  const d = $('when').value, fresh = list.map(n => [...n].sort((a, b) => a - b)).filter((n, i, all) => all.findIndex(m => m.join() == n.join()) == i && !mine.some(l => l.g == id && l.d == d && l.n.join() == n.join()));
  if (!fresh.length) return say(list.length > 1 ? 'Those lines are already saved for that night.' : 'That line is already saved for that night.');
  mine.push(...fresh.map(n => ({ g: id, d, n }))); const kept = write(); show();
  say(kept ? `Saved ${fresh.length == 1 ? 'your line' : fresh.length + ' lines'} for ${label(id)}, ${night(d).replace('Tonight', 'tonight')}.` : 'Added, but this browser won’t keep it after you close the page. Copy your lines to be safe.');
}
function paste() {
  const raw = $('typed').value, max = game(id).n, rows = raw.split(/\n|;|\|/).map(r => (r.match(/\d+/g) || []).map(Number)).filter(r => r.length);
  let L = rows.length > 1 && rows.every(r => r.length == 6) ? rows : null; if (!L) { const all = rows.flat(); if (!all.length || all.length % 6) return say(`Type six numbers for each line. I count ${all.length}.`); L = []; for (let i = 0; i < all.length; i += 6) L.push(all.slice(i, i + 6)); }
  const bad = L.find(n => new Set(n).size != 6 || n.some(x => x < 1 || x > max)); if (bad) return say(`${bad.map(p2).join(' ')} doesn’t work for ${label(id)}. Use six different numbers from 1 to ${max}.`);
  $('typed').value = ''; add(L);
}

// ---------- saved lines ----------
async function show() {
  const today = manila(), sets = {}; for (const l of mine) (sets[l.d + l.g] ??= { d: l.d, g: l.g, L: [] }).L.push(l);
  const all = await Promise.all(Object.values(sets).map(async s => { try { const r = await results(s.g); s.r = r.find(x => x.d == s.d); s.over = r.at(-1).d > s.d; } catch (_) {} return s; }));
  const wait = all.filter(s => !s.r && !s.over).sort((a, b) => a.d < b.d ? -1 : 1), done = all.filter(s => s.r || s.over).sort((a, b) => a.d > b.d ? -1 : 1);
  $('copy').hidden = !mine.length; $('empty').hidden = !!mine.length;
  $('mine').innerHTML = [...wait, ...done].map(s => {
    const top = s.r ? Math.max(...s.L.map(l => hits(l.n, s.r.n).length)) : 0;
    const state = s.r ? (top == 6 ? 'All six. Check your ticket with PCSO.' : `Best line: ${top} of 6`) : s.over ? 'No result on file for this night' : s.d < today.day || s.d == today.day && today.hour >= 21 ? 'Waiting for the result' : 'Not drawn yet';
    return `<section><header><h3>${label(s.g)}, ${night(s.d)}</h3><span>${state}</span></header>${s.r ? `<div class="won"><span>Result</span><span class="balls">${balls(s.r.n)}</span></div>` : ''}${s.L.map(l => `<div class="line"><span class="balls">${balls(l.n, s.r?.n)}</span>${s.r ? `<span class="got">${hits(l.n, s.r.n).length} of 6</span>` : ''}<button data-i="${mine.indexOf(l)}" aria-label="Remove ${l.n.join(' ')}">×</button></div>`).join('')}</section>`;
  }).join('');
}
async function refresh() { // look for new results while any saved line is due
  const { day, hour } = manila(), due = new Set(); for (const l of mine) if (l.d < day || l.d == day && hour >= 21) due.add(l.g);
  let news = false; for (const g of due) { const r = await results(g); if (!mine.some(l => l.g == g && l.d > r.at(-1).d && (l.d < day || l.d == day && hour >= 21))) continue; try { news = (await results(g, true)).at(-1).d != r.at(-1).d || news; } catch (_) {} }
  if (news) { latest(); show(); } dates();
}

export function setLinesGame(g) { id = g; sel = []; $('mygame').textContent = label(g); $('typed').placeholder = g == '642' ? '03 11 19 24 36 41' : '08 20 31 37 42 45'; dates(); grid(); }
export function initLines(openGame) {
  open = openGame; read(); latest(); show();
  $('latest').onclick = e => { const b = e.target.closest('button'); if (b) open(b.dataset.g, true); };
  $('grid').onclick = e => { const n = +e.target.dataset.n; if (!n) return; if (sel.includes(n)) sel = sel.filter(x => x != n); else if (sel.length < 6) sel.push(n); else return say('That’s six. Tap one to take it off first.'); say(''); grid(); };
  $('quick').onclick = () => { const a = Array.from({ length: game(id).n }, (_, i) => i + 1), r = new Uint32Array(6); crypto.getRandomValues(r); sel = [...r].map(x => a.splice(x % a.length, 1)[0]); say(''); grid(); };
  $('clear').onclick = () => { sel = []; say(''); grid(); }; $('save').onclick = () => { add([sel]); sel = []; grid(); };
  $('addtyped').onclick = paste; $('typed').addEventListener('keydown', e => { if (e.key == 'Enter' && !e.shiftKey) { e.preventDefault(); paste(); } });
  $('mine').onclick = e => { const b = e.target.closest('button[data-i]'); if (!b) return; const i = +b.dataset.i; [gone] = mine.splice(i, 1); write(); show(); say('Line removed.', () => { mine.splice(i, 0, gone); write(); show(); say('Line restored.'); }); };
  $('copy').onclick = async () => { const t = [...mine].sort((a, b) => a.d < b.d ? -1 : 1).map(l => `${label(l.g)} ${l.d}: ${l.n.map(p2).join(' ')}`).join('\n'); try { await navigator.clipboard.writeText(t); say('Copied. Paste it into your notes as a backup.'); } catch (_) { say('Copying isn’t allowed here. Take a screenshot instead.'); } };
  addEventListener('storage', e => { if (e.key == KEY) { read(); show(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); }); setInterval(() => { if (!document.hidden) refresh(); }, 6e5);
}
