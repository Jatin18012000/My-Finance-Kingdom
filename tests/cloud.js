/**
 * A small stand-in for Supabase around the real database of the app: logins, the authenticator app, the calls of the page, api/claim.js and the live signal.
 * Every test gets its own person. Everything is invented.
 */
'use strict';
const crypto = require('crypto');
const { database, login } = require('./database.js'), Kingdom = require('../public/rules.js');
const { claim } = require('../api/claim.js');

let shared = null;
const db = () => (shared = shared || (async () => { const d = await database(); await d.pg.exec('alter table auth.users disable trigger all'); return d; })());
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), PIN = '482193';

/** One person with a login. now: the time on their devices. account false: the very first day, nothing exists yet. */
async function cloud({ now = '2026-12-21 20:00', account = true } = {}) {
  const d = await db(), email = `person-${crypto.randomUUID().slice(0, 8)}@example.com`, tokens = new Map(), sockets = new Set(); let heard = 0;
  /* proof: the code that the authenticator app shows. pass: a setup code was just used, so the next login needs no other device */
  const g = { d, email, password: 'an invented password', user: null, code: 'ABCD-EFGH-JKMN', proof: '314159', pass: false, clock: { ms: new Date(now.replace(' ', 'T') + ':00+05:30').getTime() }, me: null };
  if (account) g.user = (await d.sql('insert into auth.users (email) values ($1) returning id', [email]))[0].id;
  g.tick = async minutes => { g.clock.ms += minutes * 60000; if (g.user) for (const [t, c] of [['pins', 'until'], ['doors', 'until'], ['doors', 'sure'], ['devices', 'seen'], ['devices', 'asked'], ['devices', 'may_pin']]) await d.sql(`update kingdom_private.${t} set ${c} = ${c} - make_interval(secs => $1) where owner = $2`, [minutes * 60, g.user]); };
  /** Tells every open page when the counter has moved, as Supabase does. */
  const signal = async () => { const [p] = await d.sql('select owner, n from public.kingdom_pulse where owner = $1', [g.user]); if (!p || p.n === heard) return; heard = p.n; for (const s of sockets) s(p); };
  const same = code => String(code).replace(/[^A-Za-z0-9]/g, '').toUpperCase() === g.code.replace(/-/g, '');
  const rpc = async (c, name, args) => {
    /* all tests share one database, but a setup code belongs to one person. So the code itself is played here. What the database does with it is in door.test.js */
    if (name === 'kingdom_use_code') { if (!same(args.code)) return { ok: false }; g.code = 'USED-USED-USED'; await d.sign(c); await d.sql(`update kingdom_private.devices set allowed = coalesce(allowed, now()), may_pin = now() + interval '10 minutes', wants_pin = null, seen = now() where session = $1`, [c.session_id]); return { ok: true }; }
    if (name === 'kingdom_door' && g.pass && g.user) { await d.sign(c); await d.sql(`update kingdom_private.devices set allowed = now(), may_pin = now() + interval '10 minutes', told = true where session = $1`, [c.session_id]); g.pass = false; }
    const r = await d.rpc('authenticated', c, name, args); await signal(); return r;
  };

  /* ---------- a second device of the same person ---------- */
  let raw = null;
  g.open = async (pin = PIN) => {
    if (!g.me) g.me = await d.allow(login(g.user, 1));
    const r = await rpc(g.me, 'kingdom_unlock', { pin }); if (r.create) await rpc(g.me, 'kingdom_create_pin', { pin }); else if (!r.ok) throw new Error('second device: ' + JSON.stringify(r));
    raw = await rpc(g.me, 'kingdom_load'); return { state: Kingdom.state(raw, g.clock.ms), raw };
  };
  g.save = async p => { if (!raw) await g.open(); if (p.clean || Object.values(p.months || {}).includes(null)) await rpc(g.me, 'kingdom_sure', { pin: PIN }); raw = await rpc(g.me, 'kingdom_save', { p: Kingdom.withWorth(raw, p, g.clock.ms) }); }; /* the same as store.js does */
  g.settings = async p => { await g.open(); await g.save(Kingdom.settingsPatch(raw, p, g.clock.ms)); };
  g.ask = (name, args) => rpc(g.me, name, args); g.as = rpc; /* as another login */
  g.pinIs = pin => d.sql('select extensions.crypt($1, hash) = hash ok from kingdom_private.pins where owner = $2', [pin, g.user]).then(r => !!r[0] && r[0].ok);
  g.device = () => d.sql('select * from kingdom_private.devices where owner = $1 and session is not null order by asked desc limit 1', [g.user]).then(r => r[0]);

  /* ---------- what the page asks over the internet ---------- */
  const factors = async () => (await d.sql('select id, status::text status from auth.mfa_factors where user_id = $1', [g.user])).map(f => ({ ...f, factor_type: 'totp', friendly_name: 'My Finance Kingdom', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }));
  const person = async () => ({ id: g.user, email: g.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, factors: await factors(), created_at: '2026-01-01T00:00:00Z' });
  const pass = async claims => {
    const at = Math.floor(g.clock.ms / 1000), access_token = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ ...claims, iat: at, exp: at + 3600 })}.x`, refresh_token = crypto.randomUUID(); await d.sign(claims);
    tokens.set(access_token, claims); tokens.set(refresh_token, claims);
    return { access_token, refresh_token, token_type: 'bearer', expires_in: 3600, expires_at: at + 3600, user: await person() };
  };
  /** The login of a device that was allowed long ago. */
  g.session = async () => pass(await d.allow(login(g.user, 0)));
  const endAll = (but = '') => d.sql('delete from auth.sessions where user_id = $1 and id::text <> $2', [g.user, but]);
  g.end = async () => { tokens.clear(); await endAll(); }; /* every login ends, as if the password was changed */
  const admin = async (url, { method, body }) => { /* what api/claim.js reaches with the secret key */
    const p = JSON.parse(body || '{}'), say = (status, v) => ({ ok: status < 300, text: async () => JSON.stringify(v) });
    if (url.endsWith('/kingdom_check_code')) return say(200, same(p.code));
    if (url.endsWith('/kingdom_owner')) return say(200, g.user ? { id: g.user, email: g.email } : null);
    if (url.endsWith('/kingdom_used_code')) { g.code = 'USED-USED-USED'; tokens.clear(); await endAll(); g.pass = true; return say(204, null); }
    const factor = /\/factors(?:\/([0-9a-f-]+))?$/.exec(url); if (factor) { if (method === 'DELETE') await d.sql('delete from auth.mfa_factors where id = $1', [factor[1]]); return say(200, method === 'GET' ? await factors() : {}); }
    if (/password/.test(p.password)) { if (/^password/.test(p.password)) return say(422, { msg: 'Password is known to be weak and easy to guess', error_code: 'weak_password' }); }
    if (method === 'PUT') { g.password = p.password; return say(200, {}); }
    g.user = (await d.sql('insert into auth.users (email) values ($1) returning id', [p.email]))[0].id; g.email = p.email; g.password = p.password; g.code = 'USED-USED-USED'; g.pass = true; return say(200, {});
  };
  g.answer = async ({ path, query, method, headers, body }) => {
    const p = body ? JSON.parse(body) : {}, claims = tokens.get((headers.authorization || '').replace(/^Bearer /, '')), alive = async c => !!c && (await d.sql('select 1 from auth.sessions where id = $1', [c.session_id])).length > 0, agent = headers['user-agent'];
    if (path === '/auth/v1/token') {
      if (query.get('grant_type') === 'refresh_token') { const c = tokens.get(p.refresh_token); return (await alive(c)) ? [200, await pass(c)] : [400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }]; }
      return p.email === g.email && p.password === g.password ? [200, await pass(login(g.user, 0, { agent, ip: '198.51.100.9' }))] : [400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }];
    }
    if (path === '/auth/v1/logout') { if (claims) await d.sql('delete from auth.sessions where id = $1', [claims.session_id]); for (const [k, c] of tokens) if (c === claims) tokens.delete(k); return [204, null]; }
    if (path === '/api/claim') { const r = await claim(p, { url: 'https://test.supabase.co', secret: 'sb_secret_test', ask: admin }); return [r.status, r.body]; }
    if (path === '/api/alarm') return [200, { key: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM' }];
    if (path === '/auth/v1/user') {
      if (!(await alive(claims))) return [403, { code: 403, error_code: 'session_not_found', msg: 'Session from session_id claim in JWT does not exist' }];
      if (method === 'PUT') { if (claims.aal !== 'aal2' && (await factors()).some(f => f.status === 'verified')) return [401, { code: 401, error_code: 'insufficient_aal', msg: 'AAL2 session is required to update email or password when MFA is enabled.' }]; if (/^password/.test(p.password)) return [422, { code: 422, error_code: 'weak_password', msg: 'Password is known to be weak and easy to guess' }]; g.password = p.password; await endAll(claims.session_id); }
      return [200, await person()];
    }
    const at = /^\/auth\/v1\/factors(?:\/([0-9a-f-]+)(?:\/(challenge|verify))?)?$/.exec(path);
    if (at) {
      if (!(await alive(claims))) return [403, { code: 403, error_code: 'session_not_found', msg: 'Session not found' }];
      if (!at[1]) { const [f] = await d.sql('insert into auth.mfa_factors (user_id) values ($1) returning id', [g.user]); return [200, { id: f.id, type: 'totp', friendly_name: p.friendly_name, totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path d="M0 0h8v8H0z" fill="#fff"/><path d="M1 1h2v2H1zM5 1h2v2H5zM1 5h2v2H1zM4 4h1v1H4zM6 6h1v1H6z"/></svg>', secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', uri: 'otpauth://totp/My%20Finance%20Kingdom:x?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=My%20Finance%20Kingdom' } }]; }
      if (method === 'DELETE') { const f = (await factors()).find(x => x.id === at[1]); if (f && f.status === 'verified' && claims.aal !== 'aal2') return [422, { code: 422, error_code: 'insufficient_aal', msg: 'AAL2 required to unenroll verified factor' }]; await d.sql('delete from auth.mfa_factors where id = $1', [at[1]]); return [200, { id: at[1] }]; }
      if (at[2] === 'challenge') return [200, { id: crypto.randomUUID(), type: 'totp', expires_at: Math.floor(g.clock.ms / 1000) + 300 }];
      if (p.code !== g.proof) return [422, { code: 422, error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' }];
      await d.sql(`update auth.mfa_factors set status = 'verified' where id = $1`, [at[1]]); claims.aal = 'aal2'; await d.sql(`update auth.sessions set aal = 'aal2' where id = $1`, [claims.session_id]); await d.sql(`delete from auth.sessions where user_id = $1 and aal = 'aal1'`, [g.user]); /* logins without the code end */
      return [200, await pass(claims)];
    }
    if (path.startsWith('/rest/v1/rpc/')) {
      if (!claims) return [401, { code: '42501', message: 'permission denied for function ' + path.split('/').pop() }];
      try { return [200, await rpc({ ...claims, agent, ip: '198.51.100.9' }, path.split('/').pop(), p)]; } catch (e) { return [400, { code: e.code || 'P0001', message: e.message, details: null, hint: null }]; }
    }
    return [404, { message: 'fake: no such address ' + path }];
  };
  /** The live line of one page, in the language of Supabase Realtime. */
  g.socket = ws => {
    let topic = '', flat = true;
    const send = (ref, t, event, payload, join = null) => ws.send(JSON.stringify(flat ? [join, ref, t, event, payload] : { topic: t, event, payload, ref, join_ref: join }));
    const push = record => { if (topic) send(null, topic, 'postgres_changes', { ids: [1], data: { type: 'UPDATE', schema: 'public', table: 'kingdom_pulse', commit_timestamp: '2026-12-21T00:00:00Z', columns: [{ name: 'owner', type: 'uuid' }, { name: 'n', type: 'int8' }], record, old_record: {}, errors: null } }); };
    sockets.add(push);
    ws.onMessage(text => {
      const m = JSON.parse(text); flat = Array.isArray(m); const [join, ref, t, event, payload] = flat ? m : [m.join_ref, m.ref, m.topic, m.event, m.payload];
      if (event === 'phx_join') {
        const want = payload.config.postgres_changes, who = tokens.get(payload.access_token); g.joined = { want, signedIn: !!who };
        if (who) topic = t; send(ref, t, 'phx_reply', { status: 'ok', response: { postgres_changes: want.map(w => ({ id: 1, ...w })) } }, join);
      } else { if (event === 'phx_leave') topic = ''; send(ref, t, 'phx_reply', { status: 'ok', response: {} }, join); }
    });
    ws.onClose(() => sockets.delete(push)); g.drop = () => { sockets.delete(push); ws.close(); };
  };
  return g;
}
module.exports = { cloud, PIN };
