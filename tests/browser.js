/**
 * Opens the real page in a real browser and joins it to the real database, see cloud.js.
 * Needs Playwright with Chromium.
 */
'use strict';
const need = name => { try { return require(name); } catch (e) { return null; } };
const playwright = need('playwright') || need('playwright-core') || need('@playwright/test');

const fs = require('fs'), path = require('path'), { joined } = require('../tools/build.js');
const APP = 'https://kingdom.example', DATA = 'https://test.supabase.co', PUBLIC = path.join(__dirname, '..', 'public');
/** The page as Vercel serves it: the files in public/ with the headers from vercel.json, so a header that blocks something is noticed here. */
const HEADERS = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8')).headers[0].headers.map(h => [h.key.toLowerCase(), h.value.replace(/[A-Za-z0-9]+\.supabase\.co/g, 'test.supabase.co')]));
const KIND = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.bin': 'application/octet-stream', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const SIZES = { phone: 'iPhone 15', small: 'iPhone SE', big: 'iPhone 15 Pro Max', tablet: 'iPad (gen 7)', wide: 'iPad Pro 11 landscape' };
/** A window on a MacBook: a mouse and a keyboard, no touch. */
const WINDOWS = { mac: { width: 1440, height: 790 }, macbig: { width: 1728, height: 1000 }, macsmall: { width: 1000, height: 700 } };

/** As much at once, and as much patience, as this machine can carry. The free ones of GitHub are slow, whatever number of cores they say. */
const SLOW = !!process.env.CI || require('os').availableParallelism() < 4, PLACES = SLOW ? 2 : 4, PATIENCE = SLOW ? 30000 : 8000;
let browser = null;
/** a promise, so tests that start together share one */
const launch = () => (browser = browser || playwright.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }));
/**
 * g: one person and their data (see cloud.js). Options:
 *   size    phone, small, big, tablet, wide, mac, macbig, macsmall
 *   login   false: nobody has signed in on this device yet
 *   motion  leave animations on
 *   scale   pixels per point, for a picture
 *   wait    milliseconds each answer takes
 *   init    extra script that runs before the page, for example to take something away
 *   view    plain: the simple page, world: the living 3D kingdom
 *   tips    show the advice about protection too: second key, messages, backup file
 *   gone    {'/rules.js': 1}: this file gets lost so many times on the way
 *   alone   true: without a database, the numbers stay on this device (public/device.js)
 */
async function openApp(g, { size = 'phone', login = true, motion = false, scale, wait = 5, fonts = null, init = '', view = 'plain', tips = false, alone = false, gone = {} } = {}) {
  launch();
  const { defaultBrowserType, ...device } = WINDOWS[size] ? { viewport: WINDOWS[size], deviceScaleFactor: 2 } : playwright.devices[SIZES[size]];
  const ctx = await (await browser).newContext({ ...device, ...(scale ? { deviceScaleFactor: scale } : {}), locale: 'en-IN', timezoneId: 'Asia/Kolkata', reducedMotion: motion ? 'no-preference' : 'reduce' });
  const page = await ctx.newPage(), t = { g, page, ctx, errors: [], calls: [], answered: 0, blocked: [], google: () => 'NO_GOOGLE', down: false, lose: false, slow: 0 };
  page.setDefaultTimeout(PATIENCE);
  await page.clock.install({ time: new Date(g.clock.ms) });
  page.on('pageerror', e => t.errors.push(String(e && e.stack || e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|Permissions policy violation/.test(m.text())) t.errors.push('console: ' + m.text()); });
  if (init) await page.addInitScript(init);
  if (!tips && !alone) await page.addInitScript(() => { try { for (const id of ['app2', 'phone', ...Array.from({ length: 36 }, (_, i) => `backup-202${5 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`)]) localStorage.setItem('bk-hide-' + id, '1'); } catch (e) { /* no storage on this device */ } });
  if (login) await page.addInitScript(v => { try { if (!sessionStorage.getItem('test')) { sessionStorage.setItem('test', '1'); localStorage.setItem('bk-login', v); localStorage.setItem('bk-pin-kind', '6'); } } catch (e) { /* no storage on this device */ } }, JSON.stringify(await g.session()));
  await page.routeWebSocket(/\/realtime\/v1\/websocket/, ws => g.socket(ws));
  t.serve = async route => {
    const req = route.request(), url = new URL(req.url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (url.origin === APP) {
      if (url.pathname === '/api/sheet') { const { link } = JSON.parse(req.postData() || '{}'); t.calls.push(['sheet', { link }]); const r = await t.google(link); return route.fulfill(Buffer.isBuffer(r) ? { status: 200, contentType: 'application/octet-stream', body: r } : { status: 403, contentType: 'application/json', body: JSON.stringify({ error: r }) }); }
      if (url.pathname.startsWith('/api/')) { t.calls.push([url.pathname.split('/').pop(), JSON.parse(req.postData() || '{}')]); const [status, body] = await g.answer({ path: url.pathname, query: url.searchParams, method: req.method(), headers: req.headers(), body: req.postData() }); t.answered++; return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }); }
      if (gone[url.pathname] > 0) { gone[url.pathname]--; return route.abort('connectionreset'); }
      const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname);
      if (!file.startsWith(PUBLIC) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
      const body = url.pathname === '/' && !alone ? joined(fs.readFileSync(file, 'utf8'), DATA) : url.pathname === '/config.js' && !alone ? `window.KINGDOM = { url: "${DATA}", key: "sb_publishable_test" };` : fs.readFileSync(file);
      return route.fulfill({ contentType: KIND[path.extname(file)], headers: HEADERS, body });
    }
    if (url.origin === DATA) {
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      const name = url.pathname.split('/').pop(), count = () => setTimeout(() => { t.answered++; }, 40); /* counted once the page has surely seen the answer */
      t.calls.push([name === 'token' ? url.searchParams.get('grant_type') : name, JSON.parse(req.postData() || '{}')]);
      await new Promise(ok => setTimeout(ok, t.slow || wait));
      if (t.down) { count(); return route.abort('internetdisconnected'); }
      const [status, body] = await g.answer({ path: url.pathname, query: url.searchParams, method: req.method(), headers: req.headers(), body: req.postData() });
      count();
      if (t.lose) { t.lose = false; return route.abort('connectionreset'); } /* it was saved, but the answer never came back */
      return route.fulfill({ status, headers: cors, contentType: 'application/json', body: body === null ? '' : JSON.stringify(body) });
    }
    const own = fonts && fonts(url.href);
    if (own) return route.fulfill({ ...own, headers: { 'access-control-allow-origin': '*' } });
    t.blocked.push(url.href); return route.abort();
  };
  await page.route('**/*', t.serve);
  await page.goto(APP + '/?view=' + view);
  t.app = page.mainFrame();
  if (!Object.values(gone).some(n => n > 9)) await t.app.waitForSelector('.lock');
  for (let i = 0; i < 200 && login && !t.answered && !init; i++) await new Promise(ok => setTimeout(ok, 15)); /* the page asks whether there is a PIN */

  Object.assign(t, {
    $: s => t.app.locator(s),
    text: async s => (await t.app.locator(s).first().innerText()).replace(/\s+/g, ' ').trim(),
    count: s => t.app.locator(s).count(),
    async pin(digits = '482193') { for (const d of digits) await t.app.locator(`.pad [data-k="${d}"]`).click(); },
    /** A password instead of a PIN */
    async word(w) { await t.app.locator('.lock [data-f="word"]').fill(w); await t.app.locator('.lock .keys .gold').click(); },
    /** Types the PIN (twice the first time) and waits for the numbers. */
    async enter(pin = '482193') {
      const twice = /Choose/.test(await t.text('.lock h2'));
      await t.pin(pin);
      if (twice) { await t.app.locator('.lock h2', { hasText: 'once more' }).waitFor(); await t.pin(pin); }
      await t.quiet();
    },
    /** Waits until the app has nothing left to do. */
    async quiet() { await t.app.waitForFunction(() => !document.querySelector('.lockov, .chip.busy') && !!document.querySelector('#secTop')); },
    act: (act, arg) => t.app.locator(`[data-act="${act}"]${arg === undefined ? '' : `[data-arg="${arg}"]`}`).first(),
    /** The phone is put away and picked up again after some minutes. */
    async away(minutes) {
      const hide = on => t.app.evaluate(v => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, on);
      await hide(true); await g.tick(minutes); await page.clock.setSystemTime(new Date(g.clock.ms)); await hide(false);
    },
    shot: (file, opt = {}) => page.screenshot({ path: file, ...opt }),
    close: () => ctx.close()
  });
  return t;
}
const closeBrowser = async () => { if (browser) await (await browser).close(); browser = null; };

module.exports = { PLACES, PATIENCE, openApp, launch, closeBrowser, ready: !!playwright };
