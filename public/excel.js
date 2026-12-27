/**
 * MY FINANCE KINGDOM: everything as an Excel file. Made here on the device, nothing is sent anywhere.
 * An .xlsx file is a zip of small XML files. Text is always stored as text, so a name can never become a formula.
 */
(function (root) {
'use strict';
const xml = s => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const col = i => (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26);
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255] ^ c >>> 8; return ~c >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), out = [], list = []; let at = 0;
  const num = (...x) => { const b = new Uint8Array(x.reduce((a, [n]) => a + n, 0)), v = new DataView(b.buffer); let i = 0; x.forEach(([n, val]) => { if (n === 2) v.setUint16(i, val, true); else v.setUint32(i, val, true); i += n; }); return b; };
  const add = b => { out.push(b); at += b.length; };
  files.forEach(([name, text]) => {
    const n = enc.encode(name), d = enc.encode(text), c = crc(d), from = at, head = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, c], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
    add(num([4, 0x04034b50], ...head)); add(n); add(d); list.push([num([4, 0x02014b50], [2, 20], ...head, [2, 0], [2, 0], [2, 0], [4, 0], [4, from]), n]);
  });
  const from = at; list.forEach(([h, n]) => { add(h); add(n); }); add(num([4, 0x06054b50], [2, 0], [2, 0], [2, list.length], [2, list.length], [4, at - from], [4, from], [2, 0]));
  const all = new Uint8Array(at); let i = 0; out.forEach(b => { all.set(b, i); i += b.length; }); return all;
}
/* sheets: [name, column widths, rows]. The first row holds the titles. */
function book(sheets) {
  const cell = (v, r, c) => { const at = `r="${col(c)}${r + 1}"`; return v === '' || v == null ? '' : typeof v === 'number' && isFinite(v) ? `<c ${at} s="${r ? 1 : 2}"><v>${v}</v></c>` : `<c ${at} t="inlineStr" s="${r ? 0 : 2}"><is><t xml:space="preserve">${xml(v)}</t></is></c>`; };
  const page = ([, wide, rows]) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${wide.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cell(v, i, c)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const n = sheets.length, R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zip([
    ['[Content_Types].xml', `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${T}worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${sheets.map(([name], i) => `<sheet name="${xml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${H}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, page(s)])
  ]);
}
const WORD = { income: 'Income', bonus: 'Extra money in', carry: 'Carried over', emi: 'EMI', card: 'Card bill', bill: 'Bill or support', daily: 'Everyday spending', oneoff: 'One-off', invest: 'Investment' }, PAID = { upi: 'UPI', cash: 'Cash', card: 'Card' };
function everything(st, K) {
  const ks = Object.keys(st.months).sort(), r = n => Math.round(n * 100) / 100, t = st.treasury;
  return book([
    ['Months', [10, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 10, 7], [['Month', 'Income', 'Extra money in', 'Carried over', 'EMIs', 'Card bills', 'Bills', 'Everyday', 'One-offs', 'Spent', 'Invested', 'Left', 'Saved %', 'Stars'], ...ks.map(k => { const c = st.months[k].c; return [k, c.inc, c.bonus, c.carry, c.emi, c.card, c.bill, c.daily, c.oneoff, c.exp, c.inv, c.left, r(c.pct), c.stars]; })]],
    ['Entries', [12, 32, 13, 18, 16, 10, 22], [['Day', 'Name', 'Amount', 'Type', 'Kind', 'Paid with', 'Note'], ...ks.flatMap(k => (st.entries[k] || []).map(e => [e.d, e.n || e.c, e.a, WORD[e.t], e.c || '', PAID[e.via] || '', K.onCard_(e) ? 'counts with the card bill' : e.top ? 'on top of the month' : e.part ? 'part payment' : '']))]],
    ['Month lines', [10, 32, 13, 18, 22], [['Month', 'Name', 'Amount', 'Type', 'Note'], ...ks.flatMap(k => st.months[k].lines.map(l => [k, l.n, l.a, WORD[l.t], l.unpaid ? 'not paid in full' : '']))]],
    ['Treasury', [18, 28, 11, 10, 14, 14, 12], [['What', 'Name', 'Grams', 'Purity', 'Paid', 'Worth today', 'Since'], ...t.items.map(x => [K.ASSETS[x.kind][0], x.name, x.grams || '', x.purity ? String(x.purity) : '', x.put || '', r(x.kind === 'owe' ? -x.now : x.now), x.on || '']), ...(t.emis ? [['EMIs still to pay', '', '', '', '', -r(t.emis), '']] : []), ...(t.card ? [['On the card this month', '', '', '', '', -r(t.card), '']] : []), ['Net worth', '', '', '', '', r(t.net), st.today]]],
    ['EMIs', [28, 13, 12, 12, 9], [['Name', 'A month', 'First month', 'Last month', 'Due day'], ...st.cfg.emis.map(e => [e.name, e.amt, e.start, e.end, e.dueDay || ''])]]
  ]);
}
const Excel = { book, everything };
if (typeof module === 'object' && module.exports) module.exports = Excel; else root.Excel = Excel;
})(this);
