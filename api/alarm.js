/**
 * Only for your own cloud: sends the loud lines of the diary to your phone, for example a new device, five wrong PINs, a new password.
 * The database rings here, see kingdom_private.ring() in supabase/setup.sql. Anybody else may ring too: the caller learns nothing, and every letter is sent only once.
 * GET answers with the public key of the sender, which a phone needs before it takes messages, and tells the database where to ring.
 * A letter is locked for the phone itself (RFC 8291), so Apple, Google or Mozilla cannot read it. It never holds an amount.
 */
'use strict';
const { settings } = require('../tools/settings.js'), { webcrypto } = require('crypto');
const S = webcrypto.subtle, enc = new TextEncoder(), CURVE = 'P-256', to64 = b => Buffer.from(b).toString('base64url'), un64 = s => new Uint8Array(Buffer.from(s, 'base64url'));
const join = (...list) => new Uint8Array(Buffer.concat(list.map(x => Buffer.from(x))));
const hkdf = async (salt, secret, info, n) => new Uint8Array(await S.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await S.importKey('raw', secret, 'HKDF', false, ['deriveBits']), n * 8));

/** Locks a letter so that only this phone can read it. pair and salt are new each time, the tests bring their own. */
async function seal(words, p256dh, auth, { pair, salt } = {}) {
  const phone = un64(p256dh); pair = pair || await S.generateKey({ name: 'ECDH', namedCurve: CURVE }, true, ['deriveBits']); salt = salt || webcrypto.getRandomValues(new Uint8Array(16));
  const mine = new Uint8Array(await S.exportKey('raw', pair.publicKey)), theirs = await S.importKey('raw', phone, { name: 'ECDH', namedCurve: CURVE }, false, []);
  const shared = new Uint8Array(await S.deriveBits({ name: 'ECDH', public: theirs }, pair.privateKey, 256)), secret = await hkdf(un64(auth), shared, join(enc.encode('WebPush: info\0'), phone, mine), 32);
  const key = await S.importKey('raw', await hkdf(salt, secret, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']), iv = await hkdf(salt, secret, enc.encode('Content-Encoding: nonce\0'), 12);
  return join(salt, [0, 0, 16, 0, mine.length], mine, new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv }, key, join(enc.encode(words), [2]))));
}
/** Proves to the message service who sends (RFC 8292). Good for twelve hours, and only for that service. site: the address of this app. */
async function ticket(endpoint, keys, site, now = Date.now()) {
  const key = await S.importKey('jwk', JSON.parse(keys.private), { name: 'ECDSA', namedCurve: CURVE }, false, ['sign']), part = o => to64(enc.encode(JSON.stringify(o)));
  const head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: site })}`;
  return `vapid t=${head}.${to64(await S.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head)))}, k=${keys.public}`;
}

const WORDS = {
  asked: d => ['Is that you?', `${d} wants to open your kingdom. Open the app to allow it or to throw it out.`],
  forgot: d => ['A new PIN?', `${d} asks for a new PIN. Open the app and look if that is you.`],
  five: d => ['Five wrong PINs', `Somebody typed five wrong PINs on ${d}.`],
  ten: d => ['Ten wrong PINs', `${d} has been thrown out.`],
  password: () => ['Your password was changed', 'If that was not you, set a new one with a setup code from Supabase.'],
  app: () => ['A second key was set up', 'If that was not you, open the app and throw out all other devices.'],
  appoff: () => ['Your second key was taken away', 'If that was not you, set a new password with a setup code from Supabase.'],
  code: d => ['A setup code was used', `On ${d}. If that was not you, open the app and throw out all other devices.`]
};

/** method: GET or POST. ask: how to reach Supabase and the message services, the tests bring their own. */
async function alarm(method, { url, secret, site, ask = fetch }) {
  if (method !== 'GET' && method !== 'POST') return { status: 405, body: { error: 'POST_ONLY' } };
  if (!url || !secret) return { status: 500, body: { error: 'NO_KEYS' } };
  const rpc = async (name, args = {}) => {
    const r = await ask(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: secret, authorization: `Bearer ${secret}`, 'content-type': 'application/json' }, body: JSON.stringify(args) });
    if (!r.ok) throw new Error(name); const text = await r.text(); return text ? JSON.parse(text) : null;
  };
  try {
    if (method === 'GET') {
      if (!site) return { status: 500, body: { error: 'NO_ADDRESS' } }; /* the database would not know where to ring */
      let sender = await rpc('kingdom_post_key'); await rpc('kingdom_place', { url: site });
      if (!sender) { const pair = await S.generateKey({ name: 'ECDSA', namedCurve: CURVE }, true, ['sign', 'verify']); sender = await rpc('kingdom_post_key', { public_key: to64(await S.exportKey('raw', pair.publicKey)), private_key: JSON.stringify(await S.exportKey('jwk', pair.privateKey)) }); }
      return { status: 200, body: { key: sender } };
    }
    const { letters, phones, keys } = await rpc('kingdom_post');
    if (keys) for (const l of letters) for (const p of phones) {
      const words = WORDS[l.what]; if (!words) continue; const [title, body] = words(l.device || 'Unknown device');
      try {
        const r = await ask(p.endpoint, { method: 'POST', redirect: 'error', headers: { authorization: await ticket(p.endpoint, keys, site || 'https://github.com/Jatin18012000/My-Finance-Kingdom'), ttl: '86400', urgency: 'high', 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream' }, body: await seal(JSON.stringify({ title, body, tag: l.what }), p.p256dh, p.auth) });
        if (r.status === 404 || r.status === 410) await rpc('kingdom_phone_gone', { phone: p.endpoint }); /* the app was removed from that phone */
      } catch (e) { /* one phone that cannot be reached does not stop the others */ }
    }
    return { status: 200, body: { ok: true } };
  } catch (e) { return { status: 500, body: { error: 'SERVER' } }; }
}

/** The address of this app, as Vercel names it. Without that the one that was asked for: Vercel only answers to the addresses of this project, so a visitor cannot send the database somewhere else. */
const siteOf = (env, host) => { const name = [env.VERCEL_PROJECT_PRODUCTION_URL, host].find(x => /^(?=.*\.)[a-z0-9.-]+$/i.test(x || '')); return name ? `https://${name.toLowerCase()}` : ''; };
module.exports = async (req, res) => { res.setHeader('Cache-Control', 'no-store'); const r = await alarm(req.method, { ...settings(), site: siteOf(process.env, (req.headers || {}).host) }); res.status(r.status).json(r.body); };
Object.assign(module.exports, { alarm, seal, ticket, siteOf });
