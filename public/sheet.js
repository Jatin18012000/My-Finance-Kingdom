/**
 * MY FINANCE KINGDOM: reads the numbers of a sheet from Excel, Google Sheets or Numbers. Two kinds work:
 *   our own sheet (sheet/my-finance-sheet.xlsx). A row that cannot be understood is named with its tab and number, and then nothing is changed.
 *   any list with a date and an amount in each row, for example an expense list or a statement. Rows without them are left out, and counted.
 * It is read here on the device.
 */
(function (root) {
'use strict';
const inNode = typeof module === 'object' && !!module.exports, K = inNode ? require('./rules.js') : root.Kingdom;

/* ===== an .xlsx file is a zip of small XML files ===== */

/* A budget is small. Whatever is far bigger than one, or was made to keep the app busy for ever, is refused instead of read. */
const LIMIT = { file: 12e6, text: 80e6, rows: 50000, cols: 400, cells: 600000, tabs: 60, list: 300, lines: 20000 }, big = () => { throw new Error('BIG_SHEET'); }, broken = () => { throw new Error('NO_SHEET'); };
const sign = n => (n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : ''), NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = s => s.replace(/&(?:#x([0-9a-f]{1,8})|#(\d{1,8})|(amp|lt|gt|quot|apos));/gi, (x, hex, dec, name) => (hex ? sign(parseInt(hex, 16)) : dec ? sign(+dec) : NAMED[name.toLowerCase()]));
const attr = (s, name) => { const m = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(s); return m ? unxml(m[1]) : ''; };
/* every <name ...>...</name> in a text, whatever letters some programs put in front of the name. It goes through the text once, from front to back. */
function tags(s, name) {
  const start = new RegExp(`<((?:\\w+:)?${name})(?=[\\s/>])`, 'g'), out = []; let m;
  while ((m = start.exec(s))) {
    const from = start.lastIndex, end = s.indexOf('>', from); if (end < 0) broken(); const empty = s[end - 1] === '/', close = empty ? end + 1 : s.indexOf(`</${m[1]}>`, end); if (close < 0) broken();
    start.lastIndex = empty ? close : close + m[1].length + 3; out.push({ at: s.slice(from, empty ? end - 1 : end), in: empty ? '' : s.slice(end + 1, close), first: m.index, last: start.lastIndex });
  }
  return out;
}
const without = (s, name) => { let out = '', i = 0; for (const t of tags(s, name)) { out += s.slice(i, t.first); i = t.last; } return out + s.slice(i); };

async function unzip(bytes) {
  if (bytes.length > LIMIT.file) big(); const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), text = new TextDecoder(), files = new Map(); let end = -1, left = LIMIT.text;
  for (let i = bytes.length - 22; i >= 0 && i > bytes.length - 66000; i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('NO_SHEET');
  for (let n = v.getUint16(end + 10, true), i = v.getUint32(end + 16, true); n > 0; n--) {
    if (v.getUint32(i, true) !== 0x02014b50) throw new Error('NO_SHEET');
    const how = v.getUint16(i + 10, true), size = v.getUint32(i + 20, true), name = v.getUint16(i + 28, true), at = v.getUint32(i + 42, true), from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    files.set(text.decode(bytes.subarray(i + 46, i + 46 + name)), { how, data: bytes.subarray(from, from + size) }); i += 46 + name + v.getUint16(i + 30, true) + v.getUint16(i + 32, true);
  }
  return async name => {
    const f = files.get(name); if (!f) return '';
    if (f.how === 0) { left -= f.data.length; if (left < 0) big(); return text.decode(f.data); }
    const from = new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts = []; /* a small file can hold gigabytes of nothing, so it is counted while it unfolds */
    for (;;) { const { done, value } = await from.read(); if (done) break; left -= value.length; if (left < 0) { from.cancel().catch(() => {}); big(); } parts.push(value); }
    return text.decode(await new Blob(parts).arrayBuffer());
  };
}
/* {tab name: [[cell, cell, ...], ...]}, numbers as numbers, everything else as text */
async function tables(bytes) {
  try { return await open(bytes); } catch (e) { throw /^(BIG_SHEET|NO_SHEET)$/.test(e.message) ? e : new Error('NO_SHEET'); } /* cut off or damaged */
}
async function open(bytes) {
  const file = await unzip(bytes), book = await file('xl/workbook.xml'); if (!book) throw new Error('NO_SHEET');
  const links = Object.fromEntries(tags(await file('xl/_rels/workbook.xml.rels'), 'Relationship').map(r => [attr(r.at, 'Id'), attr(r.at, 'Target').replace(/^\/?(?:xl\/)?/, 'xl/')]));
  const words = s => tags(s.includes('rPh') ? without(s, 'rPh') : s, 't').map(t => unxml(t.in)).join(''), shared = tags(await file('xl/sharedStrings.xml'), 'si').map(s => words(s.in));
  const colOf = ref => [...ref.replace(/[^A-Z]/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1, out = Object.create(null), from1904 = /date1904="(?:1|true)"/.test(book), all = tags(book, 'sheet'); let cells_ = 0; if (all.length > LIMIT.tabs) big();
  for (const s of all) {
    const rows = []; let r = -1;
    for (const row of tags(await file(links[attr(s.at, '(?:\\w+:)?id')]), 'row')) {
      r = attr(row.at, 'r') ? +attr(row.at, 'r') - 1 : r + 1; if (!Number.isInteger(r) || r < 0) broken(); const cells = []; let c = -1, some = false;
      for (const x of tags(row.in, 'c')) {
        c = attr(x.at, 'r') ? colOf(attr(x.at, 'r')) : c + 1; if (!x.in) continue; if (++cells_ > LIMIT.cells) big(); if (c < 0 || c >= LIMIT.cols) { if (/<(?:\w+:)?(?:v|is)[\s>]/.test(x.in)) big(); continue; } some = true; const kind = attr(x.at, 't'), v = (tags(x.in, 'v')[0] || {}).in;
        cells[c] = kind === 's' ? shared[+v] || '' : kind === 'inlineStr' ? words(x.in) : kind === 'str' ? unxml(v || '') : kind === 'b' ? (v === '1' ? 'yes' : 'no') : kind === 'e' || v === undefined || v === '' ? '' : Number(v);
      }
      if (r < LIMIT.rows) rows[r] = cells; else if (some) big(); /* far below the numbers there are often a few empty rows */
    }
    out[attr(s.at, 'name')] = rows;
  }
  return { out, shift: from1904 ? 1462 : 0 };
}

/* ===== from cells to amounts, days and months ===== */

const plain = s => K.plain_(String(s == null ? '' : s).replace(/\([^)]*\)/g, ' ')), blank = v => v === undefined || v === null || String(v).trim() === '';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], two = n => String(n).padStart(2, '0');
const real = (y, m, d) => { const s = `${y}-${two(m)}-${two(d)}`, t = new Date(s + 'T00:00:00Z'); return m >= 1 && m <= 12 && !isNaN(t) && t.toISOString().slice(0, 10) === s ? s : ''; };
/* A day: a real date of the sheet, "3 Dec 2026", "Dec 3, 2026", "2026-12-03", or "03/12/2026" with the day first, as in India (us: with the month first). A time behind it does not matter. */
const TIME = /[\s,t]+\d{1,2}[:.]\d\d(?:[:.]\d\d)?(?:\.\d+)?\s*(?:[ap]\.?m\.?)?\s*(?:z|ist|[+-]\d\d:?\d\d)?$/, SLASH = /^(\d{1,2})[-/.](\d{1,2})[-/.](20\d\d|\d\d)$/, year = y => (y.length === 2 ? '20' + y : y);
const tidy = v => String(v).trim().toLowerCase().replace(TIME, '').replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/, '');
function dayOf(v, shift, us) {
  if (typeof v === 'number') return v + shift > 20000 && v + shift < 80000 ? new Date((Math.floor(v + shift) - 25569) * 864e5).toISOString().slice(0, 10) : '';
  const s = tidy(v); let m;
  if ((m = /^(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s))) return real(m[1], +m[2], +m[3]);
  if ((m = SLASH.exec(s))) return us ? real(year(m[3]), +m[1], +m[2]) : real(year(m[3]), +m[2], +m[1]);
  if ((m = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3})[a-z]*\.?[\s,-]+(20\d\d|\d\d)$/.exec(s))) return real(year(m[3]), MONTHS.indexOf(m[2]) + 1, +m[1]);
  if ((m = /^([a-z]{3})[a-z]*\.?[\s-]+(\d{1,2})(?:st|nd|rd|th)?[\s,-]+(20\d\d|\d\d)$/.exec(s))) return real(year(m[3]), MONTHS.indexOf(m[1]) + 1, +m[2]);
  return '';
}
/* A month: "Dec 2026", "December 2026", "Dec-26", "2026-12", "12/2026", or any day in it. */
function monthOf(v, shift) {
  const s = String(v).trim().toLowerCase(); let m;
  if (typeof v !== 'number') {
    if ((m = /^([a-z]{3})[a-z]*\.?[\s,'’-]*(20\d\d|\d\d)$/.exec(s)) && MONTHS.includes(m[1])) return `${m[2].length === 2 ? '20' + m[2] : m[2]}-${two(MONTHS.indexOf(m[1]) + 1)}`;
    if ((m = /^(20\d\d)[-/.](\d{1,2})$/.exec(s)) && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${two(+m[2])}`;
    if ((m = /^(\d{1,2})[-/.](20\d\d)$/.exec(s)) && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${two(+m[1])}`;
  }
  return dayOf(v, shift).slice(0, 7);
}
const yes = v => /^(y|yes|true|1|x|✓|✔|ha|haan)$/i.test(String(v == null ? '' : v).trim()), no = v => /^(n|no|false|0|nahi)$/i.test(String(v == null ? '' : v).trim());

/* ===== the tabs and their columns. The first word of each list is the title in the sheet, the others are understood too. ===== */

const TABS = {
  settings: { name: 'Settings', cols: { what: ['What', 'Setting', 'Name'], value: ['Value', 'Amount', 'Number'] } },
  emis: { name: 'EMIs', cols: { name: ['Name', 'EMI', 'Loan'], amt: ['A month', 'Amount', 'Amount a month', 'Monthly'], start: ['First month', 'Start', 'From'], end: ['Last month', 'End', 'Until'], due: ['Due day', 'Day'], by: ['Paid back by', 'By'], icon: ['Icon'] } },
  cards: { name: 'Cards', also: ['Credit cards'], cols: { name: ['Name', 'Card'], due: ['Due day', 'Day'] } },
  people: { name: 'People', cols: { name: ['Name', 'Person'], amt: ['A month', 'Amount', 'Amount a month'], dir: ['Who pays', 'Direction'], note: ['Note', 'What for'], since: ['Since', 'From'] } },
  limits: { name: 'Limits', cols: { kind: ['Kind', 'Name'], amt: ['A month', 'Limit', 'Amount'] } },
  months: { name: 'Month lines', also: ['Months', 'Monthly'], cols: { month: ['Month'], name: ['Name', 'What'], amt: ['Amount'], type: ['Type'], paid: ['Paid in full', 'Paid'], note: ['Note'] } },
  days: { name: 'Entries', also: ['Daily', 'Days'], cols: { day: ['Day', 'Date'], name: ['Name', 'What'], amt: ['Amount'], type: ['Type'], kind: ['Kind', 'Category'], via: ['Paid with'], note: ['Note'] } },
  owns: { name: 'Treasury', cols: { what: ['What', 'Kind'], name: ['Name'], grams: ['Grams', 'Weight'], purity: ['Purity'], paid: ['Paid', 'Put in'], extra: ['Making charges and GST', 'Making charges'], now: ['Worth today', 'Value', 'Balance'], rate: ['Interest %', 'Interest', 'Rate'], since: ['Since', 'Bought on', 'From'], until: ['Until', 'Ends on'], grows: ['EPF grows by itself', 'Grows'] } },
  chests: { name: 'Chests', also: ['Treasure chests', 'Goals'], cols: { name: ['Name', 'Goal'], target: ['Target', 'Amount'], saved: ['Saved', 'Saved so far'], by: ['By month', 'By'], icon: ['Icon'] } }
};
const SETTINGS = [['dailyLimit', 'Daily limit a month', 'daily limit'], ['vaultTarget', 'Keep at least a month', 'keep at least'], ['emergencySaved', 'Emergency fund saved'], ['emergencyTarget', 'Emergency fund target'], ['investBefore', 'Invested before this app'], ['investTarget', 'Investment milestone'],
  ['star1', '1 star from %', '1 star'], ['star2', '2 stars from %', '2 stars'], ['star3', '3 stars from %', '3 stars'], ['gold', 'Gold price for 1 gram', 'gold price'], ['silver', 'Silver price for 1 gram', 'silver price']];
const TYPES = { income: 'Income, salary, rent received', bonus: 'Extra money in, bonus, refund, gift', carry: 'Carried over', emi: 'EMI, loan', card: 'Card bill, card, credit card', bill: 'Bill or support, bill, bills, support, fixed', daily: 'Everyday spending, everyday, daily, expense, spending', oneoff: 'One-off, one off, once', invest: 'Investment, invest, invested, sip, savings' };
const OWNS = { gold: 'Gold', silver: 'Silver', funds: 'Funds and shares, funds, shares, mutual fund, mutual funds, stocks', pf: 'EPF PPF or NPS, epf, ppf, nps, pf', bank: 'Bank savings, bank, savings, cash', fd: 'FD or RD, fd, rd, fixed deposit', owe: 'Money I owe, owe, debt, borrowed' };
const PAID = { upi: 'UPI, gpay, phonepe, paytm', cash: 'Cash', card: 'Card, credit card' };
const oneOf = (list, v) => { const s = plain(v); return Object.keys(list).find(k => list[k].split(',').some(w => plain(w) === s)) || ''; }, title = list => Object.values(list).map(s => s.split(',')[0]).join(', ');

/* The rows of one tab as {row, name: ..., amt: ...}. The titles may stand below some lines of text. */
function rowsOf(book, tab) {
  const names = [tab.name, ...(tab.also || [])].map(plain), key = names.map(n => Object.keys(book).find(k => plain(k) === n)).find(Boolean) || Object.keys(book).find(k => plain(k).startsWith(names[0] + ' ')); if (!key) return null;
  const rows = book[key], want = Object.entries(tab.cols).map(([f, words]) => [f, words.map(plain)]);
  for (let h = 0; h < Math.min(rows.length, 12); h++) {
    const heads = (rows[h] || []).map(plain), at = {}; want.forEach(([f, words]) => { const i = words.map(w => heads.indexOf(w)).find(x => x >= 0 && !Object.values(at).includes(x)); if (i !== undefined) at[f] = i; });
    if (Object.keys(at).length < 2) continue;
    return { tab: key, at, rows: rows.slice(h + 1).map((r, i) => ({ row: h + 2 + i, ...Object.fromEntries(Object.entries(at).map(([f, c]) => [f, blank((r || [])[c]) ? '' : typeof r[c] === 'string' ? r[c].trim() : r[c]])) })).filter(r => Object.keys(at).some(f => r[f] !== '')) };
  }
  return { tab: key, at: {}, rows: [] };
}

/* ===== somebody's own list: a date and an amount in each row ===== */

const LIST = {
  day: ['date', 'day', 'transaction date', 'txn date', 'tran date', 'value date', 'posting date', 'when'], name: ['description', 'details', 'narration', 'particulars', 'transaction details', 'transaction remarks', 'name', 'what', 'item', 'expense', 'merchant', 'paid to', 'note', 'notes', 'remarks', 'title'],
  amt: ['amount', 'amt', 'price', 'cost', 'total', 'value', 'rs', 'inr', 'rupees', 'spent'], out: ['debit', 'withdrawal', 'withdrawals', 'withdrawal amt', 'withdrawal amount', 'debit amount', 'dr', 'money out', 'paid out', 'expenses'], in: ['credit', 'deposit', 'deposits', 'deposit amt', 'deposit amount', 'credit amount', 'cr', 'money in', 'received', 'income'],
  type: ['type', 'transaction type', 'income expense', 'cr dr', 'dr cr', 'debit credit'], kind: ['category', 'kind', 'group', 'tag', 'expense type', 'head'], via: ['paid with', 'payment mode', 'mode', 'payment method', 'method', 'account']
};
const isIn = w => /^(credit|credited|cr|deposit|money in|received|refund)$/.test(plain(w)), isOut = w => /^(debit|debited|dr|withdrawal|money out|paid|expenses?|spent)$/.test(plain(w));
/* What a row is when nothing says so: by the name of its tab, or by its own words. */
const BY_TAB = [[/\b(income|incomes|earnings?|salary|received)\b/, 'in'], [/\b(invest\w*|sips?|savings|mutual funds?|stocks|shares)\b/, 'invest'], [/\b(bills?|rent|fixed)\b/, 'bill']], BY_NAME = [[/\b(sip|ppf|nps|mutual funds?|zerodha|groww|kuvera)\b/, 'invest'], [/\b(emi|loan|rent|electricity|broadband|wifi|insurance|premium|maintenance|tuition|school fees?|postpaid|lic)\b/, 'bill']];
const byWords = (list, words) => (list.find(([re]) => re.test(plain(words))) || [])[1] || '';
const signOf = e => [e.d, e.t, Math.round(e.a * 100), plain(e.n)].join('|'); /* two entries with the same sign are one and the same */
/* minus, (500) and "500 Dr" are money that went out */
const money = v => { if (typeof v === 'number') return v; const s = String(v).trim().replace(/[\u2212\u2013]/g, '-'), n = /\d/.test(s) ? K.num_(s) : 0; return /^\(.*\)$/.test(s) || /\bdr\.?$/i.test(s) ? -Math.abs(n) : n; }, marked = v => typeof v === 'string' && /\d.*\b[cd]r\.?$/i.test(v.trim());

/* The columns by their titles. */
function titled(rows) {
  for (let h = 0; h < Math.min(rows.length, 40); h++) {
    const heads = (rows[h] || []).map(plain), at = {}; for (const [f, words] of Object.entries(LIST)) { const i = words.map(w => heads.indexOf(w)).find(x => x >= 0 && !Object.values(at).includes(x)); if (i !== undefined) at[f] = i; }
    if (at.day !== undefined && (at.amt !== undefined || at.out !== undefined || at.in !== undefined)) return { h, at };
  }
  return null;
}
/* Without titles: one column of days, exactly one of amounts, and the longest words are the name. When that is not clear, nothing is guessed. */
function untitled(rows, shift) {
  const some = rows.filter(r => r && !r.every(blank)); if (some.length < 2) return null; const cols = [...Array(Math.max(...some.map(r => r.length))).keys()].map(i => some.map(r => r[i]).filter(v => !blank(v))), most = (i, f) => cols[i].length >= some.length / 2 && cols[i].filter(f).length >= cols[i].length * 0.7;
  const isDate = v => (typeof v === 'number' ? v + shift >= 42000 && v + shift < 48000 : !!(dayOf(v, shift) || dayOf(v, shift, true))), isMoney = v => typeof v === 'number' || /^(?:rs\.?|inr|₹)?\s*[-(]?\s*(?:rs\.?|inr|₹)?\s*\d[\d,]*(?:\.\d+)?\)?\s*(?:\/-|dr\.?|cr\.?)?$/i.test(String(v).trim()), all = cols.map((c, i) => i);
  const day = all.find(i => most(i, isDate)); if (day === undefined) return null; const amounts = all.filter(i => i !== day && most(i, isMoney)); if (amounts.length !== 1) return null;
  const long = i => cols[i].reduce((n, v) => n + (typeof v === 'string' ? v.length : 0), 0), name = all.filter(i => i !== day && i !== amounts[0] && long(i)).sort((a, b) => long(b) - long(a))[0]; return { h: -1, at: { day, amt: amounts[0], ...(name === undefined ? {} : { name }) } };
}
/* Every tab with such a list is read. A row that stands in two tabs, for example in "December" and in "All", counts once. */
function list(book, shift, now) {
  const tabs = Object.entries(book).map(([tab, rows]) => ({ tab, rows, ...(titled(rows) || untitled(rows, shift) || {}) })).filter(t => t.at); if (!tabs.length) return null; const out = [], left = [], all = new Map(), read = [];
  for (const { tab, rows, h, at } of tabs) {
    const body = rows.slice(h + 1), cell = (r, f) => (at[f] === undefined || blank(r[at[f]]) ? '' : r[at[f]]), amounts = body.map(r => cell(r || [], 'amt')), signs = amounts.map(money), days = body.map(r => SLASH.exec(tidy(cell(r || [], 'day')))).filter(Boolean), before = out.length, mine = new Map();
    const both = amounts.some(marked) || (signs.some(n => n < 0) && signs.some(n => n > 0)), us = days.some(m => +m[2] > 12) && !days.some(m => +m[1] > 12); /* a minus means spent only when the list has both. 12/21/2026 shows that the month comes first */
    body.forEach((r, i) => {
      if (!r || r.every(blank)) return; if (out.length > LIMIT.lines) big(); const d = cell(r, 'day') === '' ? '' : dayOf(cell(r, 'day'), shift, us), word = cell(r, 'type'), n = String(cell(r, 'name')).trim(), given = String(cell(r, 'kind')).trim(), known = word === '' ? '' : isIn(word) ? 'in' : isOut(word) ? 'out' : oneOf(TYPES, word), kind = given || (word !== '' && !known ? String(word).trim() : '');
      const a = money(cell(r, 'amt')), spent = Math.abs(money(cell(r, 'out'))), came = Math.abs(money(cell(r, 'in'))), parts = spent || came ? [[spent, known && known !== 'in' ? known : 'out'], [came, known && known !== 'out' ? known : 'in']].filter(x => x[0]) : a ? [[Math.abs(a), known || (both ? (a > 0 ? 'in' : 'out') : byWords(BY_TAB, tab) || 'out')]] : [];
      const ok = d && parts.length && parts.every(([amount, t]) => {
        if (t === 'in') t = /\b(salary|sal|payroll|wages|stipend|pension)\b/i.test(`${n} ${kind}`) ? 'income' : 'bonus'; if (t === 'out') t = byWords(BY_NAME, `${n} ${kind}`) || 'daily';
        try { const e = K.entryPatch({ id: '', d, a: amount, t, n: n || kind, c: kind || K.kindFor(n), via: oneOf(PAID, cell(r, 'via')) }, now).entries[0], s = signOf(e), c = (mine.get(s) || 0) + 1; mine.set(s, c); if (c > (all.get(s) || 0)) { all.set(s, c); out.push(e); } return true; } catch (e) { return false; }
      });
      if (!ok) left.push(tabs.length > 1 ? `${tab} ${h + 2 + i}` : h + 2 + i);
    });
    if (out.length > before || mine.size) read.push(tab);
  }
  out.forEach((e, i) => { e.id = `sheet-${String(i + 1).padStart(6, '0')}`; });
  const found = { months: new Set(out.map(e => e.d.slice(0, 7))).size, lines: 0, entries: out.length, emis: 0, cards: 0, people: 0, owned: 0, chests: 0 }; if (!out.length) return { patch: null, found, problems: [`${tabs[0].tab}: no row has both a date and an amount.`], left };
  return { patch: { clean: true, settings: {}, months: {}, entries: out }, found, problems: [], left, simple: read.join(', ') };
}

/* ===== the whole sheet ===== */

/** bytes: the file. Gives {patch, found, problems}. patch is one save that replaces everything, or null when a row needs a look. */
async function read(bytes, now = Date.now()) {
  const { out: book, shift } = await tables(new Uint8Array(bytes)), problems = [], bad = (t, r, words) => problems.push(`${t.tab}, row ${r.row}: ${words}`), get = name => rowsOf(book, TABS[name]) || { rows: [], none: true };
  const T = Object.fromEntries(Object.keys(TABS).map(k => [k, get(k)])), many = Object.keys(T).some(k => T[k].rows.length > (k === 'months' || k === 'days' ? LIMIT.lines : LIMIT.list)), ours = ['emis', 'months', 'days', 'owns', 'chests'].some(k => !T[k].none && Object.keys(T[k].at).length && plain(T[k].tab) === plain(TABS[k].name));
  if (many && ours) big(); if (!ours) { const r = list(book, shift, now); if (r && r.found.entries > LIMIT.lines) big(); if (r && (r.patch || Object.values(T).every(t => t.none))) return r; } if (Object.values(T).every(t => t.none)) throw new Error('NO_SHEET');
  const amount = (t, r, v, what, need) => { if (v === '') { if (need) bad(t, r, `${what} is missing.`); return 0; } const n = K.num_(v); if (!n && !/^[₹\s]*0/.test(String(v))) bad(t, r, `${what} "${v}" is not a number.`); if (Math.abs(n) >= 1e9) bad(t, r, `${what} ${v} is too big.`); return n; };
  const month = (t, r, v, what, need) => { if (v === '') { if (need) bad(t, r, `${what} is missing.`); return ''; } const k = monthOf(v, shift); if (!k) bad(t, r, `${what} "${v}" is not a month. Write it like Dec 2026.`); return k; };
  const day = (t, r, v, what, need) => { if (v === '') { if (need) bad(t, r, `${what} is missing.`); return ''; } const d = dayOf(v, shift); if (!d) bad(t, r, `${what} "${v}" is not a day. Write it like 3 Dec 2026.`); return d; };
  const type = (t, r, list, v, what) => { const k = oneOf(list, v); if (!k) bad(t, r, v === '' ? `${what} is missing.` : `${what} "${v}" is not known. Use one of: ${title(list)}.`); return k; };
  const name = (t, r) => { if (r.name === '' || r.name === undefined) bad(t, r, 'the name is missing.'); return String(r.name); };

  const settings = {}, prices = {};
  T.settings.rows.forEach(r => { const s = SETTINGS.find(x => x.slice(1).some(w => plain(r.what).startsWith(plain(w)))); if (!s) return r.what === '' || r.value === '' ? undefined : bad(T.settings, r, `"${r.what}" is not a setting.`); if (r.value === '') return undefined; const n = amount(T.settings, r, r.value, r.what); if (s[0] === 'gold' || s[0] === 'silver') prices[s[0]] = n; else settings[s[0]] = n; return undefined; });
  const stars = [settings.star1 ?? 10, settings.star2 ?? 20, settings.star3 ?? 30]; if (!(stars[0] > 0 && stars[0] < stars[1] && stars[1] < stars[2])) problems.push('Settings: each star needs a higher % than the one before it.');
  const emis = T.emis.rows.map(r => { const e = { name: name(T.emis, r), amt: amount(T.emis, r, r.amt, 'the amount', true), end: month(T.emis, r, r.end, 'the last month', true), start: month(T.emis, r, r.start, 'the first month', true), dueDay: r.due, by: r.by, icon: r.icon }; if (e.start && e.end && e.end < e.start) bad(T.emis, r, `${e.name} ends before it starts.`); return e; });
  emis.forEach((e, i) => { if (e.name && emis.some((x, j) => j < i && K.sameName_(x.name, e.name))) bad(T.emis, T.emis.rows[i], `there is another EMI called ${e.name}. Give each its own name.`); });
  const cards = T.cards.rows.map(r => ({ n: name(T.cards, r), dueDay: r.due }));
  const people = T.people.rows.map(r => ({ name: name(T.people, r), amt: amount(T.people, r, r.amt, 'the amount', true), dir: /i send|i pay|support|out|give/i.test(r.dir) ? 'out' : 'in', note: r.note, since: month(T.people, r, r.since === undefined ? '' : r.since, 'since') }));
  const limits = T.limits.rows.map(r => { if (r.kind === '') bad(T.limits, r, 'the kind is missing.'); return { c: r.kind, a: amount(T.limits, r, r.amt, 'the limit', true) }; });
  const chests = T.chests.rows.map((r, i) => ({ id: `own-chest${String(i + 1).padStart(3, '0')}`, name: name(T.chests, r), target: amount(T.chests, r, r.target, 'the target', true), saved: amount(T.chests, r, r.saved === undefined ? '' : r.saved, 'the saved amount'), by: month(T.chests, r, r.by === undefined ? '' : r.by, 'the month'), icon: r.icon }));
  const assets = T.owns.rows.map((r, i) => {
    if (/^(emis still to pay|on the card this month|net worth)$/.test(plain(r.what))) return null; /* sums in a sheet the app itself has written */
    const kind = type(T.owns, r, OWNS, r.what, 'what it is'), f = n => (r[n] === undefined ? '' : r[n]), x = { id: `own-sheet${String(i + 1).padStart(4, '0')}`, kind, name: name(T.owns, r), on: day(T.owns, r, f('since'), 'since') }, paid = amount(T.owns, r, f('paid'), 'what you paid'), value = Math.abs(amount(T.owns, r, f('now'), 'the worth today'));
    if (kind === 'gold' || kind === 'silver') Object.assign(x, { grams: amount(T.owns, r, f('grams'), 'the weight', true), purity: Math.round(K.num_(f('purity'))) || '', paid, extra: amount(T.owns, r, f('extra'), 'the making charges') });
    else if (kind === 'fd') Object.assign(x, { value: paid || value, rate: amount(T.owns, r, f('rate'), 'the interest'), end: day(T.owns, r, f('until'), 'until') });
    else Object.assign(x, { value, paid, epf: kind === 'pf' && yes(f('grows')) });
    if (x.purity && !K.PURITY[kind][x.purity]) bad(T.owns, r, `purity ${x.purity} is not known for ${kind}. Use ${Object.keys(K.PURITY[kind]).join(', ')}.`);
    if (kind && !(x.value || x.paid || x.grams)) bad(T.owns, r, 'how much is it worth?');
    return x;
  }).filter(Boolean);

  const lines = {}; T.months.rows.forEach(r => {
    const k = month(T.months, r, r.month, 'the month', true), t = type(T.months, r, TYPES, r.type, 'the type'), a = amount(T.months, r, r.amt, 'the amount', true), n = name(T.months, r); if (!k || !t) return;
    if ((lines[k] || []).length >= LIMIT.list * 3) big(); (lines[k] = lines[k] || []).push({ n, a, t, e: t === 'emi' ? n : undefined, unpaid: t === 'card' && (no(r.paid) || /not paid/i.test(r.note || '')) });
  });
  const entries = []; T.days.rows.forEach((r, i) => {
    const t = type(T.days, r, TYPES, r.type === undefined || r.type === '' ? 'daily' : r.type, 'the type'), d = day(T.days, r, r.day, 'the day', true), a = amount(T.days, r, r.amt, 'the amount', true), via = r.via === undefined || r.via === '' ? '' : type(T.days, r, PAID, r.via, 'paid with'); if (!t || !d || !a) return;
    try { entries.push(...K.entryPatch({ id: `sheet-${String(i + 1).padStart(6, '0')}`, d, a, t, n: r.name, c: r.kind, via, part: /part/i.test(r.note || ''), top: /on top/i.test(r.note || '') }, now).entries); } catch (e) { bad(T.days, r, e.message === 'BAD_DAY' ? `${d} is too far from today.` : 'this amount does not work.'); }
  });
  const found = { months: Object.keys(lines).length, lines: T.months.rows.length, entries: entries.length, emis: emis.length, cards: cards.length, people: people.length, owned: assets.length, chests: chests.length };
  if (!problems.length && !Object.values(found).some(Boolean)) problems.push('The sheet is still empty.');
  if (problems.length) return { patch: null, found, problems };

  const s = K.settingsPatch({}, { settings, emis, cards, allies: people, limits, chests, assets, prices: { ...prices, on: prices.gold || prices.silver ? K.today(now) : '' } }, now).settings;
  s.allies.forEach((a, i) => { a.since = people[i].since; }); /* what a person sends counts from the month in the sheet, or always */
  return { patch: { clean: true, settings: s, months: Object.assign({}, ...Object.keys(lines).map(k => K.monthPatch(k, lines[k]).months)), entries }, found, problems };
}
/* ===== a sheet that comes in on top of what is here, or once more ===== */

const LISTS = { emis: (a, b) => K.sameName_(a.name, b.name), cards: (a, b) => K.sameName_(a.n, b.n), allies: (a, b) => a.dir === b.dir && K.sameName_(a.name, b.name), limits: (a, b) => K.sameName_(a.c, b.c), chests: (a, b) => K.sameName_(a.name, b.name), assets: (a, b) => a.kind === b.kind && plain(a.name) === plain(b.name) };
/* An attached Google Sheet always has the same sign, whatever its link looks like. An Excel file gets a new one each time. */
const seal = (from, now) => { if (from.kind !== 'google') return 'x' + now.toString(36); let h = 2166136261; for (const c of (/\/d\/(?:e\/)?([\w-]{20,})/.exec(from.link) || [0, String(from.link)])[1]) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return 'g' + h.toString(36); };
/** Notes on everything in a save where it came from, so that later only this can be renewed. from: {kind: 'google', link} or {kind: 'excel', name}. */
function mark(p, from, now = Date.now()) {
  const s = seal(from, now), all = list => list.map(x => ({ ...x, s }));
  return { ...p, settings: { ...p.settings, ...Object.fromEntries(Object.keys(LISTS).filter(f => (p.settings[f] || []).length).map(f => [f, all(p.settings[f])])), sheet: { ...from, s, at: new Date(now).toISOString() } }, months: Object.fromEntries(Object.entries(p.months).map(([k, l]) => [k, all(l)])), entries: p.entries.map(e => ({ ...e, id: e.id.replace(/^sheet-/, `sheet-${s}-`) })) };
}
/**
 * Puts a marked save on top of what the app holds. What stands in the sheet wins. What was typed here, or came from another sheet, stays.
 * What this very sheet had brought before and has no longer, goes. An entry with the same day, amount and name is not added twice.
 * Gives {patch, added, same}: one save, how many entries are new, how many were here already.
 */
function join(raw, p) {
  const from = p.settings.sheet, s = from.s, was = raw.settings || {}, entries = raw.entries || [], own = e => e.id.startsWith(`sheet-${s}-`), here = new Map(), had = new Set(entries.filter(own).map(e => e.id));
  entries.filter(e => !own(e)).forEach(e => here.set(signOf(e), (here.get(signOf(e)) || 0) + 1)); const now = p.entries.filter(e => { const n = here.get(signOf(e)) || 0; if (n) here.set(signOf(e), n - 1); return !n; }), ids = new Set(now.map(e => e.id));
  /* each new one takes the place of an old one with the same name, or stands at the end */
  const merge = (old, fresh, same) => { const out = old.slice(), used = new Set(); fresh.forEach(f => { let i = out.findIndex((x, j) => !used.has(j) && same(x, f)); if (i < 0) i = out.push(f) - 1; else out[i] = f.id && out[i].id ? { ...f, id: out[i].id } : f; used.add(i); }); return out.filter((x, i) => used.has(i) || x.s !== s); };
  const settings = { values: p.settings.values || {}, sheet: from.kind === 'excel' && (was.sheet || {}).kind === 'google' ? was.sheet : from }, months = {}, prices = p.settings.prices || {};
  for (const [f, same] of Object.entries(LISTS)) { const old = was[f] || [], fresh = p.settings[f] || []; if (!fresh.length && !old.some(x => x.s === s)) continue; settings[f] = merge(old, fresh, same); const seen = new Set(); settings[f] = settings[f].map(x => { let id = x.id; while (id && seen.has(id)) id += '-2'; seen.add(id); return id === x.id ? x : { ...x, id }; }); }
  if (prices.gold || prices.silver) settings.prices = { ...was.prices, ...(prices.gold ? { gold: prices.gold } : {}), ...(prices.silver ? { silver: prices.silver } : {}), on: prices.on };
  for (const k of new Set([...Object.keys(raw.months || {}), ...Object.keys(p.months)])) { const old = (raw.months || {})[k] || [], fresh = p.months[k]; if (!fresh && !old.some(l => l.s === s)) continue; const lines = merge(old, fresh || [], (a, b) => a.t === b.t && K.sameName_(a.e || a.n, b.e || b.n)); months[k] = lines.length ? lines : null; }
  return { patch: { settings, months, entries: now, gone: [...had].filter(id => !ids.has(id)) }, added: now.filter(e => !had.has(e.id)).length, same: p.entries.length - now.length };
}
/** "14 months, 3 EMIs, 9 entries" */
const inWords = f => [[f.months, 'month'], [f.entries, 'entry', 'entries'], [f.emis, 'EMI'], [f.cards, 'card'], [f.people, 'person', 'people'], [f.owned, 'thing you own or owe', 'things you own or owe'], [f.chests, 'chest']].filter(x => x[0]).map(([n, one, many]) => `${n} ${n === 1 ? one : many || one + 's'}`).join(', ');

const Sheet = { read, mark, join, inWords, TABS, SETTINGS, TYPES, OWNS, PAID, tables };
if (inNode) module.exports = Sheet; else root.Sheet = Sheet;
})(this);
