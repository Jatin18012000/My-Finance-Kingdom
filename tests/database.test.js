/**
 * The locks of the database, and what one save does. Runs on a real Postgres engine with invented data.
 */
'use strict';
const { describe, it, before, after } = require('node:test'), assert = require('node:assert/strict'), crypto = require('crypto');
const { database, login } = require('./database.js');

let db, me, other;
const owner = c => (name, args) => db.rpc('authenticated', c, name, args);
const save = (c, p) => owner(c)('kingdom_save', { p });
/** A second account cannot exist in the real app. The tests need one to prove that the rows stay apart all the same. */
async function person(email) {
  await db.pg.exec('alter table auth.users disable trigger all');
  const [u] = await db.sql('insert into auth.users (email) values ($1) returning id', [email]);
  await db.pg.exec('alter table auth.users enable trigger all'); return u.id;
}
async function opened(user, pin = '482193') { const c = login(user, 1); const r = await owner(c)('kingdom_unlock', { pin }); if (!r.ok) assert.deepEqual(await owner(c)('kingdom_create_pin', { pin }), { ok: true }); return c; }

describe('the only account', () => {
  before(async () => { db = await database(); });
  after(() => db.close());
  const signUp = meta => db.sql('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id, raw_user_meta_data', ['a@example.com', JSON.stringify(meta)]);

  it('no account without the one-time code', async () => {
    await assert.rejects(signUp({}), /setup code is missing or wrong/);
    await assert.rejects(signUp({ setup_code: 'AAAA-BBBB-CCCC' }), /setup code is missing or wrong/);
  });
  it('the code makes one account, is then used up, and no second account can follow', async () => {
    const [{ code }] = await db.sql('select kingdom_private.new_setup_code() code'); assert.match(code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    assert.equal((await db.sql('select hash from kingdom_private.setup'))[0].hash.includes(code.slice(0, 4)), false, 'only a scrambled copy is kept');
    const [u] = await signUp({ setup_code: code.toLowerCase().replaceAll('-', ' '), name: 'A' });
    assert.deepEqual(u.raw_user_meta_data, { name: 'A' }, 'the code does not stay with the account');
    const [{ again }] = await db.sql('select kingdom_private.new_setup_code() again');
    await assert.rejects(db.sql('insert into auth.users (email, raw_user_meta_data) values ($1, $2)', ['b@example.com', JSON.stringify({ setup_code: again })]), /has its owner already/);
  });
  it('an old code and too many guesses do not work', async () => {
    const right = async code => db.rpc('service_role', {}, 'kingdom_check_code', { code });
    let [{ code }] = await db.sql('select kingdom_private.new_setup_code() code'); assert.equal(await right(code), true);
    for (let i = 0; i < 20; i++) assert.equal(await right('WRONG' + i), false);
    assert.equal(await right(code), false, 'closed after 20 guesses');
    [{ code }] = await db.sql('select kingdom_private.new_setup_code() code'); assert.equal(await right(code), true);
    await db.sql(`update kingdom_private.setup set until = now() - interval '1 second'`); assert.equal(await right(code), false);
  });
});

describe('rules of Supabase that this Postgres does not enforce', () => {
  before(async () => { db = await database(); });
  after(() => db.close());
  it('no change without WHERE: Supabase refuses those when they come from the internet', async () => {
    const all = await db.sql(`select p.proname, p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace where p.proname like 'kingdom%' or n.nspname = 'kingdom_private'`); assert.ok(all.length > 20);
    let seen = 0;
    for (const f of all) for (const words of f.prosrc.replace(/--.*/g, '').split(';')) if (/\b(update|delete from)\s+(public|kingdom_private)\./i.test(words)) { seen++; assert.match(words, /\bwhere\b/i, `${f.proname}: ${words.trim()}`); }
    assert.ok(seen > 12, String(seen));
  });
});

describe('who sees what', () => {
  before(async () => { db = await database(); me = await person('me@example.com'); other = await person('other@example.com'); });
  after(() => db.close());

  it('a visitor without a login gets nothing at all', async () => {
    for (const t of ['kingdom_settings', 'kingdom_months', 'kingdom_entries', 'kingdom_pulse']) await assert.rejects(db.as('anon', {}, `select * from public.${t}`), /permission denied/, t);
    for (const [f, a] of [['kingdom_load', {}], ['kingdom_save', { p: {} }], ['kingdom_unlock', { pin: '1234' }], ['kingdom_create_pin', { pin: '1234' }], ['kingdom_change_pin', { old_pin: '1', new_pin: '2' }], ['kingdom_door', {}], ['kingdom_use_code', { code: 'x' }], ['kingdom_lock', {}], ['kingdom_check_code', { code: 'x' }], ['kingdom_owner', {}], ['kingdom_used_code', {}]]) await assert.rejects(db.rpc('anon', {}, f, a), /permission denied/, f);
    assert.equal(await db.rpc('anon', {}, 'kingdom_awake'), 'awake');
  });
  it('not even the owner can reach the PIN, the code or the helpers behind the locks', async () => {
    const c = await opened(me);
    for (const t of ['pins', 'doors', 'setup', 'pass']) await assert.rejects(db.as('authenticated', c, `select * from kingdom_private.${t}`), /permission denied/, t);
    for (const f of ['open_door()', 'give_pass()', `kind_of('x')`, 'signed_in()', `store_pin('111119')`, `try_pin('111119')`, 'new_setup_code()', `right_code('x')`]) await assert.rejects(db.as('authenticated', c, `select kingdom_private.${f}`), /permission denied/, f);
    for (const [f, a] of [['kingdom_check_code', { code: 'x' }], ['kingdom_owner', {}], ['kingdom_used_code', {}]]) await assert.rejects(owner(c)(f, a), /permission denied/, f);
  });
  it('a login without the PIN sees no numbers and saves nothing', async () => {
    const open = await opened(me); await save(open, { settings: { values: { dailyLimit: 9000 } }, months: { '2026-12': [{ n: 'Salary', a: 62000, t: 'income' }] }, entries: [{ id: 'typed-aaaaaa', d: '2026-12-21', n: 'Tea', a: 20, t: 'daily', c: 'Food' }] });
    const shut = login(me);
    await assert.rejects(owner(shut)('kingdom_load'), /LOCKED/); await assert.rejects(save(shut, { months: { '2026-12': null } }), /LOCKED/);
    for (const t of ['kingdom_settings', 'kingdom_months', 'kingdom_entries']) assert.deepEqual(await db.as('authenticated', shut, `select * from public.${t}`), [], t);
    await assert.rejects(db.as('authenticated', shut, `insert into public.kingdom_months (key) values ('2027-01')`), /row-level security/);
    assert.deepEqual(await db.as('authenticated', shut, 'update public.kingdom_entries set a = 1 returning id'), []);
    assert.deepEqual(await db.as('authenticated', shut, 'delete from public.kingdom_entries returning id'), []);
    assert.equal((await owner(open)('kingdom_load')).entries.length, 1);
  });
  it('another person never sees or changes your rows, also with the right PIN of their own', async () => {
    const mine = await opened(me), theirs = await opened(other, '905172');
    await save(mine, { months: { '2026-11': [{ n: 'Mine', a: 1, t: 'bill' }] } });
    const seen = await owner(theirs)('kingdom_load'); assert.deepEqual([seen.months, seen.entries, seen.settings], [{}, [], {}]);
    await save(theirs, { clean: true, months: { '2026-11': [{ n: 'Theirs', a: 2, t: 'bill' }] } });
    assert.equal((await owner(mine)('kingdom_load')).months['2026-11'][0].n, 'Mine');
    await assert.rejects(db.as('authenticated', theirs, `insert into public.kingdom_months (owner, key) values ('${me}', '2027-02')`), /row-level security/);
    assert.deepEqual(await db.as('authenticated', { ...theirs, session_id: mine.session_id }, 'select * from public.kingdom_months'), [], 'the open door of one login is of no use to another');
  });
  it('the counter tells a locked device of yours that something changed, and nothing more', async () => {
    const [row] = await db.as('authenticated', login(me), 'select * from public.kingdom_pulse'); assert.deepEqual(Object.keys(row), ['owner', 'n']); assert.ok(row.n > 0);
    assert.deepEqual((await db.sql(`select tablename from pg_publication_tables where pubname = 'supabase_realtime'`)).map(r => r.tablename), ['kingdom_pulse'], 'no table with amounts is sent around');
  });
});

describe('the PIN', () => {
  before(async () => { db = await database(); });
  after(() => db.close());
  const later = s => db.sql(`update kingdom_private.pins set until = until - interval '${s}'`);
  const fresh = async () => { me = await person(crypto.randomUUID() + '@example.com'); return login(me, 60); };

  it('first there is none, then it opens the door', async () => {
    const c = await fresh(); assert.equal((await owner(c)('kingdom_door')).pin, false);
    assert.deepEqual(await owner(c)('kingdom_unlock', { pin: '482193' }), { ok: false, create: true });
    for (const bad of ['', '1234', '12345', '123456', '000000', 'abcd', 'short', 'password1', null]) assert.deepEqual(await owner(c)('kingdom_create_pin', { pin: bad }), { ok: false, weak: true });
    assert.deepEqual(await owner(c)('kingdom_create_pin', { pin: '482193' }), { ok: true }); assert.equal((await owner(c)('kingdom_door')).pin, true);
    await owner(c)('kingdom_load');
    assert.deepEqual(await owner(login(me))('kingdom_create_pin', { pin: '620594' }), { ok: false, exists: true }, 'a second device cannot simply choose another');
  });
  it('five wrong tries close it for five minutes, also for the right one', async () => {
    const c = await fresh(); await owner(c)('kingdom_create_pin', { pin: '482193' }); const go = pin => owner(login(me))('kingdom_unlock', { pin });
    for (const left of [4, 3, 2, 1]) assert.deepEqual(await go('111119'), { ok: false, left });
    assert.deepEqual(await go('111119'), { ok: false, wait: 5 }); assert.deepEqual(await go('482193'), { ok: false, wait: 5 });
    await later('4 minutes'); assert.deepEqual(await go('482193'), { ok: false, wait: 1 });
    await later('2 minutes'); assert.deepEqual(await go('111119'), { ok: false, wait: 30 }, 'one more wrong try closes it for longer');
    await later('31 minutes'); assert.deepEqual(await go('111119'), { ok: false, wait: 120 }); assert.equal((await owner(c)('kingdom_door')).wait, 120);
    await later('121 minutes'); assert.deepEqual(await go('482193'), { ok: true }); assert.deepEqual(await go('111119'), { ok: false, left: 4 }, 'the right one starts the count anew');
  });
  it('changing it needs the old one and locks your other devices', async () => {
    const c = await fresh(); await owner(c)('kingdom_create_pin', { pin: '482193' }); const tab = login(me); await owner(tab)('kingdom_unlock', { pin: '482193' });
    assert.deepEqual(await owner(c)('kingdom_change_pin', { old_pin: '111119', new_pin: '905172' }), { ok: false, left: 4 });
    assert.deepEqual(await owner(c)('kingdom_change_pin', { old_pin: '482193', new_pin: '1357' }), { ok: false, weak: true });
    assert.deepEqual(await owner(c)('kingdom_change_pin', { old_pin: '482193', new_pin: '905172' }), { ok: true });
    await owner(c)('kingdom_load'); await assert.rejects(owner(tab)('kingdom_load'), /LOCKED/); assert.deepEqual(await owner(tab)('kingdom_unlock', { pin: '905172' }), { ok: true });
  });
  it('a forgotten PIN can be replaced only with a setup code, never with the password alone', async () => {
    const c = await fresh(); await owner(c)('kingdom_create_pin', { pin: '482193' }); const now = login(me, 0); assert.deepEqual(await owner(now)('kingdom_create_pin', { pin: '713905' }), { ok: false, exists: true }); assert.equal((await owner(now)('kingdom_door')).may, false);
    const [{ code }] = await db.sql('select kingdom_private.new_setup_code() code'); assert.deepEqual(await owner(now)('kingdom_use_code', { code: 'AAAA-BBBB-CCCC' }), { ok: false }); assert.deepEqual(await owner(now)('kingdom_use_code', { code }), { ok: true }); assert.deepEqual(await owner(now)('kingdom_use_code', { code }), { ok: false }, 'it works once');
    assert.equal((await owner(now)('kingdom_door')).may, true); assert.deepEqual(await owner(now)('kingdom_create_pin', { pin: '713905' }), { ok: true }); assert.deepEqual(await owner(login(me, 0))('kingdom_create_pin', { pin: '620594' }), { ok: false, exists: true }, 'and only for one new PIN');
    await assert.rejects(owner(c)('kingdom_load'), /LOCKED/, 'the other devices ask for the new PIN');
  });
  it('a password with 8 characters or more works like a PIN, and the page gives the same answer about every one', async () => {
    const c = await fresh(), W = 'vier blaue Enten 🦆'; assert.deepEqual(await owner(c)('kingdom_create_pin', { pin: W }), { ok: true }); assert.equal((await owner(c)('kingdom_door')).kind, 'word'); assert.deepEqual(await owner(login(me))('kingdom_unlock', { pin: W.slice(0, -2) }), { ok: false, left: 4 }); assert.deepEqual(await owner(login(me))('kingdom_unlock', { pin: W }), { ok: true });
    const K = require('../public/rules.js'), list = ['', '1', '1234', '12345', '123456', '654321', '000000', '121212', '123123', '482193', '4821930', '48219307', '12345678', '98765432', 'abcdefgh', 'ABCDEFGH', 'qwertyuiop', 'aaaaaaaa', 'aabbccdd', 'aabbccdde', 'password', 'Password1!', 'passwords are bad', 'iloveyou.', 'welcome2026', 'correct horse', 'ü'.repeat(40), 'abcdü'.repeat(12), 'abcdü'.repeat(13), '₹₹₹₹12ab', ' '.repeat(9), 'a\nb\tc de f'];
    for (const p of list) assert.equal((await db.sql('select coalesce(kingdom_private.kind_of($1), $2) k', [p, '']))[0].k, K.pinKind(p), JSON.stringify(p)); assert.ok(list.some(p => K.pinKind(p) === 'word') && list.some(p => K.pinKind(p) === '6'));
  });
  it('a login that has ended opens nothing, not even for a moment, and a link in an e-mail is no login', async () => {
    const c = await fresh(); await owner(c)('kingdom_create_pin', { pin: '482193' }); await owner(c)('kingdom_load'); await db.end(c); for (const [f, a] of [['kingdom_load', {}], ['kingdom_save', { p: {} }], ['kingdom_unlock', { pin: '482193' }], ['kingdom_door', {}], ['kingdom_create_pin', { pin: '482193' }], ['kingdom_change_pin', { old_pin: '482193', new_pin: '905172' }], ['kingdom_use_code', { code: 'x' }]]) await assert.rejects(owner(c)(f, a), /SIGNED_OUT/, f);
    assert.equal((await db.sql('select count(*)::int n from kingdom_private.doors where session = $1', [c.session_id]))[0].n, 0); assert.deepEqual(await db.as('authenticated', c, 'select * from public.kingdom_months'), []);
    for (const method of ['otp', 'recovery', 'magiclink', 'oauth']) await assert.rejects(owner({ ...login(me, 0), amr: [{ method, timestamp: Math.floor(Date.now() / 1000) }] })('kingdom_unlock', { pin: '482193' }), /SIGNED_OUT/, method); await assert.rejects(owner({ ...login(me, 0), amr: undefined })('kingdom_door'), /SIGNED_OUT/);
    const other = login(me, 0); await owner(other)('kingdom_unlock', { pin: '482193' }); await db.pg.exec(`update auth.users set created_at = '2000-01-01' where id = '${me}'`); await db.rpc('service_role', {}, 'kingdom_used_code'); await assert.rejects(owner(other)('kingdom_load'), /SIGNED_OUT/, 'a new password ends every login at once'); await db.pg.exec('delete from kingdom_private.pass');
  });
  it('locking, and six hours without use, close the door', async () => {
    const c = await fresh(); await owner(c)('kingdom_create_pin', { pin: '482193' }); await owner(c)('kingdom_lock'); await assert.rejects(owner(c)('kingdom_load'), /LOCKED/);
    await owner(c)('kingdom_unlock', { pin: '482193' }); await db.sql(`update kingdom_private.doors set until = now() + interval '1 minute'`); await owner(c)('kingdom_load');
    assert.ok((await db.sql(`select until > now() + interval '5 hours' ok from kingdom_private.doors where owner = $1`, [me]))[0].ok, 'every use keeps it open');
    await db.sql(`update kingdom_private.doors set until = now() - interval '1 second'`); await assert.rejects(owner(c)('kingdom_load'), /LOCKED/);
  });
});

describe('one save', () => {
  let c; const load = () => owner(c)('kingdom_load'), E = (id, more) => ({ id: 'typed-' + id, d: '2026-12-21', n: 'Tea', a: 20.5, t: 'daily', c: 'Food', ...more });
  before(async () => { db = await database(); me = await person('me@example.com'); c = await opened(me); });
  after(() => db.close());

  it('settings: only what changed is replaced', async () => {
    await save(c, { settings: { values: { dailyLimit: 9000, star1: 10 }, emis: [{ name: 'Laptop' }], cards: [{ n: 'Axis' }] } });
    const s = (await save(c, { settings: { values: { dailyLimit: 8000 }, cards: [] } })).settings;
    assert.deepEqual(s, { values: { dailyLimit: 8000, star1: 10 }, emis: [{ name: 'Laptop' }], cards: [] });
  });
  it('no number that is none, and not more than the app can hold', async () => {
    for (const a of ['NaN', '1e400', 'x', null, 0]) await assert.rejects(save(c, { entries: [E('odd001', { a })] }), String(a));
    await db.sql(`insert into public.kingdom_entries (owner, id, d, a, t) select $1, 'many-' || lpad(i::text, 6, '0'), '2026-01-01', 1, 'daily' from generate_series(1, 20000) i`, [me]); await assert.rejects(save(c, { entries: [E('one-too-many')] }), /TOO_MANY/); await save(c, { gone: ['many-000001'], entries: [E('fits-again')] });
    await db.sql(`delete from public.kingdom_entries where owner = $1`, [me]);
  });
  it('entries: sent twice is there once, a change keeps its place, a deleted one is gone', async () => {
    await save(c, { entries: [E('aaaaaa'), E('bbbbbb', { n: 'Bus', a: 30 })] }); let s = await save(c, { entries: [E('aaaaaa', { a: 25 })] });
    assert.deepEqual(s.entries.map(e => [e.id, e.a, e.n]), [['typed-aaaaaa', 25, 'Tea'], ['typed-bbbbbb', 30, 'Bus']]);
    s = await save(c, { gone: ['typed-aaaaaa'] }); assert.deepEqual(s.entries.map(e => e.id), ['typed-bbbbbb']);
  });
  it('how it was paid is kept, an older app that does not send it still works, and nothing else is taken', async () => {
    let s = await save(c, { entries: [E('paid01', { via: 'card' }), E('paid02')] }); const via = id => s.entries.find(e => e.id === 'typed-' + id).via; assert.deepEqual([via('paid01'), via('paid02')], ['card', '']);
    s = await save(c, { entries: [E('paid01', { via: 'upi' })] }); assert.equal(via('paid01'), 'upi'); await assert.rejects(save(c, { entries: [E('paid03', { via: 'gold' })] }), /via/); await save(c, { gone: ['typed-paid01', 'typed-paid02'] });
  });
  it('months: saved whole, deleted with null', async () => {
    let s = await save(c, { months: { '2026-11': [{ n: 'Salary', a: 1, t: 'income' }], '2026-12': [] } }); assert.deepEqual(Object.keys(s.months).sort(), ['2026-11', '2026-12']);
    s = await save(c, { months: { '2026-12': null } }); assert.deepEqual(Object.keys(s.months), ['2026-11']);
  });
  it('a new EMI name also changes in months and entries, and only there', async () => {
    await save(c, { months: { '2026-10': [{ n: 'Laptop', a: 5, t: 'emi', e: 'Laptop' }, { n: 'laptop emi', a: 5, t: 'emi' }, { n: 'Laptop', a: 7, t: 'bill' }] }, entries: [E('cccccc', { n: 'Laptop', t: 'emi', c: '' }), E('dddddd', { n: 'Laptop', t: 'oneoff', c: '' })] });
    const s = await save(c, { renames: [{ was: ['Laptop', 'laptop emi'], now: 'Notebook' }] });
    assert.deepEqual(s.months['2026-10'], [{ n: 'Laptop', a: 5, t: 'emi', e: 'Notebook' }, { n: 'laptop emi', a: 5, t: 'emi', e: 'Notebook' }, { n: 'Laptop', a: 7, t: 'bill' }]);
    assert.deepEqual(s.entries.filter(e => /cccccc|dddddd/.test(e.id)).map(e => e.n), ['Notebook', 'Laptop']);
  });
  it('all of it or nothing: one bad amount undoes the whole save', async () => {
    const before = await load();
    for (const bad of [E('eeeeee', { a: 0 }), E('eeeeee', { a: 1e9 }), E('eeeeee', { t: 'food' }), E('eeeeee', { d: '2026-02-31' }), E('eeeeee', { n: 'x'.repeat(61) }), E('E E'), E('eeeeee', { a: null }), E('eeeeee', { d: null })]) await assert.rejects(save(c, { months: { '2026-11': null }, entries: [E('ffffff'), bad] }), JSON.stringify(bad));
    await assert.rejects(save(c, { months: { 'Dec 2026': [] } })); await assert.rejects(save(c, { months: { '2026-13': [] } })); await assert.rejects(save(c, { months: { '2026-12': { a: 1 } } }));
    const now = await load(); assert.deepEqual([now.months, now.entries, now.pulse], [before.months, before.entries, before.pulse]);
  });
  it('text stays text, whatever stands in it', async () => {
    const n = `'); drop table kingdom_entries; -- <b>`; await save(c, { entries: [E('gggggg', { n })] }); assert.equal((await load()).entries.find(e => e.id === 'typed-gggggg').n, n);
  });
  it('bringing back a backup replaces everything', async () => {
    const s = await save(c, { clean: true, settings: { values: { dailyLimit: 1 } }, months: { '2026-09': [] }, entries: [E('hhhhhh', { added: '2026-12-01T10:00:00Z' })] });
    assert.deepEqual([s.settings, Object.keys(s.months), s.entries.map(e => [e.id, new Date(e.added).toISOString()])], [{ values: { dailyLimit: 1 } }, ['2026-09'], [['typed-hhhhhh', '2026-12-01T10:00:00.000Z']]]);
  });
  it('every save moves the counter, and the account cannot be deleted while it holds amounts', async () => {
    const a = (await load()).pulse, b = (await save(c, {})).pulse; assert.equal(b, a + 1);
    await assert.rejects(db.sql('delete from auth.users where id = $1', [me]), /violates foreign key/);
  });
});
