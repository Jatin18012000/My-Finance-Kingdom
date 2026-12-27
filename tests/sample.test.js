/** The sample kingdom that shows before the app is joined to a database, and the first day of a new owner with a budget sheet. Everything is invented. */
'use strict';
const { describe, it, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm');
const { openApp, closeBrowser, ready } = require('./browser.js'), { cloud } = require('./cloud.js'), { shows, toast, server, healthy, fill, press, app, until } = require('./steps.js'), K = require('../public/rules.js'), Excel = require('../public/excel.js');
after(closeBrowser);
const PUBLIC = path.join(__dirname, '..', 'public'), SHEET = path.join(PUBLIC, 'sheet', 'example.xlsx'), skip = !ready && 'Playwright is not installed', plain = x => JSON.parse(JSON.stringify(x));
/** sample.js outside of the page */
const store = () => { const window = { KINGDOM: { url: '' } }; vm.runInNewContext(fs.readFileSync(path.join(PUBLIC, 'sample.js'), 'utf8'), { window, Kingdom: K, fetch: async f => ({ json: async () => JSON.parse(fs.readFileSync(path.join(PUBLIC, f), 'utf8')) }), Date, Object, Math, String, JSON }); return window.Store; };
const NOW = '2026-12-21 20:00';

describe('the sample kingdom', () => {
  it('always looks as if it was today', () => {
    const s = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'sample.json'), 'utf8')), fresh = store().fresh;
    for (const day of ['2026-12-21', '2027-02-28', '2027-03-01', '2028-02-29', '2031-08-15']) {
      const raw = fresh(s, day), st = K.state(raw, Date.parse(day + 'T12:00:00Z')), ks = Object.keys(st.months).sort(); assert.equal(ks.at(-1), day.slice(0, 7)); assert.equal(ks.length, 14); assert.ok(raw.entries.every(e => e.d.slice(0, 7) === day.slice(0, 7) && e.d <= day), day);
      assert.equal(st.cfg.emis.filter(e => e.end >= day.slice(0, 7)).length, 2); assert.equal(ks.reduce((n, k) => n + st.months[k].c.stars, 0), 37, 'the same stars'); assert.equal(st.hints.length, 0);
    }
    assert.deepEqual(plain(fresh(s, '2026-12-21').months), s.months);
  });
  it('counts like the real database', async () => {
    const S = store(), g = await cloud({ now: NOW }); await S.ask('unlock', ['1234']); const first = plain(S.raw()); await g.open(); await g.save({ clean: true, settings: first.settings, months: first.months, entries: first.entries });
    const day = K.today(), month = day.slice(0, 7), ops = [['saveEntry', { id: 'typed-abcdef', d: day, n: 'Tea', a: 20, t: 'daily', c: 'Food' }], ['saveMonth', month, [{ n: 'Salary', a: 90000, t: 'income' }, { n: 'Scooter', a: 2400, t: 'emi', e: 'Scooter' }]], ['saveSettings', { settings: { dailyLimit: 8000 }, emis: K.state(S.raw()).cfg.emis.map(e => (e.name === 'Scooter' ? { ...e, was: 'Scooter', name: 'Red scooter' } : e)) }], ['deleteEntry', 'sheet-000002'], ['deleteMonth', Object.keys(first.months).sort()[0]], ['saveEntry', { id: 'typed-abcdef', d: day, n: 'Tea and cake', a: 80, t: 'daily', c: 'Food' }]];
    const PATCH = { saveEntry: p => K.entryPatch(p), saveMonth: (k, i) => K.monthPatch(k, i), saveSettings: p => K.settingsPatch(raw(), p), deleteEntry: id => ({ gone: [id] }), deleteMonth: k => ({ months: { [k]: null } }) }; let real = await g.open(); const raw = () => real.raw;
    for (const [what, ...args] of ops) { const mine = await S.ask(what, args); await g.save(PATCH[what](...args)); real = await g.open(); const a = plain(mine), b = plain(K.state(real.raw)); for (const s of [a, b]) { delete s.made; delete s.pulse; delete s.cfg.worth; for (const k of Object.keys(s.entries)) s.entries[k].sort((x, y) => (x.id < y.id ? -1 : 1)); } assert.deepEqual(a, b, what); }
    assert.ok(K.state(S.raw()).months[month].items.some(i => i.e === 'Red scooter'), 'a new name of an EMI also counts in the months');
  });
  it('any four digits open it, it says what it is, and nothing leaves the page', { skip }, async () => {
    const g = await cloud({ now: NOW }), t = await openApp(g, { login: false, sample: true }); try {
      await shows(t, '.lock h2', 'The sample kingdom'); await shows(t, '.lock .note', 'type any four digits'); await healthy(t, 'gate'); await t.pin('0000'); await shows(t, '#secAdvice', 'This is a sample kingdom'); assert.match(await t.$('#secAdvice a').first().getAttribute('href'), /^https:\/\/github\.com\/Jatin18012000\/my-finance-kingdom/); await shows(t, '#secTop', '57.8%'); await healthy(t, 'sample');
      await t.$('[data-quick]').fill('tea 20'); await t.$('#quick button').click(); await toast(t, '₹20 added: Tea'); await t.act('settings').first().click(); await t.$('.ov details[data-sec="app"] summary').click(); await press(t, 'lock'); await shows(t, '.lock h2', 'The sample kingdom'); await t.pin('1111'); await shows(t, '#secPay', 'Tea');
      assert.deepEqual(t.calls, [], 'no database, no server'); await t.page.reload(); await shows(t, '.lock h2', 'The sample kingdom'); await t.pin('2222'); await shows(t, '#secPay', 'Movie'); assert.doesNotMatch(await t.$('#secPay').innerText(), /Tea/, 'a new visit starts from the beginning'); await healthy(t, 'again');
    } finally { await t.close(); }
  });
});

describe('the first day with a budget sheet', () => {
  const bring = async (t, file) => { const [pick] = await Promise.all([t.page.waitForEvent('filechooser'), press(t, 'sheet')]); await pick.setFiles(file); };
  it('a new owner brings everything in at once', { skip }, async () => {
    const g = await cloud({ now: NOW }), t = await openApp(g); try {
      await t.enter(); await shows(t, '#secTop', 'Start this month'); await t.$('#secTop [data-act="settings"][data-arg="data"]').click(); await shows(t, '.ov [data-sec="data"][open]', 'Bring in a sheet'); await healthy(t, 'data'); assert.equal(await t.$('.ov a[download]').getAttribute('href'), '/sheet/my-finance-sheet.xlsx');
      await bring(t, SHEET); await shows(t, '.ov .found', '14 months, 8 entries, 3 EMIs, 2 cards, 2 people, 8 things you own or owe, 1 chest'); await healthy(t, 'found'); assert.equal(Object.keys((await server(g)).months).length, 0, 'nothing is saved before the second tap'); await press(t, 'sheet'); await toast(t, 'Your numbers are in');
      const st = await server(g); assert.equal(Object.keys(st.months).length, 14); assert.equal(st.months['2026-12'].c.left, 36420); assert.deepEqual(st.cfg.emis.map(e => e.name), ['Home loan', 'Laptop', 'Scooter']); assert.equal(st.cfg.assets.length, 8); assert.equal(st.entries['2026-12'].length, 8); await shows(t, '#secTop', '57.8%'); await healthy(t, 'in');
    } finally { await t.close(); }
  });
  app('a mistake in the sheet changes nothing, and is easy to find', { now: NOW }, async (t, g) => {
    await t.enter(); const before = await server(g); await t.act('settings').first().click(); await t.$('.ov details[data-sec="data"] summary').click();
    const sheet = Excel.book([['Month lines', [12, 12, 12, 12], [['Month', 'Name', 'Amount', 'Type'], ['Dec 2026', 'Salary', 50000, 'Income'], ['Dec 2026', 'Gym', 900, 'Sport']]]]); await bring(t, { name: 'my-budget.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from(sheet) });
    await shows(t, '.ov .found', 'One thing needs a look. Nothing was changed.'); await shows(t, '.ov .found li', 'Month lines, row 3: the type "Sport" is not known.'); await healthy(t, 'problems'); await bring(t, { name: 'holiday.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }); await shows(t, '.ov .sfoot .err', 'That file is not a budget sheet.'); assert.deepEqual((await server(g)).months, before.months);
    await press(t, 'close'); await until('the form to close', async () => !(await t.count('.ov')));
  });
});
