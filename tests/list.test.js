/** Lists of people's own, bank statements, and a sheet that comes in once more. Everything in here is invented. */
'use strict';
const { describe, it } = require('node:test'), assert = require('node:assert/strict');
const Sheet = require('../public/sheet.js'), Excel = require('../public/excel.js'), K = require('../public/rules.js');

const NOW = Date.parse('2026-12-21T12:00:00Z'), plain = x => JSON.parse(JSON.stringify(x)), made = tabs => Excel.book(Object.entries(tabs).map(([name, rows]) => [name, rows[0].map(() => 12), rows])), read = tabs => Sheet.read(made(tabs), NOW), short = r => r.patch.entries.map(e => [e.d.slice(5), e.n, e.a, e.t, e.c]);
const EMPTY = { made: 1, pulse: 0, settings: {}, months: {}, entries: [] }, GOOGLE = { kind: 'google', link: 'https://docs.google.com/spreadsheets/d/1AnInventedSheetForATest_0123456789/edit?usp=sharing' }, EXCEL = { kind: 'excel', name: 'mine.xlsx' };

describe('a list of somebody\'s own', () => {
  it('needs only a day and an amount, whatever else stands in it', async () => {
    const r = await read({ 'My money': [['My expenses 2026', '', '', ''], ['', '', '', ''], ['Date', 'Item', 'Category', 'Price'], ['02/12/2026', 'Vegetables', '', 320], ['05/12/2026', 'Trip to the sea', 'Holiday', '₹1,900'], ['', 'Total', '', 2220], ['', '', '', '']] });
    assert.deepEqual(r.problems, []); assert.deepEqual(short(r), [['12-02', 'Vegetables', 320, 'daily', 'Groceries'], ['12-05', 'Trip to the sea', 1900, 'daily', 'Holiday']]); assert.deepEqual(r.left, [6], 'the row with the total is left out, and named'); assert.equal(r.simple, 'My money'); assert.equal(Sheet.inWords(r.found), '1 month, 2 entries'); assert.deepEqual(r.patch.entries.map(e => e.id), ['sheet-000001', 'sheet-000002']);
  });
  it('without titles too, as long as it is clear which column is what', async () => {
    assert.deepEqual(short(await read({ Sheet1: [['1 Dec 2026', 'Milk', 60], ['2 Dec 2026', 'Auto', 80], ['2 Dec 2026', 'Tea', 20]] })), [['12-01', 'Milk', 60, 'daily', 'Groceries'], ['12-02', 'Auto', 80, 'daily', 'Transport'], ['12-02', 'Tea', 20, 'daily', 'Food']]); assert.deepEqual(short(await read({ Sheet1: [[46357, 'Milk', 60], [46358, 'Auto', 80]] })), [['12-01', 'Milk', 60, 'daily', 'Groceries'], ['12-02', 'Auto', 80, 'daily', 'Transport']]);
    await assert.rejects(read({ Sheet1: [['1 Dec 2026', 'Milk', 2, 60], ['2 Dec 2026', 'Auto', 1, 80]] }), /NO_SHEET/, 'two columns of numbers: nothing is guessed'); await assert.rejects(read({ Sheet1: [['Milk', 60], ['Auto', 80]] }), /NO_SHEET/);
  });
  it('income and spending', async () => {
    assert.deepEqual(short(await read({ A: [['Date', 'What', 'Type', 'Amount'], ['1/12/2026', 'Salary December', 'Income', 60000], ['2/12/2026', 'Old phone sold', 'Income', 4000], ['3/12/2026', 'Flat', 'Expense', 15000], ['4/12/2026', 'Bus', 'Travel', 40]] })), [['12-01', 'Salary December', 60000, 'income', ''], ['12-02', 'Old phone sold', 4000, 'income', ''], ['12-03', 'Flat', 15000, 'daily', 'Other'], ['12-04', 'Bus', 40, 'daily', 'Travel']]);
    assert.deepEqual(short(await read({ A: [['Date', 'What', 'Amount'], ['1/12/2026', 'Salary', 60000], ['2/12/2026', 'Lunch', -120], ['3/12/2026', 'Gift', 500]] })).map(x => x[3]), ['income', 'daily', 'bonus'], 'with minus and plus'); assert.deepEqual(short(await read({ A: [['Date', 'What', 'Amount'], ['2/12/2026', 'Lunch', -120], ['3/12/2026', 'Tea', -20]] })).map(x => [x[2], x[3]]), [[120, 'daily'], [20, 'daily']], 'only minus: all of it was spent');
    assert.deepEqual(short(await read({ A: [['Date', 'Income', 'Expenses', 'Note'], ['1/12/2026', 5000, 200, 'Stall']] })).map(x => [x[2], x[3]]), [[200, 'daily'], [5000, 'bonus']], 'both on one day');
  });
  it('one tab for each month, and what stands in two tabs counts once', async () => {
    const H = ['Date', 'Item', 'Amount'], r = await read({ November: [H, ['29/11/2026', 'Tea', 20], ['30/11/2026', 'Bus', 30], ['', 'Sum', 50]], December: [H, ['1/12/2026', 'Tea', 20], ['1/12/2026', 'Tea', 20]], All: [H, ['29/11/2026', 'Tea', 20], ['30/11/2026', 'Bus', 30], ['1/12/2026', 'Tea', 20], ['1/12/2026', 'Tea', 20], ['2/12/2026', 'Cake', 90]], Notes: [['Remember', 'the milk'], ['x', 'y']] });
    assert.deepEqual(short(r).map(x => x.slice(0, 3)), [['11-29', 'Tea', 20], ['11-30', 'Bus', 30], ['12-01', 'Tea', 20], ['12-01', 'Tea', 20], ['12-02', 'Cake', 90]]); assert.equal(r.simple, 'November, December, All'); assert.deepEqual(r.left, ['November 4']);
    assert.deepEqual(short(await read({ Income: [H, ['1/12/2026', 'Salary', 60000], ['9/12/2026', 'Refund', 100]], Expenses: [H, ['2/12/2026', 'Rent', 15000], ['3/12/2026', 'Tea', 20]], Investments: [H, ['5/12/2026', 'Index fund', 6000]] })).map(x => [x[1], x[3]]), [['Salary', 'income'], ['Refund', 'bonus'], ['Rent', 'bill'], ['Tea', 'daily'], ['Index fund', 'invest']], 'the name of a tab says what it is');
  });
  it('days as they are written everywhere', async () => {
    const day = async (...list) => short(await read({ A: [['Date', 'What', 'Amount'], ...list.map(d => [d, 'Tea', 20])] })).map(x => x[0]); assert.deepEqual(await day('3 Dec 2026', 'Dec 3, 2026', 'December 3rd 2026', '2026-12-03 10:33:20', '2026-12-03T10:33:00Z', '03-Dec-26', '03/12/2026, 9:05 PM', 'Thu, 3 Dec 2026', '3.12.2026', 46359.44), Array(10).fill('12-03')); assert.deepEqual(await day('03/12/2026', '04/12/2026'), ['12-03', '12-04'], 'the day first, as in India'); assert.deepEqual(await day('12/03/2026', '12/14/2026'), ['12-03', '12-14'], 'the month first, when a day above 12 shows it');
  });
});

describe('bank statements', () => {
  it('with one column for money out and one for money in', async () => {
    const r = await read({ Statement: [['Invented Bank', '', '', '', '', '', ''], ['Statement from 01/12/2026 to 15/12/2026', '', '', '', '', '', ''], ['Date', 'Narration', 'Chq./Ref.No.', 'Value Dt', 'Withdrawal Amt.', 'Deposit Amt.', 'Closing Balance'], ['01/12/26', 'NEFT INVENTED LTD SALARY DEC', '0001', '01/12/26', '', '60,000.00', '71,000.00'], ['02/12/26', 'UPI-SWIGGY-ORDER', '0002', '02/12/26', '340.00', '', '70,660.00'], ['03/12/26', 'ACH HOUSING LOAN', '0003', '03/12/26', '9,500.00', '', '61,160.00'], ['05/12/26', 'UPI-GROWW-SIP', '0004', '05/12/26', '2,000.00', '', '59,160.00'], ['', 'Total', '', '', '11,840.00', '60,000.00', '']] });
    assert.deepEqual(short(r), [['12-01', 'NEFT INVENTED LTD SALARY DEC', 60000, 'income', ''], ['12-02', 'UPI-SWIGGY-ORDER', 340, 'daily', 'Food'], ['12-03', 'ACH HOUSING LOAN', 9500, 'bill', ''], ['12-05', 'UPI-GROWW-SIP', 2000, 'invest', '']]); assert.deepEqual(r.left, [8]); const c = K.state({ ...EMPTY, entries: r.patch.entries }, NOW).months['2026-12'].c; assert.deepEqual([c.inc, c.exp, c.inv, c.left], [60000, 9840, 2000, 48160]);
  });
  it('with one column, and Dr or Cr behind the amount or beside it', async () => {
    assert.deepEqual(short(await read({ A: [['Txn Date', 'Description', 'Amount (INR)'], ['02 Dec 2026', 'Cafe', '1,200.00 Dr'], ['03 Dec 2026', 'Refund shoes', '900.00 Cr']] })).map(x => [x[1], x[2], x[3]]), [['Cafe', 1200, 'daily'], ['Refund shoes', 900, 'bonus']]); assert.deepEqual(short(await read({ A: [['Tran Date', 'Particulars', 'Amount', 'DR/CR'], ['02-12-2026', 'Cafe', 1200, 'DR'], ['03-12-2026', 'Interest', 90, 'CR']] })).map(x => [x[1], x[2], x[3]]), [['Cafe', 1200, 'daily'], ['Interest', 90, 'bonus']]); assert.deepEqual(short(await read({ A: [['Date', 'Details', 'Amount'], ['02-12-2026', 'Cafe', '(1,200.00)'], ['03-12-2026', 'Interest', '90.00']] })).map(x => [x[1], x[2], x[3]]), [['Cafe', 1200, 'daily'], ['Interest', 90, 'bonus']]);
  });
  it('a file with a date and no amounts says so', async () => { const r = await read({ A: [['Date', 'Amount'], ['3 Dec 2026', ''], ['', 40]] }); assert.equal(r.patch, null); assert.deepEqual(r.problems, ['A: no row has both a date and an amount.']); });
});

describe('a sheet that comes in once more, or on top', () => {
  const H = ['Date', 'Item', 'Amount'], list = async rows => (await read({ A: [H, ...rows] })).patch, put = (raw, p, from, at = NOW) => K.saved(raw, Sheet.join(raw, Sheet.mark(p, from, at)).patch, at), names = raw => raw.entries.map(e => e.n).sort();
  const typed = (raw, n, a, d = '2026-12-03') => K.saved(raw, K.entryPatch({ id: `typed-${n.toLowerCase().replace(/\W/g, '')}`, d, a, t: 'daily', n, c: 'Food' }, NOW), NOW);
  it('the attached sheet: its own rows are renewed, and what was typed here stays', async () => {
    let raw = put(EMPTY, await list([['3/12/2026', 'Dosa', 90], ['4/12/2026', 'Bus', 30]]), GOOGLE); raw = typed(raw, 'Coffee', 45); raw = put(raw, await list([['2/12/2026', 'Milk', 60], ['3/12/2026', 'Dosa', 95]]), { ...GOOGLE, link: GOOGLE.link.replace('/edit?usp=sharing', '/view#gid=0') }, NOW + 1000);
    assert.deepEqual(names(raw), ['Coffee', 'Dosa', 'Milk']); assert.equal(raw.entries.find(e => e.n === 'Dosa').a, 95); assert.equal(raw.settings.sheet.link.endsWith('/view#gid=0'), true); assert.ok(raw.entries.every(e => /^[a-z0-9-]{6,40}$/.test(e.id)), 'ids the database takes');
  });
  it('a second file is added, and the first one stays', async () => {
    let raw = put(EMPTY, await list([['3/11/2026', 'Dosa', 90], ['4/11/2026', 'Bus', 30]]), EXCEL); const next = Sheet.mark(await list([['4/11/2026', 'Bus', 30], ['1/12/2026', 'Milk', 60], ['1/12/2026', 'Milk', 60]]), EXCEL, NOW + 5000), j = Sheet.join(raw, next); assert.deepEqual([j.added, j.same], [2, 1]); assert.deepEqual(j.patch.gone, []); raw = K.saved(raw, j.patch, NOW + 5000); assert.deepEqual(names(raw), ['Bus', 'Dosa', 'Milk', 'Milk'], 'the row that was here already is not added twice');
    const again = Sheet.join(raw, Sheet.mark(await list([['4/11/2026', 'Bus', 30], ['1/12/2026', 'Milk', 60], ['1/12/2026', 'Milk', 60]]), EXCEL, NOW + 9000)); assert.deepEqual([again.added, again.same], [0, 3], 'the same file once more adds nothing');
  });
  it('an Excel file on top does not detach the Google Sheet', async () => {
    let raw = put(EMPTY, await list([['3/12/2026', 'Dosa', 90]]), GOOGLE); raw = put(raw, await list([['9/12/2026', 'Bus', 30]]), EXCEL, NOW + 1000); assert.equal(raw.settings.sheet.kind, 'google'); raw = put(raw, await list([['3/12/2026', 'Dosa', 90], ['5/12/2026', 'Tea', 20]]), GOOGLE, NOW + 2000); assert.deepEqual(names(raw), ['Bus', 'Dosa', 'Tea']);
  });
  it('months, EMIs and people: the sheet wins, what was typed here stays, what left the sheet goes', async () => {
    const LINES = ['Month', 'Name', 'Amount', 'Type'], EMIS = ['Name', 'A month', 'First month', 'Last month'], OWN = ['What', 'Name', 'Worth today'], ours = async (lines, emis, owns) => (await read({ 'Month lines': [LINES, ...lines], EMIs: [EMIS, ...emis], ...(owns ? { Treasury: [OWN, ...owns] } : {}) })).patch;
    let raw = put(EMPTY, await ours([['Nov 2026', 'Salary', 50000, 'Income'], ['Dec 2026', 'Salary', 50000, 'Income'], ['Dec 2026', 'Gym', 900, 'Bill']], [['Laptop', 4300, 'Jan 2026', 'Dec 2027'], ['Phone', 1900, 'Jan 2026', 'Jun 2027']], [['Bank savings', 'Account', 5000], ['Bank savings', 'Tin', 200]]), GOOGLE); assert.deepEqual(raw.settings.emis.map(e => e.name), ['Laptop', 'Phone']);
    raw = K.saved(raw, { months: { '2026-12': [...raw.months['2026-12'], { n: 'Gift', a: 2000, t: 'bill' }], '2026-10': [{ n: 'Salary', a: 40000, t: 'income' }] }, settings: { emis: [...raw.settings.emis, { name: 'Sofa', amt: 700, start: '2026-01', end: '2027-01' }], assets: [...raw.settings.assets, { id: 'own-typed', kind: 'bank', name: 'Piggy bank', value: 50 }], values: { dailyLimit: 7000 } } }, NOW);
    raw = put(raw, await ours([['Dec 2026', 'Salary', 52000, 'Income']], [['Phone EMI', 2000, 'Jan 2026', 'Jun 2027'], ['Scooter', 3000, 'Mar 2026', 'Mar 2028']], [['Bank savings', 'Shop', 70], ['Bank savings', 'Tin', 300]]), GOOGLE, NOW + 1000);
    assert.deepEqual(Object.keys(raw.months).sort(), ['2026-10', '2026-12'], 'November left the sheet'); assert.deepEqual(raw.months['2026-12'].map(l => [l.n, l.a]), [['Salary', 52000], ['Gift', 2000]]); assert.deepEqual(raw.settings.emis.map(e => [e.name, e.amt]), [['Phone EMI', 2000], ['Sofa', 700], ['Scooter', 3000]]); assert.equal(raw.settings.values.dailyLimit, 7000);
    assert.deepEqual(raw.settings.assets.map(a => [a.name, a.value]), [['Tin', 300], ['Piggy bank', 50], ['Shop', 70]]); assert.equal(new Set(raw.settings.assets.map(a => a.id)).size, 3, 'each keeps an id of its own');
  });
  it('a month that was changed in the app afterwards loses nothing', async () => {
    const LINES = ['Month', 'Name', 'Amount', 'Type'], ours = async lines => (await read({ 'Month lines': [LINES, ...lines] })).patch; let raw = put(EMPTY, await ours([['Dec 2026', 'Salary', 50000, 'Income'], ['Dec 2026', 'Gym', 900, 'Bill']]), GOOGLE); raw = K.saved(raw, K.monthPatch('2026-12', [{ n: 'Salary', a: 51000, t: 'income' }, { n: 'Gym', a: 900, t: 'bill' }, { n: 'Gift', a: 2000, t: 'bill' }]), NOW); raw = put(raw, await ours([['Dec 2026', 'Salary', 50000, 'Income']]), GOOGLE, NOW + 1000); assert.deepEqual(raw.months['2026-12'].map(l => [l.n, l.a]), [['Salary', 50000], ['Gym', 900], ['Gift', 2000]]);
  });
  it('gold and silver prices, one without the other', async () => { const S = ['What', 'Value'], ours = async rows => (await read({ Settings: [S, ...rows], Entries: [['Day', 'Name', 'Amount'], ['3 Dec 2026', 'Tea', 20]] })).patch; let raw = put(EMPTY, await ours([['Gold price for 1 gram', 9000], ['Silver price for 1 gram', 100]]), GOOGLE); raw = put(raw, await ours([['Gold price for 1 gram', 9100]]), GOOGLE, NOW + 1000); assert.deepEqual([raw.settings.prices.gold, raw.settings.prices.silver], [9100, 100]); assert.deepEqual(plain(raw.settings.values), {}); });
});
