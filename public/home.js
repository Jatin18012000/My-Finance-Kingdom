/**
 * YOUR OWN COMPUTER: the app was started there with "node start.js". The numbers lie in a folder on it, see home/server.js.
 * An iPad or a phone in the same Wi-Fi can open it too. It has the same buttons as store.js (your own database) and device.js (this device).
 */
(() => {
"use strict";
if (!window.KINGDOM.home) return;
const K = Kingdom; let raw = null, newest = 0, line = null, wasOn = false;
async function say(what, ...args) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 20000); let r, a;
  try { r = await fetch("/api/home", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ what, args }), signal: c.signal }); a = await r.json(); } catch (e) { throw new Error("HOME_ASLEEP"); } finally { clearTimeout(t); }
  if (a && a.error) throw new Error(a.error); return a;
}
const got = data => { raw = data; return K.state(raw); }, save = async p => got(await say("save", p)), opened = r => (r.ok ? { ok: true, state: got(r.raw) } : r);
const ASK = {
  unlock: async pin => opened(await say("unlock", pin)), createPin: async pin => opened(await say("createPin", pin)), changePin: (was, now) => say("changePin", was, now), refresh: async () => got(await say("load")),
  saveMonth: (k, items) => save(K.monthPatch(k, items)), deleteMonth: k => save({ months: { [k]: null } }), saveSettings: p => save(K.settingsPatch(raw, p)),
  saveEntry: p => save(K.entryPatch(p)), deleteEntry: id => save({ gone: [id] }), restore: t => save(K.restorePatch(t)), bring: p => save(p)
};
function hush() { if (line) line.close(); line = null; wasOn = false; newest = 0; }
/* Another device has saved something. Only a counter arrives here, never an amount. */
function listen(f) { hush(); line = new EventSource("/api/live"); line.onmessage = e => { newest = Math.max(newest, +e.data || 0); f(); }; line.onopen = () => { if (wasOn) f(); wasOn = true; }; }
window.Store = {
  kind: "home", ask: (what, args) => ASK[what](...args), signedIn: async () => (await say("door")).pin, door: () => say("door"), signOut: async () => {}, lock: async () => { raw = null; hush(); try { await say("lock"); } catch (e) { /* the door closes by itself later */ } },
  listen, behind: () => !!raw && newest > raw.pulse, raw: () => raw, backup: () => K.backup(raw), museText: () => K.museText(K.state(raw)), onSignedOut() {}
};
})();
