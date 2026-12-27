/**
 * Small steps the screen tests share: open one app, fill a form, wait for words on the screen.
 */
'use strict';
const { it } = require('node:test'), assert = require('node:assert/strict');
const { openApp, ready } = require('./browser.js'), { sample } = require('./sample.js');

const rs = n => { n = Math.round(n); return (n < 0 ? '-₹' : '₹') + Math.abs(n).toLocaleString('en-IN'); };
const until = async (what, f, ms = 8000) => { for (const end = Date.now() + ms; ;) { if (await f()) return; if (Date.now() > end) throw new Error('waited too long for: ' + what); await new Promise(ok => setTimeout(ok, 15)); } };
const shows = (t, where, words) => t.app.locator(where, { hasText: words }).first().waitFor();
const toast = (t, words) => shows(t, '.toast', words);
/** What the database holds right now, asked from a second device. */
const server = async (g, pin) => (await g.open(pin)).state;
const names = t => t.calls.map(c => c[0]);

/** No error, no "undefined" on screen, nothing wider than the screen, and a spoken name for every button and field. */
async function healthy(t, where = '') {
  assert.deepEqual(t.errors, [], 'errors in the page ' + where);
  const { html, wide, dumb } = await t.app.evaluate(() => ({
    html: [...document.body.children].filter(x => x.tagName !== 'SCRIPT').map(x => x.outerHTML).join('\n'),
    dumb: [...document.querySelectorAll('button, a, input:not([type=hidden]), select, textarea')].filter(x => !(x.getAttribute('aria-label') || x.textContent || (x.labels && x.labels[0] && x.labels[0].textContent) || '').trim() || (/^(INPUT|SELECT|TEXTAREA)$/.test(x.tagName) && !x.getAttribute('aria-label') && !(x.labels && x.labels.length))).map(x => x.outerHTML.slice(0, 120)),
    wide: [document.documentElement, ...document.querySelectorAll('.sheet, .sbody, .rbody')].filter(x => x.scrollWidth > x.clientWidth + 1).map(x => (x.className || 'page') + ' ' + x.scrollWidth + ' > ' + x.clientWidth)
  }));
  const odd = /.{0,60}(\bundefined\b|\bNaN\b|\[object |\bInfinity\b).{0,60}/.exec(html);
  assert.equal(odd && odd[0], null, 'odd words on screen ' + where);
  assert.deepEqual(wide, [], 'too wide ' + where);
  assert.deepEqual(dumb, [], 'VoiceOver has no name for this ' + where);
}
/** One test with its own person and its own phone. */
const app = (name, opt, f) => it(name, { skip: !ready && 'Playwright is not installed' }, async () => {
  const g = await (opt.g ? opt.g() : sample(opt)), t = await openApp(g, opt);
  try { await f(t, g); await healthy(t); } finally { await t.close(); }
});
/** Fills the form that is on top. */
const fill = async (t, fields) => { for (const f of Object.keys(fields)) await t.app.locator('.ov').last().locator(`[data-f="${f}"]`).first().fill(fields[f]); };
const press = (t, what, arg) => t.app.locator('.ov').last().locator(`[data-do="${what}"]${arg === undefined ? '' : `[data-arg="${arg}"]`}`).first().click();
const formSays = (t, words) => shows(t, '.ov .sfoot .err', words);
const formGone = async t => until('the form to close', async () => !(await t.count('.ov')));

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
}

module.exports = { everyForm, rs, until, shows, toast, server, names, healthy, app, fill, press, formSays, formGone };
