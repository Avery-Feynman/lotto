// Reads a PCSO ticket photo. Pure functions only, so the same code runs in the browser and in tests.
// prep() cleans the photo for reading; parse() turns the text that was read into the game, draw dates and lines.

// ---------- cleaning the photo ----------
// The paper's pink or beige pattern is bright in at least one colour, and the printing is dark in all three,
// so keeping the brightest channel of each pixel washes the pattern out and leaves the numbers.
export function bright({ data, width: w, height: h }) {
  const g = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = Math.max(data[j], data[j + 1], data[j + 2]);
  return { g, w, h };
}

// Black where a pixel is clearly darker than the area around it (Bradley's method, with an integral image).
export function binarize({ g, w, h }, win = Math.max(15, Math.round(Math.min(w, h) / 22)), t = 0.18) {
  const I = new Float64Array((w + 1) * (h + 1)), out = new Uint8Array(w * h), r = win >> 1;
  for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), n = (x1 - x0) * (y1 - y0);
      const sum = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0];
      out[y * w + x] = g[y * w + x] * n < sum * (1 - t) ? 0 : 255;
    }
  }
  return { g: out, w, h };
}

// The tilt of the printed rows, in degrees: the angle whose rows of ink line up best.
export function skew({ g, w, h }, max = 25) {
  const f = Math.max(1, Math.round(Math.max(w, h) / 500)), pts = [];
  for (let y = 0; y < h; y += f) for (let x = 0; x < w; x += f) if (!g[y * w + x]) pts.push(x / f, y / f);
  if (pts.length < 50) return 0;
  const H = Math.ceil(Math.hypot(w, h) / f) + 4;
  const score = deg => {
    const a = deg * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), rows = new Float64Array(2 * H);
    for (let i = 0; i < pts.length; i += 2) rows[(pts[i + 1] * c - pts[i] * s + H) | 0]++;
    let v = 0; for (let i = 1; i < rows.length; i++) { const d = rows[i] - rows[i - 1]; v += d * d; } return v;
  };
  let best = 0, top = -1;
  for (let d = -max; d <= max; d += 1) { const v = score(d); if (v > top) { top = v; best = d; } }
  for (let d = best - 1; d <= best + 1; d += 0.1) { const v = score(d); if (v > top) { top = v; best = d; } }
  return Math.round(best * 10) / 10;
}

// Turns the grey picture by -deg degrees, filling the corners with white.
export function rotate({ g, w, h }, deg) {
  if (!deg) return { g, w, h };
  const a = -deg * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), W = Math.ceil(Math.abs(w * c) + Math.abs(h * s)), H = Math.ceil(Math.abs(w * s) + Math.abs(h * c));
  const out = new Uint8Array(W * H).fill(255), cx = w / 2, cy = h / 2, CX = W / 2, CY = H / 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x - CX, dy = y - CY, sx = dx * c + dy * s + cx, sy = -dx * s + dy * c + cy, x0 = Math.floor(sx), y0 = Math.floor(sy);
    if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) continue;
    const u = sx - x0, v = sy - y0, i = y0 * w + x0;
    out[y * W + x] = (g[i] * (1 - u) + g[i + 1] * u) * (1 - v) + (g[i + w] * (1 - u) + g[i + w + 1] * u) * v;
  }
  return { g: out, w: W, h: H };
}

// Grows a small grey picture, so thin strokes survive (the reader likes digits about 40 pixels tall).
export function grow({ g, w, h }, f) {
  if (f <= 1.05) return { g, w, h };
  const W = Math.round(w * f), H = Math.round(h * f), out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) { const sy = Math.min(h - 1.001, (y + .5) / f - .5 < 0 ? 0 : (y + .5) / f - .5), y0 = sy | 0, v = sy - y0;
    for (let x = 0; x < W; x++) { const sx = Math.min(w - 1.001, Math.max(0, (x + .5) / f - .5)), x0 = sx | 0, u = sx - x0, i = y0 * w + x0;
      out[y * W + x] = (g[i] * (1 - u) + g[i + 1] * u) * (1 - v) + (g[i + w] * (1 - u) + g[i + w + 1] * u) * v; } }
  return { g: out, w: W, h: H };
}

// The whole clean-up: pattern out, rows level, then black and white. Returns the picture to read and the tilt it fixed.
export function prep(img, { t = 0.14, size = 2200, mono = true } = {}) {
  const b0 = bright(img), angle = skew(binarize(b0)), b = grow(rotate(b0, angle), size / Math.max(b0.w, b0.h));
  return { ...(mono ? binarize(b, undefined, t) : b), angle };
}

// A grey picture as a PGM file, which the reader accepts as is.
export function pgm({ g, w, h }) {
  const head = new TextEncoder().encode(`P5\n${w} ${h}\n255\n`), out = new Uint8Array(head.length + g.length);
  out.set(head); out.set(g, head.length); return out;
}

// ---------- reading the text ----------
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'], DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
// letters the reader often puts in place of digits on these tickets
const LOOK = { O: '0', o: '0', Q: '0', D: '0', U: '0', I: '1', l: '1', i: '1', '|': '1', '!': '1', j: '1', J: '1', Z: '2', z: '2', S: '5', s: '5', $: '5', B: '8', g: '9', q: '9', G: '6', b: '6', T: '7', A: '4', a: '4', E: '3' };
const digits = t => [...t].map(ch => /\d/.test(ch) ? ch : LOOK[ch] ?? '').join('');
const near = (a, b) => { let d = 0; for (let i = 0; i < 3; i++) if (a[i] != b[i]) d++; return d; };
const month = t => { t = t.toUpperCase().replace(/0/g, 'O').replace(/1/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B'); let best = -1, bd = 2; MON.forEach((m, i) => { const d = near(t, m); if (d < bd) { bd = d; best = i; } }); return best; };

// One printed line of a ticket: a letter from A to J, then 6 to 12 numbers (more than 6 is a system play).
export function lineOf(text, max = 58) {
  const m = text.match(/^(?:\S{1,2}\s+)?\W*([A-Ja-j48])\s*[:;.,'`]\s*(.*)$/) || text.match(/^\W*([A-J])\s+(\S{2}\s.*)$/); if (!m) return null;
  const toks = m[2].replace(/\b(LP|QP|L\.P|Q\.P)\b.*$/i, '').trim().split(/\s+/).filter(Boolean), n = [];
  for (const t of toks) {
    const d = digits(t); if (d.length == 2) n.push(+d); else if (d.length == 4 && t.length >= 4) n.push(+d.slice(0, 2), +d.slice(2)); else if (d.length == 3 && t.length >= 3) { const a = +d.slice(0, 2), b = +d.slice(1); n.push(a >= 1 && a <= max ? a : b); } else if (d.length == 1 && t.length <= 2) n.push(NaN); else if (!d.length) break;
    if (n.length >= 12) break;
  }
  if (n.length < 5) return null;
  const label = { 4: 'A', 8: 'B' }[m[1]] || m[1].toUpperCase();
  return { label, n, ok: n.length >= 6 && n.every(x => x >= 1 && x <= max) && new Set(n).size == n.length };
}

// Dates printed as "THU 01-Jan-26". The weekday sets them apart from the time of purchase, which has none.
export function datesOf(text) {
  const out = [], re = /([A-Z]{3})\s*[.,]?\s*(\S{1,2})\s*[-~=_.]\s*([A-Za-z0-9]{3})\s*[-~=_.]\s*(\S{2})/gi;
  for (const m of text.matchAll(re)) {
    const wd = DAYS.findIndex(d => near(m[1].toUpperCase(), d) <= 1), dd = +digits(m[2]), mo = month(m[3]), yy = +digits(m[4]);
    if (wd < 0 || mo < 0 || !(dd >= 1 && dd <= 31) || isNaN(yy) || digits(m[4]).length != 2) continue;
    const iso = `20${String(yy).padStart(2, '0')}-${String(mo + 1).padStart(2, '0')}-${String(dd).padStart(2, '0')}`, t = new Date(iso + 'T00:00:00Z');
    if (isNaN(t) || t.toISOString().slice(0, 10) != iso) continue;
    out.push({ iso, weekday: wd, sure: t.getUTCDay() == wd });
  }
  return out;
}

const NAMES = [['658', /ULTRA|6\s*[/l1|]\s*58/i], ['655', /GRAND|6\s*[/l1|]\s*55/i], ['649', /SUPER|6\s*[/l1|]\s*49/i], ['645', /MEGA|6\s*[/l1|]\s*45/i], ['642', /6\s*[/l1|]\s*42/i]];
// Draw nights, Sunday first, so a date can tell the game apart when the logo can't be read.
const NIGHTS = { 642: [2, 4, 6], 645: [1, 3, 5], 649: [0, 2, 4], 655: [1, 3, 6], 658: [0, 2, 5] }, SIZE = { 642: 42, 645: 45, 649: 49, 655: 55, 658: 58 };

// Picks the game from the logo text, the draw weekday and the highest number on the ticket.
export function guessGame(text, lines, dates) {
  const named = NAMES.find(([, re]) => re.test(text))?.[0], top = Math.max(0, ...lines.flatMap(l => l.n.filter(x => x <= 58)));
  const fits = id => top <= SIZE[id] && (!dates.length || dates.every(d => NIGHTS[id].includes(d.weekday)));
  if (named && fits(named)) return named;
  const ok = Object.keys(SIZE).filter(fits); return ok.length ? ok.sort((a, b) => SIZE[a] - SIZE[b])[0] : named || null;
}

// Everything at once, from the reader's lines of text. A row that needed a second, digits-only look can be passed in better.
export function parse(text, better = {}, today) {
  const rows = text.split('\n').map(s => s.trim()).filter(Boolean), lines = [], seen = new Set();
  rows.forEach((r, i) => { const l = lineOf(better[i] ?? r); if (l && !seen.has(l.label)) { seen.add(l.label); lines.push({ ...l, row: i }); } });
  const near = d => !today || Math.abs(Date.parse(d.iso) - Date.parse(today)) < 400 * 864e5; // a ticket is good for a year
  const dates = datesOf(text).filter(d => (d.sure || !lines.length) && near(d)), uniq = [...new Map(dates.map(d => [d.iso, d])).values()].sort((a, b) => a.iso < b.iso ? -1 : 1);
  const game = guessGame(text, lines, uniq);
  return { game, dates: uniq.map(d => d.iso), lines };
}

// ---------- prizes ----------
const C = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return Math.round(r); };
// From February 1, 2026: matching 3 pays a fixed amount; the 4 and 5 amounts are pools that all of that draw's winners share.
export const PRIZES = { 642: { 3: 20, 4: 1e6, 5: 1.1e6 }, 645: { 3: 30, 4: 1.1e6, 5: 1.2e6 }, 649: { 3: 50, 4: 1.2e6, 5: 1.3e6 }, 655: { 3: 60, 4: 1.3e6, 5: 1.4e6 }, 658: { 3: 100, 4: 1.4e6, 5: 1.5e6 } };
export const NEW_PRIZES = '2026-02-01';
// How many winning plays of each size a line holds. A normal line is one play; a system line of k numbers is every 6 of them.
export function wins(line, draw) {
  const k = line.length, m = line.filter(x => draw.includes(x)).length, out = {};
  for (let j = 3; j <= 6; j++) { const c = C(m, j) * C(k - m, 6 - j); if (c) out[j] = c; }
  return { m, out, plays: C(k, 6) };
}

// ---------- several looks, then a vote ----------
// Each look cleans the photo a little differently. Where they disagree on a number, the most common answer wins and the number is marked for checking.
export const LOOKS = [{ t: 0.14 }, { mono: false }, { t: 0.08 }];
export function merge(reads, max = 58) {
  const by = {};
  for (const r of reads) for (const l of r.lines) (by[l.label] ??= []).push(l.n);
  const lines = Object.keys(by).sort().map(label => {
    const c = by[label], valid = a => a.filter(x => x >= 1 && x <= max).length;
    // six numbers unless at least two looks found more (a system play of 7 to 12)
    const counts = c.map(a => Math.min(12, Math.max(6, valid(a)))), big = mode(counts.filter(k => k > 6)), len = big && counts.filter(k => k == big).length >= 2 ? big : 6;
    const n = [], unsure = [];
    for (let i = 0; i < len; i++) {
      // a 0 read as 6, 8 or 9 makes a number too big for the game: 61 on a 6/42 ticket was 01
      const raw = c.map(a => a[i]), fixed = raw.map(x => x > max && [6, 8, 9].includes(x / 10 | 0) && x % 10 ? x % 10 : x);
      const v = fixed.filter(x => x >= 1 && x <= max), top = mode(v), k = v.filter(x => x == top).length, guessed = raw.some((x, j) => x != fixed[j] && fixed[j] == top);
      n.push(top ?? null); unsure.push(top == null || guessed || k < 2 || k <= v.length - k);
    }
    // a number twice on one line is a misread: keep the first and mark the other
    n.forEach((x, i) => { if (x != null && n.indexOf(x) < i) { n[i] = null; unsure[i] = true; } });
    return { label, n, unsure, seen: c.length };
  });
  const dates = {}; for (const r of reads) for (const d of r.dates) dates[d] = (dates[d] || 0) + 1;
  const games = reads.map(r => r.game).filter(Boolean);
  return { game: mode(games) ?? null, dates: Object.keys(dates).sort(), lines };
}
function mode(a) { const c = new Map(); let best, top = 0; for (const x of a) { const k = (c.get(x) || 0) + 1; c.set(x, k); if (k > top) { top = k; best = x; } } return best; }
const done = m => m.lines.length && m.lines.every(l => l.n.every(x => x != null) && !l.unsure.some(Boolean)) && m.dates.length && m.game;

// The whole read. recognize(image bytes) gives back the reader's text; step(i, n) reports progress.
export async function readTicket(img, recognize, step = () => {}, today) {
  const reads = []; let angle = 0;
  for (let i = 0; i < LOOKS.length; i++) {
    step(i, LOOKS.length); const p = prep(img, LOOKS[i]); angle = p.angle;
    const text = await recognize(pgm(p)), r = parse(text, {}, today); r.text = text; reads.push(r);
    if (i >= 1 && done(merge(reads, SIZE[merge(reads).game] || 58))) break;
  }
  const first = merge(reads), out = merge(reads, SIZE[first.game] || 58);
  return { ...out, angle, looks: reads.length, text: reads.map(r => r.text) };
}
export { SIZE, NIGHTS };
