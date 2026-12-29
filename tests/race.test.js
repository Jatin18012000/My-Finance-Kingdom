/**
 * Crowds: a hundred guesses or saves at the very same moment, on a database that was made with the first version and updated while it was in use. The other
 * tests use a Postgres that answers one after the other, so they cannot show a race. These need a real server on which they may make a new database, for example
 *   KINGDOM_PG=postgres://postgres@127.0.0.1:5432/postgres npm run test:races
 * Without that they are skipped. Everything in here is invented. Never point this at a database that is in use.
 */
'use strict';
const { describe, it, before, after } = require('node:test'), assert = require('node:assert/strict'), crypto = require('crypto');
const { SUPABASE, SETUP, FIRST } = require('./database.js'), SERVER = process.env.KINGDOM_PG || '', PIN = '482193';

describe('a crowd at the same moment', { skip: !SERVER && 'no database server given' }, () => {
  let pool, me, phone, was; const q = async (s, v) => (await pool.query(s, v)).rows, calm = () => q(`update kingdom_private.pins set bad = 0, until = '-infinity'`);
  const call = async (c, name, args = {}, role = 'authenticated') => {
    const p = await pool.connect(), k = Object.keys(args);
    try { await p.query('begin'); await p.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(c)]); await p.query('set local role ' + role); const r = (await p.query(`select public.${name}(${k.map((x, i) => `${x} => $${i + 1}`)}) a`, k.map(x => (args[x] && typeof args[x] === 'object' ? JSON.stringify(args[x]) : args[x])))).rows[0].a; await p.query('commit'); return r; } catch (e) { await p.query('rollback').catch(() => {}); return { error: e.message, code: e.code }; } finally { p.release(); }
  };
  const login = async () => { const s = crypto.randomUUID(); await q('insert into auth.sessions (id, user_id) values ($1, $2)', [s, me]); return { sub: me, role: 'authenticated', session_id: s, amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }] }; }, crowd = n => Promise.all(Array.from({ length: n }, login));

  before(async () => {
    const { Pool, Client } = require('pg'), name = `race_${Date.now()}`, root = new Client({ connectionString: SERVER }); await root.connect();
    for (const r of ['anon nologin', 'authenticated nologin', 'service_role nologin bypassrls']) await root.query(`do $$ begin create role ${r}; exception when duplicate_object then null; end $$`); await root.query('create database ' + name); await root.end();
    const at = new URL(SERVER); at.pathname = '/' + name; pool = new Pool({ connectionString: at.href, max: 80 }); await pool.query(SUPABASE.replace(/create role anon[^\n]*\n/, '\n')); await pool.query(FIRST);
    const [{ c }] = await q('select kingdom_private.new_setup_code() c'); [{ id: me }] = await q('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id', ['me@example.com', JSON.stringify({ setup_code: c })]); phone = await login(); assert.deepEqual(await call(phone, 'kingdom_create_pin', { pin: '4821' }), { ok: true });
    await call(phone, 'kingdom_save', { p: { months: { '2026-12': [{ t: 'income', n: 'Salary', a: 50000 }] }, settings: { values: { dailyLimit: 9000 } } } }); was = await call(phone, 'kingdom_load');
    await Promise.all([pool.query(SETUP), ...Array.from({ length: 20 }, () => call(phone, 'kingdom_load'))]); /* the new version arrives while the app is in use */
  });
  after(() => pool && pool.end());

  it('an update keeps every number, and the four digits of today lead to six', async () => {
    const now = await call(phone, 'kingdom_load'); assert.deepEqual([now.months, now.settings, now.entries], [was.months, was.settings, was.entries]); assert.equal((await call(phone, 'kingdom_door')).kind, '4'); assert.deepEqual(await call(phone, 'kingdom_change_pin', { old_pin: '4821', new_pin: PIN }), { ok: true }); assert.equal((await call(phone, 'kingdom_door')).kind, '6');
  });
  it('wrong PINs: five are looked at, everybody else waits', async () => { const r = await Promise.all((await crowd(100)).map((c, i) => call(c, 'kingdom_unlock', { pin: String(500000 + i) }))); assert.deepEqual([r.filter(x => x.left !== undefined).length, r.filter(x => x.wait).length, r.filter(x => x.error).length], [4, 96, 0]); await calm(); });
  it('setup codes: guessing ends after twenty, and a right one gives one new PIN', async () => {
    const all = await crowd(40), code = async () => (await q('select kingdom_private.new_setup_code() c'))[0].c, first = await code(), g = await Promise.all(all.map((c, i) => call(c, 'kingdom_use_code', { code: 'WRONG' + i }))); assert.deepEqual([g.filter(x => x.ok).length, g.filter(x => x.error).length], [0, 0]); assert.equal((await call(phone, 'kingdom_use_code', { code: first })).ok, false);
    const second = await code(), u = await Promise.all(all.map(c => call(c, 'kingdom_use_code', { code: second }))); assert.equal(u.filter(x => x.ok).length, 1); const p = await Promise.all(all.map((c, i) => call(c, 'kingdom_create_pin', { pin: String(730000 + i * 7) }))); assert.equal(p.filter(x => x.error).length, 0); assert.equal(p.filter(x => x.ok).length, 1); assert.equal(p.filter(x => x.exists).length, 39);
  });
  it('saves: none is lost', async () => { const c = await login(); await q('select kingdom_private.give_pass()'); assert.deepEqual(await call(c, 'kingdom_create_pin', { pin: PIN }), { ok: true }); const { pulse } = await call(c, 'kingdom_load'), r = await Promise.all(Array.from({ length: 100 }, (_, i) => call(c, 'kingdom_save', { p: { entries: [{ id: 'race-' + String(i).padStart(6, '0'), d: '2026-12-04', n: 'r', a: 1, t: 'daily' }] } }))); assert.deepEqual(r.filter(x => x.error), []); const now = await call(c, 'kingdom_load'); assert.deepEqual([now.entries.length, now.pulse], [100, pulse + 100]); });
  it('a new password ends every login, also in the middle of a save', async () => {
    const all = await crowd(20); await Promise.all(all.map(c => call(c, 'kingdom_unlock', { pin: PIN }))); const r = await Promise.all([...all.map(c => call(c, 'kingdom_save', { p: { entries: [{ id: 'mix-' + c.session_id.slice(0, 8), d: '2026-12-05', n: 'm', a: 1, t: 'daily' }] } })), call({}, 'kingdom_used_code', {}, 'service_role')]);
    assert.deepEqual(r.filter(x => x && x.error && !/SIGNED_OUT|LOCKED|row-level security/.test(x.error)), []); assert.equal((await q(`select count(*)::int n from public.kingdom_entries where id like 'mix-%'`))[0].n, r.filter(x => x && x.entries).length, 'refused as a whole, or there as a whole'); assert.equal((await q('select count(*)::int n from auth.sessions'))[0].n, 0); assert.equal((await call(all[0], 'kingdom_load')).error, 'SIGNED_OUT');
  });
});
