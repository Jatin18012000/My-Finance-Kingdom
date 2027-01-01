/**
 * The forms of the real page: adding an amount, months, settings, Muse. Everything in here is invented.
 * Needs Playwright with Chromium, otherwise these tests are skipped.
 */
'use strict';
const { describe, after } = require('node:test'), assert = require('node:assert/strict');
const { closeBrowser } = require('./browser.js'), { sample, typeIn, MONTHS, SETTINGS } = require('./sample.js'), { cloud } = require('./cloud.js'), Kingdom = require('../public/rules.js');
const { pressTwice, again, rs, until, shows, toast, server, names, healthy, app, fill, press, formSays, formGone } = require('./steps.js'), Safe = require('../public/safe.js');

const DEC = '2026-12', stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
const list = async (g, k = DEC) => (await server(g)).entries[k] || [], sums = async (g, k = DEC) => (await server(g)).months[k].c;
const months = async g => (await g.open()).raw.months;
const add = async (t, tile) => { await t.act('add').click(); if (tile) await press(t, 'kind', tile); };
const picked = (t, what) => t.$(`.ov [data-do="${what}"][aria-pressed="true"]`).evaluateAll(l => l.map(x => x.dataset.arg));
const field = (t, f) => t.$(`.ov [data-f="${f}"]`).inputValue();
const effect = (t, words) => until(`"${words}" in the form`, async () => (await t.app.locator('.ov .effect').innerText()).replace(/\s+/g, ' ').includes(words), 3000);
/** The line of totals on top of the month form, and the same line made from the script's own result. */
const live = t => t.$('.ov .tot span').allInnerTexts();
const result = c => [`In ${rs(c.inc + c.bonus + c.carry)}`, `Out ${rs(c.exp)}`, ...(c.inv ? [`Invested ${rs(c.inv)}`] : []), `Left ${rs(c.left)}`, `${c.pct.toFixed(1)}% ${stars(c.stars)}`];
const line = (t, name) => t.$(`.ov .erow:has(input[data-f="n"][value="${name}"])`);
const newLine = async (t, type, n, a) => { await t.$(`.ov .chips [data-do="add"][data-arg="${type}"]`).click(); if (n) await t.$(`.ov .egrp[data-t="${type}"] [data-f="n"]`).fill(n); await t.$(`.ov .egrp[data-t="${type}"] [data-f="a"]`).fill(a); };

describe('adding an amount', { concurrency: 4 }, () => {
  after(closeBrowser);

  /* tile, amount, button to press, name to type, what changes in December */
  const TILES = [
    ['daily', '250', ['cat', 'Food'], 'Tea', { daily: 250 }],
    ['invest', '2,000', ['own'], 'PPF', { inv: 2000, sip: 2000 }],
    ['epf', '4,000', null, '', { inv: 400, pf: 400 }], /* the line PF says 3,600: what you add counts instead */
    ['income', '62,000', null, '', {}], /* exactly the salary, so it is the same money */
    ['emi', '1,990', null, '', {}],
    ['card', '7,000', ['pick', 'Canara card'], '', { card: 7000 }],
    ['bill', '1,200', ['own'], 'Water', { bill: 1200 }],
    ['oneoff', '800', null, 'Gift for Ravi', { oneoff: 800 }],
    ['bonus', '5,000', null, 'Diwali bonus', { bonus: 5000 }]
  ];
  app('every tile puts the amount where it belongs, and the form tells beforehand what it changes', {}, async (t, g) => {
    await t.enter();
    assert.equal(await (async () => { await add(t); const n = await t.count('.ov .tile'); await press(t, 'close'); await formGone(t); return n; })(), TILES.length);
    for (const [tile, a, tap, n, change] of TILES) {
      const before = (await sums(g)), count = (await list(g)).length;
      await add(t, tile); await fill(t, { a }); if (tap) await press(t, ...tap); if (n) await fill(t, { n });
      const told = (await t.app.locator('.ov .effect').innerText()).replace(/\s+/g, ' ');
      await press(t, 'save'); await toast(t, `₹${a} added`); await formGone(t); await healthy(t, tile);
      const c = (await sums(g)); assert.equal((await list(g)).length, count + 1, tile);
      for (const k of ['inc', 'bonus', 'carry', 'emi', 'card', 'bill', 'daily', 'oneoff', 'inv', 'pf', 'sip']) assert.equal(c[k] - before[k], change[k] || 0, `${tile}: ${k}`);
      assert.ok(told.endsWith(`Left in December: ${rs(c.left)} · ${c.pct.toFixed(1)}% saved ${stars(c.stars)}`), `${tile}: ${told}`);
    }
    const got = (await list(g)).slice(-TILES.length).map(e => [e.t, e.n, e.c]).sort((x, y) => (String(x) < String(y) ? -1 : 1));
    assert.deepEqual(got, [['bill', 'Water', undefined], ['bonus', 'Diwali bonus', undefined], ['card', 'Canara card', undefined], ['daily', 'Tea', 'Food'], ['emi', 'Cycle for Asha', undefined], ['income', 'Salary', undefined], ['invest', 'PF', undefined], ['invest', 'PPF', undefined], ['oneoff', 'Gift for Ravi', undefined]]);
  });

  app('is it the same money as in the month, or extra?', {}, async (t, g) => {
    const base = (await sums(g)).emi; await t.enter(); await add(t, 'emi'); await press(t, 'pick', 'Cycle for Asha');
    assert.equal(await field(t, 'a'), '1,990', 'the usual amount is filled in');
    await shows(t, '.ov .asks', 'Cycle for Asha is already in December with ₹1,990. Is this the same money?'); assert.deepEqual(await picked(t, 'top'), ['']);
    await effect(t, 'Cycle for Asha in December: still ₹1,990');
    await press(t, 'top', '1'); await effect(t, 'Cycle for Asha in December: ₹1,990 now, ₹3,980 after this');
    await press(t, 'save'); await toast(t, '₹1,990 added'); await formGone(t); assert.equal((await sums(g)).emi, base + 1990);
    const e = (await list(g)).find(x => x.n === 'Cycle for Asha'); assert.equal(e.top, true); assert.match(await t.text(`.pay[data-arg="${e.id}"]`), /on top/);
    await t.act('entry', e.id).click(); assert.deepEqual(await picked(t, 'top'), ['1']); await press(t, 'top', ''); await press(t, 'save'); await toast(t, '₹1,990 saved'); await formGone(t);
    assert.equal((await sums(g)).emi, base); assert.match(await t.text(`.pay[data-arg="${e.id}"]`), /counted once/);
    /* the laptop is paid already, so there is nothing to ask: more money is more money */
    await add(t, 'emi'); await fill(t, { a: '300' }); await press(t, 'pick', 'Laptop'); assert.equal(await field(t, 'a'), '300'); assert.equal(await t.count('.ov .asks [data-do="top"]'), 0);
    await effect(t, 'Laptop in December: ₹5,300 now, ₹5,600 after this'); await press(t, 'save'); await formGone(t); assert.equal((await sums(g)).emi, base + 300);
  });

  app('an amount that fits exactly one line picks it, and lets go again', {}, async t => {
    await t.enter(); await add(t, 'emi'); await fill(t, { a: '14200' }); assert.deepEqual(await picked(t, 'pick'), ['Home loan']);
    await fill(t, { a: '14201' }); assert.deepEqual(await picked(t, 'pick'), []);
    await press(t, 'save'); await formSays(t, 'Which one is it? Pick it, or choose “Something else”.');
    await press(t, 'pick', 'Laptop'); await fill(t, { a: '14200' }); assert.deepEqual(await picked(t, 'pick'), ['Laptop'], 'what you picked yourself stays');
    await press(t, 'kind', 'income'); assert.deepEqual(await picked(t, 'pick'), []); await fill(t, { a: '1,990' }); assert.deepEqual(await picked(t, 'pick'), ['Asha']);
  });

  app('a name that is already a bill of this month is pointed out', {}, async (t, g) => {
    await t.enter(); await add(t); await fill(t, { a: '4000', n: 'nani' });
    await shows(t, '.ov .asks', 'Nani is already in December under Fixed bills and support, with ₹4,000.'); await press(t, 'near');
    assert.deepEqual([await picked(t, 'kind'), await picked(t, 'pick')], [['bill'], ['Nani']]); assert.equal(await field(t, 'a'), '4,000', 'the amount stays');
    await press(t, 'save'); await formGone(t); assert.deepEqual((await list(g)).filter(e => e.n === 'Nani').map(e => [e.t, e.a]), [['bill', 4000], ['bill', 500], ['bill', 4000]]);
  });

  app('a card bill: paid in full, or a part now and the rest later', { months: { ...MONTHS, 'Dec 2026': [...MONTHS['Dec 2026'], ['Axis card', 9000, 'Card', '', 'No']] }, entries: [] }, async (t, g) => {
    const box = () => t.$('.ov [data-f="full"]'), card = async () => (await server(g)).months[DEC].items.find(i => i.n === 'Axis card');
    await t.enter(); await shows(t, '.quest.no', 'Win every card raid');
    await add(t, 'card'); await press(t, 'pick', 'Axis card'); assert.equal(await field(t, 'a'), '9,000'); assert.equal(await box().isChecked(), true);
    await fill(t, { a: '3000' }); assert.equal(await box().isChecked(), false, 'less than the bill is a part'); await effect(t, 'Axis card in December: ₹9,000 now, ₹3,000 after this');
    await press(t, 'save'); await toast(t, '₹3,000 added'); await formGone(t); assert.deepEqual([(await card()).a, (await card()).unpaid], [3000, true]); await shows(t, '#secPay .pay', 'part payment');
    await add(t, 'card'); await press(t, 'pick', 'Axis card'); await fill(t, { a: '6000' }); assert.equal(await box().isChecked(), true, 'together it is the whole bill');
    await press(t, 'save'); await toast(t, '₹6,000 added'); await formGone(t); assert.deepEqual([(await card()).a, (await card()).unpaid], [9000, undefined]); await shows(t, '.quest.ok', 'Win every card raid');
    await add(t, 'card'); await press(t, 'pick', 'Canara card'); await fill(t, { a: '500' }); await box().uncheck(); await fill(t, { a: '600' }); assert.equal(await box().isChecked(), false, 'what you ticked yourself stays');
  });

  app('save and add another keeps the tile and the day', {}, async (t, g) => {
    await t.enter(); const n = (await list(g, DEC)).length; await add(t);
    await fill(t, { a: '20', n: 'Bus', d: '2026-12-10' }); await press(t, 'cat', 'Transport'); await press(t, 'again');
    await shows(t, '.ov .shead', '₹20 added. Type the next one.');
    assert.deepEqual([await field(t, 'a'), await field(t, 'n'), await field(t, 'd')], ['', '', '2026-12-10']); assert.equal(await t.app.evaluate(() => document.activeElement.dataset.f), 'a', 'ready to type');
    await press(t, 'kind', 'oneoff'); await fill(t, { a: '700', n: 'Cake' }); await press(t, 'again'); await shows(t, '.ov .shead', '₹700 added'); assert.deepEqual(await picked(t, 'kind'), ['oneoff']);
    await press(t, 'close'); await formGone(t);
    assert.deepEqual((await list(g)).slice().filter(e => /^(Bus|Cake)$/.test(e.n)).map(e => [e.n, e.a, e.d, e.t, e.c]), [['Bus', 20, '2026-12-10', 'daily', 'Transport'], ['Cake', 700, '2026-12-10', 'oneoff', undefined]]); assert.equal((await list(g)).length, n + 2);
  });

  app('an amount can be changed, moved to another month and deleted', {}, async (t, g) => {
    await t.enter(); const e = (await list(g)).at(-1), daily = (await sums(g)).daily;
    await t.act('entry', e.id).click(); await shows(t, '.ov h2', 'Change this amount'); assert.deepEqual([await field(t, 'n'), await field(t, 'd'), await picked(t, 'cat')], [e.n, e.d, [e.c]]);
    await fill(t, { a: String(e.a + 100), n: 'Haircut and shave' }); await press(t, 'cat', 'Health'); await press(t, 'save'); await toast(t, `₹${e.a + 100} saved`); await formGone(t);
    assert.deepEqual((await list(g)).filter(x => x.id === e.id).map(x => [x.n, x.a, x.c]), [['Haircut and shave', e.a + 100, 'Health']]); assert.equal((await sums(g)).daily, daily + 100);
    await t.act('entry', e.id).click(); await fill(t, { d: '2026-11-15' }); await effect(t, 'Left in November'); await press(t, 'save'); await toast(t, `₹${e.a + 100} saved in November`); await formGone(t);
    assert.ok(!(await list(g)).some(x => x.id === e.id)); assert.ok((await list(g, '2026-11')).some(x => x.id === e.id)); assert.equal(await t.count(`.pay[data-arg="${e.id}"]`), 0);
    await t.act('month', '2026-11').click(); await t.act('entry', e.id).click(); await press(t, 'drop'); await shows(t, '.ov [data-do="drop"]', 'Tap again to delete'); assert.ok((await list(g, '2026-11')).some(x => x.id === e.id));
    await pressTwice(t, 'drop'); await toast(t, 'Deleted'); await formGone(t); assert.ok(!(await list(g, '2026-11')).some(x => x.id === e.id));
  });

  app('it is added once, even when the answer got lost', {}, async (t, g) => {
    await t.enter(); await add(t); await fill(t, { a: '1,250.50', n: 'Vegetables for the party' }); await press(t, 'cat', 'Groceries');
    t.lose = true; await press(t, 'save'); await formSays(t, 'No connection');
    await press(t, 'save'); await toast(t, '₹1,250.50 added'); await formGone(t);
    assert.deepEqual((await list(g)).filter(e => /party/.test(e.n)).map(e => [e.a, e.c, e.t, e.d]), [[1250.5, 'Groceries', 'daily', '2026-12-21']]);
  });

  app('slips are explained, and nothing is saved', {}, async (t, g) => {
    await t.enter(); const n = (await list(g)).length; await add(t);
    await press(t, 'save'); await formSays(t, 'Type the amount.'); assert.equal(await t.app.evaluate(() => document.activeElement.dataset.f), 'a');
    await fill(t, { a: '90', d: '' }); await press(t, 'save'); await formSays(t, 'Pick the day.');
    await fill(t, { d: '2046-12-20' }); await press(t, 'save'); await formSays(t, 'Check the day. It is too far from today.');
    await fill(t, { d: '2026-12-20' }); await press(t, 'own'); await press(t, 'save'); await formSays(t, 'Type the new kind, or pick one above.');
    await press(t, 'kind', 'bill'); await press(t, 'save'); await formSays(t, 'Which one is it?');
    await press(t, 'close'); await formSays(t, 'You have changes that are not saved'); await press(t, 'close'); await formGone(t);
    assert.equal((await list(g)).length, n);
  });

  app('a new kind of spending is offered from then on', {}, async (t, g) => {
    await t.enter(); await add(t); await press(t, 'own'); assert.equal(await t.app.evaluate(() => document.activeElement.dataset.f), 'c');
    await fill(t, { a: '640', c: 'Travel', n: 'Train ticket' }); await press(t, 'save'); await toast(t, '₹640 added'); await formGone(t);
    assert.equal((await list(g)).at(-1).c, 'Travel'); await shows(t, '#secKinds [data-act="more"]', 'Show all 9 kinds'); await t.act('more', 'kinds').click(); await shows(t, '#secKinds .kind', /Travel\s*1 entry/);
    await add(t); assert.equal(await t.count('.ov [data-do="cat"][data-arg="Travel"]'), 1); await press(t, 'close');
  });

  app('while you look at another month, the new amount goes there', {}, async (t, g) => {
    await t.enter(); await t.act('month', '2026-11').click(); await add(t); assert.equal(await field(t, 'd'), '2026-11-30');
    await fill(t, { a: '70', n: 'Forgotten tea' }); await press(t, 'save'); await toast(t, '₹70 added'); await formGone(t);
    assert.ok((await list(g, '2026-11')).some(e => e.n === 'Forgotten tea')); await shows(t, '.mname', 'November 2026');
  });

  app('a refund and money carried over, open the right way', { g: () => sample({ entries: [['2026-12-08', 'Shoes back', -500, 'Daily', 'Shopping'], ['2026-12-01', 'Left from November', 700, 'Carried over'], ['2026-12-02', 'Shoes', 1500, 'Daily', 'Shopping']] }) }, async (t, g) => {
    await t.enter(); const all = await list(g), id = n => all.find(e => e.n === n).id;
    assert.match(await t.text('.pay:has-text("Shoes back")'), /-₹500/); await t.act('entry', id('Shoes back')).click(); assert.equal(await t.text('.ov .amt span'), '−₹'); assert.equal(await field(t, 'a'), '500');
    await fill(t, { a: '600' }); await press(t, 'save'); await formGone(t); assert.equal((await sums(g)).daily, 900);
    assert.match(await t.text('.pay:has-text("Left from November")'), /Carried over \+₹700/); await t.act('entry', id('Left from November')).click(); assert.deepEqual(await picked(t, 'kind'), ['carry']);
    await fill(t, { a: '750' }); await press(t, 'save'); await formGone(t); assert.equal((await sums(g)).carry, 750);
  });

  app('EPF without any line yet gets its own name and stays out of the farms', { g: () => cloud() }, async (t, g) => {
    await t.enter(); await add(t, 'epf'); assert.equal(await t.count('.ov [data-f="n"]'), 0, 'only the amount is needed'); await fill(t, { a: '1800' }); await press(t, 'save'); await toast(t, '₹1,800 added'); await formGone(t);
    const m = (await server(g)).months[DEC]; assert.deepEqual([m.started, m.c.inv, m.c.pf, m.c.sip], [false, 1800, 1800, 0]); assert.equal((await list(g))[0].n, 'EPF'); await shows(t, '#secPay .pay', 'EPF'); await shows(t, '#secAdvice', 'Start December');
  });

  app('filters and kinds show exactly what they say', {}, async (t, g) => {
    await t.enter();
    const s = (await server(g)), all = s.entries[DEC], shown = () => t.count('#secPay .pay'), more = async () => { if (await t.count('[data-act="more"][data-arg="all"]')) await t.act('more', 'all').click(); };
    assert.equal(await shown(), 10, 'ten to begin with'); await more(); assert.equal(await shown(), all.length);
    for (const [id, f] of [['out', e => !['income', 'bonus', 'carry', 'invest'].includes(e.t)], ['invest', e => e.t === 'invest'], ['in', e => ['income', 'bonus', 'carry'].includes(e.t)]]) {
      const n = all.filter(f).length; assert.ok(n > 0, id);
      assert.equal(await t.text(`.fchip[data-arg="${id}"] i`), String(n)); await t.act('filter', id).click(); await more(); assert.equal(await shown(), n, id);
    }
    const top = s.months[DEC].items.filter(i => i.t === 'daily').sort((a, b) => b.a - a.a)[0];
    await t.act('cat', top.n).click(); await more(); assert.equal(await shown(), top.k);
    const sum = (await t.$('#secPay .pa').allInnerTexts()).reduce((a, x) => a + Number(x.split('\n')[0].replace(/[^\d.]/g, '')), 0); assert.equal(Math.round(sum * 100), Math.round(top.a * 100));
    await t.$('#payChips [data-act="cat"]').click(); await more(); assert.equal(await shown(), all.length);
  });

  app('months of long ago are all there', { g: () => sample({ months: { ...MONTHS, 'Jul 2026': MONTHS['Aug 2026'] }, entries: [7, 8, 9, 10, 11, 12].flatMap(m => ['05', '11'].map(d => [`2026-${String(m).padStart(2, '0')}-${d}`, `Shop of month ${m}`, m * 10, 'Daily', 'Food'])) }) }, async (t, g) => {
    await t.enter(); await t.act('month', '2026-07').click(); await shows(t, '#secPay .pay', 'Shop of month 7'); assert.equal(await t.count('#secPay .pay'), 2);
    await t.act('month', '2026-12').click(); await add(t); await fill(t, { a: '11', n: 'Old tea', d: '2026-08-20' }); await effect(t, 'Left in August'); await press(t, 'save'); await toast(t, '₹11 added in August'); await formGone(t);
    assert.equal((await sums(g, '2026-08')).daily, (await sums(g, '2026-07')).daily + 20 + 11);
  });
});

describe('months, settings and Muse', { concurrency: 4 }, () => {
  after(closeBrowser);

  /* ---------- months ---------- */
  app('the totals in the month form are the ones you get after saving', {}, async (t, g) => {
    await t.enter();
    const s = (await server(g));
    for (const k of Object.keys(s.months)) {
      await t.act('month', k).click(); await t.act('edit', k).click();
      assert.deepEqual(await live(t), result(s.months[k].c), k);
      await press(t, 'close'); await formGone(t);
    }
    await t.act('edit', DEC).click(); assert.equal(await line(t, 'Nani').locator('.also').innerText(), 'You added ₹500 on top of this.');
    await line(t, 'Nani').locator('[data-f="a"]').fill('4500'); assert.equal(await line(t, 'Nani').locator('.also').innerText(), 'You added ₹4,000 for this one by one. That counts instead. You added ₹500 on top of this.');
    await line(t, 'PF').locator('[data-do="drop"]').click(); await newLine(t, 'oneoff', 'Gift', '1250');
    const before = await live(t);
    await press(t, 'save'); await toast(t, 'December saved'); await formGone(t);
    const m = (await server(g)).months[DEC];
    assert.deepEqual(before, result(m.c));
    assert.equal(m.c.oneoff, s.months[DEC].c.oneoff + 1250); assert.equal(m.c.bill, s.months[DEC].c.bill); assert.equal(m.c.pf, 0); assert.ok(!m.lines.some(i => i.n === 'PF')); assert.equal((await list(g)).length, s.entries[DEC].length, 'what you added one by one is untouched');
  });

  app('starting January copies what is fixed and leaves out what has ended', {}, async (t, g) => {
    await t.enter(); await t.act('start', '2027-01').click();
    await shows(t, '.ov h2', 'Start January 2027'); await shows(t, '.ov .shead', 'copied from December'); await shows(t, '.ov .shead', 'Everyday spending is not here');
    const found = await t.$('.ov .erow [data-f="n"]').evaluateAll(l => l.map(x => x.value));
    assert.deepEqual(found.sort(), ['Asha', 'Cycle for Asha', 'Home loan', 'Laptop', 'Nani', 'PF', 'Salary']);
    await press(t, 'save'); await toast(t, 'January started'); await formGone(t);
    assert.deepEqual((await months(g))['2027-01'].sort((a, b) => (a.n < b.n ? -1 : 1)), [{ n: 'Asha', a: 1990, t: 'income' }, { n: 'Cycle for Asha', a: 1990, t: 'emi', e: 'Cycle for Asha' }, { n: 'Home loan', a: 14200, t: 'emi', e: 'Home loan' }, { n: 'Laptop', a: 5300, t: 'emi', e: 'Laptop' }, { n: 'Nani', a: 4000, t: 'bill' },
      { n: 'PF', a: 3600, t: 'invest' }, { n: 'Salary', a: 62000, t: 'income' }]);
    await shows(t, '.mname', 'January 2027'); await shows(t, '#secTop', 'planned'); assert.equal(await t.count('.celebrate'), 0, 'nothing is won yet');
    await add(t); assert.equal(await field(t, 'd'), '2027-01-01'); await press(t, 'close');
  });

  app('a new star is celebrated, but not for money that has only just come in', {}, async (t, g) => {
    await t.enter(); assert.equal((await sums(g)).stars, 2); await add(t, 'bonus'); await fill(t, { a: '10000', n: 'Festival bonus' }); await press(t, 'save'); await toast(t, '₹10,000 added'); await formGone(t); assert.equal((await sums(g)).stars, 3); assert.equal(await t.count('.celebrate'), 0);
    await t.act('entry', (await list(g)).find(e => e.n === 'Festival bonus').id).click(); await pressTwice(t, 'drop'); await formGone(t); assert.equal((await sums(g)).stars, 2);
    await t.act('edit', DEC).click(); await newLine(t, 'bonus', 'Festival bonus', '10000');
    await Promise.all([shows(t, '.celebrate', 'December now has 3★'), press(t, 'save')]);
  });

  app('a line without a name is not lost, and leaving with changes asks once', {}, async (t, g) => {
    await t.enter(); const was = (await sums(g)).oneoff; await t.act('edit', DEC).click(); await newLine(t, 'oneoff', '', '700');
    await press(t, 'save'); await formSays(t, 'Give the line with ₹700 a name.');
    await press(t, 'close'); await formSays(t, 'You have changes that are not saved');
    await press(t, 'close'); await formGone(t);
    assert.equal((await sums(g)).oneoff, was);
  });

  app('deleting a month takes two taps and the PIN', {}, async (t, g) => {
    await t.enter(); await t.act('month', '2026-09').click(); await t.act('edit', '2026-09').click();
    await press(t, 'wipe'); await shows(t, '.ov [data-do="wipe"]', 'Tap again to delete it');
    assert.ok((await months(g))['2026-09']);
    await pressTwice(t, 'wipe'); await again(t); await toast(t, 'September deleted'); await formGone(t);
    assert.deepEqual(Object.keys(await months(g)).sort(), ['2026-08', '2026-10', '2026-11', '2026-12']);
  });

  app('nothing there yet: a welcome page, then the first month', { g: () => cloud() }, async (t, g) => {
    await t.enter(); await shows(t, '#secTop', 'Start this month with your salary'); await healthy(t, 'welcome page');
    await t.act('start', DEC).click(); await shows(t, '.ov .shead', 'Type what comes in and what is fixed');
    await line(t, 'Salary').locator('[data-f="a"]').fill('50000'); await newLine(t, 'emi', 'Scooter', '3,200');
    await press(t, 'save'); await toast(t, 'December started'); await formGone(t);
    const c = (await sums(g)); assert.deepEqual([c.inc, c.emi, c.left], [50000, 3200, 46800]);
    await shows(t, '#secAdvice', '1 EMI not in Settings yet');
  });

  /* ---------- settings ---------- */
  app('settings: only what you changed is sent, and mistakes are explained', {}, async (t, g) => {
    await t.enter(); await t.act('settings').click(); await t.$('details[data-sec="goals"] summary').click();
    await fill(t, { dailyLimit: '9,000' }); await press(t, 'save'); await toast(t, 'Settings saved'); await formGone(t);
    assert.deepEqual(t.calls.filter(c => c[0] === 'kingdom_save').pop()[1], { p: { settings: { values: { dailyLimit: 9000 } }, today: '2026-12-21' } });
    await shows(t, '#secQuests', 'Daily expenses ≤ ₹9,000');

    await t.act('settings').click(); await t.$('details[data-sec="stars"] summary').click(); await fill(t, { star2: '5' }); await press(t, 'save'); await formSays(t, 'Each star needs a higher %'); await fill(t, { star2: '20' });
    await t.$('details[data-sec="emis"] summary').click(); await press(t, 'more', 'emi');
    const card = t.$('.ov .ecard[data-kind="emi"]').last(), set = (f, v) => card.locator(`[data-f="${f}"]`).fill(v), says = async words => { await press(t, 'save'); await formSays(t, words); };
    await says('Give this EMI a name.'); await set('name', 'Washing machine');
    await says('How much is Washing machine each month?'); await set('amt', '1,100');
    await says('Which month is the last one for Washing machine?'); await set('end', '2026-10');
    await says('Washing machine ends before it starts.'); await set('end', '2027-06'); await set('name', 'laptop EMI');
    await says('Two EMIs are called Laptop.'); await set('name', 'Washing machine'); await set('dueDay', '7');
    await press(t, 'save'); await toast(t, 'Settings saved'); await formGone(t);
    const sent = t.calls.filter(c => c[0] === 'kingdom_save').pop()[1].p.settings; assert.deepEqual([Object.keys(sent).sort(), sent.values], [['emis', 'values'], {}]);
    assert.deepEqual((await server(g)).cfg.emis.map(e => [e.name, e.amt, e.start, e.end, e.dueDay]).pop(), ['Washing machine', 1100, DEC, '2027-06', 7]);
    await shows(t, '#secArmies', 'Washing machine');
    await add(t, 'emi'); await press(t, 'pick', 'Washing machine'); assert.equal(await field(t, 'a'), '1,100', 'the new EMI can be paid at once'); await press(t, 'close'); await press(t, 'close');
  });

  app('a card needs a name and a due day, nothing else', {}, async (t, g) => {
    await t.enter(); await t.act('settings').click(); await t.$('details[data-sec="cards"] summary').click(); await press(t, 'more', 'card');
    const card = t.$('.ov .ecard[data-kind="card"]').last(); assert.deepEqual(await card.locator('[data-f]').evaluateAll(l => l.map(x => x.dataset.f)), ['n', 'dueDay']);
    await press(t, 'save'); await formSays(t, 'Type a name here, or remove it with ✕.'); await card.locator('[data-f="n"]').fill('ZenCard'); await card.locator('[data-f="dueDay"]').fill('9'); await press(t, 'save'); await toast(t, 'Settings saved'); await formGone(t);
    assert.deepEqual((await server(g)).cfg.cards, [{ n: 'Axis card', dueDay: 4 }, { n: 'Canara card', dueDay: 26 }, { n: 'ZenCard', dueDay: 9 }]); await shows(t, '#secBills', 'ZenCard');
  });

  app('a person gets a new name everywhere', {}, async (t, g) => {
    await t.enter(); await t.act('settings').click(); await t.$('details[data-sec="people"] summary').click();
    await t.$('.ecard[data-kind="ally"] [data-f="name"]').first().fill('Asha S'); await press(t, 'save'); await toast(t, 'Settings saved');
    const cfg = (await server(g)).cfg; assert.equal(cfg.allies[0].name, 'Asha S'); assert.equal(cfg.emis.find(e => e.name === 'Cycle for Asha').by, 'Asha S');
  });

  app('EMIs found in your months are offered, and become armies', { setup: false }, async (t, g) => {
    await t.enter(); await t.act('settings', 'emis').click();
    assert.equal(await t.count('.ov .ecard[data-kind="emi"]'), 4);
    await press(t, 'save'); await formSays(t, /Which month is the last one for/);
    const cards = t.$('.ov .ecard[data-kind="emi"]'); for (let i = 0; i < 4; i++) await cards.nth(i).locator('[data-f="end"]').fill(['2039-01', '2027-01', '2026-10', '2027-10'][i]);
    await press(t, 'save'); await toast(t, 'Settings saved'); await formGone(t);
    const s = (await server(g)); assert.equal(s.cfg.emis.length, 4); assert.equal(s.hints.length, 0);
    assert.equal(await t.count('#secArmies .army'), 4); assert.ok(!(await t.app.locator('#secAdvice').innerText()).includes('not in Settings'));
  });

  app('on a Mac: the PIN from the keyboard, and months typed as words', { size: 'mac' }, async (t, g) => {
    await t.page.keyboard.type('482193', { delay: 20 }); await t.quiet();
    await t.act('settings').click(); await t.$('.ov summary').filter({ hasText: 'EMIs' }).click(); await press(t, 'more', 'emi');
    /* Safari on a Mac has no month picker: it shows a plain text box */
    const asText = () => t.app.evaluate(() => document.querySelectorAll('.ov input[type="month"]').forEach(x => { const v = x.value; x.type = 'text'; x.value = v; })); await asText();
    const last = t.$('.ov .ecard[data-kind="emi"]').last(), type = async (first, end) => { await last.locator('[data-f="start"]').fill(first); await last.locator('[data-f="end"]').fill(end); await press(t, 'save'); };
    await last.locator('[data-f="name"]').fill('Bike'); await last.locator('[data-f="amt"]').fill('1500');
    await type('Nov 2026', ''); await formSays(t, /^Which month is the last one for Bike\?$/);
    for (const wrong of ['soon', '13/2027', 'Jan', '27', 'Foo 2027']) { await type('Nov 2026', wrong); await formSays(t, 'Which month is the last one for Bike? Type it like Jan 2027.'); }
    await type('Nov 2026', 'Oct-26'); await formSays(t, 'Bike ends before it starts.');
    await type('Nov-26', 'Jan-27'); await toast(t, 'Settings saved'); await formGone(t);
    const saved = async () => { const e = (await server(g)).cfg.emis.find(x => x.name === 'Bike'); return [e.start, e.end]; }; assert.deepEqual(await saved(), ['2026-11', '2027-01']);
    for (const [first, end] of [['11/2026', 'October 2027'], ['2026/11', '10/27'], ['nov 26', "Oct '27"], ['2026-11', '2027-10']]) {
      await t.act('settings', 'emis').click(); await asText(); await type('Dec 2026', 'Dec 2026'); await toast(t, 'Settings saved'); await formGone(t); assert.deepEqual(await saved(), ['2026-12', '2026-12']);
      await t.act('settings', 'emis').click(); await asText(); await type(first, end); await toast(t, 'Settings saved'); await formGone(t); assert.deepEqual(await saved(), ['2026-11', '2027-10'], `${first} to ${end}`);
    }
  });

  app('a hidden notice stays hidden', { setup: false }, async t => {
    await t.enter(); assert.match(await t.text('#secAdvice'), /not in Settings yet/); await t.act('hide', 'hints').click();
    assert.ok(!(await t.app.locator('#secAdvice').innerText()).includes('not in Settings'));
    await t.page.reload(); await t.app.waitForSelector('.lock'); await t.enter();
    assert.ok(!(await t.app.locator('#secAdvice').innerText()).includes('not in Settings'));
  });

  /* ---------- backup ---------- */
  app('a backup holds everything and brings everything back', { size: 'mac' }, async (t, g) => {
    await t.enter(); const before = (await g.open()).raw; await t.act('settings').click(); await t.$('details[data-sec="data"] summary').click();
    await press(t, 'backup'); await again(t); await shows(t, '.sheet h2', 'Save a backup'); await healthy(t, 'backup'); await fill(t, { one: 'short', two: 'short' }); await press(t, 'save'); await formSays(t, 'At least 8 characters.'); await fill(t, { one: 'my file word', two: 'my file ward' }); await press(t, 'save'); await formSays(t, 'The two passwords are different.'); await fill(t, { two: 'my file word' });
    const [file] = await Promise.all([t.page.waitForEvent('download'), press(t, 'save')]); assert.equal(file.suggestedFilename(), 'my-finance-kingdom-2026-12-21.json'); await toast(t, 'Backup saved'); const locked = require('fs').readFileSync(await file.path(), 'utf8'); assert.ok(!/Home loan|62000/.test(locked), 'nobody can read it without the password'); before.settings.saved = '2026-12-21';
    const words = await Safe.open(locked, 'my file word'), b = JSON.parse(words); delete b.settings.saved; const { saved, ...was } = before.settings; assert.deepEqual([b.months, b.settings, b.entries.length], [before.months, was, before.entries.length]);
    const choose = async (name, words) => { const [c] = await Promise.all([t.page.waitForEvent('filechooser'), press(t, 'restore')]); await c.setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(words) }); };
    await choose('holiday.json', '{"photos": 3}'); await formSays(t, 'That file is not a backup of My Finance Kingdom. Nothing was changed.');
    await g.save({ months: { '2026-08': null, '2026-12': [] }, gone: before.entries.slice(0, 30).map(e => e.id), settings: { values: { dailyLimit: 1 }, emis: [] } });
    await choose('my-finance-kingdom-2026-12-21.json', locked); await shows(t, '.sheet h2', 'Open the backup'); await fill(t, { key: 'not the word' }); await press(t, 'go'); await formSays(t, 'That is not the password of this file'); await fill(t, { key: 'my file word' }); await press(t, 'go'); await shows(t, '.ov [data-do="restore"]', 'Tap again: replaces everything'); assert.equal(Object.keys((await g.open()).raw.months).includes('2026-08'), false, 'nothing happens before the second tap');
    await pressTwice(t, 'restore'); await t.page.waitForTimeout(300); if (await t.count('.lockov')) await t.pin(); await toast(t, 'Backup is back'); await formGone(t); const after = (await g.open()).raw; delete after.settings.saved; assert.deepEqual([after.months, after.settings, after.entries], [before.months, was, before.entries]);
  });

  /* ---------- Muse ---------- */
  app('Ask Muse: the question and your numbers go into the WhatsApp link, and nowhere else', {}, async (t, g) => {
    await t.ctx.grantPermissions(['clipboard-read', 'clipboard-write']); await t.enter(); await t.act('muse').click();
    const link = async () => { const u = new URL(await t.$('.ov a.gold').getAttribute('href')); assert.equal(u.origin + u.pathname, 'https://wa.me/'); return u.searchParams.get('text'); };
    await until('the numbers behind "See what is sent"', async () => (await t.app.locator('.ov .pre').textContent()).includes('My budget summary')); assert.equal(await link(), 'Where did most of my money go this month?', 'no number leaves by accident'); await t.$('.ov [data-f="with"]').check();
    await until('the numbers', async () => (await link()).includes('My budget summary')); const words = Kingdom.museText(await server(g)), when = /Updated [^.]*/; assert.match(words, /Money left: ₹/);
    assert.equal((await link()).replace(when, ''), ('Where did most of my money go this month?\n\nHere are my numbers:\n' + words).replace(when, ''));
    assert.ok(encodeURIComponent(words).length < 8000, 'short enough for a link');
    await press(t, 'ask', 'Which EMI ends next, and how much is free then?'); assert.ok((await link()).startsWith('Which EMI ends next, and how much is free then?\n\nHere'));
    await fill(t, { q: 'How much is left & why?' }); assert.ok((await link()).startsWith('How much is left & why?\n\nHere'));
    await t.$('.ov [data-f="with"]').uncheck(); assert.equal(await link(), 'How much is left & why?');
    await press(t, 'copy'); await shows(t, '.ov [data-do="copy"]', 'Copied'); assert.equal(await t.app.evaluate(() => navigator.clipboard.readText()), 'How much is left & why?');
    assert.deepEqual(t.blocked, [], 'the page asks nobody else for anything');
  });
});
