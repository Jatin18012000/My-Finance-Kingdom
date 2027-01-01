/**
 * THIS DEVICE: for everybody who uses the app without an account. The numbers stay in this browser and are sent nowhere.
 * They are locked with a random key (AES-GCM). That key lies here twice, once locked with the PIN or password and once with the rescue code (PBKDF2).
 * Beside them lie the last days, locked with the same key, and a diary without any amount.
 * It has the same buttons as store.js (your own database) and home.js (your own computer).
 */
(() => {
"use strict";
if (window.KINGDOM.url || window.KINGDOM.home) return;
const K = Kingdom, BOX = "mfk-box", DAYS = "mfk-days", C = window.crypto && window.crypto.subtle, ROUNDS = 600000, FIRST = 310000; /* rounds of a lock from the first version. It gets the new number the next time it is opened */
const text = new TextEncoder(), words = new TextDecoder(), some = n => crypto.getRandomValues(new Uint8Array(n)), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const to64 = b => { let s = ""; const x = new Uint8Array(b); for (let i = 0; i < x.length; i += 32768) s += String.fromCharCode(...x.subarray(i, i + 32768)); return btoa(s); };
const load = name => { try { return JSON.parse(localStorage.getItem(name)); } catch (e) { return null; } }, box = () => load(BOX), real = l => (Array.isArray(l) ? l.filter(x => x && typeof x === "object") : []) /* without what is damaged */, days = () => real(load(DAYS));
const keepDays = l => { try { if (l.length) localStorage.setItem(DAYS, JSON.stringify(l)); else localStorage.removeItem(DAYS); return true; } catch (e) { return false; } };
/* When this browser has no room left, the oldest of the earlier days goes first. The numbers of today always come before them. */
const keep = b => { const s = JSON.stringify(b); for (;;) { try { localStorage.setItem(BOX, s); break; } catch (e) { const l = days(); if (!l.length) throw new Error("FULL"); l.shift(); keepDays(l); } } mine = b.at; log = real(b.log); };
let raw = null, key = null, mine = 0, tell = null, gone = () => {}, log = [], sure = 0;

/* ---------- locking and opening ---------- */
const keyOf = async (secret, salt, rounds) => C.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, await C.importKey("raw", text.encode(secret), "PBKDF2", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
const shut = async (k, bytes) => { const iv = some(12); return { iv: to64(iv), x: to64(await C.encrypt({ name: "AES-GCM", iv }, k, bytes)) }; }, open = async (k, l) => new Uint8Array(await C.decrypt({ name: "AES-GCM", iv: un64(l.iv) }, k, un64(l.x)));
async function lockWith(secret) { const salt = some(16); return { salt: to64(salt), n: ROUNDS, ...(await shut(await keyOf(secret, salt, ROUNDS), await C.exportKey("raw", key))) }; }
async function openWith(secret, lock) { try { return await C.importKey("raw", await open(await keyOf(secret, un64(lock.salt), lock.n || FIRST), lock), "AES-GCM", true, ["encrypt", "decrypt"]); } catch (e) { return null; } }
const read = async b => JSON.parse(words.decode(await open(key, b.data)));
const write = async (b, now) => keep({ ...b, at: now, data: await shut(key, text.encode(JSON.stringify(raw))) });

/* ---------- the diary: what happened here, never an amount. The same quiet thing again within half an hour stays one line. ---------- */
function noted(b, what, { about = "", loud = false } = {}) {
  const now = Date.now(), l = real(b.log).filter(x => x.at > now - 90 * 864e5), last = l[l.length - 1];
  if (!loud && last && last.what === what && (last.about || "") === about && last.at > now - 18e5) l[l.length - 1] = { ...last, at: now, n: (last.n || 1) + 1 };
  else l.push({ at: now, what, n: 1, ...(about ? { about } : {}), ...(loud ? { loud } : {}) });
  return { ...b, log: l.slice(-100) };
}

/* ---------- earlier days: how each day began, and how it was before something big. A copy that does not work never stops a save. ---------- */
const through = async (stream, bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()), small = typeof CompressionStream === "function" && typeof DecompressionStream === "function";
const own = () => !!raw && !raw.settings.sample && (raw.entries.length > 0 || Object.keys(raw.months).length > 0);
async function keepCopy(why) {
  try {
    const now = Date.now(), day = K.today(now), all = days(); if (!own() || (why === "day" && all.some(c => c.why === "day" && c.day === day))) return;
    const plain = text.encode(JSON.stringify({ settings: raw.settings, months: raw.months, entries: raw.entries })); all.push({ at: now, day, why, z: small, ...(await shut(key, small ? await through(new CompressionStream("gzip"), plain) : plain)) });
    const old = new Set([["day", 30], ["before", 10]].flatMap(([w, n]) => all.filter(c => c.why === w).slice(0, -n))); let l = all.filter(c => !old.has(c)); while (!keepDays(l) && l.length) l = l.slice(1);
  } catch (e) { /* the save goes on */ }
}
const openCopy = async c => { const b = await open(key, c); return JSON.parse(words.decode(c.z ? await through(new DecompressionStream("gzip"), b) : b)); };

/* Five wrong tries, then a rest that gets longer. */
async function trying(secret, which) {
  const b = box(); if (!b) return { ok: false, create: true }; if (b.until > Date.now()) return { ok: false, wait: Math.ceil((b.until - Date.now()) / 60000) };
  const k = b[which] && await openWith(secret, b[which]); if (k) { key = k; const c = { ...box(), bad: 0, until: 0 }; if ((c[which].n || FIRST) < ROUNDS) c[which] = await lockWith(secret); keep(c); return { ok: true, b: c }; }
  const bad = (b.bad || 0) + 1, rest = K.restAfter(bad); keep(noted({ ...b, bad, until: rest ? Date.now() + rest * 60000 : 0 }, bad === 5 ? "five" : "wrong", { loud: bad === 5 })); return rest ? { ok: false, wait: rest } : { ok: false, left: 5 - bad };
}
async function save(p) {
  const b = box(); if (!b) { gone(); throw new Error("SIGNED_OUT"); } if (!key) throw new Error("LOCKED"); if (b.at !== mine) raw = await read(b); /* another tab was faster */
  const lost = Object.keys(p.months || {}).filter(k => p.months[k] === null), all = !!p.clean && own(), big = all || lost.length > 0; if (big && sure < Date.now()) throw new Error("SURE"); /* something big: the PIN again */
  await keepCopy("day"); if (big) await keepCopy("before");
  const was = raw; raw = K.saved(raw, p); try { await write(noted(box() || b, all ? "replaced" : lost.length ? "month" : "saved", { about: all ? "" : lost.join(", ") }), Math.max(Date.now(), mine + 1)); } catch (e) { raw = was; throw e; } return K.state(raw);
}

const short = () => ({ asking: [], news: log.filter(x => x.loud && !x.seen) });
const ASK = {
  async unlock(pin) { const r = await trying(pin, "pin"); if (!r.ok) return r; keep(noted(r.b, "opened")); raw = await read(r.b); return { ok: true, state: K.state(raw) }; },
  async createPin(pin) {
    if (!C) throw new Error("NOT_SAFE_HERE"); if (box() && !key) return { ok: false, exists: true }; const kind = K.pinKind(pin); if (!kind) return { ok: false, weak: true };
    if (!key) { key = await C.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]); raw = { made: Date.now(), pulse: 0, settings: {}, months: {}, entries: [] }; keepDays([]); /* days of a kingdom whose key is gone */ } else if (!raw) raw = await read(box());
    await write(noted({ ...(box() || {}), pin: await lockWith(pin), kind, bad: 0, until: 0 }, "pin"), Date.now()); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); return { ok: true, state: K.state(raw) };
  },
  async changePin(was, now) { const r = await trying(was, "pin"), kind = K.pinKind(now); if (!r.ok) return r; if (!kind) return { ok: false, weak: true }; keep(noted({ ...r.b, pin: await lockWith(now), kind }, "pin")); return { ok: true }; },
  async sure(pin) { const r = await trying(pin, "pin"); if (!r.ok) return r; sure = Date.now() + 3 * 60000; return { ok: true }; },
  async refresh() { const b = box(); if (!b) { gone(); throw new Error("SIGNED_OUT"); } if (!key) throw new Error("LOCKED"); raw = await read(b); mine = b.at; log = real(b.log); return K.state(raw); },
  saveMonth: (k, items) => save(K.monthPatch(k, items)), deleteMonth: k => save({ months: { [k]: null } }), saveSettings: p => save(K.settingsPatch(raw, p)),
  saveEntry: p => save(K.entryPatch(p)), deleteEntry: id => save({ gone: [id] }), restore: t => save(K.restorePatch(t)), bring: p => save(p), backedUp: day => save({ settings: { saved: day } }),
  async safety() {
    if (!key) throw new Error("LOCKED"); const copies = [], b = box() || {};
    for (const c of days().reverse()) { try { const x = await openCopy(c); copies.push({ at: c.at, day: c.day, why: c.why, months: Object.keys(x.months).length, entries: x.entries.length }); } catch (e) { /* a broken one is left out */ } }
    return { ...short(), copies, diary: real(b.log).reverse() };
  },
  async seen() { const b = box(); if (b) keep({ ...b, log: real(b.log).map(x => (x.loud ? { ...x, seen: true } : x)) }); return K.state(raw); },
  async bringBack(at) { const c = days().find(x => String(x.at) === String(at)); if (!key) throw new Error("LOCKED"); if (!c) throw new Error("NO_COPY"); return save({ clean: true, ...(await openCopy(c)) }); }
};

/* ---------- the rescue code, for a forgotten PIN ---------- */
async function rescueCode() {
  if (!key) throw new Error("LOCKED"); if (sure < Date.now()) throw new Error("SURE"); const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; let c = ""; while (c.length < 12) for (const n of some(16)) if (n < 248 && c.length < 12) c += abc[n % 31];
  const lock = await lockWith(c); keep({ ...box(), code: lock }); return c.replace(/(.{4})(?=.)/g, "$1-");
}
/* true: the key is open, now a new PIN can be chosen */
const rescue = code => trying(String(code).toUpperCase().replace(/[^A-Z0-9]/g, ""), "code").then(r => { if (r.ok) { raw = null; keep(noted(r.b, "code", { loud: true })); } return r; });

window.addEventListener("storage", e => { if (e.key !== BOX) return; if (!e.newValue) { key = raw = null; gone(); } else if (tell) tell(); });
window.Store = {
  kind: "device", has: {}, safe: () => true, canPhone: () => false, ask: (what, args) => ASK[what](...args), signedIn: async () => !!box(), door: async () => { const b = box(); return { pin: !!b, kind: b ? b.kind || "4" : "6" }; }, signOut: async () => {}, lock: async () => { key = raw = null; tell = null; sure = 0; },
  listen(f) { tell = f; }, behind: () => { const b = box(); return !!b && b.at !== mine; }, raw: () => raw, safety: short, backup: () => K.backup(raw), museText: () => K.museText(K.state(raw)), onSignedOut: f => { gone = f; },
  rescueCode, rescue, hasCode: () => !!(box() || {}).code, forget() { key = raw = null; keepDays([]); try { localStorage.removeItem(BOX); } catch (e) { /* nothing was kept */ } }
};
})();
