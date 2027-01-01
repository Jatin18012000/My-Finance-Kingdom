/**
 * MY FINANCE KINGDOM: the rules.
 * How amounts are counted, how the saved data becomes what the screen shows, and what one save sends.
 * Nothing in here talks to the internet. The tests use this same file.
 */
(function (root) {
'use strict';
/* a day begins and ends where the device is. The tests, which run without a page, count in Indian time. */
const ZONE = (typeof process === 'object' && process.env && process.env.KINGDOM_ZONE) || (root && root.document && Intl.DateTimeFormat().resolvedOptions().timeZone) || 'Asia/Kolkata', DAYS_BACK = 1830, DAYS_AHEAD = 400; /* a day further away than this is a typing slip */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TYPES = ['income', 'bonus', 'carry', 'emi', 'card', 'bill', 'daily', 'oneoff', 'invest'];
/* The kinds of everyday spending to begin with. A new one you type is offered from then on. */
const CATS = ['Food', 'Groceries', 'Transport', 'Fuel', 'Shopping', 'Health', 'Fun', 'Other'];
/* Where the settings start. star1 to star3: the share of your regular income to save for each star. */
const START = { dailyLimit: 10000, vaultTarget: 20000, emergencySaved: 0, emergencyTarget: 300000, investTarget: 500000, investBefore: 0, star1: 10, star2: 20, star3: 30 };

/* ===== how amounts are counted ===== */

/* The number in a text: "₹1,250.50", "Rs. 500", "1 250" and "500/-" all work. "12,50" is 12.50, because a thousand has three digits after the comma. */
function num_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const s = String(v == null ? '' : v).trim().replace(/(\d)\s+(?=\d)/g, '$1').replace(/^([^.]*\d),(\d{1,2})$/, '$1.$2').replace(/^([₹\s-]*)\./, (x, a) => a + '0.');
  const m = /\d[\d,]*(?:\.\d+)?/.exec(s);
  return m ? Number(m[0].replace(/,/g, '')) * (s.slice(0, m.index).includes('-') ? -1 : 1) : 0;
}
/* Lower case, letters and digits only, one space between words. */
function plain_(s) { return String(s == null ? '' : s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim(); }
/* What counts when two names are compared: "Home EMI", "home" and "HOME LOAN" are one line, and so are "PF", "EPF" and "Provident Fund". */
function core_(name) {
  const s = plain_(name).replace(/\b(?:epf|(?:employees? (?:s )?)?provident fund)\b/g, 'pf');
  return s.replace(/\b(?:emi|loan|bill|card|the)\b/g, '').replace(/\s+/g, ' ').trim() || s || String(name == null ? '' : name).trim();
}
function sameName_(a, b) { return !!core_(a) && core_(a) === core_(b); }
/* EPF, PF and VPF are invested, but they are not a SIP farm. PPF is an investment like any other. */
function isPf_(name) { return /^(?:[ev]?pf|(?:employees?\W*s?\W*|voluntary )?provident fund)\b/i.test(String(name == null ? '' : name).trim()); }

/* What an entry is called when you type only the amount. */
const NO_NAME_ = { income: 'Income', bonus: 'Extra money in', carry: 'Carried over', emi: 'EMI', card: 'Card bill', bill: 'Bill', daily: '', oneoff: 'One-off', invest: 'Investment' };
/* These always add up. Everything else can be a line of the month and an entry of its own, and is still the same money. */
const ADDS_UP_ = ['daily', 'oneoff', 'bonus', 'carry'];
/* Paid with a credit card: you see it, but it does not count yet, because the card bill holds it when you pay that. */
const onCard_ = e => e.via === 'card' && (e.t === 'daily' || e.t === 'oneoff');
/*
 * One month: its lines (saved with the month) and its entries (typed one by one) become one list, with nothing counted twice.
 * Entries with the type and name of a line count instead of that line, all of them together. An entry marked "on top" is added to it.
 */
function tally_(lines, entries) {
  const groups = [], key = x => core_(x.e || x.label || x.c || x.n);
  const group = (x, isLine) => {
    const id = key(x);
    let g = groups.find(y => y.t === x.t && y.id === id) || (isLine ? null : groups.find(y => y.t === x.t && y.lines.some(l => core_(l.n) === id)));
    if (!g) groups.push(g = { t: x.t, id, x, lines: [], k: 0, own: 0, plus: 0, swap: false, full: false });
    return g;
  };
  lines.forEach(l => group(l, true).lines.push(l));
  entries.filter(e => !onCard_(e)).forEach(e => {
    const g = group(e, false);
    g.k += 1;
    if (e.top || ADDS_UP_.includes(e.t)) g.plus += e.a;
    else { g.own += e.a; g.swap = true; g.full = g.full || !e.part; }
  });
  return [].concat(...groups.map(g => {
    const list = g.lines.map(l => ({ ...l, line: l.a })), first = list[0] || { n: g.x.c || g.x.n, a: 0, t: g.t };
    if (!list.length) { list.push(first); if (g.t === 'emi') { first.label = g.x.n; if (g.x.e) first.e = g.x.e; } }
    if (g.swap) {
      list.forEach(i => { i.a = 0; delete i.unpaid; });
      first.a = g.own; first.own = g.own;
      if (g.t === 'card' && !g.full) first.unpaid = true;
    }
    if (g.plus) { first.a += g.plus; first.plus = g.plus; }
    if (g.k) { first.k = g.k; first.a = Math.round(first.a * 100) / 100; }
    return list;
  }));
}
/* The totals of a month, its savings rate and its stars. */
function calc_(items, th) {
  const sum = f => Math.round(items.filter(f).reduce((a, i) => a + i.a, 0)), of = t => sum(i => i.t === t);
  const r = { inc: of('income'), bonus: of('bonus'), carry: of('carry'), emi: of('emi'), card: of('card'), bill: of('bill'), daily: of('daily'), oneoff: of('oneoff'), inv: of('invest'), pf: sum(i => i.t === 'invest' && isPf_(i.n)) };
  r.sip = r.inv - r.pf;
  r.exp = r.emi + r.card + r.bill + r.daily + r.oneoff;
  r.left = r.inc + r.bonus + r.carry - r.exp - r.inv;
  r.saved = r.inc + r.bonus - r.exp;
  r.pct = r.inc > 0 ? r.saved / r.inc * 100 : 0;
  r.stars = r.pct >= th[2] ? 3 : r.pct >= th[1] ? 2 : r.pct >= th[0] ? 1 : 0;
  return r;
}

/* ===== small helpers ===== */

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const round2 = n => Math.round(n * 100) / 100;
const clean = (s, max = 60) => String(s == null ? '' : s).replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, ' ').trim().slice(0, max);
/* What comes out of a backup or a file can be anything. Only whole things and plain words get through, so nothing in it can stop the app. */
const boxOf = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}), listOf = x => (Array.isArray(x) ? x.filter(v => v && typeof v === 'object' && !Array.isArray(v)) : []), wordOf = (v, max = 60) => (typeof v === 'string' || typeof v === 'number' ? clean(v, max) : '');
const parts = ms => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
function today(ms = Date.now()) { const p = parts(ms); return `${p.year}-${p.month}-${p.day}`; }
function stamp_(ms) { const p = parts(ms); return `${+p.day} ${MONTHS[+p.month - 1]} ${p.year}, ${p.hour}:${p.minute}`; }
function addDays(iso, n) { const p = iso.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10); }
/* What opens the kingdom: '6' for six digits, 'word' for a password with 8 characters or more, '' for one that is too short or easy to guess.
   kingdom_private.kind_of() in supabase/setup.sql says the same. */
const ROWS = ['01234567890123456789', '98765432109876543210', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjkl'];
function pinKind(pin) {
  const s = typeof pin === 'string' ? pin : '', low = s.toLowerCase(); if (!s || ROWS.some(r => r.includes(low))) return '';
  if (/^\d{6}$/.test(s)) return /^(.)\1+$|^(..)\2\2$|^(...)\3$/.test(s) ? '' : '6';
  return s.length >= 8 && encodeURIComponent(s.replace(/[\ud800-\udfff]/g, 'xx')).replace(/%../g, 'x').length <= 72 && new Set(low).size >= 5 && !/^(password|passwort|qwerty|iloveyou|welcome)[\d!.@]*$/.test(low) ? 'word' : '';
}
/* After five wrong tries 5 minutes of rest, after the sixth half an hour, then 2 hours each time. */
const restAfter = bad => (bad < 5 ? 0 : bad === 5 ? 5 : bad === 6 ? 30 : 120);
const isDay = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && addDays(d, 0) === d;
const isMonth = k => typeof k === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(k);
const dayOf = v => { const n = Math.round(num_(v)); return n >= 1 && n <= 31 ? n : null; };
function monthNo_(k) { const p = k.split('-').map(Number); return p[0] * 12 + p[1] - 1; }
function monthName_(k) { return MONTHS[Number(k.slice(5)) - 1] + ' ' + k.slice(0, 4); }

/* ===== the saved data as the screen needs it ===== */

function config(data) {
  const v = Object.assign({}, START), given = boxOf(data.values), prices = boxOf(data.prices), worth = boxOf(data.worth);
  Object.keys(START).forEach(k => { if (has(given, k)) v[k] = num_(given[k]); });
  return {
    saved: isDay(data.saved) ? data.saved : '', /* the day of the last backup file */
    dailyLimit: v.dailyLimit, vaultTarget: v.vaultTarget, thresholds: [v.star1, v.star2, v.star3],
    goals: { emergencySaved: v.emergencySaved, emergencyTarget: v.emergencyTarget, investTarget: v.investTarget, investBefore: v.investBefore },
    emis: listOf(data.emis).map(e => ({ ...e, name: wordOf(e.name) })).filter(e => e.name && isMonth(e.end)).map(e => ({ id: e.name, name: e.name, label: e.name, amt: num_(e.amt), start: isMonth(e.start) ? e.start : e.end, end: e.end, dueDay: dayOf(e.dueDay), total: num_(e.total) || null, icon: wordOf(e.icon, 16) || '💳', by: wordOf(e.by) })),
    cards: listOf(data.cards).map(c => ({ n: wordOf(c.n), dueDay: dayOf(c.dueDay) })).filter(c => c.n),
    allies: listOf(data.allies).map(a => ({ name: wordOf(a.name), amt: num_(a.amt), dir: a.dir === 'out' ? 'out' : 'in', note: wordOf(a.note, 80), since: isMonth(a.since) ? a.since : '' })).filter(a => a.name),
    limits: listOf(data.limits).map(l => ({ c: wordOf(l.c, 30), a: num_(l.a) })).filter(l => l.c && l.a > 0),
    chests: listOf(data.chests).map(c => ({ id: wordOf(c.id, 40), name: wordOf(c.name), icon: wordOf(c.icon, 16) || '🎁', target: num_(c.target), saved: num_(c.saved), by: isMonth(c.by) ? c.by : '' })).filter(c => c.name && c.target > 0),
    assets: listOf(data.assets).map(asset).filter(Boolean), prices: { gold: num_(prices.gold), silver: num_(prices.silver), on: isDay(prices.on || '') ? prices.on : '' }, worth: Object.fromEntries(Object.keys(worth).filter(k => isMonth(k) && typeof worth[k] === 'number' && isFinite(worth[k])).map(k => [k, worth[k]])),
    sample: !!data.sample, sheet: data.sheet && data.sheet.kind ? data.sheet : null /* the sample entries, and the sheet the numbers came from */
  };
}
const emiOf = (cfg, name) => (cfg.emis.find(x => sameName_(x.name, name)) || {}).id || '';

/* raw: what the database holds, {made, settings, months: {key: lines}, entries}. now: the time on this device. */
function state(raw, now = Date.now()) {
  const cfg = config(boxOf(raw.settings)), cats = CATS.slice(), by = {}, months = {}, hints = {}, saved = boxOf(raw.months);
  listOf(raw.entries).filter(r => isDay(r.d) && TYPES.includes(r.t)).forEach(r => {
    const e = { id: r.id, d: r.d, n: wordOf(r.n) || NO_NAME_[r.t], a: round2(num_(r.a)), t: r.t }, emi = r.t === 'emi' && emiOf(cfg, e.n);
    if (r.t === 'daily') { /* "food" and "Food" are one kind */
      const c = wordOf(r.c, 30) || 'Other';
      e.c = cats.find(x => sameName_(x, c)) || c;
      if (!cats.includes(e.c)) cats.splice(-1, 0, e.c);
    }
    if (emi) e.e = emi;
    if (r.t === 'card' && r.part) e.part = true;
    if (r.top) e.top = true;
    if (VIA.includes(r.via)) e.via = r.via;
    (by[r.d.slice(0, 7)] = by[r.d.slice(0, 7)] || []).push(e);
  });
  [...new Set([...Object.keys(saved), ...Object.keys(by)])].filter(isMonth).sort().forEach(k => {
    const lines = listOf(saved[k]).map(l => {
      const i = { n: wordOf(l.n) || '(no name)', a: Math.round(num_(l.a)), t: TYPES.includes(l.t) ? l.t : 'daily' };
      if (i.t === 'emi') { i.label = wordOf(l.e) || i.n; const e = emiOf(cfg, i.label); if (e) i.e = e; }
      if (i.t === 'card' && l.unpaid) i.unpaid = true;
      return i;
    });
    const items = tally_(lines, by[k] || []);
    months[k] = { started: !!saved[k], lines, items, c: calc_(items, cfg.thresholds) };
    items.forEach(i => { if (i.t === 'emi' && !i.e && i.a) { const id = 'emi ' + core_(i.label), h = hints[id] = hints[id] || { name: i.label, start: k }; h.amt = i.a; } });
  });
  const st = { made: raw.made || now, pulse: raw.pulse || 0, today: today(now), cats, months, entries: by, cfg, hints: Object.values(hints) };
  st.treasury = treasury(st);
  return st;
}

/* ===== the Royal Treasury: what you own, what you owe ===== */

/* kind: words, icon. "owe" is the only one that is taken off. */
const ASSETS = { gold: ['Gold', '🪙'], silver: ['Silver', '🥈'], funds: ['Funds and shares', '📈'], pf: ['EPF, PPF or NPS', '🏛️'], bank: ['Bank savings', '🏦'], fd: ['FD or RD', '🔐'], owe: ['Money I owe', '📜'] };
/* the part of a piece that is pure metal */
const PURITY = { gold: { 24: 1, 22: 22 / 24, 18: 18 / 24, 14: 14 / 24 }, silver: { 999: .999, 925: .925, 900: .9, 800: .8 } };
/*
 * What one thing is worth today.
 * Gold and silver: grams x purity x your price per gram of pure metal, plus the making charges and GST you paid. Without a price it is what you paid.
 * EPF: the balance you typed, plus what your months added after that. FD: the amount with its interest up to today, added every three months.
 */
function worthOf(x, st) {
  const p = st.cfg.prices;
  if (x.kind === 'gold' || x.kind === 'silver') {
    const pure = num_(x.grams) * (PURITY[x.kind][x.purity] || 0), metal = pure * num_(p[x.kind]);
    return { now: metal > 0 ? metal + num_(x.extra) : num_(x.paid), put: num_(x.paid), metal, guess: !(metal > 0) };
  }
  if (x.kind === 'funds') return { now: num_(x.value) || num_(x.paid), put: num_(x.paid) };
  if (x.kind === 'pf') { const from = String(x.on || '').slice(0, 7), more = from ? sum_(Object.keys(st.months).filter(k => k > from && k <= st.today.slice(0, 7)), k => st.months[k].c.pf) : 0; return { now: num_(x.value) + (x.epf ? more : 0), put: 0, more: x.epf ? more : 0 }; }
  if (x.kind === 'fd') {
    const till = x.end && x.end < st.today ? x.end : st.today, years = isDay(x.on || '') && x.on < till ? (Date.parse(till) - Date.parse(x.on)) / 31557600000 : 0;
    return { now: num_(x.value) * Math.pow(1 + num_(x.rate) / 400, 4 * years), put: num_(x.value), done: !!x.end && x.end <= st.today };
  }
  return { now: num_(x.value), put: 0 };
}
function treasury(st) {
  const k = st.today.slice(0, 7), items = st.cfg.assets.map(x => ({ ...x, ...worthOf(x, st) })), now = st.months[k] ? st.months[k].items : [];
  const kinds = Object.keys(ASSETS).filter(t => t !== 'owe').map(t => { const list = items.filter(i => i.kind === t); return { kind: t, list, now: sum_(list, i => i.now), put: sum_(list, i => i.put) }; }).filter(x => x.list.length);
  /* an EMI of this month counts as paid when it stands in the month */
  const emis = sum_(st.cfg.emis.filter(e => e.end >= k), e => e.amt * (monthNo_(e.end) - monthNo_(e.start > k ? e.start : k) + 1 - (now.some(i => i.t === 'emi' && i.e === e.id && i.a > 0) ? 1 : 0)));
  const card = sum_((st.entries[k] || []).filter(onCard_), e => e.a), owed = items.filter(i => i.kind === 'owe'), people = sum_(owed, i => i.now), own = sum_(kinds, x => x.now), owe = emis + card + people;
  return { items, kinds, own, owe, emis, card, owed, people, net: own - owe, any: items.length > 0 };
}

/* ===== everyday spending by kind, with what is on a card, and the limits you set ===== */

function kindsOf(st, k) {
  const map = new Map(), add = (c, a, one, card) => { const x = map.get(core_(c)) || { n: c, a: 0, k: 0, card: 0 }; x.a += a; x.k += one; if (card) x.card += a; map.set(core_(c), x); };
  ((st.months[k] || {}).lines || []).filter(l => l.t === 'daily').forEach(l => add(l.n, l.a, 0, false));
  (st.entries[k] || []).filter(e => e.t === 'daily').forEach(e => add(e.c, e.a, 1, onCard_(e)));
  st.cfg.limits.forEach(l => { if (!map.has(core_(l.c))) map.set(core_(l.c), { n: l.c, a: 0, k: 0, card: 0 }); });
  return [...map.values()].map(x => { const l = st.cfg.limits.find(y => sameName_(y.c, x.n)); return { ...x, a: round2(x.a), limit: l ? l.a : 0 }; }).filter(x => x.a > 0 || x.limit).sort((a, b) => b.a - a.a);
}

/* ===== an amount typed as one line: "tea 20", "petrol 500 card", "auto 60 yesterday" ===== */

const VIA = ['upi', 'cash', 'card'];
const WORDS = {
  Food: 'tea chai coffee lunch dinner breakfast snack snacks food pizza burger biryani dosa idli samosa thali juice zomato swiggy restaurant hotel canteen icecream sweets momos roll maggi',
  Groceries: 'grocery groceries vegetable vegetables sabzi milk fruit fruits eggs bread rice atta dal oil blinkit zepto bigbasket instamart kirana dmart ration curd paneer chicken',
  Transport: 'auto cab taxi uber ola rapido metro bus train ticket rickshaw parking toll fastag commute travel', Fuel: 'petrol diesel cng fuel',
  Shopping: 'shirt tshirt jeans clothes shoes dress amazon flipkart myntra shopping meesho ajio bag watch', Health: 'medicine medicines doctor pharmacy hospital gym tablet tablets checkup haircut salon',
  Fun: 'movie cinema netflix game games party concert match spotify hotstar', Other: ''
};
/* The kind of a thing by its name: one of yours, or by the words above. */
function kindFor(name, cats = CATS) { const list = plain_(name).split(' '); return cats.find(c => list.includes(plain_(c))) || Object.keys(WORDS).find(c => WORDS[c].split(' ').some(w => list.includes(w))) || 'Other'; }
function oneLine(words, st) {
  let s = ' ' + String(words || '').trim().replace(/\s+/g, ' ') + ' ', d = st.today, via = '', m;
  const cut = (re, f) => { m = re.exec(s); if (m) { s = s.replace(re, ' '); f(m); } };
  cut(/ (yesterday|kal) /i, () => { d = addDays(st.today, -1); }); cut(/ today /i, () => {});
  const day = (n, w) => { const i = MONTHS.findIndex(x => x.toLowerCase() === w.slice(0, 3).toLowerCase()), y = +st.today.slice(0, 4), iso = `${y}-${String(i + 1).padStart(2, '0')}-${String(n).padStart(2, '0')}`, t = iso > addDays(st.today, 31) ? `${y - 1}${iso.slice(4)}` : iso; if (isDay(t)) d = t; };
  const names = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
  cut(new RegExp(` (?:on )?(\\d{1,2})(?:st|nd|rd|th)? ${names} `, 'i'), x => day(x[1], x[2]));
  cut(/ (?:by |via |with |on )?(upi|gpay|google pay|phonepe|paytm|bhim) /i, () => { via = 'upi'; }); cut(/ (?:in |by |with )?cash /i, () => { via = 'cash'; }); cut(/ (?:by |with |on |via )?(?:credit )?card /i, x => { if (!/bill/i.test(s)) via = 'card'; });
  const all = [...s.matchAll(/ (?:₹|rs\.?|inr)? ?(\d[\d,]*(?:\.\d+)?)(k|l| ?lakh)?(?:\/-)?(?= )/gi)], hit = all[all.length - 1];
  if (!hit) return null;
  const a = round2(num_(hit[1]) * (/^k$/i.test(hit[2] || '') ? 1000 : hit[2] ? 100000 : 1)), n = clean((s.slice(0, hit.index) + ' ' + s.slice(hit.index + hit[0].length)).replace(/ (for|of|rs|inr|paid|spent) /gi, ' ')).replace(/^\p{L}/u, x => x.toUpperCase());
  if (!a) return null;
  const k = d.slice(0, 7), lines = (st.months[k] || {}).lines || [], out = { a, d, n, t: 'daily', c: 'Other' }, same = x => !!n && sameName_(x, n);
  const emi = st.cfg.emis.find(e => e.start <= k && e.end >= k && same(e.name) && /\b(emi|loan)\b/i.test(n)), line = lines.find(l => ['bill', 'invest', 'income'].includes(l.t) && same(l.n));
  if (emi) return { a, d, n: emi.name, t: 'emi' };
  if (line) return { a, d, n: line.n, t: line.t };
  if (/^(salary|income)$/i.test(n)) return { a, d, n: n.replace(/^./, c => c.toUpperCase()), t: 'income' };
  if (isPf_(n) || /\b(sip|ppf|nps|mutual fund|shares?|stocks?)\b/i.test(n)) return { a, d, n, t: 'invest' };
  if (via) out.via = via;
  const old = Object.keys(st.entries).sort().reverse().flatMap(x => st.entries[x].slice().reverse()).find(e => e.t === 'daily' && same(e.n));
  out.c = old ? old.c : kindFor(n, st.cats);
  out.n = sameName_(out.c, n) ? '' : n;
  return out;
}

/* ===== weekly quests and the streak ===== */

const mondayOf = d => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
const SPENT = ['daily', 'oneoff', 'bill', 'emi', 'card'];
/* Three quests every week, chosen by the week itself, so all your devices show the same ones. */
function weekQuests(st, monday) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)), over = days[6] < st.today, all = Object.values(st.entries).flat(), of = m => all.filter(e => e.d >= m && e.d <= addDays(m, 6));
  const mine = of(monday), before = of(addDays(monday, -7)).filter(e => e.t === 'daily'), daily = mine.filter(e => e.t === 'daily'), sum = l => sum_(l, e => e.a), by = Object.create(null); before.forEach(e => { by[e.c] = (by[e.c] || 0) + e.a; });
  const top = Object.keys(by).sort((a, b) => by[b] - by[a])[0], logged = new Set(mine.map(e => e.d)).size, done = days.filter(d => d < st.today), k = monday.slice(0, 7), dim = new Date(+k.slice(0, 4), +k.slice(5), 0).getDate(), pace = Math.round(st.cfg.dailyLimit * 7 / dim / 50) * 50;
  const quiet = done.filter(d => !mine.some(e => e.d === d && SPENT.includes(e.t))).length, big = Math.max(0, ...daily.map(e => e.a)), active = mine.length > 0, topNow = sum(daily.filter(e => sameName_(e.c, top || '')));
  const pool = [
    { id: 'log', i: '📝', q: 'Write something down on 5 days', ok: logged >= 5, d: `${logged} of 5 days` },
    { id: 'pace', i: '🏪', q: `Spend at most ${rupees_(pace)} on everyday things`, ok: active && over && sum(daily) <= pace, no: sum(daily) > pace, d: `${rupees_(sum(daily))} so far` },
    { id: 'quiet', i: '🧘', q: 'One day without spending', ok: active && quiet >= 1, d: quiet ? `${quiet} so far` : 'none yet' },
    { id: 'small', i: '🪶', q: 'No single everyday expense above ₹1,000', ok: active && over && big <= 1000, no: big > 1000, d: big ? `the biggest is ${rupees_(big)}` : 'nothing yet' },
    { id: 'invest', i: '🌱', q: 'Put something into an investment', ok: mine.some(e => e.t === 'invest'), d: mine.some(e => e.t === 'invest') ? 'done' : 'not yet' }
  ];
  if (top && by[top] >= 100) pool.push({ id: 'less', i: '✂️', q: `Spend less on ${top} than last week`, ok: active && over && topNow < by[top], no: topNow >= by[top], d: `${rupees_(topNow)} of ${rupees_(by[top])}` });
  const seed = Math.round(Date.parse(monday) / 604800000), out = []; for (let i = 0; out.length < 3; i++) { const q = pool[(seed * 7 + i * (seed % 2 ? 1 : 3)) % pool.length]; if (!out.includes(q)) out.push(q); else if (i > 20) out.push(pool.find(x => !out.includes(x))); }
  return { monday, over, active, quests: out.map(q => ({ ...q, state: q.ok ? 'ok' : over || q.no ? 'no' : 'wait' })) };
}
function game(st) {
  const days = [...new Set(Object.values(st.entries).flat().filter(e => e.d <= st.today).map(e => e.d))].sort(), have = new Set(days);
  let streak = 0, best = 0, run = 0, won = 0, last = '';
  for (let d = have.has(st.today) ? st.today : addDays(st.today, -1); have.has(d); d = addDays(d, -1)) streak++;
  days.forEach(d => { run = last && addDays(last, 1) === d ? run + 1 : 1; best = Math.max(best, run); last = d; });
  const now = mondayOf(st.today), weeks = []; if (days.length) for (let m = mondayOf(days[0]); m < now; m = addDays(m, 7)) weeks.push(weekQuests(st, m));
  const week = weekQuests(st, now), wins = [...weeks, week].map(w => ({ monday: w.monday, ok: w.quests.filter(q => q.ok).length })); wins.forEach(w => { won += w.ok; });
  return { of: st, streak, best, today: have.has(st.today), won, week, wins };
}

/* ===== what is due soon, and the same as a calendar file ===== */

function dueDays(st, ahead = 6) {
  const out = [], till = addDays(st.today, ahead), all = Object.values(st.entries).flat();
  for (const k of [st.today.slice(0, 7), till.slice(0, 7)].filter((x, i, l) => l.indexOf(x) === i)) {
    const dim = new Date(+k.slice(0, 4), +k.slice(5), 0).getDate(), put = (n, day, a, t) => { const d = `${k}-${String(Math.min(day, dim)).padStart(2, '0')}`; if (d >= st.today && d <= till && !all.some(e => e.t === t && !e.part && sameName_(e.e || e.n, n) && e.d > addDays(d, -20) && e.d <= st.today)) out.push({ n, d, a, t }); };
    st.cfg.emis.filter(e => e.dueDay && e.start <= k && e.end >= k).forEach(e => put(e.name, e.dueDay, e.amt, 'emi')); st.cfg.cards.filter(c => c.dueDay).forEach(c => put(c.n, c.dueDay, 0, 'card'));
  }
  return out.sort((a, b) => (a.d < b.d ? -1 : 1));
}
/* Every due day as an event that repeats each month, with a reminder at 9 in the morning the day before. It names no amounts. */
function calendarFile(st) {
  const esc = s => clean(s, 80).replace(/([\\;,])/g, '\\$1'), list = [...st.cfg.emis.filter(e => e.dueDay && e.end >= st.today.slice(0, 7)).map(e => ({ n: e.name, d: e.dueDay, from: e.start, end: e.end })), ...st.cfg.cards.filter(c => c.dueDay).map(c => ({ n: c.n + ' bill', d: c.dueDay }))];
  if (!list.length) return '';
  const fold = l => l.replace(/(.{60})(?=.)/gu, '$1\r\n '), at = (k, d) => { const dim = new Date(+k.slice(0, 4), +k.slice(5), 0).getDate(); return `${k.replace('-', '')}${String(Math.min(d, dim)).padStart(2, '0')}`; };
  const next = k => { const n = monthNo_(k) + 1; return `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')}`; }, stampNow = st.today.replace(/-/g, '') + 'T000000Z';
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//My Finance Kingdom//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:My Finance Kingdom', ...list.flatMap(x => {
    let k = x.from > st.today.slice(0, 7) ? x.from : st.today.slice(0, 7); if (at(k, x.d) < st.today.replace(/-/g, '')) k = next(k); if (x.end && k > x.end) return [];
    const rule = x.d > 28 ? `BYMONTHDAY=${Array.from({ length: x.d - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1` : `BYMONTHDAY=${x.d}`;
    return ['BEGIN:VEVENT', fold(`UID:${core_(x.n).replace(/[^\p{L}\p{N}]+/gu, '-')}-${x.d}@my-finance-kingdom`), `DTSTAMP:${stampNow}`, `DTSTART;VALUE=DATE:${at(k, x.d)}`, `RRULE:FREQ=MONTHLY;${rule}${x.end ? `;UNTIL=${at(x.end, x.d)}` : ''}`, fold(`SUMMARY:${esc(x.n)} is due`), 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${esc(x.n)} is due tomorrow`), 'TRIGGER:-PT15H', 'END:VALARM', 'END:VEVENT'];
  }), 'END:VCALENDAR', ''].join('\r\n');
}

/* ===== the report card of a month, and a search ===== */

function report(st, k) {
  const m = st.months[k], c = m.c, ks = Object.keys(st.months).sort(), prev = ks.filter(x => x < k && st.months[x].c.inc > 0).pop(), p = prev ? st.months[prev].c : null, limit = st.cfg.dailyLimit, th = st.cfg.thresholds;
  const parts = [['EMIs', c.emi, p && p.emi], ['Card bills', c.card, p && p.card], ['Bills and support', c.bill, p && p.bill], ['Everyday spending', c.daily, p && p.daily], ['One-offs', c.oneoff, p && p.oneoff], ['Invested', c.inv, p && p.inv]].filter(x => x[1] || x[2]).map(([n, a, b]) => ({ n, a, was: b === null ? null : b, diff: b === null ? 0 : a - b }));
  const spent = parts.filter(x => x.n !== 'Invested'), better = p ? spent.filter(x => x.diff < 0).sort((a, b) => a.diff - b.diff)[0] : null, worse = p ? spent.filter(x => x.diff > 0).sort((a, b) => b.diff - a.diff)[0] : null, kinds = kindsOf(st, k), over = kinds.filter(x => x.limit && x.a > x.limit).sort((a, b) => b.a - b.limit - a.a + a.limit)[0];
  const next = th.find(t => c.pct < t), need = next === undefined ? 0 : Math.ceil(next / 100 * c.inc - c.saved), unpaid = m.items.find(i => i.t === 'card' && i.unpaid);
  const tip = !c.inc ? 'Add your income, then this month gets its stars.' : unpaid ? `Pay the whole ${unpaid.n} bill first. The interest on a card costs more than anything else here.` : c.left < 0 ? `You spent ${rupees_(-c.left)} more than came in. Start with ${worse ? worse.n.toLowerCase() : 'everyday spending'}.` : over ? `${over.n} went ${rupees_(over.a - over.limit)} over its limit. Halve that and it is a win.`
    : c.daily > limit ? `Everyday spending was ${rupees_(c.daily - limit)} over the limit. That is about ${rupees_((c.daily - limit) / 30)} a day.` : next !== undefined ? `${rupees_(need)} more saved gives you ${th.indexOf(next) + 1} ${th.indexOf(next) ? 'stars' : 'star'}.` : c.sip <= 0 ? 'Three stars. Put a part of what is left into an investment, and your farms grow too.' : 'Three stars. Keep going exactly like this.';
  const w = st.cfg.worth, wp = prev && w[prev] !== undefined && w[k] !== undefined ? w[k] - w[prev] : null;
  return { k, prev, c, p, parts, better, worse, kinds: kinds.slice(0, 5), tip, worth: w[k], worthDiff: wp };
}
/* Every word must be in the name, the kind, the type, the day or the amount. */
function search(st, words) {
  const want = plain_(words).split(' ').filter(Boolean), out = []; if (!want.length) return { list: [], sum: 0, months: 0 };
  const hit = (text, e) => want.every(w => text.includes(w)) && out.push(e), name = { daily: 'expense', oneoff: 'one off', invest: 'investment', bonus: 'extra money', carry: 'carried over', card: 'card bill' };
  Object.keys(st.entries).forEach(k => st.entries[k].forEach(e => hit(plain_([e.n, e.c, e.e, name[e.t] || e.t, e.via, monthName_(k), e.d, e.a].join(' ')), { ...e, k })));
  Object.keys(st.months).forEach(k => st.months[k].lines.forEach(l => hit(plain_([l.n, l.label, name[l.t] || l.t, monthName_(k), l.a].join(' ')), { n: l.n, a: l.a, t: l.t, d: k, k, line: true })));
  out.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
  return { list: out, sum: sum_(out.filter(e => !['income', 'bonus', 'carry'].includes(e.t)), e => e.a), months: new Set(out.map(e => e.k)).size };
}

/* ===== what one save sends to the database ===== */

function monthPatch(key, items) {
  if (!isMonth(key)) throw new Error('BAD_MONTH');
  return { months: { [key]: items.filter(i => clean(i.n) || num_(i.a)).slice(0, 299).map(i => {
    const l = { n: clean(i.n) || '(no name)', a: Math.round(num_(i.a)), t: TYPES.includes(i.t) ? i.t : 'daily' };
    if (l.t === 'emi') l.e = clean(i.e || i.label || i.n);
    if (l.t === 'card' && i.unpaid) l.unpaid = true;
    return l;
  }) } };
}
/* p.id is made by the device before the first try. So a save that is sent twice adds one row. */
function entryPatch(p, now = Date.now()) {
  const a = round2(num_(p.a)), d = String(p.d || ''), t = p.t, day = today(now);
  if (!a) throw new Error('NO_AMOUNT');
  if (Math.abs(a) >= 1e9) throw new Error('BIG_AMOUNT');
  if (!isDay(d) || d < addDays(day, -DAYS_BACK) || d > addDays(day, DAYS_AHEAD)) throw new Error('BAD_DAY');
  if (!TYPES.includes(t)) throw new Error('BAD_TYPE');
  return { entries: [{ id: p.id, d, n: clean(p.n) || NO_NAME_[t], a, t, c: t === 'daily' ? clean(p.c, 30) || 'Other' : '', part: t === 'card' && !!p.part, top: !!p.top && !ADDS_UP_.includes(t), via: VIA.includes(p.via) && (t === 'daily' || t === 'oneoff') ? p.via : '' }] };
}
/* Only the parts that changed are in p. An EMI with a new name also gets it in the months and entries that hold the old one. */
function settingsPatch(raw, p, now = Date.now()) {
  const out = { settings: {} };
  if (p.settings) { out.settings.values = {}; Object.keys(p.settings).filter(k => has(START, k)).forEach(k => { out.settings.values[k] = Math.max(0, num_(p.settings[k])); }); }
  if (p.emis) {
    out.settings.emis = p.emis.map(e => ({ name: clean(e.name), amt: num_(e.amt), start: isMonth(e.start) ? e.start : e.end, end: e.end, dueDay: dayOf(e.dueDay), total: num_(e.total) || null, icon: clean(e.icon, 16), by: clean(e.by) })).filter(e => e.name && isMonth(e.end));
    out.renames = p.emis.filter(e => e.was && clean(e.name) && e.was !== clean(e.name)).map(e => ({ now: clean(e.name), was: [...new Set([
      ...Object.values(raw.months || {}).flat().filter(l => l.t === 'emi').map(l => l.e || l.n), ...(raw.entries || []).filter(x => x.t === 'emi').map(x => x.n)].filter(n => sameName_(n, e.was)))] })).filter(r => r.was.length);
  }
  if (p.cards) out.settings.cards = p.cards.map(c => ({ n: clean(c.n), dueDay: dayOf(c.dueDay) })).filter(c => c.n);
  if (p.limits) out.settings.limits = p.limits.map(l => ({ c: clean(l.c, 30), a: Math.max(0, num_(l.a)) })).filter(l => l.c && l.a);
  if (p.chests) out.settings.chests = p.chests.map(c => ({ id: c.id, name: clean(c.name, 40), icon: clean(c.icon, 16), target: Math.max(0, num_(c.target)), saved: Math.max(0, num_(c.saved)), by: isMonth(c.by) ? c.by : '' })).filter(c => c.name && c.target);
  if (p.assets) out.settings.assets = p.assets.map(asset).filter(Boolean);
  if (p.prices) out.settings.prices = { gold: Math.max(0, num_(p.prices.gold)), silver: Math.max(0, num_(p.prices.silver)), on: isDay(p.prices.on || '') ? p.prices.on : '' };
  /* What is agreed with a person counts from the month in which it was typed or changed. What was agreed before that is not known. */
  if (p.allies) out.settings.allies = p.allies.map(a => {
    const x = { name: clean(a.name), amt: num_(a.amt), dir: a.dir === 'out' ? 'out' : 'in', note: clean(a.note, 80) };
    const same = listOf((raw.settings || {}).allies).find(o => sameName_(o.name, a.was || a.name) && num_(o.amt) === x.amt && (o.dir === 'out') === (x.dir === 'out'));
    return { ...x, since: !same ? today(now).slice(0, 7) : isMonth(same.since) ? same.since : '' };
  }).filter(a => a.name);
  return out;
}

/* One thing in the treasury, with only the boxes its kind has. */
function asset(x) {
  if (!x || !ASSETS[x.kind] || !x.id) return null;
  const a = { id: String(x.id).slice(0, 40), kind: x.kind, name: clean(x.name, 40) || ASSETS[x.kind][0] }, n = f => { if (num_(x[f])) a[f] = round2(Math.abs(num_(x[f]))); }, day = f => { if (isDay(String(x[f] || ''))) a[f] = x[f]; };
  if (x.kind === 'gold' || x.kind === 'silver') { if (num_(x.grams)) a.grams = Math.round(Math.abs(num_(x.grams)) * 1000) / 1000; a.purity = PURITY[x.kind][x.purity] ? +x.purity : x.kind === 'gold' ? 22 : 925; n('paid'); n('extra'); day('on'); }
  else if (x.kind === 'fd') { n('value'); n('rate'); day('on'); day('end'); } else { n('value'); if (x.kind === 'funds') n('paid'); day('on'); if (x.kind === 'pf' && x.epf) a.epf = true; }
  return a;
}
/* What the data looks like after a save, worked out here. The database does the same. */
function applied(raw, p) {
  const s = p.settings || {}, old = p.clean ? {} : raw.settings || {}, months = { ...(p.clean ? {} : raw.months), ...p.months }, byId = new Map((p.clean ? [] : raw.entries || []).map(e => [e.id, e]));
  Object.keys(months).forEach(k => { if (!months[k]) delete months[k]; }); (p.entries || []).forEach(e => byId.set(e.id, e)); (p.gone || []).forEach(x => byId.delete(x));
  return { ...raw, settings: { ...old, ...s, values: { ...old.values, ...s.values } }, months, entries: [...byId.values()].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)) };
}
/* Every save also notes the net worth of this month, so a line can show how it grows. */
function withWorth(raw, p, now = Date.now()) {
  if (p.clean) return p;
  const next = applied(raw, p), t = state(next, now), k = t.today.slice(0, 7), net = Math.round(t.treasury.net);
  return !t.treasury.any || (t.cfg.worth[k] === net) ? p : { ...p, settings: { ...p.settings, worth: { ...t.cfg.worth, [k]: net } } };
}

/* One save where there is no database: on this device, or on your own computer. It does what kingdom_save() does in supabase/setup.sql, and a test compares the two. */
function saved(raw, p, now = Date.now()) {
  p = withWorth(raw, p, now);
  const names = p.renames || [], name = (t, n) => { const r = t === 'emi' && names.find(x => x.was.includes(n)); return r ? r.now : ''; };
  const old = !names.length ? raw : { ...raw, entries: raw.entries.map(e => (name(e.t, e.n) ? { ...e, n: name(e.t, e.n) } : e)), months: Object.fromEntries(Object.entries(raw.months).map(([k, l]) => [k, l.map(x => (name(x.t, x.e || x.n) ? { ...x, e: name(x.t, x.e || x.n) } : x))])) };
  const { settings, months, entries } = applied(old, p);
  return { made: Math.max(now, (raw.made || 0) + 1), pulse: (raw.pulse || 0) + 1, settings, months, entries }; /* always newer than before, even when the clock was set back */
}

/* ===== a copy of everything, to keep or to bring back ===== */

function backup(raw) { return { app: 'my-finance-kingdom', version: 1, saved: new Date().toISOString(), settings: raw.settings || {}, months: raw.months || {}, entries: raw.entries || [] }; }
function restorePatch(text) {
  let b = null; try { b = JSON.parse(text); } catch (e) { /* not a backup */ }
  const obj = x => !!x && typeof x === 'object' && !Array.isArray(x); if (obj(b) && obj(b.raw)) b = { app: b.app, version: b.version, ...b.raw }; /* a copy that the server on your own computer made */
  if (!obj(b) || b.app !== 'my-finance-kingdom' || b.version !== 1 || !obj(b.settings) || !obj(b.months) || !Array.isArray(b.entries) || !Object.keys(b.months).every(isMonth) || !Object.values(b.months).every(Array.isArray)) throw new Error('NO_BACKUP');
  const lists = ['emis', 'cards', 'allies', 'limits', 'chests', 'assets'], settings = Object.fromEntries(['values', 'emis', 'cards', 'allies', 'limits', 'chests', 'assets', 'prices', 'worth', 'saved', 'sample', 'sheet'].filter(k => has(b.settings, k)).map(k => [k, lists.includes(k) ? listOf(b.settings[k]) : b.settings[k]]));
  const p = { clean: true, settings, months: Object.fromEntries(Object.entries(b.months).map(([k, l]) => [k, listOf(l)])), entries: listOf(b.entries).map(({ id, d, n, a, t, c, part, top, via, added }) => ({ id, d, n, a, t, c, part, top, via, added })) };
  try { museText(state({ settings, months: p.months, entries: p.entries })); } catch (e) { throw new Error('NO_BACKUP'); } /* what the app cannot show, it does not take */
  return p;
}

/* ===== the same numbers in words, for Muse ===== */

function rupees_(n) {
  n = Math.round(n || 0);
  var s = String(Math.abs(n)), tail = s.slice(-3), head = s.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ',');
  return (n < 0 ? '-' : '') + '₹' + (head ? head + ',' : '') + tail;
}
function museLines_(s) {
  var keys = Object.keys(s.months).sort(), now = s.today.slice(0, 7), out = [], add = function (a, b) { out.push([a, b == null ? '' : String(b)]); };
  var items = (s.months[now] || { items: [] }).items.filter(function (i) { return i.a; });
  add('My budget summary', 'Updated ' + stamp_(s.made) + '. All amounts are Indian rupees and were typed by hand.');
  add('How to read this', 'Money left = income + extra money in + carried over - spent - invested. EPF counts as invested.');
  keys.filter(function (k) { return k <= now; }).slice(-1).forEach(function (k) {
    var m = s.months[k], c = m.c, limit = s.cfg.dailyLimit;
    add('', ''); add(monthName_(k).toUpperCase(), k === now ? 'this month, so far' : 'finished');
    add('Income', rupees_(c.inc)); if (c.bonus) add('Extra money in', rupees_(c.bonus)); if (c.carry) add('Carried over', rupees_(c.carry));
    add('Spent in total', rupees_(c.exp)); add('  EMIs', rupees_(c.emi)); add('  Card bills', rupees_(c.card)); add('  Bills and support', rupees_(c.bill));
    add('  Everyday spending', rupees_(c.daily) + ' of a ' + rupees_(limit) + ' limit, ' + (c.daily > limit ? rupees_(c.daily - limit) + ' over' : rupees_(limit - c.daily) + ' left')); if (c.oneoff) add('  One-off spends', rupees_(c.oneoff));
    add('Invested', rupees_(c.inv) + (c.pf ? ', ' + rupees_(c.pf) + ' of it EPF' : '')); add('Money left', rupees_(c.left)); add('Saved', c.pct.toFixed(1) + '% of income, ' + c.stars + ' of 3 stars');
    m.items.filter(function (i) { return i.t === 'daily' && i.a; }).sort(function (a, b) { return b.a - a.a; }).slice(0, 12).forEach(function (i) { add('Spent on ' + i.n, rupees_(i.a) + (i.k ? ' in ' + i.k + (i.k === 1 ? ' entry' : ' entries') : '')); });
  });
  var emis = s.cfg.emis.filter(function (e) { return e.end >= now; });
  if (emis.length) { add('', ''); add('EMIS', ''); emis.forEach(function (e) {
    add(e.name, rupees_(e.amt) + ' a month until ' + monthName_(e.end) + ', ' + (monthNo_(e.end) - monthNo_(e.start > now ? e.start : now) + 1) + ' payments left' + (e.start > now ? ', starts in ' + monthName_(e.start) : ' counting this month, ' + (items.some(function (i) { return i.e === e.id; }) ? 'paid this month' : 'not paid yet this month')));
  }); }
  var bills = items.filter(function (i) { return i.t === 'card'; }), cards = s.cfg.cards.concat(bills.filter(function (i) { return !s.cfg.cards.some(function (c) { return sameName_(c.n, i.n); }); }));
  if (cards.length) { add('', ''); add('CREDIT CARDS', ''); cards.forEach(function (c) {
    var b = bills.filter(function (i) { return sameName_(i.n, c.n); })[0];
    add(c.n, (b ? 'paid ' + rupees_(b.a) + ' this month' + (b.unpaid ? ', not the full bill' : '') : 'no bill paid yet this month') + (c.dueDay ? ', due on day ' + c.dueDay + ' of each month' : ''));
  }); }
  add('', ''); add('SAVINGS GOALS', '');
  add('Emergency fund', rupees_(s.cfg.goals.emergencySaved) + ' of ' + rupees_(s.cfg.goals.emergencyTarget));
  add('Invested so far', rupees_(sum_(keys, function (k) { return s.months[k].c.inv; }) + s.cfg.goals.investBefore) + ' of ' + rupees_(s.cfg.goals.investTarget));
  return out;
}
function museText(s) { return museLines_(s).map(l => (l[1] ? l[0].trim() + ': ' + l[1] : l[0])).join('\n').trim(); }
function sum_(list, f) { return list.reduce((a, x) => a + (f(x) || 0), 0); }

const Kingdom = { pinKind, restAfter, num_, plain_, core_, sameName_, isPf_, NO_NAME_, ADDS_UP_, tally_, calc_, today, addDays, state, monthPatch, entryPatch, settingsPatch, backup, restorePatch, museText,
  onCard_, ASSETS, PURITY, VIA, kindsOf, oneLine, game, weekQuests, mondayOf, dueDays, calendarFile, report, search, applied, withWorth, saved, kindFor, rupees_ };
if (typeof module === 'object' && module.exports) module.exports = Kingdom; else root.Kingdom = Kingdom;
})(this);
