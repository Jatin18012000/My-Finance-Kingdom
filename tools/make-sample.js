/**
 * Writes public/sample.json: an invented household with fourteen months. Nobody in it is real.
 * The app shows it until it is joined to your own database, and make_sheets.py turns it into the example sheet.
 *   node tools/make-sample.js && python tools/make_sheets.py
 */
'use strict';
const fs = require('fs'), path = require('path');

const keys = ['2025-11', '2025-12', ...Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`)], months = {};
keys.forEach((k, i) => {
  const hard = i === 3 || i === 8, party = i === 1, last = i === keys.length - 1, line = (n, a, t, more) => ({ n, a, t, ...more });
  months[k] = [
    line('Salary', 78000 + (i > 6 ? 6000 : 0), 'income'), ...(k >= '2026-04' ? [line('Asha', 1200, 'income')] : []), line('PF', 3600, 'invest'),
    line('Home loan', 14200, 'emi', { e: 'Home loan' }), ...(k <= '2026-09' ? [line('Laptop', 4300, 'emi', { e: 'Laptop' })] : []), ...(k >= '2026-04' ? [line('Scooter', 2400, 'emi', { e: 'Scooter' })] : []),
    line('Axis card', hard ? 26400 : 6200 + i * 130, 'card', hard ? { unpaid: true } : {}), line('Nani', 5000, 'bill'), line('Electricity', 1300 + (i % 4) * 160, 'bill'),
    ...(last ? [] : [line('Food and travel', hard ? 14800 : 7600 + (i % 3) * 700, 'daily')]), ...(party ? [line('Family function', 21000, 'oneoff')] : []), ...(hard ? [] : [line('Index fund SIP', 6000 + i * 250, 'invest')])
  ];
});
const spent = [['03', 'Vegetables', 320, 'Groceries', 'upi'], ['05', 'Petrol', 900, 'Fuel', 'upi'], ['08', 'Dinner', 780, 'Food', 'upi'], ['11', 'Shoes', 1890, 'Shopping', 'upi'], ['14', 'Medicine', 410, 'Health', 'cash'], ['17', 'Movie', 560, 'Fun', 'upi'], ['20', 'Auto', 120, 'Transport', 'cash'], ['21', 'Headphones', 1899, 'Shopping', 'card']];
const sample = {
  about: 'An invented household. Nobody in here is real. Made by tools/make-sample.js.', today: '2026-12-21',
  settings: {
    values: { dailyLimit: 10000, vaultTarget: 15000, emergencySaved: 132000, emergencyTarget: 200000, investBefore: 60000, investTarget: 300000, star1: 10, star2: 20, star3: 30 },
    emis: [{ name: 'Home loan', amt: 14200, start: '2024-02', end: '2039-01', dueDay: 5, total: null, icon: '🏠', by: '' }, { name: 'Laptop', amt: 4300, start: '2025-10', end: '2026-09', dueDay: 12, total: null, icon: '💻', by: '' }, { name: 'Scooter', amt: 2400, start: '2026-04', end: '2027-03', dueDay: 18, total: null, icon: '🏍️', by: 'Asha' }],
    cards: [{ n: 'Axis card', dueDay: 4 }, { n: 'Canara card', dueDay: 26 }],
    allies: [{ name: 'Asha', amt: 1200, dir: 'in', note: 'half of the scooter', since: '2026-04' }, { name: 'Nani', amt: 5000, dir: 'out', note: 'home help', since: '' }],
    limits: [{ c: 'Food', a: 3000 }, { c: 'Fuel', a: 2500 }], chests: [{ id: 'own-chest001', name: 'Goa trip', icon: '🏖️', target: 40000, saved: 14000, by: '2027-05' }],
    assets: [
      { id: 'own-sheet0001', kind: 'gold', name: 'Wedding chain', grams: 18.4, purity: 22, paid: 182000, extra: 21000, on: '2025-02-11' }, { id: 'own-sheet0002', kind: 'gold', name: 'Ring', grams: 4.2, purity: 18, paid: 36500, extra: 5200, on: '2026-05-09' },
      { id: 'own-sheet0003', kind: 'silver', name: 'Anklets', grams: 120, purity: 925, paid: 14500, extra: 1800 }, { id: 'own-sheet0004', kind: 'funds', name: 'Index funds', value: 96400, paid: 84000, on: '2026-12-20' }, { id: 'own-sheet0005', kind: 'pf', name: 'EPF', value: 131000, on: '2026-11-30', epf: true },
      { id: 'own-sheet0006', kind: 'bank', name: 'Savings account', value: 38200, on: '2026-12-20' }, { id: 'own-sheet0007', kind: 'fd', name: 'SBI FD', value: 50000, rate: 7.1, on: '2026-02-01', end: '2027-02-01' }, { id: 'own-sheet0008', kind: 'owe', name: 'Ravi', value: 6000, on: '2026-10-02' }],
    prices: { gold: 12400, silver: 165, on: '2026-12-01' }, worth: {}
  },
  months, entries: spent.map(([d, n, a, c, via], i) => ({ id: `sheet-${String(i + 1).padStart(6, '0')}`, d: `2026-12-${d}`, n, a, t: 'daily', c, part: false, top: false, via }))
};
/* a line that climbs, as if the net worth had been noted every month */
const K = require('../public/rules.js'), net = Math.round(K.state(sample, Date.parse('2026-12-21T12:00:00Z')).treasury.net); keys.forEach((k, i) => { sample.settings.worth[k] = net - (keys.length - 1 - i) * 24500 - (i % 3) * 2700; });
module.exports = sample;
if (require.main === module) { fs.writeFileSync(path.join(__dirname, '..', 'public', 'sample.json'), JSON.stringify(sample, null, 1) + '\n'); console.log('public/sample.json written'); }
