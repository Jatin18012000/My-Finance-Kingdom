/**
 * Reads a filled-in budget sheet the way the app does, and says what the app will show. Nothing is sent anywhere.
 *   node tools/check.js private/my-budget.xlsx
 * It ends with an error when a row needs a look. Needs Node 20.12 or newer.
 */
'use strict';
const fs = require('fs'), Sheet = require('../public/sheet.js'), K = require('../public/rules.js');

async function check(bytes, say = console.log, now = Date.now()) {
  const r = await Sheet.read(bytes, now);
  if (!r.patch) { say(`Not ready yet, ${r.problems.length} to look at:`); r.problems.forEach(p => say('  - ' + p)); return false; }
  const st = K.state({ ...r.patch, made: now }, now), rs = n => K.rupees_(n).padStart(11);
  say(`Found: ${Sheet.inWords(r.found)}.\n\nMonth      Came in      Spent   Invested       Left   Saved  Stars`);
  for (const k of Object.keys(st.months).sort()) { const c = st.months[k].c; say(`${k}${rs(c.inc + c.bonus + c.carry)}${rs(c.exp)}${rs(c.inv)}${rs(c.left)}${(c.pct.toFixed(1) + '%').padStart(8)}  ${'*'.repeat(c.stars)}`); }
  if (st.treasury.any) say(`\nYou own ${K.rupees_(st.treasury.own)}, you owe ${K.rupees_(st.treasury.owe)} (EMIs still to pay ${K.rupees_(st.treasury.emis)}). Net worth: ${K.rupees_(st.treasury.net)}`);
  if (st.hints.length) say(`\nThese EMIs are in the months, but not in the tab "EMIs": ${st.hints.map(h => h.name).join(', ')}`);
  say('\nCompare these with what you know. When they are right, bring the file into the app: "My Excel file" at the first start, or Menu, Settings, Your numbers, Excel file.');
  return true;
}

module.exports = { check };
if (require.main === module) {
  const file = process.argv[2]; if (!file) { console.error('Which file? node tools/check.js private/my-budget.xlsx'); process.exit(2); }
  check(fs.readFileSync(file)).then(ok => { process.exitCode = ok ? 0 : 1; }, e => { console.error(/NO_SHEET/.test(e.message) ? 'That is not a budget sheet. Start with public/sheet/my-finance-sheet.xlsx.' : e.message); process.exitCode = 1; });
}
