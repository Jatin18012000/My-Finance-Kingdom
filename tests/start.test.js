/** The first start without any account: sample entries, an Excel file, a Google Sheet, a backup or from zero. The numbers stay on the device. Everything in here is invented. */
'use strict';
const { describe, it, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { openApp, closeBrowser, ready } = require('./browser.js'), { cloud } = require('./cloud.js'), { shows, toast, healthy, fill, press, until } = require('./steps.js'), Excel = require('../public/excel.js');
after(closeBrowser);
const EXAMPLE = path.join(__dirname, '..', 'public', 'sheet', 'example.xlsx'), NOW = '2026-12-21 20:00', LINK = 'https://docs.google.com/spreadsheets/d/1AnInventedSheetForATest_0123456789/edit?usp=sharing';
/** One person with a new device and no account. */
const alone = (name, f, opt = {}) => it(name, { skip: !ready && 'Playwright is not installed' }, async () => {
  const g = await cloud({ now: NOW }), t = await openApp(g, { alone: true, login: false, ...opt });
  Object.assign(t, { way: w => t.$(`.start [data-w="${w}"]`).click(), step: s => t.$(`.source [data-s="${s}"]`).first().click(), choose: async (file, how = t.$('.source [data-s="pick"]')) => { const [pick] = await Promise.all([t.page.waitForEvent('filechooser'), how.click()]); await pick.setFiles(file); }, twice: async pin => { await shows(t, '.lock h2', 'Choose a PIN'); await t.pin(pin); await shows(t, '.lock h2', 'Type it once more'); await t.pin(pin); }, inside: () => t.app.waitForFunction(() => !document.querySelector('.lockov')),
    settings: async part => { await t.act('settings').first().click(); await t.$(`.ov details[data-sec="${part}"] summary`).click(); }, kept: () => t.app.evaluate(() => localStorage.getItem('mfk-box')) });
  try { await shows(t, '.start h2', 'My Finance Kingdom'); await f(t, g); await healthy(t); assert.deepEqual(t.blocked, [], 'nobody outside is asked'); } finally { await t.close(); }
});
const book = tabs => Buffer.from(Excel.book(Object.entries(tabs).map(([n, rows]) => [n, rows[0].map(() => 12), rows]))), xlsx = (name, buffer) => ({ name, mimeType: 'application/octet-stream', buffer });

describe('the first start', () => {
  alone('with the sample entries, and back to zero', async t => {
    await healthy(t, 'welcome'); assert.equal(await t.count('.start .way'), 4); await t.way('sample'); await shows(t, '.lock h2', 'Choose any 4 digits'); await healthy(t, 'pin'); await t.pin('2468'); await t.inside(); await shows(t, '#secAdvice', 'These are sample entries'); await shows(t, '#secTop', '57.8%'); await healthy(t, 'sample');
    await t.$('[data-quick]').fill('tea 20'); await t.$('#quick button').click(); await toast(t, '₹20 added: Tea'); await t.page.reload(); await shows(t, '.lock h2', 'Enter your PIN'); await t.pin('1111'); await shows(t, '.lock .err', 'Wrong PIN. 4 tries left.'); await t.pin('2468'); await t.inside(); await shows(t, '#secPay', 'Tea');
    await t.$('#secAdvice [data-act="reset"]').click(); await shows(t, '.ov .shead', 'This clears the sample entries'); await healthy(t, 'reset'); await press(t, 'go'); await toast(t, 'Everything is at zero'); await shows(t, '#secTop', 'Your kingdom is empty'); assert.equal(await t.count('#secTop .way'), 4); assert.equal(await t.count('#secAdvice .it'), 0); await healthy(t, 'zero');
    await t.page.reload(); await shows(t, '.lock h2', 'Enter your PIN'); await t.pin('2468'); await t.inside(); await shows(t, '#secTop', 'Your kingdom is empty'); await t.$('#secTop .way[data-arg="sample"]').click(); await toast(t, 'The sample entries are in'); await shows(t, '#secTop', '57.8%'); assert.deepEqual(t.calls, [], 'no server was asked');
  });
  alone('from zero, typed by hand', async t => {
    await t.way('zero'); await shows(t, '.lock h2', 'Choose a PIN'); await t.$('.pad [data-k="start"]').click(); await shows(t, '.start h2', 'My Finance Kingdom'); await t.way('zero'); await t.pin('1357'); await shows(t, '.lock h2', 'Type it once more'); await t.pin('1358'); await shows(t, '.lock .err', 'different'); await t.twice('1357'); await t.inside(); await shows(t, '#secTop', 'Your kingdom is empty');
    await t.act('start', '2026-12').first().click(); await t.$('.ov .egrp[data-t="income"] [data-f="a"]').first().fill('50000'); await press(t, 'save'); await toast(t, 'December started'); await shows(t, '#secTop', '50,000');
    const kept = await t.kept(); assert.ok(kept.length > 200); for (const word of ['Salary', '50000', '1357', 'entries']) assert.ok(!kept.includes(word), `${word} cannot be read on the device`);
  });
  alone('with an Excel file made for it', async t => {
    await t.way('excel'); await healthy(t, 'excel'); assert.equal(await t.$('.source a[download]').getAttribute('href'), '/sheet/my-finance-sheet.xlsx'); await t.choose({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }); await shows(t, '.source .err', 'The app cannot read this file');
    await t.choose(xlsx('bad.xlsx', book({ 'Month lines': [['Month', 'Name', 'Amount', 'Type'], ['Dec 2026', 'Gym', 900, 'Sport']] }))); await shows(t, '.source', 'One thing needs a look'); await shows(t, '.source li', 'Month lines, row 2: the type "Sport" is not known'); await healthy(t, 'mistakes');
    await t.choose(EXAMPLE); await shows(t, '.source', '14 months, 8 entries, 3 EMIs, 2 cards, 2 people'); await healthy(t, 'found'); assert.equal(await t.kept(), null, 'nothing is kept before the PIN'); await t.step('use'); await t.twice('2468'); await t.inside(); await shows(t, '#secTop', '57.8%'); assert.equal(await t.count('#secAdvice:has-text("sample entries")'), 0);
    await t.settings('data'); await shows(t, '.ov [data-sec="data"]', 'From your Excel file “example.xlsx”'); await healthy(t, 'settings'); await press(t, 'close');
  });
  alone('with a list of their own', async t => {
    await t.way('excel'); await t.choose(xlsx('my expenses.xlsx', book({ Sheet1: [['My expenses', '', '', ''], ['Date', 'Description', 'Category', 'Amount'], ['02/12/2026', 'Vegetables', '', 320], ['05/12/2026', 'Petrol', 'Bike', 900], ['', 'Total', '', 1220], ['24/11/2026', 'Dinner', '', '₹640']] }))); await shows(t, '.source', '2 months, 3 entries'); await shows(t, '.source', 'a list of your own'); await shows(t, '.source', '1 row left out'); await healthy(t, 'own list');
    await t.step('use'); await t.twice('2468'); await t.inside(); await shows(t, '#secPay', 'Petrol'); await shows(t, '#secKinds', 'Bike'); await shows(t, '#secKinds', 'Groceries');
  });
  alone('with a Google Sheet, refreshed later with one tap', async t => {
    const sheet = (...days) => book({ 'Month lines': [['Month', 'Name', 'Amount', 'Type'], ['Dec 2026', 'Salary', 60000, 'Income'], ['Nov 2026', 'Salary', 58000, 'Income']], Entries: [['Day', 'Name', 'Amount', 'Type', 'Kind'], ...days] });
    await t.way('google'); await healthy(t, 'google'); await t.step('google'); await shows(t, '.source .err', 'Paste the link'); t.google = () => 'PRIVATE_SHEET'; await fill2(t, LINK); await t.step('google'); await shows(t, '.source .err', 'Anyone with the link'); t.google = () => sheet(['3 Dec 2026', 'Dosa', 90, '', 'Food'], ['4 Dec 2026', 'Bus', 30, '', 'Transport']);
    await t.step('google'); await shows(t, '.source', '2 months, 2 entries'); assert.deepEqual(t.calls.at(-1), ['sheet', { link: LINK }]); await t.step('use'); await t.twice('2468'); await t.inside(); await shows(t, '#secPay', 'Dosa'); await t.$('[data-quick]').fill('coffee 45'); await t.$('#quick button').click(); await toast(t, '₹45 added');
    t.google = () => sheet(['3 Dec 2026', 'Masala dosa', 95, '', 'Food']); await t.settings('data'); await shows(t, '.ov [data-sec="data"]', 'Attached: your Google Sheet, read on 21 Dec'); await healthy(t, 'attached'); await press(t, 'reread'); await toast(t, 'Your sheet is up to date'); await shows(t, '#secPay', 'Masala dosa'); const pay = await t.$('#secPay').innerText(); assert.match(pay, /Coffee/, 'what was typed here stays'); assert.doesNotMatch(pay, /Bus/, 'what left the sheet is gone here too');
    t.google = () => 'NO_SUCH_SHEET'; await t.settings('data'); await press(t, 'reread'); await toast(t, 'Google does not find this sheet');
  });
  alone('on a small phone everything fits', async t => { for (const w of ['excel', 'google', 'backup']) { await t.way(w); await healthy(t, w); await t.step('back'); } await t.way('zero'); await healthy(t, 'pin'); }, { size: 'small' });
  alone('on a Mac with the keyboard', async t => { await healthy(t, 'mac'); await t.way('sample'); await shows(t, '.lock h2', 'Choose any 4 digits'); for (const k of '2468') await t.page.keyboard.press(k); await t.inside(); await shows(t, '#secTop', '57.8%'); }, { size: 'mac' });
});
const fill2 = (t, link) => t.$('.source [data-f="link"]').fill(link);

describe('on a weak network', () => {
  const go = (gone, f) => async () => { const g = await cloud({ now: NOW }), t = await openApp(g, { alone: true, login: false, gone }); try { await f(t); } finally { await t.close(); } }, skip = !ready && 'Playwright is not installed';
  for (const file of ['/rules.js', '/config.js', '/device.js']) it(`${file} gets lost once: the page loads itself again`, { skip }, go({ [file]: 1 }, async t => { await shows(t, '.start h2', 'My Finance Kingdom'); t.errors.length = 0; await healthy(t); assert.equal(await t.count('.late'), 0); assert.equal(await t.app.evaluate(() => sessionStorage.getItem('again')), null); }));
  it('it never comes: no endless loading, and after eight seconds a word about it', { skip }, go({ '/rules.js': 99 }, async t => { await until('the second try', () => t.app.evaluate(() => sessionStorage.getItem('again') === '1')); const seen = () => t.app.evaluate(() => getComputedStyle(document.querySelector('.late')).visibility); assert.equal(await seen(), 'hidden'); await until('the words', async () => (await seen()) === 'visible', 12000); assert.equal(await t.count('.start'), 0); }));
});

describe('later on the same device', () => {
  const begin = async t => { await t.way('excel'); await t.choose(EXAMPLE); await t.step('use'); await t.twice('2468'); await t.inside(); await shows(t, '#secTop', '57.8%'); };
  alone('a backup goes to a new device, and own numbers are only deleted after a second tap', async (t, g) => {
    await begin(t); await shows(t, '#secAdvice', 'Save a backup'); const [file] = await Promise.all([t.page.waitForEvent('download'), t.$('#secAdvice [data-act="backup"]').click()]); assert.equal(file.suggestedFilename(), 'my-finance-kingdom-2026-12-21.json'); const saved = await file.path(); await toast(t, 'Backup saved'); await until('the notice to go', async () => !(await t.count('#secAdvice [data-act="backup"]')));
    await t.settings('data'); await press(t, 'reset'); await shows(t, '.ov .shead', 'This deletes everything'); await healthy(t, 'reset'); await press(t, 'go'); await shows(t, '.ov .sfoot', 'Tap again: delete everything'); await shows(t, '#secTop', '57.8%'); await press(t, 'go'); await toast(t, 'Everything is at zero'); await shows(t, '#secTop', 'Your kingdom is empty');
    const n = await openApp(g, { alone: true, login: false }); try { await n.$('.start [data-w="backup"]').click(); const [pick] = await Promise.all([n.page.waitForEvent('filechooser'), n.$('.source [data-s="pick"]').click()]); await pick.setFiles({ name: 'b.json', mimeType: 'application/json', buffer: fs.readFileSync(saved) }); await shows(n, '.source', 'Found in your backup: 14 months, 8 entries'); await n.$('.source [data-s="use"]').click(); await n.pin('1111'); await shows(n, '.lock h2', 'Type it once more'); await n.pin('1111'); await shows(n, '#secTop', '57.8%'); await healthy(n, 'new device'); } finally { await n.close(); }
  });
  alone('the rescue code opens it when the PIN is forgotten', async t => {
    await begin(t); await t.settings('app'); await healthy(t, 'pin part'); await press(t, 'rescue'); const code = (await t.$('.codebox').innerText()).trim(); assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/); await healthy(t, 'code'); await press(t, 'close'); assert.ok(!(await t.kept()).includes(code.replace(/-/g, '')));
    await t.page.reload(); await shows(t, '.lock h2', 'Enter your PIN'); await t.$('.pad [data-k="help"]').click(); await shows(t, '.lock h2', 'Forgot your PIN?'); await healthy(t, 'forgot'); await t.$('.lock [data-f="code"]').fill('AAAA-BBBB-CCCC'); await t.$('.lock .gold').click(); await shows(t, '.lock .err', 'That is not the code. 4 tries left.'); await t.$('.lock [data-f="code"]').fill(' ' + code.toLowerCase()); await t.$('.lock .gold').click();
    await t.twice('9999'); await t.inside(); await shows(t, '#secTop', '57.8%'); await t.page.reload(); await shows(t, '.lock h2', 'Enter your PIN'); await t.pin('2468'); await shows(t, '.lock .err', 'Wrong PIN'); await t.pin('9999'); await t.inside(); await shows(t, '#secTop', '57.8%');
  });
  alone('without the code only a new beginning helps', async t => { await begin(t); await t.page.reload(); await t.$('.pad [data-k="help"]').click(); await t.$('.lock [data-k="over"]').click(); await shows(t, '.lock [data-k="over"]', 'Tap again'); assert.ok(await t.kept()); await t.$('.lock [data-k="over"]').click(); await shows(t, '.start .err', 'cleared'); assert.equal(await t.kept(), null); });
  alone('five wrong PINs close it for five minutes, a new PIN works at once', async t => {
    await begin(t); await t.settings('app'); await press(t, 'pin'); await t.pin('2468'); await shows(t, '.lock h2', 'New PIN'); await t.pin('8642'); await shows(t, '.lock h2', 'New PIN once more'); await t.pin('8642'); await toast(t, 'PIN changed'); await t.page.reload(); for (let i = 4; i > 0; i--) { await t.pin('1111'); await shows(t, '.lock .err', `${i} ${i === 1 ? 'try' : 'tries'} left`); } await t.pin('1111'); await shows(t, '.lock .err', 'Wait 5 minutes'); await t.pin('8642'); await shows(t, '.lock .err', 'Wait 5 minutes'); await t.page.clock.runFor(5 * 60000 + 1000); await t.pin('8642'); await t.inside(); await shows(t, '#secTop', '57.8%');
  });
  alone('two tabs show the same, whichever is faster', async t => {
    await begin(t); const p = await t.ctx.newPage(); p.setDefaultTimeout(8000); await p.clock.install({ time: new Date('2026-12-21T14:30:00Z') }); await p.route('**/*', t.serve); await p.goto('https://kingdom.example/?view=plain'); const say = (where, words) => p.locator(where, { hasText: words }).first().waitFor();
    await say('.lock h2', 'Enter your PIN'); for (const d of '2468') await p.locator(`.pad [data-k="${d}"]`).click(); await say('#secTop', '57.8%'); await p.locator('[data-quick]').fill('tea 20'); await p.locator('#quick button').click(); await say('#secPay', 'Tea'); await shows(t, '#secPay', 'Tea');
    await t.$('[data-quick]').fill('cake 70'); await t.$('#quick button').click(); await say('#secPay', 'Cake'); assert.match(await p.locator('#secPay').innerText(), /Tea/); await t.settings('data'); await press(t, 'reset'); await press(t, 'go'); await press(t, 'go'); await say('#secTop', 'Your kingdom is empty'); await p.close();
  });

});
