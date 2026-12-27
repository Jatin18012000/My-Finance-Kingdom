/**
 * A whole invented household: five months, and the amounts of November and December typed one by one.
 * Every name and every amount is made up.
 */
'use strict';
const { cloud } = require('./cloud.js');

const HEAD = [['Salary', 62000, 'Income'], ['PF', 3600, 'Invest']];
const MONTHS = {
  'Aug 2026': [...HEAD, ['Home loan', 14200, 'EMI', 'Home loan'], ['Laptop', 5300, 'EMI', 'Laptop'], ['Fridge', 2150, 'EMI', 'Fridge'], ['Axis card', 11800, 'Card', '', 'Yes'], ['Nani', 4000, 'Bill'], ['Electricity', 1900, 'Bill'], ['Food and travel', 9400, 'Daily'], ['Index fund SIP', 2500, 'Invest']],
  'Sep 2026': [...HEAD, ['Home loan', 14200, 'EMI', 'Home loan'], ['Laptop', 5300, 'EMI', 'Laptop'], ['Fridge', 2150, 'EMI', 'Fridge'], ['Axis card', 24300, 'Card', '', 'No'], ['Nani', 4000, 'Bill'], ['Electricity', 2100, 'Bill'], ['Food and travel', 15900, 'Daily']],
  'Oct 2026': [...HEAD, ['Tax refund', 8200, 'Bonus'], ['Home loan', 14200, 'EMI', 'Home loan'], ['Laptop', 5300, 'EMI', 'Laptop'], ['Fridge', 2150, 'EMI', 'Fridge'], ['Axis card', 9100, 'Card', '', 'Yes'], ['Nani', 4000, 'Bill'], ['Electricity', 1500, 'Bill'], ['Food and travel', 8700, 'Daily'], ['Index fund SIP', 2500, 'Invest']],
  'Nov 2026': [...HEAD, ['Asha', 1990, 'Income'], ['Home loan', 14200, 'EMI', 'Home loan'], ['Laptop', 5300, 'EMI', 'Laptop'], ['Cycle for Asha', 1990, 'EMI', 'Cycle for Asha'], ['Axis card', 7650, 'Card', '', 'Yes'], ['Nani', 4000, 'Bill'], ['Electricity', 1200, 'Bill'], ['Food and travel', 7900, 'Daily'], ['Trip to the hills', 6400, 'One-off'], ['Index fund SIP', 2500, 'Invest']],
  'Dec 2026': [...HEAD, ['Asha', 1990, 'Income'], ['Home loan', 14200, 'EMI', 'Home loan'], ['Laptop', 5300, 'EMI', 'Laptop'], ['Cycle for Asha', 1990, 'EMI', 'Cycle for Asha'], ['Nani', 4000, 'Bill']]
};
const SETTINGS = {
  settings: { dailyLimit: 10000, vaultTarget: 15000, emergencySaved: 84000, emergencyTarget: 200000, investTarget: 150000, investBefore: 41000 },
  emis: [{ name: 'Home loan', amt: 14200, start: '2024-02', end: '2039-01', dueDay: 5, icon: '🏠' }, { name: 'Laptop', amt: 5300, start: '2026-02', end: '2027-01', dueDay: 12, icon: '💻' },
    { name: 'Fridge', amt: 2150, start: '2025-11', end: '2026-10', dueDay: 8, icon: '🧊' }, { name: 'Cycle for Asha', amt: 1990, start: '2026-11', end: '2027-10', dueDay: 18, icon: '🚲', by: 'Asha' }],
  cards: [{ n: 'Axis card', dueDay: 4 }, { n: 'Canara card', dueDay: 26 }],
  allies: [{ name: 'Asha', amt: 1990, dir: 'in', note: 'cycle EMI' }, { name: 'Nani', amt: 4000, dir: 'out', note: 'home help' }]
};
/** What they own and owe, limits and a chest of their own. */
const MORE = {
  assets: [{ id: 'own-chain001', kind: 'gold', name: 'Wedding chain', grams: 18.4, purity: 22, paid: 182000, extra: 21000, on: '2025-02-11' }, { id: 'own-ring0001', kind: 'gold', name: 'Ring', grams: 4.2, purity: 18, paid: 36500, extra: 5200, on: '2026-05-02' },
    { id: 'own-silver01', kind: 'silver', name: 'Anklets', grams: 120, purity: 925, paid: 14500, extra: 1800 }, { id: 'own-funds001', kind: 'funds', name: 'Index funds', value: 96400, paid: 84000, on: '2026-12-20' }, { id: 'own-epf00001', kind: 'pf', name: 'EPF', value: 142000, on: '2026-10-31', epf: true },
    { id: 'own-bank0001', kind: 'bank', name: 'Axis savings', value: 38200, on: '2026-12-20' }, { id: 'own-fd000001', kind: 'fd', name: 'SBI FD', value: 50000, rate: 7.1, on: '2026-02-01', end: '2027-02-01' }, { id: 'own-owe00001', kind: 'owe', name: 'Ravi', value: 12000, on: '2026-09-14' }],
  prices: { gold: 12400, silver: 165, on: '2026-12-01' }, limits: [{ c: 'Food', a: 900 }, { c: 'Fuel', a: 3000 }], chests: [{ id: 'own-chest001', name: 'Goa trip', icon: '🏖️', target: 40000, saved: 14000, by: '2027-05' }]
};
/* what, kind, from, to */
const SPENDS = [['Vegetables', 'Groceries', 60, 380], ['Lunch', 'Food', 80, 260], ['Auto', 'Transport', 40, 180], ['', 'Food', 90, 420], ['Petrol', 'Fuel', 200, 450], ['Medicine', 'Health', 80, 390], ['Movie', 'Fun', 250, 480], ['T-shirt', 'Shopping', 300, 620], ['', 'Groceries', 90, 450], ['Haircut', 'Other', 100, 150]];

/** December so far, as [day, name, amount, type, kind, on top]. Always the same, because the "random" numbers start from the same place. */
function december() {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, out = [];
  for (let day = 1; day <= 21; day++) for (let n = 0; n < 1 + Math.floor(rnd() * 2.4); n++) {
    const [what, kind, lo, hi] = SPENDS[Math.floor(rnd() * SPENDS.length)];
    out.push([`2026-12-${String(day).padStart(2, '0')}`, what, Math.round(lo + rnd() * (hi - lo)) + (rnd() < .15 ? .5 : 0), 'Daily', kind]);
  }
  return [...out, ['2026-12-02', 'Phone bill', 1210, 'Bill'], ['2026-12-03', 'Nani', 4000, 'Bill'], ['2026-12-04', 'Axis card', 5450, 'Card'], ['2026-12-05', 'Home loan', 14200, 'EMI'], ['2026-12-06', 'Index fund SIP', 2500, 'Invest'],
    ['2026-12-09', 'Canara card', 3000, 'Card', 'Part payment'], ['2026-12-10', 'Nani', 500, 'Bill', '', 'Yes'], ['2026-12-12', 'Laptop', 5300, 'EMI'], ['2026-12-14', "Friend's wedding", 2300, 'One-off'], ['2026-12-15', 'Old books sold', 900, 'Bonus'], ['2026-12-16', 'Gold', 1500, 'Invest']];
}
const ENTRIES = [['2026-11-24', 'Dinner', 640, 'Daily', 'Food'], ['2026-11-27', 'Petrol', 550, 'Daily', 'Fuel'], ...december()];

const TYPE = { Income: 'income', Bonus: 'bonus', 'Carried over': 'carry', EMI: 'emi', Card: 'card', Bill: 'bill', Daily: 'daily', 'One-off': 'oneoff', Invest: 'invest' };
const lines = rows => rows.map(([n, a, type, e, paid]) => ({ n, a, t: TYPE[type], ...(e ? { e } : {}), ...(paid === 'No' ? { unpaid: true } : {}) }));
const monthKey = name => `${name.slice(-4)}-${String(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(name.slice(0, 3)) + 1).padStart(2, '0')}`;

let count = 0;
/** Saves entries from a second device. */
const typeIn = (g, list) => g.save({ entries: list.map(([d, n, a, type = 'Daily', c = '', top = '']) => ({ id: `typed-sample${String(++count).padStart(6, '0')}`, d, n, a, t: TYPE[type], c: c === 'Part payment' ? '' : c, part: c === 'Part payment', top: top === 'Yes', added: `${d}T10:00:00+05:30` })) });
/** setup: settings saved and amounts typed. Without it only the months are there. */
async function sample({ now = '2026-12-21 20:00', months = MONTHS, setup = true, entries = ENTRIES, more = false } = {}) {
  const g = await cloud({ now });
  await g.open(); await g.save({ months: Object.fromEntries(Object.keys(months).map(n => [monthKey(n), lines(months[n])])) });
  if (setup) { await g.settings(SETTINGS); if (entries.length) await typeIn(g, entries); }
  if (more) { await g.settings(MORE); await g.save({ settings: { worth: { '2026-10': -1990000, '2026-11': -1960000 } }, entries: [{ id: 'typed-oncard0001', d: '2026-12-21', n: 'Headphones', a: 1899, t: 'daily', c: 'Shopping', via: 'card' }] }); }
  return g;
}
module.exports = { sample, typeIn, lines, MONTHS, SETTINGS, ENTRIES, MORE };
