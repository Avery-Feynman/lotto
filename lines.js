// The visitor's own lines. They live only in this browser.
import { game, label, fmt, p2, hits, results, best, manila, nights, night, drawTime } from './games.js?v=14';
import { balls } from './results.js?v=14';
import { openCard, initCard } from './share.js?v=14';
const $ = i => document.getElementById(i), KEY = 'lotto-lines-v1';
let mine = [], sel = [], id = '658', turn = 0, sets = [];
const name = l => `${l.g} ${l.d} ${l.n.join('-')}`;
// keep only lines that make sense, so one damaged entry can never take the good ones with it
const realDay = d => { if (typeof d != 'string' || !/^\d{4}-\d\d-\d\d$/.test(d)) return false; const t = new Date(d + 'T00:00:00Z'); return !isNaN(t) && t.toISOString().slice(0, 10) == d; };
const good = l => !!l && typeof l == 'object' && !!game(l.g) && realDay(l.d) && Array.isArray(l.n) && l.n.length == 6 && new Set(l.n).size == 6 && l.n.every(x => Number.isInteger(x) && x >= 1 && x <= game(l.g).n);
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); mine = Array.isArray(v) ? v.filter(good) : []; } catch (_) { mine = []; } };
const write = () => { try { localStorage.setItem(KEY, JSON.stringify(mine)); return true; } catch (_) { return false; } };
const say = (t, undo) => { $('said').textContent = t; if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = undo; $('said').append(' ', b); } };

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
  const me = ++turn;
  const today = manila(), by = {}; for (const l of mine) (by[l.d + l.g] ??= { d: l.d, g: l.g, L: [] }).L.push(l);
  const all = await Promise.all(Object.values(by).map(async s => { try { const r = await results(s.g); s.r = r.find(x => x.d == s.d); s.over = r.at(-1).d > s.d; } catch (_) {} return s; }));
  if (me != turn) return; // a newer update is already on its way
  const wait = all.filter(s => !s.r && !s.over).sort((a, b) => a.d < b.d ? -1 : 1), done = all.filter(s => s.r || s.over).sort((a, b) => a.d > b.d ? -1 : 1);
  sets = all; $('copy').hidden = !mine.length; $('empty').hidden = !!mine.length;
  $('mine').innerHTML = [...wait, ...done].map(s => {
    const top = s.r ? Math.max(...s.L.map(l => hits(l.n, s.r.n).length)) : 0;
    const state = s.r ? (top == 6 ? 'All six. Check your ticket with PCSO.' : `Best line: ${top} of 6`) : s.over ? 'No result on file for this night' : s.d < today.day || s.d == today.day && today.hour >= 21 ? 'Waiting for the result' : 'Not drawn yet';
    return `<section><header><h3>${label(s.g)}, ${night(s.d)}</h3><span>${state}</span></header>${s.r ? `<div class="won"><span>Result</span><span class="balls">${balls(s.r.n)}</span></div>` : ''}${s.L.map(l => `<div class="line"><span class="balls">${balls(l.n, s.r?.n)}</span>${s.r ? `<span class="got">${hits(l.n, s.r.n).length} of 6</span>` : ''}<button data-l="${name(l)}" aria-label="Remove ${l.n.join(' ')}">×</button></div>`).join('')}<button class="btn q sh" data-share="${s.d + s.g}">Share as a picture</button></section>`;
  }).join('');
}
// Lines from the ticket checker. Returns how many were new, or -1 if the browser won't keep them.
export function saveLines(g, d, list) {
  const fresh = list.map(n => [...n].sort((a, b) => a - b)).filter((n, i, all) => all.findIndex(m => m.join() == n.join()) == i && !mine.some(l => l.g == g && l.d == d && l.n.join() == n.join())).map(n => ({ g, d, n })).filter(good);
  if (!fresh.length) return 0; mine.push(...fresh); const kept = write(); show(); return kept ? fresh.length : -1;
}
export function setLinesGame(g) { id = g; sel = []; $('mygame').textContent = label(g); $('typed').placeholder = g == '642' ? '03 11 19 24 36 41' : '08 20 31 37 42 45'; dates(); grid(); }
export function initLines() {
  read(); show(); drawTime.addEventListener('news', show); drawTime.addEventListener('clock', () => { dates(); show(); });
  $('grid').onclick = e => { const n = +e.target.dataset.n; if (!n) return; if (sel.includes(n)) sel = sel.filter(x => x != n); else if (sel.length < 6) sel.push(n); else return say('That’s six. Tap one to take it off first.'); say(''); grid(); };
  $('quick').onclick = () => { const a = Array.from({ length: game(id).n }, (_, i) => i + 1), r = new Uint32Array(6); crypto.getRandomValues(r); sel = [...r].map(x => a.splice(x % a.length, 1)[0]); say(''); grid(); };
  $('clear').onclick = () => { sel = []; say(''); grid(); }; $('save').onclick = () => { add([sel]); sel = []; grid(); };
  $('addtyped').onclick = paste; $('typed').addEventListener('keydown', e => { if (e.key == 'Enter' && !e.shiftKey) { e.preventDefault(); paste(); } });
  initCard(); $('mine').onclick = e => { const p = e.target.closest('button[data-share]'), s = p && sets.find(q => q.d + q.g == p.dataset.share); if (s) return openCard(s); const b = e.target.closest('button[data-l]'), i = b ? mine.findIndex(l => name(l) == b.dataset.l) : -1; if (i < 0) return; const [gone] = mine.splice(i, 1); b.closest('.line').remove(); write(); show(); say('Line removed.', () => { if (!mine.some(l => name(l) == name(gone))) mine.splice(i, 0, gone); write(); show(); say('Line restored.'); }); };
  $('copy').onclick = async () => { const t = [...mine].sort((a, b) => a.d < b.d ? -1 : 1).map(l => `${label(l.g)} ${l.d}: ${l.n.map(p2).join(' ')}`).join('\n'); try { await navigator.clipboard.writeText(t); say('Copied. Paste it into your notes as a backup.'); } catch (_) { say('Copying isn’t allowed here. Take a screenshot instead.'); } };
  addEventListener('storage', e => { if (e.key == KEY) { read(); show(); } });
}
