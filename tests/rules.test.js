/**
 * How amounts are counted and read. No browser, no database, and only invented amounts.
 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const zlib = require('zlib'), K = require('../public/rules.js'), Excel = require('../public/excel.js'), { lines, sample, MORE } = require('./sample.js');

const NOW = new Date('2026-12-21T20:00:00+05:30').getTime(), DEC = '2026-12';
const TYPE = { Income: 'income', Bonus: 'bonus', 'Carried over': 'carry', EMI: 'emi', Card: 'card', Bill: 'bill', Daily: 'daily', 'One-off': 'oneoff', Invest: 'invest' };
const row = (r, want) => Object.keys(want).forEach(k => assert.deepEqual(r[k], want[k], k));
const id = () => 'typed-' + Math.random().toString(36).slice(2, 12).padEnd(10, '0');
/** What the database does with one save, so the rules can be followed over several of them. */
function put(raw, p) {
  const s = p.settings || {}, settings = { ...raw.settings, ...s, values: { ...raw.settings.values, ...s.values } }, months = { ...raw.months, ...p.months }, byId = new Map(raw.entries.map(e => [e.id, e]));
  Object.keys(months).forEach(k => { if (!months[k]) delete months[k]; }); (p.entries || []).forEach(e => byId.set(e.id, e)); (p.gone || []).forEach(x => byId.delete(x));
  return { ...raw, settings, months, entries: [...byId.values()].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)) };
}
/** December with these lines, and entries as [day, name, amount, type, kind, on top]. */
function month(rows = [], entries = [], settings) {
  const g = { raw: { made: NOW, settings: {}, months: rows.length ? { [DEC]: lines(rows) } : {}, entries: [] } };
  g.save = p => { g.raw = put(g.raw, p); g.s = K.state(g.raw, NOW); g.m = g.s.months[DEC]; return g.s; };
  g.add = e => g.save(K.entryPatch({ id: id(), d: '2026-12-20', n: '', t: 'daily', c: 'Food', ...e }, NOW)); g.item = n => g.m.items.find(i => i.n === n);
  g.save(settings ? K.settingsPatch(g.raw, settings) : {});
  entries.forEach(([d, n, a, t = 'Daily', c = '', top]) => g.add({ d: typeof d === 'number' ? `2026-12-${String(d).padStart(2, '0')}` : d, n, a, t: TYPE[t], c: c === 'Part payment' ? '' : c, part: c === 'Part payment', top: top === 'Yes' }));
  return g;
}

/* ---------- nothing is counted twice ---------- */
test('a line of the month and its entry are the same money', () => {
  const g = month([['Salary', 50000, 'Income'], ['Home', 9000, 'EMI', 'Home EMI'], ['Nani', 4000, 'Bill'], ['PF', 3600, 'Invest'], ['Index fund SIP', 2500, 'Invest'], ['Axis card', 7000, 'Card', '', 'Yes']],
    [[1, 'salary', 50000, 'Income'], [5, 'Home EMI', 9000, 'EMI'], [6, 'NANI', 3500, 'Bill'], [7, 'EPF', 3700, 'Invest'], [7, 'Index fund SIP', 3000, 'Invest'], [8, 'Axis', 6900, 'Card']]);
  row(g.m.c, { inc: 50000, emi: 9000, bill: 3500, card: 6900, inv: 6700, pf: 3700, sip: 3000, exp: 19400, left: 23900, stars: 3 });
  assert.equal(g.m.items.length, 6); row(g.item('Nani'), { a: 3500, line: 4000, own: 3500, k: 1 });
  assert.deepEqual(g.m.lines.map(l => l.a), [50000, 9000, 4000, 3600, 2500, 7000], 'the lines stay as you typed them');
});
test('one bill in two payments adds up', () => {
  const g = month([['Rent', 12000, 'Bill']], [[2, 'Rent', 5000, 'Bill']]); assert.equal(g.m.c.bill, 5000);
  g.add({ t: 'bill', n: 'rent', a: 7000 }); assert.equal(g.m.c.bill, 12000); assert.equal(g.item('Rent').k, 2);
});
test('an amount "on top" is added to the line', () => {
  const g = month([['Nani', 4000, 'Bill']]);
  g.add({ t: 'bill', n: 'Nani', a: 500, top: true }); row(g.item('Nani'), { a: 4500, plus: 500, own: undefined, line: 4000 }); assert.equal(g.s.entries[DEC][0].top, true);
  g.add({ t: 'bill', n: 'Nani', a: 4000 }); row(g.item('Nani'), { a: 4500, plus: 500, own: 4000 });
  g.add({ t: 'daily', a: 10, top: true }); assert.equal(g.raw.entries.at(-1).top, false, 'everyday spending always adds up, so it needs no mark');
});
test('everyday spending, one-offs and extra money always add up', () => {
  const g = month([['Food', 3000, 'Daily'], ['Food and travel', 2000, 'Daily'], ['Trip', 5000, 'One-off'], ['Bonus', 1000, 'Bonus'], ['Left over', 700, 'Carried over']],
    [[1, 'Lunch', 200, 'Daily', 'Food'], [2, 'Trip', 1500, 'One-off'], [3, 'Bonus', 250, 'Bonus'], [4, 'Left over', 50, 'Carried over'], [5, 'Wedding', 900, 'One-off']]);
  row(g.m.c, { daily: 5200, oneoff: 7400, bonus: 1250, carry: 750 }); row(g.item('Food'), { a: 3200, line: 3000, plus: 200, k: 1 }); assert.equal(g.item('Food and travel').a, 2000);
});
test('the same name under another type is other money', () => {
  row(month([['Home', 9000, 'EMI', 'Home EMI'], ['Phone', 700, 'Bill']], [[1, 'Home', 300, 'Bill'], [2, 'Phone', 20000, 'One-off']]).m.c, { emi: 9000, bill: 1000, oneoff: 20000 });
});
test('a card bill can be paid in parts', () => {
  const g = month([['Axis card', 9000, 'Card', '', 'Yes']], [[4, 'Axis card', 3000, 'Card', 'Part payment']]); row(g.item('Axis card'), { a: 3000, unpaid: true });
  g.add({ t: 'card', n: 'Axis card', a: 6000 }); assert.equal(g.item('Axis card').a, 9000); assert.equal(g.item('Axis card').unpaid, undefined, 'the rest is paid, so the raid is won');
  g.add({ t: 'card', n: 'ZenCard', a: 100, part: true }); row(g.item('ZenCard'), { a: 100, unpaid: true });
});
test('an EMI is found by its name in Settings, its label or its name in the month', () => {
  const settings = { emis: [{ name: 'Home loan', amt: 9000, start: '2026-01', end: '2039-12' }, { name: 'Phone', amt: 1000, start: '2026-01', end: '2027-12' }] };
  const g = month([['My flat', 9000, 'EMI', 'Home loan']], [[5, 'home', 9100, 'EMI'], [6, 'Phone EMI', 1000, 'EMI'], [7, 'Scooter', 800, 'EMI']], settings);
  assert.equal(g.m.c.emi, 10900); assert.deepEqual(g.m.items.map(i => [i.n, i.a, i.e]), [['My flat', 9100, 'Home loan'], ['Phone EMI', 1000, 'Phone'], ['Scooter', 800, undefined]]);
  assert.deepEqual(g.s.hints, [{ name: 'Scooter', start: DEC, amt: 800 }]); assert.equal(month([['My flat', 9000, 'EMI', 'Home loan']], [[5, 'My flat', 9100, 'EMI']], settings).m.c.emi, 9100);
});
test('a refund typed as a minus amount is taken off, and paise are added up before rounding', () => {
  const g = month([], [[1, 'Shoes', 2000, 'Daily', 'Shopping'], [3, 'Shoes back', -1500, 'Daily', 'Shopping']]); assert.equal(g.m.c.daily, 500); assert.equal(g.add({ a: '-₹200', c: 'Shopping' }).months[DEC].c.daily, 300);
  assert.equal(month([], [[1, '', 0.4, 'Daily', 'Food'], [2, '', 0.4, 'Daily', 'Fuel'], [3, '', 0.4, 'Daily', 'Fun']]).m.c.daily, 1); assert.equal(month([], [[1, '', 0.1, 'Daily', 'Food'], [2, '', 0.2, 'Daily', 'Food']]).item('Food').a, 0.3);
});
test('stars: the share of the regular income that is kept, and extra money never raises the bar', () => {
  const stars = (spent, ...more) => month([['Salary', 50000, 'Income'], ['Rent', spent, 'Bill'], ...more]).m.c;
  for (const [spent, n] of [[45001, 0], [45000, 1], [40001, 1], [40000, 2], [35000, 3], [60000, 0]]) assert.equal(stars(spent).stars, n, String(spent));
  row(stars(45000, ['Gift', 5000, 'Bonus'], ['From November', 9000, 'Carried over']), { pct: 20, stars: 2, left: 19000 }); row(month([['Rent', 100, 'Bill']]).m.c, { pct: 0, stars: 0, left: -100 });
});

/* ---------- what you type ---------- */
test('names and amounts are read the way people write them', () => {
  const { num_, sameName_, isPf_ } = K;
  Object.entries({ '₹1,250.50': 1250.5, 'Rs. 500': 500, 'Rs.500': 500, '1 250': 1250, '500/-': 500, '12,50': 12.5, '1,25,000': 125000, '.5': .5, '-₹1,000': -1000, '12.': 12, '.': 0, '': 0, abc: 0 }).forEach(([v, n]) => assert.equal(num_(v), n, v));
  assert.equal(num_(null), 0); assert.equal(num_(NaN), 0); assert.equal(num_(7.25), 7.25);
  [['Home EMI', 'home'], ['Axis Card', 'Axis card bill'], ['PF', 'Provident Fund'], ['EPF', "Employees' Provident Fund"], ['Nani', ' NANI ']].forEach(([a, b]) => assert.ok(sameName_(a, b), `${a} = ${b}`));
  [['Nani', 'Nani rent'], ['EPF', 'VPF'], ['PF', 'PPF'], ['', '']].forEach(([a, b]) => assert.ok(!sameName_(a, b), `${a} ≠ ${b}`));
  ['PF', 'EPF', 'EPF June', 'vpf', 'Provident fund', 'Voluntary Provident Fund'].forEach(n => assert.ok(isPf_(n), n)); ['PPF', 'Public Provident Fund', 'Performance fund', 'Index fund'].forEach(n => assert.ok(!isPf_(n), n));
});
test('typing slips are refused', () => {
  const g = month(); [['NO_AMOUNT', { a: '' }], ['NO_AMOUNT', { a: 'abc' }], ['NO_AMOUNT', { a: 0.001 }], ['BIG_AMOUNT', { a: 1e9 }], ['BIG_AMOUNT', { a: '99999999999999' }], ['BAD_DAY', { a: 5, d: '' }], ['BAD_DAY', { a: 5, d: '2026-02-30' }], ['BAD_DAY', { a: 5, d: '2062-12-20' }],
    ['BAD_DAY', { a: 5, d: '2012-12-20' }], ['BAD_TYPE', { a: 5, t: '' }], ['BAD_TYPE', { a: 5, t: 'constructor' }]].forEach(([code, e]) => assert.throws(() => g.add(e), new RegExp(code), JSON.stringify(e)));
  assert.equal(g.raw.entries.length, 0); assert.equal(g.add({ a: 5, d: '2027-01-02' }).entries['2027-01'].length, 1, 'next month is fine');
});
test('"food" and "Food" are one kind, and a new kind is offered from then on', () => {
  const g = month([], [[1, '', 100, 'Daily', 'Food'], [2, '', 50, 'Daily', 'food'], [3, '', 700, 'Daily', 'Travel'], [4, '', 30, 'Daily', 'TRAVEL'], [5, '', 5, 'Daily', '']]);
  assert.deepEqual(g.m.items.map(i => [i.n, i.a, i.k]), [['Food', 150, 2], ['Travel', 730, 2], ['Other', 5, 1]]); assert.deepEqual(g.s.cats, ['Food', 'Groceries', 'Transport', 'Fuel', 'Shopping', 'Health', 'Fun', 'Travel', 'Other']);
});
test('settings: what was never typed has a starting value, a new EMI name finds the old lines', () => {
  const g = month([['Tablet', 4000, 'EMI', 'Tablet EMI'], ['Tablet EMI', 40, 'Bill']], [[3, 'tablet', 4000, 'EMI']]); row(g.s.cfg, { dailyLimit: 10000, vaultTarget: 20000, thresholds: [10, 20, 30] });
  const e = { name: 'Tablet EMI', amt: '4,000', start: '2026-02', end: '2027-01', dueDay: 5, icon: '📱', by: 'Asha' };
  let s = g.save(K.settingsPatch(g.raw, { settings: { dailyLimit: '12,500', vaultTarget: 0, investBefore: -5, made: 7 }, emis: [e], cards: [{ n: 'ZenCard', dueDay: 44 }, { n: ' ' }], allies: [{ name: 'Nani', amt: 2500, dir: 'out' }] }));
  row(s.cfg, { dailyLimit: 12500, vaultTarget: 0, cards: [{ n: 'ZenCard', dueDay: null }] }); assert.ok(!('made' in g.raw.settings.values)); assert.equal(g.raw.settings.values.investBefore, 0); row(s.cfg.emis[0], { id: 'Tablet EMI', amt: 4000, dueDay: 5, by: 'Asha' }); assert.equal(g.item('Tablet').e, 'Tablet EMI');
  assert.deepEqual(K.settingsPatch(g.raw, { emis: [{ ...e, was: 'Tablet EMI', name: 'Camera' }] }).renames, [{ now: 'Camera', was: ['Tablet EMI', 'tablet'] }]); assert.deepEqual(K.settingsPatch(g.raw, { emis: [{ ...e, was: 'Tablet EMI' }] }).renames, []);
  assert.deepEqual(Object.keys(K.settingsPatch(g.raw, { cards: [] }).settings), ['cards'], 'lists that were not changed are not sent');
});
test('what is agreed with a person counts from the month it was typed in', () => {
  const g = month(), ravi = { name: 'Ravi', amt: 900, dir: 'in', note: '' }, say = (...list) => K.settingsPatch(g.raw, { allies: list }, NOW).settings.allies.map(a => a.since);
  assert.deepEqual(say(ravi), [DEC], 'new'); g.save({ settings: { allies: [{ ...ravi, since: '2026-09' }, { ...ravi, amt: 40, dir: 'out', since: '2026-10' }, { name: 'Nani', amt: 2500, dir: 'out' }] } });
  assert.deepEqual(g.s.cfg.allies.map(a => a.since), ['2026-09', '2026-10', '']);
  assert.deepEqual(say(ravi, { ...ravi, amt: '40', dir: 'out' }, { name: 'Nani', amt: 2500, dir: 'out', note: 'help' }), ['2026-09', '2026-10', ''], 'nothing new is agreed, also for one name in both directions');
  assert.deepEqual(say({ ...ravi, was: 'Ravi', name: 'Ravi K' }, { ...ravi, amt: 950 }, { ...ravi, dir: 'out' }), ['2026-09', DEC, DEC], 'a new name is no new agreement, a new amount or direction is');
  assert.deepEqual(K.restorePatch(JSON.stringify(K.backup(g.raw))).settings.allies.map(a => a.since), ['2026-09', '2026-10', undefined], 'a backup keeps it');
});
test('today is the day in India, wherever the device is', () => { assert.equal(K.today(Date.UTC(2026, 11, 31, 18, 29)), '2026-12-31'); assert.equal(K.today(Date.UTC(2026, 11, 31, 18, 31)), '2027-01-01'); });

/* ---------- Muse and backup ---------- */
test('the text for Muse is plain, short and names no single entry', () => {
  const g = month([['Salary', 50000, 'Income'], ['Home EMI', 9000, 'EMI', 'Home EMI'], ['PF', 1800, 'Invest']], [[2, 'Secret lunch', 700, 'Daily', 'Food'], [4, '', 300, 'Daily', 'Food'], [6, 'Axis card', 2000, 'Card', 'Part payment']],
    { emis: [{ name: 'Home EMI', amt: 9000, start: '2026-01', end: '2027-03' }], cards: [{ n: 'Axis card', dueDay: 12 }, { n: 'ZenCard', dueDay: 3 }] }), t = K.museText(g.s);
  for (const words of ['Updated 21 Dec 2026, 20:00.', 'DEC 2026: this month, so far\nIncome: ₹50,000', 'Invested: ₹1,800, ₹1,800 of it EPF', 'Everyday spending: ₹1,000 of a ₹10,000 limit, ₹9,000 left', 'Spent on Food: ₹1,000 in 2 entries', 'Home EMI: ₹9,000 a month until Mar 2027, 4 payments left counting this month, paid this month',
    'Axis card: paid ₹2,000 this month, not the full bill, due on day 12 of each month', 'ZenCard: no bill paid yet this month, due on day 3 of each month', 'Emergency fund: ₹0 of ₹3,00,000']) assert.ok(t.includes(words), `${words} is missing in:\n${t}`);
  assert.ok(!t.includes('Secret')); assert.ok(t.length < 1700, String(t.length));
});
test('only a real backup is taken back', () => {
  const g = month([['Salary', 5, 'Income']], [[1, 'Tea', 5]]), b = K.backup(g.raw), p = K.restorePatch(JSON.stringify(b)); assert.deepEqual([p.clean, p.months, p.settings, p.entries.length], [true, g.raw.months, g.raw.settings, 1]);
  for (const bad of ['', 'null', '[]', '{}', '{"app":"my-finance-kingdom"}', JSON.stringify({ ...b, version: 2 }), JSON.stringify({ ...b, months: { 'Dec 2026': [] } }), JSON.stringify({ ...b, months: { '2026-12': {} } }), JSON.stringify({ ...b, entries: {} })]) assert.throws(() => K.restorePatch(bad), /NO_BACKUP/, bad);
});
test('three years of entries come in one quick answer', async () => {
  const g = await sample({ setup: false }), list = Array.from({ length: 4500 }, (_, i) => ({ id: 'typed-big' + String(i).padStart(6, '0'), d: `202${4 + i % 3}-${String(1 + i % 12).padStart(2, '0')}-${String(1 + i % 28).padStart(2, '0')}`, n: 'Shop number ' + i % 40, a: 100 + i, t: 'daily', c: 'Food' }));
  await g.save({ entries: list }); const at = Date.now(), { state, raw } = await g.open(); assert.ok(Date.now() - at < 2500, 'took ' + (Date.now() - at)); assert.equal(Object.values(state.entries).flat().length, 4500); assert.ok(JSON.stringify(raw).length < 1e6);
});

/* ---------- what you own and owe ---------- */
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.51, `${m || ''} expected ${b}, got ${a}`);
const own = (settings, rows, entries) => { const g = month(rows, entries, settings); g.t = g.s.treasury; g.now = id => g.t.items.find(i => i.id === id).now; return g; };
test('gold and silver: weight, purity and your price, plus the making charges you paid', () => {
  const g = own({ assets: MORE.assets.slice(0, 3), prices: { gold: 12000, silver: 150 } });
  near(g.now('own-chain001'), 18.4 * 22 / 24 * 12000 + 21000); near(g.now('own-ring0001'), 4.2 * .75 * 12000 + 5200); near(g.now('own-silver01'), 120 * .925 * 150 + 1800);
  const no = own({ assets: MORE.assets.slice(0, 3), prices: { gold: 0, silver: 150 } }); assert.equal(no.now('own-chain001'), 182000, 'without a price it is what you paid'); near(no.now('own-silver01'), 120 * .925 * 150 + 1800);
  assert.deepEqual(g.t.kinds.map(k => [k.kind, k.list.length]), [['gold', 2], ['silver', 1]]);
});
test('funds, EPF, bank and FD', () => {
  const rows = [['PF', 3600, 'Invest']], g = own({ assets: [...MORE.assets.slice(3, 7), { id: 'own-ppf00001', kind: 'pf', name: 'PPF', value: 9000, on: '2026-10-31' }] }, rows);
  g.save({ months: { '2026-10': lines(rows), '2026-11': lines(rows), '2027-01': lines(rows) } }); g.t = g.s.treasury;
  assert.equal(g.now('own-funds001'), 96400); assert.equal(g.now('own-bank0001'), 38200); assert.equal(g.now('own-epf00001'), 142000 + 2 * 3600, 'November and December, not October and not next January'); assert.equal(g.now('own-ppf00001'), 9000, 'only when the box is ticked');
  near(g.now('own-fd000001'), 50000 * Math.pow(1 + .071 / 4, 4 * 323 / 365.25));
  const old = own({ assets: [{ id: 'own-fd000002', kind: 'fd', name: 'Old', value: 1000, rate: 8, on: '2024-01-01', end: '2025-01-01' }, { id: 'own-fd000003', kind: 'fd', name: 'No rate', value: 700 }] }); near(old.now('own-fd000002'), 1082.7, 'no interest after it ended'); assert.equal(old.now('own-fd000003'), 700);
});
test('what you owe: the EMIs that are left, what is on the card, and people', () => {
  const settings = { emis: [{ name: 'Laptop', amt: 5000, start: '2026-02', end: '2027-02' }, { name: 'Bike', amt: 1000, start: '2027-01', end: '2027-03' }, { name: 'Old', amt: 9, start: '2025-01', end: '2026-11' }], assets: [{ id: 'own-owe00001', kind: 'owe', name: 'Ravi', value: 12000 }, { id: 'own-bank0001', kind: 'bank', name: 'Bank', value: 50000 }] };
  let t = own(settings).t; assert.deepEqual([t.emis, t.card, t.people, t.owe, t.net], [18000, 0, 12000, 30000, 20000]);
  t = own(settings, [], [[5, 'Laptop', 5000, 'EMI']]).t; assert.equal(t.emis, 13000, 'the one of this month is paid');
  const g = own(settings); g.add({ a: 700, via: 'card' }); g.add({ a: 300, t: 'oneoff', n: 'Lamp', via: 'card' }); g.add({ a: 40, via: 'upi' }); assert.equal(g.s.treasury.card, 1000);
});
test('paid with a card: shown at once, counted with the card bill, never twice', () => {
  const g = month([['Salary', 50000, 'Income']]); g.add({ a: 700, via: 'card' }); g.add({ a: 40, via: 'cash' }); assert.equal(g.m.c.daily, 40); assert.equal(g.m.c.left, 49960); assert.deepEqual(K.kindsOf(g.s, DEC).map(k => [k.n, k.a, k.card, k.k]), [['Food', 740, 700, 2]]);
  g.add({ t: 'card', n: 'Axis card', a: 700 }); assert.equal(g.m.c.exp, 740); assert.equal(g.add({ t: 'bill', n: 'Rent', a: 5, via: 'card' }).entries[DEC].at(-1).via, undefined, 'only everyday things and one-offs have it');
});
test('things for the treasury are cleaned, and every save notes the net worth of this month', () => {
  const [x] = K.settingsPatch({}, { assets: [{ id: 'own-a', kind: 'gold', name: '  My   chain ', grams: '10.5', purity: 23, paid: '1,00,000', value: 5, extra: '', on: '2026-13-40', evil: 1 }, { id: 'own-b', kind: 'car', value: 1 }, { kind: 'bank', value: 1 }] }).settings.assets; assert.deepEqual(x, { id: 'own-a', kind: 'gold', name: 'My chain', grams: 10.5, purity: 22, paid: 100000 });
  const g = month(), p = K.withWorth(g.raw, K.settingsPatch(g.raw, { assets: [{ id: 'own-a', kind: 'bank', name: 'Bank', value: 5000 }] }), NOW); assert.deepEqual(p.settings.worth, { [DEC]: 5000 }); g.save(p);
  assert.deepEqual(K.withWorth(g.raw, K.entryPatch({ id: 'typed-aaaaaa', d: '2026-12-20', a: 5, t: 'daily' }, NOW), NOW).settings, undefined, 'nothing changed, nothing noted'); const q = K.withWorth(g.raw, { settings: { emis: [{ name: 'X', amt: 100, start: DEC, end: '2027-01' }] } }, NOW); assert.equal(q.settings.worth[DEC], 4800); assert.equal(q.settings.emis.length, 1);
  assert.equal(K.withWorth(month().raw, { entries: [] }, NOW).settings, undefined, 'no treasury, no net worth');
});

/* ---------- one line, quests, due days, looking back ---------- */
test('one line is understood the way people write', () => {
  const s = month([['Salary', 50000, 'Income'], ['Nani', 4000, 'Bill'], ['PF', 3600, 'Invest']], [[3, 'Gym', 900, 'Daily', 'Sport']], { emis: [{ name: 'Camera EMI', amt: 4000, start: '2026-02', end: '2027-01' }] }).s, day = '2026-12-21';
  for (const [w, want] of Object.entries({ 'tea 20': { a: 20, n: 'Tea', t: 'daily', c: 'Food', d: day }, '20 tea': { a: 20, n: 'Tea' }, 'petrol 500 card': { a: 500, c: 'Fuel', via: 'card' }, 'auto 60 yesterday': { a: 60, c: 'Transport', d: '2026-12-20' }, 'kal chai 15': { d: '2026-12-20', n: 'Chai' }, '₹1,250.50 vegetables upi': { a: 1250.5, c: 'Groceries', via: 'upi' },
    '12 dec dinner 640': { d: '2026-12-12', a: 640 }, 'dinner 640 on 28 nov': { d: '2026-11-28', a: 640, n: 'Dinner' }, 'shoes 2k': { a: 2000, c: 'Shopping' }, 'milk 2 litre 120': { a: 120, c: 'Groceries' }, 'camera emi 4000': { t: 'emi', n: 'Camera EMI', a: 4000 }, 'nani 4000': { t: 'bill', n: 'Nani' }, 'salary 50000': { t: 'income', n: 'Salary' }, 'epf 3600': { t: 'invest', n: 'PF' },
    'nifty sip 2500': { t: 'invest', n: 'Nifty sip' }, 'gym 900': { c: 'Sport' }, 'sport 70': { c: 'Sport', n: '' }, 500: { a: 500, c: 'Other', n: '' }, 'food 80': { c: 'Food', n: '' }, 'something odd 75': { c: 'Other', n: 'Something odd' }, 'medicine rs 340 cash': { a: 340, c: 'Health', via: 'cash', n: 'Medicine' }, 'Tea for 20/-': { a: 20, n: 'Tea' } })) row(K.oneLine(w, s) || {}, want);
  for (const w of ['', '   ', 'tea', 'tea 0', 'card', 'yesterday']) assert.equal(K.oneLine(w, s), null, w);
});
test('weekly quests are the same on every device, are won and lost, and the streak counts days', () => {
  const g = month([], [[14, '', 90], [15, '', 500, 'Daily', 'Food'], [16, '', 60], [17, '', 60], [18, '', 60], [20, '', 1500, 'Daily', 'Shopping'], [21, 'SIP', 500, 'Invest']]); assert.equal(K.mondayOf('2026-12-20'), '2026-12-14'); assert.equal(K.mondayOf('2026-12-21'), '2026-12-21');
  const w = K.weekQuests(g.s, '2026-12-14'), again = K.weekQuests(K.state(JSON.parse(JSON.stringify(g.raw)), NOW), '2026-12-14'); assert.equal(w.quests.length, 3); assert.deepEqual(w, again); assert.equal(new Set(w.quests.map(q => q.id)).size, 3); assert.ok(w.quests.every(q => q.state !== 'wait'), 'a week that is over has no open quests');
  const all = {}; for (let i = 0, m = '2026-12-14'; i < 12; i++, m = K.addDays(m, 7)) K.weekQuests(g.s, m).quests.forEach(q => { all[q.id] = q; }); assert.ok(Object.keys(all).length >= 5, Object.keys(all).join());
  const x = K.game(g.s); row(x, { streak: 2, best: 5, today: true }); assert.equal(x.wins.reduce((a, v) => a + v.ok, 0), x.won); row(K.game(month().s), { streak: 0, best: 0, won: 0 });
  assert.equal(K.game(K.state(g.raw, NOW + 86400000)).streak, 2, 'it is kept until the day is over'); assert.equal(K.game(K.state(g.raw, NOW + 2 * 86400000)).streak, 0); assert.ok(K.weekQuests(month().s, '2026-12-14').quests.every(q => q.state === 'no'), 'doing nothing wins nothing');
});
test('what is due soon, until it is paid', () => {
  const settings = { emis: [{ name: 'Laptop', amt: 5000, start: '2026-02', end: '2027-02', dueDay: 23 }, { name: 'Late', amt: 1, start: '2026-02', end: '2027-02', dueDay: 2 }, { name: 'Over', amt: 1, start: '2026-02', end: '2026-11', dueDay: 23 }], cards: [{ n: 'Axis', dueDay: 21 }, { n: 'None' }] };
  assert.deepEqual(K.dueDays(month([], [], settings).s, 5).map(x => [x.n, x.d]), [['Axis', '2026-12-21'], ['Laptop', '2026-12-23']]); assert.deepEqual(K.dueDays(month([], [[20, 'Laptop', 5000, 'EMI'], [21, 'Axis card', 900, 'Card']], settings).s, 5), []); assert.equal(K.dueDays(month([], [[21, 'Axis card', 9, 'Card', 'Part payment']], settings).s, 0).length, 1, 'a part is not the whole bill');
  assert.deepEqual(K.dueDays(month([], [], settings).s, 14).map(x => x.d), ['2026-12-21', '2026-12-23', '2027-01-02'], 'also over the end of the year');
});
test('the calendar file: every month, the last day of short months, until the EMI ends, and no amounts', () => {
  const s = month([], [], { emis: [{ name: 'Laptop; "M4", big', amt: 5432, start: '2026-02', end: '2027-02', dueDay: 23 }, { name: 'Ends', amt: 1, start: '2026-02', end: '2026-12', dueDay: 5 }, { name: 'Later', amt: 1, start: '2027-03', end: '2027-04', dueDay: 31 }], cards: [{ n: 'Axis', dueDay: 4 }] }).s, f = K.calendarFile(s), l = f.split('\r\n');
  assert.equal(l[0], 'BEGIN:VCALENDAR'); assert.equal(l.at(-2), 'END:VCALENDAR'); assert.equal(f.split('BEGIN:VEVENT').length, 4, 'the one that is over is left out'); assert.ok(l.every(x => Buffer.byteLength(x) <= 75), 'lines are folded'); assert.ok(!f.includes('5432') && !f.includes('5,432'));
  for (const x of ['DTSTART;VALUE=DATE:20261223', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=23;UNTIL=20270223', 'SUMMARY:Laptop\\; "M4"\\, big is due', 'DTSTART;VALUE=DATE:20270104', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=4', 'DTSTART;VALUE=DATE:20270331', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1;UNTIL=20270430']) assert.ok(l.includes(x), `${x}\n${f}`);
  assert.equal(new Set(l.filter(x => x.startsWith('UID:'))).size, 3); assert.equal(K.calendarFile(month().s), '');
});
test('the report card compares with the month before and gives one tip that fits', () => {
  const g = month([['Salary', 50000, 'Income'], ['Rent', 12000, 'Bill'], ['SIP', 5000, 'Invest']], [[2, '', 9000, 'Daily', 'Food']]); g.save({ months: { '2026-11': lines([['Salary', 50000, 'Income'], ['Rent', 15000, 'Bill'], ['Food', 4000, 'Daily']]) } });
  const r = K.report(g.s, DEC); assert.equal(r.prev, '2026-11'); assert.deepEqual([r.better.n, r.better.diff, r.worse.n, r.worse.diff], ['Bills and support', -3000, 'Everyday spending', 5000]); assert.match(r.tip, /Keep going/); assert.equal(K.report(g.s, '2026-11').p, null);
  const tip = (rows, entries, settings) => K.report(month(rows, entries, settings).s, DEC).tip, S = ['Salary', 50000, 'Income'];
  assert.match(tip([['Rent', 5, 'Bill']]), /Add your income/); assert.match(tip([S, ['Axis', 100, 'Card', '', 'No']]), /whole Axis bill/); assert.match(tip([S, ['Rent', 60000, 'Bill']]), /₹10,000 more than came in/); assert.match(tip([S], [[1, '', 700, 'Daily', 'Food']], { limits: [{ c: 'food', a: 500 }] }), /Food went ₹200 over/);
  assert.match(tip([S], [[1, '', 13000, 'Daily', 'Food']]), /₹3,000 over the limit/); assert.match(tip([S, ['Rent', 42000, 'Bill']]), /₹2,000 more saved gives you 2 stars/); assert.match(tip([S]), /into an investment/);
});
test('the search finds names, kinds, months, amounts and how it was paid', () => {
  const g = month([['Rent', 12000, 'Bill']], [[2, 'Petrol pump', 500, 'Daily', 'Fuel'], ['2026-11-04', 'Petrol', 450, 'Daily', 'Fuel'], [5, 'Refund petrol', 80, 'Bonus']]); g.add({ a: 60, n: 'Auto', c: 'Transport', via: 'cash' }); const f = w => K.search(g.s, w), n = w => f(w).list.map(e => e.n);
  assert.deepEqual(n('petrol'), ['Refund petrol', 'Petrol pump', 'Petrol']); assert.deepEqual([f('petrol').sum, f('petrol').months], [950, 2], 'money that came in is not added'); assert.deepEqual(n('petrol nov'), ['Petrol']); assert.deepEqual(n('cash'), ['Auto']); assert.deepEqual(n('12000'), ['Rent']); assert.deepEqual(n('FUEL dec'), ['Petrol pump']); assert.deepEqual(n(' '), []); assert.deepEqual(n('zzz'), []);
});
test('the Excel file is a whole zip with right check sums, text stays text', async () => {
  const g = await sample({ more: true }), { state } = await g.open(); state.cfg.assets[0].name = '=1+1 & <b>'; state.treasury.items[0].name = '=1+1 & <b>'; const b = Buffer.from(Excel.everything(state, K)), files = {}; let i = 0;
  while (b.readUInt32LE(i) === 0x04034b50) { const size = b.readUInt32LE(i + 18), n = b.readUInt16LE(i + 26), name = b.toString('utf8', i + 30, i + 30 + n), d = b.subarray(i + 30 + n, i + 30 + n + size); assert.equal(b.readUInt32LE(i + 14), zlib.crc32(d), name); files[name] = d.toString('utf8'); i += 30 + n + size; }
  assert.equal(b.readUInt32LE(i), 0x02014b50); assert.equal(Object.keys(files).length, 10); assert.equal(b.readUInt16LE(b.length - 12), 10); const t = files['xl/worksheets/sheet4.xml']; assert.ok(t.includes('=1+1 &amp; &lt;b&gt;</t>')); assert.ok(!Object.values(files).some(x => /<f>|undefined|NaN/.test(x)));
  assert.equal((files['xl/worksheets/sheet2.xml'].match(/<row /g) || []).length, 1 + Object.values(state.entries).flat().length); assert.ok(files['xl/worksheets/sheet2.xml'].includes('counts with the card bill'));
});
test('a backup keeps the treasury and how things were paid', () => { const g = own({ ...MORE }); g.add({ a: 5, via: 'card' }); const p = K.restorePatch(JSON.stringify(K.backup(g.raw))); assert.deepEqual([p.settings.assets, p.settings.chests, p.entries.at(-1).via], [g.raw.settings.assets, g.raw.settings.chests, 'card']); });
