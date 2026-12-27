/** The budget sheet: what people or their AI fill in, and what the app makes of it. Everything in here is invented. */
'use strict';
const { describe, it } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const Sheet = require('../public/sheet.js'), Excel = require('../public/excel.js'), K = require('../public/rules.js'), sample = require('../tools/make-sample.js');

const NOW = Date.parse('2026-12-21T12:00:00Z'), file = f => fs.readFileSync(path.join(__dirname, '..', 'public', 'sheet', f)), plain = x => JSON.parse(JSON.stringify(x));
/** A sheet made on the spot: {tab: [titles, row, row]} */
const made = tabs => Excel.book(Object.entries(tabs).map(([name, rows]) => [name, rows[0].map(() => 12), rows]));
const read = tabs => Sheet.read(made(tabs), NOW);
const LINES = ['Month', 'Name', 'Amount', 'Type', 'Paid in full'], DAYS = ['Day', 'Name', 'Amount', 'Type', 'Kind', 'Paid with', 'Note'];

describe('the two sheets in public/sheet', () => {
  it('the example gives exactly the sample kingdom', async () => {
    const r = await Sheet.read(file('example.xlsx'), NOW); assert.deepEqual(r.problems, []); assert.equal(Sheet.inWords(r.found), '14 months, 8 entries, 3 EMIs, 2 cards, 2 people, 8 things you own or owe, 1 chest');
    const a = plain(K.state({ ...r.patch, made: 1 }, NOW)), b = plain(K.state({ ...sample, made: 1 }, NOW)); for (const s of [a, b]) { delete s.cfg.worth; delete s.cfg.prices.on; } assert.deepEqual(a, b);
    assert.deepEqual(plain(sample), JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'public', 'sample.json'), 'utf8')), 'sample.json is up to date');
  });
  it('the empty one has the same tabs and titles, and nothing in them', async () => {
    const r = await Sheet.read(file('my-finance-sheet.xlsx'), NOW); assert.deepEqual(r.problems, ['The sheet is still empty.']); const a = (await Sheet.tables(file('my-finance-sheet.xlsx'))).out, b = (await Sheet.tables(file('example.xlsx'))).out; assert.deepEqual(Object.keys(a), Object.keys(b)); assert.deepEqual(Object.keys(a), ['Start here', 'Settings', 'EMIs', 'Cards', 'People', 'Limits', 'Month lines', 'Entries', 'Treasury', 'Chests']);
    for (const t of Object.values(Sheet.TABS)) { assert.deepEqual(a[t.name][1], b[t.name][1], t.name); const known = Object.values(t.cols).flat(); for (const h of a[t.name][1]) assert.ok(known.includes(h) || ['What it means', 'What for'].includes(h), `${t.name}: ${h}`); if (t.name !== 'Settings') assert.deepEqual(a[t.name].slice(2).flat().filter(x => x !== '' && x !== undefined), [], t.name); }
  });
  it('they carry no name of a person who made them', () => { for (const f of ['my-finance-sheet.xlsx', 'example.xlsx']) assert.ok(file(f).length < 80000, f); });
});

describe('the way people write', () => {
  it('months', async () => {
    const ways = ['Dec 2026', 'December 2026', 'dec-26', "Dec '26", '2026-12', '12/2026', '1 Dec 2026', '01/12/2026', 46357]; const r = await read({ 'Month lines': [LINES, ...ways.map((m, i) => [m, `Thing ${i}`, 100 + i, 'Bill or support', ''])] }); assert.deepEqual(r.problems, []); assert.deepEqual(Object.keys(r.patch.months), ['2026-12']); assert.equal(r.patch.months['2026-12'].length, ways.length);
  });
  it('days, with the day first', async () => { const ways = ['3 Dec 2026', '3rd December 2026', '03/12/2026', '3-12-26', '2026-12-03', 46359]; const r = await read({ Entries: [DAYS, ...ways.map(d => [d, 'Tea', 20, '', 'Food', '', ''])] }); assert.deepEqual(r.problems, []); assert.deepEqual(r.patch.entries.map(e => e.d), ways.map(() => '2026-12-03')); });
  it('amounts, types and how it was paid', async () => {
    const r = await read({ 'Month lines': [LINES, ['Dec 2026', 'Salary', '₹84,000', 'salary', ''], ['Dec 2026', 'Axis card', 'Rs. 6,200', 'credit card', 'No'], ['Dec 2026', 'Index fund', 6000, 'SIP', ''], ['Dec 2026', 'Laptop', '4300', 'Loan', '']], Entries: [DAYS, ['5 Dec 2026', 'Petrol', '900.50', 'expense', 'Fuel', 'gpay', ''], ['6 Dec 2026', 'Axis card', 500, 'Card bill', '', '', 'part payment'], ['7 Dec 2026', 'Shoes', 1890, 'Everyday spending', 'Shopping', 'Credit card', '']] });
    assert.deepEqual(r.problems, []); assert.deepEqual(plain(r.patch.months['2026-12']), [{ n: 'Salary', a: 84000, t: 'income' }, { n: 'Axis card', a: 6200, t: 'card', unpaid: true }, { n: 'Index fund', a: 6000, t: 'invest' }, { n: 'Laptop', a: 4300, t: 'emi', e: 'Laptop' }]);
    assert.deepEqual(r.patch.entries.map(e => [e.n, e.a, e.t, e.c, e.via, e.part]), [['Petrol', 900.5, 'daily', 'Fuel', 'upi', false], ['Axis card', 500, 'card', '', '', true], ['Shoes', 1890, 'daily', 'Shopping', 'card', false]]);
  });
  it('titles in another order, more columns, lines of text above them, and empty rows', async () => { const r = await read({ 'My words': [['x', 'y'], ['a', 'b']], 'month lines': [['Our family', '', '', '', ''], ['', '', '', '', ''], ['Type', 'What?', 'Amount (₹)', 'Month', 'Name'], ['', '', '', '', ''], ['Income', 'my note', 50000, 'Nov 2026', 'Salary'], ['', 'only a note', '', '', '']] }); assert.deepEqual(r.problems, []); assert.deepEqual(plain(r.patch.months), { '2026-11': [{ n: 'Salary', a: 50000, t: 'income' }] }); });
  it('a sheet the app has written itself brings the same months and entries back', async () => {
    const st = K.state({ ...sample, made: 1 }, NOW), r = await Sheet.read(Excel.everything(st, K), NOW); assert.deepEqual(r.problems, []); const back = K.state({ ...r.patch, made: 1 }, NOW); for (const k of Object.keys(st.months)) assert.deepEqual(back.months[k].c, st.months[k].c, k); assert.deepEqual(back.entries['2026-12'].map(e => [e.d, e.n, e.a, e.c, e.via]), st.entries['2026-12'].map(e => [e.d, e.n, e.a, e.c, e.via])); assert.equal(back.cfg.emis.length, 3);
  });
});

describe('tools/check.js, for an AI that fills in the sheet', () => {
  it('shows every month as the app will, and stops at a mistake', async () => {
    const { check } = require('../tools/check.js'); let said = []; assert.equal(await check(file('example.xlsx'), x => said.push(x), NOW), true); said = said.join('\n'); assert.match(said, /2026-12\s+₹85,200\s+₹35,930\s+₹12,850\s+₹36,420\s+57\.8%\s+\*\*\*/); assert.match(said, /Net worth: -₹14,\d\d,\d{3}/);
    said = []; assert.equal(await check(made({ 'Month lines': [LINES, ['Dec 2026', 'Gym', 900, 'Sport', '']] }), x => said.push(x), NOW), false); assert.match(said.join('\n'), /row 2: the type "Sport" is not known/);
  });
});

describe('when a row needs a look', () => {
  const says = async tabs => { const r = await read(tabs); assert.equal(r.patch, null, 'nothing is changed'); return r.problems; };
  it('the tab, the row and the reason are named', async () => {
    assert.deepEqual(await says({ 'Month lines': [LINES, ['Dec 2026', 'Salary', 50000, 'Income', ''], ['Dezember', 'Gym', 900, 'Sport', ''], ['Dec 2026', '', '', 'Bill or support', '']] }), ['Month lines, row 3: the month "Dezember" is not a month. Write it like Dec 2026.', 'Month lines, row 3: the type "Sport" is not known. Use one of: Income, Extra money in, Carried over, EMI, Card bill, Bill or support, Everyday spending, One-off, Investment.', 'Month lines, row 4: the amount is missing.', 'Month lines, row 4: the name is missing.']);
    assert.deepEqual(await says({ Entries: [DAYS, ['31/02/2026', 'Tea', 20, '', '', '', ''], ['3 Dec 2026', 'Tea', 'twenty', '', '', '', ''], ['3 Dec 2016', 'Tea', 20, '', '', '', '']] }), ['Entries, row 2: the day "31/02/2026" is not a day. Write it like 3 Dec 2026.', 'Entries, row 3: the amount "twenty" is not a number.', 'Entries, row 4: 2016-12-03 is too far from today.']);
    assert.deepEqual(await says({ EMIs: [['Name', 'A month', 'First month', 'Last month'], ['Laptop', 4300, 'Oct 2026', 'Sep 2026'], ['Phone', 1990, 'Jan 2026', ''], ['laptop EMI', 10, 'Jan 2026', 'Feb 2026']] }), ['EMIs, row 3: the last month is missing.', 'EMIs, row 2: Laptop ends before it starts.', 'EMIs, row 4: there is another EMI called laptop EMI. Give each its own name.'].sort((a, b) => (a.includes('ends before') ? -1 : b.includes('ends before') ? 1 : 0)));
    assert.deepEqual(await says({ Treasury: [['What', 'Name', 'Grams', 'Purity', 'Paid', 'Worth today'], ['Gold', 'Chain', 10, 23, 60000, ''], ['House', 'Flat', '', '', '', 100], ['Bank savings', 'Account', '', '', '', '']] }), ['Treasury, row 2: purity 23 is not known for gold. Use 14, 18, 22, 24.', 'Treasury, row 3: what it is "House" is not known. Use one of: Gold, Silver, Funds and shares, EPF PPF or NPS, Bank savings, FD or RD, Money I owe.', 'Treasury, row 4: how much is it worth?']);
    assert.deepEqual(await says({ Settings: [['What', 'Value'], ['1 star from %', 20], ['2 stars from %', 10], ['My wish', 5]] }), ['Settings, row 4: "My wish" is not a setting.', 'Settings: each star needs a higher % than the one before it.']);
  });
  it('another kind of file is refused', async () => { for (const bad of [Buffer.from('a,b,c\n1,2,3'), Buffer.from('{"app":"my-finance-kingdom"}'), Buffer.alloc(0), made({ Holiday: [['Hotel', 'Price'], ['Sea', 10]] })]) await assert.rejects(Sheet.read(bad, NOW), /NO_SHEET/); });
});
