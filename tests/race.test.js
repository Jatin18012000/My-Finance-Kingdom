/**
 * Crowds: a hundred guesses or saves at the very same moment, on a database that was made with the first version and updated while it was in use. The other
 * tests use a Postgres that answers one after the other, so they cannot show a race. These need a real server on which they may make a new database, for example
 *   KINGDOM_PG=postgres://postgres@127.0.0.1:5432/postgres npm run test:races
 * Without that they are skipped. Everything in here is invented. Never point this at a database that is in use.
 */
'use strict';
const { describe, it, before, after } = require('node:test'), assert = require('node:assert/strict'), crypto = require('crypto');
const { SUPABASE, SETUP, FIRST, SECOND, AGENT } = require('./database.js'), SERVER = process.env.KINGDOM_PG || '', PIN = '482193', KEY = n => n.toString(16).padStart(64, '0');

describe('a crowd at the same moment', { skip: !SERVER && 'no database server given' }, () => {
  let pool, me, phone, was, n = 0; const q = async (s, v) => (await pool.query(s, v)).rows, calm = () => q(`update kingdom_private.pins set bad = 0, until = '-infinity'`);
  const call = async (c, name, args = {}, role = 'authenticated') => {
    const p = await pool.connect(), k = Object.keys(args);
    try { await p.query('begin'); await p.query(`select set_config('request.jwt.claims', $1, true), set_config('request.headers', $2, true)`, [JSON.stringify(c), JSON.stringify({ 'user-agent': c.agent || '', 'x-forwarded-for': '203.0.113.9' })]); await p.query('set local role ' + role); const r = (await p.query(`select public.${name}(${k.map((x, i) => `${x} => $${i + 1}`)}) a`, k.map(x => (args[x] && typeof args[x] === 'object' ? JSON.stringify(args[x]) : args[x])))).rows[0].a; await p.query('commit'); return r; } catch (e) { await p.query('rollback').catch(() => {}); return { error: e.message, code: e.code }; } finally { p.release(); }
  };
  const login = async (agent, used = '1 minute') => { const s = crypto.randomUUID(); await q(`insert into auth.sessions (id, user_id, user_agent, ip, created_at, refreshed_at) values ($1, $2, $3, '203.0.113.9', now() - interval '20 days', (now() - $4::interval) at time zone 'UTC')`, [s, me, agent, used]); return { sub: me, role: 'authenticated', session_id: s, agent, amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }] }; };
  const allowed = async count => Promise.all(Array.from({ length: count }, async () => { const c = await login(AGENT.mac); await call(c, 'kingdom_door', { key: KEY(1e6 + n++) }); await q('update kingdom_private.devices set allowed = now() where session = $1', [c.session_id]); return c; }));

  /** Whoever is sent away in the middle of a save is refused, and then nothing of that save is there. */
  const refusedOrWhole = async (r, name) => { assert.deepEqual(r.filter(x => x && x.error && !/SIGNED_OUT|LOCKED|row-level security/.test(x.error)), []); assert.equal((await q('select count(*)::int n from public.kingdom_entries where id like $1', [name + '-%']))[0].n, r.filter(x => x && x.entries).length); };

  before(async () => {
    const { Pool, Client } = require('pg'), name = `race_${Date.now()}`, root = new Client({ connectionString: SERVER }); await root.connect();
    for (const r of ['anon nologin', 'authenticated nologin', 'service_role nologin bypassrls']) await root.query(`do $$ begin create role ${r}; exception when duplicate_object then null; end $$`); await root.query('create database ' + name); await root.end();
    const at = new URL(SERVER); at.pathname = '/' + name; pool = new Pool({ connectionString: at.href, max: 80 }); await pool.query(SUPABASE.replace(/create role anon[^\n]*\n/, '\n')); await pool.query(FIRST);
    const [{ c }] = await q('select kingdom_private.new_setup_code() c'); [{ id: me }] = await q('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id', ['me@example.com', JSON.stringify({ setup_code: c })]); phone = await login(AGENT.iphone, '1 hour'); assert.deepEqual(await call(phone, 'kingdom_create_pin', { pin: '4821' }), { ok: true });
    await call(phone, 'kingdom_save', { p: { months: Object.fromEntries(['2026-10', '2026-11', '2026-12'].map((k, i) => [k, [{ t: 'income', n: 'Salary', a: 50000 + i }]])), settings: { values: { dailyLimit: 9000 } } } }); was = await call(phone, 'kingdom_load');
    await pool.query(SECOND); await q(`update kingdom_private.doors set until = now() + interval '1 hour'`); await Promise.all([pool.query(SETUP), ...Array.from({ length: 20 }, () => call(phone, 'kingdom_load'))]); /* the new version arrives while the app is in use */
  });
  after(() => pool && pool.end());

  it('an update keeps every number, and the four digits of today lead to six', async () => {
    const now = await call(phone, 'kingdom_load'); assert.deepEqual([now.months, now.settings, now.entries], [was.months, was.settings, was.entries]); assert.deepEqual(await call(phone, 'kingdom_unlock', { pin: '4821' }), { ok: true }); assert.equal((await call(phone, 'kingdom_door')).kind, '4'); assert.deepEqual(await call(phone, 'kingdom_change_pin', { old_pin: '4821', new_pin: PIN }), { ok: true });
    assert.equal((await call(await login(AGENT.windows), 'kingdom_unlock', { pin: PIN })).new, true, 'a login on a new device does not get in with the PIN alone');
  });
  it('wrong PINs: five are looked at, everybody else waits', async () => { const r = await Promise.all((await allowed(100)).map((c, i) => call(c, 'kingdom_unlock', { pin: String(500000 + i) }))); assert.deepEqual([r.filter(x => x.left !== undefined).length, r.filter(x => x.wait).length, r.filter(x => x.error).length], [4, 96, 0]); await calm(); });
  it('the number of a new device: the third wrong one ends the request', async () => {
    await call(phone, 'kingdom_unlock', { pin: PIN }); await call(phone, 'kingdom_sure', { pin: PIN }); const w = await login(AGENT.windows), { number } = await call(w, 'kingdom_door', { key: KEY(1) }), [{ id }] = await q('select id from kingdom_private.devices where session = $1', [w.session_id]);
    const r = await Promise.all(Array.from({ length: 90 }, (_, i) => 10 + i).filter(x => x !== number).map(x => call(phone, 'kingdom_allow', { device: id, number: x }))); assert.deepEqual([r.filter(x => x.ok).length, r.filter(x => x.left !== undefined).length], [0, 2]); assert.equal((await call(w, 'kingdom_door')).out, true);
  });
  it('setup codes: one login gets in with it, and guessing ends after twenty', async () => {
    await q('select kingdom_private.give_pass()'); const crowd = await Promise.all(Array.from({ length: 40 }, () => login(AGENT.mac))), r = await Promise.all(crowd.map((c, i) => call(c, 'kingdom_door', { key: KEY(100 + i) }))); assert.deepEqual([r.filter(x => x.ok).length, r.filter(x => x.error).length], [1, 0]);
    const [{ c: code }] = await q('select kingdom_private.new_setup_code() c'), late = crowd[r.findIndex(x => !x.ok)], g = await Promise.all(crowd.filter(c => c !== late).map((c, i) => call(c, 'kingdom_use_code', { code: 'WRONG' + i }))); assert.equal(g.filter(x => x.ok).length, 0); assert.equal((await call(late, 'kingdom_use_code', { code })).ok, false);
  });
  it('saves: none is lost, and one copy of the day is kept', async () => { const { pulse } = await call(phone, 'kingdom_load'), r = await Promise.all(Array.from({ length: 100 }, (_, i) => call(phone, 'kingdom_save', { p: { entries: [{ id: 'race-' + String(i).padStart(6, '0'), d: '2026-12-04', n: 'r', a: 1, t: 'daily' }] } }))); assert.deepEqual(r.filter(x => x.error), []); const now = await call(phone, 'kingdom_load'); assert.deepEqual([now.entries.length, now.pulse], [100, pulse + 100]); assert.equal((await q(`select count(*)::int n from kingdom_private.copies where why = 'day'`))[0].n, 1); });
  it('everybody is sent away while they save', async () => {
    const crowd = await allowed(20); await Promise.all(crowd.map(c => call(c, 'kingdom_unlock', { pin: PIN }))); await call(phone, 'kingdom_sure', { pin: PIN }); const r = await Promise.all([...crowd.map(c => call(c, 'kingdom_save', { p: { entries: [{ id: 'mix-' + c.session_id.slice(0, 8), d: '2026-12-05', n: 'm', a: 1, t: 'daily' }] } })), call(phone, 'kingdom_throw_out')]);
    await refusedOrWhole(r, 'mix'); assert.equal((await q('select count(*)::int n from auth.sessions'))[0].n, 1, 'only the phone is left'); assert.equal((await call(crowd[0], 'kingdom_load')).error, 'SIGNED_OUT');
  });
  it('a new password ends every login, also in the middle of a save', async () => {
    const crowd = await allowed(20); await Promise.all(crowd.map(c => call(c, 'kingdom_unlock', { pin: PIN }))); const r = await Promise.all([...crowd.map(c => call(c, 'kingdom_save', { p: { entries: [{ id: 'new-' + c.session_id.slice(0, 8), d: '2026-12-06', n: 'm', a: 1, t: 'daily' }] } })), call({}, 'kingdom_used_code', {}, 'service_role')]);
    await refusedOrWhole(r, 'new'); assert.equal((await q('select count(*)::int n from auth.sessions'))[0].n, 0); assert.equal((await call(crowd[0], 'kingdom_load')).error, 'SIGNED_OUT');
  });
});
