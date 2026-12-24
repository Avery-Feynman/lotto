// Shared by the verify checks. Opens a site the way a visitor would, on a throwaway profile.
// Usage: node verify.cjs live | node verify.cjs local [folder]. Prints only failures; add --all to see every check
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.csv': 'text/csv', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
function playwright() {
  for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(os.tmpdir(), 'pw/node_modules/playwright')]) try { return require(p); } catch {}
  console.log('SETUP playwright is missing. Run: npm i --prefix ' + path.join(os.tmpdir(), 'pw') + ' playwright && npx --prefix ' + path.join(os.tmpdir(), 'pw') + ' playwright install chromium'); process.exit(2);
}
function serve(root) {
  root = path.resolve(root);
  const s = http.createServer((q, r) => {
    let f = decodeURIComponent(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; f = path.join(root, path.normalize(f));
    if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  return new Promise(ok => s.listen(0, '127.0.0.1', () => ok({ url: `http://localhost:${s.address().port}/`, close: () => s.close() })));
}
// ignore: requests that may fail in local mode, such as audio that only lives on Cloudflare
exports.run = async ({ live, root, pages = [''], ignoreLocal = null, data, flow }) => {
  const mode = process.argv[2] === 'local' ? 'local' : 'live', server = mode === 'local' ? await serve((process.argv[3] || '--').startsWith('--') ? root : process.argv[3]) : null, base = server ? server.url : live;
  let fails = 0, passes = 0; const ok = (name, good, why = '') => { good ? passes++ : fails++; if (!good || process.argv.includes('--all')) console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${good || !why ? '' : ': ' + why}`); return !!good; };
  const shots = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-')), proxy = process.env.HTTPS_PROXY && mode === 'live' ? { proxy: { server: process.env.HTTPS_PROXY } } : {};
  console.log(`Checking ${mode}: ${base}`);
  const browser = await playwright().chromium.launch({ ...proxy, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const open = async (page, w, h) => {
    const c = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 800, serviceWorkers: 'block', timezoneId: 'Asia/Manila' }), p = await c.newPage(), errors = [];
    p.setDefaultTimeout(15000);
    await c.route(/cloudflareinsights\.com/, r => r.abort()); // never count a check as a visitor
    p.on('pageerror', e => errors.push(e.message.slice(0, 200)));
    p.on('response', r => { const u = r.url(); if (r.status() >= 400 && !(mode === 'local' && ignoreLocal && ignoreLocal.test(u))) errors.push(`${r.status()} ${u}`); });
    await p.goto(base + page, { waitUntil: 'load', timeout: 45000 }); await p.waitForTimeout(2500);
    return { p, c, errors };
  };
  try {
    for (const page of pages) for (const [size, w, h] of [['small phone', 320, 568], ['phone', 390, 844], ['desktop', 1280, 800]]) {
      const label = `${page || 'home'} on ${size}`;
      try {
        const { p, c, errors } = await open(page, w, h);
        const m = await p.evaluate(w => ({ over: Math.max(document.documentElement.scrollWidth, innerWidth) - w, text: document.body.innerText.trim().length, cut: [...document.querySelectorAll('button,a[href],input,select,textarea,h1,h2')].filter(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (r.width < 8 || r.height < 8 || s.visibility === 'hidden' || (r.right <= w + 2 && r.left >= -2)) return false; for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowX) && x.scrollWidth > x.clientWidth + 1 && x.getBoundingClientRect().right <= w + 2) return false; return true; }).map(e => (e.getAttribute('aria-label') || e.innerText || e.tagName).slice(0, 30)).slice(0, 5), broken: [...document.images].filter(i => i.getAttribute('src') && i.complete && !i.naturalWidth).map(i => i.getAttribute("src")) }), w);
        ok(`${label}: has content`, m.text > 200, `only ${m.text} characters`); ok(`${label}: nothing is cut off at the sides`, !m.cut.length, m.cut.join(', ')); ok(`${label}: no sideways scroll`, m.over <= 1, `${m.over}px too wide`);
        ok(`${label}: pictures load`, !m.broken.length, m.broken.join(', ')); ok(`${label}: no errors`, !errors.length, [...new Set(errors)].join(' | '));
        await p.screenshot({ path: path.join(shots, `${(page || 'home').replace(/\W/g, '-')}-${size.replace(' ', '-')}.png`) }); await c.close();
      } catch (e) { ok(`${label}: opens`, false, e.message.split('\n')[0]); }
    }
    if (data) try { await data({ base, ok, mode }); } catch (e) { ok('data checks finished', false, e.message.split('\n')[0]); }
    if (flow) try { const { p, c, errors } = await open('', 390, 844); try { await flow({ p, ok, mode, base }); } finally { await p.screenshot({ path: path.join(shots, 'after-use.png') }); } ok('no errors while using it', !errors.length, [...new Set(errors)].join(' | ')); await c.close(); } catch (e) { ok('using the app', false, e.message.split('\n')[0]); }
  } finally { await browser.close(); if (server) server.close(); }
  console.log(`${passes} passed, ${fails} failed. Screenshots: ${shots}`); process.exitCode = fails ? 1 : 0;
};
