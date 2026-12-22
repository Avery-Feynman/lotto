// All sound is made here, no audio files. Off until the visitor turns it on.
//  Blower: filtered noise that follows the air speed. Clicks: one per real ball hit, louder when it's harder. Chime: one note per drawn ball.
let ac = null, out, air, tone, rumble, bank = [], on = false, last = 0, quiet = 0;
const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]; // C major pentatonic, ending an octave up

function build() {
  ac = new (window.AudioContext || window.webkitAudioContext)(); const sr = ac.sampleRate;
  const lim = ac.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 8; lim.attack.value = .002; lim.release.value = .12; out = ac.createGain(); out.gain.value = 0; out.connect(lim).connect(ac.destination);
  // four seconds of noise with its ends blended, so the loop has no seam
  const n = sr * 4, f = sr / 4 | 0, raw = Float32Array.from({ length: n + f }, () => Math.random() * 2 - 1), b = ac.createBuffer(1, n, sr), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = i < f ? raw[i] * Math.sqrt(i / f) + raw[n + i] * Math.sqrt(1 - i / f) : raw[i];
  const src = ac.createBufferSource(); src.buffer = b; src.loop = true; const src2 = ac.createBufferSource(); src2.buffer = b; src2.loop = true; src2.playbackRate.value = .63;
  tone = ac.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 300; tone.Q.value = .4; const cut = ac.createBiquadFilter(); cut.type = 'highpass'; cut.frequency.value = 90;
  air = ac.createGain(); air.gain.value = 0; src.connect(tone).connect(cut).connect(air).connect(out);
  const low = ac.createBiquadFilter(); low.type = 'bandpass'; low.frequency.value = 130; low.Q.value = 1.6; rumble = ac.createGain(); rumble.gain.value = 0; src2.connect(low).connect(rumble).connect(out); src.start(); src2.start();
  // a hollow plastic ball rings for a few thousandths of a second. Five slightly different balls
  bank = [0, 1, 2, 3, 4].map(k => { const m = sr * .045 | 0, q = ac.createBuffer(1, m, sr), a = q.getChannelData(0), s = .92 + k * .045, P = [[1250 * s, .5, 260], [3150 * s, .55, 420], [5600 * s, .34, 620], [8300 * s, .15, 900]]; for (let i = 0; i < m; i++) { const t = i / sr; let v = 0; for (const [h, g, c] of P) v += g * Math.sin(6.2832 * h * t) * Math.exp(-c * t); a[i] = (v + (Math.random() * 2 - 1) * .35 * Math.exp(-2600 * t)) * Math.min(1, t * 9000); } return q; });
}
export const isOn = () => on;
export async function setSound(v) {
  on = v; if (v && !ac) build(); if (!ac) return; if (v) { clearTimeout(quiet); await ac.resume(); }
  out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(v ? 1 : 0, ac.currentTime, .06); if (!v) quiet = setTimeout(() => ac.suspend(), 400);
}
// the page calls this when the machine leaves the screen or the tab is hidden
export function hush(v) { if (!ac || !on) return; clearTimeout(quiet); if (v) { out.gain.setTargetAtTime(0, ac.currentTime, .15); quiet = setTimeout(() => ac.suspend(), 700); } else ac.resume().then(() => out.gain.setTargetAtTime(1, ac.currentTime, .15)); }
export function blower(speed) { // m/s at the vent
  if (!on || !ac) return; const s = Math.min(1.3, speed / 27), t = ac.currentTime; air.gain.setTargetAtTime(.15 * s * s, t, .12); rumble.gain.setTargetAtTime(.42 * s * s, t, .12); tone.frequency.setTargetAtTime(220 + 900 * s, t, .12);
}
export function knocks(list) { // [speed, sideways position, wall?] for every hit since the last frame
  if (!on || !ac || !list.length) return; const t = ac.currentTime, L = []; for (let i = 0; i < list.length; i += 3) L.push(i); L.sort((a, b) => list[b] - list[a]);
  for (const i of L.slice(0, t - last < .03 ? 2 : 4)) {
    const v = Math.min(1, list[i] / 5), s = ac.createBufferSource(), g = ac.createGain(); s.buffer = bank[Math.random() * 5 | 0]; s.playbackRate.value = (list[i + 2] ? .84 : 1) * (.95 + Math.random() * .1); g.gain.value = .85 * v * Math.sqrt(v);
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-.7, Math.min(.7, list[i + 1] * 3)); s.connect(g).connect(p).connect(out); } else s.connect(g).connect(out); s.start(t + Math.random() * .014);
  } last = t;
}
export function chime(k) {
  if (!on || !ac) return; const t = ac.currentTime + .05, play = (f, at, vol) => { for (const [m, g, d] of [[1, 1, 1.5], [2, .28, .9], [3.01, .1, .5]]) { const o = ac.createOscillator(), a = ac.createGain(); o.frequency.value = f * m; a.gain.setValueAtTime(0, at); a.gain.linearRampToValueAtTime(vol * g, at + .008); a.gain.exponentialRampToValueAtTime(.0001, at + d); o.connect(a).connect(out); o.start(at); o.stop(at + d + .05); } };
  play(NOTES[Math.min(5, k)], t, .28); if (k >= 5) { play(NOTES[2], t + .16, .13); play(NOTES[3], t + .3, .13); play(NOTES[5] * 1.5, t + .46, .1); }
}
