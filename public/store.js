/**
 * YOUR OWN CLOUD: the link to your Supabase, see docs/CLOUD.md. It has the same buttons as home.js (your own computer) and device.js (this device).
 * Login, new devices, PIN, reading and saving, messages to this device, and the signal that another device of yours has saved something.
 * The amounts stay in the memory of this page. This device keeps only the login itself and the secret it is known by.
 */
(() => {
"use strict";
const { url, key } = window.KINGDOM;
if (!url) return; /* without a database: home.js on your own computer, device.js on this device */
/* a request that gets no answer gives up after 20 seconds */
const patient = (what, how = {}) => { const c = new AbortController(), t = setTimeout(() => c.abort(), 20000); return fetch(what, { ...how, signal: c.signal }).finally(() => clearTimeout(t)); };
const sb = window.supabase.createClient(url, key, { auth: { storageKey: "bk-login", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }, global: { fetch: patient } });

const wrong = e => {
  const m = String((e && e.message) || e || ""), code = String((e && e.code) || ""), own = /\b(LOCKED|SIGNED_OUT|SURE|TOO_MANY|NO_COPY)\b/.exec(m);
  if (own) return new Error(own[1]);
  if (code === "PGRST202") return new Error("NO_DATABASE"); /* setup.sql has not run yet, or an older one */
  if (code === "42501" || /^PGRST30/.test(code) || /JWT|refresh token|session/i.test(m)) return new Error("SIGNED_OUT"); /* the login is gone, so Supabase sees a visitor */
  if (/abort/i.test(m)) return new Error("timed out");
  return new Error(m || "No answer");
};
async function rpc(name, args) { const { data, error } = await sb.rpc(name, args); if (error) throw wrong(error); return data; }

let raw = null, newest = 0; /* what the database holds, as of the last answer, and its counter as last heard */
const got = data => { raw = data; if (newest === Infinity) newest = raw.pulse; return Kingdom.state(raw); };
const save = async p => got(await rpc("kingdom_save", { p: { ...(raw ? Kingdom.withWorth(raw, p) : p), today: Kingdom.today() } }));
const opened = async r => (r.ok ? { ...r, state: got(await rpc("kingdom_load")) } : r);

/* What the page may ask for */
const ASK = {
  unlock: async pin => opened(await rpc("kingdom_unlock", { pin })),
  createPin: async pin => opened(await rpc("kingdom_create_pin", { pin })),
  changePin: (old_pin, new_pin) => rpc("kingdom_change_pin", { old_pin, new_pin }),
  sure: pin => rpc("kingdom_sure", { pin }),
  refresh: async () => got(await rpc("kingdom_load")),
  saveMonth: (k, items) => save(Kingdom.monthPatch(k, items)),
  deleteMonth: k => save({ months: { [k]: null } }),
  saveSettings: p => save(Kingdom.settingsPatch(raw, p)),
  saveEntry: p => save(Kingdom.entryPatch(p)),
  deleteEntry: id => save({ gone: [id] }),
  restore: text => save(Kingdom.restorePatch(text)),
  bring: patch => save(patch), /* a budget sheet, read by sheet.js */
  backedUp: day => save({ settings: { saved: day } }),
  safety: () => rpc("kingdom_safety"),
  seen: async () => { await rpc("kingdom_seen"); return got(await rpc("kingdom_load")); },
  allow: async (device, number) => { const r = await rpc("kingdom_allow", { device, number }); return { ...r, state: got(await rpc("kingdom_load")) }; },
  refuse: async device => { await rpc("kingdom_refuse", { device }); return got(await rpc("kingdom_load")); },
  throwOut: device => rpc("kingdom_throw_out", device ? { device } : {}),
  bringBack: async copy => got(await rpc("kingdom_bring_back", { copy })),
  phoneOn, phoneOff
};

/* ---------- the login of this device ---------- */

/* This browser is known by a secret of its own. Without your password it opens nothing, it only spares you the other device when you sign in here again. */
function secret() {
  try {
    let k = localStorage.getItem("mfk-device");
    if (!/^[0-9a-f]{64}$/.test(k || "")) localStorage.setItem("mfk-device", k = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join(""));
    return k;
  } catch (e) { return ""; }
}
const hint = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? "iPad" : ""; /* an iPad says that it is a Mac */
/* What this login still needs: {ok, code, number, pin, kind, may, wait}. newest: the database knows all of this. An older one answers without the list of devices. */
let newest_ = true;
async function door() {
  let d; try { d = await rpc("kingdom_door", { key: secret(), hint }); } catch (e) { if (!/NO_DATABASE/.test(e.message)) throw e; d = await rpc("kingdom_door"); } newest_ = d.ok !== undefined || !!d.out;
  if (d.out) { await sb.auth.signOut({ scope: "local" }).catch(() => {}); throw new Error("SIGNED_OUT"); }
  return d;
}
async function signedIn() {
  const { data, error } = await sb.auth.getSession();
  return !!data.session || (!!error && error.name === "AuthRetryableFetchError"); /* no internet is not the same as no login */
}
const trouble = (e, plain) => new Error(e.name === "AuthRetryableFetchError" ? "No connection" : e.status === 429 ? "SLOW_DOWN" : plain || e.message);
async function signIn(email, password) {
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw trouble(error, error.code === "invalid_credentials" || error.status === 400 ? "WRONG_LOGIN" : "");
  return door();
}
/* The first login, or a new password. Both need a setup code. gone: the authenticator app is lost too. */
async function claim(email, password, code, gone) {
  let r, data = null;
  try { r = await patient("/api/claim", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, code, ...(gone ? { app: "gone" } : {}) }) }); data = await r.json(); } catch (e) { throw wrong(e); }
  if (!data || !data.ok) throw new Error((data && data.error) || "SERVER");
  return signIn(email, password);
}
/* A setup code in place of another device */
const useCode = async code => { const r = await rpc("kingdom_use_code", { code }); if (!r.ok) throw new Error(r.out ? "SIGNED_OUT" : "WRONG_CODE"); return door(); };
async function lock() { raw = null; hush(); try { await rpc("kingdom_lock"); } catch (e) { /* the door closes by itself later */ } }
async function signOut() { await lock(); await sb.auth.signOut({ scope: "local" }); }
async function newPassword(password) { const { error } = await sb.auth.updateUser({ password }); if (error) throw trouble(error, /weak|easy to guess/i.test(error.message) || error.code === "weak_password" ? "WEAK_PASSWORD" : error.code === "same_password" ? "SAME_PASSWORD" : ""); }

/* ---------- the authenticator app ---------- */
const factors = async () => { const { data, error } = await sb.auth.mfa.listFactors(); if (error) throw wrong(error); return data.all || []; };
async function prove(id, code) { const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: id, code }); if (error) throw trouble(error, error.status === 422 || error.status === 400 ? "WRONG_PROOF" : ""); }
/* its code, asked for once at every login */
async function proof(code) { const f = (await factors()).find(x => x.status === "verified"); if (f) await prove(f.id, code); return door(); }
/* a new one: half-finished ones from before are removed first */
async function newApp() {
  for (const f of await factors()) if (f.status !== "verified") await sb.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "My Finance Kingdom", issuer: "My Finance Kingdom" }); if (error) throw wrong(error);
  const svg = data.totp.qr_code.replace(/^data:[^,]*,/, "");
  return { id: data.id, qr: "data:image/svg+xml;charset=utf-8," + (svg[0] === "<" ? encodeURIComponent(svg) : svg), secret: data.totp.secret, uri: data.totp.uri };
}
async function dropApp() { for (const f of await factors()) { const { error } = await sb.auth.mfa.unenroll({ factorId: f.id }); if (error) throw wrong(error); } }

/* ---------- messages to this device ---------- */
const canPhone = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
async function phoneOn() {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("NO_MESSAGES");
  let sender = {}; try { sender = await (await patient("/api/alarm")).json(); } catch (e) { throw wrong(e); } if (!sender.key) throw new Error(sender.error || "SERVER");
  await navigator.serviceWorker.register("/sw.js"); const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription(); if (old) await old.unsubscribe();
  const s = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(sender.key.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)) })).toJSON();
  return rpc("kingdom_phone", { url: s.endpoint, key: s.keys.p256dh, secret: s.keys.auth });
}
async function phoneOff() { await rpc("kingdom_phone_off"); try { const reg = await navigator.serviceWorker.getRegistration(), s = reg && await reg.pushManager.getSubscription(); if (s) await s.unsubscribe(); } catch (e) { /* the database sends nothing here any more, that is what counts */ } }

/* ---------- your other devices ---------- */
let line = null, wasOn = false;
/* Calls f when another device has saved, or wants to come in. Only a counter arrives here, never an amount. */
function listen(f) {
  hush();
  line = sb.channel("kingdom").on("postgres_changes", { event: "*", schema: "public", table: "kingdom_pulse" }, p => { newest = Math.max(newest, (p.new && p.new.n) || 0); f(); })
    .subscribe(s => { if (s === "SUBSCRIBED") { if (wasOn) { newest = Infinity; f(); } wasOn = true; } }); /* back after a gap: something may have been missed */
}
function hush() { if (line) sb.removeChannel(line); line = null; wasOn = false; newest = 0; }
/* Is there something newer than what is on the screen? The signal of a save of this page can arrive before its answer. */
const behind = () => !!raw && newest > raw.pulse;

window.Store = {
  kind: "cloud", has: { devices: true, app: true, phone: true, word: true }, safe: () => newest_, ask: (name, args) => ASK[name](...args), signedIn, signIn, claim, useCode, askPin: () => rpc("kingdom_ask_pin"), signOut, lock, listen, behind, door, proof, newApp, prove, dropApp, newPassword, canPhone,
  raw: () => raw, safety: () => (raw && raw.safety) || {}, /* an older database says nothing about it */ backup: () => Kingdom.backup(raw), museText: () => Kingdom.museText(Kingdom.state(raw)),
  onSignedOut: f => sb.auth.onAuthStateChange(e => { if (e === "SIGNED_OUT") f(); })
};
})();
