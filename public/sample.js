/**
 * THE SAMPLE ENTRIES: an invented household (sample.json), so a new kingdom is full of life from the first minute. "Reset to zero" clears it.
 */
(root => {
"use strict";
const two = n => String(n).padStart(2, "0"), no = k => +k.slice(0, 4) * 12 + +k.slice(5, 7) - 1, name = n => `${Math.floor(n / 12)}-${two(n % 12 + 1)}`;

/* The sample ends in December 2026. Here its last month becomes this month, and its days fit into the days that have passed. */
function fresh(s, today) {
  const n = no(today) - no(s.today), month = k => (k ? name(no(k) + n) : k), length = k => new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).getUTCDate();
  const day = d => { if (!d) return d; const k = month(d.slice(0, 7)); return `${k}-${two(d.slice(0, 7) === s.today.slice(0, 7) ? Math.max(1, Math.round(+d.slice(8) * +today.slice(8) / +s.today.slice(8))) : Math.min(+d.slice(8), length(k)))}`; };
  const v = s.settings, move = o => Object.fromEntries(Object.entries(o).map(([k, x]) => [month(k), x]));
  return {
    months: move(s.months), entries: s.entries.map(e => ({ ...e, d: day(e.d) })),
    settings: { ...v, emis: v.emis.map(e => ({ ...e, start: month(e.start), end: month(e.end) })), allies: v.allies.map(a => ({ ...a, since: month(a.since) })), chests: v.chests.map(c => ({ ...c, by: month(c.by) })), assets: v.assets.map(a => ({ ...a, on: day(a.on), end: day(a.end) })), prices: { ...v.prices, on: day(v.prices.on) }, worth: move(v.worth) }
  };
}
/* one save that replaces everything */
const patch = (s, today) => { const f = fresh(s, today); return { clean: true, ...f, settings: { ...f.settings, sample: true } }; };
const Sample = { fresh, patch, load: async () => patch(await (await fetch("/sample.json")).json(), root.Kingdom.today()) };
if (typeof module === "object" && module.exports) module.exports = Sample; else root.Sample = Sample;
})(this);
