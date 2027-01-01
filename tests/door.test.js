/**
 * The safe door: new devices, the six-digit PIN, logins that end, what asks for the PIN again, the copies and the diary.
 * Runs on a real Postgres engine with invented data.
 */
'use strict';
const { describe, it, before, after } = require('node:test'), assert = require('node:assert/strict'), crypto = require('crypto');
const { database, login, AGENT } = require('./database.js');

let db, me;
const PIN = '482193', key = () => crypto.randomBytes(32).toString('hex'), ask = (c, name, args) => db.rpc('authenticated', c, name, args);
/** The first device of a new person: a setup code was just used, so it needs no other device. */
async function start() {
  await db.pg.exec('alter table auth.users disable trigger all'); [{ id: me }] = await db.sql('insert into auth.users (email) values ($1) returning id', [crypto.randomUUID() + '@example.com']); await db.pg.exec('alter table auth.users enable trigger all');
  await db.sql('select kingdom_private.give_pass()'); const c = { ...login(me, 0, { agent: AGENT.iphone, ip: '203.0.113.7' }), key: key() };
  assert.equal((await ask(c, 'kingdom_door', { key: c.key })).ok, true); assert.deepEqual(await ask(c, 'kingdom_create_pin', { pin: PIN }), { ok: true }); return c;
}
const device = (more = {}) => ({ ...login(me, 0, { agent: AGENT.windows, ip: '198.51.100.9', ...more }), key: key() });
const door = c => ask(c, 'kingdom_door', { key: c.key }), sure = c => ask(c, 'kingdom_sure', { pin: PIN }), asking = async c => (await ask(c, 'kingdom_load')).safety.asking;
/** Allows a waiting device the way you do it: the PIN again, and the number that stands on the other screen. */
async function let_in(old, c) { const { number } = await door(c), list = await asking(old), one = list.find(x => x.name === 'Windows, Chrome') || list[0]; await sure(old); return ask(old, 'kingdom_allow', { device: one.id, number }); }
const wait = s => db.sql(`update kingdom_private.pins set until = until - interval '${s}'`), diary = async c => (await ask(c, 'kingdom_safety')).diary.map(x => x.what);

describe('a new device', () => {
  before(async () => { db = await database(); }); after(() => db.close());

  it('password and PIN alone open nothing', async () => {
    const a = await start(), w = device(), r = await door(w); assert.deepEqual([r.ok, r.pin, r.code, r.may], [false, true, false, false]); assert.ok(r.number >= 10 && r.number <= 99);
    assert.deepEqual(await ask(w, 'kingdom_unlock', { pin: PIN }), { ok: false, new: true }, 'not even the right PIN is looked at'); assert.deepEqual(await ask(w, 'kingdom_create_pin', { pin: '905172' }), { ok: false, new: true });
    for (const [f, args] of [['kingdom_load', {}], ['kingdom_save', { p: { clean: true } }], ['kingdom_safety', {}], ['kingdom_sure', { pin: PIN }], ['kingdom_change_pin', { old_pin: PIN, new_pin: '905172' }], ['kingdom_allow', { device: crypto.randomUUID(), number: r.number }], ['kingdom_throw_out', {}], ['kingdom_bring_back', { copy: new Date().toISOString() }], ['kingdom_phone', { url: 'https://web.push.apple.com/x', key: 'x'.repeat(87), secret: 'x'.repeat(22) }]]) await assert.rejects(ask(w, f, args), /SIGNED_OUT/, f);
    assert.deepEqual(await db.as('authenticated', w, 'select * from public.kingdom_pulse'), [], 'it does not even hear that something was saved'); await ask(a, 'kingdom_load');
  });
  it('a question that you answered is no news any more, whatever the answer was', async () => {
    const a = await start(), news = async () => (await ask(a, 'kingdom_load')).safety.news.map(x => x.what); await door(device()); assert.deepEqual(await news(), ['asked']); const w = device({ agent: AGENT.mac }); await door(w); assert.deepEqual(await news(), ['asked', 'asked']);
    const list = await asking(a); await ask(a, 'kingdom_refuse', { device: list.find(x => /Windows/.test(x.name)).id }); assert.deepEqual(await news(), ['asked'], 'the other question is still open'); await sure(a); assert.deepEqual(await ask(a, 'kingdom_allow', { device: list.find(x => /Mac/.test(x.name)).id, number: (await door(w)).number }), { ok: true }); assert.deepEqual(await news(), []);
  });
  it('a second key that somebody sets up or takes away rings. One that was only begun does not', async () => {
    const a = await start(), loud = async () => (await db.sql('select what w from kingdom_private.diary where owner = $1 and loud order by id', [me])).map(x => x.w), [{ id }] = await db.sql('insert into auth.mfa_factors (user_id) values ($1) returning id', [me]), [{ id: half }] = await db.sql('insert into auth.mfa_factors (user_id) values ($1) returning id', [me]); assert.deepEqual(await loud(), []);
    await db.sql(`update auth.mfa_factors set status = 'verified' where id = $1`, [id]); assert.deepEqual(await loud(), ['app']); await db.sql('delete from auth.mfa_factors where id = $1', [half]); assert.deepEqual(await loud(), ['app']); await db.sql('delete from auth.mfa_factors where id = $1', [id]); assert.deepEqual(await loud(), ['app', 'appoff']); assert.ok((await diary(a)).includes('appoff'));
  });
  it('comes in when an open device allows it with the PIN and the right number', async () => {
    const a = await start(), w = device(), { number } = await door(w), [one] = await asking(a); assert.deepEqual([one.name, one.ip, one.pin, one.code], ['Windows, Chrome', '198.51.100.9', false, false]);
    await assert.rejects(ask(a, 'kingdom_allow', { device: one.id, number }), /SURE/, 'the PIN again'); await sure(a); assert.deepEqual(await ask(a, 'kingdom_allow', { device: one.id, number }), { ok: true });
    assert.equal((await door(w)).ok, true); assert.equal((await ask(w, 'kingdom_unlock', { pin: PIN })).ok, true); await ask(w, 'kingdom_load'); assert.deepEqual(await asking(a), []);
    assert.deepEqual((await diary(a)).slice(0, 3), ['opened', 'allowed', 'asked']);
  });
  it('three wrong numbers end the request, and so does "That is not me"', async () => {
    const a = await start(), w = device(), { number } = await door(w), [one] = await asking(a), bad = number === 99 ? 98 : number + 1; await sure(a);
    assert.deepEqual(await ask(a, 'kingdom_allow', { device: one.id, number: bad }), { ok: false, left: 2 }); assert.deepEqual(await ask(a, 'kingdom_allow', { device: one.id, number: bad }), { ok: false, left: 1 });
    assert.deepEqual(await ask(a, 'kingdom_allow', { device: one.id, number: bad }), { ok: false, gone: true }); assert.equal((await door(w)).out, true, 'its login has ended'); assert.deepEqual(await asking(a), []);
    const x = device(); await door(x); await ask(a, 'kingdom_refuse', { device: (await asking(a))[0].id }); assert.equal((await door(x)).out, true); await assert.rejects(ask(x, 'kingdom_load'), /SIGNED_OUT/);
  });
  it('a waiting device cannot allow itself, and nobody can allow a device of somebody else', async () => {
    const a = await start(), w = device(); await door(w); const [one] = await asking(a), number = (await door(w)).number, mine = me, b = await start(); await sure(b);
    assert.deepEqual(await ask(b, 'kingdom_allow', { device: one.id, number }), { ok: false, gone: true }); assert.deepEqual(await asking(b), []); await ask(b, 'kingdom_refuse', { device: one.id }); assert.ok((await door(w)).number); me = mine;
  });
  it('one that you know needs no other device when it signs in again, only its own secret', async () => {
    const a = await start(), again = { ...device({ agent: AGENT.iphone }), key: a.key }; assert.equal((await door(again)).ok, true); assert.equal((await door(a)).out, true, 'the login before has ended');
    assert.equal((await ask(again, 'kingdom_unlock', { pin: PIN })).ok, true); assert.equal((await ask(again, 'kingdom_safety')).devices.length, 1, 'it stays one device');
    assert.equal((await door({ ...device(), key: key() })).ok, false, 'a made-up secret opens nothing'); assert.equal((await door({ ...device(), key: 'x' })).ok, false);
  });
  it('with an authenticator app, its code comes first', async () => {
    const a = await start(); await db.sql(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [me]); await db.sql(`update auth.sessions set aal = 'aal2' where id = $1`, [a.session_id]);
    const w = device(), r = await door(w); assert.deepEqual([r.ok, r.code], [false, true]); const [one] = await asking(a); assert.equal(one.code, true); await sure(a); assert.deepEqual(await ask(a, 'kingdom_allow', { device: one.id, number: r.number }), { ok: false, code: true });
    await db.sql(`update auth.sessions set aal = 'aal2' where id = $1`, [w.session_id]); assert.deepEqual(await let_in(a, w), { ok: true }); assert.equal((await ask(w, 'kingdom_unlock', { pin: PIN })).ok, true);
    const again = { ...device({ agent: AGENT.iphone }), key: a.key }; assert.deepEqual([(await door(again)).ok, (await ask(again, 'kingdom_unlock', { pin: PIN })).new], [false, true], 'also a device you know owes the code');
    await db.sql(`update auth.sessions set aal = 'aal2' where id = $1`, [again.session_id]); assert.equal((await door(again)).ok, true);
  });
  it('a login by a link in an e-mail is a new device like any other', async () => { const a = await start(), m = device({ amr: [{ method: 'otp', timestamp: 1 }] }); assert.equal((await door(m)).ok, false); assert.deepEqual(await ask(m, 'kingdom_unlock', { pin: PIN }), { ok: false, new: true }); await ask(a, 'kingdom_load'); });
  it('a login that never opens the page is seen all the same', async () => { const a = await start(), quiet = device(); await db.sign(quiet); assert.deepEqual((await asking(a)).map(x => [x.name, x.ip]), [['Windows, Chrome', '198.51.100.9']]); });
});

describe('a login ends', () => {
  before(async () => { db = await database(); }); after(() => db.close());

  it('at once, also while its pass is still good', async () => {
    const a = await start(); await db.sql('delete from auth.sessions where id = $1', [a.session_id]); await assert.rejects(ask(a, 'kingdom_load'), /SIGNED_OUT/); assert.deepEqual(await ask(a, 'kingdom_unlock', { pin: PIN }), { ok: false, new: true });
    assert.deepEqual(await db.as('authenticated', a, 'select * from public.kingdom_entries'), []); assert.equal((await door(a)).out, true);
  });
  it('after seven days without the PIN, and the device is still known', async () => {
    const a = await start(); await db.sql(`update kingdom_private.devices set seen = now() - interval '6 days 23 hours'`); await ask(a, 'kingdom_load'); await db.sql(`update kingdom_private.devices set seen = now() - interval '7 days 1 minute'`);
    await assert.rejects(ask(a, 'kingdom_load'), /SIGNED_OUT/); assert.equal((await door(a)).out, true); const again = { ...device({ agent: AGENT.iphone }), key: a.key }; assert.equal((await door(again)).ok, true);
  });
  it('looking at the PIN screen does not count as use', async () => { const a = await start(); await db.sql(`update kingdom_private.devices set seen = now() - interval '6 days'`); await door(a); assert.equal((await db.sql(`select seen < now() - interval '5 days' old from kingdom_private.devices where session = $1`, [a.session_id]))[0].old, true); });
  it('with "Throw out", for one or for all others', async () => {
    const a = await start(), w = device(), x = device({ agent: AGENT.mac }); await let_in(a, w); await door(x); await let_in(a, x); await ask(w, 'kingdom_unlock', { pin: PIN }); await ask(x, 'kingdom_unlock', { pin: PIN });
    const list = (await ask(a, 'kingdom_safety')).devices; assert.deepEqual(list.map(d => [d.name, d.here, d.in]), [['iPhone, app', true, true], ...list.slice(1).map(d => [d.name, false, true])]); assert.deepEqual(list.slice(1).map(d => d.name).sort(), ['Mac, Safari', 'Windows, Chrome']);
    await db.sql(`update kingdom_private.doors set sure = '-infinity'`); await assert.rejects(ask(a, 'kingdom_throw_out', { device: list[1].id }), /SURE/); await sure(a); await ask(a, 'kingdom_throw_out', { device: list.find(d => /Windows/.test(d.name)).id });
    await assert.rejects(ask(w, 'kingdom_load'), /SIGNED_OUT/); await ask(x, 'kingdom_load'); assert.equal((await door({ ...device(), key: w.key })).ok, false, 'it has to be allowed again'); await ask(a, 'kingdom_throw_out', {}); await assert.rejects(ask(x, 'kingdom_load'), /SIGNED_OUT/); await ask(a, 'kingdom_load');
    assert.deepEqual((await db.sql('select id from auth.sessions where user_id = $1', [me])).map(s => s.id), [a.session_id], 'also those that were only waiting');
  });
  it('for all, when a new password is set with the setup code. Then the next login needs no other device, once', async () => {
    const a = await start(); await db.sql(`update auth.users set created_at = '2000-01-01' where id = $1`, [me]); /* the first person is the owner */ await db.sql(`update auth.users set encrypted_password = 'another one' where id = $1`, [me]); await db.rpc('service_role', {}, 'kingdom_used_code'); await assert.rejects(ask(a, 'kingdom_load'), /SIGNED_OUT/);
    const n = device(), r = await door(n); assert.deepEqual([r.ok, r.may], [true, true], 'it may also choose a new PIN'); assert.equal((await door(device())).ok, false, 'only one'); assert.deepEqual(await ask(n, 'kingdom_create_pin', { pin: '905172' }), { ok: true }); assert.ok((await diary(n)).includes('password'));
  });
});

describe('the six-digit PIN', () => {
  before(async () => { db = await database(); }); after(() => db.close());

  it('has six digits, or is a password with 8 characters, and is none of those that everybody tries first', async () => {
    const a = await start(); await db.sql(`update kingdom_private.devices set may_pin = now() + interval '1 hour'`);
    for (const p of ['', '1234', '12345', 'abcdef', 'short', null, '٤٨٢١٩٣', '000000', '111111', '123456', '654321', '456789', '121212', '123123', '012345', '987654', '789012', 'password1', '12345678']) assert.deepEqual(await ask(a, 'kingdom_create_pin', { pin: p }), { ok: false, weak: true }, String(p));
    assert.deepEqual(await ask(a, 'kingdom_change_pin', { old_pin: PIN, new_pin: PIN }), { ok: false, weak: true }, 'not the old one again'); assert.deepEqual(await ask(a, 'kingdom_change_pin', { old_pin: PIN, new_pin: 'four blue ducks' }), { ok: true }); assert.equal((await door(a)).kind, 'word'); assert.deepEqual(await ask(a, 'kingdom_change_pin', { old_pin: 'four blue ducks', new_pin: '905172' }), { ok: true });
  });
  it('an old one with four digits still opens', async () => {
    const a = await start(); await db.sql(`update kingdom_private.pins set hash = extensions.crypt('4821', extensions.gen_salt('bf', 4)), kind = '4' where owner = $1`, [me]); assert.equal((await door(a)).kind, '4');
    assert.deepEqual(await ask(a, 'kingdom_unlock', { pin: '4821' }), { ok: true }); assert.deepEqual(await ask(a, 'kingdom_change_pin', { old_pin: '4821', new_pin: '1357' }), { ok: false, weak: true }, 'but a new one has six'); assert.deepEqual(await ask(a, 'kingdom_change_pin', { old_pin: '4821', new_pin: PIN }), { ok: true });
    assert.deepEqual(await ask(a, 'kingdom_unlock', { pin: PIN }), { ok: true }); assert.equal((await door(a)).kind, '6');
  });
  it('wrong ones cost more time each time, and the tenth throws the device out', async () => {
    const a = await start(), w = device(); await let_in(a, w); const no = () => ask(w, 'kingdom_unlock', { pin: '000001' });
    for (const left of [4, 3, 2, 1]) assert.deepEqual(await no(), { ok: false, left }); assert.deepEqual(await no(), { ok: false, wait: 5 }); assert.deepEqual(await ask(w, 'kingdom_unlock', { pin: PIN }), { ok: false, wait: 5 }, 'the right one has to wait too');
    await wait('6 minutes'); assert.deepEqual(await no(), { ok: false, wait: 30 }); for (const n of [7, 8, 9]) { await wait('121 minutes'); assert.deepEqual(await no(), { ok: false, wait: 120 }, String(n)); }
    await wait('121 minutes'); assert.deepEqual(await no(), { ok: false, out: true }); assert.equal((await door(w)).out, true); assert.equal((await door({ ...device(), key: w.key })).ok, false, 'it has to prove again that it is yours');
    await wait('121 minutes'); assert.equal((await ask(a, 'kingdom_unlock', { pin: PIN })).ok, true, 'your own device still opens'); assert.ok((await ask(a, 'kingdom_load')).safety.news.some(x => x.what === 'ten' && x.device === 'Windows, Chrome'));
  });
  it('typed again and again through many logins at once, it is still five tries', async () => {
    await start(); const many = await Promise.all(Array.from({ length: 30 }, () => db.allow(device()))), r = await Promise.all(many.map((c, i) => ask(c, 'kingdom_unlock', { pin: String(500000 + i) }))); assert.equal(r.filter(x => x.left !== undefined).length, 4); assert.equal(r.filter(x => x.wait).length, 26);
  });
  it('forgotten: the password alone changes nothing. Another open device can allow a new one, for ten minutes', async () => {
    const a = await start(), w = device(); await let_in(a, w); assert.deepEqual(await ask(w, 'kingdom_create_pin', { pin: '905172' }), { ok: false, exists: true }); const { number } = await ask(w, 'kingdom_ask_pin'), [one] = await asking(a); assert.equal(one.pin, true);
    await sure(a); assert.deepEqual(await ask(a, 'kingdom_allow', { device: one.id, number }), { ok: true }); assert.equal((await door(w)).may, true); assert.deepEqual(await ask(w, 'kingdom_create_pin', { pin: '905172' }), { ok: true }); assert.deepEqual(await ask(w, 'kingdom_create_pin', { pin: '371846' }), { ok: false, exists: true }, 'once');
    await assert.rejects(ask(a, 'kingdom_load'), /LOCKED/, 'the others ask for the new one');
  });
  it('forgotten, and no other device: the setup code. It also lets a new device in, and works once', async () => {
    await start(); const code = async () => (await db.sql('select kingdom_private.new_setup_code() c'))[0].c, w = device(); await door(w); let c = await code(); assert.deepEqual(await ask(w, 'kingdom_use_code', { code: 'WRONGWRONG23' }), { ok: false }); assert.equal((await door(w)).ok, false);
    assert.deepEqual(await ask(w, 'kingdom_use_code', { code: c.toLowerCase() }), { ok: true }); const r = await door(w); assert.deepEqual([r.ok, r.may], [true, true]); assert.deepEqual(await ask(w, 'kingdom_use_code', { code: c }), { ok: false });
    c = await code(); for (let i = 0; i < 20; i++) await ask(w, 'kingdom_use_code', { code: 'NO' + i }); assert.deepEqual(await ask(w, 'kingdom_use_code', { code: c }), { ok: false }, 'closed after twenty guesses');
  });
  it('the door closes after one hour without use', async () => { const a = await start(); await db.sql(`update kingdom_private.doors set until = now() + interval '1 minute'`); await ask(a, 'kingdom_load'); assert.deepEqual(await db.sql(`select until between now() + interval '55 minutes' and now() + interval '61 minutes' ok from kingdom_private.doors where session = $1`, [a.session_id]), [{ ok: true }]); });
});

describe('what is big, the copies and the diary', () => {
  const E = (id, more) => ({ id: 'typed-' + id, d: '2026-12-21', n: 'Tea', a: 20, t: 'daily', ...more }), save = (c, p) => ask(c, 'kingdom_save', { p });
  before(async () => { db = await database(); }); after(() => db.close());

  it('deleting a month or replacing everything asks for the PIN again, and that counts for three minutes', async () => {
    const a = await start(); await save(a, { months: { '2026-12': [{ n: 'Salary', a: 5, t: 'income' }] }, entries: [E('aaaaaa')] }); for (const p of [{ months: { '2026-12': null } }, { clean: true }, { clean: 'true', entries: [] }]) await assert.rejects(save(a, p), /SURE/, JSON.stringify(p));
    assert.deepEqual(await ask(a, 'kingdom_sure', { pin: '000001' }), { ok: false, left: 4 }); await assert.rejects(save(a, { clean: true }), /SURE/); await sure(a); await save(a, { months: { '2026-12': null } });
    await db.sql(`update kingdom_private.doors set sure = sure - interval '4 minutes'`); await assert.rejects(save(a, { clean: true }), /SURE/); assert.deepEqual((await diary(a)).slice(0, 3), ['month', 'wrong', 'saved']);
  });
  it('the tables themselves cannot be reached from outside, also with an open door', async () => {
    const a = await start(); await save(a, { entries: [E('aaaaaa')], months: { '2026-12': [] } }); for (const t of ['kingdom_entries', 'kingdom_months', 'kingdom_settings']) assert.deepEqual(await db.as('authenticated', a, `select * from public.${t}`), [], t);
    assert.deepEqual(await db.as('authenticated', a, 'delete from public.kingdom_entries returning id'), []); await assert.rejects(db.as('authenticated', a, `insert into public.kingdom_months (key) values ('2027-01')`), /row-level security/); assert.equal((await ask(a, 'kingdom_load')).entries.length, 1);
  });
  it('how each day began is kept, and can be brought back, which can be undone too', async () => {
    const a = await start(); await save(a, { months: { '2026-12': [{ n: 'Salary', a: 5, t: 'income' }] }, entries: [E('aaaaaa'), E('bbbbbb', { via: 'upi' })], settings: { values: { dailyLimit: 7000 } } }); assert.deepEqual((await ask(a, 'kingdom_safety')).copies, [], 'nothing was there before'); await save(a, { gone: ['typed-aaaaaa'] });
    let [day] = (await ask(a, 'kingdom_safety')).copies; assert.deepEqual([day.why, day.months, day.entries], ['day', 1, 2]); await save(a, { gone: ['typed-bbbbbb'] }); assert.equal((await ask(a, 'kingdom_safety')).copies.length, 1, 'one for each day');
    await assert.rejects(ask(a, 'kingdom_bring_back', { copy: day.at }), /SURE/); await sure(a); const s = await ask(a, 'kingdom_bring_back', { copy: day.at }); assert.deepEqual(s.entries.map(e => [e.id, e.via]).sort(), [['typed-aaaaaa', ''], ['typed-bbbbbb', 'upi']]); assert.equal(s.settings.values.dailyLimit, 7000); assert.equal(s.months['2026-12'][0].n, 'Salary');
    const undo = (await ask(a, 'kingdom_safety')).copies.find(c => c.why === 'before'); assert.equal(undo.entries, 0); assert.deepEqual((await ask(a, 'kingdom_bring_back', { copy: undo.at })).entries, []); await assert.rejects(ask(a, 'kingdom_bring_back', { copy: '2020-01-01T00:00:00Z' }), /NO_COPY/);
  });
  it('thirty days stay, and nobody else gets them', async () => {
    const a = await start(); await save(a, { entries: [E('aaaaaa')] }); await db.sql(`insert into kingdom_private.copies (owner, at, day, why, data) select $1, now() - make_interval(days => n), current_date - n, 'day', '{"months": {}, "entries": []}' from generate_series(1, 40) n`, [me]); await save(a, { entries: [E('bbbbbb')] });
    const list = (await ask(a, 'kingdom_safety')).copies; assert.equal(list.length, 30); const b = await start(); assert.deepEqual((await ask(b, 'kingdom_safety')).copies, []); await sure(b); await assert.rejects(ask(b, 'kingdom_bring_back', { copy: list[0].at }), /NO_COPY/);
    for (const q of ['select * from kingdom_private.copies', 'delete from kingdom_private.copies', 'select * from kingdom_private.diary', 'delete from kingdom_private.diary', 'select * from kingdom_private.devices', 'select * from kingdom_private.phones', 'select * from kingdom_private.post_keys', 'select * from kingdom_private.pass', `select kingdom_private.throw_out('${crypto.randomUUID()}')`, 'select kingdom_private.give_pass()', `select kingdom_private.note('${me}', 'x')`]) await assert.rejects(db.as('authenticated', b, q), /permission denied/, q);
  });
  it('an amount is a number, and there is an end to how many fit in', async () => {
    const a = await start(); await assert.rejects(save(a, { entries: [E('aaaaaa', { a: 'NaN' })] }), /kingdom_entries_a_real_amount/); await assert.rejects(save(a, { entries: Array.from({ length: 20001 }, (_, i) => E(String(i).padStart(6, '0'))) }), /TOO_MANY/); assert.equal((await ask(a, 'kingdom_load')).entries.length, 0);
  });
  it('the diary joins what belongs together and forgets after ninety days', async () => {
    const a = await start(); for (let i = 0; i < 3; i++) await save(a, { entries: [E('x' + String(i).padStart(6, '0'))] }); const d = (await ask(a, 'kingdom_safety')).diary; assert.deepEqual([d[0].what, d[0].n, d[0].device], ['saved', 3, 'iPhone, app']);
    await db.sql(`update kingdom_private.diary set at = now() - interval '91 days'`); await door(a); assert.deepEqual(await diary(a), []);
  });
});

describe('messages to the phone', () => {
  const SITE = 'https://my-kingdom.example', PHONE = { url: 'https://web.push.apple.com/abc', key: 'B'.repeat(87), secret: 'a'.repeat(22) }, calls = async () => +(await db.sql('select count(*) n from net.calls'))[0].n;
  before(async () => { db = await database(); }); after(() => db.close());

  it('a new device, five wrong PINs and a used code ring, everyday things do not', async () => {
    const a = await start(); await door(device()); assert.equal(await calls(), 0, 'no phone, no call'); assert.deepEqual(await ask(a, 'kingdom_phone', PHONE), { ok: true }); await door(device()); assert.equal(await calls(), 0, 'no address, no call'); await assert.rejects(ask(a, 'kingdom_place', { url: 'https://bad.example' }), /permission denied/); for (const url of ['https://old.example', SITE]) await db.rpc('service_role', {}, 'kingdom_place', { url }); assert.equal((await ask(a, 'kingdom_safety')).phone_here, true);
    await ask(a, 'kingdom_save', { p: {} }); await sure(a); assert.equal(await calls(), 0); await door(device()); assert.equal(await calls(), 1); await door(device({ agent: AGENT.mac })); assert.equal(await calls(), 2); for (let i = 0; i < 5; i++) await ask(a, 'kingdom_unlock', { pin: '000001' }); assert.equal(await calls(), 3);
    assert.deepEqual(await db.sql('select distinct url from net.calls'), [{ url: SITE + '/api/alarm' }]);
  });
  it('each is fetched once, and only with the secret key', async () => {
    for (const f of ['kingdom_post', 'kingdom_post_key']) for (const role of ['anon', 'authenticated']) await assert.rejects(db.rpc(role, login(me), f), /permission denied/, role + f);
    const pub = 'B'.repeat(87); assert.equal(await db.rpc('service_role', {}, 'kingdom_post_key'), null); assert.equal(await db.rpc('service_role', {}, 'kingdom_post_key', { public_key: pub, private_key: '{}' }), pub); assert.equal(await db.rpc('service_role', {}, 'kingdom_post_key', { public_key: 'C'.repeat(87), private_key: '{}' }), pub, 'the first keys stay');
    const r = await db.rpc('service_role', {}, 'kingdom_post'); assert.ok(r.letters.some(l => l.what === 'asked' && l.device === 'Windows, Chrome')); assert.deepEqual([r.phones.length, r.phones[0].endpoint, r.keys.public], [1, PHONE.url, pub]); assert.deepEqual((await db.rpc('service_role', {}, 'kingdom_post')).letters, []);
  });
  it('goes only to the message services, and ends with the device', async () => {
    const a = await start(); for (const url of ['http://web.push.apple.com/a', 'https://evil.example/a', 'https://web.push.apple.com.evil.example/a', 'https://169.254.169.254/', 'https://web.push.apple.com@evil.example/', 'x']) await assert.rejects(ask(a, 'kingdom_phone', { ...PHONE, url }), /check/, url);
    const w = device(); await let_in(a, w); await ask(w, 'kingdom_unlock', { pin: PIN }); await ask(w, 'kingdom_phone', { ...PHONE, url: 'https://fcm.googleapis.com/fcm/send/x' }); await sure(a); await ask(a, 'kingdom_throw_out', {}); assert.deepEqual(await db.sql(`select 1 from kingdom_private.phones where endpoint like '%fcm%'`), []);
  });
  it('when the sender is missing, everything else goes on', async () => { const a = await start(); await ask(a, 'kingdom_phone', PHONE); await db.pg.exec('alter function net.http_post(text, jsonb) rename to gone'); assert.equal((await door(device())).ok, false); await ask(a, 'kingdom_load'); await db.pg.exec('alter function net.gone(text, jsonb) rename to http_post'); });
});
