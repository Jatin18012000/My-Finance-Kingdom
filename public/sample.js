/**
 * THE SAMPLE KINGDOM: what the app shows until it is joined to your own database. The household in it is invented (sample.json).
 * It takes the place of store.js. Nothing you type here is sent or kept: the next visit starts from the beginning.
 */
(() => {
"use strict";
if (window.KINGDOM.url) return;
const K = Kingdom, two = n => String(n).padStart(2, "0"), no = k => +k.slice(0, 4) * 12 + +k.slice(5, 7) - 1, name = n => `${Math.floor(n / 12)}-${two(n % 12 + 1)}`;
let raw = null;

/* The sample ends in December 2026. Here its last month becomes this month, and its days fit into the days that have passed. */
function fresh(s, today) {
  const n = no(today) - no(s.today), month = k => (k ? name(no(k) + n) : k), length = k => new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).getUTCDate();
  const day = d => { if (!d) return d; const k = month(d.slice(0, 7)); return `${k}-${two(d.slice(0, 7) === s.today.slice(0, 7) ? Math.max(1, Math.round(+d.slice(8) * +today.slice(8) / +s.today.slice(8))) : Math.min(+d.slice(8), length(k)))}`; };
  const v = s.settings, move = o => Object.fromEntries(Object.entries(o).map(([k, x]) => [month(k), x]));
  return {
    made: Date.now(), pulse: 1, months: move(s.months), entries: s.entries.map(e => ({ ...e, d: day(e.d) })),
    settings: { ...v, emis: v.emis.map(e => ({ ...e, start: month(e.start), end: month(e.end) })), allies: v.allies.map(a => ({ ...a, since: month(a.since) })), chests: v.chests.map(c => ({ ...c, by: month(c.by) })), assets: v.assets.map(a => ({ ...a, on: day(a.on), end: day(a.end) })), prices: { ...v.prices, on: day(v.prices.on) }, worth: move(v.worth) }
  };
}
const load = async () => { if (!raw) raw = fresh(await (await fetch("/sample.json")).json(), K.today()); return K.state(raw); };
/* the same as kingdom_save() in the database */
async function save(p) {
  await load(); p = K.withWorth(raw, p);
  const names = p.renames || [], now = (t, n) => { const r = t === "emi" && names.find(x => x.was.includes(n)); return r ? r.now : ""; };
  const old = !names.length ? raw : { ...raw, entries: raw.entries.map(e => (now(e.t, e.n) ? { ...e, n: now(e.t, e.n) } : e)), months: Object.fromEntries(Object.entries(raw.months).map(([k, l]) => [k, l.map(x => (now(x.t, x.e || x.n) ? { ...x, e: now(x.t, x.e || x.n) } : x))])) };
  raw = { ...K.applied(old, p), made: Date.now(), pulse: raw.pulse + 1 };
  return K.state(raw);
}
const ASK = {
  unlock: async () => ({ ok: true, state: await load() }), createPin: async () => ({ ok: true, state: await load() }), changePin: async () => ({ ok: true }), refresh: load,
  saveMonth: (k, items) => save(K.monthPatch(k, items)), deleteMonth: k => save({ months: { [k]: null } }), saveSettings: p => save(K.settingsPatch(raw, p)),
  saveEntry: p => save(K.entryPatch(p)), deleteEntry: id => save({ gone: [id] }), restore: text => save(K.restorePatch(text)), bring: patch => save(patch)
};
const nothing = async () => {}, door = async () => ({ pin: true });
window.Store = {
  sample: true, ask: (what, args) => ASK[what](...args), signedIn: async () => true, signIn: door, claim: door, signOut: nothing, lock: nothing, listen() {}, behind: () => false, door,
  raw: () => raw, backup: () => K.backup(raw), museText: () => K.museText(K.state(raw)), onSignedOut() {}, fresh
};
})();
