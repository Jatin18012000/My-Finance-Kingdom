/**
 * The real page on every screen size, with hostile text, without storage, with a keyboard; and the rules its source must keep.
 * Needs Playwright with Chromium for all but the last tests. Everything in here is invented.
 */
'use strict';
const { describe, it, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { closeBrowser } = require('./browser.js'), { sample, typeIn, MONTHS, SETTINGS, ENTRIES, MORE } = require('./sample.js');
const { letIn, everyForm, until, shows, toast, server, names, healthy, app, fill, press, formGone } = require('./steps.js');

describe('every screen, every size', { concurrency: 4 }, () => {
  after(closeBrowser);

  app('buttons are large enough for a finger', { more: true }, async t => {
    const small = () => t.app.evaluate(() => [...document.querySelectorAll('button, a, input, select')].filter(x => x.offsetParent && !x.disabled).map(x => { const r = (x.closest('label') || x).getBoundingClientRect(); return [Math.round(Math.max(r.width, r.height)), Math.round(Math.min(r.width, r.height)), x.outerHTML.slice(0, 90)]; }).filter(x => x[0] < 40 || x[1] < 32));
    assert.deepEqual(await small(), [], 'PIN'); await t.enter(); assert.deepEqual(await small(), [], 'page');
    await everyForm(t, async form => assert.deepEqual(await small(), [], form));
  });

  app('text you typed is shown as text, never as part of the page', { g: async () => {
    const bad = s => `${s}<x-bad onclick="1">"'&`, g = await sample({ setup: false, months: { ...MONTHS, 'Dec 2026': [...MONTHS['Dec 2026'], [bad('Rent'), 5100, 'Bill'], [bad('Card'), 900, 'Card', '', 'No'], [bad('Trip'), 100, 'One-off'], [bad('Old EMI'), 70, 'EMI'], [bad('Tea'), 60, 'Daily'], [bad('Farm'), 50, 'Invest'], [bad('Shop'), 40, 'Income']] } });
    await g.settings({ ...SETTINGS, emis: [...SETTINGS.emis, { name: bad('Loan'), amt: 11, start: '2026-01', end: '2027-01', dueDay: 23, icon: '<x-bad>', by: bad('Asha') }], allies: [...SETTINGS.allies, { name: bad('Ravi'), amt: 5, dir: 'in', note: bad('note') }], cards: [{ n: bad('Gold'), dueDay: 20 }], limits: [{ c: bad('Kind'), a: 50 }], prices: MORE.prices, assets: MORE.assets.map(a => ({ ...a, name: bad(a.name) })), chests: MORE.chests.map(c => ({ ...c, name: bad(c.name), icon: '<x-bad>' })) });
    await typeIn(g, [...ENTRIES, ['2026-12-20', bad('Soap'), 61, 'Daily', bad('Kind')], ['2026-12-21', bad('Rent'), 5100, 'Bill', '', 'Yes'], ['2026-12-21', bad('Loan'), 11, 'EMI'], ['2026-12-21', bad('Books'), 5, 'Bonus']]);
    return g;
  } }, async t => {
    const none = async where => assert.equal(await t.app.evaluate(() => document.querySelectorAll('x-bad, [onclick]').length), 0, where);
    await t.enter(); for (const what of ['all', 'kinds']) await t.act('more', what).click(); await none('page');
    for (const where of ['#secArmies', '#secBills', '#secPeople', '#secWorth', '#secTreasure', '#secSplit', '#secKinds', '#secPay', '#secTimeline']) assert.ok((await t.text(where)).includes('<x-bad'), `${where} shows the text itself`);
    await everyForm(t, none);
    await t.act('add').click(); await fill(t, { a: '9', n: '<x-bad>Mine</x-bad>' }); await press(t, 'own'); await fill(t, { c: '<x-bad>New' }); await press(t, 'save'); await toast(t, '₹9 added'); await formGone(t); await none('after adding'); await shows(t, '#secPay .pay', '<x-bad>Mine</x-bad>');
    for (const act of ['entry', 'cat']) { await t.$(`[data-act="${act}"]:has-text("x-bad")`).first().click(); await none(act); if (await t.count('.ov')) await press(t, 'close'); }
  });

  app('new numbers do not move the page under your finger', {}, async (t, g) => {
    await t.enter();
    const top = () => t.app.evaluate(() => Math.round(document.querySelector('#secTreasure').getBoundingClientRect().top));
    await t.app.evaluate(() => { document.querySelector('#secTreasure').scrollIntoView(); scrollBy(0, 40); });
    await until('the live line', () => g.joined); const was = await top(), n = names(t).length;
    await typeIn(g, Array.from({ length: 6 }, (_, i) => ['2026-12-21', 'Tea ' + i, 20 + i, 'Daily', i % 2 ? 'Food' : 'Travel ' + i]));
    await until('the new numbers', () => names(t).length > n); await t.quiet(); await until('the new kinds', async () => (await t.app.locator('#secKinds').textContent()).includes('kinds'));
    assert.ok(Math.abs(await top() - was) <= 2, `moved from ${was} to ${await top()}`);
  });

  app('a keyboard works too: PIN, forms and Escape', { size: 'wide' }, async t => {
    await t.page.keyboard.type('49'); await t.page.keyboard.press('Backspace'); await t.page.keyboard.type('82193', { delay: 20 }); await t.quiet();
    await t.act('add').focus(); await t.page.keyboard.press('Enter'); await shows(t, '.ov h2', 'Add an amount');
    assert.equal(await t.app.evaluate(() => document.activeElement.dataset.f), 'a');
    await t.page.keyboard.press('Escape'); await formGone(t);
    assert.equal(await t.app.evaluate(() => document.activeElement.dataset.act), 'add', 'back on the button you came from');
    await t.page.keyboard.press('Enter'); await shows(t, '.ov h2', 'Add an amount'); await t.page.keyboard.type('75'); await t.page.keyboard.press('Enter');
    assert.equal(await t.app.evaluate(() => document.activeElement.dataset.do), 'save', 'the first Enter goes to the button'); assert.ok(!names(t).includes('kingdom_save')); await t.page.keyboard.press('Enter'); await toast(t, '₹75 added'); await formGone(t);
  });

  app('the bottom bar and the arrows bring you where they say', {}, async t => {
    await t.enter();
    for (const id of ['secWorth', 'secQuests', 'secPay']) { await t.$(`#bnav [data-arg="${id}"]`).click(); await until(id, () => t.app.evaluate(x => { const r = document.getElementById(x).getBoundingClientRect(); return r.top > -5 && r.top < innerHeight * .5; }, id)); }
    await t.$('#bnav [data-act="add"]').click(); await shows(t, '.ov h2', 'Add an amount'); await press(t, 'close'); await formGone(t);
    await t.app.evaluate(() => scrollTo(0, 0));
    await t.$('.monthnav .arrow').first().click(); await shows(t, '.mname', 'November 2026');
    await t.$('.monthnav .arrow').last().click(); await shows(t, '.mname', 'December 2026');
    assert.equal(await t.$('.monthnav .arrow').last().isDisabled(), true);
  });

  app('with moving pictures switched on', { motion: true }, async t => { await t.enter(); await t.act('month', '2026-10').click(); await shows(t, '.mname', 'October'); await new Promise(ok => setTimeout(ok, 900)); await t.act('add').click(); await fill(t, { a: '12' }); await press(t, 'save'); await toast(t, '₹12 added'); await formGone(t); });

  app('a browser that allows no storage and no wake lock', { init: `for (const s of ['localStorage', 'sessionStorage']) Object.defineProperty(window, s, { get() { throw new DOMException('denied', 'SecurityError'); } });
    Object.defineProperty(navigator, 'wakeLock', { value: undefined });` }, async (t, g) => {
    await t.$('.login [data-f="email"]').fill(g.email); await t.$('.login [data-f="password"]').fill(g.password); await t.$('.login button[type="submit"]').click(); await letIn(t, g); await shows(t, '.lock h2', 'Enter your PIN');
    await t.enter(); await t.act('sound').click(); await shows(t, '[data-act="sound"]', 'Sound on');
    await t.act('add').click(); await t.$('.ov [data-f="a"]').fill('15'); await press(t, 'save'); await toast(t, '₹15 added');
    assert.ok((await server(g)).entries['2026-12'].some(e => e.a === 15));
  });
});

describe('rules for the files of the page', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), mine = ['public/index.html', 'public/app.js', 'public/world.js', 'public/stage.js', 'public/jewels.js', 'public/store.js', 'public/home.js', 'public/device.js', 'public/sample.js', 'public/rules.js', 'public/excel.js', 'public/sheet.js', 'public/safe.js', 'public/sw.js', 'public/app.css'].map(read), all = mine.join('\n'), vercel = JSON.parse(read('vercel.json')), config = read('public/config.js');
  it('the page asks no outside address by itself: only links you press, and the sheet you give it', () => {
    const hosts = [...new Set([...all.replace(/http:\/\/schemas\.openxmlformats\.org\/[\w/.-]+/g, '') /* names inside an Excel file, never opened */.matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)].map(m => m[1]))].sort(); assert.deepEqual(hosts, ['docs.google.com', 'supabase.com', 'wa.me']);
    assert.doesNotMatch(all, /(?:fetch|EventSource|WebSocket|src=|import)\(?["'`]https?:/); assert.match(mine[0], /name="robots" content="noindex/, 'a private copy stays out of search engines');
  });
  it('the browser may talk to Supabase and to nothing else', () => {
    const csp = vercel.headers[0].headers.find(h => h.key === 'Content-Security-Policy').value;
    assert.ok(csp.includes("connect-src 'self' https://*.supabase.co wss://*.supabase.co;"), csp); assert.ok(csp.includes("font-src 'self';") && csp.includes("script-src 'self';") && csp.includes("default-src 'none'") && csp.includes("frame-ancestors 'none'")); assert.doesNotMatch(csp, /unsafe-eval/); /* tools/build.js narrows it down to your own project, see setup.test.js */
  });
  it('no code is made out of text, and no code stands inside the page', () => { assert.doesNotMatch(all, /\beval\s*\(|new Function|document\.write/); assert.doesNotMatch(mine[0], /<script>|\son[a-z]+=/); assert.doesNotMatch(mine[1], /\son(click|load|error|change|input)=/); });
  it('nobody\'s keys are in this repository', () => { assert.match(config, /url: "", key: ""/); assert.doesNotMatch(all + config + ['api/awake.js', 'api/claim.js', 'api/sheet.js', 'home/server.js', 'start.js', 'tools/settings.js', 'tools/build.js', 'vercel.json', 'supabase/setup.sql'].map(read).join('\n'), /sb_(secret|publishable)_[A-Za-z0-9]{6}|eyJ[A-Za-z0-9_-]{20,}|\/\/(?!abcdefghijklmnopqrst)[a-z]{20}\.supabase/); });
  it('every file the page asks for is there', () => {
    const files = [...mine[0].matchAll(/(?:src|href)="(\/[^"]+)"/g)].map(m => m[1]).concat(JSON.parse(read('public/manifest.webmanifest')).icons.map(i => i.src)); assert.ok(files.length > 8);
    for (const f of files) assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', f)), f);
  });
});
