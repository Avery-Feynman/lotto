// The physics, version 3. SI units, 1 ms steps. Runs on the page and inside workers, so it must stay self-contained.
//  Balls: 40 mm, 2.8 g hollow spheres that bounce, grip and spin.
//  Air: a jet that spreads as it rises and carries a fixed push. Every ball it lifts uses some of that push up, and knocks the jet sideways.
//  Machines: 'drum' (round, 6/55 and 6/58), 'tall' (tall diamond, 6/42 to 6/49), and 'classic', our first diamond, kept for the recorded match.
//  In the first two, balls leave through a tube that hangs down inside, so the mouth is in the middle of the chamber.
function Engine(N = 58, kind = 'drum') {
 const R = .02, M = 8, PL = [], E = .94, MU = .25, MASS = .0028, L = 24, W0 = .085;
 // lo, mid, hi: heights of the floor, widest part and top. mouth: where balls are caught. pipe: outer radius of the hanging tube
 const G = { classic: { lo: -.24, hi: .24, mouth: .24, pipe: 0 }, tall: { lo: -.23, hi: .56, mouth: .1, pipe: .03, bell: .052 }, drum: { lo: -.315, hi: .315, mouth: .1, pipe: .03, bell: .03, ball: .315 } }[kind];
 const LO = G.lo, HI = G.hi, DH = (HI - LO) / L, SIDES = kind == 'tall' ? 6 : 8, C8 = Math.cos(Math.PI / SIDES), SR = G.ball ? G.ball - R : 0;
 const prof = kind == 'tall' ? [[-.23, .064], [-.008, .262], [.008, .262], [.56, .062]] : [[-.24, .07], [-.03, .25], [.03, .25], [.24, .07]]; // height, corner radius
 // room for a ball's centre at height y
 const wide = y => { if (SR) return Math.sqrt(Math.max(.0004, SR * SR - y * y)); let k = 0; while (k < 2 && y > prof[k + 1][0]) k++; const [a, b] = [prof[k], prof[k + 1]], u = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))); return Math.max(.02, (a[1] + (b[1] - a[1]) * u) * C8 - R * .7); };
 if (!SR) for (let k = 0; k < 3; k++) for (let i = 0; i < SIDES; i++) { const a = (i + .5) * 2 * Math.PI / SIDES, [y0, r0] = prof[k], [y1, r1] = prof[k + 1], dy = y1 - y0, dr = (r1 - r0) * C8, q = Math.hypot(dy, dr), nr = dy / q, ny = -dr / q; PL.push([nr * Math.cos(a), ny, nr * Math.sin(a), nr * r0 * C8 + ny * y0]); }
 PL.push([0, -1, 0, -LO], [0, 1, 0, HI]);
 const PIPE = [[0, 0, G.bell, 0], [G.bell, 0, G.pipe, .07], [G.pipe, .07, G.pipe, HI - G.mouth]];
 const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 const LOCK=[1219,-521,-1346,-873,279,98,-760,51,636,1061,-211,-1867,1244,1095,-1160,1034,374,445,1478,-1503,-458,477,1828,-560,-994,-1705,-1855,-920,-764,-1904,-113,-991,-124,1248,-1085,949,1861,1922,-1592,1201,1060,641,-1624,-13,1809,-1516,898,185,-1613,-241,-537,-482,1470,265,-123,1958,1530,-525]; // weights of the machine that matched Aug 11, 2024, in 0.0001 g from 2.8 g
 return class Sim {
  constructor(c) {
   const r = rng(c.seed), rw = rng(c.set * 99991), F = () => new Float64Array(N);
   Object.assign(this, { kind, c, x: F(), y: F(), z: F(), vx: F(), vy: F(), vz: F(), wx: F(), wy: F(), wz: F(), m: F(), k: F(), live: new Uint8Array(N).fill(1), out: [], t: 0, open: c.mix, n: 0, knocks: [] });
   this.rho = c.hpa * 100 / (287.05 * 297); this.V = Math.sqrt(2 * c.dp / this.rho);
   const g = 2 * R + .0015; let n = 0, yy = LO + R + .002; // stack the balls in layers
   while (n < N) { const ap = SR ? Math.sqrt(Math.max(0, SR * SR - yy * yy)) : Math.min(.205, wide(yy - R) - R * .3), q = Math.trunc(ap / g); for (let a = -q; a <= q && n < N; a++) for (let b = -q; b <= q && n < N; b++) { if (Math.hypot(a * g, b * g) > ap + 1e-9) continue; this.x[n] = a * g; this.z[n] = b * g; this.y[n] = yy; n++; } yy += g; }
   for (let i = 0; i < N; i++) { this.x[i] += (r() - .5) * 4e-4; this.y[i] += (r() - .5) * 4e-4; this.z[i] += (r() - .5) * 4e-4; this.m[i] = MASS + c.spread * 1e-3 * (c.set == 7 ? (LOCK[i] || 0) / 2000 : 2 * rw() - 1); this.k[i] = .5 * this.rho * .47 * Math.PI * R * R / this.m[i]; }
   this.x[0] += c.nudge || 0; this.md = [];
   for (let j = 0; j < M; j++) { const a = r() * 6.283185, cc = r() * 2 - 1, q = Math.sqrt(1 - cc * cc), km = 12 + 30 * r(), kx = q * Math.cos(a), kz = q * Math.sin(a), b = r() * 6.283185; let e0 = Math.cos(b), e1 = Math.sin(b), e2 = r() * 2 - 1; const d = e0 * kx + e1 * cc + e2 * kz; e0 -= d * kx; e1 -= d * cc; e2 -= d * kz; const q2 = Math.hypot(e0, e1, e2); this.md.push([km * kx, km * cc, km * kz, e0 / q2, e1 / q2, e2 / q2, 8 + 40 * r(), r() * 6.283185]); }
   const f = () => new Float64Array(L); Object.assign(this, { uc: f(), jx: f(), jz: f(), fx: f(), fy: f(), fz: f() });
  }
  air() { // follow the jet up the chamber: its push falls by whatever the balls in each layer took
   const { uc, jx, jz, fx, fy, fz, rho } = this, v = this.V * Math.min(1, this.t / .4), full = v * v * Math.PI * W0 * W0 / 2; let push = full, px = 0, pz = 0, cx = 0, cz = 0;
   for (let l = 0; l < L; l++) {
    const w = W0 + .08 * (l + .5) * DH, lag = Math.min(1, 1e-3 * (4 + uc[l]) / (.03 + l * DH));
    uc[l] += lag * (Math.sqrt(push / (Math.PI * w * w / 2)) - uc[l]); jx[l] += lag * (cx - jx[l]); jz[l] += lag * (cz - jz[l]);
    push = Math.max(.04 * full, push - fy[l] / rho); px -= fx[l] / rho; pz -= fz[l] / rho;
    const lim = q => Math.max(-.45, Math.min(.45, q / (push + 1e-9))); cx = Math.max(-.1, Math.min(.1, cx + lim(px) * DH)); cz = Math.max(-.1, Math.min(.1, cz + lim(pz) * DH));
    fx[l] = fy[l] = fz[l] = 0;
   }
  }
  // one bounce: normal bounce E, then grip up to the friction limit, which trades sliding for spin (hollow ball, I = 2/3 m R^2)
  hit(i, j, a, b, e, im, jm) {
   const { vx, vy, vz, wx, wy, wz } = this, two = j >= 0;
   let rx = -vx[i], ry = -vy[i], rz = -vz[i], sx = wx[i], sy = wy[i], sz = wz[i]; if (two) { rx += vx[j]; ry += vy[j]; rz += vz[j]; sx += wx[j]; sy += wy[j]; sz += wz[j]; }
   const vn = rx * a + ry * b + rz * e; if (vn >= 0) return;
   const S = im + jm, J = -(1 + (vn < -.05 ? E : 0)) * vn / S;
   const tx = rx - vn * a - R * (sy * e - sz * b), ty = ry - vn * b - R * (sz * a - sx * e), tz = rz - vn * e - R * (sx * b - sy * a), vt = Math.sqrt(tx * tx + ty * ty + tz * tz);
   let gx = 0, gy = 0, gz = 0; if (vt > 1e-9) { const G = Math.min(MU * J, vt / (2.5 * S)) / vt; gx = -G * tx; gy = -G * ty; gz = -G * tz; }
   const qx = J * a + gx, qy = J * b + gy, qz = J * e + gz, s = 1.5 / R, ox = -s * (b * gz - e * gy), oy = -s * (e * gx - a * gz), oz = -s * (a * gy - b * gx);
   vx[i] -= im * qx; vy[i] -= im * qy; vz[i] -= im * qz; wx[i] += im * ox; wy[i] += im * oy; wz[i] += im * oz;
   if (two) { vx[j] += jm * qx; vy[j] += jm * qy; vz[j] += jm * qz; wx[j] += jm * ox; wy[j] += jm * oy; wz[j] += jm * oz; }
   if (vn < -.6 && this.knocks.length < 24) this.knocks.push(-vn, this.x[i], two ? 0 : 1);
  }
  step() {
   const { x, y, z, vx, vy, vz, wx, wy, wz, m, k, live, c, md, uc, jx, jz, fx, fy, fz } = this, dt = 1e-3, op = this.t >= this.open, T = this.t + c.t0 / 1000; let cap = -1;
   this.air();
   for (let i = 0; i < N; i++) {
    if (!live[i]) continue; const X = x[i], Y = y[i], Z = z[i], h = Y - LO, l = Math.max(0, Math.min(L - 1, h / DH | 0)), w = W0 + .08 * h, U = uc[l];
    const dx = X - jx[l], dz = Z - jz[l], g = Math.exp(-(dx * dx + dz * dz) / (w * w)), r = Math.sqrt(X * X + Z * Z) + 1e-9, wall = wide(Y) + .01, past = G.pipe && Y > G.mouth ? Math.exp((G.mouth - Y) / .12) : 1; // the tube breaks up the jet above its mouth
    const back = .8 * U * w * w / (wall * wall) * Math.min(1, h / .15), ur = .3 * U * Math.sin(Math.PI * Y / (2 * (Y > 0 ? HI : -LO))) * Math.min(1, r / .1), tb = .16 * U;
    let ux = ur * X / r, uy = U * g * past - back, uz = ur * Z / r; for (const q of md) { const s = tb * Math.sin(q[0] * X + q[1] * Y + q[2] * Z + q[6] * T + q[7]); ux += s * q[3]; uy += s * q[4]; uz += s * q[5]; }
    if (op) { const dy = G.mouth - Y, d2 = X * X + dy * dy + Z * Z, d = Math.sqrt(d2) + 1e-9, q = 9 * Math.exp(-d2 / .0036); ux -= q * X / d; uy += q * dy / d; uz -= q * Z / d; }
    const a = ux - vx[i], b = uy - vy[i], e = uz - vz[i], sp = Math.sqrt(a * a + b * b + e * e), q = k[i] * sp;
    // curve from spin: lift coefficient S / (2S + 1), with S = spin speed at the surface / air speed
    const sx = wx[i], sy = wy[i], sz = wz[i], W = Math.sqrt(sx * sx + sy * sy + sz * sz), lift = -k[i] / .47 * R * sp / (2 * R * W + sp + 1e-9);
    const ax = q * a + lift * (sy * e - sz * b), av = q * b + lift * (sz * a - sx * e), az = q * e + lift * (sx * b - sy * a);
    if (g > .02) { const s = g * m[i]; fx[l] += s * ax; fy[l] += s * Math.max(0, av); fz[l] += s * az; }
    vx[i] += dt * ax; vy[i] += dt * (av - 9.81); vz[i] += dt * az; x[i] += dt * vx[i]; y[i] += dt * vy[i]; z[i] += dt * vz[i]; wx[i] *= .9998; wy[i] *= .9998; wz[i] *= .9998;
   }
   for (let i = 0; i < N - 1; i++) {
    if (!live[i]) continue;
    for (let j = i + 1; j < N; j++) {
     if (!live[j]) continue; let a = x[j] - x[i], b = y[j] - y[i], e = z[j] - z[i]; const d2 = a * a + b * b + e * e; if (d2 >= 4 * R * R) continue;
     const d = Math.sqrt(d2) + 1e-12; a /= d; b /= d; e /= d; const S = m[i] + m[j], p = 2 * R - d, pi = p * m[j] / S, pj = p * m[i] / S; x[i] -= a * pi; y[i] -= b * pi; z[i] -= e * pi; x[j] += a * pj; y[j] += b * pj; z[j] += e * pj;
     this.hit(i, j, a, b, e, 1 / m[i], 1 / m[j]);
    }
   }
   for (let i = 0; i < N; i++) {
    if (!live[i]) continue; if (op && cap < 0 && y[i] > G.mouth - R - .012 && y[i] < G.mouth + .01 && x[i] * x[i] + z[i] * z[i] < .0009) { cap = i; continue; }
    for (const p of PL) { const q = x[i] * p[0] + y[i] * p[1] + z[i] * p[2] + R - p[3]; if (q > 0) { x[i] -= q * p[0]; y[i] -= q * p[1]; z[i] -= q * p[2]; this.hit(i, -1, p[0], p[1], p[2], 1 / m[i], 0); } }
    if (SR) { const d = Math.sqrt(x[i] * x[i] + y[i] * y[i] + z[i] * z[i]); if (d > SR) { const a = x[i] / d, b = y[i] / d, e = z[i] / d, q = d - SR; x[i] -= q * a; y[i] -= q * b; z[i] -= q * e; this.hit(i, -1, a, b, e, 1 / m[i], 0); } }
    if (G.pipe && y[i] > G.mouth - R) { // the hanging tube: nearest point on it, side or closed mouth
     const d = Math.sqrt(x[i] * x[i] + z[i] * z[i]) + 1e-12, h = y[i] - G.mouth; let pr = 0, py = 0, q = 9; // work in the (distance from axis, height) plane: closed mouth, flared end, straight tube
     for (const [r0, h0, r1, h1] of PIPE) { const ex = r1 - r0, ey = h1 - h0, u = Math.max(0, Math.min(1, ((d - r0) * ex + (h - h0) * ey) / (ex * ex + ey * ey))), ux = r0 + ex * u, uy = h0 + ey * u, w = Math.hypot(d - ux, h - uy); if (w < q) { q = w; pr = ux; py = uy; } }
     let a = x[i] / d * (pr - d), b = py - h, e = z[i] / d * (pr - d);
     if (q < 1e-9) { x[i] += (G.pipe + R) * x[i] / d; z[i] += (G.pipe + R) * z[i] / d; } else if (q < R) { a /= q; b /= q; e /= q; x[i] -= a * (R - q); y[i] -= b * (R - q); z[i] -= e * (R - q); this.hit(i, -1, a, b, e, 1 / m[i], 0); }
    }
   }
   if (cap >= 0) { live[cap] = 0; this.out.push(cap + 1); this.last = { i: cap, t: this.t }; this.open = this.t + (c.gap ?? 1); } this.t += dt;
  }
  get done() { return this.out.length > 5 || this.t > 150; }
 };
}
