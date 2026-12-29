/**
 * A small stand-in for Supabase around the real database of the app: logins, the calls of the page, api/claim.js and the live signal.
 * Every test gets its own person. Everything is invented.
 */
'use strict';
const crypto = require('crypto');
const { database, login } = require('./database.js'), Kingdom = require('../public/rules.js');
const { claim } = require('../api/claim.js');

let shared = null;
const db = () => (shared = shared || (async () => { const d = await database(); await d.pg.exec('alter table auth.users disable trigger all'); return d; })());
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');

/** One person with a login. now: the time on their devices. account false: the very first day, nothing exists yet. */
async function cloud({ now = '2026-12-21 20:00', account = true } = {}) {
  const d = await db(), email = `person-${crypto.randomUUID().slice(0, 8)}@example.com`, tokens = new Map(), sockets = new Set();
  const g = { d, email, password: 'an invented password', user: null, code: 'ABCD-EFGH-JKMN', pass: false, clock: { ms: new Date(now.replace(' ', 'T') + ':00+05:30').getTime() }, me: null };
  if (account) g.user = (await d.sql('insert into auth.users (email) values ($1) returning id', [email]))[0].id;
  g.tick = async minutes => { g.clock.ms += minutes * 60000; if (g.user) for (const [t, c] of [['pins', 'until'], ['doors', 'until']]) await d.sql(`update kingdom_private.${t} set ${c} = ${c} - make_interval(mins => $1) where owner = $2`, [minutes, g.user]); };
  const saved = async () => { const [p] = await d.sql('select owner, n from public.kingdom_pulse where owner = $1', [g.user]); for (const s of sockets) s(p); };
  /* All tests share one database, but a setup code belongs to one person. So the code itself is played here, and what it allows is given to the real database just before a new PIN. */
  const rpc = async (c, name, args) => {
    if (name === 'kingdom_use_code') { if (same(args.code)) { g.code = 'USED-USED-USED'; g.pass = true; } return { ok: g.pass }; }
    const r = await d.rpc('authenticated', c, name, args, name === 'kingdom_create_pin' && g.pass ? 'select kingdom_private.give_pass()' : ''); if (name === 'kingdom_save') await saved(); if (name === 'kingdom_create_pin' && r.ok) g.pass = false;
    return name === 'kingdom_door' && g.pass ? { ...r, may: true } : r;
  }, same = code => String(code).replace(/[^A-Za-z0-9]/g, '').toUpperCase() === g.code.replace(/-/g, '');

  /* ---------- a second device of the same person ---------- */
  let raw = null;
  g.open = async (pin = '482193') => {
    if (!g.me) g.me = login(g.user, 1);
    const r = await rpc(g.me, 'kingdom_unlock', { pin }); if (r.create) await rpc(g.me, 'kingdom_create_pin', { pin }); else if (!r.ok) throw new Error('second device: ' + JSON.stringify(r));
    raw = await rpc(g.me, 'kingdom_load'); return { state: Kingdom.state(raw, g.clock.ms), raw };
  };
  g.save = async p => { if (!raw) await g.open(); raw = await rpc(g.me, 'kingdom_save', { p: Kingdom.withWorth(raw, p, g.clock.ms) }); }; /* the same as store.js does */
  g.settings = async p => { await g.open(); await g.save(Kingdom.settingsPatch(raw, p, g.clock.ms)); };
  g.pinIs = pin => d.sql('select extensions.crypt($1, hash) = hash ok from kingdom_private.pins where owner = $2', [pin, g.user]).then(r => !!r[0] && r[0].ok);

  /* ---------- what the page asks over the internet ---------- */
  const session = (claims = login(g.user, 0)) => {
    const at = Math.floor(g.clock.ms / 1000), access_token = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ ...claims, iat: at, exp: at + 3600 })}.x`, refresh_token = crypto.randomUUID();
    tokens.set(access_token, claims); tokens.set(refresh_token, claims);
    return { access_token, refresh_token, token_type: 'bearer', expires_in: 3600, expires_at: at + 3600, user: { id: g.user, email: g.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };
  };
  g.session = session; g.end = async () => { tokens.clear(); await d.sql('delete from auth.sessions where user_id = $1', [g.user]); g.me = null; }; /* every login ends, as if the password was changed */
  const admin = async (url, { method, body }) => { /* what api/claim.js reaches with the secret key */
    const p = JSON.parse(body || '{}'), say = (status, v) => ({ ok: status < 300, text: async () => JSON.stringify(v) });
    if (url.endsWith('/kingdom_check_code')) return say(200, same(p.code));
    if (url.endsWith('/kingdom_owner')) return say(200, g.user ? { id: g.user, email: g.email } : null);
    if (url.endsWith('/kingdom_used_code')) { g.code = 'USED-USED-USED'; await g.end(); g.pass = true; return say(204, null); }
    if (/password/.test(p.password)) { if (/^password/.test(p.password)) return say(422, { msg: 'Password is known to be weak and easy to guess', error_code: 'weak_password' }); }
    if (method === 'PUT') { g.password = p.password; return say(200, {}); }
    g.user = (await d.sql('insert into auth.users (email) values ($1) returning id', [p.email]))[0].id; g.email = p.email; g.password = p.password; g.code = 'USED-USED-USED'; return say(200, {});
  };
  g.answer = async ({ path, query, method, headers, body }) => {
    const p = body ? JSON.parse(body) : {}, claims = tokens.get((headers.authorization || '').replace(/^Bearer /, ''));
    if (path === '/auth/v1/token') {
      if (query.get('grant_type') === 'refresh_token') { const c = tokens.get(p.refresh_token); return c ? [200, session(c)] : [400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }]; }
      return p.email === g.email && p.password === g.password ? [200, session()] : [400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }];
    }
    if (path === '/auth/v1/logout') { if (claims) await d.end(claims); for (const [k, c] of tokens) if (c === claims) tokens.delete(k); return [204, null]; }
    if (path === '/api/claim') { const r = await claim(p, { url: 'https://test.supabase.co', secret: 'sb_secret_test', ask: admin }); return [r.status, r.body]; }
    if (path.startsWith('/rest/v1/rpc/')) {
      if (!claims) return [401, { code: '42501', message: 'permission denied for function ' + path.split('/').pop() }];
      try { return [200, await rpc(claims, path.split('/').pop(), p)]; } catch (e) { return [400, { code: e.code || 'P0001', message: e.message, details: null, hint: null }]; }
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
module.exports = { cloud };
