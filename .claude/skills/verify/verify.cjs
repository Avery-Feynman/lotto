const path = require('path'), curl = require('util').promisify(require('child_process').execFile);
// Same days as games.js. 0 is Sunday
const GAMES = { 642: [2, 4, 6], 645: [1, 3, 5], 649: [2, 4, 0], 655: [1, 3, 6], 658: [2, 5, 0] };
const day = 864e5, iso = t => new Date(t).toISOString().slice(0, 10);
function easter(y) { const a = y % 19, b = y / 100 | 0, c = y % 100, h = (19 * a + b - (b >> 2) - ((b - ((b + 8) / 25 | 0) + 1) / 3 | 0) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - c % 4) % 7, m = (a + 11 * h + 22 * l) / 451 | 0, n = h + l - 7 * m + 114; return Date.UTC(y, (n / 31 | 0) - 1, n % 31 + 1); }
// PCSO usually has no draw on Christmas, New Year, and Holy Thursday to Easter Sunday, so a gap there is fine
const mayBeOff = t => { const d = iso(t), e = easter(+d.slice(0, 4)); return /-(12-25|01-01)$/.test(d) || (t >= e - 3 * day && t <= e); };
const get = async url => (await curl('curl', ['-fsSL', '-m', '40', url], { maxBuffer: 1 << 26 })).stdout;

require('./kit.cjs').run({
  live: 'https://lotto.feynmanstudio.com/', root: path.join(__dirname, '../../..'), pages: ['', 'lab.html'],
  data: async ({ base, ok }) => {
    const yesterday = Date.parse(new Date(Date.now() + 8 * 36e5 - day).toISOString().slice(0, 10)), pots = JSON.parse(await get(base + 'draws/jackpots.json'));
    for (const [id, days] of Object.entries(GAMES)) {
      const top = +String(id).slice(1), rows = (await get(`${base}draws/${id}.csv`)).trim().split(/\r?\n/).slice(1).map(l => l.split(',')), bad = [], have = new Set(); let before = '';
      for (const [d, ...n] of rows) {
        const v = n.map(Number);
        if (!/^\d{4}-\d\d-\d\d$/.test(d) || v.length !== 6 || new Set(v).size !== 6 || v.some(x => !Number.isInteger(x) || x < 1 || x > top)) bad.push(`${d} bad numbers`);
        if (have.has(d)) bad.push(`${d} twice`); else if (d < before) bad.push(`${d} out of order`); have.add(d); before = d;
      }
      ok(`6/${top}: ${rows.length} draws are valid`, rows.length > 1000 && !bad.length, bad.slice(0, 5).join(', ') || 'too few draws');
      const gone = []; for (let t = yesterday - 60 * day; t <= yesterday; t += day) if (days.includes(new Date(t).getUTCDay()) && !mayBeOff(t) && !have.has(iso(t))) gone.push(iso(t));
      ok(`6/${top}: no draw missing in the last 60 days`, !gone.length, gone.join(', '));
      const p = pots[id]; ok(`6/${top}: jackpot belongs to the last draw`, p && p.p > 0 && p.d === before, p ? `jackpot is for ${p.d}, last draw is ${before}` : 'no jackpot');
    }
  },
  flow: async ({ p, ok }) => {
    const games = p.locator('#games button'); ok('five games to choose from', await games.count() === 5);
    for (let i = 0; i < await games.count(); i++) { await games.nth(i).click(); await p.waitForTimeout(400); }
    ok('past draws are listed', await p.locator('#hist li').count() > 0);
    await p.click('#quick'); await p.waitForTimeout(300); ok('Random picks six numbers', await p.locator('#grid [aria-pressed=true]').count() === 6); await p.click('#clear');
    await p.fill('#typed', '1 2 3 4 5 6'); await p.click('#addtyped'); await p.waitForTimeout(500);
    const saved = async () => (await p.innerText('#mine')).match(/\b0?1\D+0?2\D+0?3\D+0?4\D+0?5\D+0?6\b/); ok('a typed line is saved', await saved());
    await p.fill('#typed', '1 2 3 4 5 99'); await p.click('#addtyped'); await p.waitForTimeout(400); ok('a number that is too high is refused', !/\b99\b/.test(await p.innerText('#mine')));
    await p.reload(); await p.waitForTimeout(2500); ok('the line is still there after a reload', await saved());
    await p.click('#fast'); await p.click('#new'); let balls = ''; for (let i = 0; i < 90 && (balls.match(/\d+/g) || []).length < 6; i++) { await p.waitForTimeout(1000); balls = await p.innerText('#tray'); }
    const n = (balls.match(/\d+/g) || []).map(Number); ok('the machine draws six different balls', n.length === 6 && new Set(n).size === 6 && n.every(x => x >= 1 && x <= 58), `got ${n.join(' ') || 'nothing'} in 90 seconds`);
  },
});
