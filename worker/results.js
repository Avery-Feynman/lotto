// Finds PCSO results and jackpots. The same rules as tools/update_draws.py, split into small steps for Cloudflare's free plan.
//  A result needs 2 sources that agree and none that disagree, or at least 3 that agree. A jackpot needs 2 that agree, and so does a winner count.
export const GAMES = { // highest number, draw days (Sunday is 0), then each site's name for the game
  642: { max: 42, days: [2, 4, 6], pcsodraw: 'lotto-642', gma: 'lotto642' },
  645: { max: 45, days: [1, 3, 5], pcsodraw: 'mega-lotto-645', gma: 'megalotto645', lottopcso: '6-45-lotto' },
  649: { max: 49, days: [2, 4, 0], pcsodraw: 'super-lotto-649', gma: 'superlotto649', lottopcso: '6-49-super-lotto' },
  655: { max: 55, days: [1, 3, 6], pcsodraw: 'grand-lotto-655', gma: 'grandlotto655', lottopcso: '6-55-grand-lotto' },
  658: { max: 58, days: [2, 5, 0], pcsodraw: 'ultra-lotto-658', gma: 'ultralotto658', lottopcso: '6-58-ultra-lotto' }
};
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], DAY = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const SIX = '((?:\\d{1,2}[ \\-]+){5}\\d{1,2})\\b', PESO = '([\\d, ]+\\.\\d\\d)';
const when = d => { const [y, m, n] = d.split('-').map(Number); return { y, m, n, dd: d.slice(8), mm: d.slice(5, 7), Mon: MON[m - 1], mon: MON[m - 1].toLowerCase(), wd: DAY[new Date(d + 'T00:00:00Z').getUTCDay()] }; };

function sources(g, d) { // name: [address, pattern that must contain the draw's own date]
  const G = GAMES[g], { y, n, dd, mm, Mon, mon, wd } = when(d), nn = g.slice(1), date = `${Mon} ${n}, ${y}`, name = `6/${nn} [\\w ]{3,14}?`;
  const s = {
    pcsodraw: [`https://www.pcsodraw.com/${G.pcsodraw}/results/${dd}-${mon.slice(0, 3)}-${y}/`, `6/${nn} RESULTS (?:FOR|ON) 0?${n} ${Mon} ${y} \\(\\w+\\) Winning numbers: ${SIX}`],
    gma: [`https://www.gmanetwork.com/news/lotto/results/${G.gma}-${mon}-${dd}-${y}/`, `${date}.{0,300}?Winning Numbers ${SIX}`],
    philnews: [`https://philnews.ph/${y}/${mm}/${dd}/6-${nn}-lotto-result-today-${wd}-${mon}-${n}-${y}`, `${name}Winning Numbers? ${date} ,? ?\\(?\\w+\\)? ${SIX}`]
  };
  if (G.lottopcso) s.lottopcso = [`https://www.lottopcso.com/${G.lottopcso}-results-for-${mon}-${n}-${y}/`, `${name}${date} Winning Combination ${SIX}`];
  return s;
}
function money(g, d, balls) { // name: [address, pattern, which group holds the pesos, which the winners (0 where the site can't be trusted on them)]
  const { y, n, mm, dd, mon } = when(d), nn = g.slice(1), line = balls.map(b => `0?${b}`).join('-'), s = sources(g, d);
  const m = {
    pcsodraw: ['https://www.pcsodraw.com/', `6/${nn}(?: JACKPOT)? \\[(\\d+) win\\] ₱ ?${PESO} : ${mm}/${dd}/${y}`, 2, 1],
    lottopinas: [`https://www.lottopinas.com/${y}/${mm}/pcso-lotto-result-today-${mon}-${n}-${y}.html`, `6/${nn} Winning Combinations?: ?${line} Jackpot Prize: (?:Php|₱) ?${PESO} Winners?: ?(\\d+)`, 1, 2],
    gma: [s.gma[0], `Jackpot Prize P${PESO}`, 1, 0],
    philnews: [s.philnews[0], `${line} Jackpot Prize ₱${PESO}`, 1, 0]
  };
  if (s.lottopcso) m.lottopcso = [s.lottopcso[0], `${line} Jackpot Prize ₱${PESO} Jackpot Winner \\(6 out of 6\\) (\\d+)`, 1, 2];
  return m;
}

const NAMED = { amp: '&', nbsp: ' ', ndash: '–', mdash: '—', quot: '"', lt: '<', gt: '>', peso: '₱' };
export function plain(html) { // page text without tags, scripts or repeated spaces. indexOf, not regex, for the big blocks: it's several times cheaper
  let out = '', i = 0; const low = html.toLowerCase();
  while (i < html.length) {
    let a = low.indexOf('<script', i), b = low.indexOf('<style', i); if (a < 0) a = html.length; if (b < 0) b = html.length; const s = Math.min(a, b); out += html.slice(i, s) + ' '; if (s == html.length) break;
    const end = s == a ? '</script>' : '</style>', e = low.indexOf(end, s); i = e < 0 ? html.length : e + end.length;
  }
  return out.replace(/<[^>]+>/g, ' ').replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (t, x, n, w) => x ? String.fromCodePoint(parseInt(x, 16)) : n ? String.fromCodePoint(+n) : NAMED[w.toLowerCase()] ?? t).replace(/\s+/g, ' ');
}
async function page(url, get) {
  try { const r = await get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (lotto.feynmanstudio.com results check)' }, signal: AbortSignal.timeout(20000) }); if (r.status != 200) { r.body?.cancel?.(); return [r.status, '']; } return [200, plain(await r.text())]; } catch (e) { return [e.name == 'TimeoutError' ? 'too slow' : 'no answer', '']; }
}
const tally = list => { const m = new Map(); for (const v of list) m.set(v, (m.get(v) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };

export async function findDraw(g, d, get = fetch) { // { balls, state: ok | waiting | split, seen }
  const seen = {}, got = {};
  await Promise.all(Object.entries(sources(g, d)).map(async ([name, [url, re]]) => {
    const [code, text] = await page(url, get), hit = text.match(new RegExp(re, 'i')), b = hit ? hit[1].match(/\d+/g).map(Number) : [];
    if (new Set(b).size == 6 && b.length == 6 && b.every(x => x >= 1 && x <= GAMES[g].max)) got[name] = b; seen[name] = got[name] ? b.join(' ') : code == 200 ? 'nothing yet' : String(code);
  }));
  const key = b => [...b].sort((x, y) => x - y).join(), votes = tally(Object.values(got).map(key)); if (!votes.length) return { state: 'waiting', seen };
  const [best, n] = votes[0]; if (n >= 3 || n == 2 && votes.length == 1) return { state: 'ok', seen, balls: tally(Object.values(got).filter(b => key(b) == best).map(b => b.join()))[0][0].split(',').map(Number) };
  return { state: votes.length > 1 ? 'split' : 'waiting', seen };
}
export async function findJackpot(g, d, balls, get = fetch) { // { pot: { d, p, w } or null, seen }
  const seen = {}, pesos = {}, wins = {};
  await Promise.all(Object.entries(money(g, d, balls)).map(async ([name, [url, re, a, w]]) => {
    const [code, text] = await page(url, get), hit = text.match(new RegExp(re, 'i')); if (hit) { pesos[name] = Number(hit[a].replace(/[ ,]/g, '')); if (w) wins[name] = Number(hit[w]); }
    seen[name] = hit ? pesos[name] + (w ? `, ${wins[name]} won` : '') : code == 200 ? 'nothing yet' : String(code);
  }));
  const v = tally(Object.values(pesos)); if (!v.length || v[0][1] < 2 || v[1]?.[1] == v[0][1]) return { pot: null, seen };
  const say = Object.keys(wins).filter(n => pesos[n] == v[0][0]).map(n => wins[n]); return { pot: { d, p: v[0][0], w: say.length > 1 && new Set(say).size == 1 ? say[0] : null }, seen };
}
