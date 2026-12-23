// The Cloudflare side of the site. Pages and past draws come straight from the GitHub files; this adds results found since the last publish.
import { GAMES, findDraw, findJackpot } from './results.js';
const SAFE = { 'Strict-Transport-Security': 'max-age=31536000', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' };
const IDS = Object.keys(GAMES), two = n => String(n).padStart(2, '0'), addDay = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const manila = t => { const x = new Date(t + 288e5).toISOString(); return { day: x.slice(0, 10), hour: +x.slice(11, 13), min: +x.slice(14, 16), text: x.slice(0, 16).replace('T', ' ') }; };
const load = async env => ({ draws: {}, pots: {}, checked: {}, log: [], ...await env.LOTTO.get('state', 'json') });
const file = (env, path) => env.ASSETS.fetch(new Request('https://site/' + path));
const tail = csv => csv.trimEnd().slice(-1400).split('\n').slice(1).map(l => l.trim()).filter(l => /^\d{4}-/.test(l)); // about the last 45 draws
const row = (d, b) => d + ',' + b.map(two).join(',');

function merge(csv, extra = {}) { // add draws the file doesn't have yet. The file wins if both have a date
  const T = tail(csv), first = T[0]?.slice(0, 10), have = new Set(T.map(l => l.slice(0, 10))), add = Object.keys(extra).filter(d => d > first && !have.has(d)); if (!add.length) return csv;
  const body = csv.trimEnd(), at = body.lastIndexOf('\n' + T[0]) + 1; return body.slice(0, at) + [...T, ...add.map(d => row(d, extra[d]))].sort().join('\n') + '\n';
}
const better = (a, b) => !a ? b : !b ? a : a.d != b.d ? (a.d > b.d ? a : b) : a.w == null && b.w != null ? b : a;

export async function run(env, now, get) { // one small job per call
  const S = await load(env), t = manila(now), day = t.hour >= 7 && t.hour < 20; if (t.hour == 21 && t.min < 6) return null; // sources need a few minutes
  const newest = {}, recent = {}, due = [];
  for (const g of IDS) {
    const T = tail(merge(await (await file(env, `draws/${g}.csv`)).text(), S.draws[g])), have = new Set(T.map(l => l.slice(0, 10))); newest[g] = T.at(-1).split(','); recent[g] = new Set(T.slice(-30).map(l => l.split(',').slice(1).sort().join()));
    for (let k = 0; k <= (day ? 14 : 1); k++) { const d = addDay(t.day, -k); if (d <= T[0].slice(0, 10) || have.has(d) || !GAMES[g].days.includes(new Date(d).getUTCDay()) || k == 0 && t.hour < 21) continue; due.push([g, d]); }
  }
  const turn = S.n = (S.n || 0) + 1, note = { at: t.text }; let base = {}; try { base = await (await file(env, 'draws/jackpots.json')).json(); } catch (_) {}
  const pot = g => better(base[g], S.pots[g]), night = t.hour >= 21 || t.hour < 2, open = IDS.filter(g => { const p = pot(g); return p?.d != newest[g][0] ? night || day : p.w == null && day; }), again = day ? IDS.filter(g => S.checked[g] != newest[g][0]) : [];
  // missing results first, then jackpots, then a second look at each new result the next day
  if (due.length && !(day && (open.length || again.length) && turn % 2)) {
    const [g, d] = due[turn % due.length], r = await findDraw(g, d, get); Object.assign(note, { job: `6/${g.slice(1)} ${d}`, state: r.state, seen: r.seen });
    if (r.balls) { if (recent[g].has(r.balls.map(two).sort().join())) note.state = 'same six numbers as a recent draw, not saved'; else { (S.draws[g] ??= {})[d] = r.balls; note.state = 'saved'; } }
  } else if (open.length) {
    const g = open[turn % open.length], [d, ...b] = newest[g], r = await findJackpot(g, d, b.map(Number), get), old = pot(g); Object.assign(note, { job: `6/${g.slice(1)} jackpot ${d}`, state: 'waiting', seen: r.seen });
    if (r.pot) { if (r.pot.w === 0 && (!day || old?.d == d && old.w)) r.pot.w = null; if (old?.d != d || old.w == null && r.pot.w != null) { S.pots[g] = r.pot; note.state = 'saved'; } }
  } else if (again.length) {
    const g = again[turn % again.length], [d, ...b] = newest[g], r = await findDraw(g, d, get), same = r.balls && r.balls.map(two).sort().join() == [...b].sort().join(); Object.assign(note, { job: `6/${g.slice(1)} ${d} second look`, state: !r.balls ? r.state : same ? 'confirmed' : 'DIFFERENT', seen: r.seen }); if (r.balls) { S.checked[g] = d; if (!same && S.draws[g]?.[d]) S.draws[g][d] = r.balls; }
  } else return null;
  for (const g in S.draws) for (const d of Object.keys(S.draws[g]).sort().slice(0, -40)) delete S.draws[g][d];
  S.log = [note, ...S.log].slice(0, 60); await env.LOTTO.put('state', JSON.stringify(S)); return note;
}

const reply = (body, type, extra) => new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'no-cache', ...SAFE, ...extra } });
export default {
  async fetch(req, env) {
    const p = new URL(req.url).pathname, c = p.match(/^\/draws\/(6\d\d)\.csv$/);
    if (req.method != 'GET' && req.method != 'HEAD') return new Response('Not allowed', { status: 405, headers: SAFE });
    if (p == '/' || p == '/next/') return env.ASSETS.fetch(new Request(new URL(p + 'index.html', req.url), req));
    if (c && GAMES[c[1]]) { const [f, S] = await Promise.all([file(env, p.slice(1)), load(env).catch(() => null)]); return reply(S ? merge(await f.text(), S.draws[c[1]]) : f.body, 'text/csv; charset=utf-8'); }
    if (p == '/draws/jackpots.json') { const [f, S] = await Promise.all([file(env, p.slice(1)), load(env).catch(() => null)]), base = await f.json(); if (S) for (const g of IDS) { const b = better(base[g], S.pots[g]); if (b) base[g] = b; } return reply(JSON.stringify(base, null, 1), 'application/json'); }
    if (p == '/status.json') { const S = await load(env); return reply(JSON.stringify({ now: manila(Date.now()).text, added: S.draws, jackpots: S.pots, log: S.log }, null, 1), 'application/json', { 'X-Robots-Tag': 'noindex' }); }
    const r = await env.ASSETS.fetch(req); return r.status == 404 ? new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', ...SAFE } }) : r;
  },
  async scheduled(event, env, ctx) { const n = await run(env, event.scheduledTime); console.log(JSON.stringify(n ?? 'nothing to do')); }
};
