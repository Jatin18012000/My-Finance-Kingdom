/**
 * THIS DEVICE: for everybody who uses the app without an account. The numbers stay in this browser and are sent nowhere.
 * They are locked with a random key (AES-GCM). That key lies here twice, once locked with the PIN or password and once with the rescue code (PBKDF2).
 * It has the same buttons as store.js (your own database) and home.js (your own computer).
 */
(() => {
"use strict";
if (window.KINGDOM.url || window.KINGDOM.home) return;
const K = Kingdom, BOX = "mfk-box", C = window.crypto && window.crypto.subtle, ROUNDS = 600000, FIRST = 310000; /* rounds of a lock from the first version. It gets the new number the next time it is opened */
const text = new TextEncoder(), words = new TextDecoder(), some = n => crypto.getRandomValues(new Uint8Array(n)), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const to64 = b => { let s = ""; const x = new Uint8Array(b); for (let i = 0; i < x.length; i += 32768) s += String.fromCharCode(...x.subarray(i, i + 32768)); return btoa(s); };
const box = () => { try { return JSON.parse(localStorage.getItem(BOX)); } catch (e) { return null; } };
const keep = b => { try { localStorage.setItem(BOX, JSON.stringify(b)); } catch (e) { throw new Error("FULL"); } mine = b.at; };
let raw = null, key = null, mine = 0, tell = null, gone = () => {};

/* ---------- locking and opening ---------- */
const keyOf = async (secret, salt, rounds) => C.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, await C.importKey("raw", text.encode(secret), "PBKDF2", false, ["deriveKey"]), { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
const shut = async (k, bytes) => { const iv = some(12); return { iv: to64(iv), x: to64(await C.encrypt({ name: "AES-GCM", iv }, k, bytes)) }; }, open = async (k, l) => new Uint8Array(await C.decrypt({ name: "AES-GCM", iv: un64(l.iv) }, k, un64(l.x)));
async function lockWith(secret) { const salt = some(16); return { salt: to64(salt), n: ROUNDS, ...(await shut(await keyOf(secret, salt, ROUNDS), await C.exportKey("raw", key))) }; }
async function openWith(secret, lock) { try { return await C.importKey("raw", await open(await keyOf(secret, un64(lock.salt), lock.n || FIRST), lock), "AES-GCM", true, ["encrypt", "decrypt"]); } catch (e) { return null; } }
const read = async b => JSON.parse(words.decode(await open(key, b.data)));
const write = async (b, now) => keep({ ...b, at: now, data: await shut(key, text.encode(JSON.stringify(raw))) });

/* Five wrong tries, then a rest that gets longer. */
async function trying(secret, which) {
  const b = box(); if (!b) return { ok: false, create: true }; if (b.until > Date.now()) return { ok: false, wait: Math.ceil((b.until - Date.now()) / 60000) };
  const k = b[which] && await openWith(secret, b[which]); if (k) { key = k; const c = { ...box(), bad: 0, until: 0 }; if ((c[which].n || FIRST) < ROUNDS) c[which] = await lockWith(secret); keep(c); return { ok: true, b: c }; }
  const bad = (b.bad || 0) + 1, rest = K.restAfter(bad); keep({ ...b, bad, until: rest ? Date.now() + rest * 60000 : 0 }); return rest ? { ok: false, wait: rest } : { ok: false, left: 5 - bad };
}
async function save(p) { const b = box(); if (!b) { gone(); throw new Error("SIGNED_OUT"); } if (!key) throw new Error("LOCKED"); if (b.at !== mine) raw = await read(b); /* another tab was faster */ const was = raw; raw = K.saved(raw, p); try { await write(b, Math.max(Date.now(), mine + 1)); } catch (e) { raw = was; throw e; } return K.state(raw); }

const ASK = {
  async unlock(pin) { const r = await trying(pin, "pin"); if (!r.ok) return r; raw = await read(r.b); return { ok: true, state: K.state(raw) }; },
  async createPin(pin) { if (!C) throw new Error("NOT_SAFE_HERE"); if (box() && !key) return { ok: false, exists: true }; const kind = K.pinKind(pin); if (!kind) return { ok: false, weak: true }; if (!key) { key = await C.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]); raw = { made: Date.now(), pulse: 0, settings: {}, months: {}, entries: [] }; } else if (!raw) raw = await read(box()); await write({ ...(box() || {}), pin: await lockWith(pin), kind, bad: 0, until: 0 }, Date.now()); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); return { ok: true, state: K.state(raw) }; },
  async changePin(was, now) { const r = await trying(was, "pin"), kind = K.pinKind(now); if (!r.ok) return r; if (!kind) return { ok: false, weak: true }; keep({ ...r.b, pin: await lockWith(now), kind }); return { ok: true }; },
  async refresh() { const b = box(); if (!b) { gone(); throw new Error("SIGNED_OUT"); } if (!key) throw new Error("LOCKED"); raw = await read(b); mine = b.at; return K.state(raw); },
  saveMonth: (k, items) => save(K.monthPatch(k, items)), deleteMonth: k => save({ months: { [k]: null } }), saveSettings: p => save(K.settingsPatch(raw, p)),
  saveEntry: p => save(K.entryPatch(p)), deleteEntry: id => save({ gone: [id] }), restore: t => save(K.restorePatch(t)), bring: p => save(p)
};

/* ---------- the rescue code, for a forgotten PIN ---------- */
async function rescueCode() {
  if (!key) throw new Error("LOCKED"); const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; let c = ""; while (c.length < 12) for (const n of some(16)) if (n < 248 && c.length < 12) c += abc[n % 31];
  const lock = await lockWith(c); keep({ ...box(), code: lock }); return c.replace(/(.{4})(?=.)/g, "$1-");
}
/* true: the key is open, now a new PIN can be chosen */
const rescue = code => trying(String(code).toUpperCase().replace(/[^A-Z0-9]/g, ""), "code").then(r => { if (r.ok) raw = null; return r; });

window.addEventListener("storage", e => { if (e.key !== BOX) return; if (!e.newValue) { key = raw = null; gone(); } else if (tell) tell(); });
window.Store = {
  kind: "device", ask: (what, args) => ASK[what](...args), signedIn: async () => !!box(), door: async () => { const b = box(); return { pin: !!b, kind: b ? b.kind || "4" : "6" }; }, signOut: async () => {}, lock: async () => { key = raw = null; tell = null; },
  listen(f) { tell = f; }, behind: () => { const b = box(); return !!b && b.at !== mine; }, raw: () => raw, backup: () => K.backup(raw), museText: () => K.museText(K.state(raw)), onSignedOut: f => { gone = f; },
  rescueCode, rescue, hasCode: () => !!(box() || {}).code, forget() { key = raw = null; try { localStorage.removeItem(BOX); } catch (e) { /* nothing was kept */ } }
};
})();
