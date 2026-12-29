/**
 * The app on your own computer. Nothing has to be installed besides Node.js, and nothing leaves the computer.
 * Your numbers lie in a folder of their own, so a new version of the program never touches them. "node start.js" shows where it is.
 *   kingdom.json   your numbers
 *   copies/        one copy for each day you changed something, the last 30, and one from before everything was replaced or set to zero, the last 10
 */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
process.env.KINGDOM_ZONE = process.env.KINGDOM_ZONE || Intl.DateTimeFormat().resolvedOptions().timeZone || ''; /* the days of this computer */
const K = require('../public/rules.js'), sheet = require('../api/sheet.js');
const PUBLIC = path.join(__dirname, '..', 'public'), HOURS = 6 * 3600000, COPIES = 30;
const KIND = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
/* the same security headers as on Vercel, but the page may talk to this computer only */
const HEADERS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8')).headers[0].headers.filter(h => h.key !== 'Strict-Transport-Security').map(h => [h.key, h.value.replace(/connect-src [^;]+;/, "connect-src 'self';")]);

/* ===== the numbers and the PIN ===== */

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
    /** What is here now, kept apart before it is replaced. */
    aside() { fs.mkdirSync(copies, { recursive: true }); write(path.join(copies, `before-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.json`), JSON.stringify(box, null, 1)); drop(/^before-[\d-]+\.json$/, 10); }
  };
}
const hash = (pin, salt) => crypto.scryptSync(String(pin), Buffer.from(salt, 'hex'), 32), pinOf = pin => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, hash: hash(pin, salt).toString('hex'), kind: K.pinKind(pin) }; };

/* ===== what the page may ask, see public/home.js ===== */

function kingdom(folder) {
  const store = keeper(folder), doors = new Map(), lines = new Set(), tries = { here: { bad: 0, until: 0 }, wifi: { bad: 0, until: 0 } }; /* counted apart, so a stranger in the Wi-Fi cannot lock you out at your own computer */
  const open = t => { const u = doors.get(t); if (!u || u < Date.now()) { doors.delete(t); throw new Error('LOCKED'); } doors.set(t, Date.now() + HOURS); }, enter = r => { const t = crypto.randomBytes(24).toString('hex'); doors.set(t, Date.now() + HOURS); return { ...r, door: t }; };
  function tryPin(pin, here) {
    const p = store.box.pin, c = here ? tries.here : tries.wifi; if (!p) return { ok: false, create: true }; if (c.until > Date.now()) return { ok: false, wait: Math.ceil((c.until - Date.now()) / 60000) };
    if (typeof pin === 'string' && pin.length <= 200 && crypto.timingSafeEqual(hash(pin, p.salt), Buffer.from(p.hash, 'hex'))) { c.bad = c.until = 0; return { ok: true }; }
    c.bad += 1; const rest = K.restAfter(c.bad); c.until = rest ? Date.now() + rest * 60000 : 0; return rest ? { ok: false, wait: rest } : { ok: false, left: 5 - c.bad };
  }
  return {
    store, lines, isOpen: t => (doors.get(t) || 0) > Date.now(),
    /** here: the request comes from this computer itself. door: the ticket of a browser that gave the PIN. */
    ask(what, args, door, here) {
      if (what === 'door') return { pin: !!store.box.pin, kind: store.box.pin ? store.box.pin.kind || '4' : '6' }; /* 4 digits: from the first version, until you change it */
      if (what === 'unlock') { const r = tryPin(args[0], here); return r.ok ? enter({ ok: true, raw: store.box.raw }) : r; }
      if (what === 'createPin') { if (store.box.pin) return { ok: false, exists: true }; if (!here) throw new Error('FIRST_AT_HOME'); if (!K.pinKind(args[0])) return { ok: false, weak: true }; store.keep({ pin: pinOf(args[0]) }); return enter({ ok: true, raw: store.box.raw }); }
      if (what === 'lock') { doors.delete(door); return { ok: true }; }
      open(door);
      if (what === 'changePin') { const r = tryPin(args[0], here); if (!r.ok) return r; if (!K.pinKind(args[1])) return { ok: false, weak: true }; store.keep({ pin: pinOf(args[1]) }); for (const t of doors.keys()) if (t !== door) doors.delete(t); return { ok: true }; }
      if (what === 'load') return store.box.raw;
      if (what === 'save') { const p = args[0]; if (!p || typeof p !== 'object') throw new Error('BAD_SAVE'); const was = store.box.raw; if (p.clean && !was.settings.sample && (was.entries.length || Object.keys(was.months).length)) store.aside(); store.keep({ raw: K.saved(was, p) }); for (const l of lines) l(store.box.raw.pulse); return store.box.raw; }
      throw new Error('UNKNOWN');
    }
  };
}

/* ===== the server ===== */

const addresses = () => Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
const cookie = req => (/(?:^|;\s*)mfk=([0-9a-f]{48})(?:;|$)/.exec(req.headers.cookie || '') || [])[1] || '';
const body = (req, max) => new Promise((ok, no) => { const parts = []; let n = 0; req.on('data', x => { n += x.length; if (n > max) { no(new Error('BIG')); req.destroy(); } else parts.push(x); }); req.on('end', () => ok(Buffer.concat(parts).toString('utf8'))); req.on('error', no); });

/** folder: where the numbers lie. wifi: other devices in the same network may open it too. */
function createServer({ folder, wifi = false }) {
  const home = kingdom(folder), names = () => { const own = os.hostname().toLowerCase(); return new Set(['localhost', '127.0.0.1', '[::1]', ...(wifi ? [...addresses(), ...(own ? [own, own.replace(/\.local$/, '') + '.local'] : [])] : [])]); };
  const server = http.createServer(async (req, res) => {
    const say = (status, v, more = {}) => { res.writeHead(status, { ...Object.fromEntries(HEADERS), 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...more }); res.end(JSON.stringify(v)); };
    try {
      const host = String(req.headers.host || ''), name = host.replace(/:\d+$/, '').toLowerCase(), url = new URL(req.url, 'http://localhost'), here = /^(::1|::ffff:127\.|127\.)/.test(req.socket.remoteAddress || '');
      if (!names().has(name)) return say(403, { error: 'WRONG_ADDRESS' }); /* another website that only pretends to be this one */
      if (req.method === 'POST') { const from = req.headers.origin; if (from && from !== `http://${host}`) return say(403, { error: 'WRONG_ADDRESS' }); if (!/^application\/json/.test(req.headers['content-type'] || '')) return say(415, { error: 'JSON_ONLY' }); }
      if (url.pathname === '/api/home') {
        if (req.method !== 'POST') return say(405, { error: 'POST_ONLY', app: 'my-finance-kingdom', folder: here ? folder : undefined });
        let p; try { p = JSON.parse(await body(req, home.isOpen(cookie(req)) ? 20e6 : 5000)); } catch (e) { return say(400, { error: 'BAD_SAVE' }); } if (!p || typeof p !== 'object') return say(400, { error: 'BAD_SAVE' });
        try { const { door, ...r } = home.ask(String(p.what), Array.isArray(p.args) ? p.args : [], cookie(req), here); return say(200, r, door ? { 'Set-Cookie': `mfk=${door}; HttpOnly; SameSite=Strict; Path=/` } : {}); } catch (e) { return say(200, { error: /^[A-Z_]+$/.test(e.message) ? e.message : 'SERVER' }); }
      }
      if (url.pathname === '/api/live') {
        if (!home.isOpen(cookie(req))) return say(403, { error: 'LOCKED' }); res.writeHead(200, { ...Object.fromEntries(HEADERS), 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); res.write('retry: 3000\n\n'); const tell = n => res.write(`data: ${n}\n\n`), beat = setInterval(() => res.write(': still here\n\n'), 25000); home.lines.add(tell); req.on('close', () => { clearInterval(beat); home.lines.delete(tell); }); return undefined;
      }
      if (url.pathname === '/api/sheet') { if (!home.isOpen(cookie(req)) && home.store.box.pin) return say(403, { error: 'LOCKED' }); req.body = req.method === 'POST' ? await body(req, 5000) : ''; return sheet(req, { setHeader: (k, v) => res.setHeader(k, v), status(n) { res.statusCode = n; return this; }, json(v) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(v)); }, send(b) { res.end(b); } }); }
      if (req.method !== 'GET' && req.method !== 'HEAD') return say(405, { error: 'GET_ONLY' });
      if (url.pathname === '/config.js') { res.writeHead(200, { ...Object.fromEntries(HEADERS), 'Content-Type': KIND['.js'], 'Cache-Control': 'no-cache' }); return res.end('window.KINGDOM = { home: true };\n'); }
      const file = path.join(PUBLIC, path.normalize(decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname))); if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return say(404, { error: 'NOT_FOUND' });
      const s = fs.statSync(file), tag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`, head = { ...Object.fromEntries(HEADERS), 'Content-Type': KIND[path.extname(file)] || 'application/octet-stream', 'Cache-Control': url.search ? 'public, max-age=31536000, immutable' : 'no-cache', ETag: tag };
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, head); return res.end(); } res.writeHead(200, { ...head, 'Content-Length': s.size }); if (req.method === 'HEAD') return res.end(); return fs.createReadStream(file).pipe(res);
    } catch (e) { if (!res.headersSent) say(500, { error: 'SERVER' }); else res.end(); return undefined; }
  });
  return { server, home };
}

module.exports = { createServer, keeper, addresses };
