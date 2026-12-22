// The five PCSO games, their real results, and Manila draw nights.
export const GAMES = [ // days: 0 is Sunday
  { id: '642', n: 42, name: 'Lotto', days: [2, 4, 6] }, { id: '645', n: 45, name: 'Mega Lotto', days: [1, 3, 5] }, { id: '649', n: 49, name: 'Super Lotto', days: [2, 4, 0] },
  { id: '655', n: 55, name: 'Grand Lotto', days: [1, 3, 6] }, { id: '658', n: 58, name: 'Ultra Lotto', days: [2, 5, 0] }];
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
  const url = `draws/${id}.csv?t=${Math.floor(Date.now() / 6e5)}`; // skip copies older than 10 minutes
  for (let i = 0; ; i++) try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); return await r.text(); } catch (e) { if (i > 1) throw e; await new Promise(f => setTimeout(f, 700)); }
}
export function best(real, o) { let b = -1, w = null; for (const r of real) { const h = hits(o, r.n).length; if (h >= b) { b = h; w = r; } } return [b, w]; }

// Manila time, wherever the visitor is
export const manila = () => { const s = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Manila' }); return { day: s.slice(0, 10), hour: +s.slice(11, 13) }; };
export function nights(id, count) {
  const { day, hour } = manila(), out = [], d = local(day); if (hour >= 21) d.setDate(d.getDate() + 1);
  while (out.length < count) { if (game(id).days.includes(d.getDay())) out.push(`${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`); d.setDate(d.getDate() + 1); }
  return out;
}
export const night = iso => { const t = manila().day; return iso == t ? 'Tonight' : fmt(iso, { weekday: 'short', month: 'short', day: 'numeric' }); };
