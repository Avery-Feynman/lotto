// Check a ticket: read a photo of a PCSO ticket on this device, let the visitor fix what was read, then compare with the draw.
// The photo never leaves the phone. The reader (tesseract.js, in ocr/) loads the first time it's needed and is kept for next time.
import { GAMES, game, label, fmt, p2, results, manila, nights, night, jackpot, money, num } from './games.js?v=16';
import { readTicket, wins, PRIZES, NEW_PRIZES, NIGHTS } from './scan.js?v=16';
import { saveLines } from './lines.js?v=16';
const $ = i => document.getElementById(i), V = '?v=16';
let g = '642', day = '', lines = [], seen = [], reader = null, busy = false, photo = '';

// ---------- the reader ----------
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
async function ready(say) {
  if (reader) return reader;
  reader = (async () => {
    if (!window.Tesseract) await script('ocr/tesseract.min.js' + V);
    const base = new URL('ocr/', location.href).href;
    const w = await Tesseract.createWorker('eng', 1, { workerPath: base + 'worker.min.js' + V, corePath: base, langPath: base.slice(0, -1), gzip: true, workerBlobURL: false,
      logger: m => { if (/loading|initializ/.test(m.status) && m.progress < 1) say('Getting the reader ready. This happens once and takes a few seconds.'); } });
    await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
    return w;
  })();
  reader.catch(() => { reader = null; });
  return reader;
}
// The photo as pixels, at most 2,000 pixels across, the right way up.
async function pixels() {
  const src = await new Promise((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => no(new Error('photo')); m.src = photo; }); // drawing an <img> keeps the phone's rotation
  const W = src.naturalWidth, H = src.naturalHeight, s = Math.min(1, 2000 / Math.max(W, H)), c = document.createElement('canvas'); c.width = Math.round(W * s); c.height = Math.round(H * s);
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, c.width, c.height); return x.getImageData(0, 0, c.width, c.height);
}

async function scan(file) {
  if (busy || !file) return; busy = true; if (photo) URL.revokeObjectURL(photo); photo = URL.createObjectURL(file);
  $('ckpic').src = $('ckpic2').src = photo; show('work'); const say = t => { $('ckstep').textContent = t; };
  say('Opening your photo…'); $('ckbar').style.setProperty('--p', '4%');
  try {
    const img = await pixels(), w = await ready(say);
    const r = await readTicket(img, async bytes => (await w.recognize(bytes)).data.text, (i, n) => { say(i ? `Looking again to be sure (${i + 1} of ${n})…` : 'Reading your numbers…'); $('ckbar').style.setProperty('--p', 10 + 85 * i / n + '%'); }, manila().day);
    $('ckbar').style.setProperty('--p', '100%');
    if (!r.lines.length) { show('start'); $('cksay').textContent = 'I couldn’t find any lines on that photo. Try again closer, flat and in good light, with the numbers filling most of the picture. Or type them in.'; return; }
    g = r.game && game(r.game) ? r.game : guess(r.lines); lines = r.lines.map(l => ({ n: l.n.map(x => x ?? ''), q: l.unsure })); seen = r.dates;
    day = pickDay(); const left = r.lines.reduce((s, l) => s + l.unsure.filter(Boolean).length, 0);
    $('ckread').textContent = `Read ${lines.length} line${lines.length == 1 ? '' : 's'}` + (seen.length ? ` for ${seen.map(d => fmt(d)).join(', ')}` : '') + '. ' + (left ? `Check the ${left} number${left == 1 ? '' : 's'} marked in yellow against your ticket.` : 'Check them against your ticket, then see the result below.');
    form(); show('form'); $('cksaid').textContent = '';
  } catch (e) {
    console.warn(e); show('start'); $('cksay').textContent = navigator.onLine ? 'The reader didn’t start on this browser. You can still type your numbers in.' : 'The reader needs a connection the first time. You can type your numbers in instead.';
  } finally { busy = false; }
}
const guess = L => { const top = Math.max(0, ...L.flatMap(l => l.n.filter(Boolean))); return GAMES.find(x => x.n >= top)?.id || '658'; };
function pickDay() {
  const mine = seen.filter(d => NIGHTS[g].includes(new Date(d + 'T00:00:00Z').getUTCDay()));
  return mine[0] || seen[0] || '';
}

// ---------- the form ----------
const show = s => { for (const k of ['start', 'work', 'form']) $('ck' + k).hidden = k != s; if (s != 'start') $('cksay').textContent = ''; };
async function dates() {
  const R = await results(g).catch(() => []), past = R.slice(-160).reverse().map(r => r.d), soon = nights(g, 3), all = [...new Set([...seen, ...soon, ...past])].filter(Boolean);
  if (day && !all.includes(day)) all.unshift(day); if (!day) day = R.at(-1)?.d || soon[0];
  const tag = d => (seen.includes(d) ? ' · on your ticket' : '') + (soon.includes(d) ? ' · not drawn yet' : '');
  $('ckday').innerHTML = all.sort((a, b) => a < b ? 1 : -1).map(d => `<option value="${d}">${fmt(d, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}${tag(d)}</option>`).join('');
  $('ckday').value = day;
}
function form() {
  $('ckgame').value = g; const picked = dates();
  $('cklines').innerHTML = lines.map((l, i) => `<div class="ckl" data-i="${i}"><b>${'ABCDEFGHIJ'[i]}</b><span>${l.n.map((x, j) => `<input value="${x === '' ? '' : p2(x)}" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Line ${'ABCDEFGHIJ'[i]}, number ${j + 1}"${l.q[j] ? ' class="q"' : ''} data-j="${j}">`).join('')}</span><button class="x" aria-label="Remove line ${'ABCDEFGHIJ'[i]}">×</button></div>`).join('');
  $('ckadd').hidden = lines.length >= 10; picked.then(out); // the draw date is settled first
}
const max = () => game(g).n;
function bad(l) {
  const n = l.n.map(x => x === '' ? NaN : +x), set = new Set(n);
  if (n.some(isNaN)) return 'has an empty box'; if (n.some(x => x < 1 || x > max())) return `has a number above ${max()}`; if (set.size != n.length) return 'has the same number twice'; return '';
}

// ---------- the result ----------
const pool = p => p >= 1e6 ? `₱${(p / 1e6).toLocaleString('en-US', { maximumFractionDigits: 1 })} million` : '₱' + num(p);
async function out() {
  const box = $('ckout'), G = g, D = day, L = lines.map((l, i) => ({ label: 'ABCDEFGHIJ'[i], n: l.n.map(Number), why: bad(l) }));
  if (!L.length) { box.innerHTML = ''; return; }
  const R = await results(G).catch(() => null); if (G != g || D != day) return;
  const r = R?.find(x => x.d == D), t = manila(), later = !r && (!R || D > R.at(-1).d), tonight = D == t.day && t.hour >= 21;
  const fixes = L.filter(l => l.why);
  let head = '', sub = '', rows = '';
  if (!r) {
    head = later ? (tonight ? 'Waiting for tonight’s result' : `Drawn ${night(D).replace('Tonight', 'tonight')} at 9 PM`) : 'No result on file for that night';
    sub = later ? 'Save these lines and they’ll be checked for you when the result comes in.' : `${label(G)} draws on ${NIGHTS[G].map(d => ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'][d]).join(', ').replace(/, ([^,]*)$/, ' and $1')}. Check the game and the date.`;
    rows = L.map(l => `<div class="line"><b class="lb">${l.label}</b><span class="balls">${l.n.map(x => `<i class="on">${isNaN(x) ? '' : x}</i>`).join('')}</span></div>`).join('');
  } else {
    const newer = D >= NEW_PRIZES, P = PRIZES[G], j = await jackpot(G), pot = j && j.d == D ? j : null;
    let cash = 0, shares = [], top = 0, wonAny = false;
    rows = L.map(l => {
      if (l.why) return `<div class="line"><b class="lb">${l.label}</b><span class="balls">${l.n.map(x => `<i class="on">${isNaN(x) ? '' : x}</i>`).join('')}</span><span class="got soft">Fix it</span></div>`;
      const w = wins(l.n, r.n); top = Math.max(top, w.m); const parts = [];
      for (const k of [6, 5, 4, 3]) if (w.out[k]) {
        wonAny = true; const c = w.out[k], x = c > 1 ? `${c} × ` : '';
        if (k == 6) parts.push(`${x}jackpot`), shares.push(pot ? `the ${money(pot.p)} jackpot${pot.w > 1 ? `, shared by ${pot.w} winners` : ''}` : 'the jackpot');
        else if (k == 3 && newer) { cash += c * P[3]; parts.push(`${x}₱${P[3]}`); }
        else if (newer) { parts.push(`${x}${k}-number prize`); shares.push(`${c > 1 ? c + ' shares' : 'a share'} of the ${pool(P[k])} ${k}-number pool`); }
        else parts.push(`${x}${k}-number prize`);
      }
      const what = w.plays > 1 ? `${w.m} of ${l.n.length}` : `${w.m} of 6`;
      return `<div class="line${parts.length ? ' win' : ''}"><b class="lb">${l.label}</b><span class="balls">${l.n.map(x => `<i class="on${r.n.includes(x) ? ' hit' : ''}">${x}</i>`).join('')}</span><span class="got">${parts.length ? parts.join(' + ') : what}</span></div>`;
    }).join('');
    const won = r.n.map(x => `<i class="on">${x}</i>`).join('');
    rows = `<div class="won"><span>Result</span><span class="balls">${won}</span></div>` + rows;
    if (fixes.length && !wonAny) { head = 'Fix the marked line first'; sub = ''; }
    else if (!wonAny) { head = 'No prize this time'; sub = `Your best line matched ${top} of 6. ${['None of the numbers came up.', 'Matching 3 is the smallest prize.', 'One more number would have won.'][Math.min(2, Math.max(0, top))]}`; }
    else {
      const bits = []; if (cash) bits.push('₱' + num(cash)); bits.push(...shares);
      head = shares.some(s => s.includes('jackpot')) ? 'You hit the jackpot!' : cash && !shares.length ? `You won ₱${num(cash)}` : 'You won!';
      const big = shares.some(s => s.includes('jackpot'));
      sub = newer ? `That’s ${bits.join(', plus ')}. ` + (shares.some(s => s.includes('pool')) ? 'PCSO splits each pool among everyone who matched and posts the exact amount after the draw. ' : '') : 'PCSO paid different amounts before February 1, 2026, so ask an outlet or PCSO what this ticket pays. ';
      sub += big ? 'Jackpots are claimed at the PCSO main office, with 20% tax taken off.' : shares.length ? 'If it’s ₱10,000 or less, any lotto outlet pays it. Bigger prizes are paid at a PCSO branch, with 20% tax taken off.' : 'Any lotto outlet pays it.';
      if (big) sub = 'Check your ticket at a lotto outlet or PCSO right away, sign the back, and keep it somewhere safe. Keep this to yourself until you’ve claimed it. ' + sub;
    }
  }
  if (fixes.length) sub = fixes.map(l => `Line ${l.label} ${l.why}.`).join(' ') + (sub ? ' ' + sub : '');
  box.innerHTML = `<h3>${head}</h3>${sub ? `<p class="soft">${sub}</p>` : ''}${rows}<p class="fine">Always check your ticket with PCSO or an outlet. This page is unofficial.</p>`;
  const six = [...new Set(L.filter(l => !l.why && l.n.length == 6).map(l => [...l.n].sort((a, b) => a - b).join()))];
  $('cksave').hidden = !six.length; $('cksave').textContent = six.length == 1 ? 'Save this line to Your lines' : `Save ${six.length} lines to Your lines`;
}

export function initCheck() {
  $('ckgame').innerHTML = GAMES.map(x => `<option value="${x.id}">${label(x.id)} ${x.name}</option>`).join('');
  for (const id of ['ckcam', 'ckfile']) $(id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; scan(f); };
  $('cktype').onclick = () => { seen = []; day = ''; lines = [{ n: Array(6).fill(''), q: [] }]; $('ckread').textContent = 'Type the numbers from your ticket, then pick the game and the draw date.'; $('ckpic2').removeAttribute('src'); form(); show('form'); $('cksaid').textContent = ''; $('cklines').querySelector('input')?.focus(); };
  $('ckgame').onchange = () => { g = $('ckgame').value; day = pickDay(); form(); };
  $('ckday').onchange = () => { day = $('ckday').value; out(); };
  $('cklines').addEventListener('input', e => {
    const t = e.target; if (t.tagName != 'INPUT') return; t.value = t.value.replace(/\D/g, '').slice(0, 2); t.classList.remove('q');
    const i = +t.closest('.ckl').dataset.i, j = +t.dataset.j; lines[i].n[j] = t.value === '' ? '' : +t.value; lines[i].q[j] = false;
    if (t.value.length == 2) { const nx = t.nextElementSibling || t.closest('.ckl').nextElementSibling?.querySelector('input'); nx?.focus(); nx?.select?.(); }
    out();
  });
  $('cklines').addEventListener('click', e => { const b = e.target.closest('button.x'); if (!b) return; lines.splice(+b.closest('.ckl').dataset.i, 1); form(); });
  $('ckadd').onclick = () => { lines.push({ n: Array(6).fill(''), q: [] }); form(); $('cklines').lastElementChild.querySelector('input').focus(); };
  $('ckagain').onclick = () => { show('start'); $('ckout').innerHTML = ''; $('check').scrollIntoView({ block: 'start' }); };
  $('cksave').onclick = () => {
    const six = lines.filter(l => !bad(l) && l.n.length == 6).map(l => l.n.map(Number)), n = saveLines(g, day, six);
    $('cksaid').textContent = n < 0 ? 'This browser won’t keep them after you close the page.' : n ? `Saved ${n == 1 ? 'the line' : n + ' lines'} to Your lines.` : 'Those lines are already in Your lines.';
  };
  // a photo dropped or pasted onto the page also works
  addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (f) { scan(f); $('check').scrollIntoView({ block: 'start' }); } });
  const z = $('ckstart'); z.addEventListener('dragover', e => { e.preventDefault(); z.classList.add('drop'); }); z.addEventListener('dragleave', () => z.classList.remove('drop'));
  z.addEventListener('drop', e => { e.preventDefault(); z.classList.remove('drop'); const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/')); scan(f); });
}
