// The five PCSO games, their real results, and Manila draw nights.
export const GAMES = [ // days: 0 is Sunday. gap: seconds from one ball to the next opening of the tube, timed on PCSO's own recordings of December 18 to 20, 2026
  { id: '642', n: 42, name: 'Lotto', days: [2, 4, 6], gap: 15.7, kind: 'tall' }, { id: '645', n: 45, name: 'Mega Lotto', days: [1, 3, 5], gap: 15.7, kind: 'tall' }, { id: '649', n: 49, name: 'Super Lotto', days: [2, 4, 0], gap: 15.7, kind: 'tall' },
  { id: '655', n: 55, name: 'Grand Lotto', days: [1, 3, 6], gap: 9.8, kind: 'drum' }, { id: '658', n: 58, name: 'Ultra Lotto', days: [2, 5, 0], gap: 9.8, kind: 'drum' }];
export const game = id => GAMES.find(g => g.id == id), label = id => id[0] + '/' + id.slice(1);
const local = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
export const fmt = (iso, o = { month: 'short', day: 'numeric', year: 'numeric' }) => local(iso).toLocaleDateString('en-US', o);
export const p2 = n => String(n).padStart(2, '0'), num = n => n.toLocaleString('en-US'), hits = (a, b) => a.filter(n => b.includes(n));

// draws/<game>.csv holds every result, balls in draw order. tools/update_draws.py adds new ones after each draw.
const cache = {};
export function results(id, fresh) {
  if (fresh || !cache[id]) {
    const p = fetchCsv(id).then(t => t.trim().split('\n').slice(1).map(l => { const [d, ...n] = l.trim().split(','); return { d, n: n.map(Number) }; }));
    if (!cache[id]) { cache[id] = p; p.catch(() => delete cache[id]); } else return p.then(r => { cache[id] = Promise.resolve(r); return r; });
  }
  return cache[id];
}
async function fetchCsv(id) {
  const url = `../draws/${id}.csv?t=${Math.floor(Date.now() / 6e5)}`; // skip copies older than 10 minutes
  for (let i = 0; ; i++) try { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); return await r.text(); } catch (e) { if (i > 1) throw e; await new Promise(f => setTimeout(f, 700)); }
}

// Jackpots, from draws/jackpots.json: { d: draw date, p: pesos, w: winners, or null when the sources don't say }. They belong to the last draw, not the next one.
let pots = null; const potFile = () => fetch(`../draws/jackpots.json?t=${Math.floor(Date.now() / 6e5)}`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
export async function jackpot(id, fresh) { if (!pots || fresh) pots = potFile(); const j = (await pots)[id]; return j && j.p > 0 ? j : null; }
// Jackpots PCSO sets ahead of time, like the Christmas one. Shown for that draw only, and never after it
const specials = () => fetch(`../draws/special.json?t=${Math.floor(Date.now() / 6e5)}`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
export async function special(id, day) { const s = (await specials())[id]; return s && s.d == day && s.p > 0 ? s : null; }
export const money = p => p >= 1e6 ? '₱' + (Math.floor(p / 1e5) / 10).toLocaleString('en-US', { minimumFractionDigits: p < 1e7 ? 1 : 0 }) + ' million' : '₱' + num(Math.floor(p)); // rounds down, so "or more" stays true

export function best(real, o) { let b = -1, w = null; for (const r of real) { const h = hits(o, r.n).length; if (h >= b) { b = h; w = r; } } return [b, w]; }

// Manila time, wherever the visitor is
export const manila = () => { const s = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Manila' }); return { day: s.slice(0, 10), hour: +s.slice(11, 13) }; };
export function nights(id, count) {
  const { day, hour } = manila(), out = [], d = local(day); if (hour >= 21) d.setDate(d.getDate() + 1);
  while (out.length < count) { if (game(id).days.includes(d.getDay())) out.push(`${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`); d.setDate(d.getDate() + 1); }
  return out;
}
export const night = iso => { const t = manila().day; return iso == t ? 'Tonight' : fmt(iso, { weekday: 'short', month: 'short', day: 'numeric' }); };

// Search by date ("Aug 2024") or by numbers ("12 47"). Returns matching positions, oldest first.
export function finder(real, max) {
  const words = real.map(q => fmt(q.d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).toLowerCase().replace(/,/g, '').split(' '));
  return text => { const q = text.toLowerCase().match(/[a-z0-9]+/g) || [], date = q.some(w => /[a-z]/.test(w) || +w > max); return real.map((_, i) => i).filter(i => q.every(w => date ? words[i].some(x => /^\d{1,2}$/.test(w) ? x == +w : x.startsWith(w)) : real[i].n.includes(+w))); };
}

// While the page is open, look for new results after each 9 PM draw. Fires 'news' with the game, and 'clock' when the night changes.
export const drawTime = new EventTarget();
const asked = {}; let clock = '';
async function tick() {
  if (document.hidden) return; const { day, hour } = manila(), c = day + (hour >= 21);
  if (clock && c != clock) drawTime.dispatchEvent(new Event('clock')); clock = c;
  for (const g of GAMES) {
    const d = local(day); if (hour < 21) d.setDate(d.getDate() - 1); let back = 0; while (!g.days.includes(d.getDay())) { d.setDate(d.getDate() - 1); back++; }
    const due = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    try {
      const had = (await results(g.id)).at(-1).d; if (had >= due || Date.now() - (asked[g.id] || 0) < (back ? 36e5 : 24e4)) continue; // every 4 minutes on the night, then hourly
      asked[g.id] = Date.now(); if ((await results(g.id, true)).at(-1).d > had) { await jackpot(g.id, true); drawTime.dispatchEvent(new CustomEvent('news', { detail: g.id })); }
    } catch (_) {}
  }
}
export function watchDraws() { tick(); setInterval(tick, 6e4); document.addEventListener('visibilitychange', tick); }
