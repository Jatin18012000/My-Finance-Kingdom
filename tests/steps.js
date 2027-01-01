/**
 * Small steps the screen tests share: open one app, fill a form, wait for words on the screen.
 */
'use strict';
const { it } = require('node:test'), assert = require('node:assert/strict');
const { PLACES, PATIENCE, openApp, ready } = require('./browser.js'), { sample } = require('./sample.js'), { PIN } = require('./cloud.js');

const rs = n => { n = Math.round(n); return (n < 0 ? '-₹' : '₹') + Math.abs(n).toLocaleString('en-IN'); };
const until = async (what, f, ms = PATIENCE) => { for (const end = Date.now() + ms; ;) { if (await f()) return; if (Date.now() > end) throw new Error('waited too long for: ' + what); await new Promise(ok => setTimeout(ok, 15)); } };
const shows = (t, where, words) => t.app.locator(where, { hasText: words }).first().waitFor();
const toast = (t, words) => shows(t, '.toast', words);
/** What the database holds right now, asked from a second device. */
const server = async (g, pin) => (await g.open(pin)).state;
const names = t => t.calls.map(c => c[0]);

/** No error, no "undefined" on screen, nothing wider than the screen, and a spoken name for every button and field. */
async function healthy(t, where = '') {
  assert.deepEqual(t.errors, [], 'errors in the page ' + where);
  const { html, wide, dumb, under } = await t.app.evaluate(() => ({
    html: [...document.body.children].filter(x => x.tagName !== 'SCRIPT').map(x => x.outerHTML).join('\n'),
    dumb: [...document.querySelectorAll('button, a, input:not([type=hidden]), select, textarea')].filter(x => !(x.getAttribute('aria-label') || x.textContent || (x.labels && x.labels[0] && x.labels[0].textContent) || '').trim() || (/^(INPUT|SELECT|TEXTAREA)$/.test(x.tagName) && !x.getAttribute('aria-label') && !(x.labels && x.labels.length))).map(x => x.outerHTML.slice(0, 120)),
    /* every button can be pressed: nothing else lies over its middle. Only a bar that stays in place may lie over what scrolls under it. */
    under: (() => {
      const top = [...document.querySelectorAll('.ov')].pop(), css = x => getComputedStyle(x), up = (x, f) => { for (let p = x; p && p !== document.documentElement; p = p.parentElement) if (f(p)) return p; return null; }, still = x => up(x, p => css(p).position === 'fixed'), bar = x => up(x, p => css(p).position === 'sticky');
      return [...(top || document.body).querySelectorAll('button, a, input:not([type=hidden]):not([type=file]), select, textarea')].filter(x => {
        const r = x.getBoundingClientRect(), a = r.left + r.width / 2, b = r.top + r.height / 2; if (!r.width || !x.checkVisibility() || x.disabled || css(x).visibility === 'hidden' || css(x).pointerEvents === 'none' || a < 0 || b < 0 || a >= innerWidth || b >= innerHeight) return false;
        if (up(x.parentElement, p => { const q = p.getBoundingClientRect(); return /auto|scroll|hidden|clip/.test(css(p).overflowX + css(p).overflowY) && (a < q.left || a > q.right || b < q.top || b > q.bottom); })) return false; /* scrolled away */
        const hit = document.elementFromPoint(a, b); return hit && !x.contains(hit) && !hit.contains(x) && !hit.closest('.toast') && !(x.labels && [...x.labels].some(l => l.contains(hit))) && !(still(hit) && !still(x)) && !(bar(hit) && !bar(hit).contains(x));
      }).map(x => (x.getAttribute('aria-label') || x.textContent || x.outerHTML).trim().slice(0, 60));
    })(),
    wide: [document.documentElement, ...document.querySelectorAll('.sheet, .sbody, .rbody')].filter(x => x.scrollWidth > x.clientWidth + 1).map(x => (x.className || 'page') + ' ' + x.scrollWidth + ' > ' + x.clientWidth)
  }));
  const odd = /.{0,60}(\bundefined\b|\bNaN\b|\[object |\bInfinity\b).{0,60}/.exec(html);
  assert.equal(odd && odd[0], null, 'odd words on screen ' + where);
  assert.deepEqual(wide, [], 'too wide ' + where);
  assert.deepEqual(under, [], 'something lies over this ' + where);
  assert.deepEqual(dumb, [], 'VoiceOver has no name for this ' + where);
}
/** One test with its own person and its own phone. */
/* Whoever comes waits for a free place. A 3D world without a graphics card needs a small machine for itself. */
let free = PLACES; const line = [], pump = () => { while (line.length && line[0].n <= free) { const x = line.shift(); free -= x.n; x.go(); } }, turn = n => new Promise(go => { line.push({ n, go }); pump(); }), done = n => { free += n; pump(); };
const app = (name, opt, f) => it(name, { skip: !ready && 'Playwright is not installed' }, async () => {
  const n = opt.view !== 'world' ? 1 : PLACES < 4 ? PLACES : 2; await turn(n);
  try { const g = await (opt.g ? opt.g() : sample(opt)), t = await openApp(g, opt); try { await f(t, g); await healthy(t); } finally { await t.close(); } } finally { done(n); }
});
/** Fills the form that is on top. */
const fill = async (t, fields) => { for (const f of Object.keys(fields)) await t.app.locator('.ov').last().locator(`[data-f="${f}"]`).first().fill(fields[f]); };
const press = (t, what, arg) => t.app.locator('.ov').last().locator(`[data-do="${what}"]${arg === undefined ? '' : `[data-arg="${arg}"]`}`).first().click();
/** Two taps in one go, or only the second one when the button asks "Tap again" already. The app waits four seconds for it, and a busy machine can need longer for a single step. */
const tapTwice = b => b.evaluate(async e => { if (!e.dataset.sure) { e.click(); for (let i = 0; i < 20; i++) await null; } e.click(); }), pressTwice = (t, what) => tapTwice(t.app.locator('.ov').last().locator(`[data-do="${what}"]`).first());
const formSays = (t, words) => shows(t, '.ov .sfoot .err', words);
const formGone = async t => until('the form to close', async () => !(await t.count('.ov')));

/** The other device of the same person lets in whoever waits: the PIN again, and the number that stands on the waiting screen. */
const letIn = async (t, g) => { await shows(t, '.bignum', /^\d\d$/); if (!g.me) await g.open(); const number = +(await t.text('.bignum')), [one] = (await g.ask('kingdom_load')).safety.asking; await g.ask('kingdom_sure', { pin: PIN }); assert.deepEqual(await g.ask('kingdom_allow', { device: one.id, number }), { ok: true }); await t.page.clock.runFor(3100); return one; };
/** The PIN once more, before something big. */
const again = async (t, pin = PIN) => { await shows(t, '.lockov h2', 'Your PIN once more'); await t.pin(pin); };

const TILES = ['daily', 'invest', 'epf', 'income', 'emi', 'card', 'bill', 'oneoff', 'bonus'];
/** Opens every form, with all its parts unfolded and every tile pressed. */
async function everyForm(t, look) {
  for (const [act, arg] of [['add'], ['entry'], ['edit', '2026-12'], ['start', '2027-01'], ['settings'], ['muse'], ['asset', 'new:'], ['asset', 'own-fd000001'], ['prices'], ['chest', 'new'], ['chest', 'own-chest001'], ['report', '2026-12'], ['year'], ['find']]) {
    if (!(await t.count(`[data-act="${act}"]${arg ? `[data-arg="${arg}"]` : ''}`))) continue; /* only with a treasury */
    await t.act(act, arg).click(); await t.app.evaluate(() => document.querySelectorAll('.ov details').forEach(d => { d.open = true; }));
    if (act === 'muse') await until('the numbers', async () => !/Getting your numbers/.test(await t.app.locator('.ov .pre').innerText()));
    if (act === 'settings') for (const kind of ['emi', 'card', 'ally', 'limit']) await press(t, 'more', kind);
    if (act === 'asset' && arg === 'new:') for (const k of ['gold', 'silver', 'funds', 'pf', 'bank', 'fd', 'owe']) { await press(t, 'kind', k); await look('own ' + k); }
    if (act === 'find') await fill(t, { q: 'a' });
    if (act === 'add') {
      await fill(t, { a: '1,990' });
      for (const k of TILES) { await press(t, 'kind', k); await look('add ' + k); if (await t.count('.ov [data-do="own"]')) { await press(t, 'own'); await look(`add ${k}, something else`); } }
    }
    await look(act); await press(t, 'close'); if (await t.count('.ov')) await press(t, 'close'); await formGone(t);
  }
  for (const [act, words] of [['safety', 'PIN with 6 digits'], ['backup', 'Password for this file'], ['secondkey', 'Copy the key']]) { /* these stand behind a notice or the PIN */
    await t.app.evaluate(what => { const b = document.createElement('button'); b.dataset.act = what; document.body.appendChild(b); b.click(); b.remove(); }, act); await t.app.locator('.lockov, .ov .sbody', { hasText: new RegExp(words + '|once more') }).first().waitFor(); if (await t.count('.lockov')) { await t.pin(); await shows(t, '.ov .sbody', words); }
    await t.app.evaluate(() => document.querySelectorAll('.ov details').forEach(d => { d.open = true; })); await look(act); await press(t, 'close'); await formGone(t);
  }
}

module.exports = { PIN, letIn, again, turn, done, tapTwice, pressTwice, everyForm, rs, until, shows, toast, server, names, healthy, app, fill, press, formSays, formGone };
