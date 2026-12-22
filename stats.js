// The number lab's math. Every function takes real draws and says what pure luck would give, so the two can be compared.
// draws: arrays of six numbers in the order they were drawn, oldest first. n: highest number in the game.
export const C = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; };
const gln = z => { const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, .001208650973866179, -.000005395239384953]; let y = z, t = z + 5.5; t -= (z + .5) * Math.log(t); let s = 1.000000000190015; for (const q of c) s += q / ++y; return -t + Math.log(2.5066282746310005 * s / z); };
export function chiP(x, df) { // chance of a chi-square at least this big
  if (x <= 0 || df <= 0) return 1; const a = df / 2; x /= 2; const g = Math.exp(-x + a * Math.log(x) - gln(a));
  if (x < a + 1) { let s = 1 / a, t = s; for (let k = 1; k < 900; k++) { t *= x / (a + k); s += t; if (t < s * 1e-12) break; } return Math.max(0, 1 - s * g); }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d; for (let i = 1; i < 900; i++) { const an = -i * (i - a); b += 2; d = 1 / (an * d + b); c = b + an / c; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-12) break; } return Math.min(1, g * h);
}
const poisTail = (k, m) => { let t = Math.exp(-m), s = 0; for (let i = 0; i < k; i++) { s += t; t *= m / (i + 1); } return Math.max(0, 1 - s); }; // P(X >= k)
const anyOf = (p, m) => p <= 0 ? 0 : 1 - Math.exp(m * Math.log1p(-Math.min(p, 1 - 1e-15))); // chance that at least one of m does it
const sorted = d => [...d].sort((a, b) => a - b), range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
// goodness of fit, pooling thin cells into a neighbour
function fit(obs, exp) { let o = 0, e = 0, x = 0, cells = 0, lo = 0, le = 0; const L = []; for (let i = 0; i < obs.length; i++) { o += obs[i]; e += exp[i]; if (e >= 5) { L.push([o, e]); o = e = 0; } } if (e > 0 && L.length) { L.at(-1)[0] += o; L.at(-1)[1] += e; } for (const [a, b] of L) { x += (a - b) ** 2 / b; cells++; } return chiP(x, cells - 1); }

export function counts(draws, n) { const c = Array(n + 1).fill(0); for (const d of draws) for (const x of d) c[x]++; return c; }
export function balance(draws, n) { // are all numbers drawn equally often? Six different balls per draw need the (n-1)/(n-6) correction
  const c = counts(draws, n), e = draws.length * 6 / n; let x = 0; for (let i = 1; i <= n; i++) x += (c[i] - e) ** 2 / e; return { c, e, sd: Math.sqrt(e * (1 - 6 / n)), p: chiP(x * (n - 1) / (n - 6), n - 1) };
}
export function heat(rows, n) { // rows: [{d:'2026-..', n:[..]}] -> z-score per number and year
  const years = [...new Set(rows.map(r => r.d.slice(0, 4)))], out = years.map(y => { const L = rows.filter(r => r.d.startsWith(y)).map(r => r.n), b = balance(L, n); return { y, draws: L.length, c: b.c, e: b.e, z: b.c.map((v, i) => i ? (v - b.e) / b.sd : 0) }; });
  let hot = { z: -9 }, cold = { z: 9 }, m = 0; for (const o of out) for (let i = 1; i <= n; i++) { m++; if (o.z[i] > hot.z) hot = { z: o.z[i], i, o }; if (o.z[i] < cold.z) cold = { z: o.z[i], i, o }; }
  let x = 0, df = 0; for (const o of out) { for (let i = 1; i <= n; i++) x += (o.c[i] - o.e) ** 2 / o.e * (n - 1) / (n - 6); df += n - 1; } return { years: out, hot, cold, p: chiP(x, df) };
}
export function gaps(draws, n) {
  const last = Array(n + 1).fill(-1), sum = Array(n + 1).fill(0), k = Array(n + 1).fill(0), max = Array(n + 1).fill(0), hist = []; let total = 0;
  draws.forEach((d, t) => d.forEach(x => { if (last[x] >= 0) { const g = t - last[x]; sum[x] += g; k[x]++; if (g > max[x]) max[x] = g; hist[g] = (hist[g] || 0) + 1; total++; } last[x] = t; }));
  const now = last.map(v => v < 0 ? draws.length : draws.length - 1 - v), top = Math.max(...now.slice(1)), q = 1 - 6 / n; return { now, avg: sum.map((s, i) => k[i] ? s / k[i] : null), max, expect: n / 6, top, p: anyOf(q ** top, n) };
}
export function groups(draws, n) { // pairs and triplets drawn together
  const P = new Map(), T = new Map(); for (const d of draws) { const s = sorted(d); for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) { const k = s[a] * 60 + s[b]; P.set(k, (P.get(k) || 0) + 1); for (let c = b + 1; c < 6; c++) { const j = k * 60 + s[c]; T.set(j, (T.get(j) || 0) + 1); } } }
  const top = (M, f) => [...M].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => ({ n: f(k), v })), N = draws.length, ep = N * 30 / (n * (n - 1)), et = N * 120 / (n * (n - 1) * (n - 2));
  const pairs = top(P, k => [k / 60 | 0, k % 60]), trips = top(T, k => [k / 3600 | 0, (k / 60 | 0) % 60, k % 60]), usual = (m, e) => { let k = 0; while (anyOf(poisTail(k + 1, e), m) > .5) k++; return k; };
  return { pairs, trips, ep, et, up: usual(C(n, 2), ep), ut: usual(C(n, 3), et), p: Math.min(1, 2 * Math.min(anyOf(poisTail(pairs[0].v, ep), C(n, 2)), anyOf(poisTail(trips[0].v, et), C(n, 3)))) };
}
export function rolling(draws, n, x, w = 100) { const hit = draws.map(d => d.includes(x) ? 1 : 0), out = []; let s = 0; hit.forEach((h, i) => { s += h; if (i >= w) s -= hit[i - w]; if (i >= w - 1) out.push(s); }); const e = w * 6 / n, sd = Math.sqrt(e * (1 - 6 / n)); return { out, e, lo: Math.max(0, e - 2 * sd), hi: e + 2 * sd, w, outside: out.filter(v => v < e - 2 * sd || v > e + 2 * sd).length / (out.length || 1) }; }
const memo = {};
export function sumOdds(n) { // exact chance of every possible total
  if (memo[n]) return memo[n]; const S = 6 * n, w = Array.from({ length: 7 }, () => new Float64Array(S + 1)); w[0][0] = 1; for (let x = 1; x <= n; x++) for (let k = 6; k > 0; k--) for (let s = S; s >= x; s--) w[k][s] += w[k - 1][s - x]; const t = C(n, 6); return memo[n] = [...w[6]].map(v => v / t);
}
export function sums(draws, n, width = 15) { const odds = sumOdds(n), s = draws.map(d => d.reduce((a, b) => a + b)), lo = Math.floor(21 / width) * width, bins = []; for (let a = lo; a <= 6 * n - 15; a += width) { const o = s.filter(v => v >= a && v < a + width).length; let e = 0; for (let v = a; v < a + width; v++) e += odds[v] || 0; bins.push({ a, b: a + width - 1, o, e: e * draws.length }); } return { bins, mean: s.reduce((a, b) => a + b, 0) / s.length, expect: 3 * (n + 1), p: fit(bins.map(b => b.o), bins.map(b => b.e)) }; }
export function neighbours(draws, n) { // how many next-door pairs, like 14 and 15
  const o = Array(6).fill(0); let run = 0, where = null; draws.forEach((d, t) => { const s = sorted(d); let k = 0, r = 1; for (let i = 1; i < 6; i++) if (s[i] == s[i - 1] + 1) { k++; r++; if (r >= run) { run = r; where = { t, n: s.slice(i - r + 1, i + 1) }; } } else r = 1; o[k]++; });
  const e = o.map((_, k) => draws.length * C(5, 5 - k) * C(n - 5, 6 - k) / C(n, 6)); return { o, e, run, where, p: fit(o, e) };
}
export function repeats(draws, n) { const o = Array(7).fill(0); for (let t = 1; t < draws.length; t++) o[draws[t].filter(x => draws[t - 1].includes(x)).length]++; const N = draws.length - 1, e = o.map((_, k) => N * C(6, k) * C(n - 6, 6 - k) / C(n, 6)); return { o, e, p: fit(o, e) }; }
export function decades(draws, n) { const c = counts(draws, n), G = []; for (let a = 0; a <= n; a += 10) { const lo = Math.max(1, a), hi = Math.min(n, a + 9), m = hi - lo + 1; if (m < 1) continue; const e = draws.length * 6 * m / n, o = range(lo, hi).reduce((s, i) => s + c[i], 0); G.push({ lo, hi, o, e, sd: Math.sqrt(draws.length * 6 * (m / n) * (1 - m / n) * (n - 6) / (n - 1)) }); } let x = 0; for (const g of G) x += (g.o - g.e) ** 2 / g.e; return { G, p: chiP(x * (n - 1) / (n - 6), G.length - 1) }; }
export function positions(draws, n) { // average number at each of the six picks. Later picks lean slightly on earlier ones
  const m = range(0, 5).map(i => draws.reduce((s, d) => s + d[i], 0) / draws.length), e = (n + 1) / 2, v = (n * n - 1) / 12, se = Math.sqrt(v / draws.length), rho = -1 / (n - 1); let a = 0; const z = m.map(x => (x - e) / se), S = z.reduce((x, y) => x + y, 0);
  a = (z.reduce((x, y) => x + y * y, 0) - S * S * rho / (1 + 5 * rho)) / (1 - rho); return { m, e, se, p: chiP(a, 6) };
}
export function entropy(draws, n) { const b = balance(draws, n), N = draws.length * 6; let h = 0; for (let i = 1; i <= n; i++) if (b.c[i]) h -= b.c[i] / N * Math.log2(b.c[i] / N); const max = Math.log2(n), lose = (n - 6) / (2 * N * Math.LN2), sd = lose * Math.sqrt(2 / (n - 1)); return { h, max, expect: max - lose, lo: max - lose - 2 * sd, hi: Math.min(max, max - lose + 2 * sd), p: b.p }; }
export function echoes(draws, n, L = 20) { // does a draw remember the one k draws ago?
  const e = 36 / n, v = 6 * (6 / n) * (1 - 6 / n) * (n - 6) / (n - 1), r = []; let x = 0; for (let k = 1; k <= L && k < draws.length - 5; k++) { let s = 0; for (let t = k; t < draws.length; t++) for (const y of draws[t]) if (draws[t - k].includes(y)) s++; const N = draws.length - k, z = (s / N - e) / Math.sqrt(v / N); r.push({ k, m: s / N, se: Math.sqrt(v / N), z }); x += z * z; } return { r, e, p: chiP(x, r.length) };
}
export function shifts(draws, n) { // CUSUM: does any number's rate change partway through?
  const T = draws.length, q = 6 / n, s = Math.sqrt(T * q * (1 - q)); let best = { D: -1 }; for (let x = 1; x <= n; x++) { let c = 0; const S = draws.map(d => c += d.includes(x) ? 1 : 0); let D = 0, at = 0; S.forEach((v, t) => { const g = Math.abs(v - (t + 1) / T * c) / s; if (g > D) { D = g; at = t; } }); if (D > best.D) best = { D, at, x, path: S.map((v, t) => (v - (t + 1) / T * c) / s), before: S[at] / (at + 1), after: (c - S[at]) / Math.max(1, T - at - 1) }; }
  let k = 0; for (let j = 1; j < 60; j++) k += 2 * (j % 2 ? 1 : -1) * Math.exp(-2 * j * j * best.D * best.D); let line = .5; const tail = d => { let a = 0; for (let j = 1; j < 60; j++) a += 2 * (j % 2 ? 1 : -1) * Math.exp(-2 * j * j * d * d); return Math.min(1, Math.max(0, a)); }; while (anyOf(tail(line), n) > .05) line += .005; return { ...best, line, p: anyOf(Math.min(1, Math.max(0, k)), n) };
}
export function replay(draws, n) { // would betting on past favourites, or on overdue numbers, have beaten chance?
  const c = Array(n + 1).fill(0), last = Array(n + 1).fill(-1), from = Math.floor(draws.length / 3), nums = range(1, n); let hot = 0, due = 0, m = 0;
  draws.forEach((d, t) => { if (t >= from) { const A = [...nums].sort((a, b) => c[b] - c[a] || last[b] - last[a]).slice(0, 6), B = [...nums].sort((a, b) => last[a] - last[b]).slice(0, 6); for (const x of d) { hot += A.includes(x); due += B.includes(x); } m++; } for (const x of d) { c[x]++; last[x] = t; } });
  const e = 36 / n, se = Math.sqrt(6 * (6 / n) * (1 - 6 / n) * (n - 6) / (n - 1) / m); return { hot: hot / m, due: due / m, e, se, m };
}
