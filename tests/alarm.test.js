/**
 * Messages to the phone: locked for the phone alone, sent once, and with no amount in them. From the real database to a phone that is played here.
 */
'use strict';
const { describe, it, before, after } = require('node:test'), assert = require('node:assert/strict'), crypto = require('crypto'), fs = require('fs'), path = require('path'), vm = require('vm');
const { database, login, AGENT } = require('./database.js'), { alarm, seal, ticket, siteOf } = require('../api/alarm.js'), SITE = 'https://my-kingdom.example';
const S = globalThis.crypto.subtle, b64 = b => Buffer.from(b).toString('base64url'), un = s => Buffer.from(s, 'base64url'), P256 = { name: 'ECDH', namedCurve: 'P-256' };

/** A phone: it has a key of its own and can open what is locked for it, the way the standard says (RFC 8291). */
function phone() {
  const e = crypto.createECDH('prime256v1'); e.generateKeys(); const auth = crypto.randomBytes(16), hkdf = (salt, ikm, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, n));
  return { key: b64(e.getPublicKey()), secret: b64(auth), open(body) {
    const salt = body.subarray(0, 16), n = body[20], from = body.subarray(21, 21 + n), locked = body.subarray(21 + n), ikm = hkdf(auth, e.computeSecret(from), Buffer.concat([Buffer.from('WebPush: info\0'), e.getPublicKey(), from]), 32);
    const d = crypto.createDecipheriv('aes-128-gcm', hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12)); d.setAuthTag(locked.subarray(-16)); const words = Buffer.concat([d.update(locked.subarray(0, -16)), d.final()]); assert.equal(words.at(-1), 2); return JSON.parse(words.subarray(0, -1).toString());
  } };
}

describe('the lock of a letter', () => {
  it('gives exactly the example of the standard', async () => {
    const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', p = un(pub), jwk = { kty: 'EC', crv: 'P-256', x: b64(p.subarray(1, 33)), y: b64(p.subarray(33)), ext: true };
    const pair = { publicKey: await S.importKey('jwk', jwk, P256, true, []), privateKey: await S.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, P256, true, ['deriveBits']) };
    const body = await seal('When I grow up, I want to be a watermelon', 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', 'BTBZMqHH6r4Tts7J_aSIgg', { pair, salt: un('DGv6ra1nlYgDCS1FRnbzlw') });
    assert.equal(b64(body), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  });
  it('another phone cannot open it, and no two are alike', async () => { const a = phone(), b = phone(), one = Buffer.from(await seal('{"a":1}', a.key, a.secret)), two = Buffer.from(await seal('{"a":1}', a.key, a.secret)); assert.deepEqual(a.open(one), { a: 1 }); assert.notDeepEqual(one, two); assert.throws(() => b.open(one)); });
  it('the sender proves who it is, for one service and twelve hours', async () => {
    const pair = await S.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']), pub = b64(await S.exportKey('raw', pair.publicKey)), now = 1.8e12, t = await ticket('https://web.push.apple.com/QAbc/x', { public: pub, private: JSON.stringify(await S.exportKey('jwk', pair.privateKey)) }, SITE, now);
    const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(t), [h, c, s] = jwt.split('.'); assert.equal(k, pub); assert.equal(await S.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, un(s), Buffer.from(`${h}.${c}`)), true);
    const claims = JSON.parse(un(c)); assert.deepEqual([JSON.parse(un(h)), claims.aud, claims.exp - now / 1000], [{ typ: 'JWT', alg: 'ES256' }, 'https://web.push.apple.com', 43200]); assert.equal(claims.sub, SITE); assert.doesNotMatch(claims.sub, /@/, 'no e-mail address is given away');
  });
});

describe('from the database to the phone', () => {
  let db, me, a, out, answers; const mine = phone(), dead = phone(), PIN = '482193', url = 'https://x.supabase.co';
  const ask = async (to, { method, headers, body }) => {
    if (to.startsWith(url)) { assert.equal(headers.authorization, 'Bearer secret'); const r = await db.rpc('service_role', {}, to.split('/').pop(), JSON.parse(body)); return new Response(r === null || r === '' ? '' : JSON.stringify(r)); }
    out.push({ to, method, headers, body: Buffer.from(body) }); const s = answers[to] || 201; if (s === 'gone away') throw new Error('no answer'); return new Response(null, { status: s });
  }, ring = (method = 'POST') => alarm(method, { url, secret: 'secret', site: SITE, ask });
  before(async () => {
    db = await database(); await db.pg.exec('alter table auth.users disable trigger all'); [{ id: me }] = await db.sql('insert into auth.users (email) values ($1) returning id', ['me@example.com']); a = await db.allow(login(me, 0, { agent: AGENT.iphone })); out = []; answers = {};
    await db.rpc('authenticated', a, 'kingdom_create_pin', { pin: PIN }); await db.rpc('authenticated', a, 'kingdom_phone', { url: 'https://web.push.apple.com/mine', key: mine.key, secret: mine.secret });
  });
  after(() => db.close());

  it('the database learns where to ring: at the address Vercel names, or at the one that was asked for', async () => {
    assert.equal(siteOf({ VERCEL_PROJECT_PRODUCTION_URL: 'My-Kingdom.vercel.app' }, 'other.vercel.app'), 'https://my-kingdom.vercel.app'); assert.equal(siteOf({}, 'my-kingdom.vercel.app'), 'https://my-kingdom.vercel.app'); for (const bad of [undefined, '', 'localhost', 'a.b/c', 'a.b:80', 'x y.z', 'https://a.b']) assert.equal(siteOf({}, bad), '', String(bad));
    await ring('GET'); assert.deepEqual(await db.sql('select url from kingdom_private.place'), [{ url: SITE }]); assert.deepEqual(await alarm('GET', { url: 'https://x.example', secret: 'secret', site: '', ask: () => { throw new Error('nobody is asked'); } }), { status: 500, body: { error: 'NO_ADDRESS' } });
  });
  it('the keys of the sender are made once, and only the public one is told', async () => { const one = (await ring('GET')).body, two = (await ring('GET')).body; assert.deepEqual(one, two); assert.deepEqual(Object.keys(one), ['key']); assert.equal(un(one.key).length, 65); assert.equal((await db.sql('select count(*)::int n from kingdom_private.post_keys'))[0].n, 1); });
  it('a new device: one letter, with no word that the caller could read', async () => {
    await db.rpc('authenticated', login(me, 0, { agent: AGENT.windows }), 'kingdom_door'); const r = await ring(); assert.deepEqual([r.status, r.body], [200, { ok: true }]); assert.equal(out.length, 1); const [l] = out; assert.deepEqual([l.to, l.method, l.headers['content-encoding'], l.headers.urgency], ['https://web.push.apple.com/mine', 'POST', 'aes128gcm', 'high']); assert.ok(!l.body.toString('latin1').includes('Windows'));
    assert.deepEqual(mine.open(l.body), { title: 'Is that you?', body: 'Windows, Chrome wants to open your kingdom. Open the app to allow it or to throw it out.', tag: 'asked' }); await ring(); await ring(); assert.equal(out.length, 1, 'ringing again sends nothing twice');
  });
  it('five wrong PINs, and a phone that is gone does not stop the others and is forgotten', async () => {
    const w = await db.allow(login(me, 0, { agent: AGENT.mac })); for (const [c, u] of [[await db.allow(login(me)), 'https://fcm.googleapis.com/fcm/send/dead'], [await db.allow(login(me)), 'https://web.push.apple.com/quiet']]) { await db.rpc('authenticated', c, 'kingdom_unlock', { pin: PIN }); await db.rpc('authenticated', c, 'kingdom_phone', { url: u, key: dead.key, secret: dead.secret }); }
    out = []; answers = { 'https://fcm.googleapis.com/fcm/send/dead': 410, 'https://web.push.apple.com/quiet': 'gone away' }; for (let i = 0; i < 5; i++) await db.rpc('authenticated', w, 'kingdom_unlock', { pin: '000001' }); await ring(); assert.equal(out.length, 3); const l = out.find(x => x.to.endsWith('/mine')); assert.match(mine.open(l.body).body, /five wrong PINs on Mac, Safari/);
    assert.deepEqual((await db.sql('select endpoint e from kingdom_private.phones order by 1')).map(p => p.e), ['https://web.push.apple.com/mine', 'https://web.push.apple.com/quiet']);
  });
  it('no letter holds an amount, and other ways of asking are refused', async () => { const words = fs.readFileSync(path.join(__dirname, '..', 'api/alarm.js'), 'utf8'); assert.doesNotMatch(words, /₹|amount\b.*\$\{/); assert.equal((await ring('PUT')).status, 405); assert.equal((await alarm('POST', { url, secret: 'secret', site: SITE, ask: async () => new Response('no', { status: 500 }) })).status, 500); });
});

describe('the helper on the phone', () => {
  const on = {}, shown = [], opened = [], windows = []; let focused = 0;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/sw.js'), 'utf8'), { self: { addEventListener: (n, f) => { on[n] = f; }, skipWaiting() {}, registration: { showNotification: async (t, o) => { shown.push([t, o.body, o.tag]); } }, clients: { claim: async () => {}, matchAll: async () => windows, openWindow: async u => { opened.push(u); } } } });
  const go = async (n, e) => { let p; on[n]({ ...e, waitUntil: x => { p = x; } }); await p; };
  it('shows the words of a letter, and something useful when there are none', async () => { await go('push', { data: { json: () => ({ title: 'Is that you?', body: 'Windows', tag: 'asked' }) } }); await go('push', { data: null }); await go('push', { data: { json: () => ({ title: 5, body: { a: 1 } }) } }); assert.deepEqual(shown, [['Is that you?', 'Windows', 'asked'], ...Array(2).fill(['My Finance Kingdom', 'Something happened with your login. Open the app and look.', 'door'])]); });
  it('a tap opens the app, or the window that is there already', async () => { await go('notificationclick', { notification: { close() {} } }); assert.deepEqual(opened, ['/']); windows.push({ focus: async () => { focused++; } }); await go('notificationclick', { notification: { close() {} } }); assert.deepEqual([opened.length, focused], [1, 1]); });
  it('keeps no page and no number', () => { assert.deepEqual(Object.keys(on).sort(), ['activate', 'install', 'notificationclick', 'push']); });
});
