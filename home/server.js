/**
 * The app on your own computer. Nothing has to be installed besides Node.js, and nothing leaves the computer.
 * Your numbers lie in a folder of their own, so a new version of the program never touches them. "node start.js" shows where it is.
 *   kingdom.json   your numbers, the devices that may come in, and a diary without any amount
 *   copies/        one copy for each day you changed something, the last 30, and one from before something big, the last 10
 * The computer itself always may come in. Every other device in your Wi-Fi has to be allowed once, and after that it needs your PIN like everybody.
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
process.env.KINGDOM_ZONE = process.env.KINGDOM_ZONE || Intl.DateTimeFormat().resolvedOptions().timeZone || ''; /* the days of this computer */
const K = require('../public/rules.js'), sheet = require('../api/sheet.js');
const PUBLIC = path.join(__dirname, '..', 'public'), MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, WAITS = 30 * MINUTE, COPIES = 30;
const KIND = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
/* the same security headers as on Vercel, but the page may talk to this computer only. PLAIN: for the address in the Wi-Fi, where browsers ignore one of them because there is no https */
const HEADERS = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8')).headers[0].headers.filter(h => h.key !== 'Strict-Transport-Security').map(h => [h.key, h.value.replace(/connect-src [^;]+;/, "connect-src 'self';")])), { 'Cross-Origin-Opener-Policy': one, ...PLAIN } = HEADERS;

/* ===== the numbers and the PIN ===== */

const EARLIER = /^(?:(\d{4}-\d\d-\d\d)|before-(\d{4})-(\d\d)-(\d\d)-(\d\d)-(\d\d)-(\d\d))\.json$/; /* the files in copies/: the end of a day, or what was there before something big */
const nothing = () => ({ made: Date.now(), pulse: 0, settings: {}, months: {}, entries: [] });
function keeper(folder) {
  const file = path.join(folder, 'kingdom.json'), copies = path.join(folder, 'copies'); let box = { app: 'my-finance-kingdom', version: 1, pin: null, raw: nothing() };
  if (fs.existsSync(file)) { try { const b = JSON.parse(fs.readFileSync(file, 'utf8')); if (!b || b.app !== box.app || !b.raw || !b.raw.months) throw new Error('not ours'); box = b; } catch (e) { throw new Error(`The file ${file} cannot be read. Put one of the copies from ${copies} in its place, then start again.`); } }
  const write = (to, words) => { const part = to + '.part', f = fs.openSync(part, 'w', 0o600); try { fs.writeSync(f, words); fs.fsyncSync(f); } finally { fs.closeSync(f); } for (let i = 0; ; i++) { try { return fs.renameSync(part, to); } catch (e) { if (i > 20 || !/^(EPERM|EACCES|EBUSY)$/.test(e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); } } /* on Windows a virus scanner can hold the file for a moment */ };
  const drop = (which, keep) => fs.readdirSync(copies).filter(f => which.test(f)).sort().slice(0, -keep).forEach(f => fs.unlinkSync(path.join(copies, f)));
  return {
    folder, get box() { return box; },
    /** Whole or not at all: the new file takes the place of the old one only when it is complete. */
    keep(next) {
      fs.mkdirSync(copies, { recursive: true }); const words = JSON.stringify({ ...box, ...next }, null, 1); write(file, words); box = { ...box, ...next }; if (!next.raw) return;
      write(path.join(copies, `${K.today()}.json`), words); drop(/^\d{4}-\d\d-\d\d\.json$/, COPIES);
    },
    /** What is here now, kept apart before something big. */
    aside() { fs.mkdirSync(copies, { recursive: true }); write(path.join(copies, `before-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.json`), JSON.stringify(box, null, 1)); drop(/^before-[\d-]+\.json$/, 10); },
    /** The earlier days, the newest first. Invented sample entries and files of somebody else are left out. */
    earlier() {
      const list = []; if (!fs.existsSync(copies)) return list;
      for (const f of fs.readdirSync(copies)) {
        const m = EARLIER.exec(f); if (!m || m[1] === K.today()) continue;
        try { const r = JSON.parse(fs.readFileSync(path.join(copies, f), 'utf8')).raw, months = Object.keys(r.months).length, entries = r.entries.length; if (r.settings.sample || !(months + entries)) continue; list.push({ id: f.slice(0, -5), why: m[1] ? 'end' : 'before', day: m[1] || m.slice(2, 5).join('-'), at: m[1] ? new Date(m[1] + 'T23:59:59').getTime() : Date.UTC(+m[2], m[3] - 1, +m[4], +m[5], +m[6], +m[7]), months, entries }); } catch (e) { /* it cannot be read, so it is not offered */ }
      }
      return list.sort((a, b) => b.at - a.at);
    },
    /** One of them as a save. Only names from the list above are opened. */
    back(id) { const f = path.join(copies, `${id}.json`); if (typeof id !== 'string' || !EARLIER.test(id + '.json') || !fs.existsSync(f)) throw new Error('NO_COPY'); try { return K.restorePatch(fs.readFileSync(f, 'utf8')); } catch (e) { throw new Error('NO_COPY'); } }
  };
}
const hash = (pin, salt) => crypto.scryptSync(String(pin), Buffer.from(salt, 'hex'), 32), pinOf = pin => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: hash(pin, salt).toString('hex'), kind: K.pinKind(pin) }; };

/* ===== what the page may ask, see public/home.js ===== */

const secret = () => crypto.randomBytes(32).toString('hex'), sha = x => crypto.createHash('sha256').update(x).digest('hex');
/** What a device is, in words of ours only. hint: an iPad says that it is a Mac. */
function nameOf(agent, hint) {
  const a = String(agent || ''), first = list => (list.find(([re]) => re.test(a)) || [])[1], pad = /iPad/.test(a) || (/Macintosh/.test(a) && hint === 'iPad');
  return [/iPhone/.test(a) ? 'iPhone' : pad ? 'iPad' : first([[/Android/, 'Android'], [/Macintosh/, 'Mac'], [/Windows/, 'Windows'], [/CrOS/, 'Chromebook'], [/Linux/, 'Linux']]),
    first([[/Edg/, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari\//, 'Safari'], [/iPhone|iPad|Macintosh/, 'app']])].filter(Boolean).join(', ') || 'Unknown device';
}
/** One line in the diary. The same quiet thing again within half an hour stays one line. Never an amount. */
function noted(list, what, device, { about = '', loud = false } = {}) {
  const now = Date.now(), l = (list || []).filter(x => x.at > now - 90 * DAY), last = l[l.length - 1];
  if (!loud && last && last.what === what && last.device === device && (last.about || '') === about && last.at > now - WAITS) l[l.length - 1] = { ...last, at: now, n: (last.n || 1) + 1 };
  else l.push({ at: now, what, device, n: 1, ...(about ? { about } : {}), ...(loud ? { loud } : {}) });
  return l.slice(-200);
}

function kingdom(folder) {
  const store = keeper(folder), HERE = { id: 'home', name: 'Your computer' };
  const doors = new Map(); /* ticket of a browser that gave the PIN → until when, for which device, and until when something big is allowed */
  const tries = new Map(); /* device → its wrong PINs. Everybody has their own count, so nobody can lock out somebody else */
  const waiting = new Map(); /* device → its question. It needs the two digits that it shows */
  const no = new Map(); /* device → why it is not let in, and until when */
  const lines = new Set(), asks = []; let news = 0;
  const devices = () => store.box.devices || [], log = (what, device, more, next = {}) => store.keep({ ...next, diary: noted(store.box.diary, what, device, more) });
  const knock = () => { news += 1; for (const l of lines) l.tell('news', news); };
  const shut = test => { for (const [t, u] of doors) if (test(u, t)) doors.delete(t); for (const l of lines) if (!doors.has(l.door)) l.end(); };
  const who = (here, key) => (here ? HERE : key ? devices().find(d => d.key === sha(key)) : undefined), door = (t, me) => { const u = doors.get(t); return u && me && u.who === me.id && u.until > Date.now() ? u : null; };
  const enter = (me, r) => { const t = crypto.randomBytes(24).toString('hex'); doors.set(t, { who: me.id, until: Date.now() + HOUR, sure: 0 }); return { ...r, door: t }; };
  const sweep = () => { const now = Date.now(); for (const [h, w] of waiting) if (w.at < now - WAITS) { waiting.delete(h); no.set(h, { why: 'late', until: now + WAITS }); } for (const [h, x] of no) if (x.until < now) no.delete(h); while (asks.length && asks[0].at < now - WAITS) asks.shift(); for (const [t, u] of doors) if (u.until < now) doors.delete(t); };
  const answered = name => (store.box.diary || []).map(x => (x.what === 'asked' && x.device === name ? { ...x, seen: true } : x));
  /** The short answer that goes with every load: who wants to come in, and what you should know. */
  const short = () => { sweep(); return { asking: [...waiting.values()].map(({ id, name, ip, at }) => ({ id, name, ip, at })), news: (store.box.diary || []).filter(x => x.loud && !x.seen).slice(-10).map(({ what, device, at }) => ({ what, device, at })), n: news }; }, all = () => ({ ...store.box.raw, safety: short() });

  function tryPin(pin, me) {
    const p = store.box.pin, c = tries.get(me.id) || { bad: 0, until: 0 }; tries.set(me.id, c); if (!p) return { ok: false, create: true }; if (c.until > Date.now()) return { ok: false, wait: Math.ceil((c.until - Date.now()) / MINUTE) };
    if (typeof pin === 'string' && pin.length <= 200 && crypto.timingSafeEqual(hash(pin, p.salt), Buffer.from(p.hash, 'hex'))) { c.bad = c.until = 0; return { ok: true }; }
    c.bad += 1; const rest = K.restAfter(c.bad); c.until = rest ? Date.now() + rest * MINUTE : 0;
    if (c.bad >= 10 && me !== HERE) { forget(me, 'ten'); log('ten', me.name, { loud: true }); knock(); return { ok: false, out: true }; } /* it has to be allowed again */
    log(c.bad === 5 ? 'five' : 'wrong', me.name, { loud: c.bad === 5 }); if (c.bad === 5) knock(); return rest ? { ok: false, wait: rest } : { ok: false, left: 5 - c.bad };
  }
  function forget(d, why) { tries.delete(d.id); no.set(d.key, { why, until: Date.now() + WAITS }); store.keep({ devices: devices().filter(x => x.id !== d.id) }); shut(u => u.who === d.id); }
  /** A device from the Wi-Fi that nobody has allowed yet. again: it was told no, and asks once more. Five questions wait at the same time, and nobody asks more than six times in half an hour. */
  function ask(again, { key, agent, hint, ip }) {
    sweep(); let h = key && sha(key), fresh; if (h && again) no.delete(h); if (h && no.has(h)) return { ok: false, refused: true, why: no.get(h).why };
    let w = h && waiting.get(h); if (!w) {
      if (waiting.size >= 5 || asks.filter(x => x.ip === ip).length >= 6) return { ok: false, refused: true, why: 'full' };
      if (!h) { fresh = secret(); h = sha(fresh); } let number; do number = crypto.randomInt(10, 100); while ([...waiting.values()].some(x => x.number === number));
      w = { id: crypto.randomUUID(), number, name: nameOf(agent, hint), ip, at: Date.now(), wrong: 0 }; waiting.set(h, w); asks.push({ ip, at: w.at }); log('asked', w.name, { loud: true }); knock(); if (api.onAsk) api.onAsk({ name: w.name, ip });
    }
    return { ok: false, number: w.number, ...(fresh ? { key: fresh } : {}) };
  }
  function letIn(h, w) { const now = Date.now(); waiting.delete(h); store.keep({ devices: [...devices(), { id: w.id, key: h, name: w.name, ip: w.ip, allowed: now, seen: now }].slice(-40), diary: noted(answered(w.name), 'allowed', w.name) }); knock(); }
  function turnAway(h, w) { waiting.delete(h); no.set(h, { why: 'no', until: Date.now() + WAITS }); store.keep({ diary: noted(answered(w.name), 'refused', w.name) }); knock(); }

  const api = {
    store, lines, onAsk: null, isOpen: (t, here, key) => !!door(t, who(here, key)),
    /** In the window where the program runs: whoever sits there types the number of the waiting device. */
    letIn(number) { sweep(); for (const [h, w] of waiting) if (String(w.number) === String(number)) { letIn(h, w); return w.name; } return ''; },
    /** here: the request comes from this computer itself. ticket: of a browser that gave the PIN. dev: the key of the device, what it calls itself, and its address. */
    ask(what, args, ticket, here, dev = {}) {
      const pin = store.box.pin, me = who(here, dev.key), big = u => { if (!(u.sure > Date.now())) throw new Error('SURE'); }, find = id => [...waiting].find(([, w]) => w.id === id) || [];
      if (what === 'door') return { pin: !!pin, kind: pin ? pin.kind || '4' : '6' /* 4 digits: from the first version, until you change it */, ...(me || !pin ? { ok: true } : ask(args[0] === true, { ...dev, hint: args[1] })) };
      if (what === 'createPin') { if (pin) return { ok: false, exists: true }; if (!here) throw new Error('FIRST_AT_HOME'); if (!K.pinKind(args[0])) return { ok: false, weak: true }; log('pin', HERE.name, {}, { pin: pinOf(args[0]) }); return enter(HERE, { ok: true, raw: all() }); }
      if (!me) { if (what === 'unlock') return { ok: false, new: true }; throw new Error('LOCKED'); } /* a device that nobody allowed cannot even try a PIN */
      if (what === 'unlock') { const r = tryPin(args[0], me); if (!r.ok) return r; log('opened', me.name, {}, me === HERE ? {} : { devices: devices().map(d => (d === me ? { ...d, seen: Date.now(), ip: dev.ip || d.ip, name: nameOf(dev.agent, args[1]) } : d)) }); return enter(me, { ok: true, raw: all() }); }
      if (what === 'lock') { shut((u, t) => t === ticket); return { ok: true }; }
      const u = door(ticket, me); if (!u) { doors.delete(ticket); throw new Error('LOCKED'); } u.until = Date.now() + HOUR;
      if (what === 'changePin') { const r = tryPin(args[0], me); if (!r.ok) return r; if (!K.pinKind(args[1])) return { ok: false, weak: true }; log('pin', me.name, {}, { pin: pinOf(args[1]) }); shut((x, t) => t !== ticket); return { ok: true }; }
      if (what === 'sure') { const r = tryPin(args[0], me); if (r.ok) u.sure = Date.now() + 3 * MINUTE; return r; }
      if (what === 'load') return all();
      if (what === 'save') {
        const p = args[0]; if (!p || typeof p !== 'object') throw new Error('BAD_SAVE'); const was = store.box.raw, whole = !!p.clean && !was.settings.sample && (was.entries.length > 0 || Object.keys(was.months).length > 0), lost = Object.keys(p.months || {}).filter(k => p.months[k] === null);
        if (whole || lost.length) big(u); const raw = K.saved(was, p); if (whole || lost.length) store.aside(); log(whole ? 'replaced' : lost.length ? 'month' : 'saved', me.name, { about: whole ? '' : lost.join(', ').slice(0, 80) }, { raw }); for (const l of lines) l.tell('', raw.pulse); return all();
      }
      if (what === 'safety') return { ...short(), devices: [{ ...HERE, fixed: true, here: me === HERE, in: true, seen: Date.now(), ip: '' }, ...devices().map(d => ({ id: d.id, name: d.name, ip: d.ip, seen: d.seen, here: d === me, in: true })).reverse()], diary: (store.box.diary || []).slice(-100).reverse().map(({ at, what: w, device, about, n }) => ({ at, what: w, device, about, n })), copies: store.earlier() };
      if (what === 'seen') { store.keep({ diary: (store.box.diary || []).map(x => (x.loud ? { ...x, seen: true } : x)) }); return all(); }
      if (what === 'allow') { big(u); sweep(); const [h, w] = find(args[0]); if (!w) return { ok: false, gone: true }; if (w.number === args[1]) { letIn(h, w); return { ok: true }; } w.wrong += 1; if (w.wrong < 3) return { ok: false, left: 3 - w.wrong }; turnAway(h, w); return { ok: false, gone: true }; }
      if (what === 'refuse') { const [h, w] = find(args[0]); if (w) turnAway(h, w); return all(); } /* needs no PIN, because it only closes something */
      if (what === 'throwOut') { big(u); for (const d of devices().filter(x => x !== me && (args[0] === undefined || args[0] === null || x.id === args[0]))) { forget(d, 'out'); log('out', d.name); } if (args[0] === undefined || args[0] === null) shut((x, t) => t !== ticket); return all(); }
      if (what === 'bringBack') { big(u); return api.ask('save', [store.back(args[0])], ticket, here, dev); }
      throw new Error('UNKNOWN');
    }
  };
  return api;
}

/* ===== the server ===== */

const addresses = () => Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
const cookie = req => (/(?:^|;\s*)mfk=([0-9a-f]{48})(?:;|$)/.exec(req.headers.cookie || '') || [])[1] || '', keyOf = req => (/(?:^|;\s*)mfk-device=([0-9a-f]{64})(?:;|$)/.exec(req.headers.cookie || '') || [])[1] || '';
const body = (req, max) => new Promise((ok, no) => { const parts = []; let n = 0; req.on('data', x => { n += x.length; if (n > max) { no(new Error('BIG')); req.destroy(); } else parts.push(x); }); req.on('end', () => ok(Buffer.concat(parts).toString('utf8'))); req.on('error', no); });

/** folder: where the numbers lie. wifi: other devices in the same network may open it too. */
function createServer({ folder, wifi = false }) {
  const home = kingdom(folder), names = () => { const own = os.hostname().toLowerCase(); return new Set(['localhost', '127.0.0.1', '[::1]', ...(wifi ? [...addresses(), ...(own ? [own, own.replace(/\.local$/, '') + '.local'] : [])] : [])]); };
  const server = http.createServer(async (req, res) => {
    const head = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host || '') ? HEADERS : PLAIN, say = (status, v, more = {}) => { res.writeHead(status, { ...head, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...more }); res.end(JSON.stringify(v)); };
    try {
      const host = String(req.headers.host || ''), name = host.replace(/:\d+$/, '').toLowerCase(), url = new URL(req.url, 'http://localhost'), ip = String(req.socket.remoteAddress || '').replace(/^::ffff:/, ''), here = /^(::1$|127\.)/.test(ip) && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(name), open = () => home.isOpen(cookie(req), here, keyOf(req));
      if (!names().has(name)) return say(403, { error: 'WRONG_ADDRESS' }); /* another website that only pretends to be this one */
      if (req.method === 'POST') { const from = req.headers.origin; if (from && from !== `http://${host}`) return say(403, { error: 'WRONG_ADDRESS' }); if (!/^application\/json/.test(req.headers['content-type'] || '')) return say(415, { error: 'JSON_ONLY' }); }
      if (url.pathname === '/api/home') {
        if (req.method !== 'POST') return say(405, { error: 'POST_ONLY', app: 'my-finance-kingdom', folder: here ? folder : undefined });
        let p; try { p = JSON.parse(await body(req, open() ? 20e6 : 5000)); } catch (e) { return say(400, { error: 'BAD_SAVE' }); } if (!p || typeof p !== 'object') return say(400, { error: 'BAD_SAVE' });
        try {
          const was = keyOf(req), { door, key = door && !here ? was : '', ...r } = home.ask(String(p.what), Array.isArray(p.args) ? p.args : [], cookie(req), here, { key: was, agent: req.headers['user-agent'], ip }), set = [...(door ? [`mfk=${door}; HttpOnly; SameSite=Strict; Path=/`] : []), ...(key ? [`mfk-device=${key}; HttpOnly; SameSite=Strict; Path=/; Max-Age=34560000`] : [])];
          return say(200, r, set.length ? { 'Set-Cookie': set } : {});
        } catch (e) { return say(200, { error: /^[A-Z_]+$/.test(e.message) ? e.message : 'SERVER' }); }
      }
      if (url.pathname === '/api/live') {
        if (!open()) return say(403, { error: 'LOCKED' }); res.writeHead(200, { ...head, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); res.write('retry: 3000\n\n'); const line = { door: cookie(req), tell: (what, n) => res.write(`${what ? `event: ${what}\n` : ''}data: ${n}\n\n`), end: () => { home.lines.delete(line); clearInterval(beat); res.end(); } }, beat = setInterval(() => res.write(': still here\n\n'), 25000); home.lines.add(line); req.on('close', () => { clearInterval(beat); home.lines.delete(line); }); return undefined;
      }
      if (url.pathname === '/api/sheet') { if (!open() && home.store.box.pin) return say(403, { error: 'LOCKED' }); req.body = req.method === 'POST' ? await body(req, 5000) : ''; return sheet(req, { setHeader: (k, v) => res.setHeader(k, v), status(n) { res.statusCode = n; return this; }, json(v) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(v)); }, send(b) { res.end(b); } }); }
      if (req.method !== 'GET' && req.method !== 'HEAD') return say(405, { error: 'GET_ONLY' });
      if (url.pathname === '/config.js') { res.writeHead(200, { ...head, 'Content-Type': KIND['.js'], 'Cache-Control': 'no-cache' }); return res.end('window.KINGDOM = { home: true };\n'); }
      const file = path.join(PUBLIC, path.normalize(decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname))); if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return say(404, { error: 'NOT_FOUND' });
      const s = fs.statSync(file), tag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`, all = { ...head, 'Content-Type': KIND[path.extname(file)] || 'application/octet-stream', 'Cache-Control': url.search ? 'public, max-age=31536000, immutable' : 'no-cache', ETag: tag };
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, all); return res.end(); } res.writeHead(200, { ...all, 'Content-Length': s.size }); if (req.method === 'HEAD') return res.end(); return fs.createReadStream(file).pipe(res);
    } catch (e) { if (!res.headersSent) say(500, { error: 'SERVER' }); else res.end(); return undefined; }
  });
  return { server, home };
}

module.exports = { createServer, keeper, addresses, nameOf };
