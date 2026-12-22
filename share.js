// Turns one night's saved lines into a picture to share or save. Drawn in this browser; nothing is uploaded.
import { game, label, fmt, hits, night, nights, jackpot, special, money } from './games.js?v=13';
const $ = i => document.getElementById(i), F = '-apple-system,BlinkMacSystemFont,InterV,system-ui,sans-serif'; let file = null, url = '';
const load = src => new Promise(f => { const m = new Image(); m.onload = () => f(m); m.onerror = () => f(null); m.src = src; });

async function draw({ g, d, L, r }) {
  try { await Promise.all([document.fonts.load('700 60px InterV'), document.fonts.load('500 30px InterV')]); } catch (_) {}
  const c = document.createElement('canvas'), x = c.getContext('2d'), W = c.width = 1080, H = c.height = 1350, icon = await load('icon-v4-192.png');
  const best = r ? Math.max(...L.map(l => hits(l.n, r.n).length)) : 0, rows = [...L]; if (r) rows.sort((a, b) => hits(b.n, r.n).length - hits(a.n, r.n).length); const shown = rows.slice(0, r ? 5 : 6);
  const text = (t, px, py, size, w = 500, col = '#f5f5f7', al = 'left', sp = 0) => { x.font = `${w} ${size}px ${F}`; x.fillStyle = col; x.textAlign = al; x.textBaseline = 'alphabetic'; try { x.letterSpacing = sp + 'px'; } catch (_) {} x.fillText(t, px, py); };
  const ball = (n, cx, cy, q, hit, dim) => { const s = x.createRadialGradient(cx - q * .3, cy - q * .45, q * .1, cx, cy, q * 1.05); (hit ? [[0, '#fff3c4'], [.45, '#ffd24d'], [1, '#f0a800']] : [[0, '#fff'], [.5, '#f1f1f4'], [1, '#c3c3cc']]).forEach(p => s.addColorStop(...p)); x.globalAlpha = dim ? .38 : 1; x.fillStyle = s; x.beginPath(); x.arc(cx, cy, q, 0, 7); x.fill(); x.globalAlpha = dim ? .75 : 1; text(n, cx, cy + q * .3, q * .84, 650, '#1d1d1f', 'center', -1); x.globalAlpha = 1; };
  x.fillStyle = '#060607'; x.fillRect(0, 0, W, H); const bg = x.createRadialGradient(540, 120, 40, 540, 200, 1150); bg.addColorStop(0, '#26272c'); bg.addColorStop(1, '#06060700'); x.fillStyle = bg; x.fillRect(0, 0, W, H);
  text(`${label(g)} ${game(g).name}`, 84, 138, 38, 600, '#a1a1a6'); text(fmt(d, { month: 'long', day: 'numeric', year: 'numeric' }), W - 84, 138, 34, 500, '#a1a1a6', 'right');
  const top = r ? `${best} of 6` : L.length == 1 ? 'My line' : 'My lines'; text(top, 78, 286, 128, 700, '#f5f5f7', 'left', -5);
  const j = await jackpot(g), x9 = r ? null : await special(g, d), sub = r ? (best == 6 ? 'All six numbers' : L.length == 1 ? 'matched on my line' : `on the best of my ${L.length} lines`) : x9 ? `Playing for the ${money(x9.p)} ${x9.n}` : j?.w === 0 && d == nights(g, 1)[0] ? `Playing for ${money(j.p)} or more` : `The draw is at 9 PM`; text(sub, 84, 350, 38, 500, '#a1a1a6');
  let y = 440; if (r) { x.fillStyle = '#ffffff12'; x.beginPath(); x.roundRect ? x.roundRect(60, y, W - 120, 176, 44) : x.rect(60, y, W - 120, 176); x.fill(); text('Result', 104, y + 101, 36, 600, '#a1a1a6'); r.n.forEach((n, i) => ball(n, 322 + i * 122, y + 88, 52)); y += 216; }
  const step = Math.min(128, (1170 - y) / shown.length), q = Math.min(52, step * .43), m = r ? 0 : (1170 - y - step * shown.length) / 3.2; shown.forEach((l, k) => { const cy = y + m + step * (k + .5), h = r ? hits(l.n, r.n) : []; if (r) text(`${h.length} of 6`, 104, cy + 13, 36, 650, h.length == best && best ? '#f5f5f7' : '#8e8e93'); l.n.forEach((n, i) => ball(n, r ? 322 + i * 122 : 170 + i * 148, cy, r ? q : Math.min(60, step * .45), h.includes(n), r && !h.includes(n))); });
  if (L.length > shown.length) text(`and ${L.length - shown.length} more`, W / 2, 1206, 32, 500, '#8e8e93', 'center');
  if (icon) { x.save(); x.beginPath(); x.roundRect ? x.roundRect(84, 1228, 68, 68, 16) : x.rect(84, 1228, 68, 68); x.clip(); x.drawImage(icon, 84, 1228, 68, 68); x.restore(); } text('lotto.feynmanstudio.com', 174, 1274, 34, 600); text('Unofficial', W - 84, 1274, 30, 500, '#8e8e93', 'right');
  return new Promise(f => c.toBlob(f, 'image/png'));
}

const can = () => { try { return !!file && navigator.canShare?.({ files: [file] }); } catch (_) { return false; } };
export async function openCard(s) {
  const box = $('card'), img = $('cardimg'); file = null; img.removeAttribute('src'); $('cardsay').textContent = ''; $('cardgo').disabled = $('cardsave').disabled = true; if (!box.open) box.showModal();
  const b = await draw(s); if (!b) { $('cardsay').textContent = 'The picture couldn’t be made. Take a screenshot instead.'; return; }
  file = new File([b], `lotto-${s.g}-${s.d}.png`, { type: 'image/png' }); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); img.src = url;
  img.alt = `${label(s.g)} ${night(s.d)}: ` + s.L.map(l => l.n.join(' ')).join('; '); $('cardgo').hidden = !can(); $('cardgo').disabled = $('cardsave').disabled = false; $('cardsave').className = can() ? 'btn q' : 'btn';
  if (s.r && s.L.some(l => hits(l.n, s.r.n).length == 6)) $('cardsay').textContent = 'You matched all six! Keep this to yourself until you’ve claimed the prize with PCSO.';
}
export function initCard() {
  $('cardgo').onclick = async () => { try { await navigator.share({ files: [file] }); } catch (e) { if (e.name != 'AbortError') $('cardsay').textContent = 'Sharing didn’t work here. Save the picture instead.'; } };
  $('cardsave').onclick = () => { const a = document.createElement('a'); a.href = url; a.download = file.name; a.click(); $('cardsay').textContent = 'Saved to your downloads. On a phone, you can also press and hold the picture.'; };
  $('cardx').onclick = () => $('card').close(); $('card').onclick = e => { if (e.target == $('card')) $('card').close(); };
}
