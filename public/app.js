(() => {
"use strict";
/* The screen of My Finance Kingdom. It asks store.js for the numbers and draws them. How amounts are counted stands in rules.js. */
/* A file got lost on the way here, for example on a train: load the page once more. If that does not help either, the words in index.html appear. */
if (!["KINGDOM", "Kingdom", "Excel", "Sheet", "Sample", "Store"].every(x => window[x])) { let again = false; try { again = !sessionStorage.getItem("again"); sessionStorage.setItem("again", "1"); } catch (e) { /* nothing can be noted here, so it is not tried for ever */ } if (again) location.reload(); return; }
try { sessionStorage.removeItem("again"); } catch (e) { /* the same */ }
document.querySelector("#app").innerHTML = "";
const { num_, plain_, core_, sameName_, isPf_, NO_NAME_, ADDS_UP_, tally_, calc_, addDays, onCard_, ASSETS, PURITY, kindsOf, oneLine, game, dueDays, calendarFile, report, search } = window.Kingdom;

/* =====================================================================
   1. SMALL HELPERS
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
/* text you typed is always escaped before it is shown */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* The eye: every amount becomes dots until you tap it again. What you type yourself stays readable while you type it. */
const DOTS = "₹•••"; let veil = false;
const hush = s => (veil ? String(s).replace(/-?₹\s?\d[\d,.]*/g, DOTS) : s); /* for whole sentences from rules.js */
const sign = n => (n < 0 ? "-₹" : "₹");
const inr = n => { if (veil) return DOTS; n = Math.round(n || 0); return sign(n) + Math.abs(n).toLocaleString("en-IN"); };
const digits = n => n.toLocaleString("en-IN", n % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {}); /* 1,250 or 1,250.50 */
const inr2 = n => { if (veil) return DOTS; n = Math.round((n || 0) * 100) / 100; return sign(n) + digits(Math.abs(n)); };
const inrK = n => { if (veil) return DOTS; n = Math.round(n || 0); return Math.abs(n) >= 100000 ? sign(n) + (Math.abs(n) / 100000).toFixed(2).replace(/\.?0+$/, "") + "L" : inr(n); };
const num = v => Math.abs(num_(v));
const plural = (n, one, many) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many || one + "s"}`;
const total = (list, f) => list.reduce((a, x) => a + (+f(x) || 0), 0);

const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MFULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const mIdx = k => { const [y, m] = k.split("-").map(Number); return y * 12 + (m - 1); };
const mKey = i => `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, "0")}`;
const mShort = k => `${MN[+k.slice(5, 7) - 1]}-${k.slice(2, 4)}`;
const mName = k => MFULL[+k.slice(5, 7) - 1];
const mLong = k => `${mName(k)} ${k.slice(0, 4)}`;
const daysIn = k => new Date(+k.slice(0, 4), +k.slice(5, 7), 0).getDate();
const dShort = d => `${+d.slice(8)} ${MN[+d.slice(5, 7) - 1]}`;
const dLong = d => `${WD[new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)).getDay()]} ${dShort(d)}`;

const inName = (name, part) => !!plain_(part) && ` ${plain_(name)} `.includes(` ${plain_(part)} `);

/* small memory on this device: sound, hidden notices. The app works without it. */
const memo = {
  get(k) { try { return localStorage.getItem("bk-" + k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem("bk-" + k, v); } catch (e) { /* it just forgets */ } }
};
const calm = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

/* =====================================================================
   2. WHAT THE APP KNOWS, AND THE LINK TO YOUR DATA
   ===================================================================== */
const S = { st: null, cfg: null, months: {}, sel: null, hiddenAt: 0, checkedAt: 0, locked: true, drawn: "" };
const NET = { state: "ok", msg: "", run: 0 }; /* ok, busy or bad */
const UI = { filter: "all", cat: "", all: false, kinds: false, quick: "", pieces: false };
let sound = memo.get("sound") === "1"; veil = memo.get("veil") === "1"; document.body.classList.toggle("veil", veil);
/* The living 3D kingdom. can: this device can draw it, on: it is the screen now, stage: it is ready (see stage.js) */
const LAND = { can: false, on: false, stage: null, room: "", tab: {}, signs: new Map(), made: "", story: 0, wait: null };

const todayKey = () => S.st.today.slice(0, 7);
const keys = () => Object.keys(S.months).sort();
const entriesOf = k => S.st.entries[k] || []; /* the amounts typed one by one */
const linesOf = k => (S.months[k] ? S.months[k].lines : []);
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayHere = () => iso(new Date());

/* Keeps the newest numbers. An answer that was made before the one on screen is ignored. */
function take(st) {
  if (!st || !st.months || (S.st && st.made < S.st.made)) return;
  S.st = st; S.cfg = st.cfg; S.months = st.months;
  S.checkedAt = Date.now(); NET.state = "ok"; NET.msg = "";
}

/* Asks the database. The door can close at any moment, for example when the PIN was changed on your other device. */
async function call(name, ...args) {
  try { return await Store.ask(name, args); }
  catch (e) { if (/SURE/.test(e.message)) { if (await pinAgain()) return call(name, ...args); throw new Error("CANCELLED"); } /* something big: the PIN once more, then again */ if (/LOCKED/.test(e.message)) lockUp(); if (/SIGNED_OUT/.test(e.message)) signedOut(); throw e; }
}
/* A problem in plain words */
function say(e) {
  const m = String((e && e.message) || e || "");
  if (/LOCKED/.test(m)) return "The app locked itself. Enter your PIN again.";
  if (/SIGNED_OUT/.test(m)) return "Your login has ended. Sign in again.";
  if (/TOO_MANY/.test(m)) return "That is more than the app can hold. Nothing was changed.";
  if (/WRONG_LOGIN/.test(m)) return "The email or the password is not right.";
  if (/SURE|CANCELLED/.test(m)) return "Nothing was changed.";
  if (/WRONG_CODE/.test(m)) return "The setup code is not right, or it is older than seven days.";
  if (/WRONG_PROOF/.test(m)) return "That code is not right. It changes every 30 seconds, so type the newest one.";
  if (/WRONG_KEY/.test(m)) return "That is not the password of this file, or somebody has changed the file.";
  if (/SAME_PASSWORD/.test(m)) return "That is your password already. Choose a new one.";
  if (/NO_MESSAGES/.test(m)) return "This device does not allow messages. Turn them on for My Finance Kingdom in its settings.";
  if (/NO_COPY/.test(m)) return "That day is no longer there.";
  if (/OTHER_EMAIL/.test(m)) return "This app belongs to another email address. Use the one you signed up with.";
  if (/BAD_EMAIL/.test(m)) return "Check the email address.";
  if (/SHORT_PASSWORD/.test(m)) return "The password needs at least 10 characters.";
  if (/WEAK_PASSWORD/.test(m)) return "That password is too easy to guess. Choose another one.";
  if (/SLOW_DOWN|rate limit/i.test(m)) return "Too many tries. Wait a few minutes, then try again.";
  if (/NO_KEYS/.test(m)) return "The app does not have its secret key yet. Add SUPABASE_SECRET_KEY in Vercel, then deploy again.";
  if (/WRONG_KEYS/.test(m)) return "Supabase refused the secret key. Check SUPABASE_SECRET_KEY in Vercel, then deploy again.";
  if (/Invalid API key/i.test(m)) return "Supabase refused the publishable key. Check SUPABASE_PUBLISHABLE_KEY in Vercel, then deploy again.";
  if (/NO_DATABASE/.test(m)) return "Your database is still empty. Run setup.sql in the SQL Editor of Supabase first.";
  if (/NO_ANSWER/.test(m)) return "Your Supabase project does not answer. If it is paused, open it and press Resume project.";
  if (/NO_SHEET/.test(m)) return "The app cannot read this file. It needs an Excel file (.xlsx): our sheet, or a list with a date and an amount in each row.";
  if (/NOT_GOOGLE/.test(m)) return "That is not the link of a Google Sheet. It starts with https://docs.google.com/spreadsheets/";
  if (/PRIVATE_SHEET/.test(m)) return "Google does not let the app read this sheet yet. In the sheet press Share, set General access to Anyone with the link, then try again.";
  if (/NO_SUCH_SHEET/.test(m)) return "Google does not find this sheet. Copy the link once more.";
  if (/BIG_SHEET/.test(m)) return "This sheet is too big. Make a copy with only your budget in it.";
  if (/NO_GOOGLE/.test(m)) return "Google did not answer. Try again in a moment, or download the sheet as an Excel file and choose My Excel file.";
  if (/NO_READER/.test(m)) return "This address cannot read Google Sheets by itself. In the sheet choose File, Download, Microsoft Excel, and bring that file in.";
  if (/HOME_ASLEEP/.test(m)) return "The computer with your kingdom does not answer. Is it on, and is My Finance Kingdom started there?";
  if (/FIRST_AT_HOME/.test(m)) return "Start your kingdom on the computer itself first. After that this device can open it too.";
  if (/FULL/.test(m)) return "This browser does not keep anything. Leave private browsing, or free some space, then try again.";
  if (/NOT_SAFE_HERE/.test(m)) return "Your numbers can only be locked at an address that starts with https. Open the app there.";
  if (/NO_BACKUP/.test(m)) return "That file is not a backup of My Finance Kingdom. Nothing was changed.";
  if (/NO_AMOUNT/.test(m)) return "Type an amount first.";
  if (/BIG_AMOUNT/.test(m)) return "That amount is too big. Check the number of zeros.";
  if (/BAD_DAY/.test(m)) return "Check the day. It is too far from today.";
  if (/timed? ?out/i.test(m)) return "That took too long. Check your internet and try again.";
  if (navigator.onLine === false || /network|offline|connection|HTTP 0|failed to fetch|load failed/i.test(m)) return "No connection. Check your internet and try again.";
  return `Something went wrong${m && m.length < 140 ? `: ${m.replace(/^(TypeError|Error):\s*/i, "")}` : ". Try again."}`;
}

/* =====================================================================
   3. THE NEWEST NUMBERS
   ===================================================================== */
async function refresh() {
  if (S.locked || NET.state === "busy") return;
  const run = ++NET.run, live = () => run === NET.run && !S.locked;
  NET.state = "busy"; drawSync();
  try {
    const st = await call("refresh");
    if (!live()) return;
    take(st); NET.state = "ok"; render(); knocks();
  } catch (e) { if (live()) { NET.state = "bad"; NET.msg = say(e); drawSync(); } }
}

/* =====================================================================
   4. THE GAME: every figure comes from the months in rules.js
   ===================================================================== */
const activeEmis = k => S.cfg.emis.filter(e => mIdx(e.start) <= mIdx(k) && mIdx(k) <= mIdx(e.end));
const wavesLeft = (e, k) => Math.max(0, mIdx(e.end) - mIdx(k));
const wavesTotal = e => Math.max(1, e.total || mIdx(e.end) - mIdx(e.start) + 1);
const emo = e => esc([...String(e.icon || "💳")].slice(0, 7).join(""));
const starsUpTo = k => total(keys().filter(x => x <= k), x => S.months[x].c.stars);
const investedAll = () => total(keys(), k => S.months[k].c.inv) + S.cfg.goals.investBefore;

/* ok = won, wait = the month is not over, so it can still be won, tip = bonus. "id" also names the building a lost quest damages. */
function quests(k) {
  const m = S.months[k], r = m.c, cfg = S.cfg, th = cfg.thresholds, open = k >= todayKey(), early = open && !m.started;
  const paid = m.items.filter(i => i.t === "emi" && i.a > 0), act = activeEmis(k), missing = act.filter(e => !paid.some(i => i.e === e.id));
  const cards = m.items.filter(i => i.t === "card" && i.a > 0), unpaid = cards.filter(i => i.unpaid);
  const room = cfg.dailyLimit - r.daily, days = k === todayKey() ? daysIn(k) - +S.st.today.slice(8) + 1 : 0;
  const hinted = early && !act.length && !paid.length && S.st.hints.length > 0;
  const q = [
    { id: "wall", q: "Hold every EMI wall", ok: !missing.length && !hinted, wait: open,
      d: missing.length ? `${open ? "Not paid yet" : "Missing"}: ${missing.map(e => e.label).join(", ")}` : hinted ? "Your EMIs are added when you start the month" : paid.length ? `${plural(paid.length, "EMI")} paid · ${inr(r.emi)}` : "No EMI this month", win: "wall holds", lose: "🧱 wall breached" },
    { id: "raid", q: "Win every card raid", ok: !unpaid.length && !(early && !cards.length), wait: early && !cards.length,
      d: cards.length ? cards.map(i => `${i.n} ${inr(i.a)}${i.unpaid ? " (not paid in full)" : ""}`).join(" · ") : early ? "No card bill paid yet" : "No card bills this month", win: "raids won", lose: "🏴 raid lost" },
    { id: "market", q: `Daily expenses ≤ ${inr(cfg.dailyLimit)}`, ok: room >= 0,
      d: room < 0 ? `${inr(r.daily)} used, ${inr(-room)} over the limit` : `${inr(r.daily)} used` + (days ? ` · ${inr(room)} left, about ${inr(Math.floor(room / days))} a day` : ""), win: "market thrives", lose: "🏚️ market damaged" },
    { id: "vault", q: `Keep ${inr(cfg.vaultTarget)}+ in the vault`, ok: r.left >= cfg.vaultTarget && !(open && !r.inc), wait: open && !r.inc,
      d: open && !r.inc ? "Add your salary to see this" : `${inr(r.left)} left over${r.oneoff ? ` · one-offs took ${inr(r.oneoff)}` : ""}`, win: "vault full", lose: "🏚️ vault damaged" },
    { id: "farm", q: "Tend the SIP farms", ok: r.sip > 0, wait: open, d: r.sip > 0 ? `${inr(r.sip)} into your funds` : open ? "No SIP added yet" : "No SIPs this month (EPF doesn't count)", win: "farms grow", lose: "🏚️ farm damaged" }
  ];
  q.forEach(x => { x.wait = !!x.wait && !x.ok; });
  const next = th.find(t => r.pct < t);
  if (next !== undefined && r.inc > 0) q.push({ tip: true, q: `Bonus: reach ${th.indexOf(next) + 1}★ this month`, d: `Save ${inr(Math.ceil(next / 100 * r.inc - r.saved))} more (${next}% = ${inr(next / 100 * r.inc)})`, win: "+1★" });
  return q;
}
const lost = q => !q.ok && !q.tip && !q.wait;

function progression(ks, k) {
  let xp = total(GAME.wins.filter(w => w.monday.slice(0, 7) <= k), w => w.ok) * XP.weekly, cleared = 0, streak3 = 0, best3 = 0, vaultMonths = 0, sipMonths = 0;
  ks.filter(x => x <= k).forEach(x => {
    const c = S.months[x].c, q = quests(x), ok = q.filter(z => z.ok).length;
    cleared += ok; xp += c.stars * XP.star + ok * XP.quest + XP.month;
    streak3 = c.stars === 3 ? streak3 + 1 : 0; best3 = Math.max(best3, streak3);
    if (q.some(z => z.id === "vault" && z.ok)) vaultMonths++;
    if (q.some(z => z.id === "farm" && z.ok)) sipMonths++;
  });
  const defeated = S.cfg.emis.filter(e => mIdx(e.end) < mIdx(k));
  return { xp: xp + defeated.length * XP.emiDefeated, cleared, best3, vaultMonths, sipMonths, defeated };
}
function achievements(ks, k, stars, invested, built, p) {
  const g = S.cfg.goals;
  return [
    { i: "⭐", n: "First Star", d: "Earn a star in any month", ok: stars >= 1 },
    { i: "👑", n: "Triple Crown", d: "Win a 3★ month", ok: ks.some(x => x <= k && S.months[x].c.stars === 3) },
    { i: "🏅", n: "Star Collector", d: `Collect 10 stars (${Math.min(stars, 10)}/10)`, ok: stars >= 10 },
    { i: "🌟", n: "Constellation", d: `Collect 25 stars (${Math.min(stars, 25)}/25)`, ok: stars >= 25 },
    { i: "🛡️", n: "Discipline Champion", d: `3★ three months in a row (best ${p.best3})`, ok: p.best3 >= 3 },
    { i: "💰", n: "Vault Keeper", d: `Keep the vault target in a month (${p.vaultMonths} so far)`, ok: p.vaultMonths >= 1 },
    { i: "🌾", n: "Master Farmer", d: `Run SIPs in 5 months (${Math.min(p.sipMonths, 5)}/5)`, ok: p.sipMonths >= 5 },
    { i: "🏘️", n: "Kingdom Builder", d: `Fill every building plot (${built}/9)`, ok: built >= 9 },
    { i: "⚔️", n: "Debt Slayer", d: p.defeated.length ? `Defeated: ${p.defeated.map(e => e.name).join(", ")}` : "Pay off an EMI completely", ok: p.defeated.length >= 1 },
    { i: "💎", n: "Halfway Hoard", d: `Invest half the milestone (${inrK(invested)} of ${inrK(g.investTarget / 2)})`, ok: g.investTarget > 0 && invested >= g.investTarget / 2 },
    { i: "🏆", n: "Investment Monarch", d: `Reach ${inrK(g.investTarget)} invested`, ok: g.investTarget > 0 && invested >= g.investTarget },
    { i: "🏰", n: "Golden Treasury", d: `Fill the emergency fund (${inrK(g.emergencySaved)} of ${inrK(g.emergencyTarget)})`, ok: g.emergencyTarget > 0 && g.emergencySaved >= g.emergencyTarget },
    { i: "🪙", n: "First Gold", d: "Put gold or silver into the treasury", ok: S.st.treasury.items.some(x => x.kind === "gold" || x.kind === "silver") },
    { i: "🗝️", n: "Royal Treasurer", d: `Own three kinds of things (${Math.min(S.st.treasury.kinds.length, 3)}/3)`, ok: S.st.treasury.kinds.length >= 3 },
    { i: "💼", n: "Lakhpati", d: "Reach a net worth of ₹1 lakh", ok: S.st.treasury.any && S.st.treasury.net >= 1e5 },
    { i: "🌠", n: "Ten Lakh Crown", d: "Reach a net worth of ₹10 lakh", ok: S.st.treasury.any && S.st.treasury.net >= 1e6 },
    { i: "🔥", n: "Week of Discipline", d: `Write something down 7 days in a row (best ${Math.min(GAME.best, 7)}/7)`, ok: GAME.best >= 7 },
    { i: "☀️", n: "Month of Discipline", d: `Write something down 30 days in a row (best ${Math.min(GAME.best, 30)}/30)`, ok: GAME.best >= 30 },
    { i: "🏹", n: "Quest Hunter", d: `Win 10 weekly quests (${Math.min(GAME.won, 10)}/10)`, ok: GAME.won >= 10 },
    { i: "📏", n: "Within Bounds", d: "Finish a month with every kind inside its limit", ok: S.cfg.limits.length > 0 && ks.some(x => x < todayKey() && x <= k && entriesOf(x).length > 0 && kindsOf(S.st, x).every(y => !y.limit || y.a <= y.limit)) },
    { i: "🎁", n: "Chest Opener", d: "Fill a treasure chest of your own", ok: S.cfg.chests.some(c => c.saved >= c.target) }
  ];
}

/* ---------- sound, short messages, celebrations ---------- */
let actx;
function chime(good = true) {
  if (!sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === "suspended") actx.resume();
    (good ? [523, 659, 784] : [330, 262]).forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * .09; o.type = "triangle"; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.15, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .25);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + .3);
    });
  } catch (e) { /* no sound, no problem */ }
}
function toast(msg) {
  $$(".toast").forEach(t => t.remove());
  const t = document.createElement("div");
  t.className = "toast pop"; t.setAttribute("role", "status"); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3000);
}
/* One after the other: a full chest and the achievement for it are both worth a moment. A tap goes on to the next. */
const party = [];
function celebrate(...what) { party.push(what); if (party.length === 1) cheers(); }
const partyOver = () => { party.length = 0; $$(".celebrate, .toast").forEach(x => x.remove()); };
function cheers() {
  const me = party[0], [kind, title, text, big, film] = me, live = film && landFilm(film);
  const el = document.createElement("div");
  el.className = "celebrate " + (kind || "") + (live ? " film" : "");
  el.setAttribute("role", "status");
  let sparks = "";
  if (!calm() && !live) for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 260;
    sparks += `<span class="spark" style="--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d).toFixed(0)}px;--rot:${(Math.random() * 720).toFixed(0)}deg;animation-delay:${(Math.random() * .25).toFixed(2)}s;background:${i % 3 ? "#f6d98b" : kind === "victory" ? "#8fd4f0" : "#fff2cc"}"></span>`;
  }
  el.innerHTML = `${sparks}<div class="banner"><div class="big">${esc(big || "⭐")}</div><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ""}</div>`;
  document.body.appendChild(el);
  const next = () => { el.remove(); if (party[0] !== me) return; party.shift(); if (party.length) cheers(); };
  chime(true);
  if (live) { el.addEventListener("click", () => LAND.stage && LAND.stage.skip()); live.then(next); return; }
  el.addEventListener("click", next);
  setTimeout(() => el.classList.add("out"), 2800);
  setTimeout(next, 3400);
}
const starUp = k => celebrate("", `${mName(k)} now has ${S.months[k].c.stars}★`, "A new star shines over the kingdom.", "⭐", "star");
const seen = new Set();
const seenOnce = key => { try { if (sessionStorage.getItem(key)) seen.add(key); sessionStorage.setItem(key, "1"); } catch (e) { /* only for this visit then */ } return seen.has(key) || !seen.add(key); };
let lastAch = null;
/* only for something that has just happened: an EMI that ended last month, an achievement earned while the app is open */
function cheer(k, ach) {
  if (k === todayKey()) S.cfg.emis.filter(e => mIdx(e.end) + 1 === mIdx(k)).forEach(e => {
    if (!seenOnce(`bk-victory-${e.id}`)) setTimeout(() => celebrate("victory", `Victory! ${e.name} defeated`, `It is paid off. Its camp is now royal land, and ${inr(e.amt)} a month is free again.`, "🏳️", { emi: e.id }), 500);
  });
  const names = ach.filter(a => a.ok).map(a => a.n), fresh = lastAch && lastAch.k === k ? names.filter(n => !lastAch.names.includes(n)) : [];
  if (fresh.length) setTimeout(() => celebrate("", "Achievement unlocked", fresh.join(" · "), "🏆"), 300);
  lastAch = { k, names };
}

/* =====================================================================
   5. THE KINGDOM: drawings only, no money is worked out here
   ===================================================================== */

/* XP is only a display score. The level comes from stars: level = 1 + floor(stars / 3). */
const XP = { star: 100, quest: 50, month: 25, emiDefeated: 500, weekly: 30 };
let GAME = { of: null, streak: 0, best: 0, won: 0, week: { quests: [] }, wins: [] };
/* Ranks by level (titles only). */
const RANKS = [[1, "Frontier Squire"], [2, "Knight-Errant"], [3, "Knight"], [4, "Baron"], [5, "Viscount"], [6, "Count"], [7, "Marquess"], [8, "Duke"], [10, "Grand Duke"], [13, "King of Prosperity"]];
/* Regions: purely visual. A region shows as unlocked when level >= lv. */
const REGIONS = [
  { id: "heart", name: "Heartlands", lv: 1, icon: "🏰" },
  { id: "north", name: "Northern Highlands", lv: 8, icon: "⛰️" },
  { id: "east", name: "Eastern Marches", lv: 10, icon: "🌲" },
  { id: "coast", name: "Golden Coast", lv: 13, icon: "⚓" },
];
/* Castle stages by level (visual only). */
const castleStage = lv => lv >= 10 ? 5 : lv >= 7 ? 4 : lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
const STAGE_NAMES = ["", "Frontier Outpost", "Fortified Settlement", "Stone Castle", "Royal Fortress", "Grand Citadel"];
const rankOf = lv => RANKS.filter(r => lv >= r[0]).pop()[1];

/* ---------- small inline icons ---------- */
const IC = {
  eye: `<svg viewBox="0 0 24 24"><path d="M2 12s3.7-6.5 10-6.5S22 12 22 12s-3.7 6.5-10 6.5S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>`,
  eyeOff: `<svg viewBox="0 0 24 24"><path d="M2 12s3.7-6.5 10-6.5S22 12 22 12s-3.7 6.5-10 6.5S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" opacity=".55"/><path d="M4 20L20 4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  shield: `<svg viewBox="0 0 24 24"><path d="M12 2.5l8 3v6c0 5-3.4 8.4-8 10-4.600-1.600-8-5-8-10v-6z" fill="none" stroke="#f6d98b" stroke-width="2" stroke-linejoin="round"/><path d="M8.500 12l2.500 2.500 4.500-5" fill="none" stroke="#f6d98b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  menu: `<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>`,
  play: `<svg viewBox="0 0 24 24"><path d="M8 5.2v13.6c0 .8.9 1.3 1.6.8l10-6.8c.6-.4.6-1.2 0-1.6l-10-6.8c-.7-.5-1.6 0-1.6.8z" fill="currentColor"/></svg>`,
  close: `<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  heart: `<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.5-9.3C1 8 3.4 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.6 0 6 3.5 4.5 7.2C19.5 16.4 12 21 12 21z" fill="#e2513f" stroke="#5a1411" stroke-width="1.2"/><path d="M7 7.5c-1.5.2-2.4 1.6-2.2 3" stroke="#ffb4a8" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>`,
  shield: `<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z" fill="#2f9a5f" stroke="#0d3a20" stroke-width="1.2"/><path d="M8 12l3 3 5-6" stroke="#eafff0" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  star: `<svg viewBox="0 0 24 24"><path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z" fill="#f6d98b" stroke="#8a6420" stroke-width="1.2"/></svg>`,
  coins: `<svg viewBox="0 0 24 24"><ellipse cx="9" cy="16" rx="6" ry="2.6" fill="#b07a1c"/><ellipse cx="9" cy="14" rx="6" ry="2.6" fill="#f6d98b" stroke="#8a6420"/><ellipse cx="15" cy="10" rx="6" ry="2.6" fill="#b07a1c"/><ellipse cx="15" cy="8" rx="6" ry="2.6" fill="#ffe9a5" stroke="#8a6420"/></svg>`,
  swords: `<svg viewBox="0 0 24 24"><path d="M4 3l9 9M20 3l-9 9" stroke="#e8e2d0" stroke-width="2.4" stroke-linecap="round"/><path d="M6 15l3 3M18 15l-3 3M3 21l4-4M21 21l-4-4" stroke="#d9a93f" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  gem: `<svg viewBox="0 0 24 24"><path d="M6 3h12l4 6-10 12L2 9z" fill="#3fbf7f" stroke="#0d3a20" stroke-width="1.2"/><path d="M2 9h20M9 3l3 18 3-18" stroke="#c9f5da" stroke-width="1" fill="none"/></svg>`,
  scroll: `<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2" fill="#f3e6c8" stroke="#8a6420"/><path d="M8 8h8M8 12h8M8 16h5" stroke="#8a6420" stroke-width="1.5"/></svg>`,
  castle: `<svg viewBox="0 0 24 24"><path d="M3 21V9h3v3h2V9h3v3h2V9h3v3h2V9h3v12z" fill="#d9cdb4" stroke="#5a4426"/><path d="M10 21v-4a2 2 0 014 0v4" fill="#3a2a14"/><path d="M12 2v5M12 2l4 1.5L12 5" stroke="#c8372d" stroke-width="1.5" fill="#c8372d"/></svg>`,
  chart: `<svg viewBox="0 0 24 24"><path d="M3 21h18" stroke="#d9a93f" stroke-width="1.6"/><rect x="5" y="12" width="3" height="8" fill="#f6d98b"/><rect x="10.5" y="8" width="3" height="12" fill="#f6d98b"/><rect x="16" y="4" width="3" height="16" fill="#3fbf7f"/></svg>`,
  chest: `<svg viewBox="0 0 24 24"><rect x="3" y="10" width="18" height="10" rx="1.5" fill="#8a5a24" stroke="#3a2506"/><path d="M3 10c0-4 4-6 9-6s9 2 9 6z" fill="#a8702e" stroke="#3a2506"/><rect x="10" y="9" width="4" height="5" rx="1" fill="#f6d98b" stroke="#3a2506"/></svg>`,
  hourglass: `<svg viewBox="0 0 24 24"><path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9" stroke="#f6d98b" stroke-width="1.6" fill="none"/></svg>`,
  cal: `<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2" fill="#f3e6c8" stroke="#8a6420"/><path d="M3 9h18" stroke="#8a6420" stroke-width="2"/><path d="M8 3v4M16 3v4" stroke="#5a4426" stroke-width="2"/><circle cx="9" cy="14" r="1.4" fill="#c8372d"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24"><path d="M7 3h10v5a5 5 0 01-10 0z" fill="#f6d98b" stroke="#8a6420"/><path d="M7 5H4a3 3 0 003 4M17 5h3a3 3 0 01-3 4" stroke="#8a6420" fill="none"/><path d="M10 14h4v3h2v3H8v-3h2z" fill="#d9a93f" stroke="#8a6420"/></svg>`,
  allies: `<svg viewBox="0 0 24 24"><circle cx="8" cy="8" r="3.4" fill="#f3e6c8"/><circle cx="16" cy="8" r="3.4" fill="#d9a93f"/><path d="M2 20c0-4 3-6 6-6s6 2 6 6zM10 20c0-4 3-6 6-6s6 2 6 6z" fill="#3fbf7f" stroke="#0d3a20"/></svg>`,
  pen: `<svg viewBox="0 0 24 24"><path d="M4 20l1-5L16 4l4 4L9 19z" fill="#f6d98b" stroke="#3a2506"/></svg>`,
  gear: `<svg viewBox="0 0 24 24"><path d="M12 8a4 4 0 100 8 4 4 0 000-8z" fill="none" stroke="#f6d98b" stroke-width="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" stroke="#f6d98b" stroke-width="2" stroke-linecap="round"/></svg>`,
  sndOn: `<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#f6d98b"/><path d="M16 8a5 5 0 010 8M18.5 5.5a9 9 0 010 13" stroke="#f6d98b" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  sndOff: `<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="#f6d98b"/><path d="M16 9l5 6M21 9l-5 6" stroke="#ff8a7a" stroke-width="2" stroke-linecap="round"/></svg>`,
};
Object.assign(IC, {
  plus: `<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" stroke="#3a2506" stroke-width="3.4" stroke-linecap="round"/></svg>`,
  chat: `<svg viewBox="0 0 24 24"><path d="M4 4h16a2 2 0 012 2v9a2 2 0 01-2 2h-8l-5 4v-4H4a2 2 0 01-2-2V6a2 2 0 012-2z" fill="#f3e6c8" stroke="#8a6420"/><circle cx="8" cy="10.5" r="1.3" fill="#8a6420"/><circle cx="12" cy="10.5" r="1.3" fill="#8a6420"/><circle cx="16" cy="10.5" r="1.3" fill="#8a6420"/></svg>`,
  purse: `<svg viewBox="0 0 24 24"><path d="M4 7V6a2 2 0 012-2h11v3" fill="#5a3a14" stroke="#3a2506"/><rect x="3" y="7" width="18" height="13" rx="2" fill="#a8702e" stroke="#3a2506"/><path d="M15 11.5h6v4h-6a2 2 0 010-4z" fill="#f6d98b" stroke="#3a2506"/><circle cx="16.2" cy="13.5" r=".9" fill="#3a2506"/></svg>`,
});
const icon = n => IC[n] || "";

/* ---------- crest + young king (original art) ---------- */
function crestSvg(level) {
  return `<svg viewBox="0 0 84 96" role="img" aria-label="Level ${level} crest">
    <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a5"/><stop offset=".5" stop-color="#d9a93f"/><stop offset="1" stop-color="#7a5418"/></linearGradient>
    <linearGradient id="cf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f7a4f"/><stop offset="1" stop-color="#0d2a1a"/></linearGradient></defs>
    <path d="M30 10l6-8 6 6 6-6 6 8z" fill="url(#cg)" stroke="#3a2506"/><circle cx="42" cy="6" r="2.4" fill="#c8372d"/>
    <path d="M10 14h64v34c0 20-14 32-32 40C24 80 10 68 10 48z" fill="url(#cg)" stroke="#3a2506" stroke-width="1.5"/>
    <path d="M16 19h52v29c0 16-11 26-26 33-15-7-26-17-26-33z" fill="url(#cf)"/>
    <g transform="translate(42 46)"><path d="M0-18v-8" stroke="#3a2a14"/><path d="M0-26l6.5 2.2L0-21.6z" fill="#c8372d"/><path d="M-14 12V-4h5v4h4v-8h-3v-6h6l2-5 2 5h6v6h-3v8h4v-4h5v16z" fill="#e9dfc6" stroke="#3a2a14"/><path d="M-3 12V5a3 3 0 016 0v7" fill="#3a2a14"/></g>
    <path d="M12 70h60l-6 13.5H18z" fill="url(#cg)" stroke="#3a2506"/>
    <text x="42" y="81.2" text-anchor="middle" font-family="Cinzel,Georgia,serif" font-weight="800" font-size="12.5" fill="#2a1a04">LV ${level}</text>
  </svg>`;
}
function kingSvg() {
  return `<svg class="king" viewBox="0 0 70 78" aria-hidden="true">
    <defs><radialGradient id="kf" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#f2c9a0"/><stop offset="1" stop-color="#c98c62"/></radialGradient>
    <linearGradient id="kc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b3261e"/><stop offset="1" stop-color="#5a1411"/></linearGradient></defs>
    <path d="M6 78c2-16 12-24 29-24s27 8 29 24z" fill="url(#kc)"/>
    <path d="M18 58c5 5 29 5 34 0l3 6c-8 6-32 6-40 0z" fill="#f4efe4"/><circle cx="24" cy="62" r="1" fill="#222"/><circle cx="35" cy="64" r="1" fill="#222"/><circle cx="46" cy="62" r="1" fill="#222"/>
    <path d="M31 50h8v7h-8z" fill="#d9a77c"/>
    <ellipse cx="35" cy="36" rx="13" ry="15" fill="url(#kf)"/>
    <path d="M21 34c-1-10 6-16 14-16s15 6 14 16c-2-5-5-7-8-8-4 3-10 4-15 3-2 1-4 3-5 5z" fill="#3b2414"/>
    <path d="M22 38c-2 0-2 6 1 6M48 38c2 0 2 6-1 6" fill="#d9a77c"/>
    <ellipse cx="30" cy="37" rx="1.6" ry="2" fill="#2a1a10"/><ellipse cx="40" cy="37" rx="1.6" ry="2" fill="#2a1a10"/>
    <path d="M27 33.5l5-1M38 32.5l5 1" stroke="#3b2414" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M31 45c2 1.5 6 1.5 8 0" stroke="#8a4a3a" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <path d="M22 22l4-10 5 6 4-9 4 9 5-6 4 10z" fill="#f6d98b" stroke="#8a6420" stroke-width="1.2"/>
    <path d="M22 22h26v3H22z" fill="#d9a93f" stroke="#8a6420" stroke-width="1"/>
    <circle cx="35" cy="17" r="1.8" fill="#c8372d"/><circle cx="27.5" cy="19" r="1.3" fill="#3fbf7f"/><circle cx="42.5" cy="19" r="1.3" fill="#4aa8d8"/>
  </svg>`;
}

/* ---------- isometric kingdom scene ---------- */
const ISO = { w: 112, h: 56 };
const PT = a => a.map(p => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function box(x, y, s, h, c, sd) {
  const hw = s * ISO.w / 2, hh = (sd || s) * ISO.h / 2;
  return `<polygon points="${PT([[x - hw, y - h], [x, y + hh - h], [x, y + hh], [x - hw, y]])}" fill="${c[1]}"/>` +
    `<polygon points="${PT([[x + hw, y - h], [x, y + hh - h], [x, y + hh], [x + hw, y]])}" fill="${c[2]}"/>` +
    `<polygon points="${PT([[x, y - hh - h], [x + hw, y - h], [x, y + hh - h], [x - hw, y - h]])}" fill="${c[0]}"/>`;
}
function roof(x, y, s, h, rh, c) {
  const hw = s * ISO.w / 2, hh = s * ISO.h / 2, by = y - h, ay = by - rh;
  return `<polygon points="${PT([[x - hw, by], [x, by + hh], [x, ay]])}" fill="${c[0]}"/><polygon points="${PT([[x, by + hh], [x + hw, by], [x, ay]])}" fill="${c[1]}"/>` +
    `<polygon points="${PT([[x - hw, by], [x, by - hh], [x, ay]])}" fill="${c[0]}" opacity=".6"/>`;
}
const STONE = ["#e6dcc4", "#bfae8b", "#958461"], STONE2 = ["#d3c6a6", "#a99773", "#7f6f4f"];
const BLUE = ["#3d6fc0", "#25488a"], RED = ["#c2503a", "#8e3322"], GOLDR = ["#f0c24f", "#b8861c"], DARK = ["#5a3b20", "#3d2814"];
function windows(x, y, n, h, glow) {
  let s = ""; for (let i = 0; i < n; i++) s += `<rect x="${(x - 7 + i * 7).toFixed(1)}" y="${(y - h * .6).toFixed(1)}" width="3" height="5" rx="1" fill="#ffd36b" class="${glow ? "glow" : ""}"/>`; return s;
}
function flag(x, y, h, col, cls) {
  return `<line x1="${x}" y1="${y}" x2="${x}" y2="${y - h}" stroke="#3a2a14" stroke-width="1.6"/><path class="flag ${cls || ""}" d="M${x} ${y - h}h14l-4 4 4 4H${x}z" fill="${col}" stroke="#00000055" stroke-width=".6"/>`;
}
function tower(x, y, s, h, rh, rc) { return box(x, y, s, h, STONE) + windows(x + 4, y, 1, h, true) + roof(x, y, s, h, rh, rc || BLUE); }
function treeS(x, y, k, pine) {
  k = k || 1;
  if (pine) return `<ellipse cx="${x}" cy="${y + 1}" rx="${9 * k}" ry="${3.5 * k}" fill="#00000040"/><rect x="${x - 1.5 * k}" y="${y - 8 * k}" width="${3 * k}" height="${8 * k}" fill="#5b3a1e"/>` +
    `<polygon points="${PT([[x - 10 * k, y - 6 * k], [x + 10 * k, y - 6 * k], [x, y - 24 * k]])}" fill="#1f6b3a"/><polygon points="${PT([[x - 8 * k, y - 14 * k], [x + 8 * k, y - 14 * k], [x, y - 32 * k]])}" fill="#2f8a4a"/><polygon points="${PT([[x, y - 32 * k], [x + 8 * k, y - 14 * k], [x, y - 14 * k]])}" fill="#1a5c32"/>`;
  return `<ellipse cx="${x}" cy="${y + 1}" rx="${10 * k}" ry="${4 * k}" fill="#00000040"/><rect x="${x - 2 * k}" y="${y - 10 * k}" width="${4 * k}" height="${10 * k}" fill="#5b3a1e"/>` +
    `<circle cx="${x}" cy="${y - 18 * k}" r="${10 * k}" fill="#2c7a3c"/><circle cx="${x - 5 * k}" cy="${y - 14 * k}" r="${7 * k}" fill="#36904a"/><circle cx="${x + 4 * k}" cy="${y - 23 * k}" r="${6 * k}" fill="#58b062"/>`;
}
function smoke(x, y) {
  return `<g opacity=".9"><circle class="smoke" cx="${x}" cy="${y}" r="6" fill="#55504a"/><circle class="smoke" style="animation-delay:-1s" cx="${x + 5}" cy="${y - 4}" r="5" fill="#6b655d"/><circle class="smoke" style="animation-delay:-2s" cx="${x - 4}" cy="${y - 6}" r="4.5" fill="#7d776e"/></g>` +
    `<circle class="ember" cx="${x}" cy="${y + 8}" r="4" fill="#ff7a2a" opacity=".85"/>`;
}
function alertBadge(x, y) { return `<g><circle cx="${x}" cy="${y}" r="8" fill="#c8372d" stroke="#fff3" stroke-width="1.5"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="12" font-weight="900" fill="#fff" font-family="Inter,sans-serif">!</text></g>`; }

/* sprite per tile kind (drawn at tile centre x,y) */
function sprite(t, x, y, stage, weak) {
  const d = t.dmg;
  switch (t.kind) {
    case "keep": return `<g transform="translate(${x} ${y}) scale(1.45) translate(${-x} ${-y})">${castleSprite(x, y, stage)}</g>`;
    case "vault": return box(x, y, .55, 22, STONE2) + `<ellipse cx="${x}" cy="${y - 24}" rx="17" ry="8" fill="${d ? "#6b5a3a" : "#e0b84c"}"/><path d="M${x - 17} ${y - 24}a17 13 0 0134 0" fill="${d ? "#7d6a48" : "#f6d98b"}" stroke="#8a6420"/>` +
      `<circle cx="${x}" cy="${y - 10}" r="6" fill="${d ? "#555" : "#f6d98b"}" stroke="#8a6420"/><text x="${x}" y="${y - 7}" text-anchor="middle" font-size="8" font-weight="900" fill="#5a3d0c" font-family="Inter">₹</text>` + (d ? smoke(x + 8, y - 34) + alertBadge(x + 22, y - 44) : "");
    case "farm": case "pf": {
      const hw = ISO.w * .38, hh = ISO.h * .38; let rows = "";
      const col = d ? ["#4a3a22", "#2e2414"] : t.kind === "pf" ? ["#5fa14a", "#3f7f35"] : ["#e9c24a", "#c79a2a"];
      for (let i = 1; i < 7; i++) { const f = i / 7; rows += `<line x1="${(x - hw + hw * f).toFixed(1)}" y1="${(y - hh * f).toFixed(1)}" x2="${(x + hw * f).toFixed(1)}" y2="${(y + hh - hh * f).toFixed(1)}" stroke="${col[i % 2]}" stroke-width="4" stroke-linecap="round"/>`; }
      return `<polygon points="${PT([[x, y - hh], [x + hw, y], [x, y + hh], [x - hw, y]])}" fill="${d ? "#3a2e1c" : t.kind === "pf" ? "#2f6a32" : "#9a7a2a"}"/>` + rows +
        (t.kind === "pf" ? treeS(x - 14, y - 2, .55) + treeS(x + 12, y + 4, .5) : box(x + 24, y - 10, .18, 14, ["#c94a34", "#9a3424", "#6e2418"]) + roof(x + 24, y - 10, .18, 14, 8, DARK)) +
        (d ? smoke(x - 6, y - 10) + alertBadge(x + 18, y - 30) : "");
    }
    case "treasury": {
      if (!t.stage) return `<polygon points="${PT([[x, y - 17], [x + 34, y], [x, y + 17], [x - 34, y]])}" fill="#8a7a52" stroke="#d9a93f" stroke-dasharray="3 3"/>` + box(x, y, .26, 8, STONE2) + `<text x="${x}" y="${y - 12}" text-anchor="middle" font-size="13">🗝️</text>`;
      const h = 18 + t.stage * 5, bars = (n, dx, dy) => Array.from({ length: n }, (_, i) => `<path d="M${x + dx + (i % 2) * 9 - 5} ${y + dy - Math.floor(i / 2) * 5}l3-4h8l3 4z" fill="#f6d98b" stroke="#8a6420" stroke-width=".8"/>`).join("");
      return box(x, y, .6, 6, STONE2) + box(x, y - 6, .48, h, STONE) + [-17, -8, 8, 17].map(d => `<rect x="${x + d - 2}" y="${y - h - 2 + Math.abs(d) * -.25 + 8}" width="4" height="${h - 2}" rx="1.5" fill="#fff7e0" stroke="#a99773" stroke-width=".6"/>`).join("") + `<path d="M${x - 5} ${y + 5}v-9a5 5 0 0110 0v9z" fill="#3a2a14"/>` +
        `<path d="M${x - 19} ${y - h - 8}a19 15 0 0138 0z" fill="url(#gold)" stroke="#8a6420"/><ellipse cx="${x}" cy="${y - h - 8}" rx="19" ry="6" fill="#d9a93f" stroke="#8a6420"/><path d="M${x - 19} ${y - h - 8}a19 15 0 0138 0" fill="url(#gold)"/>` + (t.stage > 1 ? bars(t.stage * 2, -32, 10) : "") + (t.stage > 2 ? bars(4, 26, 8) : "") + flag(x, y - h - 21, 14, "#c8372d");
    }
    case "market": return box(x - 14, y + 2, .22, 12, ["#d8b98a", "#b08a5a", "#8a6a40"]) + roof(x - 14, y + 2, .24, 12, 9, d ? DARK : ["#e9e4d4", "#c8372d"]) +
      box(x + 14, y - 4, .22, 12, ["#d8b98a", "#b08a5a", "#8a6a40"]) + roof(x + 14, y - 4, .24, 12, 9, d ? DARK : ["#3fbf7f", "#e9e4d4"]) +
      `<rect x="${x - 4}" y="${y + 6}" width="8" height="6" fill="#8a5a24"/>` + (d ? smoke(x, y - 16) + alertBadge(x + 22, y - 30) : flag(x, y - 8, 22, "#d9a93f"));
    case "wall": return d
      ? box(x - 16, y, .18, 18, STONE2) + box(x + 16, y, .18, 10, STONE2) + `<polygon points="${PT([[x - 6, y + 6], [x + 8, y + 2], [x + 4, y + 10]])}" fill="#7f6f4f"/>` + smoke(x, y - 20) + alertBadge(x + 22, y - 36)
      : tower(x - 18, y, .18, 30, 14, BLUE) + tower(x + 18, y, .18, 30, 14, BLUE) + box(x, y + 4, .34, 20, STONE) + `<path d="M${x - 6} ${y + 12}v-8a6 6 0 0112 0v8z" fill="#3a2a14"/>` +
        `<path d="M${x - 5} ${y - 22}h10v7l-5 4-5-4z" fill="#2f5fae" stroke="#d9a93f"/>`;
    case "enemy": {
      const glow = weak ? "#ff3b2a" : "#e2513f";
      return `<ellipse cx="${x}" cy="${y + 2}" rx="36" ry="15" fill="${glow}" opacity=".18"/>` +
        `<polygon points="${PT([[x - 26, y + 4], [x - 6, y + 10], [x - 14, y - 22]])}" fill="#a3281e"/><polygon points="${PT([[x - 6, y + 10], [x - 14, y - 22], [x - 2, y - 4]])}" fill="#6e1712"/>` +
        `<polygon points="${PT([[x + 2, y - 2], [x + 24, y + 4], [x + 12, y - 26]])}" fill="#b8352a"/><polygon points="${PT([[x + 24, y + 4], [x + 12, y - 26], [x + 28, y - 6]])}" fill="#7a1a14"/>` +
        `<path d="M${x - 30} ${y + 10}l4-10M${x - 24} ${y + 13}l4-10M${x + 26} ${y + 12}l4-10" stroke="#3a2a14" stroke-width="2"/>` +
        `<circle class="ember" cx="${x + 2}" cy="${y + 12}" r="4" fill="#ffb347"/>` + flag(x - 2, y - 14, 26, "#c8372d") +
        `<text x="${x + 6}" y="${y - 33}" font-size="12" text-anchor="middle">${emo(t.emi)}</text>`;
    }
    case "captured": return box(x - 6, y + 2, .26, 14, ["#efe6cf", "#cbbd98", "#a09070"]) + roof(x - 6, y + 2, .26, 14, 12, BLUE) + windows(x - 2, y + 2, 1, 14, true) +
      `<circle cx="${x + 18}" cy="${y + 8}" r="3" fill="#ff9ec4"/><circle cx="${x + 22}" cy="${y + 4}" r="3" fill="#ffe08a"/>` + flag(x + 14, y - 2, 38, "#2f6fd0");
    case "house": return box(x, y, .3, 16, ["#efe6cf", "#cbbd98", "#a09070"]) + roof(x, y, .32, 16, 14, (t.n % 2 ? RED : BLUE)) + windows(x + 3, y, 1, 16, true) + treeS(x + 26, y + 8, .55);
    case "tree": return treeS(x - 14, y + 2, .8, true) + treeS(x + 10, y - 6, .9, true) + treeS(x + 4, y + 12, .7, true);
    case "grove": return treeS(x - 12, y, .9) + treeS(x + 12, y - 4, .8) + treeS(x, y + 12, .7);
    case "fountain": return `<ellipse cx="${x}" cy="${y + 2}" rx="24" ry="11" fill="#bfae8b"/><ellipse cx="${x}" cy="${y}" rx="20" ry="8.5" fill="#4aa8d8"/><ellipse cx="${x}" cy="${y - 1}" rx="12" ry="5" fill="#8fd4f0" class="glow"/>` +
      `<rect x="${x - 2.5}" y="${y - 20}" width="5" height="20" fill="#d9cdb4"/><path d="M${x} ${y - 20}c-6 2-9 8-10 14M${x} ${y - 20}c6 2 9 8 10 14" stroke="#bfe8ff" stroke-width="2" fill="none" class="glow"/>`;
    case "temple": return box(x, y, .36, 14, STONE) + roof(x, y, .42, 14, 8, RED) + box(x, y - 22, .24, 10, STONE) + roof(x, y - 22, .3, 10, 12, RED) + flag(x, y - 44, 10, "#d9a93f");
    case "watch": return tower(x, y, .2, 46, 18, RED) + flag(x, y - 64, 14, "#2f5fae");
    case "plot": {
      const hw = ISO.w * .3, hh = ISO.h * .3;
      return `<polygon points="${PT([[x, y - hh], [x + hw, y], [x, y + hh], [x - hw, y]])}" fill="#6b5232" stroke="#a88a5a" stroke-dasharray="3 3"/>` +
        [[-hw, 0], [0, -hh], [hw, 0], [0, hh]].map(([a, b]) => `<rect x="${(x + a - 1.5).toFixed(1)}" y="${(y + b - 9).toFixed(1)}" width="3" height="9" fill="#8a6a40"/>`).join("") +
        `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="12" font-weight="800" fill="#e9d8b0" opacity=".8" font-family="Inter">+</text>`;
    }
  }
  return "";
}
function castleSprite(x, y, st) {
  /* Each stage adds structure. Footprint stays on the keep tile; height grows. */
  let s = "";
  const corner = (dx, dy, h, rh) => tower(x + dx, y + dy, .17, h, rh, BLUE);
  if (st >= 3) { s += corner(0, -24, 40, 18); }
  if (st >= 2) { s += corner(-40, 0, 34 + st * 3, 16); s += corner(40, 0, 34 + st * 3, 16); }
  if (st >= 3) s += box(x, y + 2, .62, 18, STONE2);
  s += box(x, y - 4, .4, 26 + st * 6, STONE) + windows(x + 3, y - 4, 2, 26 + st * 6, true);
  s += roof(x, y - 4, .42, 26 + st * 6, 18 + st * 3, st >= 4 ? GOLDR.map((c, i) => i ? "#25488a" : "#3d6fc0") : BLUE);
  if (st >= 4) { s += tower(x - 16, y - 18, .12, 52 + st * 4, 20, BLUE) + tower(x + 16, y - 18, .12, 52 + st * 4, 20, BLUE); }
  if (st >= 5) { s += `<ellipse cx="${x}" cy="${y - 70}" rx="10" ry="5" fill="#f0c24f"/><path d="M${x - 10} ${y - 70}a10 10 0 0120 0" fill="#f6d98b" stroke="#8a6420"/>`; }
  if (st >= 3) s += corner(0, 26, 34, 15);
  s += `<path d="M${x - 7} ${y + 10}v-10a7 7 0 0114 0v10z" fill="#3a2a14"/>`;
  s += flag(x, y - 30 - st * 9 - 18, 18, "#2f5fae");
  if (st >= 4) s += flag(x - 16, y - 92, 12, "#c8372d") + flag(x + 16, y - 92, 12, "#c8372d");
  return s;
}

/* What stands on each of the 24 tiles, returned as data so the scene can draw it. */
const campName = s => { const w = s.replace(/\b(emi|loan)\b/gi, "").trim() || s, c = [...w]; return (c.length > 11 ? c.slice(0, 10).join("").trim() + "…" : w).toUpperCase(); };
function kingdomState(k, r, qs, totalStars) {
  const dmg = new Set(qs.filter(lost).map(q => q.id));
  const emis = S.cfg.emis.filter(e => mIdx(e.start) <= mIdx(k));
  const edge = [0, 6, 15, 16, 22, 23, 7, 8]; /* edge slots for camps */
  const tiles = Array(24).fill(null).map(() => ({ c: "l", i: "·", kind: "plot" }));
  emis.forEach((e, n) => { const s = edge[n % edge.length];
    tiles[s] = mIdx(e.end) < mIdx(k) ? { c: "w", i: "🏳️", s: "CAPTURED", kind: "captured", emi: e } : { c: "e", i: e.icon, s: campName(e.name), kind: "enemy", emi: e }; });
  tiles[11] = { c: "c", i: "🏰", s: "KEEP", kind: "keep" };
  tiles[12] = { c: dmg.has("vault") ? "d" : "b", i: dmg.has("vault") ? "🏚️" : "💰", s: "VAULT", kind: "vault", dmg: dmg.has("vault") };
  tiles[13] = { c: dmg.has("farm") ? "d" : "b", i: dmg.has("farm") ? "🏚️" : "🌾", s: "SIP FARM", kind: "farm", dmg: dmg.has("farm") };
  const own = S.st.treasury.own;
  tiles[20] = { c: S.st.treasury.any ? "b" : "l", i: "👑", s: "TREASURY", kind: "treasury", stage: !own ? 0 : own >= 1e6 ? 3 : own >= 1e5 ? 2 : 1 };
  tiles[9] = r.pf > 0 ? { c: "b", i: "🌾", s: "EPF", kind: "pf" } : { c: "l", i: "·", kind: "plot" };
  tiles[19] = { c: dmg.has("market") ? "d" : "b", i: dmg.has("market") ? "🏚️" : "🏪", s: "MARKET", kind: "market", dmg: dmg.has("market") };
  tiles[3] = { c: dmg.has("wall") ? "d" : "b", i: dmg.has("wall") ? "🧱" : "🛡️", s: "WALL", kind: "wall", dmg: dmg.has("wall") };
  const build = ["🏠", "🌲", "🏠", "⛲", "🌲", "🏠", "🏯", "🌳", "🏠", "🗼"];
  const kinds = { "🏠": "house", "🌲": "tree", "⛲": "fountain", "🏯": "temple", "🌳": "grove", "🗼": "watch" };
  const free = [10, 4, 18, 2, 14, 17, 5, 1, 21];
  const nb = Math.min(free.length, Math.floor(totalStars / 2));
  for (let n = 0; n < nb; n++) if (tiles[free[n]].c === "l") tiles[free[n]] = { c: "b", i: build[n], kind: kinds[build[n]], n };
  return { tiles, dmg, built: nb };
}

let phoneLayout = window.innerWidth < 600;
function kingdomScene(k, r, qs, totalStars, level) {
  const { tiles, dmg } = kingdomState(k, r, qs, totalStars);
  const stage = castleStage(level), weak = dmg.has("wall");
  const cols = 8, rows = 3, W = ISO.w, H = ISO.h; /* same 24-tile state on every screen; phones pan it */
  const mx = 96, top = 124;
  const ox = mx + rows * W / 2, oy = top;
  const iso = (c, rr) => [ox + (c - rr) * W / 2, oy + (c + rr) * H / 2];
  const VW = (cols + rows) * W / 2 + mx * 2, VH = oy + (cols + rows) * H / 2 + 78;
  const T = iso(0, 0), R = iso(cols, 0), B = iso(cols, rows), L = iso(0, rows);
  const rand = rng(7 + cols);
  const KX = iso(3.5, 1.5)[0] / VW;
  let s = `<svg class="map" data-kx="${KX.toFixed(3)}" viewBox="0 0 ${VW} ${VH}" role="img" aria-labelledby="kTitle kDesc">
  <title id="kTitle">Your kingdom in ${mName(k)}</title>
  <desc id="kDesc">${esc(kingdomDesc(tiles, stage))}</desc>
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fd0d8"/><stop offset=".55" stop-color="#d8ecd0"/><stop offset="1" stop-color="#7fae6a"/></linearGradient>
    <linearGradient id="mt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c8f9a"/><stop offset="1" stop-color="#3f5a4a"/></linearGradient>
    <linearGradient id="water" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5ec4e8"/><stop offset="1" stop-color="#2a7fb8"/></linearGradient>
    <linearGradient id="grass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#78b84e"/><stop offset="1" stop-color="#4f9a3a"/></linearGradient>
    <linearGradient id="scorch" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6b3a2a"/><stop offset="1" stop-color="#3a1a14"/></linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2b8"/><stop offset=".5" stop-color="#e8bd55"/><stop offset="1" stop-color="#a87420"/></linearGradient>
    <radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6d0" stop-opacity=".9"/><stop offset="1" stop-color="#fff6d0" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${VW}" height="${VH}" fill="url(#sky)"/>
  <circle cx="${VW * .82}" cy="40" r="90" fill="url(#sun)"/>`;
  /* distant mountains + locked regions */
  const mts = []; for (let i = 0; i < 9; i++) { const x = i * VW / 8 - 40 + rand() * 40, h = 70 + rand() * 70; mts.push(`<polygon points="${PT([[x - 90, top + 30], [x, top + 30 - h], [x + 90, top + 30]])}" fill="url(#mt)"/><polygon points="${PT([[x - 22, top + 30 - h + 26], [x, top + 30 - h], [x + 22, top + 30 - h + 26], [x + 6, top + 30 - h + 20], [x - 4, top + 30 - h + 28]])}" fill="#f2f6f8"/>`); }
  s += mts.join("");
  s += `<path d="M0 ${top + 34} Q ${VW * .25} ${top + 4} ${VW * .5} ${top + 30} T ${VW} ${top + 20} V ${VH} H 0 Z" fill="#5d9a48"/>`;
  /* hostile border glow behind the right side */
  s += `<path d="M${VW * .72} ${top + 30} Q ${VW * .9} ${top - 10} ${VW} ${top + 10} V ${VH * .7} Q ${VW * .86} ${VH * .55} ${VW * .72} ${top + 30}Z" fill="#7a2418" opacity=".35"/>`;
  /* regions labels in the far land */
  const lvlNow = level;
  const spots = phoneLayout ? [[VW * .2, top - 52], [VW * .52, top - 96], [VW * .8, top - 52]] : [[VW * .17, top - 46], [VW * .5, top - 92], [VW * .82, top - 50]];
  REGIONS.slice(1).forEach((rg, i) => { const [x, y] = spots[i], open = lvlNow >= rg.lv;
    const txt = `${open ? "🏳️" : "🔒"} ${rg.name} · Lv ${rg.lv}`, fs = 12.5, wd = txt.length * fs * .58 + 26;
    s += `<g><rect x="${x - wd / 2}" y="${y - 13}" width="${wd}" height="25" rx="12.5" fill="${open ? "#1f6b46e8" : "#0b1d14d9"}" stroke="${open ? "#8fe0b0" : "#d9a93f"}" stroke-width="1.2"/>
    <text x="${x}" y="${y + 4.5}" text-anchor="middle" font-family="Inter,system-ui,sans-serif" font-weight="800" font-size="${fs}" fill="#fff2cc">${esc(txt)}</text></g>`; });
  /* river + waterfall + bridge */
  const rv = `M -20 ${L[1] - 40} C ${L[0] + 10} ${L[1] - 10}, ${L[0] - 20} ${L[1] + 60}, ${L[0] + 60} ${L[1] + 66} S ${B[0] - 40} ${B[1] + 60}, ${B[0] + 30} ${B[1] + 52} S ${R[0] + 30} ${VH - 10}, ${VW + 20} ${VH - 6}`;
  s += `<path d="${rv}" stroke="#2a6a8a" stroke-width="40" fill="none" stroke-linecap="round"/><path d="${rv}" stroke="url(#water)" stroke-width="32" fill="none" stroke-linecap="round"/>
    <path class="flow" d="${rv}" stroke="#d8f4ff" stroke-width="2" stroke-dasharray="8 16" fill="none" opacity=".7"/>`;
  /* ground slab */
  const dz = 26;
  s += `<polygon points="${PT([L, B, [B[0], B[1] + dz], [L[0], L[1] + dz]])}" fill="#7a5a34"/><polygon points="${PT([B, R, [R[0], R[1] + dz], [B[0], B[1] + dz]])}" fill="#5a4024"/>`;
  s += `<polygon points="${PT([L, B, [B[0], B[1] + 6], [L[0], L[1] + 6]])}" fill="#8f9e6a"/>`;
  /* waterfall from the slab's left corner into the river */
  s += `<rect x="${L[0] + 8}" y="${L[1] + 2}" width="22" height="${dz + 34}" fill="#7cc8e8" opacity=".9"/><path class="fall" d="M${L[0] + 13} ${L[1] + 2}v${dz + 34}M${L[0] + 19} ${L[1] + 2}v${dz + 34}M${L[0] + 25} ${L[1] + 2}v${dz + 34}" stroke="#ecfbff" stroke-width="2" stroke-dasharray="6 9"/>
    <ellipse cx="${L[0] + 19}" cy="${L[1] + dz + 38}" rx="22" ry="7" fill="#e8f8ff" opacity=".7"/>`;
  /* forest outside the walls (deterministic) */
  for (let i = 0; i < (phoneLayout ? 10 : 18); i++) { const x = rand() * VW, y = top + 40 + rand() * 50; s += treeS(x, y, .8 + rand() * .5, rand() > .4); }
  /* board tiles */
  const order = [...tiles.keys()].map(i => ({ i, c: i % cols, r: Math.floor(i / cols) })).sort((a, b) => (a.c + a.r) - (b.c + b.r) || a.c - b.c);
  let ground = "", sprites = "", labels = "";
  order.forEach(({ i, c, r: rr }) => {
    const t = tiles[i]; if (!t) return;
    const p0 = iso(c, rr), p1 = iso(c + 1, rr), p2 = iso(c + 1, rr + 1), p3 = iso(c, rr + 1), [cx, cy] = iso(c + .5, rr + .5);
    const fill = t.c === "e" ? "url(#scorch)" : t.c === "w" ? "#5f9fc8" : t.c === "d" ? "#8a6a3a" : t.c === "l" ? "#6e9a48" : "url(#grass)";
    ground += `<polygon points="${PT([p0, p1, p2, p3])}" fill="${fill}" stroke="#00000030" stroke-width="1"><title>${esc(tileTitle(t))}</title></polygon>`;
    sprites += `<g>${sprite(t, cx, cy, stage, weak)}<title>${esc(tileTitle(t))}</title></g>`;
    if (t.s && t.kind !== "plot") {
      const fs = phoneLayout ? 15 : 11, wdt = Math.max(46, t.s.length * fs * .68 + 14), ly = cy + (t.kind === "keep" ? -10 : phoneLayout ? 22 : 18); /* the sign of the keep hangs over its gate, so the treasury in front stays in sight */
      const bg = t.c === "e" ? "#5a1411" : t.c === "w" ? "#163f6a" : t.c === "d" ? "#6a3a10" : t.c === "c" ? "#3a2506" : "#0b1d14";
      labels += `<g><rect x="${cx - wdt / 2}" y="${ly - fs}" width="${wdt}" height="${fs + 6}" rx="4" fill="${bg}" opacity=".92" stroke="#d9a93f" stroke-width=".8"/><text x="${cx}" y="${ly + 1}" text-anchor="middle" font-family="Inter,sans-serif" font-weight="800" font-size="${fs}" fill="#fff2cc">${esc(t.s)}</text></g>`;
    }
  });
  /* back walls (behind tiles) */
  const wallBand = (a, b, h) => `<polygon points="${PT([a, b, [b[0], b[1] - h], [a[0], a[1] - h]])}" fill="#a99773"/><polyline points="${PT([[a[0], a[1] - h], [b[0], b[1] - h]])}" stroke="#d3c6a6" stroke-width="3" stroke-dasharray="6 4" fill="none"/>`;
  s += wallBand(L, T, 14) + wallBand(T, R, 14);
  s += ground + sprites;
  /* front walls (low) + gate + corner towers */
  s += wallBand(L, B, 8) + wallBand(B, R, 8);
  [T, L, R, B].forEach(p => { s += tower(p[0], p[1] + 2, .2, 30, 16, BLUE); });
  const G = iso(cols / 2, rows); s += box(G[0], G[1] + 4, .3, 20, STONE) + `<path d="M${G[0] - 7} ${G[1] + 14}v-10a7 7 0 0114 0v10z" fill="#3a2a14"/>` + flag(G[0] + 10, G[1] - 14, 18, "#2f5fae");
  /* bridge across the river at the gate */
  s += `<path d="M${G[0] - 18} ${G[1] + 50} q18 -16 36 0" stroke="#bfae8b" stroke-width="10" fill="none"/><path d="M${G[0] - 18} ${G[1] + 46} q18 -16 36 0" stroke="#d9cdb4" stroke-width="3" fill="none"/>`;
  s += labels;
  /* birds */
  s += `<g class="birds" opacity=".7"><path d="M0 60q5-5 10 0q5-5 10 0" stroke="#2a2a2a" stroke-width="1.6" fill="none"/><path d="M26 50q4-4 8 0q4-4 8 0" stroke="#2a2a2a" stroke-width="1.4" fill="none"/></g>`;
  s += `</svg>`;
  return s;
}
function tileTitle(t) {
  switch (t.kind) {
    case "keep": return "Royal keep: grows with your level";
    case "vault": return t.dmg ? "Vault damaged: leftover below the vault target" : "Royal vault: leftover gold";
    case "farm": return t.dmg ? "SIP farm damaged: no SIPs this month" : "SIP farm: SIP investments growing";
    case "treasury": return t.stage ? "Royal Treasury: gold, silver and everything else you own" : "Royal Treasury: empty until you add what you own";
    case "pf": return "EPF reserve: what went into your EPF this month";
    case "market": return t.dmg ? "Market damaged: daily spending over the limit" : "Market: daily spending within the limit";
    case "wall": return t.dmg ? "Wall breached: an EMI was missed" : "Walls hold: every EMI paid";
    case "enemy": return `Enemy camp: ${t.emi.label} · ${inr(t.emi.amt)}/month until ${mShort(t.emi.end)}`;
    case "captured": return `Captured land: ${t.emi.label} paid off`;
    case "plot": return "Empty plot: a building appears for every 2★";
    default: return "Kingdom building earned with stars";
  }
}
function kingdomDesc(tiles, stage) {
  const n = k => tiles.filter(t => t.kind === k).length;
  const dmg = tiles.filter(t => t.dmg).map(t => t.s.toLowerCase());
  return `${STAGE_NAMES[stage]} at the centre. ${n("enemy")} enemy camps, ${n("captured")} captured lands, ${tiles.filter(t => ["house", "tree", "grove", "fountain", "temple", "watch"].includes(t.kind)).length} buildings, ${n("plot")} empty plots.` + (dmg.length ? ` Damaged: ${dmg.join(", ")}.` : " Nothing damaged.");
}

/* =====================================================================
   6. THE PANELS
   ===================================================================== */
const EMO = { Food: "🍲", Groceries: "🛒", Transport: "🚕", Fuel: "⛽", Shopping: "🛍️", Health: "💊", Fun: "🎬", Other: "🪙", Travel: "✈️", Home: "🏠", Education: "📚", Gifts: "🎁", Pets: "🐾" };
const catIcon = c => (Object.hasOwn(EMO, c) ? EMO[c] : "🏷️");
const stars3 = n => `${"★".repeat(n)}<span class="off">${"★".repeat(3 - n)}</span>`;
const ribbon = (title, ic, tag, green) => `<div class="ribbon"><h2 class="${green ? "green" : ""}">${icon(ic)}${title}</h2>${tag ? `<span class="tag">${tag}</span>` : ""}</div>`;
const pct = (a, b) => Math.max(0, Math.min(100, b > 0 ? a / b * 100 : 0));
const btn = (act, label, arg, cls) => `<button class="btn ${cls || "sm"}" data-act="${act}"${arg === undefined || arg === "" ? "" : ` data-arg="${esc(arg)}"`}>${label}</button>`;
const progress = (label, value, cls, min) => `<div class="track" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(value)}"><div class="fill ${cls || ""}" data-w="${Math.max(min || 0, value)}"></div></div>`;

/* ---------- the line that says how new the numbers are ---------- */
function clock(ms) {
  const d = new Date(ms), day = iso(d); if (isNaN(d)) return "";
  return (day === dayHere() ? "" : dShort(day) + ", ") + d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}
function syncHtml() {
  const chip = (cls, text) => `<span class="chip ${cls}"><i></i><span>${text}</span></span>`;
  if (NET.state === "busy") return chip("busy", "Getting the newest numbers…");
  if (Store.kind === "device" && NET.state !== "bad") return chip("ok", "Saved on this device");
  return (NET.state === "bad" ? chip("bad", esc(NET.msg)) : chip("ok", `Up to date, ${clock(S.checkedAt)}`)) +
    `<span class="links"><button class="link" data-act="refresh">${NET.state === "bad" ? "Try again" : "Refresh"}</button></span>`;
}

/* ---------- notices: only what needs you, four at most ---------- */
const hidden = new Set();
const isHidden = id => hidden.has(id) || memo.get("hide-" + id) === "1";
function notices() {
  if (!Object.keys(S.months).length) return []; /* the empty kingdom says itself what to do */
  const st = S.st, now = todayKey(), m = S.months[now], out = [], add = (id, ic, title, text, go, stay) => { if (stay || !isHidden(id)) out.push({ id, ic, title, text, go, stay }); };
  if (S.cfg.sample) add("sample", "🏰", "These are sample entries", "An invented household, so you can look around. Reset to zero when you want to begin with your own numbers.", btn("reset", "Reset to zero", "", "sm gold"), true);
  const safe = Store.safety(), news = safe.news || [], saved = S.cfg.saved || memo.get("backup") || "";
  (safe.asking || []).filter(x => !x.code).forEach(x => out.push({ id: "ask-" + x.id, ic: "🛡️", title: x.pin ? `${x.name} asks for a new PIN` : `${x.name} wants to come in`, text: "Is that you? If not, throw it out.", go: btn("ask", "Look", x.id, "sm gold"), stay: true }));
  if (news.length) out.push({ id: "news", ic: "🔔", title: news.length === 1 ? happened(news[0].what) : `${news.length} things happened with your login`, text: news.slice(-3).reverse().map(x => `${news.length > 1 ? happened(x.what) + ": " : ""}${x.device ? x.device + ", " : ""}${clock(new Date(x.at).getTime())}`).join(" · "), go: btn("seen", "OK"), stay: true });
  if (!m || (!m.started && !m.c.inc)) add("start-" + now, "🚩", `Start ${mName(now)}`, "Add your salary and fixed bills to see this month's stars.", btn("start", `Start ${mName(now)}`, now, "sm gold"));
  const due = dueDays(st, 5), when = d => (d === st.today ? "today" : d === addDays(st.today, 1) ? "tomorrow" : `on ${dLong(d)}`);
  if (due.length) add(`due-${due[0].d}-${due.length}`, "⏰", `${plural(due.length, "payment")} due soon`, due.slice(0, 4).map(x => `${x.n} ${when(x.d)}${x.a ? ` (${inr(x.a)})` : ""}`).join(" · "), btn("go", "Show", "secBills"));
  const past = mKey(mIdx(now) - 1);
  if (+st.today.slice(8) <= 10 && S.months[past] && S.months[past].c.inc > 0) add("report-" + past, "📜", `${mName(past)}'s report card is ready`, `${S.months[past].c.stars} of 3 stars. See what got better and what did not.`, btn("report", "Open it", past));
  if (st.hints.length) add("hints", "⚔️", `${plural(st.hints.length, "EMI")} not in Settings yet`, `${st.hints.map(h => h.name).slice(0, 4).join(", ")}: add the last month and they become armies you can defeat.`, btn("settings", "Add them", "emis"));
  else if (!S.cfg.emis.length) add("setup", "⚙️", "Set up your kingdom", "Add your EMIs, savings goals and daily limit in Settings. You only do this once.", btn("settings", "Open Settings", "emis"));
  if (OLD) add("old-database", "🧱", "Your database needs the newest version", "Paste setup.sql into the SQL Editor of Supabase once more and press Run. Your numbers, your login and your PIN stay.", "");
  else if (!Store.safe()) add("old-safety", "🧱", "Your database can do more", "Paste the newest setup.sql into the SQL Editor of Supabase once more and press Run. Then you get messages, a second key, a diary and earlier days. Your numbers stay.", "");
  if (!OLD && KIND === "4") add("long-pin", "🔒", "Make your PIN longer", "Yours has 4 digits. 6 digits are a hundred times harder to guess, and a password is harder still.", btn("pin", "Change it", "", "sm gold"));
  if (safe.app === false) add("app2", "🗝️", "Set up your second key", "A code from an app on your phone. A stolen password alone then opens nothing.", btn("secondkey", "Set up", "", "sm gold"));
  if (safe.phone === false && Store.canPhone() && /iPhone|iPad|Android/.test(navigator.userAgent)) add("phone", "🔔", "Get a message when somebody tries to come in", "Free, and only about your login. Never an amount.", btn("safety", "Turn on", "locks"));
  if (!S.cfg.sample && keys().length && (!saved || saved < addDays(st.today, -30))) add("backup-" + now, "💾", saved ? "Time for a new backup file" : "Save a backup", saved ? `The last one is from ${dLong(saved)}.` : Store.kind === "device" ? "Your numbers are only on this device. A backup brings them back if it breaks or gets lost." : "One locked file outside the app, for the worst case.", btn("backup", "Save it", "", "sm gold"));
  if (Store.hasCode && !S.cfg.sample && !Store.hasCode()) add("code", "🗝️", "Get your rescue code", "If you ever forget your PIN, only this code opens your kingdom again.", btn("rescue", "Show it", "", "sm gold"));
  return out.slice(0, 4);
}
const adviceHtml = () => notices().map(n => `<div class="it"><span class="ic" aria-hidden="true">${n.ic}</span><div class="tx"><b>${esc(n.title)}</b><small>${esc(n.text)}</small></div><div class="go">${n.go}</div>${n.stay ? "<span></span>" : `<button class="nox" data-act="hide" data-arg="${esc(n.id)}" aria-label="Hide this: ${esc(n.title)}">✕</button>`}</div>`).join("");

/* ---------- world map ---------- */
function worldMap(ks, k) {
  const now = todayKey(), end = Math.max(mIdx(ks[ks.length - 1]), mIdx(now)), out = [];
  const start = x => `<button class="node next" data-act="start" data-arg="${x}" aria-label="Start ${mLong(x)}"><span class="sh"></span><span class="in"><span class="m">${MN[+x.slice(5) - 1].toUpperCase()}</span><span class="s" style="color:var(--gold-300);font-size:20px">＋</span><span class="p">start</span></span></button>`;
  for (let i = mIdx(ks[0]); i <= end; i++) {
    const x = mKey(i), m = S.months[x];
    if (!m) { if (i > mIdx(now) - 12) out.push(start(x)); continue; }
    const c = m.c, wait = !m.started && !c.inc, note = wait ? "not started" : `${Math.round(c.pct)}%${x === now ? " so far" : ""}`;
    out.push(`<button class="node ${x === k ? "sel" : ""} ${x < now ? "done" : ""}" data-act="month" data-arg="${x}" aria-label="${mLong(x)}: ${wait ? "not started" : `${c.stars} stars, ${Math.round(c.pct)}% saved`}"${x === k ? ' aria-current="true"' : ""}><span class="sh"></span><span class="in"><span class="m">${MN[+x.slice(5) - 1].toUpperCase()}</span><span class="s">${stars3(c.stars)}</span><span class="p">${note}</span></span></button>`);
  }
  if (mIdx(ks[ks.length - 1]) <= mIdx(now)) out.push(start(mKey(end + 1)));
  return `<div class="pathwrap"><div class="path">${out.join("")}</div></div>`;
}

/* ---------- the amounts you typed one by one ---------- */
/* The tiles of the form "Add an amount": id, icon, words on the tile, words in the list. "epf" is an investment that stays out of the SIP farms. */
const KINDS = [
  ["daily", "💸", "Expense"], ["invest", "📈", "Investment"], ["epf", "🏛️", "EPF", "Investment"],
  ["income", "💰", "Income"], ["emi", "⚔️", "EMI"], ["card", "💳", "Card bill"],
  ["bill", "🧾", "Bill or support"], ["oneoff", "🎒", "One-off"], ["bonus", "🎁", "Extra money in"], ["carry", "↪️", "Carried over"]
];
const kindOf = e => KINDS.find(x => x[0] === (e.t === "invest" && isPf_(e.n) ? "epf" : e.t));
const MONEY_IN = ["income", "bonus", "carry"];
const FILTERS = [["all", "All", () => true], ["out", "Spent", e => !MONEY_IN.includes(e.t) && e.t !== "invest"], ["invest", "Invested", e => e.t === "invest"], ["in", "Money in", e => MONEY_IN.includes(e.t)]];
const shows = e => (!UI.cat || (e.t === "daily" && sameName_(e.c, UI.cat))) && FILTERS.find(f => f[0] === UI.filter)[2](e);
/* The lines or items of a month that an entry belongs to, found the same way as in the counting rules */
function partOf(items, e) {
  const key = x => core_(x.e || x.label || x.c || x.n), id = key(e), same = items.filter(i => i.t === e.t), hit = same.find(i => key(i) === id) || same.find(i => core_(i.n) === id);
  return hit ? same.filter(i => key(i) === key(hit)) : [];
}
const VIA_WORD = { upi: "UPI", cash: "Cash", card: "Card" };
function entryLine(k, e) {
  const kind = kindOf(e), name = e.n || e.c, item = partOf(S.months[k].items, e)[0], emi = e.e && S.cfg.emis.find(x => x.id === e.e), plus = MONEY_IN.includes(e.t);
  const what = [kind[3] || kind[2], e.c, VIA_WORD[e.via]].filter(x => x && x !== name).join(" · "), tail = onCard_(e) ? "on the card" : e.top ? "on top" : e.part ? "part payment" : item && item.line && item.own !== undefined ? "counted once" : "";
  return `<button class="pay ${plus ? "in" : ""}" data-act="entry" data-arg="${esc(e.id)}"><span class="pi" aria-hidden="true">${e.c ? catIcon(e.c) : emi ? emo(emi) : kind[1]}</span>` +
    `<span><span class="pn">${esc(name)}</span><span class="ps">${esc(what)}</span></span><span class="pa">${plus && e.a > 0 ? "+" : ""}${inr2(e.a)}${tail ? `<small>${tail}</small>` : ""}</span></button>`;
}
function entryPanel(k) {
  const list = entriesOf(k).slice().reverse(), head = ribbon("Entries", "purse", list.length ? `${list.length.toLocaleString("en-IN")} in ${mName(k)}` : mName(k)) + `<div class="tools">${btn("find", "🔎 Search all entries")}</div>`;
  if (!list.length) return head + `<div class="empty">Nothing added in ${mName(k)} yet. Type an amount when you spend, invest or earn, and it is listed here.<br>${btn("add", "Add an amount")}</div>`;
  const hits = list.filter(shows), all = UI.all || hits.length <= 13, part = all ? hits : hits.slice(0, 10), days = [];
  part.forEach(e => { const d = days[days.length - 1]; if (d && d.d === e.d) d.list.push(e); else days.push({ d: e.d, list: [e] }); });
  const chip = (id, label, n) => `<button class="fchip" data-act="filter" data-arg="${id}" aria-pressed="${UI.filter === id}">${label}${id === "all" ? "" : ` <i>${n}</i>`}</button>`;
  return `${head}
    <div class="chips" id="payChips" role="group" aria-label="Show">${UI.cat ? `<button class="fchip" data-act="cat" data-arg="" aria-pressed="true" aria-label="Stop showing only ${esc(UI.cat)}">${catIcon(UI.cat)} ${esc(UI.cat)} ✕</button>` : ""}${FILTERS.map(f => { const n = list.filter(f[2]).length; return n || f[0] === UI.filter ? chip(f[0], f[1], n) : ""; }).join("")}</div>
    ${days.map(d => { const out = total(list.filter(e => e.d === d.d && FILTERS[1][2](e)), e => e.a); return `<div class="day"><span>${dLong(d.d)}${d.d === S.st.today ? " · today" : ""}</span>${out > 0 ? `<b>${inr(out)}</b>` : ""}</div>${d.list.map(e => entryLine(k, e)).join("")}`; }).join("") || `<p class="empty">Nothing here.</p>`}
    ${all ? "" : `<button class="btn ghost more" data-act="more" data-arg="all">Show all ${hits.length}</button>`}`;
}
/* Everyday spending: the kinds you added one by one, and the daily lines of the month itself */
function kindPanel(k) {
  const list = kindsOf(S.st, k), part = UI.kinds || list.length <= 8 ? list : list.slice(0, 7), sum = total(list, x => x.a), card = total(list, x => x.card), big = Math.max(1, ...list.map(x => x.a));
  const row = i => {
    const over = i.limit && i.a > i.limit, right = i.limit ? `${inr(i.a)} <small>of ${inr(i.limit)}</small>` : inr(i.a), note = [i.k ? plural(i.k, "entry", "entries") : i.a ? "typed as one line" : "nothing yet", i.card ? `${inr(i.card)} on the card` : "", over ? `${inr(i.a - i.limit)} over` : ""].filter(Boolean).join(" · ");
    const inside = `<span class="kt"><span>${catIcon(i.n)} ${esc(i.n)} <small${over ? ' class="over"' : ""}>${note}</small></span><b>${right}</b></span><span class="kbar${over ? " over" : i.limit ? " lim" : ""}" aria-hidden="true"><i style="width:${(i.limit ? pct(i.a, i.limit) : i.a / big * 100).toFixed(2)}%"></i></span>`;
    return i.k ? `<button class="kind" data-act="cat" data-arg="${esc(i.n)}" aria-pressed="${!!UI.cat && sameName_(UI.cat, i.n)}">${inside}<span class="sr">Shows these entries.</span></button>` : `<div class="kind">${inside}</div>`;
  };
  return `${ribbon("Spending by Kind", "coins", sum ? inr(sum) : "", true)}
    ${part.map(row).join("") || `<p class="empty">No everyday spending in ${mName(k)} yet. Pick a kind such as Food or Fuel when you add an expense, and you see here where it goes.</p>`}
    ${card ? `<p class="note" style="margin:8px 0 0">${inr(card)} of this is on a card. It counts in the month in which you pay the card bill.</p>` : ""}
    ${part.length < list.length ? `<button class="btn ghost more" data-act="more" data-arg="kinds">Show all ${list.length} kinds</button>` : ""}
    <div class="tools">${btn("settings", S.cfg.limits.length ? "Change limits" : "Set a limit for a kind", "limits")}</div>`;
}

/* ---------- charts ---------- */
function trendChart(ks, k, th) {
  const at = ks.indexOf(k), from = Math.min(Math.max(0, ks.length - 12), at), list = ks.slice(from, from + 12);
  const max = Math.max(50, th[2] + 10, ...list.map(x => Math.ceil(S.months[x].c.pct / 10) * 10)), few = list.length <= 7;
  return `<div class="chart">
    ${th.slice(1).map((t, i) => `<div class="goal" style="bottom:${t / max * 100}%"><span>${i + 2}★ ${t}%</span></div>`).join("")}
    ${list.map(x => { const c = S.months[x].c, none = !c.inc, say = none ? "no income typed" : `${c.pct.toFixed(1)}% saved`; return `<button class="col ${x === k ? "sel" : ""}" data-act="month" data-arg="${x}" title="${mLong(x)}: ${say}" aria-label="${mLong(x)}: ${say}"><span class="bb ${c.pct < 0 ? "neg" : ""}" data-h="${none ? 0 : Math.max(1.5, c.pct / max * 100)}">${few || x === k || x === list[list.length - 1] ? `<span>${none ? "–" : `${Math.round(c.pct)}%`}</span>` : ""}</span></button>`; }).join("")}
  </div><div class="mlab">${list.map(x => `<span class="${x === k ? "on" : ""}">${list.length > 9 ? MN[+x.slice(5) - 1][0] : MN[+x.slice(5) - 1]}</span>`).join("")}</div>`;
}
const splitParts = r => [["EMIs", r.emi, "#eb6263", "emi"], ["Bills", r.bill, "#338ced", "bill"], ["One-offs", r.oneoff, "#e24d8b", "oneoff"], ["Cards", r.card, "#9887ef", "card"], ["Daily", r.daily, "#e76624", "daily"], ["Invested", r.inv, "#00a888", "invest"], ["Vault", Math.max(0, r.left), "#d28e05"]].filter(p => p[1] > 0);
function splitPanel(k, r) {
  const parts = splitParts(r);
  const came = r.inc + r.bonus + r.carry, all = Math.max(came, total(parts, p => p[1])) || 1;
  const names = t => { const n = S.months[k].items.filter(i => i.t === t && i.a > 0).sort((a, b) => b.a - a.a).map(i => i.n); return n.slice(0, 4).join(", ") + (n.length > 4 ? ` and ${n.length - 4} more` : ""); };
  return `${ribbon(`Where ${mName(k)}'s Money Went`, "coins", `${inr(came)} in${r.bonus ? `, ${inr(r.bonus)} of it extra` : ""}${r.carry ? `, ${inr(r.carry)} carried` : ""}`, true)}
    ${parts.length ? `<div class="jewel" data-jewel="ring"></div><div class="split" aria-hidden="true">${parts.map(p => `<div style="flex:${p[1]};background:${p[2]}" title="${p[0]}: ${inr(p[1])}">${p[1] / all > (p[0].length * 6.4 + 8) / 300 ? p[0] : ""}</div>`).join("")}</div>
    <div class="keys">${parts.map(p => `<span><i style="background:${p[2]}"></i><span>${p[3] ? p[0] : "Left in the vault"}${p[3] ? ` <small>${esc(names(p[3]))}</small>` : ""}</span><b>${inr(p[1])}</b><em>${(p[1] / all * 100).toFixed(1)}%</em></span>`).join("")}</div>` : `<p class="empty">Nothing typed for ${mName(k)} yet.</p>`}
    ${r.left < 0 ? `<p class="note" style="color:var(--danger-400)">Spent ${inr(-r.left)} more than came in.</p>` : ""}`;
}

/* ---------- the Royal Treasury ---------- */
const lakh = n => (veil ? DOTS : Math.abs(n) >= 1e7 ? `${sign(n)}${(Math.abs(n) / 1e7).toFixed(2).replace(/\.?0+$/, "")} Cr` : inrK(n));
function pieceLine(x) {
  const gain = x.put && Math.round(x.now) !== Math.round(x.put) && x.kind !== "fd" ? x.now - x.put : 0, dayOf = x.on ? dShort(x.on) + " " + x.on.slice(0, 4) : "";
  const small = x.kind === "gold" ? [x.grams ? `${x.grams} g` : "", `${x.purity} K`, x.guess ? "what you paid" : ""] : x.kind === "silver" ? [x.grams ? `${x.grams} g` : "", `${x.purity}`, x.guess ? "what you paid" : ""]
    : x.kind === "fd" ? [x.rate ? `${x.rate}%` : "", x.done ? "finished, collect it" : x.end ? `until ${dShort(x.end)} ${x.end.slice(0, 4)}` : ""] : x.kind === "pf" ? [x.more ? `${inr(x.more)} added since ${mName(x.on.slice(0, 7))}` : "", dayOf ? `typed ${dayOf}` : ""] : [dayOf ? `${x.kind === "owe" ? "since" : "typed"} ${dayOf}` : ""];
  return `<button class="piece" data-act="asset" data-arg="${esc(x.id)}"><span class="pi" aria-hidden="true">${ASSETS[x.kind][1]}</span><span><span class="pn">${esc(x.name)}</span><span class="ps">${esc(small.filter(Boolean).join(" · "))}</span></span><span class="pa">${inr(x.now)}${gain ? `<small class="${gain > 0 ? "up" : "down"}">${gain > 0 ? "+" : ""}${inr(gain)}</small>` : ""}</span></button>`;
}
function treasuryPanel() {
  const t = S.st.treasury, pr = S.cfg.prices, metal = t.items.some(x => x.kind === "gold" || x.kind === "silver"), head = ribbon("Royal Treasury", "chest", t.any ? "everything you own" : "", true);
  if (!t.any) return `${head}<div class="empty">Gold, silver, funds, EPF, savings: put in what you own, and see what you are worth.<br><span class="tools" style="justify-content:center">${btn("asset", "＋ Add gold or silver", "new:gold", "sm gold")}${btn("asset", "＋ Something else", "new:funds")}</span></div>`;
  const W = { ...S.cfg.worth, [todayKey()]: Math.round(t.net) }, w = Object.keys(W).filter(k => k <= todayKey()).sort().slice(-12), top = Math.max(1, ...w.map(k => Math.abs(W[k]))), grew = W[w[w.length - 1]] - W[w[0]], all = UI.pieces || t.items.length <= 8;
  const old = metal && (!pr.on || pr.on < addDays(S.st.today, -14)), debts = [t.emis ? ["EMIs still to pay", t.emis] : 0, t.card ? ["On the card this month", t.card] : 0, t.people ? ["Borrowed", t.people] : 0].filter(Boolean);
  return `${head}
    <div class="jewel" data-jewel="vault"></div><div class="worth"><div><small>Net worth</small><b class="${t.net < 0 ? "neg" : ""}">${inr(t.net)}</b></div><div><small>You own</small><b class="own">${inr(t.own)}</b></div><div><small>You owe</small><b class="owe">${inr(t.owe)}</b></div></div>
    <div class="split" aria-hidden="true">${t.kinds.filter(x => x.now > 0).map(x => `<div style="flex:${x.now};background:${HUE[x.kind]}" title="${ASSETS[x.kind][0]}: ${inr(x.now)}">${x.now / t.own > .16 ? ASSETS[x.kind][0].split(/[ ,]/)[0] : ""}</div>`).join("")}</div>
    ${t.kinds.map(x => `<div class="akind"><span><i style="background:${HUE[x.kind]}"></i>${ASSETS[x.kind][0]}</span><b>${inr(x.now)}</b></div>${(all ? x.list : x.list.slice(0, 2)).map(pieceLine).join("")}`).join("")}
    ${debts.length || t.owed.length ? `<div class="akind owe"><span><i style="background:${HUE.owe}"></i>What you owe</span><b>${inr(t.owe)}</b></div>${debts.filter(d => d[0] !== "Borrowed").map(d => `<div class="piece flat"><span class="pi" aria-hidden="true">${d[0][0] === "E" ? "⚔️" : "💳"}</span><span><span class="pn">${d[0]}</span><span class="ps">${d[0][0] === "E" ? "all months that are left, interest included" : "until you pay the card bill"}</span></span><span class="pa">${inr(d[1])}</span></div>`).join("")}${t.owed.map(pieceLine).join("")}` : ""}
    ${all ? "" : `<button class="btn ghost more" data-act="pieces">Show all ${t.items.length}</button>`}
    ${metal ? `<p class="note${old ? " old" : ""}" style="margin:10px 0 0">${pr.gold || pr.silver ? `Your prices${pr.on ? ` of ${dShort(pr.on)}` : ""}: ${[pr.gold ? `gold ${inr(pr.gold)} a gram (24 K)` : "", pr.silver ? `silver ${inr2(pr.silver)} a gram` : ""].filter(Boolean).join(", ")}.${old ? " Type today's price to be exact." : ""}` : "Type today's price per gram to see what your jewellery is worth now."}</p>` : ""}
    ${w.length > 1 ? `<div class="akind"><span>Since ${mName(w[0])}</span><b class="${grew < 0 ? "down" : "up"}">${grew > 0 ? "+" : ""}${inr(grew)}</b></div><div class="wline" role="img" aria-label="Net worth: ${w.map(k => `${mShort(k)} ${inr(W[k])}`).join(", ")}">${w.map(k => `<span title="${mLong(k)}: ${inr(W[k])}"><i class="${W[k] < 0 ? "neg" : ""}" style="height:${Math.max(4, Math.abs(W[k]) / top * 100).toFixed(1)}%"></i><em>${MN[+k.slice(5) - 1]}</em></span>`).join("")}</div>` : ""}
    <div class="tools">${btn("asset", "＋ Add", "new:", "sm gold")}${metal ? btn("prices", "Gold and silver price", "", old ? "sm gold" : "sm") : ""}</div>`;
}
/* neighbours differ for colour-blind eyes too, also when there is no silver between gold and funds */
const HUE = { gold: "#d28e05", silver: "#93a5b1", funds: "#00a888", pf: "#9887ef", bank: "#e76624", fd: "#338ced", owe: "#eb6263" };
/* ---------- your own chests, and the quests of this week ---------- */
function ownChests() {
  return S.cfg.chests.map(c => {
    const open = Math.max(0, c.target - c.saved), left = c.by ? mIdx(c.by) - mIdx(todayKey()) + 1 : 0;
    const note = !open ? "Full. Enjoy it!" : !c.by ? `${inr(open)} to go` : left > 0 ? `${inr(Math.ceil(open / left))} a month until ${mShort(c.by)}` : `${inr(open)} missing, ${mShort(c.by)} is over`;
    return `<button class="chestbtn" data-act="chest" data-arg="${esc(c.id)}" aria-label="Change the chest ${esc(c.name)}">${chestCard(`${c.icon} ${c.name}`, c.saved, c.target, esc(note))}</button>`;
  }).join("");
}
function weekPanel() {
  const w = GAME.week, days = 7 - (new Date(S.st.today + "T00:00:00Z").getUTCDay() + 6) % 7;
  return `<div class="week"><div class="wh"><b>This week</b><span>${days === 1 ? "last day" : `${days} days left`} · +${XP.weekly} XP each</span></div>
    ${w.quests.map(q => `<div class="quest ${q.state}"><div class="qi" aria-hidden="true">${{ ok: "✓", wait: q.i, no: "✕" }[q.state]}</div><div><div class="q"><span class="sr">${{ ok: "Won: ", wait: "Open: ", no: "Lost: " }[q.state]}</span>${esc(hush(q.q))}</div><div class="d">${esc(hush(q.d))}</div></div><div class="rw">${{ ok: "won", wait: "open", no: "next week" }[q.state]}</div></div>`).join("")}
    <div class="streak"><span aria-hidden="true">🔥</span><span><b>${GAME.streak ? `${plural(GAME.streak, "day")} in a row` : "No streak yet"}</b><small>${GAME.streak && !GAME.today ? "Write something down today to keep it." : `Best: ${plural(GAME.best, "day")}. Weekly quests won: ${GAME.won}.`}</small></span></div></div>`;
}
/* ---------- one line is enough: tea 20 ---------- */
function quickHint() {
  const e = oneLine(UI.quick, S.st); if (!UI.quick.trim()) return `Type it in one line: <b>tea 20</b>, <b>petrol 500 card</b>, <b>auto 60 yesterday</b>`;
  if (!e) return "Add the amount, for example <b>tea 20</b>.";
  const kind = KINDS.find(x => x[0] === (e.t === "invest" && isPf_(e.n) ? "epf" : e.t));
  return `<b>${inr2(e.a)}</b> · ${e.t === "daily" ? `${catIcon(e.c)} ${esc(e.c)}` : `${kind[1]} ${esc(kind[2])}`}${e.n ? ` · ${esc(e.n)}` : ""} · ${e.d === S.st.today ? "today" : dLong(e.d)}${e.via ? ` · ${VIA_WORD[e.via]}` : ""}`;
}
const quickBar = () => `<form class="quick" id="quick" novalidate><input data-quick value="${esc(UI.quick)}" placeholder="tea 20" aria-label="Add an amount in one line" autocomplete="off" autocapitalize="none" enterkeyhint="done" maxlength="90"><button class="btn gold" type="submit">Add</button><p id="quickHint" aria-live="polite">${quickHint()}</p></form>`;

/* ---------- people, chests, armies, due days ---------- */
function people(k) {
  const list = S.cfg.allies, items = S.months[k].items;
  if (!list.length) return `<p class="empty">Someone pays you back, or you support someone each month? Add them once and see what is settled.<br>${btn("settings", "Add people", "people")}</p>`;
  return list.map(a => {
    const got = total(items.filter(i => (a.dir === "in" ? ["income", "bonus"] : ["bill", "oneoff"]).includes(i.t) && (sameName_(i.n, a.name) || inName(i.n, a.name))), i => i.a), amt = a.since && k < a.since ? 0 : a.amt, gap = got - amt; /* nobody is short of an amount that was agreed later */
    const mine = activeEmis(k).filter(e => a.dir === "in" && sameName_(e.by, a.name)), emi = total(mine, e => e.amt);
    const right = a.dir === "in" ? (!amt ? inr(got) : gap < 0 ? `${inr(-gap)} short` : gap > 0 ? `+${inr(gap)}` : "settled ✓") : (!amt ? inr(got) : gap < 0 ? `${inr(-gap)} to send` : "sent ✓");
    return `<div class="ally"><span class="ai" aria-hidden="true">${a.dir === "in" ? "🤝" : "💝"}</span><div>${esc(a.name)}<small>${a.dir === "in" ? "sent" : "you sent"} ${inr(got)}${amt ? ` of ${inr(amt)}` : ""}${a.note ? ` · ${esc(a.note)}` : ""}${mine.length ? `<br>${esc(mine.map(e => e.name).join(", "))}: ${inr(emi)}, you pay ${inr(Math.max(0, emi - got))}` : ""}</small></div><b style="color:${amt && gap < 0 ? "var(--warning-500)" : "var(--emerald-300)"}">${right}</b></div>`;
  }).join("");
}
function chestCard(name, have, target, note) {
  const p = pct(have, target), full = target > 0 && p >= 100;
  const lid = full ? `<path d="M10 22c0-12 10-18 27-18s27 6 27 18" fill="#a8702e" stroke="#3a2506" transform="rotate(-18 10 22)"/>` : `<path d="M10 26c0-10 10-16 27-16s27 6 27 16z" fill="#a8702e" stroke="#3a2506"/>`;
  return `<div class="chest ${full ? "full" : ""}"><svg viewBox="0 0 74 58" aria-hidden="true">
    ${full || p > 0 ? `<ellipse cx="37" cy="26" rx="${10 + p / 5}" ry="${4 + p / 25}" fill="#f6d98b" opacity="${(.3 + p / 140).toFixed(2)}"/>` : ""}
    <rect x="10" y="26" width="54" height="28" rx="3" fill="#8a5a24" stroke="#3a2506"/><rect x="10" y="34" width="54" height="4" fill="#5a3a14"/>
    <rect x="16" y="26" width="5" height="28" fill="#c79a45"/><rect x="53" y="26" width="5" height="28" fill="#c79a45"/>${lid}
    <rect x="33" y="24" width="8" height="10" rx="2" fill="#f6d98b" stroke="#3a2506"/></svg>
    <b>${esc(name)}</b><small>${target > 0 ? `${inrK(have)} of ${inrK(target)} · ${Math.round(p)}%` : inrK(have)}</small>${progress(name, p)}
    ${note ? `<small style="margin-top:6px">${note}</small>` : ""}</div>`;
}
function armies(k) {
  const list = S.cfg.emis.filter(e => mIdx(e.start) <= mIdx(k)).sort((a, b) => mIdx(a.end) - mIdx(b.end));
  if (!list.length) return `<p class="empty">No EMIs yet. Add them once, with their last month, and watch each army shrink.<br>${btn("settings", "Add your EMIs", "emis")}</p>`;
  return list.map(e => {
    const left = wavesLeft(e, k), tot = Math.max(wavesTotal(e), left), won = left === 0 && mIdx(e.end) < mIdx(k), last = mIdx(e.end) === mIdx(k), fresh = mIdx(e.end) + 1 === mIdx(k);
    return `<div class="army ${won ? "won" : ""}"><div class="ic" aria-hidden="true">${won ? "🏳️" : emo(e)}</div><div><div class="n"><span>${esc(e.name)}${won ? `<span class="vict">${fresh ? "JUST CAPTURED" : "CAPTURED"}</span>` : ""}</span> <em>${inr(e.amt)}</em></div>
      <div class="sub"><span>${won ? "paid off · land captured" : last ? "last wave this month" : `${left} of ${tot} waves left`}${!won && e.by ? ` · ${esc(e.by)} pays back` : ""}</span><span>${won ? "ended" : "ends"} ${mShort(e.end)}</span></div>
      ${progress(`${e.name}, part still to pay`, left / tot * 100, won ? "" : "enemy", won ? 0 : 3)}</div></div>`;
  }).join("");
}
function timeline(k) {
  const list = [...S.cfg.emis].sort((a, b) => mIdx(a.end) - mIdx(b.end));
  if (!list.length) return `<p class="empty">When your EMIs are in Settings, this shows the month each one ends and how much money is free again.</p>`;
  let freed = 0;
  return `<ul class="tl">${list.map((e, i) => { freed += e.amt; const past = mIdx(e.end) < mIdx(k); return `<li class="${past ? "past" : ""}"><time>${mShort(e.end)}</time><span>${esc(e.name)} ${past ? "defeated ✓" : "ends"}</span><b>+${inr(e.amt)}${i ? ` → ${inr(freed)}/mo` : ""}</b></li>`; }).join("")}</ul>`;
}
function calendar(k) {
  const [y, mo] = k.split("-").map(Number), first = new Date(y, mo - 1, 1).getDay(), dim = daysIn(k), today = k === todayKey() ? +S.st.today.slice(8) : 0;
  const bill = c => (S.months[k].items.find(i => i.t === "card" && sameName_(i.n, c.n)) || { a: 0 }).a;
  const due = [...activeEmis(k).map(e => ({ n: e.label, d: e.dueDay, i: emo(e), a: e.amt })), ...S.cfg.cards.map(c => ({ n: c.n, d: c.dueDay, i: "💳", a: bill(c) }))], set = due.filter(x => x.d).map(x => ({ ...x, d: Math.min(x.d, dim) })), unset = due.filter(x => !x.d), byDay = {};
  if (!due.length) return `<p class="empty">Add your EMIs and cards with their due days, and this shows what is due when.<br>${btn("settings", "Add due days", "emis")}</p>`;
  set.forEach(x => (byDay[x.d] = byDay[x.d] || []).push(x));
  const cells = ["S", "M", "T", "W", "T", "F", "S"].map(d => `<div class="wd">${d}</div>`).join("") + "<div></div>".repeat(first) +
    Array.from({ length: dim }, (_, i) => { const d = i + 1, h = byDay[d]; return `<div class="d ${h ? "has" : ""} ${d === today ? "today" : ""}"${h ? ` title="${esc(h.map(x => x.n).join(", "))}"` : ""}>${d}${h ? `<i>${h[0].i}</i>` : ""}</div>`; }).join("");
  return `<div class="calwrap"><div class="cal" aria-hidden="true">${cells}</div><div class="duelist parchment">${set.sort((a, b) => a.d - b.d).map(x => `<div><span>${x.i} ${esc(x.n)}${x.a ? `<br>${inr(x.a)}` : ""}</span><b class="num">day ${x.d}</b></div>`).join("") || "<div>No due days set.</div>"}
    ${unset.length ? `<div style="display:block;color:var(--ink-soft)">No due day yet: ${esc(unset.map(x => x.n).join(", "))}.<br><button class="link" style="color:var(--ink);padding:10px 16px 10px 0" data-act="settings" data-arg="${unset.some(x => x.i !== "💳" || activeEmis(k).some(e => e.label === x.n)) ? "emis" : "cards"}">Add a due day</button></div>` : ""}</div></div>`;
}

/* ---------- how a lost quest is won back ---------- */
const recovery = id => ({ wall: "pay every EMI to rebuild the wall", raid: "pay every card bill in full", market: `keep daily spending within ${inr(S.cfg.dailyLimit)} to restore the market`, vault: `keep ${inr(S.cfg.vaultTarget)}+ left to repair the vault`, farm: "invest in any SIP to replant the farm" }[id]);

/* =====================================================================
   7. DRAWING THE SCREEN
   ===================================================================== */
let watch = null;
const NAV = [["secKingdom", "castle", "Kingdom", "Fort"], ["secQuests", "scroll", "Quests"], ["add", "plus", "Add"], ["secPay", "purse", "Entries", "Money"], ["secWorth", "chest", "Treasury"]];
const drawSync = () => { const el = $("#syncRow"); if (el) el.innerHTML = syncHtml(); const d = $("#secTop .burger"); if (d) d.className = `burger ${NET.state}`; };
const drawAdvice = () => { const el = $("#secAdvice"); if (el) { el.innerHTML = adviceHtml(); el.hidden = !el.innerHTML; } if (LAND.on) drawNews(); };
function drawEntries() {
  const back = spot();
  if ($("#secPay")) $("#secPay").innerHTML = entryPanel(S.sel);
  if ($("#secKinds")) $("#secKinds").innerHTML = kindPanel(S.sel);
  back();
}
/* Remembers where you are on the page, so drawing it again never makes it jump. */
function spot() {
  const app = $("#app"), at = $$("[id^=sec]", app).find(s => s.getBoundingClientRect().bottom > 80), id = at && at.id, y = at ? at.getBoundingClientRect().top : 0, moved = window.scrollY > 4;
  const side = [".pathwrap", ".scene .pan", "#payChips"].map(q => { const el = $(q, app); return el ? el.scrollLeft : null; });
  const a = document.activeElement, quick = a && a.dataset.quick !== undefined ? [a.selectionStart, a.selectionEnd] : null, focus = a && app.contains(a) && a.dataset.act ? [a.dataset.act, a.dataset.arg || ""] : null;
  return () => {
    const el = moved && id && document.getElementById(id);
    if (el) window.scrollBy(0, el.getBoundingClientRect().top - y);
    if (S.drawn === S.sel) [".pathwrap", ".scene .pan", "#payChips"].forEach((q, i) => { const x = $(q, app); if (x && side[i] !== null) x.scrollLeft = side[i]; });
    if (quick && !app.inert) { const b = $("[data-quick]", app); if (b) { b.focus({ preventScroll: true }); b.setSelectionRange(...quick); } }
    if (focus && !app.inert) { const b = $$("[data-act]", app).find(x => x.dataset.act === focus[0] && (x.dataset.arg || "") === focus[1]); if (b) b.focus({ preventScroll: true }); }
  };
}
/* The page before any month exists */
function welcome() {
  const now = todayKey(), way = (act, arg, ic, name, text) => `<button type="button" class="way" data-act="${act}" data-arg="${arg}"><span class="wi" aria-hidden="true">${ic}</span><span><b>${name}</b><small>${text}</small></span></button>`;
  return `<section class="panel ornate status" id="secTop"><h2>🏰 My Finance Kingdom</h2>
    <p>Your kingdom is empty. How do you want to fill it?</p><div class="ways">${way("start", now, "✏️", `Start ${mName(now)}`, "Start this month with your salary and bills")}${["excel", "google", "sample"].map(w => way("way", w, ...WAYS[w])).join("")}</div>
    <div class="more">${btn("add", "Add an amount", "", " ")}${btn("way", "I have a backup", "backup", " ")}${btn("settings", "Settings", "", " ")}</div>
    <div class="sync" id="syncRow" role="status" style="justify-content:center">${syncHtml()}</div></section><div class="adv" id="secAdvice" hidden></div>`;
}
/* Everything a month shows, worked out once: used by the page, the kingdom and the signs over its buildings */
function facts(k) {
  const ks = keys(), m = S.months[k], r = m.c, th = S.cfg.thresholds, stars = starsUpTo(k), level = 1 + Math.floor(stars / 3), invested = investedAll(), qs = quests(k), fails = qs.filter(lost), prog = progression(ks, k), state = kingdomState(k, r, qs, stars);
  return { k, ks, m, r, th, stars, level, invested, qs, fails, prog, state, stage: castleStage(level), ach: achievements(ks, k, stars, invested, state.built, prog), nextStar: th.find(t => r.pct < t), hp: r.inc ? pct(r.left, r.inc) : r.left > 0 ? 100 : 0, region: REGIONS.find(g => level < g.lv), title: RANKS.find(x => x[0] > level) };
}
const statBox = (ic, value, label, cls) => `<div class="stat ${cls || ""}"><div class="ic">${icon(ic)}</div><div class="v">${value}</div><div class="l">${label}</div></div>`;
const statRow = f => { const { r, k, invested } = f; return `${statBox("coins", inr(r.inc), `Income · ${MN[+k.slice(5) - 1]}`)}${statBox("purse", inr(r.exp), "Spent")}${statBox("swords", inr(r.emi), "EMIs", "red")}${statBox("gem", inrK(invested), "Invested total", "green")}${S.st.treasury.any ? `<button class="stat worthy" data-act="go" data-arg="secWorth" aria-label="Net worth ${inr(S.st.treasury.net)}, show the treasury"><span class="ic">${icon("chest")}</span><span class="v">${lakh(S.st.treasury.net)}</span><span class="l">Net worth</span></button>` : ""}${r.bonus ? statBox("chest", inr(r.bonus), "Extra money in") : ""}`; };
const regionRow = f => `<div class="regions">${REGIONS.map(g => { const open = f.level >= g.lv; return `<div class="region ${open ? "open" : ""}"><span class="ri">${open ? g.icon : "🔒"}</span><span><b>${esc(g.name)}</b><small>${open ? "Unlocked" : `Opens at Lv ${g.lv} · ${Math.max(0, (g.lv - 1) * 3 - f.stars)}★ to go`}</small></span></div>`; }).join("")}</div>`;
const barRow = f => { const { r, th, hp, nextStar } = f; return `<div class="bars">
        <div class="bar"><span class="lab hpl">${icon("heart")}HP</span>${progress("Money left", hp, "hp")}<span class="val">${inr(r.left)} left</span></div>
        <div class="bar"><span class="lab svl">${icon("shield")}SAVE</span>${progress("Savings toward 3 stars", pct(r.pct, th[2]), "save")}<span class="val">${r.inc ? `${r.pct.toFixed(1)}% · ${nextStar !== undefined ? `${th.indexOf(nextStar) + 1}★ at ${nextStar}%` : "max ★★★"}` : "no income yet"}</span></div>
      </div>`; };
const mainButtons = f => `<button class="btn gold" data-act="add">${icon("plus")}Add an amount</button><button class="btn" data-act="${f.m.started ? "edit" : "start"}" data-arg="${f.k}">${icon("pen")}${f.m.started ? "Edit" : "Start"} ${mName(f.k)}</button><button class="btn" data-act="muse">${icon("chat")}Ask Muse</button><button class="btn" data-act="settings">${icon("gear")}Settings</button><button class="btn" data-act="safety">${icon("shield")}Safety</button><button class="btn" data-act="veil" aria-pressed="${veil}">${icon(veil ? "eyeOff" : "eye")}${veil ? "Show" : "Hide"} amounts</button><button class="btn" data-act="sound" aria-pressed="${sound}">${icon(sound ? "sndOn" : "sndOff")}Sound ${sound ? "on" : "off"}</button>`;
/* one part of the screen: id, look, name for VoiceOver, inside */
const PART = {
  secQuests: f => { const { k, qs, fails } = f, main = qs.filter(q => !q.tip); return ["parchment scroll", "Quest log", `
      ${ribbon(`Quests · ${mName(k)}`, "scroll", `${main.filter(q => q.ok).length} of ${main.length} ${k >= todayKey() ? "on track" : "won"}`)}
      ${qs.map(q => { const st = q.tip ? "tip" : q.ok ? "ok" : q.wait ? "wait" : "no"; return `<div class="quest ${st}"><div class="qi" aria-hidden="true">${{ tip: "!", ok: "✓", wait: "…", no: "✕" }[st]}</div><div><div class="q"><span class="sr">${{ tip: "Bonus quest: ", ok: k >= todayKey() ? "On track: " : "Won: ", wait: "Waiting: ", no: "Lost: " }[st]}</span>${esc(hush(q.q))}</div><div class="d">${esc(hush(q.d))}</div></div><div class="rw">${q.ok || q.tip ? q.win : q.wait ? "waiting" : q.lose}<span class="xp">${q.tip ? "bonus" : q.ok ? `+${XP.quest} XP` : q.wait ? "not yet" : "no XP"}</span></div></div>`; }).join("")}
      ${fails.length ? `<div class="recov"><b>To win it back${k < todayKey() ? "" : " next month"}:</b> ${fails.map(x => esc(recovery(x.id))).join(" · ")}. Past results stay as they are.</div>` : ""}
      ${k === todayKey() ? weekPanel() : ""}`]; },
  secPay: f => ["panel", "Entries", entryPanel(f.k)],
  secKinds: f => ["panel", "Spending by kind", kindPanel(f.k)],
  secTrend: f => ["panel", "Savings trend", `${ribbon("Savings Trend", "chart", "% saved each month", true)}<div class="jewel" data-jewel="towers"></div>${trendChart(f.ks, f.k, f.th)}
      <p class="note" style="margin:12px 0 0">3★ from ${f.th[2]}%, 2★ from ${f.th[1]}%, 1★ from ${f.th[0]}% of regular income. Extra money you keep counts as saved and never raises the bar.</p><div class="tools">${f.r.inc ? btn("report", `${mName(f.k)}'s report card`, f.k) : ""}${btn("year", "Year overview")}</div>`],
  secWorth: () => ["panel ornate", "Royal Treasury", treasuryPanel()],
  secTreasure: f => { const g = S.cfg.goals; return ["panel", "Treasure chests", `${ribbon("Treasure Chests", "chest", "", true)}
      <div class="chests">${chestCard("Emergency Fund", g.emergencySaved, g.emergencyTarget, g.emergencySaved ? "" : `<button class="link" data-act="settings" data-arg="goals">Set what you have saved</button>`)}${chestCard("Investment Milestone", f.invested, g.investTarget, `since ${mLong(f.ks[0])}${g.investBefore ? " and before" : ""}`)}${ownChests()}</div><div class="tools">${btn("chest", "＋ New chest", "new")}</div>`]; },
  secSplit: f => ["panel", "Where the money went", splitPanel(f.k, f.r)],
  secPeople: f => ["panel", "People", `${ribbon("Allies", "allies", "", true)}${people(f.k)}`],
  secArmies: f => ["panel", "EMI armies", `${ribbon("Invading Armies", "swords", S.cfg.emis.length ? `waves left after ${MN[+f.k.slice(5) - 1]}` : "")}${armies(f.k)}`],
  secTimeline: f => ["panel", "When your EMIs end", `${ribbon("Freedom Timeline", "hourglass", S.cfg.emis.length ? "money freed each month" : "", true)}${timeline(f.k)}`],
  secBills: f => ["panel", "Due days", `${ribbon(`Due in ${mName(f.k)}`, "cal")}${calendar(f.k)}${S.cfg.emis.some(e => e.dueDay) || S.cfg.cards.some(c => c.dueDay) ? `<div class="tools">${btn("reminders", "📅 Put into my calendar")}</div>` : ""}`],
  secMap: f => ["panel", "World map", `${ribbon("World Map", "star", "tap a month · stars = share of income kept")}${worldMap(f.ks, f.k)}`],
  secAch: f => { const { ach, level, title, prog, region } = f; return ["panel ornate", "Achievements", `
    ${ribbon("Royal Hall", "trophy", `${ach.filter(a => a.ok).length} of ${ach.length} achievements`)}
    <div class="titlebar"><div class="tb"><small>Current title</small><b>${rankOf(level)}</b></div><div class="tb"><small>Next title</small><b>${title ? title[1] : "Highest rank"}</b><small>${title ? `at level ${title[0]}` : ""}</small></div>
      <div class="tb"><small>Glory XP</small><b class="num">${prog.xp.toLocaleString("en-IN")}</b><small>${plural(prog.cleared, "quest")} won</small></div><div class="tb"><small>Next region</small><b>${region ? esc(region.name) : "All open"}</b><small>${region ? `level ${region.lv}` : ""}</small></div></div>
    <div class="ach">${ach.map(a => `<div class="medal ${a.ok ? "" : "locked"}"><span class="mi" aria-hidden="true">${a.ok ? a.i : "🔒"}</span><span><b>${esc(a.n)}</b><small>${a.ok ? "Earned · " : "Locked · "}${esc(a.d)}</small></span></div>`).join("")}</div>`]; }
};
const part = (id, f) => { const [cls, name, inside] = PART[id](f); return `<section class="${cls}" id="${id}" aria-label="${name}">${inside}</section>`; };

function render() {
  const app = $("#app"), ks = S.st ? keys() : [];
  if (!S.st || S.locked) return;
  if (!ks.length) { S.sel = null; S.drawn = ""; app.innerHTML = welcome(); drawNav(false); if (LAND.on) { landIdle(); landCover(); } return; }
  if (!S.sel || !S.months[S.sel]) S.sel = S.months[todayKey()] ? todayKey() : ks.filter(x => x < todayKey()).pop() || ks[0];
  if (GAME.of !== S.st) GAME = game(S.st);
  if (LAND.on) return drawWorld();
  const back = spot(), k = S.sel, f = facts(k), { r, stars, level, fails, prog } = f, now = k === todayKey(), same = S.drawn === k;
  const ki = ks.indexOf(k), prev = ks[ki - 1], next = ks[ki + 1], broken = fails.filter(q => q.id !== "raid").length;
  const arrow = (x, sign, word) => `<button class="arrow" data-act="month"${x ? ` data-arg="${x}" aria-label="${word} month, ${mName(x)}"` : ` disabled aria-label="No ${word === "Previous" ? "earlier" : "later"} month"`}>${sign}</button>`;
  app.classList.toggle("still", same);

  app.innerHTML = `
  <section class="panel ornate hud" id="secTop">
    <div class="crestwrap"><div class="crest">${crestSvg(level)}</div>${kingSvg()}</div>
    <div class="htitle"><h1>My Finance Kingdom</h1><div class="tagline">YOUR FINANCES · YOUR KINGDOM · YOUR FREEDOM</div>
      <div class="rank">${icon("trophy")}<b>${rankOf(level)}</b><span>· ${prog.xp.toLocaleString("en-IN")} XP</span><span>· ${3 - stars % 3}★ to level ${level + 1}</span></div></div>
    <div class="hmain">
      <div class="monthnav">${arrow(prev, "‹", "Previous")}<span class="mname" aria-live="polite">${mLong(k)}</span>${arrow(next, "›", "Next")}</div>
      <div class="hmeta">World ${ki + 1} · <b>${stars}★</b> collected · ${now ? "this month so far" : k > todayKey() ? "planned" : "result"} <span style="color:var(--gold-300)" role="img" aria-label="${r.stars} of 3 stars">${"★".repeat(r.stars)}${"☆".repeat(3 - r.stars)}</span></div>
      ${barRow(f)}
      <div class="sync" id="syncRow" role="status">${syncHtml()}</div>
    </div>
    <div class="hright">
      <div class="hbtns">${mainButtons(f)}</div>
      <div class="stats">${statRow(f)}</div>
    </div>
  </section>
  <section class="panel qbox" id="secQuick" aria-label="Add in one line">${quickBar()}</section>
  <div class="adv" id="secAdvice"${notices().length ? "" : " hidden"}>${adviceHtml()}</div>

  ${part("secMap", f)}

  <div class="row r-hero">
    <section class="panel ornate scenep" id="secKingdom" aria-label="Your kingdom">
      <div class="ribbon"><h2>${icon("castle")}Your Kingdom</h2>${broken ? `<span class="tag bad">⚠ ${plural(broken, "building")} damaged</span>` : fails.length ? `<span class="tag bad">⚠ a card raid got through</span>` : `<span class="tag">✓ all buildings standing</span>`}</div>
      <div class="scene"><div class="cloud"></div><div class="cloud c2"></div><div class="cloud c3"></div><div class="pan" tabindex="0" aria-label="Kingdom map, scroll sideways to explore">${kingdomScene(k, r, f.qs, stars, level)}</div><span class="panhint">⇆ drag to explore</span></div>
      <div class="legend"><span><i style="background:#d9a93f"></i>Keep: ${STAGE_NAMES[f.stage]} (Lv ${level})</span><span><i style="background:#e0b84c"></i>Vault = money left</span><span><i style="background:#fff2b8"></i>Treasury = everything you own</span><span><i style="background:#e9c24a"></i>Farms = SIPs and EPF</span><span><i style="background:#8a6a3a"></i>Damaged by a lost quest</span><span><i style="background:#a3281e"></i>Enemy camp = EMI</span><span><i style="background:#5f9fc8"></i>Land of a beaten EMI</span><span><i style="background:#6e9a48"></i>Plot: a building every 2★</span></div>
      ${regionRow(f)}${LAND.can ? `<div class="tools">${btn("view", "✨ Show the living 3D kingdom", "world")}</div>` : ""}
    </section>
    ${part("secQuests", f)}
  </div>

  <div class="row r-pay">${part("secPay", f)}${part("secKinds", f)}${part("secTrend", f)}</div>
  <div class="row r-worth">${part("secWorth", f)}${part("secTreasure", f)}</div>
  <div class="row r-fin">${part("secSplit", f)}${part("secPeople", f)}</div>
  <div class="row r-emi">${part("secArmies", f)}${part("secTimeline", f)}${part("secBills", f)}</div>
  ${part("secAch", f)}`;

  drawNav(true); filling(app, same);
  const pan = $(".scene .pan", app), sel = $(".node.sel", app);
  if (pan.scrollWidth > pan.clientWidth) pan.scrollLeft = +$("svg.map", pan).dataset.kx * pan.scrollWidth - pan.clientWidth / 2;
  if (sel) { const w = sel.closest(".pathwrap"); w.scrollLeft = sel.offsetLeft - w.clientWidth / 2 + sel.clientWidth / 2; }
  back();
  S.drawn = k;
  /* the flags and the river rest while you look at something else, which saves battery */
  if (watch) watch.disconnect();
  if (window.IntersectionObserver) { watch = new IntersectionObserver(list => list.forEach(x => x.target.classList.toggle("still", !x.isIntersecting))); watch.observe($(".scene", app)); }
  cheer(k, f.ach);
}
/* bars and columns grow to their size, or are simply there when only a number changed */
function filling(box, now) {
  const fill = () => { $$("[data-w]", box).forEach(el => { el.style.width = el.dataset.w + "%"; }); $$("[data-h]", box).forEach(el => { el.style.height = el.dataset.h + "%"; }); };
  if (now) fill(); else requestAnimationFrame(() => requestAnimationFrame(fill));
}
function drawNav(on) {
  let nav = $("#bnav");
  if (!nav) { nav = document.createElement("nav"); nav.id = "bnav"; nav.className = "bnav"; nav.setAttribute("aria-label", "Sections"); nav.innerHTML = NAV.map(([id, ic, name, own]) => [id, ic, (LAND.on && own) || name]).map(([id, ic, l]) => `<button ${id === "add" ? 'class="plus" data-act="add" aria-label="Add an amount"' : `data-act="go" data-arg="${id}"`}>${icon(ic)}<span>${l}</span></button>`).join(""); document.body.appendChild(nav); }
  nav.hidden = !on;
  if (LAND.on) $$("button", nav).forEach(b => { const id = b.dataset.arg, here = LAND.room ? id && roomOf(id) === LAND.room : id === "secKingdom"; b.classList.toggle("on", !!here); if (here) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
}

/* =====================================================================
   7b. THE LIVING KINGDOM: the whole screen is the fort, the numbers float over it, and the parts of the page are rooms.
   What stands where comes from kingdomState; stage.js moves the camera, world.js draws.
   ===================================================================== */
/* room: title, icon, where the camera goes, and its parts */
const ROOMS = {
  hall: ["Royal Hall", "castle", [["secHall", "Palace"], ["secAch", "Medals"], ["secMap", "Journey"]]],
  quests: ["Quests", "scroll", [["secQuests", "Quests"]]],
  money: ["Money", "purse", [["secPay", "Entries"], ["secKinds", "Kinds"], ["secSplit", "Flow"], ["secTrend", "Savings"], ["secPeople", "People"]]],
  treasury: ["Royal Treasury", "chest", [["secWorth", "Treasury"], ["secTreasure", "Chests"]]],
  war: ["The Siege", "swords", [["secArmies", "Armies"], ["secTimeline", "Freedom"], ["secBills", "Due days"]]],
  news: ["News", "star", [["secNews", "News"]]],
  menu: ["Menu", "gear", [["secMenu", "Menu"]]]
};
const GOES = { secHall: "palace", secAch: "palace", secMap: "home", secQuests: "wall", secPay: "market", secKinds: "market", secSplit: "vault", secTrend: "farm", secPeople: "wall", secWorth: "treasury", secTreasure: "treasury", secArmies: "camps", secTimeline: "camps", secBills: "wall" };
const roomOf = id => Object.keys(ROOMS).find(r => ROOMS[r][2].some(p => p[0] === id)) || "menu";
/* rooms open at the side: on wide screens, and on a phone that lies on its side */
const wide = () => window.innerWidth >= 900 || (window.innerHeight < 480 && window.innerWidth > window.innerHeight);
/* parts that only exist here */
PART.secHall = f => ["panel ornate", "Palace", `<div class="throne"><div class="crest">${crestSvg(f.level)}</div><div><h3>${rankOf(f.level)}</h3><p>Level ${f.level} · ${STAGE_NAMES[f.stage]}</p><p class="note">${3 - f.stars % 3}★ to level ${f.level + 1} · ${f.prog.xp.toLocaleString("en-IN")} XP · ${f.stars}★ collected</p></div></div>
  ${barRow(f)}<div class="stats">${statRow(f)}</div><h3 class="sub2">Lands of the kingdom</h3>${regionRow(f)}`];
PART.secNews = () => ["panel", "News", `<div class="adv">${adviceHtml() || `<p class="empty">Nothing needs you right now. Enjoy the view.</p>`}</div>`];
PART.secMenu = f => { const t = (act, ic, label, arg) => `<button class="tilebtn" data-act="${act}"${arg ? ` data-arg="${arg}"` : ""}>${/^[a-z]/i.test(ic) ? icon(ic) : `<span class="ti" aria-hidden="true">${ic}</span>`}<span>${label}</span></button>`; return ["panel", "Menu", `<div class="sync" id="syncRow" role="status">${syncHtml()}</div><div class="tilegrid">
  ${t(f.m.started ? "edit" : "start", "pen", `${f.m.started ? "Edit" : "Start"} ${mName(f.k)}`, f.k)}${t("settings", "gear", "Settings")}${t("safety", "shield", "Safety")}${t("veil", veil ? "eyeOff" : "eye", `${veil ? "Show" : "Hide"} amounts`)}${t("muse", "chat", "Ask Muse")}${t("find", "🔎", "Search")}${f.r.inc ? t("report", "scroll", "Report card", f.k) : ""}${t("year", "chart", "Year overview")}${t("room", "swords", "Armies", "war")}${t("room", "trophy", "Royal Hall", "hall")}${t("story", "play", "Play my story")}${t("sound", sound ? "sndOn" : "sndOff", `Sound ${sound ? "on" : "off"}`)}${S.cfg.sheet && S.cfg.sheet.kind === "google" ? t("reread", "📄", "Refresh my sheet") : ""}${t("view", "🗒️", "Simple view", "plain")}</div>`]; };

const put = (sel, html) => { const el = typeof sel === "string" ? $(sel) : sel; if (el) redraw(el, html); };
const stars = n => `<span class="st" role="img" aria-label="${n} of 3 stars">${"★".repeat(n)}<span class="off">${"★".repeat(3 - n)}</span></span>`;
/* the ring around the level fills with the stars of this level */
const levelRing = f => `<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="25" class="rb"/><circle cx="28" cy="28" r="25" class="rf" pathLength="100" stroke-dasharray="${(f.stars % 3) / 3 * 100} 100"/></svg><b>${f.level}</b>`;
const hudHtml = f => { const { k, r } = f, open = k >= todayKey(); return `<button class="lvl" data-act="room" data-arg="hall" aria-label="Level ${f.level}, ${rankOf(f.level)}. Open the Royal Hall">${levelRing(f)}</button>
  <button class="when" data-act="room" data-arg="journey" aria-label="${mLong(k)}, ${r.stars} of 3 stars, ${r.inc ? `${r.pct.toFixed(1)}% saved` : "no income yet"}. Choose a month"><span class="mname">${mLong(k)}</span><span class="sub">${stars(r.stars)} ${r.inc ? `${r.pct.toFixed(r.pct % 1 ? 1 : 0)}% saved` : "no income yet"}</span></button>
  <button class="have${r.left < 0 ? " minus" : ""}" data-act="room" data-arg="flow" aria-label="${inr(r.left)} left ${open ? "this month" : `in ${mName(k)}`}. Show where the money went"><b>${inr(r.left)}</b><small> left</small></button>
  <button class="burger ${NET.state}" data-act="room" data-arg="menu" aria-label="Menu">${icon("menu")}</button><span class="hpline" aria-hidden="true"><i style="width:${f.hp.toFixed(1)}%"></i></span>`; };
function drawNews() { const n = notices(), el = $("#news"); if (el) { redraw(el, n.length ? `<button class="newsbtn" data-act="room" data-arg="news"><span class="ic" aria-hidden="true">${n[0].ic}</span><span class="tx">${esc(n[0].title)}</span>${n.length > 1 ? `<i>+${n.length - 1}</i>` : ""}</button>` : ""); el.hidden = !n.length; } if (LAND.room === "news") drawRoom(facts(S.sel), true); }

/* ---------- time travel: slide along the months ---------- */
function timesHtml(f) {
  const { ks, k } = f, i = ks.indexOf(k), n = ks.length; return `<div class="rail" role="slider" tabindex="0" aria-label="Time travel, choose a month" aria-orientation="vertical" aria-valuemin="1" aria-valuemax="${n}" aria-valuenow="${i + 1}" aria-valuetext="${mLong(k)}, ${S.months[k].c.stars} stars">${ks.map((x, j) => `<i class="s${S.months[x].c.stars}${x === k ? " on" : ""}${x > todayKey() ? " fut" : ""}" style="top:${n > 1 ? (j / (n - 1) * 100).toFixed(2) : 100}%"></i>`).join("")}<b class="knob" style="top:${n > 1 ? (i / (n - 1) * 100).toFixed(2) : 100}%"><span>${mShort(k).replace("-", " ")}</span></b></div>${n > 1 ? `<button class="playbtn" data-act="story" aria-label="Play your story from ${mLong(ks[0])}">${icon("play")}</button>` : ""}`;
}
function peek(k) {
  if (!S.months[k] || LAND.peek === k) return; LAND.peek = k; const f = facts(k), ks = f.ks, n = ks.length, top = `${n > 1 ? ks.indexOf(k) / (n - 1) * 100 : 100}%`, knob = $("#times .knob");
  put("#secTop", hudHtml(f)); if (knob) { knob.style.top = top; $("span", knob).innerHTML = `${mShort(k).replace("-", " ")} ${stars(f.r.stars)}`; } $$("#times .rail i").forEach((x, j) => x.classList.toggle("on", ks[j] === k)); drawSigns(f); landShow(f);
}
document.addEventListener("pointerdown", e => {
  const rail = e.target.closest && e.target.closest("#times .rail"); if (!rail || S.locked) return; e.preventDefault(); const ks = keys(), box = $("#times"), at = y => { const b = rail.getBoundingClientRect(); return ks[Math.round(Math.max(0, Math.min(1, (y - b.top) / Math.max(1, b.height))) * (ks.length - 1))]; };
  box.classList.add("slide"); LAND.peek = ""; peek(at(e.clientY)); const move = x => peek(at(x.clientY)), up = () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up); box.classList.remove("slide"); const k = LAND.peek; LAND.peek = ""; if (k && k !== S.sel) ACT.month(k); else render(); };
  document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
});
document.addEventListener("keydown", e => {
  if (!LAND.on || S.locked || $(".ov") || !S.sel) return; const t = e.target, rail = t.closest && t.closest("#times .rail"), typing = t.matches && t.matches("input,textarea,select");
  if (e.key === "Escape") { if (LAND.story) stopStory(); else if (LAND.stage && LAND.stage.film_) LAND.stage.skip(); else if (LAND.room) { e.preventDefault(); closeRoom(); } return; }
  if (rail) { const ks = keys(), i = ks.indexOf(S.sel), to = { ArrowUp: i - 1, ArrowLeft: i - 1, ArrowDown: i + 1, ArrowRight: i + 1, Home: 0, End: ks.length - 1 }[e.key]; if (to !== undefined) { e.preventDefault(); if (ks[to]) ACT.month(ks[to]); } return; }
  if (!typing && !LAND.room && LAND.stage && !e.metaKey && !e.ctrlKey && (t === document.body || t.id === "land") && LAND.stage.key(e.key)) e.preventDefault();
});

/* ---------- the screen ---------- */
function drawWorld() {
  const app = $("#app"), k = S.sel, f = facts(k), same = S.drawn === k; LAND.peek = "";
  if (!$("#room", app)) app.innerHTML = `<section id="secTop" class="glass" aria-label="Your kingdom"></section><div id="news" hidden></div><button id="eye" class="glass" data-act="veil"></button><div id="signs" aria-label="Places in your kingdom"></div><nav id="times" aria-label="Time travel"></nav>
    <section id="secQuick" class="glass" aria-label="Add in one line">${quickBar()}</section><aside id="room" class="glass room" tabindex="-1" hidden></aside><div class="sr" id="kingdomSays"></div>`;
  put("#eye", icon(veil ? "eyeOff" : "eye")); const eye = $("#eye"); eye.setAttribute("aria-label", veil ? "Show amounts" : "Hide amounts"); eye.setAttribute("aria-pressed", String(veil));
  put("#secTop", hudHtml(f)); const held = document.activeElement && document.activeElement.matches("#times .rail"); put("#times", timesHtml(f)); if (held) { const rail = $("#times .rail"); if (rail) rail.focus({ preventScroll: true }); } drawNews(); const q = $("[data-quick]"); if (q && q.value !== UI.quick) q.value = UI.quick; if (q) q.form.classList.toggle("typed", !!UI.quick.trim()); put("#quickHint", quickHint());
  put("#kingdomSays", `Your kingdom in ${mName(k)}: ${esc(kingdomDesc(f.state.tiles, f.stage))}`); drawRoom(f, same); drawSigns(f); drawNav(true); landShow(f); S.drawn = k; if (LAND.stage && !LAND.story) landCover(); cheer(k, f.ach);
}
function drawRoom(f, same) {
  const el = $("#room"); if (!el) return; const name = LAND.room; document.body.classList.toggle("inroom", !!name); if (!name) { el.hidden = true; return; }
  const [title, ic, parts] = ROOMS[name], id = parts.some(p => p[0] === LAND.tab[name]) ? LAND.tab[name] : parts[0][0], fresh = el.dataset.at !== id, body = $(".rbody", el), y = body && !fresh ? body.scrollTop : 0; el.hidden = false; el.setAttribute("aria-label", title);
  const html = `<header class="rhead"><span class="grab" aria-hidden="true"></span><h2>${icon(ic)}${title}</h2><button class="nox" data-act="shut" aria-label="Close ${title}">${icon("close")}</button>${parts.length > 1 ? `<div class="tabs" role="group" aria-label="Parts of ${title}">${parts.map(p => `<button data-act="tab" data-arg="${p[0]}" aria-pressed="${p[0] === id}">${p[1]}</button>`).join("")}</div>` : ""}</header><div class="rbody">${part(id, f)}</div>`;
  if (el.now !== html) { if (window.jewels) window.jewels.leave(); redraw(el, html); } el.dataset.at = id; const b = $(".rbody", el); if (b) b.scrollTop = y; filling(el, same && !fresh); const sel = $(".node.sel", el), on = $(".tabs [aria-pressed=true]", el); if (sel) { const w = sel.closest(".pathwrap"); w.scrollLeft = sel.offsetLeft - w.clientWidth / 2 + sel.clientWidth / 2; } if (on) on.parentNode.scrollLeft = on.offsetLeft - 60;
  landJewel(f, id);
}
function openRoom(name, id) {
  if (!ROOMS[name] || !S.sel) return; const was = LAND.room, from = was && LAND.tab[was]; if (LAND.story) stopStory(); LAND.room = name; if (id) LAND.tab[name] = id; else if (was !== name) delete LAND.tab[name]; const at = LAND.tab[name] || ROOMS[name][2][0][0];
  if (!was) LAND.back = document.activeElement; drawRoom(facts(S.sel), was === name && from === at); drawNav(true); const el = $("#room"); el.classList.remove("away"); if (was !== name) { el.classList.remove("full"); el.focus({ preventScroll: true }); } landCover(); if (GOES[at] && LAND.stage) LAND.stage.fly(GOES[at], was ? 1100 : 1400);
}
function closeRoom(stay) {
  if (!LAND.room) { if (LAND.stage && !stay) LAND.stage.fly("home", 1200); return; } LAND.room = ""; const el = $("#room"), inside = el.contains(document.activeElement); el.classList.add("away"); if (window.jewels) window.jewels.leave(); const end = () => { el.classList.remove("away", "full"); if (!LAND.room) { el.hidden = true; el.now = ""; el.innerHTML = ""; } }; if (calm()) end(); else setTimeout(end, 260);
  document.body.classList.remove("inroom"); drawNav(true); landCover(); if (LAND.stage && !stay) LAND.stage.fly("home", 1300); if (LAND.back && LAND.back.isConnected && inside) LAND.back.focus({ preventScroll: true });
}
/* the keyboard of the iPhone pushes the page up; afterwards it goes back */
document.addEventListener("focusout", () => { if (LAND.on) setTimeout(() => { if (!document.activeElement || !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) window.scrollTo(0, 0); }, 80); });
/* pull the panel up to see more, down to close it */
document.addEventListener("pointerdown", e => {
  const h = e.target.closest && e.target.closest("#room .rhead"); if (!h || e.target.closest("button") || wide()) return; const el = $("#room"), y = e.clientY; let d = 0; el.classList.add("drag"); const move = x => { d = x.clientY - y; el.style.transform = `translateY(${Math.max(-40, d)}px)`; }, up = () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up); el.classList.remove("drag"); el.style.transform = ""; if (d > 90) { if (el.classList.contains("full")) el.classList.remove("full"); else closeRoom(); } else if (d < -40 || Math.abs(d) < 5) el.classList.toggle("full", d < 0 || !el.classList.contains("full")); landCover(); };
  document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
});

/* ---------- signs over the buildings ---------- */
const longest = () => S.cfg.emis.slice().sort((a, b) => wavesTotal(b) - wavesTotal(a) || mIdx(b.end) - mIdx(a.end)).find(e => wavesTotal(e) >= 12);
const active = (e, k) => mIdx(e.start) <= mIdx(k) && mIdx(k) <= mIdx(e.end);
function signList(f) {
  const { k, r, state, level, qs } = f, d = state.dmg, t = S.st.treasury, L = [], add = (name, ic, value, label, cls, i) => L.push({ name, ic, value, label, cls: cls || "", i }), waves = e => { const n = wavesLeft(e, k); return n ? `${n} left` : "last one"; };
  add("vault", "coins", inr(r.left), "Vault", d.has("vault") ? "bad" : qs.some(q => q.id === "vault" && q.ok) ? "good" : ""); add("palace", "castle", `Lv ${level}`, "Palace"); add("treasury", "chest", t.any ? lakh(t.net) : "Empty", "Treasury", t.any && t.net < 0 ? "low" : "");
  S.cfg.emis.forEach((e, n) => { const i = n % 8, on = active(e, k), won = mIdx(e.end) < mIdx(k); if (!on && !won) return; const old = L.findIndex(x => x.name === "camp" && x.i === i); if (old >= 0) { if (!on) return; L.splice(old, 1); } add("camp", on ? emo(e) : "🏳️", on ? waves(e) : "Won", e.name, on ? "foe" : "won", i); });
  add("market", "purse", inr(r.daily), `Market, of ${inr(S.cfg.dailyLimit)}`, d.has("market") ? "bad" : ""); add("farm", "🌾", r.sip > 0 ? inr(r.sip) : d.has("farm") ? "Dry" : "No SIP", "SIP farms", d.has("farm") ? "bad" : r.sip > 0 ? "good" : "");
  const w = longest(); if (w && active(w, k)) add("dragon", "🐉", [...w.name].length > 14 ? [...w.name].slice(0, 13).join("").trim() + "…" : w.name, `The dragon, your longest loan, ${waves(w)}`, "foe"); if (d.has("wall")) add("gate", "🧱", "Breached", "The wall", "bad"); else if (d.has("raid")) add("gate", "🏴", "Raid lost", "The gate", "bad"); if (r.pf > 0) add("granary", "🏛️", inr(r.pf), "EPF");
  for (const [n, id] of [["north", "north"], ["east", "east"], ["coast", "coast"]]) { const g = REGIONS.find(x => x.id === id); add(n, level >= g.lv ? g.icon : "🔒", level >= g.lv ? g.name : `Lv ${g.lv}`, level >= g.lv ? "Open" : `${g.name} opens at level ${g.lv}`, "far"); }
  return L;
}
function drawSigns(f) {
  const box = $("#signs"), L = signList(f), html = L.map(x => `<button class="sign ${x.cls}" data-act="sign" data-arg="${x.name}"${x.i === undefined ? "" : ` data-i="${x.i}"`} aria-label="${esc(x.label)}: ${esc(x.value)}">${/^[a-z]+$/.test(x.ic) ? icon(x.ic) : `<span aria-hidden="true">${x.ic}</span>`}<span class="v">${esc(x.value)}</span></button>`).join("");
  if (box.now !== html) { redraw(box, html); LAND.signs = new Map($$(".sign", box).map((el, n) => [L[n].name + (L[n].i ?? ""), { el, n, w: el.offsetWidth || 70, h: el.offsetHeight || 30 }])); LAND.placed = 0; }
}
/* every picture tells where the places are now; signs that would cover each other step back */
function placeSigns(list) {
  const seen = new Set(), taken = LAND.avoid ? [LAND.avoid] : [], edge = wide() ? 6 : 50; for (const p of list) { const s = LAND.signs.get(p.name + (p.i ?? "")); if (s) { s.x = p.x; s.y = p.y; seen.add(s); } }
  for (const s of LAND.signs.values()) { let show = seen.has(s); if (show) { const l = Math.min(Math.max(s.x - s.w / 2, wide() ? 62 : 6), window.innerWidth - s.w - edge), t = s.y - s.h - 9, box = [l, t, l + s.w, t + s.h]; if (t < LAND.top || t + s.h > LAND.bottom || s.x < -10 || s.x > window.innerWidth + 10 || taken.some(b => box[0] < b[2] + 3 && box[2] > b[0] - 3 && box[1] < b[3] + 2 && box[3] > b[1] - 2)) show = false; else { taken.push(box); s.el.style.transform = `translate3d(${l.toFixed(1)}px,${t.toFixed(1)}px,0)`; s.el.style.setProperty("--stem", `${Math.max(8, Math.min(s.w - 8, s.x - l)).toFixed(0)}px`); } } if (s.on !== show) { s.on = show; s.el.classList.toggle("on", show); s.el.tabIndex = show ? 0 : -1; } }
}
/* what happens when you touch a place */
function landPick(name, i) {
  if (LAND.story) return stopStory(); if (S.locked || !S.sel) return; const to = { palace: ["hall", "secHall"], vault: ["money", "secSplit"], treasury: ["treasury", "secWorth"], market: ["money", "secKinds"], farm: ["treasury", "secTreasure"], granary: ["treasury", "secWorth"], gate: ["war", "secBills"], camp: ["war", "secArmies"], dragon: ["war", "secArmies"], north: ["hall", "secHall"], east: ["hall", "secHall"], coast: ["hall", "secHall"] }[name]; if (!to) return LAND.room ? closeRoom() : undefined; chimeSoft(); openRoom(...to);
  if (!LAND.stage) return; if (name === "camp" && LAND.stage.w.camps[i]) { const c = LAND.stage.w.camps[i]; LAND.stage.fly({ at: [c.x, c.y, c.z + 2.5], az: 18, el: 15, w: 11, h: 8, fov: 42 }, 1400); } else if (name === "dragon") LAND.stage.fly("dragon", 1500); else if (name === "farm" || name === "granary") LAND.stage.fly(name, 1400);
}
const chimeSoft = () => { if (sound) chime(true); };

/* ---------- from the month to the kingdom ---------- */
/* clear sky when the month goes well, clouds when it gets tight, a storm when quests are lost */
function weatherOf(f) { const n = f.fails.length, { r, k } = f; if (n) return [.6, n > 1 ? 1 : .72]; if (!r.inc) return [.25, 0]; return [r.left < 0 ? .9 : r.stars >= 2 ? .05 : r.stars === 1 ? .35 : k >= todayKey() ? .55 : .75, 0]; }
const hourNow = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
function landState(f) {
  const { r, qs, state, stage, level, k } = f, on = {}, d = state.dmg, tr = state.tiles[20].stage || 0; on[d.has("wall") ? "wall0" : "wall1"] = on.vault = on.market = on.farm = on.treasury0 = 1; for (let i = 1; i <= stage; i++) on["palace" + i] = 1; if (stage < 5) on.scaffold = 1; if (qs.some(q => q.id === "vault" && q.ok)) on.gold = 1; if (!tr) on.treasuryx = 1; for (let i = 1; i <= tr; i++) on["treasury" + i] = 1; if (r.pf > 0) on.granary = 1; for (let i = 0; i < 9; i++) on[(i < state.built ? "plot" : "empty") + i] = 1;
  const camps = Array(8).fill(""); S.cfg.emis.forEach((e, n) => { const i = n % 8; if (active(e, k)) camps[i] = "enemy"; else if (mIdx(e.end) < mIdx(k) && !camps[i]) camps[i] = "won"; }); const w = longest();
  return { on, hurt: { vault: d.has("vault"), market: d.has("market"), farm: d.has("farm") }, camps, dragon: !!w && active(w, k), lands: [level >= 8, level >= 10, level >= 13], sky: weatherOf(f), stage };
}
function landShow(f, how = {}) { const st = LAND.stage; if (!st || S.locked) return; const s = landState(f), key = JSON.stringify(s) + (how.hour ?? Math.floor(hourNow() * 6)); if (key === LAND.made && !how.now) return; LAND.made = key; st.show(s, { hour: hourNow(), ...how }); }
/* neutral: what everybody may see before the PIN */
const landIdle = () => { if (LAND.stage) LAND.stage.show({ on: { wall1: 1, vault: 1, market: 1, farm: 1, treasury0: 1, palace1: 1, palace2: 1 }, hurt: {}, camps: [], dragon: false, lands: [false, false, false], sky: [.1, 0], stage: 2 }, { hour: hourNow(), now: true }); };
/* what of the screen is free for the kingdom. After a film the bars slide back in: what counts is where they will stand, not where they are on the way. */
function landCover() {
  const slid = e => { const t = e ? getComputedStyle(e).transform : "none", m = t === "none" ? null : new DOMMatrix(t); return m ? [m.m41, m.m42] : [0, 0]; };
  const W = window.innerWidth, H = window.innerHeight, rect = q => { const e = $(q); if (!e || e.hidden || !e.offsetHeight) return null; const r = e.getBoundingClientRect(), y = slid(e)[1]; return { top: r.top - y, bottom: r.bottom - y }; }, top = rect("#secTop"), low = rect("#secQuick"), nav = rect("#bnav"), room = LAND.room && $("#room"), news = rect("#news"); let t = top ? top.bottom : 0, b = H - Math.min(low ? low.top : H, nav ? nav.top : H), r = 0;
  if ($("#secTop.status")) { t = 0; b = top ? H - top.top : 0; } /* the welcome lies at the bottom */
  if (room) { if (wide()) r = W - room.offsetLeft; else b = Math.max(b, room.offsetHeight + 0); } LAND.top = (news ? news.bottom : t) + 2; LAND.bottom = H - b - 2; const kn = $("#times .knob span"), kb = kn && kn.getBoundingClientRect(), kx = slid($("#times"))[0]; LAND.avoid = kb && kb.width ? [kb.left - kx - 4, kb.top - 2, kb.right - kx + 4, kb.bottom + 2] : null; if (LAND.stage && !S.locked) LAND.stage.cover(t, r, b, 0);
}
function landFit() { if (!LAND.on) return; if (LAND.stage) LAND.stage.fit(); if (S.locked) landGate(); else landCover(); }
function landRest(yes) { const st = LAND.stage; if (!st) return; if (yes || document.hidden) st.pause(); else st.play(); }
/* a saved amount shows up where it belongs */
function landPing(was, now) { const st = LAND.stage; if (!st || S.locked || calm() || LAND.room) return; if (now.inc > was.inc || now.bonus > was.bonus) st.ping("vault", true); else if (now.inv > was.inv) st.ping("farm", true); else if (now.exp > was.exp) st.ping(now.daily > was.daily ? "market" : "vault", false); }

/* ---------- the gate ---------- */
function landGate() {
  if (!LAND.on) return; LAND.made = ""; const st = LAND.stage, sheet = $(".lockov .sheet"); if (!st) return; landIdle(); const b = sheet && sheet.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight; if (b) st.cover(0, wide() ? W - b.left : 0, wide() ? 0 : Math.max(0, H - b.top), 0); st.knock(); st.play();
}
const landLamps = n => { if (LAND.stage && S.locked) LAND.stage.lamps(n); };
function landClear() { LAND.room = ""; LAND.made = ""; LAND.story = 0; LAND.peek = ""; LAND.signs.clear(); document.body.classList.remove("inroom", "story", "film", "entering"); if (LAND.on) $("#app").innerHTML = ""; if (window.jewels) window.jewels.leave(); }
function landEnter() {
  const st = LAND.stage; if (!LAND.on || !st) return; document.body.classList.add("entering"); LAND.made = ""; const done = () => { document.body.classList.remove("entering"); landCover(); }; st.play();
  requestAnimationFrame(() => { landCover(); const f = S.sel && S.months[S.sel] ? facts(S.sel) : null; st.enter(() => { if (f && !S.locked) { LAND.made = ""; landShow(f, { now: true }); } done(); /* the numbers come while the camera draws back */ }).then(landCover, done); });
}
/* films: resolves when it is over. null: no film here, show the words alone */
function landFilm(what) {
  const st = LAND.stage; if (!LAND.on || !st || S.locked || calm() || document.hidden || $(".ov")) return null; closeRoom(true); document.body.classList.add("film"); st.cover(0, 0, 120, 0); let p; if (what === "star") p = st.starFilm(); else if (what === "chest") p = st.chestFilm(); else { const n = S.cfg.emis.findIndex(e => e.id === what.emi), w = longest(); p = w && w.id === what.emi ? st.dragonFilm() : st.campFilm(Math.max(0, n) % 8); }
  return p.catch(() => {}).then(() => { document.body.classList.remove("film"); LAND.made = ""; if (!S.locked && S.sel) { landCover(); landShow(facts(S.sel), { now: true }); } });
}

/* ---------- play my story ---------- */
function chapter(f, last) {
  const { k, r, fails, stage, state } = f, out = []; const beaten = S.cfg.emis.filter(e => mIdx(e.end) + 1 === mIdx(k)), came = S.cfg.emis.filter(e => mIdx(e.start) === mIdx(k)); if (last && stage > last.stage) out.push(`Your palace becomes a ${STAGE_NAMES[stage]}`); beaten.forEach(e => out.push(`${e.name} is beaten`)); if (fails.length) out.push(fails.map(q => q.lose.replace(/^\S+\s/, "")).join(", ")); else if (r.stars === 3) out.push("Every quest won, three stars"); if (last && state.built > last.state.built) out.push("A new building rises"); came.forEach(e => out.push(`${e.name} marches in`)); if (!out.length) out.push(r.inc ? `${inr(r.left)} kept in the vault` : "A quiet month"); return out.slice(0, 2);
}
const pause = ms => new Promise(ok => { LAND.wait = ok; setTimeout(ok, ms); });
async function story() {
  const st = LAND.stage; if (LAND.story) return stopStory(); if (!LAND.on || !S.sel) return; if (LAND.room) closeRoom(true); const me = LAND.story = Date.now() || 1, ks = keys().filter(k => k <= todayKey()); document.body.classList.add("story"); if (st) { st.cover(0, 0, 190, 0); }
  const el = document.createElement("div"); el.id = "tale"; el.setAttribute("role", "status"); document.body.appendChild(el); let last = null;
  for (let i = 0; i < ks.length && LAND.story === me; i++) {
    const f = facts(ks[i]); el.innerHTML = `<div class="tm">${mLong(f.k)}</div><div class="ts">${stars(f.r.stars)}</div>${chapter(f, last).map(x => `<p>${esc(x[0].toUpperCase() + x.slice(1))}</p>`).join("")}<div class="tp" aria-hidden="true">${ks.map((_, j) => `<i class="${j <= i ? "on" : ""}"></i>`).join("")}</div><button class="link" data-act="story">Skip</button>`; el.classList.remove("in"); void el.offsetWidth; el.classList.add("in");
    if (st) { landShow(f, { hour: calm() ? hourNow() : 8, quick: true }); if (!calm()) { const [c, s] = weatherOf(f); setTimeout(() => { if (LAND.story === me) st.mood(17.8, c, s, 2300); }, 260); const w = st.w.where("home"); st.fly("home", i ? 2700 : 1500, { az: w.az + (i / Math.max(1, ks.length - 1) - .5) * .7, d: w.d * (i % 2 ? .9 : 1.02) }); } }
    chimeSoft(); last = f; await pause(2800);
  }
  if (LAND.story === me) stopStory();
}
function stopStory() { if (!LAND.story) return; LAND.story = 0; if (LAND.wait) LAND.wait(); $$("#tale").forEach(x => x.remove()); document.body.classList.remove("story"); LAND.made = ""; if (S.locked || !S.sel) return; landCover(); if (LAND.stage) LAND.stage.fly("home", 1200); render(); }

/* ---------- jewels: the 3D charts inside a room ---------- */
function landJewel(f) {
  const slot = $("#room .jewel"), J = window.jewels; if (!slot || !J) return; const kind = slot.dataset.jewel, { r, k } = f;
  if (kind === "towers") J.show(slot, kind, { key: k + f.ks.length, chart: $("#room .chart") });
  else if (kind === "ring") { const parts = splitParts(r); J.show(slot, kind, { key: k + veil + JSON.stringify(parts), parts: parts.map(p => ({ v: p[1], c: p[2], n: p[0] })), mid: [inr(r.inc + r.bonus + r.carry), "came in"] }); }
  else { const t = S.st.treasury, own = n => (t.kinds.find(x => x.kind === n) || { now: 0 }).now; J.show(slot, kind, { key: `${Math.round(t.own)}|${Math.round(t.owe)}`, gold: own("gold"), silver: own("silver"), funds: own("funds"), pf: own("pf"), bank: own("bank"), fd: own("fd"), owe: t.owe, net: t.net }); }
}

/* ---------- start, or back to the simple page ---------- */
function landCan() { try { if (typeof DecompressionStream === "undefined") return false; const g = document.createElement("canvas").getContext("webgl2"); if (!g) return false; const ok = g.getParameter(g.MAX_TEXTURE_SIZE) >= 4096 && !!(g.getExtension("EXT_color_buffer_float") || g.getExtension("EXT_color_buffer_half_float")), l = g.getExtension("WEBGL_lose_context"); if (l) l.loseContext(); return ok; } catch (e) { return false; } }
async function landView(yes) {
  if (yes && !LAND.can) return; if (!yes) { const st = LAND.stage; landClear(); Object.assign(LAND, { on: false, stage: null, run: 0 }); document.body.classList.remove("world", "ready"); document.documentElement.classList.remove("world"); if (st) st.close(); $$("#land, #tale").forEach(x => x.remove()); if (window.jewels) window.jewels.close(); const nav = $("#bnav"); if (nav) nav.remove(); S.drawn = ""; $("#app").innerHTML = ""; render(); return; }
  if (LAND.on) return; LAND.on = true; const run = LAND.run = Date.now() || 1; document.body.classList.add("world"); document.documentElement.classList.add("world"); const nav = $("#bnav"); if (nav) nav.remove(); $("#app").innerHTML = ""; S.drawn = "";
  const c = document.createElement("canvas"); c.id = "land"; c.setAttribute("aria-hidden", "true"); document.body.prepend(c); const bar = p => document.body.style.setProperty("--woke", p.toFixed(3)); if (!S.locked) render();
  for (const f of ["/stage.js", "/world.js", "/vendor/three.js"]) { const l = document.createElement("link"); l.rel = "modulepreload"; l.href = f; document.head.appendChild(l); } /* all at once instead of one after the other */
  try {
    const { Stage } = await import("/stage.js"), st = await Stage.raise(c, { still: calm(), onProgress: bar, onPick: landPick, onSigns: placeSigns, onTouch: () => (LAND.story ? (stopStory(), true) : false), onLost: () => { /* the phone took the graphics memory away, for example while you were in another app: build it again, but not for ever */
      const again = LAND.run === run && (LAND.lost = (LAND.lost || []).filter(x => Date.now() - x < 300000)).push(Date.now()) < 3; landView(false); if (again) landView(true); else if (!S.locked) toast("The 3D kingdom needs more memory than is free. Here is the simple view."); } }); if (LAND.run !== run) return st.close();
    LAND.stage = st; if (S.locked) landGate(); else { landCover(); st.fly("home", 0); LAND.made = ""; if (S.sel) landShow(facts(S.sel), { now: true }); else landIdle(); st.play(); } st.frame(0); document.body.classList.add("ready"); import("/jewels.js").then(m => { if (LAND.stage !== st) return; window.jewels = m.open(st, calm()); if (LAND.room && S.sel) landJewel(facts(S.sel)); }).catch(() => {});
  } catch (e) { if (LAND.run === run) landView(false); }
}

/* =====================================================================
   8. SHEETS: the forms that open over the page
   ===================================================================== */
const sheets = [];
/* While a form is open, only the form on top can be used, and the page behind it does not scroll. */
function hold() {
  const open = $$(".ov"), top = open[open.length - 1];
  document.body.classList.toggle("held", !!top);
  [$("#app"), $("#bnav"), ...open].forEach(x => { if (x) x.inert = !!top && x !== top; });
  landRest(!!top && !top.classList.contains("lockov"));
}
function openSheet({ title, note, body, foot, on }) {
  const ov = document.createElement("div"), from = document.activeElement, was = from && from.dataset && from.dataset.act ? [from.dataset.act, from.dataset.arg || ""] : null;
  ov.className = "ov";
  ov.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><div class="shead"><h2>${esc(title)}</h2><button class="nox" data-do="close" aria-label="Close">✕</button>${note ? `<div class="note">${note}</div>` : ""}</div>
    <div class="sbody">${body}</div><div class="sfoot"><div class="err" role="alert"></div>${foot ? `<div class="actions">${foot}</div>` : ""}</div></div>`;
  const sh = {
    el: ov, dirty: false, warned: false, busy: false, $: q => $(q, ov), $$: q => $$(q, ov),
    say(msg, node) {
      $(".err", ov).textContent = msg || "";
      $$(".bad", ov).forEach(x => x.classList.remove("bad"));
      if (node) { const d = node.closest("details"); if (d) d.open = true; node.classList.add("bad"); node.scrollIntoView({ block: "center" }); const f = node.matches("input,select") ? node : $("input,select", node); if (f) f.focus({ preventScroll: true }); }
      return false;
    },
    close() {
      if (!sheets.includes(sh)) return;
      sheets.splice(sheets.indexOf(sh), 1); ov.remove(); hold();
      const back = was && $$("[data-act]", $("#app")).find(x => x.dataset.act === was[0] && (x.dataset.arg || "") === was[1]);
      if (back && !sheets.length && !S.locked) back.focus({ preventScroll: true });
    },
    leave() { if (sh.busy) return; if (sh.dirty && !sh.warned) { sh.warned = true; sh.say("You have changes that are not saved. Press ✕ again to drop them."); } else sh.close(); },
    /* runs one save: the button waits, the form stays open when something goes wrong */
    async run(b, wait, f) {
      if (sh.busy) return;
      const label = b.innerHTML;
      sh.busy = true; sh.say(""); b.disabled = true; b.textContent = wait;
      try { const r = await f(); sh.busy = false; sh.dirty = false; sh.close(); return r || true; } catch (e) { sh.say(say(e)); } finally { sh.busy = false; b.disabled = false; b.innerHTML = label; }
    }
  };
  ov.addEventListener("click", e => {
    if (e.target === ov) { if (!sh.dirty) sh.leave(); return; }
    const b = e.target.closest("[data-do]");
    if (!b || b.disabled) return;
    if (b.dataset.do === "close") return sh.leave();
    if (on[b.dataset.do]) on[b.dataset.do](b.dataset.arg || "", b, sh);
  });
  const touched = e => { if (e.target.type === "file") return; /* a chosen file is not a change yet */ sh.dirty = true; sh.warned = false; if (on.input) on.input(e, sh); };
  ov.addEventListener("input", touched);
  ov.addEventListener("change", touched);
  ov.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.stopPropagation(); sh.leave(); }
    /* Enter closes the keyboard of the phone and goes to the main button. Nothing is saved until that is pressed too. */
    if (e.key === "Enter" && !e.isComposing && e.target.matches("input:not([type=checkbox])") && $(".sfoot .gold", ov)) { e.preventDefault(); $(".sfoot .gold", ov).focus(); }
  });
  document.body.appendChild(ov); sheets.push(sh); hold();
  $(".sheet", ov).focus({ preventScroll: true });
  return sh;
}
/* a button that deletes asks for a second tap */
function twice(b, ask, f) {
  if (b.dataset.sure) return f();
  const label = b.textContent;
  b.dataset.sure = "1"; b.textContent = ask;
  setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.sure; b.textContent = label; } }, 4000);
}
/* Shows the new numbers after a save, and cheers for a new star. "early": too early to cheer. */
function settle(st, msg, k, early) {
  if (S.locked) return; /* it locked itself in the meantime. What was saved is there after the PIN */
  const was = k && S.months[k] ? S.months[k].c : null, before = was ? was.stars : 0;
  if (early) lastAch = null;
  take(st); render();
  if (was && S.months[k]) landPing(was, S.months[k].c);
  if (!early && k && k <= todayKey() && S.months[k] && S.months[k].c.stars > before) starUp(k); else if (msg) toast(msg);
}
const options = (list, value) => list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(value ?? "") ? " selected" : ""}>${esc(l)}</option>`; }).join("");
const field = (label, input, small, wide) => `<label class="f${wide ? " wide" : ""}">${label}${input}${small ? `<small>${small}</small>` : ""}</label>`;
const text = (f, value, more) => `<input data-f="${f}" value="${esc(value ?? "")}" autocomplete="off" enterkeyhint="done" ${more || ""}>`;
const money = (f, value, more) => text(f, value ? digits(num(value)) : value === 0 ? "0" : "", `inputmode="decimal" ${more || ""}`);
const val = (el, f) => { const x = $(`[data-f="${f}"]`, el); return x ? (x.type === "checkbox" ? x.checked : x.value.trim()) : ""; };
/* A month as 2026-11, from the month picker or typed as Nov 2026, Nov-26 or 11/2026. Safari on a Mac has no month picker. */
function monthOf(v) {
  v = String(v || "").trim();
  let m = /^(\d{4})[\/ .-](\d{1,2})$/.exec(v), y, n;
  if (m) { y = m[1]; n = +m[2]; } else if ((m = /^(\d{1,2})[\/ .-]+(\d{4}|\d{2})$/.exec(v))) { y = m[2]; n = +m[1]; } else if ((m = /^([a-z]{3,9})[ .,'’-]*(\d{4}|\d{2})$/i.exec(v))) { y = m[2]; n = MN.findIndex(x => x.toLowerCase() === m[1].slice(0, 3).toLowerCase()) + 1; }
  if (y && y.length === 2) y = "20" + y;
  return n >= 1 && n <= 12 && y > 1999 && y < 2100 ? `${y}-${String(n).padStart(2, "0")}` : "";
}

/* ---------- the one form for every amount: spent, invested, earned or paid back ---------- */
const TELL = {
  daily: () => `Everyday spending. Your limit is ${inr(S.cfg.dailyLimit)} a month.`, invest: () => "SIPs, shares, PPF, gold. It grows your farms.",
  epf: () => "Counts as invested. Type your salary as it was before EPF was cut, then the money left is right.", income: () => "Salary and other regular money. Stars are measured against this.",
  emi: () => "Pick the EMI you paid. Every one weakens its army.", card: () => "Type the bill when you pay it. What you bought with the card is inside it, so don't add that again.",
  bill: () => "Rent, phone, money home. It is not part of your everyday spending.", oneoff: () => "A trip, an event, a big buy. It is not part of your everyday spending.",
  bonus: () => "Bonus, gift, refund. It counts as saved if you keep it.", carry: () => "Left from last month, or your own money coming back. It is not income."
};
/* The names an amount can belong to: first the lines of its month, then Settings, then names you used before */
function choices(kind, k) {
  const t = kind === "epf" ? "invest" : kind, out = [], put = (n, a, now) => { if (n && n !== NO_NAME_[t] && !out.some(x => sameName_(x.n, n))) out.push({ n, a, now }); };
  const fits = x => x.t === t && (t !== "invest" || isPf_(x.n) === (kind === "epf")), lines = x => linesOf(x).filter(fits).forEach(l => put(l.e || l.label || l.n, x === k || t !== "card" ? l.a : 0, x === k));
  lines(k);
  if (t === "emi") activeEmis(k).forEach(e => put(e.name, e.amt, true));
  if (t === "card") S.cfg.cards.forEach(c => put(c.n, 0));
  if (t === "income" || t === "bill") S.cfg.allies.filter(a => (a.dir === "in") === (t === "income")).forEach(a => put(a.name, a.amt));
  if (t !== "emi") {
    Object.keys(S.st.entries).sort().reverse().forEach(x => S.st.entries[x].slice().reverse().filter(fits).forEach(e => put(e.n, t === "card" ? 0 : e.a)));
    keys().reverse().slice(0, 6).forEach(lines);
  }
  return out.slice(0, 12);
}
/* The day a new amount gets: today, or a day inside the month on screen */
function dayFor(k) {
  const now = dayHere(), m = now.slice(0, 7);
  return !k || k === m || k === todayKey() ? now : `${k}-${k < m ? String(daysIn(k)).padStart(2, "0") : "01"}`;
}
/* New content for a part of a form. The button or field you were on stays the one you are on. */
function redraw(box, html) {
  if (box.now === html) return;
  const name = x => [x.dataset.act, x.dataset.do, x.dataset.arg, x.dataset.f].join("|"), a = document.activeElement, at = a && a !== box && box.contains(a) ? name(a) : "";
  box.innerHTML = box.now = html;
  const same = at && $$("button,input", box).find(x => name(x) === at);
  if (same) same.focus({ preventScroll: true });
}
/* p: an entry to change. Without it a new one, and "from" may hold the tile, the day and a note. */
function entrySheet(p, from = {}) {
  const id = p ? p.id : `typed-${(Math.random().toString(36).slice(2, 9) + Date.now().toString(36)).slice(0, 18)}`, sign = p && p.a < 0 ? -1 : 1, named = ["invest", "epf", "income", "emi", "card", "bill"];
  let kind = p ? kindOf(p)[0] : from.kind || "daily", cat = (p && p.c) || "", pick = "", guess = false, own = false, top = !!(p && p.top), full = !(p && p.part), fullSet = !!p, via = p ? p.via || "" : ["upi", "cash", "card"].includes(memo.get("via")) ? memo.get("via") : "", sh = null;
  const month = () => { const d = val(sh.el, "d"); return (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : dayHere()).slice(0, 7); };
  const others = k => entriesOf(k).filter(x => x.id !== id);
  const read = () => {
    const t = kind === "epf" ? "invest" : kind, e = { id, d: val(sh.el, "d"), a: sign * num(val(sh.el, "a")), t, n: kind === "epf" ? pick || "EPF" : pick || val(sh.el, "n") };
    if (t === "daily") e.c = (own ? val(sh.el, "c") : cat) || "Other";
    if (t === "emi") { const s = S.cfg.emis.find(x => sameName_(x.name, e.n)); if (s) e.e = s.id; }
    if (top && planned(e)) e.top = true;
    if (t === "card" && !e.top && !full) e.part = true;
    if (via && (t === "daily" || t === "oneoff")) e.via = via;
    return e;
  };
  /* what the lines of the month already hold for this name */
  const planned = e => (e.n && !ADDS_UP_.includes(e.t) ? total(partOf(linesOf(month()), e), l => l.a) : 0);
  const chip = (act, arg, label, on) => `<button type="button" class="fchip" data-do="${act}" data-arg="${esc(arg)}" aria-pressed="${!!on}">${label}</button>`;
  const what = (hint, value) => field("What was it?", text("n", value, `maxlength="60" placeholder="${hint}"`), "", true);
  /* the part that depends on the tile: a kind of spending, or which one it is */
  const draw = () => {
    const had = $('[data-f="n"]', sh.el) ? val(sh.el, "n") : p ? p.n : "", list = named.includes(kind) ? choices(kind, month()) : [], name = Object.values(NO_NAME_).includes(had) ? "" : had;
    let html = "";
    if (kind === "daily") {
      const cats = [...new Set([...S.st.cats, cat].filter(Boolean))];
      html = `<div class="chips wrapped" role="group" aria-label="Kind of spending">${cats.map(c => chip("cat", c, `<span aria-hidden="true">${catIcon(c)}</span>${esc(c)}`, !own && c === cat)).join("")}${chip("own", "", "＋ New kind", own)}</div><div class="fgrid">${own ? field("New kind", text("c", val(sh.el, "c"), 'maxlength="30" placeholder="Travel"'), "", true) : ""}${what("Tea, auto, vegetables", name)}</div>`;
    } else if (kind === "epf") {
      if (!pick && list.length === 1) pick = list[0].n;
      html = list.length > 1 ? `<div class="chips wrapped which" role="group" aria-label="Which one">${list.map(x => chip("pick", x.n, esc(x.n) + (x.a ? ` <i>${inr(x.a)}</i>` : ""), x.n === pick)).join("")}</div>` : "";
    } else if (named.includes(kind)) {
      if (pick && !list.some(x => x.n === pick)) list.unshift({ n: pick, a: 0 });
      if (!list.length) own = true;
      html = (list.length ? `<div class="chips wrapped which" role="group" aria-label="Which one">${list.map(x => chip("pick", x.n, esc(x.n) + (x.a ? ` <i>${inr(x.a)}</i>` : ""), !own && x.n === pick)).join("")}${chip("own", "", "＋ Something else", own)}</div>` : "") +
        (own ? `<div class="fgrid">${field("Name", text("n", name, `maxlength="60" placeholder="${{ invest: "Gold, PPF, shares", income: "Salary, rent you get", emi: "Laptop EMI", card: "Axis card", bill: "Rent, phone, school fees" }[kind]}"`), "", true)}</div>` : "");
    } else html = `<div class="fgrid">${what(kind === "oneoff" ? "Trip, wedding, new phone" : "Diwali bonus, gift, refund", name)}</div>`;
    if (kind === "daily" || kind === "oneoff") html += `<div class="via"><span>Paid with</span><div class="chips wrapped" role="group" aria-label="Paid with">${["upi", "cash", "card"].map(v => chip("via", v, VIA_WORD[v], v === via)).join("")}</div></div>`;
    redraw(sh.$(".part"), html);
    sh.$(".why").textContent = TELL[kind]();
    sh.$$(".tile").forEach(b => b.setAttribute("aria-pressed", b.dataset.arg === kind));
    more();
  };
  /* what is asked only when it matters: is it the same money, is the card bill paid in full */
  const more = () => {
    const e = read(), k = month(), line = planned(e), paid = line && total(partOf(others(k).filter(x => !x.top), e), x => x.a), ask = line > 0 && (top || paid < line); /* once it is paid, every further amount is added anyway */
    const near = ["daily", "oneoff"].includes(kind) && plain_(e.n).length > 2 && linesOf(k).find(l => ["bill", "emi", "card", "invest", "income"].includes(l.t) && l.a > 0 && sameName_(l.label || l.n, e.n));
    if (kind === "card" && !fullSet) full = !line || top || e.a + paid >= line;
    const html = (ask ? `<div class="told">${esc(e.n)} is already in ${mName(k)} with ${inr(line)}. Is this the same money?<div class="chips wrapped" role="group" aria-label="Is this the same money">${chip("top", "", "Yes, the same", !top)}${chip("top", "1", "No, it is extra", top)}</div></div>` : "") +
      (near ? `<div class="told">${esc(near.label || near.n)} is already in ${mName(k)} under ${GROUPS.find(g => g[0] === near.t)[1]}, with ${inr(near.a)}.<div class="chips wrapped">${chip("near", near.t, "It is that one", false)}</div></div>` : "") +
      (kind === "card" && !(line && top) ? `<label class="check"><input type="checkbox" data-f="full"><span>Paid in full</span></label>` : "");
    redraw(sh.$(".asks"), html);
    const box = sh.$('[data-f="full"]');
    if (box) box.checked = full;
    tell();
  };
  /* what this amount does to its month, counted with the same rules as everywhere */
  const tell = () => {
    const e = read(), k = month(), box = sh.$(".effect"), show = html => { box.innerHTML = html; box.hidden = !html; };
    if (!e.a) return show("");
    const items = tally_(linesOf(k), [...others(k), e]), c = calc_(items, S.cfg.thresholds), sum = list => total(partOf(list, e), i => i.a), is = sum(items), was = S.months[k] ? sum(S.months[k].items) : 0, over = c.daily - S.cfg.dailyLimit;
    const own = e.t === "daily" ? `Everyday spending in ${mName(k)}: <b>${inr(c.daily)}</b> of ${inr(S.cfg.dailyLimit)}${over > 0 ? `, ${inr(over)} over` : ""}` : e.n && !ADDS_UP_.includes(e.t) ? `${esc(e.n)} in ${mName(k)}: ${!was ? `<b>${inr(is)}</b>` : Math.round(was) === Math.round(is) ? `still <b>${inr(is)}</b>` : `${inr(was)} now, <b>${inr(is)}</b> after this`}` : "";
    if (onCard_(e)) return show(`On the card. It counts when you pay the card bill, so nothing changes in ${mName(k)}.`);
    show(`${own ? own + "<br>" : ""}Left in ${mName(k)}: <b>${inr(c.left)}</b>${c.inc ? ` · ${c.pct.toFixed(1)}% saved <span class="st" role="img" aria-label="${c.stars} of 3 stars">${"★".repeat(c.stars)}${"☆".repeat(3 - c.stars)}</span>` : ""}`);
  };
  /* one line of the month has exactly this amount: that is probably the one */
  const suggest = () => {
    if (p || own || !["invest", "income", "emi", "card", "bill"].includes(kind) || (pick && !guess)) return;
    const a = num(val(sh.el, "a")), hits = a ? choices(kind, month()).filter(x => x.now && x.a === a) : [], next = hits.length === 1 ? hits[0].n : "";
    if (next !== pick) { pick = next; guess = !!next; draw(); }
  };
  const save = async (b, again) => {
    const e = read(), k = e.d.slice(0, 7), list = named.includes(kind) && kind !== "epf" || sh.$(".which") ? choices(kind, k) : [];
    if (!e.a) return sh.say("Type the amount.", sh.$(".amt"));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.d)) return sh.say("Pick the day.", sh.$('[data-f="d"]').parentNode);
    if (!pick && !own && list.length && (kind === "emi" || list.some(x => x.now && x.a > 0))) return sh.say(`Which one is it?${kind === "epf" ? "" : " Pick it, or choose “Something else”."}`, sh.$(".which"));
    if (kind === "daily" && own && !val(sh.el, "c")) return sh.say("Type the new kind, or pick one above.", sh.$('[data-f="c"]').parentNode);
    const st = await sh.run(b, "Saving…", () => call("saveEntry", e)), done = `${inr2(e.a)} ${p ? "saved" : "added"}${k === S.sel || !S.sel ? "" : ` in ${mName(k)}`}`;
    if (!st) return;
    settle(st, again ? "" : done, k, MONEY_IN.includes(e.t)); /* a salary alone is no reason to cheer: nothing is paid yet */
    if (again) entrySheet(null, { kind, day: e.d, note: `${done}. Type the next one.` });
  };
  const day = p ? p.d : from.day || dayFor(S.sel), tiles = KINDS.filter(x => x[0] !== "carry" || kind === "carry");
  sh = openSheet({
    title: p ? "Change this amount" : "Add an amount", note: from.note ? esc(from.note) : "",
    body: `<label class="amt"><span aria-hidden="true">${sign < 0 ? "−" : ""}₹</span>${money("a", p ? Math.abs(p.a) : "", 'placeholder="0" maxlength="14" aria-label="Amount in rupees"')}</label>
      <div class="tiles" role="group" aria-label="What is it">${tiles.map(x => `<button type="button" class="tile" data-do="kind" data-arg="${x[0]}" aria-pressed="${x[0] === kind}"><span aria-hidden="true">${x[1]}</span>${x[2]}</button>`).join("")}</div>
      <p class="note why"></p><div class="part"></div><div class="asks"></div>
      <div class="fgrid">${field("Day", `<input type="date" data-f="d" value="${esc(day)}">`)}</div>
      <p class="told effect" aria-live="polite" hidden></p>`,
    foot: p ? `<button class="btn ghost left" data-do="drop">Delete</button><button class="btn gold" data-do="save">Save</button>` : `<button class="btn ghost" data-do="again">Save and add another</button><button class="btn gold" data-do="save">Save</button>`,
    on: {
      kind(arg) { if (arg === kind) return; kind = arg; pick = ""; guess = own = top = fullSet = false; full = true; sh.dirty = true; draw(); suggest(); },
      cat(arg) { cat = !own && cat === arg ? "" : arg; own = false; sh.dirty = true; draw(); },
      pick(arg) {
        const x = choices(kind, month()).find(y => y.n === arg);
        pick = !own && pick === arg && !guess ? "" : arg; own = guess = top = false; sh.dirty = true;
        if (pick && x && x.a && !num(val(sh.el, "a"))) sh.$('[data-f="a"]').value = digits(x.a);
        draw();
      },
      own() { own = true; pick = ""; guess = top = false; sh.dirty = true; draw(); sh.$(kind === "daily" ? '[data-f="c"]' : '[data-f="n"]').focus(); },
      via(arg) { via = via === arg ? "" : arg; if (!p) memo.set("via", via); sh.dirty = true; draw(); },
      top(arg) { top = !!arg; sh.dirty = true; more(); },
      near(arg) { const l = linesOf(month()).find(x => x.t === arg && sameName_(x.label || x.n, val(sh.el, "n"))); kind = l.t === "invest" && isPf_(l.n) ? "epf" : l.t; pick = l.e || l.label || l.n; own = guess = top = fullSet = false; full = true; draw(); },
      input(e) {
        const f = e.target.dataset.f;
        if (f === "a" && e.type === "change" && num(e.target.value)) e.target.value = digits(num(e.target.value));
        if (f === "full") { full = e.target.checked; fullSet = true; }
        if (f === "a") suggest();
        if (f === "d" && e.type === "change") { suggest(); draw(); } else more();
      },
      save(arg, b) { save(b, false); }, again(arg, b) { save(b, true); },
      drop(arg, b) { twice(b, "Tap again to delete", async () => { const st = await sh.run(b, "Deleting…", () => call("deleteEntry", id)); if (st) settle(st, "Deleted"); }); }
    }
  });
  if (p && named.includes(kind)) { const had = choices(kind, p.d.slice(0, 7)).find(x => sameName_(x.n, p.e || p.n)); if (had) pick = had.n; else if (kind === "epf") pick = p.n; else if (p.n !== NO_NAME_[p.t]) own = true; }
  draw();
  if (!p) sh.$('[data-f="a"]').focus({ preventScroll: true });
}

/* ---------- what you own and owe: one form for every kind ---------- */
const newId = () => `own-${(Math.random().toString(36).slice(2, 9) + Date.now().toString(36)).slice(0, 18)}`;
function assetSheet(arg) {
  const old = S.cfg.assets.find(x => x.id === arg), x = old || {}, id = old ? old.id : newId(); let kind = old ? old.kind : String(arg).replace(/^new:/, "") || "gold", sh = null;
  const day = (f, v) => `<input type="date" data-f="${f}" value="${esc(v || "")}">`;
  const BOX = {
    metal: k => `${field("Weight in grams", text("grams", x.grams || "", 'inputmode="decimal" maxlength="9" placeholder="10.5"'))}${field("Purity", `<select data-f="purity">${options(k === "gold" ? [[22, "22 K (916)"], [24, "24 K (999)"], [18, "18 K (750)"], [14, "14 K (585)"]] : [[925, "925 sterling"], [999, "999 fine"], [900, "900"], [800, "800"]], x.kind === k ? x.purity : "")}</select>`)}
      ${field("You paid in total", money("paid", x.paid))}${field("Making charges and GST in it", money("extra", x.extra), "Counts as value too")}${field("Bought on", day("on", x.on))}`,
    funds: () => `${field("Worth today", money("value", x.value), "The total in Zerodha or Groww")}${field("You put in", money("paid", x.paid))}${field("Date of this value", day("on", x.on || dayHere()))}`,
    pf: () => `${field("Balance", money("value", x.value))}${field("Balance of", day("on", x.on || dayHere()))}<label class="check wide"><input type="checkbox" data-f="epf"${!old || x.epf ? " checked" : ""}><span>Add the EPF of later months by itself</span></label>`,
    bank: () => `${field("Balance", money("value", x.value))}${field("Balance of", day("on", x.on || dayHere()))}`,
    fd: () => `${field("Amount", money("value", x.value))}${field("Interest a year in %", text("rate", x.rate || "", 'inputmode="decimal" maxlength="5" placeholder="7.1"'))}${field("From", day("on", x.on))}${field("Until", day("end", x.end))}`,
    owe: () => `${field("Still to pay back", money("value", x.value))}${field("Since", day("on", x.on))}`
  };
  const HINT = { gold: "Chain, ring, coin", silver: "Anklet, plate, coin", funds: "Zerodha, Groww, Nifty fund", pf: "EPF, PPF, NPS", bank: "SBI savings", fd: "SBI FD", owe: "Ravi, Dad, a shop" };
  const read = () => { const v = { id, kind, name: val(sh.el, "name") }; ["grams", "purity", "paid", "extra", "value", "rate"].forEach(f => { if (sh.$(`[data-f="${f}"]`)) v[f] = num(val(sh.el, f)); }); ["on", "end"].forEach(f => { if (sh.$(`[data-f="${f}"]`)) v[f] = val(sh.el, f); }); if (sh.$('[data-f="epf"]')) v.epf = val(sh.el, "epf"); return v; };
  const draw = () => { const name = sh.$('[data-f="name"]') ? val(sh.el, "name") : x.name || ""; sh.$(".part").innerHTML = `<div class="fgrid">${field(kind === "owe" ? "To whom" : "Name", text("name", name, `maxlength="40" placeholder="${HINT[kind]}"`), "", true)}${(BOX[kind] || BOX.metal)(kind)}</div>`; sh.$$(".tile").forEach(b => b.setAttribute("aria-pressed", b.dataset.arg === kind)); tell(); };
  const tell = () => {
    const one = Kingdom.settingsPatch({ months: {}, entries: [] }, { assets: [read()] }).settings.assets, now = S.st.cfg.assets.filter(a => a.id !== id), t = Kingdom.state(Kingdom.applied(Store.raw(), { settings: { assets: [...now, ...one] } })).treasury, me = t.items.find(i => i.id === id), box = sh.$(".effect");
    box.hidden = !me.now; box.innerHTML = me.now ? `${kind === "owe" ? "You owe" : "Worth today"}: <b>${inr(me.now)}</b>${me.guess ? ` <small>(what you paid; type the ${kind} price to see today's value)</small>` : ""}<br>Net worth: <b>${inr(t.net)}</b>` : "";
  };
  const done = (list, b, wait, words) => sh.run(b, wait, () => call("saveSettings", { assets: list })).then(r => { if (r) settle(r, words); });
  sh = openSheet({
    title: old ? "Change this" : "Add to the treasury", note: "What you own or owe today. It changes no month.", body: `<div class="tiles" role="group" aria-label="What is it">${Object.keys(ASSETS).map(k => `<button type="button" class="tile" data-do="kind" data-arg="${k}" aria-pressed="false"><span aria-hidden="true">${ASSETS[k][1]}</span>${ASSETS[k][0]}</button>`).join("")}</div><div class="part"></div><p class="told effect" aria-live="polite" hidden></p>`,
    foot: `${old ? `<button class="btn ghost left" data-do="drop">Delete</button>` : ""}<button class="btn gold" data-do="save">Save</button>`,
    on: {
      kind(k) { if (k !== kind) { kind = k; sh.dirty = true; draw(); } }, input() { tell(); },
      save(a, b) {
        const v = read(), metal = kind === "gold" || kind === "silver";
        if (metal ? !v.grams && !v.paid : !v.value && !v.paid) return sh.say(metal ? "Type the weight, or what you paid." : "Type the amount.", sh.$(`[data-f="${metal ? "grams" : "value"}"]`).parentNode);
        if (metal && v.paid && v.extra > v.paid) return sh.say("Making charges and GST cannot be more than you paid in total.", sh.$('[data-f="extra"]').parentNode);
        if (kind === "fd" && v.on && v.end && v.end < v.on) return sh.say("It ends before it starts.", sh.$('[data-f="end"]').parentNode);
        const list = S.cfg.assets.filter(y => y.id !== id), at = S.cfg.assets.findIndex(y => y.id === id); list.splice(at < 0 ? list.length : at, 0, v); done(list, b, "Saving…", old ? "Saved" : `${v.name || ASSETS[kind][0]} is in the treasury`);
      },
      drop(a, b) { twice(b, "Tap again to delete", () => done(S.cfg.assets.filter(y => y.id !== id), b, "Deleting…", "Deleted")); }
    }
  });
  draw();
}
function priceSheet() {
  const p = S.cfg.prices, has = k => S.cfg.assets.some(x => x.kind === k);
  const sh = openSheet({ title: "Gold and silver price", note: "Type the price of one gram of pure metal. Your jeweller, your bank or a news page shows it. The app works out 22 K, 18 K and the rest.",
    body: `<div class="fgrid">${field("Gold, 24 K, one gram", money("gold", p.gold || ""), "Shown for 10 grams? Leave out one zero.")}${field("Silver, 999, one gram", money("silver", p.silver || ""), "Shown for a kilo? Divide by 1,000.")}</div>`, foot: `<button class="btn gold" data-do="save">Save</button>`,
    on: { save(a, b) {
      const v = { gold: num(val(sh.el, "gold")), silver: num(val(sh.el, "silver")), on: S.st.today }; if (!v.gold && !v.silver) return sh.say("Type at least one price.", sh.$('[data-f="gold"]').parentNode);
      /* a price for 10 grams or a kilo typed by mistake would make everything ten or a thousand times too much */
      if (has("gold") && v.gold > 40000 && !sh.sure) { sh.sure = true; return sh.say(`${inr(v.gold)} for one gram looks like the price for 10 grams. Press Save again if it is right.`, sh.$('[data-f="gold"]').parentNode); }
      if (has("silver") && v.silver > 2000 && !sh.sure) { sh.sure = true; return sh.say(`${inr(v.silver)} for one gram looks like the price for a kilo. Press Save again if it is right.`, sh.$('[data-f="silver"]').parentNode); }
      sh.run(b, "Saving…", () => call("saveSettings", { prices: v })).then(r => { if (r) settle(r, "Prices saved"); });
    } } });
}
function chestSheet(arg) {
  const old = S.cfg.chests.find(c => c.id === arg), c = old || {}, list = v => { const l = S.cfg.chests.slice(), i = l.findIndex(y => y.id === (old || {}).id); if (i < 0) l.push(v); else if (v) l[i] = v; else l.splice(i, 1); return l; };
  const go = (l, b, wait, words, win) => sh.run(b, wait, () => call("saveSettings", { chests: l })).then(r => { if (r) { settle(r, win ? "" : words); if (win) celebrate("", `${win} is full!`, "You did it. The chest is yours to open.", "🎁", "chest"); } });
  const sh = openSheet({ title: old ? old.name : "A new treasure chest", note: "A trip, a phone, a wedding: something you save for.",
    body: `<div class="fgrid">${field("Name", text("name", c.name, 'maxlength="40" placeholder="Goa trip"'), "", true)}${field("You need", money("target", c.target))}${field("Saved so far", money("saved", c.saved))}${field("Ready by", `<input type="month" data-f="by" value="${esc(c.by || "")}" placeholder="2027-06">`)}${field("Icon", `<select data-f="icon">${options([...new Set([c.icon || "🎁", "🎁", "✈️", "🏖️", "📱", "💻", "🏍️", "🚗", "🏠", "💍", "🎓", "👶", "🎉", "🛕"])], c.icon || "🎁")}</select>`)}</div>`,
    foot: `${old ? `<button class="btn ghost left" data-do="drop">Delete</button>` : ""}<button class="btn gold" data-do="save">Save</button>`,
    on: {
      save(a, b) {
        const by = val(sh.el, "by"), v = { id: old ? old.id : newId(), name: val(sh.el, "name"), target: num(val(sh.el, "target")), saved: num(val(sh.el, "saved")), by: monthOf(by), icon: val(sh.el, "icon") };
        if (!v.name) return sh.say("Give it a name.", sh.$('[data-f="name"]').parentNode); if (!v.target) return sh.say("How much do you need?", sh.$('[data-f="target"]').parentNode); if (by && !v.by) return sh.say("Which month? Type it like Jun 2027.", sh.$('[data-f="by"]').parentNode);
        go(list(v), b, "Saving…", "Saved", v.saved >= v.target && !(old && old.saved >= old.target) ? v.name : "");
      },
      drop(a, b) { twice(b, "Tap again to delete", () => go(list(null), b, "Deleting…", "Deleted")); }
    } });
}

/* ---------- looking back: report card, year, search ---------- */
function reportSheet(k) {
  const r = report(S.st, k), c = r.c, up = (n, good) => `<span class="${(n > 0) === good ? "up" : "down"}">${n > 0 ? "+" : ""}${inr(n)}</span>`, over = k < todayKey();
  openSheet({ title: "Report card", note: over ? mLong(k) : `${mLong(k)} so far. It is final when the month is over.`,
    body: `<div class="card3"><div class="big" role="img" aria-label="${c.stars} of 3 stars">${"★".repeat(c.stars)}<i>${"★".repeat(3 - c.stars)}</i></div><b>${c.pct.toFixed(1)}% saved</b>${r.p ? `<small>${mName(r.prev)}: ${r.p.pct.toFixed(1)}%, ${plural(r.p.stars, "star")}</small>` : ""}</div>
      <div class="grid4">${[["Came in", c.inc + c.bonus + c.carry], ["Spent", c.exp], ["Invested", c.inv], ["Left", c.left]].map(x => `<div><small>${x[0]}</small><b>${inr(x[1])}</b></div>`).join("")}</div>
      ${r.better || r.worse ? `<div class="twocol">${r.better ? `<div class="good"><small>Better than ${mName(r.prev)}</small><b>${esc(r.better.n)}</b>${up(r.better.diff, false)}</div>` : ""}${r.worse ? `<div class="bad"><small>More than ${mName(r.prev)}</small><b>${esc(r.worse.n)}</b>${up(r.worse.diff, false)}</div>` : ""}</div>` : ""}
      <h3 class="sub2">Where it went</h3>${r.parts.map(x => `<div class="rline"><span>${esc(x.n)}</span><b>${inr(x.a)}</b>${r.p && x.diff ? up(x.diff, x.n === "Invested") : "<span></span>"}</div>`).join("")}
      ${r.kinds.length ? `<h3 class="sub2">Everyday spending</h3>${r.kinds.map(x => `<div class="rline"><span>${catIcon(x.n)} ${esc(x.n)}</span><b>${inr(x.a)}</b><span class="${x.limit ? (x.a > x.limit ? "down" : "up") : ""}">${x.limit ? (x.a > x.limit ? `${inr(x.a - x.limit)} over` : "in the limit") : ""}</span></div>`).join("")}` : ""}
      ${r.worth !== undefined ? `<div class="rline"><span>Net worth</span><b>${inr(r.worth)}</b>${r.worthDiff !== null ? up(r.worthDiff, true) : "<span></span>"}</div>` : ""}
      <p class="tipbox"><b>Tip for ${mName(mKey(mIdx(k) + 1))}:</b> ${esc(hush(r.tip))}</p>`, foot: `<button class="btn gold" data-do="close">Close</button>`, on: {} });
}
function yearSheet() {
  const years = [...new Set(keys().map(k => k.slice(0, 4)))]; let y = S.sel.slice(0, 4), sh = null;
  const draw = () => {
    const ks = keys().filter(k => k.startsWith(y)), t = f => total(ks, k => f(S.months[k].c)), inc = t(c => c.inc), saved = t(c => c.saved);
    sh.$(".part").innerHTML = `${years.length > 1 ? `<div class="chips wrapped" role="group" aria-label="Year">${years.map(x => `<button type="button" class="fchip" data-do="year" data-arg="${x}" aria-pressed="${x === y}">${x}</button>`).join("")}</div>` : ""}
      <div class="tabwrap" tabindex="0" aria-label="Table of ${y}, scroll sideways"><table class="ytab"><thead><tr><th>Month</th><th>Came in</th><th>Spent</th><th>Invested</th><th>Left</th><th>Saved</th><th>Stars</th></tr></thead><tbody>${ks.map(k => { const c = S.months[k].c; return `<tr><th><button type="button" class="link" data-do="open" data-arg="${k}">${mName(k)}</button></th><td>${inr(c.inc + c.bonus)}</td><td>${inr(c.exp)}</td><td>${inr(c.inv)}</td><td class="${c.left < 0 ? "down" : ""}">${inr(c.left)}</td><td>${c.inc ? c.pct.toFixed(0) + "%" : "–"}</td><td aria-label="${c.stars}">${"★".repeat(c.stars) || "–"}</td></tr>`; }).join("")}</tbody>
      <tfoot><tr><th>${y}</th><td>${inr(t(c => c.inc + c.bonus))}</td><td>${inr(t(c => c.exp))}</td><td>${inr(t(c => c.inv))}</td><td></td><td>${inc ? (saved / inc * 100).toFixed(0) + "%" : "–"}</td><td>${t(c => c.stars)}★</td></tr></tfoot></table></div>
      <p class="note">On average ${inr(t(c => c.exp) / ks.length)} spent and ${inr(t(c => c.inv) / ks.length)} invested a month.</p>`;
  };
  sh = openSheet({ title: "Year overview", body: `<div class="part"></div>`, foot: `<button class="btn gold" data-do="close">Close</button>`, on: { year(a) { y = a; draw(); }, open(k) { sh.close(); ACT.month(k); scrollTo(0, 0); } } });
  draw();
}
function findSheet() {
  let sh = null;
  const draw = () => {
    const q = val(sh.el, "q"), r = search(S.st, q), part = r.list.slice(0, 80);
    sh.$(".part").innerHTML = !q ? `<p class="note">Try a name, a kind, a month or an amount: <b>petrol</b>, <b>food nov</b>, <b>cash</b>, <b>499</b>.</p>` : !r.list.length ? `<p class="empty">Nothing found for “${esc(q)}”.</p>` : `<p class="note"><b>${plural(r.list.length, "hit")}</b> in ${plural(r.months, "month")}${r.sum ? `, ${inr(r.sum)} together` : ""}.</p>` +
      part.map(e => { const kind = kindOf(e), inside = `<span class="pi" aria-hidden="true">${e.c ? catIcon(e.c) : kind[1]}</span><span><span class="pn">${esc(e.n || e.c)}</span><span class="ps">${e.line ? `${mLong(e.k)} · fixed line` : dLong(e.d) + " " + e.d.slice(0, 4)}${e.via ? ` · ${VIA_WORD[e.via]}` : ""}</span></span><span class="pa">${inr2(e.a)}</span>`; return e.line ? `<button type="button" class="pay" data-do="month" data-arg="${e.k}">${inside}</button>` : `<button type="button" class="pay" data-do="entry" data-arg="${esc(e.id)}">${inside}</button>`; }).join("") + (r.list.length > part.length ? `<p class="note">These are the newest ${part.length}.</p>` : "");
  };
  sh = openSheet({ title: "Search", body: `${field("What are you looking for?", text("q", "", 'maxlength="60" placeholder="petrol"'))}<div class="part"></div>`, foot: `<button class="btn gold" data-do="close">Close</button>`,
    on: { input(e) { sh.dirty = false; if (e.type === "input") draw(); /* not when you leave the box: the hit under your finger must stay */ }, month(k) { sh.close(); ACT.month(k); openMonth(k); }, entry(id) { const e = Object.values(S.st.entries).flat().find(x => x.id === id); sh.close(); if (e) { ACT.month(e.d.slice(0, 7)); entrySheet(e); } } } });
  draw(); sh.$('[data-f="q"]').focus({ preventScroll: true });
}
async function reminders() { const words = calendarFile(S.st); if (words && await keepFile("my-finance-kingdom.ics", words, "text/calendar")) toast("Open the file to add the due days to your calendar"); }

/* ---------- a month: its fixed lines ---------- */
const GROUPS = [["income", "Income", "Salary and other regular money"], ["bonus", "Extra money in", "Bonus, gift, refund"], ["carry", "Carried over", "Left from last month, or your own money coming back"], ["emi", "EMIs", ""], ["card", "Card bills", "The bill you pay this month"], ["bill", "Fixed bills and support", "Rent, phone, money home"], ["daily", "Daily spending", "Only what you don't add one by one"], ["oneoff", "One-off spends", "Trip, event, big buy"], ["invest", "Investments", "SIPs and EPF. A name that starts with EPF stays out of the farms"]];
/* The usual lines, from the last month you started. Everyday, one-off and extra money is new each month, and EMIs come from Settings. */
function draftFor(k) {
  const done = keys().filter(x => S.months[x].started), from = done.filter(x => x < k).pop() || done.pop();
  const rows = linesOf(from).filter(l => !ADDS_UP_.includes(l.t) && !(l.t === "emi" && l.e)).map(l => ({ n: l.n, a: l.t === "card" ? 0 : l.a, t: l.t, label: l.label }));
  activeEmis(k).forEach(e => rows.push({ n: e.name, a: e.amt, t: "emi", e: e.id }));
  if (!rows.some(i => i.t === "income")) rows.unshift({ n: "Salary", a: "", t: "income" });
  return { from, rows };
}
const openMonth = k => monthSheet(k, S.months[k] && S.months[k].started ? null : draftFor(k));
function monthSheet(k, draft) {
  const added = entriesOf(k), mine = draft ? draft.rows : linesOf(k);
  const row = i => `<div class="erow" data-label="${esc(i.label || "")}" data-e="${esc(i.e || "")}">${text("n", i.n, 'placeholder="Name" aria-label="Name" maxlength="60"')}${money("a", i.a, 'placeholder="0" aria-label="Amount in rupees"')}<button type="button" class="x" data-do="drop" aria-label="Remove ${esc(i.n || "this line")}">✕</button>` +
    (i.t === "emi" && S.cfg.emis.length && !(i.e && sameName_(i.n, i.e)) ? `<div class="full"><select data-f="e" aria-label="Which EMI">${options([["", "Not linked to an EMI in Settings"], ...S.cfg.emis.map(e => [e.id, e.name])], i.e || "")}</select></div>` : "") +
    (i.t === "card" ? `<label class="full check"><input type="checkbox" data-f="paid"${i.unpaid ? "" : " checked"}><span>Paid in full</span></label>` : "") + `<div class="full also" hidden></div></div>`;
  const group = ([t, name, hint]) => { const list = mine.filter(i => i.t === t); return `<div class="egrp" data-t="${t}"${list.length ? "" : " hidden"}><div class="ehead"><span>${name}${hint ? `<small>${hint}</small>` : ""}</span><span class="sum"></span><button type="button" class="btn sm" data-do="add" data-arg="${t}" aria-label="Add a line to ${name}">＋</button></div><div class="rows">${list.map(row).join("")}</div></div>`; };
  const rows = () => sh.$$(".erow").map(r => {
    const i = { el: r, n: val(r, "n"), a: num(val(r, "a")), t: r.closest(".egrp").dataset.t };
    if (i.t === "emi") { i.e = ($('[data-f="e"]', r) ? val(r, "e") : r.dataset.e) || undefined; i.label = i.e || r.dataset.label || i.n; }
    if (i.t === "card" && !val(r, "paid")) i.unpaid = true;
    return i;
  });
  /* the same counting as everywhere, with the lines as they are in the form right now */
  const count = () => {
    const list = rows(), items = tally_(list.filter(r => r.n || r.a), added), c = calc_(items, S.cfg.thresholds);
    sh.$(".tot").innerHTML = `<span>In ${inr(c.inc + c.bonus + c.carry)}</span><span>Out ${inr(c.exp)}</span>${c.inv ? `<span>Invested ${inr(c.inv)}</span>` : ""}<span style="color:${c.left < 0 ? "var(--danger-400)" : "var(--emerald-300)"}">Left ${inr(c.left)}</span><span style="color:var(--gold-300)">${c.pct.toFixed(1)}% ${"★".repeat(c.stars)}${"☆".repeat(3 - c.stars)}</span>`;
    sh.$$(".egrp").forEach(g => { $(".sum", g).textContent = inr(total(list.filter(r => r.t === g.dataset.t), r => r.a)); g.hidden = !$(".erow", g); });
    sh.$$('.chips [data-do="add"]').forEach(b => { b.hidden = !!sh.$(`.egrp[data-t="${b.dataset.arg}"] .erow`); });
    sh.$$(".also").forEach(x => { x.hidden = true; });
    items.filter(i => i.el && i.k).forEach(i => { const x = $(".also", i.el); x.textContent = [i.own === undefined || Math.round(i.own) === i.line ? "" : `You added ${inr2(i.own)} for this one by one. That counts instead.`, i.plus ? `You added ${inr2(i.plus)} on top of this.` : ""].filter(Boolean).join(" "); x.hidden = !x.textContent; });
  };
  const sh = openSheet({
    title: draft ? `Start ${mLong(k)}` : mLong(k),
    note: `${draft ? (draft.from ? `Your usual lines are copied from ${mName(draft.from)}. Change what is different, then save.` : "Type what comes in and what is fixed, then save.") + " Everyday spending is not here: add it as you spend." : "The fixed lines of this month."}<span class="tot"></span>`,
    body: `${GROUPS.map(group).join("")}<h3 class="sub2" style="margin-bottom:8px">Add a line</h3><div class="chips wrapped">${GROUPS.map(g => `<button type="button" class="fchip" data-do="add" data-arg="${g[0]}">＋ ${g[1]}</button>`).join("")}</div>
      ${added.length ? `<details class="sec" style="margin-top:12px"><summary>Added one by one<small>${plural(added.length, "entry", "entries")}</small></summary><div>${tally_([], added).map(i => `<div class="ownrow"><span>${esc(i.n)}${i.k > 1 ? ` <small style="color:var(--muted)">${plural(i.k, "entry", "entries")}</small>` : ""}</span><b>${MONEY_IN.includes(i.t) ? "+" : ""}${inr2(i.a)}</b></div>`).join("")}<p class="note" style="margin:10px 0 0">The totals above include these. You can change them in the list “Entries”.</p></div></details>` : ""}`,
    foot: `${draft ? "" : `<button class="btn ghost left" data-do="wipe">Delete month</button>`}<button class="btn gold" data-do="save">${draft ? `Start ${mName(k)}` : "Save"}</button>`,
    on: {
      add(t) { const g = sh.$(`.egrp[data-t="${t}"]`); $(".rows", g).insertAdjacentHTML("beforeend", row({ n: "", a: "", t })); sh.dirty = true; count(); $('.erow:last-child [data-f="n"]', g).focus(); },
      drop(arg, b) { b.closest(".erow").remove(); sh.dirty = true; count(); },
      input(e) { const x = e.target; if (x.dataset.f === "e" && e.type === "change") { const em = S.cfg.emis.find(y => y.id === x.value), r = x.closest(".erow"); r.dataset.label = ""; if (em && !val(r, "n")) $('[data-f="n"]', r).value = em.name; if (em && !num(val(r, "a"))) $('[data-f="a"]', r).value = em.amt.toLocaleString("en-IN"); } if (x.dataset.f === "a" && e.type === "change" && num(x.value)) x.value = digits(num(x.value)); count(); },
      async save(arg, b) {
        const list = rows(), blank = list.find(r => r.a && !r.n);
        if (blank) return sh.say(`Give the line with ${inr(blank.a)} a name.`, $('[data-f="n"]', blank.el));
        const st = await sh.run(b, "Saving…", () => call("saveMonth", k, list.filter(r => r.n).map(({ el, ...i }) => i)));
        if (st) { S.sel = k; settle(st, `${mName(k)} ${draft ? "started" : "saved"}`, k, !!draft); } /* the stars of a month that has only just begun are no reason to cheer */
      },
      wipe(arg, b) { twice(b, "Tap again to delete it", async () => { const st = await sh.run(b, "Deleting…", () => call("deleteMonth", k)); if (st) settle(st, `${mName(k)} deleted`); }); }
    }
  });
  count();
}

/* ---------- Settings ---------- */
const ICONS = ["💳", "🏠", "🚗", "🏍️", "📱", "💻", "🎓", "💍", "🏥", "🛋️", "📺", "🧊", "✈️", "👪", "🛡️", "🐉"];
function settings(open) {
  const cfg = S.cfg, st = S.st, lead = open || "";
  const sec = (id, title, small, body) => `<details class="sec" data-sec="${id}"${lead === id ? " open" : ""}><summary>${title}<small>${small || ""}</small></summary><div>${body}</div></details>`;
  const card = (kind, was, body) => `<div class="ecard" data-kind="${kind}" data-was="${esc(was || "")}">${body}</div>`, top = (label, input, what) => `<div class="top">${field(label, input)}<button type="button" class="x" data-do="drop" style="align-self:end" aria-label="Remove ${esc(what || "this")}">✕</button></div>`;
  const month = (f, v) => `<input type="month" data-f="${f}" value="${esc(v || "")}" placeholder="2026-11">`, dayBox = (f, v) => text(f, v || "", 'inputmode="numeric" maxlength="2" placeholder="5"');
  const people = () => sh ? sh.$$('.ecard[data-kind="ally"]').map(c => val(c, "name")).filter(Boolean) : cfg.allies.map(a => a.name);
  const emiCard = e => card("emi", e.id, top("Name", text("name", e.name, 'maxlength="40" placeholder="Laptop EMI"'), e.name) + `<div class="fgrid">${field("₹ a month", money("amt", e.amt))}${field("Due day", dayBox("dueDay", e.dueDay))}${field("First month", month("start", e.start))}${field("Last month", month("end", e.end))}
    ${field("Icon", `<select data-f="icon">${options([...new Set([e.icon || "💳", ...ICONS])], e.icon || "💳")}</select>`)}${field("Paid back by", `<select data-f="by">${options([["", "Nobody"], ...new Set([...people(), e.by].filter(Boolean))], e.by)}</select>`)}</div>`);
  const cardCard = c => card("card", c.n, top("Name", text("n", c.n, 'maxlength="40" placeholder="Axis card"'), c.n) + `<div class="fgrid">${field("Due day", dayBox("dueDay", c.dueDay))}</div>`);
  const allyCard = a => card("ally", a.name, top("Name", text("name", a.name, 'maxlength="40"'), a.name) + `<div class="fgrid">${field("Usual ₹ a month", money("amt", a.amt))}${field("Who sends it", `<select data-f="dir">${options([["in", "They send me"], ["out", "I send them"]], a.dir)}</select>`)}${field("What for", text("note", a.note, 'maxlength="80" placeholder="Share of the rent"'), "", true)}</div>`);
  const limitCard = l => card("limit", l.c, `<div class="top">${field("Kind", `<select data-f="c">${options([...new Set([...S.st.cats, l.c].filter(Boolean))], l.c)}</select>`)}${field("₹ a month", money("a", l.a))}<button type="button" class="x" data-do="drop" style="align-self:end" aria-label="Remove the limit${l.c ? ` for ${esc(l.c)}` : ""}">✕</button></div>`);
  const blank = { limit: () => limitCard({}), emi: () => emiCard({ start: todayKey() }), card: () => cardCard({}), ally: () => allyCard({ dir: "in" }) };
  const list = (kind, cards, add) => `<div class="list">${cards}</div><button type="button" class="btn sm" data-do="more" data-arg="${kind}">＋ ${add}</button>`;
  const n = f => money(f, cfg[f] !== undefined ? cfg[f] : cfg.goals[f]), star = i => text("star" + i, cfg.thresholds[i - 1], 'inputmode="decimal" maxlength="4"');
  let sh = null;
  const body = sec("goals", "Goals and limits", `${inrK(cfg.dailyLimit)} a month`, `<div class="fgrid">${field("Daily limit (₹ a month)", n("dailyLimit"), "Market quest")}${field("Keep at least (₹ a month)", n("vaultTarget"), "Vault quest")}${field("Emergency fund saved", n("emergencySaved"))}${field("Emergency fund target", n("emergencyTarget"))}${field("Investment milestone", n("investTarget"))}${field("Invested before this app", n("investBefore"))}</div>`) +
    sec("stars", "Stars", cfg.thresholds.join(", ") + "%", `<p>The share of your regular income you must save for each star.</p><div class="fgrid" style="grid-template-columns:repeat(3,minmax(0,1fr))">${field("1★ from %", star(1))}${field("2★ from %", star(2))}${field("3★ from %", star(3))}</div>`) +
    sec("emis", "EMIs", cfg.emis.length || "none yet", `<p>Each EMI is an army. It is defeated after its last month.</p>${list("emi", cfg.emis.map(emiCard).join(""), "Add an EMI")}${st.hints.length ? ` <button type="button" class="btn sm" data-do="hints">＋ Add ${plural(st.hints.length, "EMI")} from your months</button>` : ""}`) +
    sec("cards", "Credit cards", cfg.cards.length || "none yet", `<p>Name and due day are enough. The app never needs a card number.</p>${list("card", cfg.cards.map(cardCard).join(""), "Add a card")}`) +
    sec("limits", "Limits for kinds", cfg.limits.length || "none yet", `<p>The most you want to spend on a kind in one month. Only where you want one.</p>${list("limit", cfg.limits.map(limitCard).join(""), "Add a limit")}`) +
    sec("people", "People", cfg.allies.length || "none yet", `<p>Someone who pays you back, or someone you support. A new amount counts from this month on.</p>${list("ally", cfg.allies.map(allyCard).join(""), "Add a person")}`) +
    sec("data", "Your numbers", cfg.sample ? "sample entries" : "", `<p>${WHERE[Store.kind]}</p>
      <h3 class="sub2">Bring in</h3>${cfg.sheet && !cfg.sample ? `<p>${sheetWords(cfg.sheet)}</p>` : ""}<div class="chips wrapped">${cfg.sheet && cfg.sheet.kind === "google" ? `<button type="button" class="btn sm gold" data-do="reread">Refresh my sheet</button><button type="button" class="btn sm" data-do="detach">Detach it</button>` : ""}<button type="button" class="btn sm" data-do="way" data-arg="excel">Excel file</button><button type="button" class="btn sm" data-do="way" data-arg="google">Google Sheet</button><button type="button" class="btn sm" data-do="way" data-arg="sample">Sample entries</button></div>
      <h3 class="sub2">Keep a copy</h3><p>A backup is one file with everything in it, locked with a password you choose. Keep one from time to time, for example in iCloud Drive or Google Drive.</p><div class="chips wrapped"><button type="button" class="btn sm" data-do="backup">Save a backup</button><button type="button" class="btn sm" data-do="restore">Bring back a backup</button><button type="button" class="btn sm" data-do="days">Go back to an earlier day</button><button type="button" class="btn sm" data-do="excel">Export to Excel</button></div><input type="file" accept=".json,application/json" hidden aria-label="Backup file">
      <h3 class="sub2">Start over</h3><p>Clears ${cfg.sample ? "the sample entries" : "everything"} and begins with an empty kingdom.</p><div class="chips wrapped"><button type="button" class="btn sm danger" data-do="reset">Reset to zero</button></div>`) +
    sec("app", Store.kind === "cloud" ? "PIN and login" : "PIN or password", "", `<div class="chips wrapped"><button type="button" class="btn sm" data-do="safe">${HAS.devices ? "Devices, diary and protection" : "Diary and protection"}</button><button type="button" class="btn sm" data-do="pin">${KIND === "word" ? "Change password" : "Change PIN"}</button>${HAS.word ? `<button type="button" class="btn sm" data-do="word">Change the password of your login</button>` : ""}<button type="button" class="btn sm" data-do="lock">Lock now</button>${Store.kind === "cloud" ? `<button type="button" class="btn sm" data-do="out">Sign out on this device</button>` : Store.kind === "device" ? `<button type="button" class="btn sm" data-do="rescue">${Store.hasCode() ? "New rescue code" : "Get a rescue code"}</button>` : ""}</div><p style="margin:8px 0 0">${{ cloud: "A PIN with 6 digits, or a password if you want more. It is the same on all your devices. Forgot it? Press “Forgot?” on the PIN screen: a device that is still open allows a new one, or a setup code from your own Supabase project does.", home: "A PIN with 6 digits, or a password if you want more. It is the same on all your devices. Forgot it? Stop the app on your computer and type node start.js new-pin there. Your numbers stay.", device: "A PIN with 6 digits, or a password if you want more. Forgot it? Only the rescue code opens your kingdom again. Write it down and keep it away from this device." }[Store.kind]}</p>`);
  const read = () => {
    const get = (kind, f) => sh.$$(`.ecard[data-kind="${kind}"]`).map(f), old = e => cfg.emis.find(x => x.id === e) || {};
    return {
      settings: { dailyLimit: num(val(sh.el, "dailyLimit")), vaultTarget: num(val(sh.el, "vaultTarget")), emergencySaved: num(val(sh.el, "emergencySaved")), emergencyTarget: num(val(sh.el, "emergencyTarget")), investTarget: num(val(sh.el, "investTarget")), investBefore: num(val(sh.el, "investBefore")),
        star1: num(val(sh.el, "star1")), star2: num(val(sh.el, "star2")), star3: num(val(sh.el, "star3")) },
      emis: get("emi", c => { const e = { name: val(c, "name"), amt: num(val(c, "amt")), start: monthOf(val(c, "start")), end: monthOf(val(c, "end")), dueDay: num(val(c, "dueDay")) || null, icon: val(c, "icon"), by: val(c, "by"), was: c.dataset.was || undefined }, o = old(e.was); e.total = o.start === e.start && o.end === e.end ? o.total : null; return e; }),
      cards: get("card", c => ({ n: val(c, "n"), dueDay: num(val(c, "dueDay")) || null })),
      limits: get("limit", c => ({ c: val(c, "c"), a: num(val(c, "a")) })),
      allies: get("ally", c => ({ name: val(c, "name"), amt: num(val(c, "amt")), dir: val(c, "dir"), note: val(c, "note"), was: c.dataset.was || undefined }))
    };
  };
  const empty = (kind, f) => sh.$$(`.ecard[data-kind="${kind}"]`).find(f);
  const check = v => {
    if (!(v.settings.star1 > 0 && v.settings.star1 < v.settings.star2 && v.settings.star2 < v.settings.star3)) return sh.say("Each star needs a higher % than the one before it.", sh.$('[data-f="star2"]').parentNode);
    for (const c of sh.$$('.ecard[data-kind="emi"]')) {
      const start = monthOf(val(c, "start")), end = monthOf(val(c, "end")), name = val(c, "name"), at = f => $(`[data-f="${f}"]`, c).parentNode, how = f => val(c, f) ? " Type it like Jan 2027." : "";
      if (!name) return sh.say("Give this EMI a name.", at("name"));
      if (!num(val(c, "amt"))) return sh.say(`How much is ${name} each month?`, at("amt"));
      if (!start) return sh.say(`Which month did ${name} start?${how("start")}`, at("start"));
      if (!end) return sh.say(`Which month is the last one for ${name}?${how("end")}`, at("end"));
      if (end < start) return sh.say(`${name} ends before it starts.`, at("end"));
      if (v.emis.filter(e => sameName_(e.name, name)).length > 1) return sh.say(`Two EMIs are called ${name}. Give each its own name.`, at("name"));
    }
    const noName = empty("card", c => !val(c, "n")) || empty("ally", c => !val(c, "name"));
    const noLimit = empty("limit", c => !num(val(c, "a"))), twiceLimit = empty("limit", c => v.limits.filter(l => sameName_(l.c, val(c, "c"))).length > 1);
    if (noLimit) return sh.say("How much is the limit? Or remove it with ✕.", $('[data-f="a"]', noLimit).parentNode);
    if (twiceLimit) return sh.say(`${val(twiceLimit, "c")} has two limits. Keep one.`, $('[data-f="c"]', twiceLimit).parentNode);
    if (noName) return sh.say("Type a name here, or remove it with ✕.", $("label", noName));
    return true;
  };
  sh = openSheet({
    title: "Settings", note: { cloud: "Saved in your own database, so all your devices share them.", home: "Saved on your own computer.", device: "Saved on this device." }[Store.kind], body,
    foot: `<button class="btn gold" data-do="save">Save</button>`,
    on: {
      more(kind, b) { const l = $(".list", b.parentNode); l.insertAdjacentHTML("beforeend", blank[kind]()); sh.dirty = true; $("input:not([type=hidden])", l.lastElementChild).focus(); },
      drop(arg, b) { b.closest(".ecard").remove(); sh.dirty = true; },
      hints(arg, b) { $(".list", b.parentNode).insertAdjacentHTML("beforeend", st.hints.map(h => emiCard({ name: h.name, amt: h.amt, start: h.start })).join("")); b.remove(); sh.dirty = true; },
      pin() { pinPad("change"); },
      safe() { safetySheet(); }, days() { safetySheet("days"); }, word() { passwordSheet(); }, backup() { backupSheet(); },
      way(w) { sh.close(); if (w === "sample") sampleSheet(); else sourceSheet(w); }, reread() { sh.close(); reread(); }, detach(arg, b) { twice(b, "Tap again: forgets the link", () => sh.run(b, "One moment…", async () => settle(await call("bring", { settings: { sheet: null } }), "Detached. Your numbers stay."))); }, reset() { sh.close(); resetSheet(); }, rescue() { sh.close(); codeSheet(); },
      async excel() { if (!(await pinAgain("An Excel file can be read by everybody who has it."))) return; try { if (await keepFile(`my-finance-kingdom-${S.st.today}.xlsx`, Excel.everything(S.st, Kingdom), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")) toast("Excel file saved"); } catch (e) { sh.say(say(e)); } },
      restore(arg, b) {
        const pick = sh.$('input[type="file"]');
        pick.onchange = async () => {
          const file = pick.files[0]; pick.value = ""; sh.dirty = false; if (!file) return;
          if (file.size > 30e6) return sh.say(say(new Error("NO_BACKUP"))); let words = await file.text(); sh.say("");
          if (Safe.isLocked(words)) { words = await openFile(words); if (!words) return; }
          try { Kingdom.restorePatch(words); } catch (e) { return sh.say(say(e)); }
          b.textContent = "Tap again: replaces everything"; b.classList.add("danger");
          this.restore = async () => { const r = await sh.run(b, "Bringing it back…", () => call("restore", words)); if (r) settle(r, "Backup is back"); };
        };
        pick.click();
      },
      out(arg, b) { twice(b, "Tap again to sign out", async () => { sh.close(); await Store.signOut(); signedOut(); }); },
      lock() { sh.close(); lockUp(); },
      /* a person's new name also goes into the list "Paid back by" */
      input(e) {
        const c = e.target.closest('.ecard[data-kind="ally"]');
        if (!c || e.target.dataset.f !== "name") return;
        const was = c.dataset.now || c.dataset.was, name = val(c, "name");
        c.dataset.now = name;
        sh.$$('[data-f="by"]').forEach(s => { const v = s.value === was && was ? name : s.value; s.innerHTML = options([["", "Nobody"], ...new Set([...people(), v].filter(Boolean))], v); });
      },
      async save(arg, b) {
        const v = read(), out = { settings: {} };
        if (!check(v)) return;
        Object.keys(v.settings).forEach(f => { if (v.settings[f] !== start.settings[f]) out.settings[f] = v.settings[f]; });
        ["emis", "cards", "allies", "limits"].forEach(f => { if (JSON.stringify(v[f]) !== JSON.stringify(start[f])) out[f] = v[f]; });
        const r = await sh.run(b, "Saving…", () => call("saveSettings", out));
        if (r) settle(r, "Settings saved");
      }
    }
  });
  const start = read();
  if (open === "emis" && st.hints.length) { sh.$('[data-do="hints"]').click(); sh.dirty = false; }
  const part = lead && sh.$(`[data-sec="${lead}"]`);
  if (part) requestAnimationFrame(() => { part.scrollIntoView({ block: "start" }); sh.$(".sheet").scrollTop -= 90; });
}

/* ---------- Ask Muse ---------- */
function copyText(t) {
  const a = document.createElement("textarea");
  a.value = t; a.setAttribute("readonly", ""); a.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
  (sheets.length ? sheets[sheets.length - 1].el : document.body).appendChild(a); a.select(); a.setSelectionRange(0, t.length);
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (e) { /* the newer way below */ }
  a.remove();
  return ok ? Promise.resolve(true) : navigator.clipboard ? navigator.clipboard.writeText(t).then(() => true, () => false) : Promise.resolve(false);
}
/* On an iPhone or iPad the share menu asks where to keep the file, on a computer it goes to the downloads. */
async function keepFile(name, words, type = "application/json") {
  const file = new File([words], name, { type });
  if (type !== "text/calendar" && matchMedia("(pointer: coarse)").matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === "AbortError") return false; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
async function muse() {
  const asks = ["Where did most of my money go this month?", `Can I spend ₹2,000 this weekend and stay in my daily limit?`, "What should I cut first to reach the next star?", "Which EMI ends next, and how much is free then?"];
  let numbers = "";
  const full = () => [val(sh.el, "q") || asks[0], numbers && val(sh.el, "with") ? "Here are my numbers:\n" + numbers : ""].filter(Boolean).join("\n\n");
  const link = () => { sh.$("a.gold").href = "https://wa.me/?text=" + encodeURIComponent(full()); };
  const sh = openSheet({
    title: "Ask Muse", note: "Opens WhatsApp with your question ready. Pick your Muse chat there, then press send.",
    body: `<div class="chips wrapped">${asks.map(a => `<button type="button" class="fchip" data-do="ask" data-arg="${esc(a)}">${esc(a)}</button>`).join("")}</div>
      ${field("Your question", `<textarea data-f="q" maxlength="500" placeholder="${esc(asks[0])}"></textarea>`)}
      <label class="check" style="margin-top:8px"><input type="checkbox" data-f="with"><span>Send this month's numbers with it, so Muse can answer</span></label>
      <p class="note">Muse is Meta's AI, so Meta gets what you send. It leaves this app as soon as you tap Open WhatsApp. Without the tick only your question is sent.</p>
      <details class="sec"><summary>See what is sent</summary><div><div class="pre">Getting your numbers…</div></div></details>
      `,
    foot: `<button class="btn" data-do="copy">Copy</button><a class="btn gold" href="#" target="_blank" rel="noopener">Open WhatsApp</a>`,
    on: {
      ask(q) { sh.$('[data-f="q"]').value = q; link(); },
      input() { sh.dirty = false; link(); },
      copy(arg, b) { copyText(full()).then(ok => { sh.say(ok ? "" : "This device did not allow copying."); if (ok) { b.textContent = "Copied ✓"; setTimeout(() => { b.textContent = "Copy"; }, 2000); } }); }
    }
  });
  link();
  try { numbers = Store.museText(); sh.$(".pre").textContent = numbers; } catch (e) { sh.$(".pre").textContent = say(e); }
  link();
}
/* =====================================================================
   8b. WHERE YOUR NUMBERS COME FROM
   Sample entries, an Excel file, a Google Sheet, a backup, or from zero. The first start shows it in front of the gate, later it is in Settings.
   ===================================================================== */
const WAYS = {
  sample: ["🏰", "Sample entries", "Look around first, reset to zero later"],
  excel: ["📗", "My Excel file", "Our sheet, or a list of your own"],
  google: ["📄", "My Google Sheet", "Paste its link, refresh it any time"],
  zero: ["✏️", "From zero", "Type everything yourself"],
  backup: ["💾", "My backup", ""]
};
const WHERE = { cloud: "Your numbers are in your own database.", home: "Your numbers are on your own computer, in the folder my-kingdom-data. A copy is kept there for every day.", device: "Your numbers are only on this device, in this browser. Nobody else has them, so keep a backup." };
const wayButtons = (list, act) => `<div class="ways">${list.map(w => `<button type="button" class="way" ${act(w)}><span class="wi" aria-hidden="true">${WAYS[w][0]}</span><span><b>${WAYS[w][1]}</b><small>${WAYS[w][2]}</small></span></button>`).join("")}</div>`;
const sheetWords = s => `${s.kind === "google" ? "Attached: your Google Sheet" : `From your Excel file${s.name ? ` “${esc(s.name)}”` : ""}`}${s.at ? `, read on ${dShort(s.at.slice(0, 10))}` : ""}.${s.kind === "google" ? " What stands in the sheet wins, and what you typed here stays. The app never writes into your sheet." : ""}`;
async function readGoogle(link) {
  let r; try { r = await fetch("/api/sheet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ link }) }); } catch (e) { throw new Error("failed to fetch"); }
  if (!r.ok) { const a = await r.json().catch(() => null); throw new Error((a && a.error) || "NO_READER"); } return Sheet.read(await r.arrayBuffer());
}
/*
 * One way, drawn into el. use: the buttons at the end, [words, look, what to do with the save]. back: where "Back" leads.
 * Nothing changes before the last button is pressed.
 */
function source(el, way, { use, back }) {
  let link = S.cfg && S.cfg.sheet && S.cfg.sheet.link || "", busy = false, save = null, locked = ""; const head = t => (back ? `<h2>${t}</h2>` : ""), foot = `<div class="err" role="alert"></div>${back ? `<button type="button" class="link" data-s="back">Back</button>` : ""}`;
  const START = {
    excel: () => `${head("My Excel file")}<p>Two kinds work: our own sheet, or any list of yours with a <b>date</b> and an <b>amount</b> in each row.</p><button type="button" class="btn gold" data-s="pick">Choose the file</button><a class="link" href="/sheet/my-finance-sheet.xlsx" download>Get our empty sheet</a><p class="hint">From Google Sheets or Numbers? Save it there as an Excel file (.xlsx) first.</p>`,
    google: () => `${head("My Google Sheet")}<ol><li>Open your sheet and press <b>Share</b>.</li><li>Set <b>General access</b> to <b>Anyone with the link</b>, then <b>Copy link</b>.</li><li>Paste it here.</li></ol>${field("Link of your sheet", `<input data-f="link" type="url" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="https://docs.google.com/spreadsheets/…" value="${esc(link)}">`)}<button type="button" class="btn gold" data-s="google">Read my sheet</button><p class="hint">Whoever has the link can see the sheet while it is shared. You can switch that off again afterwards. ${{ home: "Your computer reads it straight from Google.", cloud: "Your own server reads it straight from Google.", device: "The server of this website fetches it from Google for you and keeps nothing." }[Store.kind]} More private: download it as an Excel file.</p>`,
    backup: () => `${head("My backup")}<p>Choose the file you saved with <b>Save a backup</b>. Its name starts with my-finance-kingdom.</p><button type="button" class="btn gold" data-s="pick">Choose the file</button>`
  };
  const draw = (html, words) => { el.innerHTML = html + foot + `<input type="file" hidden aria-label="${WAYS[way][1]}" accept="${way === "backup" ? ".json,application/json" : ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}">`; if (words) $(".err", el).textContent = words; landFit(); };
  const again = way === "google" ? `<button type="button" class="btn" data-s="start">Try again</button>` : `<button type="button" class="btn" data-s="pick">Choose another file</button>`;
  const show = (r, from) => {
    if (!r.patch) { const n = r.problems.length; return draw(`${head("Almost")}<p>${n === 1 ? "One thing needs" : `${n} things need`} a look. Nothing was changed.</p><ul>${r.problems.slice(0, 40).map(x => `<li>${esc(x)}</li>`).join("")}${n > 40 ? `<li>and ${n - 40} more</li>` : ""}</ul>${again}`); }
    if (from) r.patch = Sheet.mark(r.patch, from); const left = r.left || [];
    draw(`${head("Found")}<p>${r.words || `Found in your sheet: ${esc(Sheet.inWords(r.found))}.`}</p>${r.simple ? `<p class="hint">Read from ${esc(r.simple)}: a list of your own, so every row became one entry. Your EMIs, cards and goals you add later in Settings.</p>` : ""}${left.length ? `<p class="hint">${plural(left.length, "row")} left out, because there is no date or no amount: ${left.slice(0, 12).join(", ")}${left.length > 12 ? " …" : ""}.</p>` : ""}${use.map(([w, look], i) => `<button type="button" class="btn ${look}" data-s="use" data-i="${i}">${w}</button>`).join("")}`);
    save = r.patch;
  };
  const found = words => { const p = Kingdom.restorePatch(words), n = Object.keys(p.months).length; show({ patch: p, words: `Found in your backup: ${plural(n, "month")}, ${plural(p.entries.length, "entry", "entries")}.` }); };
  el.onkeydown = e => { const b = e.key === "Enter" && e.target.matches("input") && $('[data-s="open"], [data-s="google"]', el); if (b) { e.preventDefault(); b.click(); } };
  const wait = async (b, f) => { if (busy) return; busy = true; const label = b.innerHTML; b.disabled = true; b.textContent = "Reading…"; $(".err", el).textContent = ""; try { await f(); } catch (e) { const x = $(".err", el); if (x) x.textContent = say(e); } finally { busy = false; if (b.isConnected) { b.disabled = false; b.innerHTML = label; } } };
  el.onclick = e => {
    const b = e.target.closest("[data-s]"); if (!b || busy) return; const what = b.dataset.s;
    if (what === "back") return back(); if (what === "start") return draw(START[way]());
    if (what === "pick") { const pick = $('input[type="file"]', el); pick.onchange = () => { const file = pick.files[0]; pick.value = ""; if (file) wait(b, async () => { if (file.size > (way === "backup" ? 30e6 : 12e6)) throw new Error(way === "backup" ? "NO_BACKUP" : "BIG_SHEET"); if (way === "backup") { const words = await file.text(); if (!Safe.isLocked(words)) return found(words); locked = words; return draw(`${head("My backup")}<p>This file is locked. Type the password you chose for it.</p><div class="fgrid">${passField("key", "Password of this file", 'autocomplete="off"')}</div><button type="button" class="btn gold" data-s="open">Open</button>`); } let r; try { r = await Sheet.read(await file.arrayBuffer()); } catch (x) { throw new Error(/BIG_SHEET/.test(x.message) ? "BIG_SHEET" : "NO_SHEET"); } show(r, { kind: "excel", name: file.name.slice(0, 80) }); }); }; return pick.click(); }
    if (what === "open") { const w = $('[data-f="key"]', el).value; if (!w) { $(".err", el).textContent = "Type the password first."; return; } return wait(b, async () => found(await Safe.open(locked, w))); }
    if (what === "google") { link = val(el, "link"); if (!link) { $(".err", el).textContent = "Paste the link of your sheet first."; return; } return wait(b, async () => show(await readGoogle(link), { kind: "google", link })); }
    if (what === "use") { const [, , f, ask] = use[+b.dataset.i]; if (ask) twice(b, ask, () => wait(b, () => f(save))); else wait(b, () => f(save)); }
  };
  draw(START[way]());
}
/* the same in a form inside the app */
function sourceSheet(way) {
  const full = !!(S.sel && !S.cfg.sample), sh = openSheet({ title: WAYS[way][1], note: full ? "" : "Then your kingdom shows your own numbers.", body: `<div class="source"></div>`, foot: "", on: {} });
  const go = async (p, words) => { const st = await call("bring", p); sh.dirty = false; sh.close(); S.sel = null; settle(st, words || "Your numbers are in"); };
  const add = p => { const { patch, added, same } = Sheet.join(Store.raw(), p); return go(patch, p.entries.length ? `${plural(added, "new entry", "new entries")}${same ? `, ${same} ${same === 1 ? "was" : "were"} here already` : ""}` : ""); };
  source($(".source", sh.el), way, { use: full ? [["Add to what is here", "gold", add], ["Replace everything", "", p => go(p), "Tap again: replaces everything here"]] : [["Use these numbers", "gold", p => go(p)]] });
}
async function sampleSheet() {
  const go = async () => { const st = await call("bring", await Sample.load()); S.sel = null; settle(st, "The sample entries are in"); }; if (!S.sel || S.cfg.sample) { try { await go(); } catch (e) { toast(say(e)); } return; }
  openSheet({ title: "Sample entries", note: "They replace everything in your kingdom. Save a backup first if you want your numbers back later.", body: `<div class="chips wrapped"><button type="button" class="btn sm" data-do="backup">Save a backup</button></div>`, foot: `<button class="btn gold" data-do="go">Use the sample entries</button>`, on: { backup() { backupSheet(); }, go(a, b, sh) { twice(b, "Tap again: replaces everything", () => sh.run(b, "One moment…", go)); } } });
}
/* reads the attached Google Sheet once more */
async function reread() {
  const at = S.cfg.sheet; if (!at || at.kind !== "google") return sourceSheet("google"); toast("Reading your sheet…");
  try { const r = await readGoogle(at.link); if (!r.patch) { const n = r.problems.length; openSheet({ title: "Your Google Sheet", note: `${n === 1 ? "One thing needs" : `${n} things need`} a look. Nothing was changed.`, body: `<div class="source"><ul>${r.problems.slice(0, 40).map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>`, foot: "", on: {} }); return; }
    settle(await call("bring", Sheet.join(Store.raw(), Sheet.mark(r.patch, { kind: "google", link: at.link })).patch), `Your sheet is up to date: ${Sheet.inWords(r.found)}`); } catch (e) { toast(say(e)); }
}
/* everything back to zero. The PIN stays. */
function resetSheet() {
  const own = !S.cfg.sample && !!S.sel;
  openSheet({
    title: "Reset to zero", note: own ? "This deletes everything in your kingdom: months, entries, EMIs, goals and treasures. Your PIN stays." : "This clears the sample entries. Your PIN stays.",
    body: own ? `<p>You may want your numbers back one day? Then save a backup first.</p><div class="chips wrapped"><button type="button" class="btn sm" data-do="backup">Save a backup</button></div>` : `<p>After that your kingdom is empty, and you choose how to fill it.</p>`,
    foot: `<button class="btn" data-do="close">Cancel</button><button class="btn gold" data-do="go">Reset to zero</button>`,
    on: { backup() { backupSheet(); }, go(a, b, sh) { const f = async () => { const st = await sh.run(b, "One moment…", () => call("bring", { clean: true })); if (st) { S.sel = null; UI.filter = "all"; UI.cat = UI.quick = ""; lastAch = null; settle(st, "Everything is at zero"); } }; if (own) twice(b, "Tap again: delete everything", f); else f(); } }
  });
}
/* the code that opens this kingdom when the PIN is forgotten */
async function codeSheet() {
  if (!(await pinAgain("Whoever has this code can open your kingdom."))) return; let code; try { code = await Store.rescueCode(); } catch (e) { return toast(say(e)); }
  openSheet({ title: "Your rescue code", note: "Write it down and keep it away from this device. If you forget your PIN, press Forgot? and type this code. It is shown only now. A new code makes the old one useless.", body: `<div class="codebox">${code}</div>`, foot: `<button class="btn" data-do="copy">Copy</button><button class="btn gold" data-do="close">I wrote it down</button>`, on: { copy(a, b) { copyText(code).then(ok => { b.textContent = ok ? "Copied ✓" : "Not allowed here"; }); } } }); drawAdvice();
}

/* =====================================================================
   9. LOGIN, NEW DEVICES, PIN AND LOCK
   ===================================================================== */
let pad = null, asked = null; /* asked: the question to the store what this device still needs, while the PIN screen is there already */
/* What opens the kingdom: "6" digits, a password ("word"), or "4" digits from the first version. OLD: the database still has the very first setup.sql.
   free: a new PIN may be chosen right now, because a code was just used or another device allowed it. */
let KIND = memo.get("pin-kind") || "4", OLD = false, free = false;
const kindIs = k => { if (k !== KIND) { KIND = k; memo.set("pin-kind", k); if (pad && pad.again) pad.again(); } };
const know = d => { OLD = Store.kind === "cloud" && !d.kind; free = !!d.may && d.pin; if (d.pin) kindIs(d.kind || "4"); return d; };
const askDoor = () => { asked = Store.door().then(know); asked.catch(() => { /* the next answer says it */ }); return asked; };
const pinWord = () => (KIND === "word" ? "password" : "PIN");
/* What this device still needs, one after the other: the code of the authenticator app, another device that allows it, the PIN. */
function goOn(d, forgot) {
  know(d);
  if (d.code) return proofCard();
  if (d.ok === false) return d.refused ? refusedCard(d.why) : waitCard(d.number);
  pinPad(!d.pin || (forgot && (OLD || free)) ? "create" : "enter");
}
/* The PIN screen is there at once. What the store says about this device comes a moment later. */
function gate() {
  pinPad("enter"); const first = pad;
  askDoor().then(d => { if (pad === first && (d.code || d.ok === false || !d.pin)) goOn(d); }, e => { if (/SIGNED_OUT/.test(e.message) && pad === first) signedOut(); });
}

/* One step of the login on a card of its own. fields: what is inside. send: what the gold button does. links: [name, label, what it does] */
function card({ title, note, fields = "", gold, send, links = [], every, castle = "🏰" }) {
  if (pad) pad.close();
  const ov = document.createElement("div"); let busy = false, timer = 0;
  ov.className = "ov lockov";
  ov.innerHTML = `<form class="sheet lock login" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1" novalidate><div class="castle" aria-hidden="true">${castle}</div><h2>${esc(title)}</h2><p class="note">${note}</p><div class="fgrid">${fields}</div><div class="err" role="alert"></div>${gold ? `<button class="btn gold" type="submit">${gold}</button>` : ""}${links.map(([id, label]) => `<button class="link" type="button" data-k="${id}">${label}</button>`).join("")}</form>`;
  const me = pad = { login: true, el: ov, close() { clearInterval(timer); ov.remove(); if (pad === me) pad = null; hold(); }, say(words) { $(".err", ov).textContent = words || ""; } };
  const run = async f => { if (busy) return; const b = $(".gold", ov), label = b && b.textContent; busy = true; if (b) { b.disabled = true; b.textContent = "One moment…"; } me.say(""); try { await f(me); } catch (x) { if (pad === me) { me.say(say(x)); if (/SIGNED_OUT/.test(x.message)) return signedOut(); } } finally { busy = false; if (pad === me && b) { b.disabled = false; b.textContent = label; } } };
  $("form", ov).addEventListener("submit", e => { e.preventDefault(); if (send) run(send); });
  links.forEach(([id, , f]) => $(`[data-k="${id}"]`, ov).addEventListener("click", () => run(f)));
  if (every) timer = setInterval(() => { if (!busy && !document.hidden) every(me).catch(() => { /* the next time */ }); }, 3000);
  document.body.appendChild(ov); hold(); landGate(); const first = $("input", ov);
  if (first && !matchMedia("(pointer: coarse)").matches) first.focus({ preventScroll: true }); else $(".sheet", ov).focus({ preventScroll: true });
  return me;
}
const askFor = (f, label, more) => `<label class="f wide">${label}<input data-f="${f}" ${more}></label>`, SIX = 'inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123 456"', six = v => v.replace(/\D/g, ""), CODE = 'autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-EFGH-JKMN" maxlength="20"';
const leave = async () => { await Store.signOut(); loginCard("login"); }, toPin = () => [["pin", `Back to the ${pinWord()}`, () => pinPad("enter")]];

/* Your own cloud: the login. You see it once on every device, and again after seven days without use or signing out. mode forgot: only for a database of the first version. */
function loginCard(mode, msg, gone) {
  const first = mode === "first", back = mode === "forgot", mail = pad && pad.el && val(pad.el, "email");
  const me = card({
    title: "My Finance Kingdom", note: first ? "For your first login, or a new password. The setup code comes from your own Supabase project." : back ? "Sign in with your password, then choose a new PIN." : "You do this once on this device. After that your PIN is enough.",
    fields: askFor("email", "Email", 'type="email" name="email" autocomplete="username" autocapitalize="none" spellcheck="false" inputmode="email" maxlength="200"') + askFor("password", first ? "New password (10 characters or more)" : "Password", `type="password" name="password" autocomplete="${first ? "new-password" : "current-password"}" maxlength="72"`) +
      (first ? askFor("code", "Setup code", `name="code" ${CODE}`) + codeHelp() + `<label class="check"><input type="checkbox" data-f="gone"${gone ? " checked" : ""}><span>I no longer have my authenticator app</span></label>` : ""),
    gold: first ? "Create my login" : "Sign in",
    async send(c) {
      const mail = val(c.el, "email"), word = $('[data-f="password"]', c.el).value, code = val(c.el, "code"); if (!mail || !word || (first && !code)) return c.say("Fill in every box.");
      const d = await (first ? Store.claim(mail, word, code, val(c.el, "gone")) : Store.signIn(mail, word)); if (pad === c) goOn(d, back);
    },
    links: [["other", first ? "I have a login already" : "First time here, or password forgotten?", () => loginCard(first ? "login" : "first")], ...(back ? toPin() : [])]
  });
  if (mail) $('[data-f="email"]', me.el).value = mail; me.say(msg);
}
/* Where a setup code comes from: only your own Supabase account can make one. */
const CODE_LINE = "select kingdom_private.new_setup_code();";
const codeHelp = () => `<details class="how"><summary>Where do I get the code?</summary><p>Open <a href="https://supabase.com/dashboard/project/${encodeURIComponent(new URL(window.KINGDOM.url).hostname.split(".")[0])}/sql/new" target="_blank" rel="noopener">your project in Supabase</a>, paste this line and press <b>Run</b>:</p><p class="line">${CODE_LINE}</p></details>`;

/* A second key: the code that the authenticator app shows. Asked for once at every login. */
function proofCard() {
  card({
    title: "Your second key", note: "Type the 6-digit code for My Finance Kingdom from your authenticator app. On an iPhone it is in the Passwords app.", castle: "🗝️",
    fields: askFor("proof", "Code", SIX), gold: "Go on",
    async send(c) { const v = six(val(c.el, "proof")); if (v.length !== 6) return c.say("Type all six digits."); const d = await Store.proof(v); if (pad === c) goOn(d); },
    links: [["lost", "I no longer have the app", () => loginCard("first", "", true)], ["out", "Cancel", leave]]
  });
}
/* A new device waits until another one of yours allows it. The number stands here and is typed there, so nobody can be allowed by mistake. */
function waitCard(number, pin) {
  const home = Store.kind === "home";
  return card({
    title: pin ? "Ask your other device" : "One more step", castle: "🛡️",
    note: home ? "Open My Finance Kingdom on the computer where it runs. It asks about this device. Type this number there, or into the window where it runs:" : `Open My Finance Kingdom on ${pin ? "a device where you still get in" : "a device you already use"}. It asks about this ${pin ? "request" : "device"}. Type this number there:`,
    fields: `<div class="bignum" role="img" aria-label="Number ${number}">${number}</div><p class="note waiting" role="status">Waiting for ${home ? "your computer" : "your other device"}…</p>`,
    async every(c) {
      const d = await Store.door().catch(e => { if (/SIGNED_OUT/.test(e.message) && pad === c) signedOut("That request is over. Sign in and try again."); throw e; }); if (pad !== c) return;
      if (pin && !d.number && !d.may) { forgotCard(); return pad.say("Your other device did not allow it, or nobody answered."); } if (d.refused) return goOn(d); if (d.number && d.number !== number) return waitCard(d.number, pin); if (pin ? d.may : d.ok || d.code) goOn(d, pin);
    },
    links: home ? [] : [["code", "Use a setup code instead", () => codeCard(pin)], ["out", pin ? `Back to the ${pinWord()}` : "Cancel", pin ? () => pinPad("enter") : leave]]
  });
}
/* Your own computer: this device is not let in right now. */
const WHY_NOT = { late: "Nobody answered for half an hour. Ask again when somebody is at the computer.", full: "Too many devices are asking right now. Answer them at the computer first, then ask again.", ten: "Ten wrong tries in a row. Ask again, and allow this device at the computer.", out: "Somebody threw this device out. If that was a mistake, ask again." };
const refusedCard = why => card({ title: "Not let in", castle: "🛡️", note: WHY_NOT[why] || "Somebody at the computer said that this is not you. If that was a mistake, ask again.", gold: "Ask again", async send(c) { const d = await Store.door(true); if (pad === c) goOn(d); } });
function codeCard(pin) {
  card({
    title: "Setup code", note: pin ? "With it you can choose a new PIN or password here, and all your numbers are still there." : "With it this device gets in without your other one.", castle: "📜",
    fields: askFor("code", "Setup code", CODE) + codeHelp(), gold: "Go on",
    async send(c) { const v = val(c.el, "code"); if (!v) return c.say("Type the code first."); const d = await Store.useCode(v); if (pad === c) goOn(d, true); },
    links: [["back", "Back", async () => { const d = await Store.door(); goOn(d); }]]
  });
}
/* The PIN is forgotten. On this device the rescue code helps, in your own cloud another device or a setup code, and on your own computer a command there. */
function forgotCard() {
  if (free) return pinPad("create", { back: false });
  if (OLD) return loginCard("forgot");
  const title = `Forgot your ${pinWord()}?`;
  if (Store.kind === "home") return card({ title, castle: "🔑", note: "Your kingdom lies on the computer that runs it. Go there, stop it with Ctrl + C, and type:", fields: `<div class="codebox" style="font-size:17px;letter-spacing:0">node start.js new-pin</div><p class="note">Then start it again and choose a new one. All your numbers stay.</p>`, links: toPin() });
  if (Store.kind === "device") return card({
    title, castle: "🔑", note: "Type your rescue code. Then you choose a new PIN or password, and all your numbers are still there.", fields: askFor("code", "Rescue code", CODE), gold: "Open with the code",
    async send(c) { const v = val(c.el, "code"); if (!v) return c.say("Type the code first."); const r = await Store.rescue(v); if (pad !== c) return; if (r.ok) return pinPad("create", { back: false }); c.say(r.wait ? tooMany(r.wait) : r.left ? `That is not the code. ${r.left} ${r.left === 1 ? "try" : "tries"} left.` : "That is not the code."); },
    links: [["over", "I have no code: start all over", c => { twice($('[data-k="over"]', c.el), "Tap again: deletes everything here", () => { Store.forget(); startCard("Everything here is cleared. A backup brings your numbers back."); }); }], ...toPin()]
  });
  if (!Store.safe()) return codeCard(true); /* a database without the list of devices */
  card({
    title, note: "Is My Finance Kingdom still open on another device of yours? Then it can allow a new one. If not, a setup code from your own Supabase project does it.", castle: "🔑",
    gold: "Ask my other device", async send(c) { const r = await Store.askPin(); if (pad === c) { if (r.ok) waitCard(r.number, true); else goOn(await Store.door()); } },
    links: [["code", "Use a setup code", () => codeCard(true)], ...toPin()]
  });
}
const tooMany = minutes => `Too many wrong tries. Wait ${minutes < 60 ? plural(minutes, "minute") : plural(Math.ceil(minutes / 60), "hour")}.`;

/* The very first start without a login: how do you want to begin? */
const onPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), installed = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
function startCard(msg) {
  if (pad) pad.close(); const ov = document.createElement("div"); ov.className = "ov lockov";
  ov.innerHTML = `<div class="sheet lock start" role="dialog" aria-modal="true" aria-label="Welcome to My Finance Kingdom" tabindex="-1"><div class="castle" aria-hidden="true">🏰</div><div class="source"></div></div>`;
  const el = $(".source", ov), me = pad = { start: true, close() { ov.remove(); if (pad === me) pad = null; hold(); } }, choose = words => {
    el.innerHTML = `<h2>My Finance Kingdom</h2><p class="note">How do you want to start?</p>${wayButtons(["sample", "excel", "google", "zero"], w => `data-w="${w}"`)}<div class="err" role="alert"></div><button type="button" class="link slim" data-w="backup">I have a backup</button>${Store.kind === "device" && onPhone && !installed() ? `<p class="hint">For your own numbers first press <b>Share</b>, <b>Add to Home Screen</b>, and open it from there. Safari forgets pages you rarely visit.</p>` : ""}`;
    $(".err", el).textContent = words || ""; landFit();
    el.onclick = async e => {
      const b = e.target.closest("[data-w]"), w = b && b.dataset.w; if (!w) return; if (w === "zero") return pinPad("create", {}); if (w !== "sample") return source(el, w, { back: () => choose(), use: [["Continue", "gold", p => pinPad("create", { save: p })]] });
      b.disabled = true; try { const p = await Sample.load(); if (pad === me) pinPad("create", { save: p, once: true }); } catch (x) { if (pad === me) choose(say(x)); }
    };
  };
  document.body.appendChild(ov); choose(msg); hold(); landGate(); $(".sheet", ov).focus({ preventScroll: true });
}
/* The login of this device has ended: here, or because you signed out. Nothing of the numbers stays on the screen. */
function signedOut(msg) {
  if (pad && (pad.login || pad.start) && !msg) return;
  S.locked = true; S.sel = null; UI.quick = UI.quickId = ""; NET.run += 1; NET.state = "ok";
  sheets.slice().forEach(x => x.close()); partyOver(); wipe();
  document.body.classList.add("locked"); landClear();
  if (Store.kind === "cloud") loginCard("login", msg); else startCard(msg);
}

/*
  What opens the kingdom: a PIN, or a password for those who want more. enter: opens it. create: the first one, or a new one after "Forgot?".
  change: from Settings. sure: once more, before something big.
  at the first start: save: the numbers to begin with, once: a PIN for the sample entries is typed only once, back: false when there is no way back
  for sure: why: the reason, then: gets true or false
*/
function pinPad(mode, { save, once = false, back = true, why, then } = {}) {
  const begin = arguments.length > 1 && mode === "create" && Store.kind !== "cloud" && back;
  if (pad) pad.close();
  const over = mode === "change" || mode === "sure", ov = document.createElement("div");
  let step = 0, pin = "", got = [], busy = false, word = false /* the new one is a password */, drawn = "";
  const old = () => mode === "enter" || mode === "sure" || (over && !step), wordy = () => (old() ? KIND === "word" : word), long = () => (old() ? +KIND || 6 : OLD ? 4 : 6), steps = () => (mode === "enter" || mode === "sure" || (mode === "create" && once) ? 1 : over ? 3 : 2), again = () => step > (over ? 1 : 0);
  const title = () => {
    if (mode === "enter") return [wordy() ? "Enter your password" : "Enter your PIN", "Your kingdom is locked."];
    if (mode === "sure") return [wordy() ? "Your password once more" : "Your PIN once more", why || "This is a big step, so the app asks again."];
    if (old()) return [wordy() ? "Your password now" : "Your PIN now", "Type the old one first."];
    if (again()) return [over ? (word ? "New password once more" : "New PIN once more") : "Type it once more", "Just to be sure."];
    return word ? [over ? "New password" : "Choose a password", "8 characters or more. The longer, the safer."] : [once ? `Choose any ${long()} digits` : over ? "New PIN" : "Choose a PIN", once ? "They are the PIN of your kingdom." : `${long()} digits. You type it each time you open the app.`];
  };
  const away = () => (over ? ["cancel", "Cancel"] : begin ? ["start", "Back"] : ["help", "Forgot?"]);
  const PAD = () => `<div class="dots" role="img"></div><div class="err" role="alert"></div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-k="${n}">${n}</button>`).join("")}<button type="button" class="txt" data-k="${away()[0]}">${away()[1]}</button><button type="button" data-k="0">0</button><button type="button" data-k="back" aria-label="Delete the last digit">⌫</button></div><button type="button" class="link" data-k="word">Use a password instead</button>`;
  const WORD = () => `<form novalidate><input name="username" autocomplete="username" value="My Finance Kingdom" aria-label="Name" tabindex="-1" hidden><label class="f wide">Password<input data-f="word" type="password" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="72"></label><div class="err" role="alert"></div><button type="submit" class="btn gold"></button></form><button type="button" class="link" data-k="${away()[0]}">${away()[1]}</button><button type="button" class="link" data-k="digits">Use ${long()} digits instead</button>`;
  ov.className = `ov lockov${over ? " change" : ""}`;
  ov.innerHTML = `<div class="sheet lock" role="dialog" aria-modal="true" aria-label="PIN" tabindex="-1"><div class="castle" aria-hidden="true">🏰</div><h2></h2><p class="note" style="min-height:18px;margin:6px 0 0"></p><div class="keys"></div></div>`;
  const lamps = n => { if (!over) landLamps(n); }; /* four lamps at the gate, the last one with the last digit */
  const draw = (msg, note) => {
    const w = wordy(), n = long(), look = w ? "word" : "pad", choosing = !old() && !again(); if (drawn !== look) { drawn = look; $(".keys", ov).innerHTML = w ? WORD() : PAD(); $(".sheet", ov).classList.toggle("words", w); }
    $("h2", ov).textContent = title()[0]; $(".note", ov).textContent = note || title()[1]; $(".err", ov).textContent = msg || "";
    if (w) {
      const i = $('[data-f="word"]', ov), b = $(".gold", ov); if (!pin) i.value = ""; i.autocomplete = old() ? "current-password" : "new-password"; i.disabled = b.disabled = busy; b.textContent = busy ? "One moment…" : mode === "enter" ? "Open" : mode === "sure" ? "Go on" : step === steps() - 1 ? "Save" : "Next"; lamps(Math.min(4, Math.floor(i.value.length / 2)));
    } else {
      const d = $(".dots", ov); if (d.children.length !== n) d.innerHTML = "<i></i>".repeat(n); $$("i", d).forEach((x, i) => x.classList.toggle("on", i < pin.length));
      d.setAttribute("aria-label", `${pin.length} of ${n} digits`); d.classList.toggle("wait", busy); $(".pad", ov).classList.toggle("wait", busy); lamps(Math.floor(pin.length * 4 / n));
    }
    const help = $('[data-k="help"]', ov), swap = $('[data-k="word"], [data-k="digits"]', ov); if (help) help.style.visibility = mode === "create" ? "hidden" : ""; swap.hidden = !choosing || OLD;
  };
  const typeHere = () => { const i = $('[data-f="word"]', ov); if (i && !busy) i.focus({ preventScroll: true }); };
  const fail = msg => { pin = ""; busy = false; draw(msg); const s = $(".sheet", ov); s.classList.remove("shake"); void s.offsetWidth; s.classList.add("shake"); if (wordy()) typeHere(); };
  const full = async () => {
    const last = step === steps() - 1;
    if (last && step && pin !== got[step - 1]) { step -= 1; got.length = step; return fail("Those two were different. Try again."); }
    if (!old() && !again() && !OLD && !Kingdom.pinKind(pin)) return fail(word && pin.length < 8 ? "A password needs at least 8 characters." : "That one is easy to guess. Choose another.");
    got[step] = pin;
    if (!last) { step += 1; pin = ""; draw(); if (wordy()) typeHere(); return; }
    busy = true; draw("", { enter: "Opening your kingdom…", create: "Setting up your kingdom…", sure: "One moment…" }[mode] || "Saving…");
    try {
      if (mode === "enter" && asked) { await asked.catch(() => {}); if (pad !== me) return; if (!wordy() && pin.length < long()) { busy = false; return draw(); } } /* the store may still be telling how long the PIN is */
      const r = mode === "change" ? await call("changePin", got[0], got[1]) : mode === "sure" ? await Store.ask("sure", [pin]) : await call(mode === "create" ? "createPin" : "unlock", pin);
      if (pad !== me) return;
      if (r.ok && mode === "sure") { me.close(); return then(true); }
      if (r.ok && mode !== "enter" && !OLD) { me.again = null; kindIs(word ? "word" : "6"); }
      if (r.ok && over) { me.close(); if (S.st) drawAdvice(); return toast(word ? "Password changed" : "PIN changed"); }
      if (r.ok && save) { try { r.state = await call("bring", save); } catch (e) { toast(say(e)); } if (pad !== me) return; }
      if (r.ok) return opened(r);
      if (r.out) { if (then) then(false); if (Store.kind === "home") { if (!S.locked) { lockUp(); return; } return goOn(await Store.door()); } return signedOut("Ten wrong tries in a row. Sign in again to show that it is you."); }
      if (r.new) return goOn(await Store.door());
      const msg = r.wait ? tooMany(r.wait) : r.left ? `Wrong ${old() || over ? pinWord() : "PIN"}. ${r.left} ${r.left === 1 ? "try" : "tries"} left.` : r.weak ? "That one is easy to guess. Choose another." : r.exists ? "You already have a PIN. Enter it." : r.create ? "" : "That did not work. Try again.";
      if (r.exists) mode = "enter"; if (r.create) mode = "create";
      step = 0; got = []; drawn = "";
      if (r.create) { pin = ""; busy = false; draw(); } else fail(msg);
    } catch (e) { if (pad === me) { step = 0; got = []; fail(say(e)); } if (mode === "sure" && /LOCKED|SIGNED_OUT/.test(e.message)) { then(false); if (/LOCKED/.test(e.message)) lockUp(); else signedOut(); } }
  };
  const press = k => {
    if (busy) return;
    if (k === "cancel") { me.close(); if (then) then(false); return; }
    if (k === "help") return forgotCard();
    if (k === "start") return startCard();
    if (k === "word" || k === "digits") { word = k === "word"; step = got.length = over ? 1 : 0; pin = ""; draw(); return word ? typeHere() : $(".sheet", ov).focus({ preventScroll: true }); }
    if (k === "back") { pin = pin.slice(0, -1); return draw(); }
    if (pin.length < long()) { pin += k; draw(); if (pin.length === long()) { busy = true; setTimeout(() => { busy = false; if (pin.length === long()) full(); }, 130); } }
  };
  const keyed = e => { if (e.key === "Escape" && over) return press("cancel"); if (wordy()) return; if (/^\d$/.test(e.key)) press(e.key); else if (e.key === "Backspace") press("back"); };
  const me = pad = { again: () => { if (!busy && old()) pin = wordy() ? "" : pin.slice(0, long()); draw(); }, close() { document.removeEventListener("keydown", keyed); ov.remove(); if (pad === me) pad = null; hold(); } };
  ov.addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (b) press(b.dataset.k); });
  ov.addEventListener("input", e => { if (e.target.dataset.f === "word") { pin = e.target.value.normalize("NFKC"); lamps(Math.min(4, Math.floor(pin.length / 2))); } });
  ov.addEventListener("submit", e => { e.preventDefault(); if (busy || !wordy()) return; pin = $('[data-f="word"]', ov).value.normalize("NFKC"); if (pin) full(); else draw("Type your password first."); });
  document.addEventListener("keydown", keyed);
  document.body.appendChild(ov); hold(); if (!over) landGate(); draw();
  if (wordy() && !matchMedia("(pointer: coarse)").matches) typeHere(); else $(".sheet", ov).focus({ preventScroll: true });
}
/* The PIN again, before something big. Answers with true or false. */
const pinAgain = why => new Promise(ok => pinPad("sure", { why, then: ok }));

function opened(r) {
  S.locked = false; S.usedAt = Date.now(); S.hiddenAt = 0; free = false;
  document.body.classList.remove("locked");
  if (pad) pad.close();
  take(r.state); sheets.forEach(x => document.body.appendChild(x.el)); hold(); landEnter(); render();
  Store.listen(heard); setTimeout(knocks, LAND.on ? 2600 : 0); /* first the way through the gate */
}
/* While the app is locked, nothing of the numbers is in the page. Open forms are put aside as they are, so nothing you typed is lost. */
function wipe() { sheets.forEach(x => x.el.remove()); $("#app").innerHTML = ""; S.st = S.cfg = null; S.months = {}; S.drawn = ""; }
function lockUp() {
  if (S.locked) return;
  S.locked = true; Store.lock(); NET.run += 1; NET.state = "ok";
  document.body.classList.add("locked");
  partyOver(); landClear(); wipe();
  gate(); /* another device may have changed the PIN, or thrown this one out */
}

/* =====================================================================
   9b. SAFETY: who may come in, what happened, and going back to an earlier day
   ===================================================================== */
const HAS = Store.has, when = t => clock(new Date(t).getTime());
const HAPPENED = { opened: "Opened", again: "Signed in again", asked: "Wanted to come in", allowed: "Allowed", refused: "Not let in", out: "Thrown out", wrong: "Wrong PIN or password", five: "Five wrong tries in a row", ten: "Ten wrong tries, thrown out", pin: "New PIN or password chosen", newpin: "Was allowed to choose a new PIN", forgot: "Asked for a new PIN", code: "A code was used", password: "The password of your login was changed", app: "Authenticator app set up", appoff: "Authenticator app removed", saved: "Saved something", month: "Month deleted", replaced: "Everything replaced, set to zero, or brought back" };
const happened = what => (Object.hasOwn(HAPPENED, what) ? HAPPENED[what] : "Something happened with your login");

/* Somebody wants to come in. Each request shows itself once, after that it waits in the notices. */
const shown = new Set();
function knocks() {
  const one = (Store.safety().asking || []).find(x => !x.code && !shown.has(x.id + x.at));
  if (one && !S.locked && !$(".ov") && !LAND.story) { shown.add(one.id + one.at); askSheet(one); }
}
function askSheet(one) {
  if (!one) return;
  const act = async (b, f) => { if (sh.busy) return; const label = b.textContent; sh.busy = true; b.disabled = true; b.textContent = "One moment…"; sh.say(""); try { await f(); } catch (e) { sh.say(say(e)); } finally { sh.busy = false; b.disabled = false; b.textContent = label; } };
  const over = (st, words) => { sh.busy = sh.dirty = false; sh.close(); if (st) settle(st, words); else toast(words); };
  const sh = openSheet({
    title: one.pin ? "A new PIN?" : "Is that you?", note: one.pin ? "One of your devices asks for a new PIN." : "A new device wants to open your kingdom.",
    body: `<div class="who"><span aria-hidden="true">${one.pin ? "🔑" : "🛡️"}</span><div><b>${esc(one.name)}</b><small>${when(one.at)}${one.ip ? ` · network ${esc(one.ip)}` : ""}</small></div></div>
      <p class="note" style="margin:0 0 12px">Say yes only if you are at that device right now. It shows a number. Type it here:</p>
      <label class="amt num2">${text("number", "", 'inputmode="numeric" maxlength="2" placeholder="00" aria-label="The number on the other device"')}</label>`,
    foot: `<button class="btn left danger" data-do="no">That is not me</button><button class="btn gold" data-do="yes">Allow</button>`,
    on: {
      yes: (a, b) => act(b, async () => { const n = val(sh.el, "number"); if (!/^\d\d$/.test(n)) return sh.say("Type the two digits that stand on the other device.", sh.$(".amt")); const r = await call("allow", one.id, +n); if (r.ok) return over(r.state, one.pin ? "A new PIN can be chosen there now" : `${one.name} may come in`); take(r.state); if (r.gone) return over(null, "That request is over"); sh.say(r.code ? "It has not given the code of your authenticator app yet." : `That is not the number on the other device. ${plural(r.left, "try", "tries")} left.`); }),
      no: (a, b) => act(b, async () => { over(await call("refuse", one.id), "It was not let in"); if (!one.pin && HAS.word) setTimeout(() => toast("If that was not you, change your password in Settings"), 3200); })
    }
  });
}

/* what each place keeps of earlier days */
const KEEPS = {
  cloud: "The database keeps how each day began, for the last 30 days on which something changed. The app cannot delete these copies.",
  home: "Your computer keeps how each day ended, for the last 30 days on which something changed. The files are in the folder copies, next to your numbers.",
  device: "This browser keeps how each day began, for the last 30 days on which something changed, locked like your numbers. If the browser forgets its data, these days are gone too. So keep a backup file as well."
};
const PICTURE = name => (/iPhone|Android/.test(name) ? "📱" : /iPad/.test(name) ? "📲" : "💻");
async function safetySheet(lead) {
  let d = null;
  const sec = (id, title, small, body, open) => `<details class="sec" data-sec="${id}"${open || lead === id ? " open" : ""}><summary>${title}<small>${small || ""}</small></summary><div>${body}</div></details>`;
  const row = (ok, title, words, button) => `<div class="srow ${ok ? "yes" : "no"}"><i aria-hidden="true">${ok ? "✓" : "!"}</i><div><b>${title}</b><small>${words}</small></div>${button || "<span></span>"}</div>`, b = (act, label, arg, cls) => `<button type="button" class="btn sm ${cls || ""}" data-do="${act}"${arg ? ` data-arg="${esc(arg)}"` : ""}>${label}</button>`;
  const html = () => {
    const saved = S.cfg.saved, old = !saved || saved < addDays(S.st.today, -30), phone = HAS.phone && Store.canPhone(), days = d.copies.filter(c => c.why !== "before"), others = (d.devices || []).filter(x => !x.here && !x.fixed), locks = [[KIND !== "4", KIND === "word" ? "Password" : "PIN with 6 digits", KIND === "4" ? "Yours still has 4. Six are a hundred times harder to guess." : HAS.devices ? "Five wrong ones close the app, ten throw the device out." : "Five wrong ones close the app, and every one after that for longer.", b("pin", "Change", "", KIND === "4" ? "gold" : "")]];
    if (HAS.app) locks.push([d.app, "Second key", d.app ? "A new login needs a code from your authenticator app." : "A code from an app on your phone. A stolen password alone is then worth nothing.", d.app ? b("appoff", "Remove") : b("app", "Set up", "", "gold")]);
    if (HAS.phone) locks.push([d.phone, "Messages", d.phone_here ? "This device tells you when somebody tries to come in." : d.phone ? "Another device of yours gets them." : phone ? "Get a message when somebody tries to come in." : "Open the app from the Home Screen of your phone and turn them on there.", d.phone_here ? b("phoneoff", "Turn off") : phone ? b("phoneon", "Turn on", "", d.phone ? "" : "gold") : ""]);
    if (Store.hasCode) locks.push([Store.hasCode(), "Rescue code", Store.hasCode() ? "It opens your kingdom when you forget the PIN." : "Without it, a forgotten PIN means starting all over.", b("rescue", Store.hasCode() ? "New one" : "Get it", "", Store.hasCode() ? "" : "gold")]);
    if (!S.cfg.sample) locks.push([!old, "Backup file", saved ? `The last one is from ${dLong(saved)}.` : "You have not saved one yet.", b("backup", "Save one", "", old ? "gold" : "")]);
    return sec("locks", "Protection", `${locks.filter(x => x[0]).length} of ${locks.length}`, locks.map(x => row(...x)).join("") + (HAS.phone ? "" : `<p class="note">Messages to your phone and a second key need a server that is always awake. Only your own cloud has one, see the instructions.</p>`), !lead) +
      (HAS.devices ? sec("devices", "Devices", plural(d.devices.length, "device"), d.devices.map(x => `<div class="srow dev"><i aria-hidden="true">${PICTURE(x.name)}</i><div><b>${esc(x.name)}${x.here ? " <em>this one</em>" : ""}</b><small>${x.fixed ? "The computer it runs on" : x.in ? "Last used" : "Signed out, last used"} ${x.fixed ? "" : when(x.seen)}${x.ip && !x.fixed ? ` · ${esc(x.ip)}` : ""}</small></div>${x.here || x.fixed ? "<span></span>" : b("out", "Throw out", x.id)}</div>`).join("") +
        `${others.length ? `<button type="button" class="btn danger wide" data-do="outall">Throw out all other devices</button>` : ""}<p class="note">A device that you throw out has to be allowed again. ${Store.kind === "cloud" ? "After 7 days without use a device has to sign in again." : "The computer itself always may come in."}</p>`) : "") +
      sec("days", "Earlier days", days.length ? plural(days.length, "day") : "none yet", `<p>${KEEPS[Store.kind]}</p>${d.copies.map(c => `<div class="srow day"><i aria-hidden="true">${{ day: "🌅", end: "🌇" }[c.why] || "↩️"}</i><div><b>${c.why === "day" ? `Morning of ${dLong(c.day)}` : c.why === "end" ? `Evening of ${dLong(c.day)}` : `Before a big change, ${when(c.at)}`}</b><small>${plural(c.months, "month")}, ${plural(c.entries, "amount")}</small></div>${b("bring", "Go back", c.id || c.at)}</div>`).join("")}`) +
      sec("diary", "Diary", "90 days", d.diary.length ? d.diary.map(x => `<div class="drow${/^(asked|refused|wrong|five|ten|forgot|code|password|appoff)$/.test(x.what) ? " hot" : ""}"><span>${when(x.at)}</span><div>${happened(x.what)}${x.about ? `: ${esc(String(x.about).split(", ").map(k => (/^20\d\d-\d\d$/.test(k) ? mLong(k) : k)).join(", "))}` : ""}${x.n > 1 ? ` <em>${+x.n}×</em>` : ""}<small>${esc(x.device || "")}</small></div></div>`).join("") : "<p>Nothing yet.</p>");
  };
  const draw = () => { const was = sh.$$("details").map(x => [x.dataset.sec, x.open]); sh.$(".sbody").innerHTML = html(); was.forEach(([id, on]) => { const x = sh.$(`[data-sec="${id}"]`); if (x) x.open = on; }); };
  const load = async () => { d = await call("safety"); if (sheets.includes(sh)) draw(); };
  const go = async (btn, f, words) => { if (sh.busy) return; const label = btn.textContent; sh.busy = true; btn.disabled = true; btn.textContent = "One moment…"; sh.say(""); try { await f(); await load(); if (words) toast(words); } catch (e) { sh.say(say(e)); } finally { sh.busy = false; btn.disabled = false; if (btn.isConnected) btn.textContent = label; } };
  const sh = openSheet({ title: "Safety", note: "Who may come in, and what happened. Only you see this.", body: `<p class="note" role="status">Looking…</p>`, on: {
    pin() { pinPad("change"); },
    app() { sh.close(); appSheet(); }, backup() { sh.close(); backupSheet(); }, rescue() { sh.close(); codeSheet(); },
    appoff(a, x) { twice(x, "Tap again", () => go(x, async () => { if (!(await pinAgain("Without the second key, your password and another device are enough."))) throw new Error("CANCELLED"); await Store.dropApp(); }, "The second key is gone")); },
    phoneon(a, x) { go(x, () => call("phoneOn"), "This device gets messages now"); }, phoneoff(a, x) { go(x, () => call("phoneOff"), "No more messages here"); },
    out(id, x) { twice(x, "Tap again", () => go(x, () => call("throwOut", id), "It is out")); }, outall(a, x) { twice(x, "Tap again: only this device stays", () => go(x, () => call("throwOut"), "Only this device is left")); },
    bring(at, x) { twice(x, "Tap again", async () => { const st = await sh.run(x, "Going back…", () => call("bringBack", at)); if (st) { S.sel = null; settle(st, "That day is back"); } }); }
  } });
  try { await load(); } catch (e) { sh.$(".sbody").innerHTML = ""; sh.say(say(e)); }
  if (d && lead) { const x = sh.$(`[data-sec="${lead}"]`); if (x) x.scrollIntoView({ block: "start" }); }
}
/* The second key. On the iPhone itself there is nothing to scan, so a button opens the Passwords app. */
async function appSheet() {
  if (!(await pinAgain("Then you set up your second key."))) return; let f = null;
  const sh = openSheet({ title: "Your second key", note: "An app on your phone shows a new code every 30 seconds. From now on a login needs it, once on each device.", body: `<p class="note" role="status">One moment…</p>`, foot: `<button class="btn gold" data-do="done" disabled>Turn on</button>`, on: {
    copy(a, b) { copyText(f.secret).then(ok => { if (ok) { b.textContent = "Copied ✓"; setTimeout(() => { b.textContent = "Copy the key"; }, 2000); } }); },
    async done(a, b) { const v = six(val(sh.el, "proof")); if (v.length !== 6) return sh.say("Type the six digits that the app shows.", sh.$(".f")); const ok = await sh.run(b, "Checking…", () => Store.prove(f.id, v)); if (ok) { toast("Your second key is on"); refresh(); } }
  } });
  try { f = await Store.newApp(); } catch (e) { sh.$(".sbody").innerHTML = ""; return sh.say(say(e)); }
  if (!sheets.includes(sh)) return; const touch = matchMedia("(pointer: coarse)").matches, android = /Android/.test(navigator.userAgent);
  sh.$(".sbody").innerHTML = `<ol class="steps"><li>${touch ? `Tap <a class="btn sm gold" href="${/^otpauth:/.test(f.uri) ? esc(f.uri) : "#"}">Open ${android ? "my authenticator app" : "the Passwords app"}</a> and add the code to My Finance Kingdom. Or type the key below into Google Authenticator.` : `Open the camera of your iPhone, point it at this picture and add the code in the Passwords app. Google Authenticator works too.`}</li></ol>
    <div class="qr">${/iPhone|Android/.test(navigator.userAgent) ? "" : `<img alt="Picture to scan with your phone" src="${esc(f.qr)}" width="168" height="168">`}<div><small>Or type this key:</small><code>${esc(f.secret.replace(/(.{4})(?=.)/g, "$1 "))}</code><button type="button" class="btn sm" data-do="copy">Copy the key</button></div></div>
    <ol class="steps" start="2"><li>Type the six digits that the app shows now.</li></ol><div class="fgrid">${field("Code", `<input data-f="proof" ${SIX}>`, "", true)}</div><p class="note">Your other devices sign in once more after this, with your password and a code.</p>`;
  sh.dirty = false; sh.$('[data-do="done"]').disabled = false;
}
/* ---------- a backup file, locked with a password ---------- */
const passField = (f, label, more = 'autocomplete="new-password"') => field(label, `<input type="password" data-f="${f}" ${more} maxlength="100">`, "", true);
async function backupSheet() {
  if (!(await pinAgain("The file will hold everything."))) return;
  const sh = openSheet({ title: "Save a backup", note: "One file with everything in it. It opens only with the password you choose here.", body: `<div class="fgrid">${passField("one", "Password for this file (8 characters or more)")}${passField("two", "The same password again")}</div><p class="note" style="margin-top:12px">Keep the password in a safe place, for example in the password app of your phone. Without it nobody can open the file, not even you.</p>`, foot: `<button class="btn gold" data-do="save">Save the file</button>`, on: {
    async save(a, b) {
      const one = $('[data-f="one"]', sh.el).value, two = $('[data-f="two"]', sh.el).value; if (one.length < 8) return sh.say("At least 8 characters.", sh.$$(".f")[0]); if (one !== two) return sh.say("The two passwords are different.", sh.$$(".f")[1]);
      const ok = await sh.run(b, "Locking the file…", async () => { const words = await Safe.lock(JSON.stringify(Store.backup()), one); if (!(await keepFile(`my-finance-kingdom-${S.st.today}.json`, words))) throw new Error("CANCELLED"); return call("backedUp", S.st.today); }); if (ok) settle(ok, "Backup saved");
    }
  } });
  sh.dirty = false;
}
/* A locked file asks for its password. Answers with the words inside, or with nothing. */
const openFile = words => new Promise(ok => {
  const sh = openSheet({ title: "Open the backup", note: "This file is locked.", body: `<div class="fgrid">${passField("key", "Password of this file", 'autocomplete="off"')}</div>`, foot: `<button class="btn gold" data-do="go">Open</button>`, on: {
    async go(a, b) { const r = await sh.run(b, "Opening…", () => Safe.open(words, $('[data-f="key"]', sh.el).value)); if (r) ok(r); }
  } });
  const close = sh.close; sh.close = () => { close(); setTimeout(() => ok(""), 0); };
});
/* the password of the login, only in your own cloud */
async function passwordSheet() {
  if (!(await pinAgain("Then you choose a new password."))) return;
  const more = 'autocomplete="new-password" maxlength="72"', sh = openSheet({ title: "Change password", note: "The password of your login. Your other devices sign in once more after this.", body: `<div class="fgrid">${passField("one", "New password (10 characters or more)", more)}${passField("two", "The same password again", more)}</div>`, foot: `<button class="btn gold" data-do="save">Save</button>`, on: {
    async save(a, b) { const one = $('[data-f="one"]', sh.el).value; if (one.length < 10) return sh.say("At least 10 characters.", sh.$$(".f")[0]); if (one !== $('[data-f="two"]', sh.el).value) return sh.say("The two passwords are different.", sh.$$(".f")[1]); if (await sh.run(b, "Saving…", () => Store.newPassword(one))) toast("Password changed"); }
  } });
}

/* ---------- the cover: when you leave the app, its small picture in the app overview shows no amounts ---------- */
const cover = document.createElement("div"); cover.id = "cover"; cover.hidden = true; cover.setAttribute("aria-hidden", "true"); cover.innerHTML = "<div>🏰</div>"; document.body.appendChild(cover);
const covered = yes => { cover.hidden = !yes || S.locked; };
if (matchMedia("(pointer: coarse)").matches) { window.addEventListener("blur", () => covered(true)); window.addEventListener("focus", () => covered(false)); }
window.addEventListener("pagehide", () => covered(true)); window.addEventListener("pageshow", () => covered(false)); cover.addEventListener("pointerdown", () => covered(false));

/* =====================================================================
   10. BUTTONS, COMING BACK TO THE APP, START
   ===================================================================== */
/* a button outside a form that changes something */
async function press(b, f) {
  if (b.disabled) return;
  const label = b.innerHTML;
  b.disabled = true; b.textContent = "One moment…";
  try { await f(); } catch (e) { toast(say(e)); }
  if (b.isConnected) { b.disabled = false; b.innerHTML = label; }
}
const ACT = {
  month(k) { if (!S.months[k]) return; S.sel = k; UI.filter = "all"; UI.cat = ""; UI.all = UI.kinds = false; render(); },
  way: w => (w === "sample" ? sampleSheet() : sourceSheet(w)), reset: resetSheet, reread, rescue: codeSheet, 
  start: openMonth, edit: openMonth, add: () => entrySheet(null), settings, muse, refresh, pin: () => pinPad("change"),
  asset: assetSheet, prices: priceSheet, chest: chestSheet, report: reportSheet, year: yearSheet, find: findSheet, reminders,
  pieces() { UI.pieces = true; render(); },
  entry(id) { const e = entriesOf(S.sel).find(x => x.id === id); if (e) entrySheet(e); },
  filter(id) { UI.filter = id; UI.all = false; drawEntries(); },
  cat(c) {
    UI.cat = UI.cat === c ? "" : c; UI.filter = "all"; UI.all = false; if (LAND.on) return UI.cat ? openRoom("money", "secPay") : drawEntries(); drawEntries();
    const top = $("#secPay").getBoundingClientRect().top;
    if (UI.cat && (top < -20 || top > innerHeight * .6)) $("#secPay").scrollIntoView({ behavior: calm() ? "auto" : "smooth" });
  },
  more(what) { UI[what] = true; drawEntries(); },
  hide(id) { hidden.add(id); memo.set("hide-" + id, "1"); drawAdvice(); },
  safety: safetySheet, secondkey: appSheet, backup: backupSheet, ask: id => askSheet((Store.safety().asking || []).find(x => x.id === id)),
  seen: (a, b) => press(b, async () => { const st = await call("seen"); take(st); render(); }),
  veil() { veil = !veil; memo.set("veil", veil ? "1" : "0"); document.body.classList.toggle("veil", veil); S.drawn = LAND.made = ""; /* the signs over the buildings are placed anew too */ render(); toast(veil ? "All amounts are hidden" : "Your amounts are back"); },
  sound() { sound = !sound; memo.set("sound", sound ? "1" : "0"); chime(true); render(); },
  room: name => openRoom(...({ journey: ["hall", "secMap"], flow: ["money", "secSplit"] }[name] || [name])), shut: () => closeRoom(), tab: id => openRoom(LAND.room, id), sign: (name, b) => landPick(name, b.dataset.i === undefined ? undefined : +b.dataset.i), story,
  view(to) { memo.set("view", to); landView(to === "world"); },
  go(id) { if (LAND.on) return id === "secKingdom" ? closeRoom() : openRoom(roomOf(id), id); const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: calm() ? "auto" : "smooth" }); }
};
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("[data-act]");
  if (b && !b.disabled && !S.locked && ACT[b.dataset.act]) ACT[b.dataset.act](b.dataset.arg || "", b);
});

/* the line "tea 20" */
document.addEventListener("input", e => { if (e.target.dataset && e.target.dataset.quick !== undefined) { UI.quick = e.target.value; e.target.form.classList.toggle("typed", !!UI.quick.trim()); $("#quickHint").innerHTML = quickHint(); } });
document.addEventListener("submit", async e => {
  if (e.target.id !== "quick") return;
  e.preventDefault(); if (S.locked || UI.sending) return;
  const v = oneLine(UI.quick, S.st), box = $("[data-quick]"); if (!v) { $("#quickHint").innerHTML = quickHint(); return box.focus(); }
  UI.sending = true; const words = UI.quick, id = UI.quickId = UI.quickId || `typed-${(Math.random().toString(36).slice(2, 9) + Date.now().toString(36)).slice(0, 18)}`, k = v.d.slice(0, 7), b = $("#quick button"); b.disabled = true;
  try { const st = await call("saveEntry", { ...v, id }); UI.quickId = ""; if (UI.quick === words) UI.quick = ""; if (S.months[k] && S.sel !== k) S.sel = k; settle(st, `${inr2(v.a)} added${v.n ? `: ${v.n}` : ""}`, k, MONEY_IN.includes(v.t)); const again = $("[data-quick]"); if (again) again.focus({ preventScroll: true }); }
  catch (x) { toast(say(x)); } finally { UI.sending = false; const again = $("#quick button"); if (again) again.disabled = false; }
});

/* the bottom bar shows which part you are looking at */
let marking = 0;
window.addEventListener("scroll", () => {
  if (marking || LAND.on) return;
  marking = requestAnimationFrame(() => {
    marking = 0;
    const nav = $("#bnav"); if (!nav || nav.hidden) return;
    const here = NAV.map(n => [n[0], document.getElementById(n[0])]).filter(x => x[1] && x[1].getBoundingClientRect().top < innerHeight * .4).pop();
    $$("button", nav).forEach(b => b.classList.toggle("on", !!here && b.dataset.arg === here[0]));
  });
}, { passive: true });

/* away for one minute: PIN again. Otherwise get what your other device may have changed. */
document.addEventListener("visibilitychange", () => {
  covered(document.hidden); landRest(document.hidden); if (document.hidden) { S.hiddenAt = Date.now(); return; }
  const away = S.hiddenAt ? Date.now() - S.hiddenAt : 0;
  S.hiddenAt = 0;
  if (S.locked || !S.st) return;
  if (away > 60000) return lockUp();
  const stuck = NET.state === "busy" && away > 30000; /* the iPhone paused it */
  if (stuck) NET.state = "ok";
  if (stuck || Date.now() - S.checkedAt > 2 * 60000) refresh();
});
let sizing = 0;
window.addEventListener("resize", () => { clearTimeout(sizing); sizing = setTimeout(() => { landFit(); const p = window.innerWidth < 600; if (p !== phoneLayout) { phoneLayout = p; if (S.sel) S.drawn = ""; render(); } }, 200); });

/* Another device of yours has saved something */
let hearing = 0;
function heard() { clearTimeout(hearing); hearing = setTimeout(() => { if (!Store.behind()) return; if (NET.state === "busy") heard(); else refresh(); }, 250); }

/* A Mac window can stay in sight for hours. Five minutes without a key or a touch, and the PIN comes back. A window out of sight locks itself too. */
["pointerdown", "keydown", "wheel", "touchstart"].forEach(x => document.addEventListener(x, () => { S.usedAt = Date.now(); }, { passive: true, capture: true }));
setInterval(() => { if (!S.locked && (Date.now() - S.usedAt > 5 * 60000 || (S.hiddenAt && Date.now() - S.hiddenAt > 60000))) lockUp(); }, 10000);

document.body.classList.add("locked"); LAND.can = landCan();
/* /?view=plain opens the simple page, whatever this device remembers */
if (LAND.can && (new URLSearchParams(location.search).get("view") || memo.get("view")) !== "plain") landView(true);
Store.onSignedOut(() => signedOut());
Store.signedIn().then(yes => (yes ? gate() : Store.kind === "cloud" ? loginCard("login") : startCard()), e => (Store.kind === "cloud" ? loginCard("login") : startCard(say(e))));
})();
