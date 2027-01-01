/**
 * The treasury, the one-line entry, limits, chests, quests and looking back. The real page on the real database.
 * Everything in here is invented. Needs Playwright with Chromium, otherwise these tests are skipped.
 */
'use strict';
const { describe, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs');
const { closeBrowser } = require('./browser.js'), { sample, typeIn, MORE } = require('./sample.js'), { cloud } = require('./cloud.js');
const { again, rs, until, shows, toast, server, names, healthy, app, fill, press, formSays, formGone } = require('./steps.js');

const DEC = '2026-12', t_ = async g => (await server(g)).treasury, list = async (g, k = DEC) => (await server(g)).entries[k] || [];
const line = async (t, words) => { await t.$('[data-quick]').fill(words); }, hint = async (t, words) => until(`the hint "${words}"`, async () => (await t.app.locator('#quickHint').innerText()).includes(words), 3000);
const effect = (t, words) => until(`"${words}" in the form`, async () => (await t.app.locator('.ov .effect').innerText()).replace(/\s+/g, ' ').includes(words), 3000);

describe('the Royal Treasury', { concurrency: 4 }, () => {
  after(closeBrowser);

  app('the first chain, then the price: the value, the net worth and the building appear', { size: 'phone' }, async (t, g) => {
    await t.enter(); assert.equal(await t.count('.stat.worthy'), 0); await shows(t, '#secWorth', 'Gold, silver, funds, EPF, savings'); assert.match(await t.app.locator('.scene svg').innerHTML(), /empty until you add/);
    await t.$('#secWorth [data-act="asset"][data-arg="new:gold"]').click(); await press(t, 'save'); await formSays(t, 'Type the weight, or what you paid.');
    await fill(t, { name: 'Chain', grams: '10', paid: '1,20,000', extra: '1,50,000' }); await press(t, 'save'); await formSays(t, 'cannot be more than you paid in total'); await fill(t, { extra: '15,000' }); await effect(t, 'Worth today: ₹1,20,000 (what you paid; type the gold price');
    await press(t, 'save'); await toast(t, 'Chain is in the treasury'); await formGone(t); await shows(t, '#secWorth', "Type today's price per gram"); await healthy(t, 'one chain');
    await t.act('prices').click(); await press(t, 'save'); await formSays(t, 'Type at least one price.'); await fill(t, { gold: '1,24,000' }); await press(t, 'save'); await formSays(t, 'looks like the price for 10 grams'); await fill(t, { gold: '12,000' }); await press(t, 'save'); await toast(t, 'Prices saved'); await formGone(t);
    const x = await t_(g); assert.equal(Math.round(x.own), 110000 + 15000); await shows(t, '#secWorth .worth', rs(x.net)); await shows(t, '.stat.worthy', /₹[\d.]+L/); assert.equal((await server(g)).cfg.worth[DEC], Math.round(x.net)); assert.match(await t.app.locator('.scene svg').innerHTML(), /everything else you own/);
    assert.match(await t.text('.piece:has-text("Chain")'), /10 g · 22 K ₹1,25,000 \+₹5,000/);
  });

  app('every kind can be added, changed and deleted, and the sums are right', { size: 'mac', more: true }, async (t, g) => {
    await t.enter(); let x = await t_(g); await shows(t, '#secWorth .worth .own', rs(x.own)); await shows(t, '#secWorth .worth .owe', rs(x.owe)); assert.equal(await t.count('#secWorth .akind'), 8, 'six kinds, what you owe, and how it grew');
    for (const [k, f, add] of [['silver', { name: 'Coin', grams: '10', paid: '1,000' }, 1000], ['funds', { name: 'Index fund', value: '5,000' }, 5000], ['bank', { name: 'Canara', value: '700' }, 700], ['fd', { name: 'RD', value: '900' }, 900], ['owe', { name: 'Shop', value: '400' }, -400]]) {
      await t.$('#secWorth [data-act="asset"][data-arg="new:"]').click(); await press(t, 'kind', k); await fill(t, f); await press(t, 'save'); await toast(t, 'is in the treasury'); await formGone(t); const y = await t_(g), want = k === 'silver' ? 10 * .925 * 165 : add; assert.ok(Math.abs(y.net - x.net - want) < 1, `${k}: ${y.net - x.net}`); x = y;
    }
    if (await t.count('[data-act="pieces"]')) await t.act('pieces').click(); assert.equal(await t.count('#secWorth button.piece'), 13);
    await t.$('.piece:has-text("Axis savings")').click(); await shows(t, '.ov h2', 'Change this'); assert.equal(await t.$('.ov [data-f="value"]').inputValue(), '38,200'); await fill(t, { value: '40,200' }); await effect(t, 'Worth today: ₹40,200'); await press(t, 'save'); await toast(t, 'Saved'); await formGone(t); assert.ok(Math.abs((await t_(g)).net - x.net - 2000) < 1);
    await t.$('.piece:has-text("Wedding chain")').click(); assert.deepEqual([await t.$('.ov [data-f="grams"]').inputValue(), await t.$('.ov [data-f="purity"]').inputValue(), await t.$('.ov [data-f="on"]').inputValue()], ['18.4', '22', '2025-02-11']); await press(t, 'drop'); await press(t, 'drop'); await toast(t, 'Deleted'); await formGone(t);
    assert.ok(!(await t_(g)).items.some(i => i.name === 'Wedding chain')); assert.equal((await t_(g)).items.length, 12);
  });

  app('what one device puts into the treasury appears on the other', {}, async (t, g) => { await t.enter(); await until('the live line', () => g.joined); await g.settings({ assets: MORE.assets.slice(5, 6) }); await shows(t, '#secWorth .piece', 'Axis savings'); });
});

describe('one line is enough', { concurrency: 4 }, () => {
  after(closeBrowser);

  app('tea 20 and Enter', {}, async (t, g) => {
    await t.enter(); const n = (await list(g)).length; await line(t, 'tea 20'); await hint(t, '₹20 · 🍲 Food · Tea · today'); await t.page.keyboard.press('Enter'); await toast(t, '₹20 added: Tea'); await until('an empty box', async () => (await t.$('[data-quick]').inputValue()) === '');
    assert.equal(await t.app.evaluate(() => document.activeElement.dataset.quick), '', 'ready for the next one'); await t.page.keyboard.type('auto 60 yesterday cash'); await hint(t, 'Transport · Auto · Sun 20 Dec · Cash'); await t.page.keyboard.press('Enter'); await toast(t, '₹60 added: Auto');
    assert.deepEqual((await list(g)).filter(e => /^(Tea|Auto)$/.test(e.n) && [20, 60].includes(e.a)).map(e => [e.n, e.a, e.c, e.d, e.via]), [['Auto', 60, 'Transport', '2026-12-20', 'cash'], ['Tea', 20, 'Food', '2026-12-21', undefined]]); assert.equal((await list(g)).length, n + 2); await shows(t, '#secPay .pay', 'Tea');
    await line(t, 'pizza'); await hint(t, 'Add the amount'); await t.$('#quick button').click(); await new Promise(ok => setTimeout(ok, 200)); assert.equal((await list(g)).length, n + 2); await line(t, '<x-bad>rent</x-bad> 5'); assert.equal(await t.count('x-bad'), 0);
  });

  app('it is added once, also when the answer got lost and you press again', {}, async (t, g) => {
    await t.enter(); await line(t, 'party snacks 750'); t.lose = true; await t.$('#quick button').click(); await toast(t, 'No connection'); assert.equal(await t.$('[data-quick]').inputValue(), 'party snacks 750', 'what you typed stays'); await t.$('#quick button').click(); await toast(t, '₹750 added');
    assert.equal((await list(g)).filter(e => e.n === 'Party snacks').length, 1);
  });

  app('on the card: you see it, the month does not count it, the treasury owes it', { more: true }, async (t, g) => {
    await t.enter(); const before = (await server(g)).months[DEC].c, card = (await t_(g)).card; await line(t, 'shoes 2,400 card'); await hint(t, 'Shopping · Shoes · today · Card'); await t.page.keyboard.press('Enter'); await toast(t, '₹2,400 added: Shoes'); assert.match(await t.text('.pay:has-text("Shoes")'), /Shopping · Card ₹2,400 on the card/);
    const s = await server(g); assert.deepEqual(s.months[DEC].c, before); assert.equal(s.treasury.card, card + 2400); await shows(t, '#secKinds', 'of this is on a card');
    await t.act('add').click(); await fill(t, { a: '90', n: 'Pen' }); await press(t, 'cat', 'Shopping'); await press(t, 'via', 'card'); await effect(t, 'It counts when you pay the card bill'); await press(t, 'via', 'upi'); await effect(t, 'Left in December'); await press(t, 'save'); await toast(t, '₹90 added'); await formGone(t);
    await t.act('add').click(); assert.equal(await t.$('.ov [data-do="via"][aria-pressed="true"]').getAttribute('data-arg'), 'upi', 'it remembers how you paid last'); await press(t, 'close'); assert.equal((await list(g)).find(e => e.n === 'Pen').via, 'upi');
  });
});

describe('limits, chests, quests and looking back', { concurrency: 4 }, () => {
  after(closeBrowser);

  app('a limit for a kind: set, shown, passed', {}, async (t, g) => {
    await t.enter(); await t.$('#secKinds [data-act="settings"]').click(); await press(t, 'more', 'limit'); await press(t, 'save'); await formSays(t, 'How much is the limit?'); const card = t.$('.ov .ecard[data-kind="limit"]'); await card.first().locator('[data-f="c"]').selectOption('Fuel'); await card.first().locator('[data-f="a"]').fill('2,000');
    await press(t, 'more', 'limit'); await card.last().locator('[data-f="c"]').selectOption('Fuel'); await card.last().locator('[data-f="a"]').fill('5'); await press(t, 'save'); await formSays(t, 'Fuel has two limits. Keep one.'); await card.last().locator('[data-do="drop"]').click(); await press(t, 'save'); await toast(t, 'Settings saved'); await formGone(t);
    assert.deepEqual((await server(g)).cfg.limits, [{ c: 'Fuel', a: 2000 }]); const fuel = (await server(g)).months[DEC].items.find(i => i.n === 'Fuel').a; assert.match(await t.text('.kind:has-text("Fuel")'), new RegExp(`${rs(fuel - 2000)} over ${rs(fuel)} of ₹2,000`)); assert.equal(await t.count('.kbar.over'), 1);
  });

  app('a chest of your own: how much a month, full, deleted', {}, async (t, g) => {
    await t.enter(); await t.act('chest', 'new').click(); await press(t, 'save'); await formSays(t, 'Give it a name.'); await fill(t, { name: 'Goa trip' }); await press(t, 'save'); await formSays(t, 'How much do you need?'); await fill(t, { target: '30,000', saved: '6,000', by: '2027-03' }); await press(t, 'save'); await toast(t, 'Saved'); await formGone(t);
    await shows(t, '.chestbtn', '₹6,000 a month until Mar-27'); await t.$('.chestbtn').click(); await fill(t, { saved: '30,000' }); await Promise.all([shows(t, '.celebrate', 'Goa trip is full!'), press(t, 'save')]); await shows(t, '.chestbtn', 'Full. Enjoy it!'); assert.equal((await server(g)).cfg.chests[0].saved, 30000);
    await t.$('.celebrate .banner').click(); await shows(t, '.celebrate', 'Achievement unlocked'); assert.match(await t.text('.celebrate'), /Chest Opener/); assert.equal(await t.count('.celebrate'), 1, 'one after the other'); await t.$('.celebrate .banner').click(); await until('the end of the party', async () => !(await t.count('.celebrate')));
    await t.$('.chestbtn').click(); await press(t, 'drop'); await press(t, 'drop'); await toast(t, 'Deleted'); await formGone(t); assert.deepEqual((await server(g)).cfg.chests, []);
  });

  app('a celebration waits for the one before it, and locking ends them all', {}, async t => {
    await t.enter(); await t.act('chest', 'new').click(); await fill(t, { name: 'Trip', target: '10', saved: '10' }); await press(t, 'save'); await shows(t, '.celebrate', 'Trip is full!'); await t.page.clock.runFor(1500); assert.match(await t.text('.celebrate'), /Trip is full/, 'it stays long enough to read');
    await t.page.clock.runFor(2500); await shows(t, '.celebrate', 'Chest Opener'); await t.away(6); await shows(t, '.lock h2', 'Enter your PIN'); assert.equal(await t.count('.celebrate'), 0); await t.page.clock.runFor(5000); await t.enter(); assert.equal(await t.count('.celebrate'), 0);
  });

  app('the quests of this week and the streak', {}, async (t, g) => {
    await t.enter(); assert.equal(await t.count('#secQuests .week .quest'), 3); await shows(t, '.streak', '21 days in a row'); await shows(t, '.week .wh', '7 days left'); await t.act('month', '2026-10').click(); assert.equal(await t.count('.week'), 0, 'only for this month');
  });

  app('the report card, also as a notice in the first days of the next month', { now: '2027-01-03 10:00', more: true }, async (t, g) => {
    await g.save({ settings: { worth: { ...(await server(g)).cfg.worth, [DEC]: -1900000 } } }); /* noted by every save in December */
    await t.enter(); await shows(t, '#secAdvice', "December's report card is ready"); await t.$('#secAdvice [data-act="report"]').click(); await shows(t, '.ov h2', 'Report card'); const c = (await server(g)).months[DEC].c, words = await t.text('.ov .sbody');
    for (const w of [`${c.pct.toFixed(1)}% saved`, `Came in ${rs(c.inc + c.bonus + c.carry)}`, `Spent ${rs(c.exp)}`, 'Better than November', 'Tip for January:', 'Net worth -₹19,00,000 +₹60,000']) assert.ok(words.includes(w), `${w} is missing in ${words}`); await healthy(t, 'report'); await press(t, 'close'); await formGone(t);
  });

  app('the year, and a search that opens what it finds', {}, async (t, g) => {
    await t.enter(); await t.act('year').click(); const s = await server(g), ks = Object.keys(s.months), sum = f => ks.reduce((a, k) => a + f(s.months[k].c), 0), foot = await t.text('.ov tfoot'); assert.equal(await t.count('.ov tbody tr'), ks.length); for (const w of [rs(sum(c => c.inc + c.bonus)), rs(sum(c => c.exp)), rs(sum(c => c.inv))]) assert.ok(foot.includes(w), `${w} in ${foot}`);
    await press(t, 'open', '2026-10'); await formGone(t); await shows(t, '.mname', 'October 2026');
    await t.act('find').click(); await fill(t, { q: 'petrol' }); const hits = Object.values(s.entries).flat().filter(e => /petrol/i.test(e.n)); await shows(t, '.ov .part', `${hits.length} hits in 2 months, ${rs(hits.reduce((a, e) => a + e.a, 0))} together`); await fill(t, { q: 'petrol nov' }); await shows(t, '.ov .part', '1 hit in 1 month'); await press(t, 'entry'); await shows(t, '.ov h2', 'Change this amount'); assert.equal(await t.$('.ov [data-f="a"]').inputValue(), '550'); await press(t, 'close'); await formGone(t); await shows(t, '.mname', 'November 2026');
    await t.act('find').click(); await fill(t, { q: 'zzz' }); await shows(t, '.ov .part', 'Nothing found for “zzz”'); await fill(t, { q: 'fridge aug' }); await press(t, 'month', '2026-08'); await shows(t, '.ov h2', 'August'); await press(t, 'close'); await formGone(t);
  });

  app('a new amount for a person counts from this month on', { size: 'phone' }, async (t, g) => {
    const asha = async (k, name) => { await t.act('month', k).click(); await shows(t, '.mname', name); return (await t.app.locator('#secPeople .ally').first().innerText()).replace(/\s+/g, ' '); };
    await g.save({ settings: { allies: [{ name: 'Asha', amt: 1990, dir: 'in', note: 'cycle EMI', since: '2026-11' }, { name: 'Nani', amt: 4000, dir: 'out', note: 'home help' }] } });
    await t.enter(); assert.match(await asha('2026-11', 'November'), /sent ₹1,990 of ₹1,990 .*settled/);
    await t.act('settings').click(); await t.$('details[data-sec="people"] summary').click(); await shows(t, 'details[data-sec="people"]', 'A new amount counts from this month on.'); await t.$('.ecard[data-kind="ally"] [data-f="amt"]').first().fill('2,500'); await press(t, 'save'); await toast(t, 'Settings saved'); await formGone(t);
    assert.match(await asha(DEC, 'December'), /sent ₹1,990 of ₹2,500 .*₹510 short/); const before = await asha('2026-11', 'November'); assert.match(before, /sent ₹1,990 · cycle EMI/); assert.doesNotMatch(before, /short|settled|of ₹/); assert.deepEqual((await server(g)).cfg.allies.map(a => a.since), [DEC, '']); await healthy(t, 'an older month');
  });

  app('due soon, the calendar file and the Excel file', { size: 'mac', now: '2026-12-24 09:00' }, async (t, g) => {
    await t.enter(); await shows(t, '#secAdvice', '1 payment due soon'); await shows(t, '#secAdvice', 'Canara card on Sat 26 Dec');
    const [ics] = await Promise.all([t.page.waitForEvent('download'), t.act('reminders').click()]); assert.equal(ics.suggestedFilename(), 'my-finance-kingdom.ics'); const words = fs.readFileSync(await ics.path(), 'utf8'); assert.match(words, /^BEGIN:VCALENDAR\r\n/); assert.match(words, /SUMMARY:Laptop is due/);
    await t.act('settings').click(); await t.$('details[data-sec="data"] summary').click(); const [xlsx] = await Promise.all([t.page.waitForEvent('download'), press(t, 'excel').then(() => again(t))]); assert.equal(xlsx.suggestedFilename(), 'my-finance-kingdom-2026-12-24.xlsx'); const b = fs.readFileSync(await xlsx.path()); assert.equal(b.subarray(0, 4).toString('latin1'), 'PK\u0003\u0004'); assert.ok(b.length > 5000); await press(t, 'close');
  });

  app('an empty kingdom has no treasury, no streak and no errors', { g: () => cloud() }, async (t, g) => { await t.enter(); await t.act('start', DEC).click(); await fill(t, { a: '50,000' }); await press(t, 'save'); await toast(t, 'December started'); await formGone(t); await shows(t, '.streak', 'No streak yet'); await healthy(t, 'nearly empty'); });
});
