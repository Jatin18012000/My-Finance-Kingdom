/**
 * MY FINANCE KINGDOM: the link to your Supabase.
 * Login, PIN, reading and saving, and the signal that another device of yours has saved something.
 * The amounts stay in the memory of this page. This device keeps only the login itself.
 */
(() => {
"use strict";
const { url, key } = window.KINGDOM;
if (!url) return; /* without a database: home.js on your own computer, device.js on this device */
/* a request that gets no answer gives up after 20 seconds */
const patient = (what, how = {}) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 20000); return fetch(what, { ...how, signal: c.signal }).finally(() => clearTimeout(t)); };
const sb = window.supabase.createClient(url, key, { auth: { storageKey: "bk-login", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }, global: { fetch: patient } });

const wrong = e => {
  const m = String((e && e.message) || e || ""), code = String((e && e.code) || "");
  if (/LOCKED|SIGNED_OUT|TOO_MANY/.test(m)) return new Error(m);
  if (code === "PGRST202") return new Error("NO_DATABASE"); /* setup.sql has not run yet */
  if (code === "42501" || /^PGRST30/.test(code) || /JWT|refresh token|session/i.test(m)) return new Error("SIGNED_OUT"); /* the login is gone, so Supabase sees a visitor */
  if (/abort/i.test(m)) return new Error("timed out");
  return new Error(m || "No answer");
};
async function rpc(name, args) { const { data, error } = await sb.rpc(name, args); if (error) throw wrong(error); return data; }

let raw = null, newest = 0; /* what the database holds, as of the last answer, and its counter as last heard */
const got = data => { raw = data; if (newest === Infinity) newest = raw.pulse; return Kingdom.state(raw); };
const save = async p => got(await rpc("kingdom_save", { p: raw ? Kingdom.withWorth(raw, p) : p }));
const opened = async r => (r.ok ? { ok: true, state: got(await rpc("kingdom_load")) } : r);

/* What the page may ask for */
const ASK = {
  unlock: async pin => opened(await rpc("kingdom_unlock", { pin })),
  createPin: async pin => opened(await rpc("kingdom_create_pin", { pin })),
  changePin: (old_pin, new_pin) => rpc("kingdom_change_pin", { old_pin, new_pin }),
  refresh: async () => got(await rpc("kingdom_load")),
  saveMonth: (k, items) => save(Kingdom.monthPatch(k, items)),
  deleteMonth: k => save({ months: { [k]: null } }),
  saveSettings: p => save(Kingdom.settingsPatch(raw, p)),
  saveEntry: p => save(Kingdom.entryPatch(p)),
  deleteEntry: id => save({ gone: [id] }),
  restore: text => save(Kingdom.restorePatch(text)),
  bring: patch => save(patch) /* a budget sheet, read by sheet.js */
};

/* ---------- the login of this device ---------- */
async function signedIn() {
  const { data, error } = await sb.auth.getSession();
  return !!data.session || (!!error && error.name === "AuthRetryableFetchError"); /* no internet is not the same as no login */
}
async function signIn(email, password) {
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (!error) return rpc("kingdom_door");
  throw new Error(error.name === "AuthRetryableFetchError" ? "No connection" : error.code === "invalid_credentials" || error.status === 400 ? "WRONG_LOGIN" : error.status === 429 ? "SLOW_DOWN" : error.message);
}
/* The first login, or a new password. Both need the one-time setup code. */
async function claim(email, password, code) {
  let r, data = null;
  try { r = await patient("/api/claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, code }) }); data = await r.json(); } catch (e) { throw wrong(e); }
  if (!data || !data.ok) throw new Error((data && data.error) || "SERVER");
  return signIn(email, password);
}
async function lock() { raw = null; hush(); try { await rpc("kingdom_lock"); } catch (e) { /* the door closes by itself later */ } }
async function signOut() { await lock(); await sb.auth.signOut({ scope: "local" }); }

/* ---------- your other devices ---------- */
let line = null, wasOn = false;
/* Calls f when another device has saved. Only a counter arrives here, never an amount. */
function listen(f) {
  hush();
  line = sb.channel("kingdom").on("postgres_changes", { event: "*", schema: "public", table: "kingdom_pulse" }, p => { newest = Math.max(newest, (p.new && p.new.n) || 0); f(); })
    .subscribe(s => { if (s === "SUBSCRIBED") { if (wasOn) { newest = Infinity; f(); } wasOn = true; } }); /* back after a gap: something may have been missed */
}
function hush() { if (line) sb.removeChannel(line); line = null; wasOn = false; newest = 0; }
/* Is there something newer than what is on the screen? The signal of a save of this page can arrive before its answer. */
const behind = () => !!raw && newest > raw.pulse;

/* "Forgot?": the setup code from your own project opens the way to a new PIN. */
const useCode = code => rpc("kingdom_use_code", { code });

window.Store = {
  kind: "cloud", useCode, ask: (name, args) => ASK[name](...args), signedIn, signIn, claim, signOut, lock, listen, behind, door: () => rpc("kingdom_door"),
  raw: () => raw, backup: () => Kingdom.backup(raw), museText: () => Kingdom.museText(Kingdom.state(raw)),
  onSignedOut: f => sb.auth.onAuthStateChange(e => { if (e === "SIGNED_OUT") f(); })
};
})();
