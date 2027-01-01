/** What makes a fresh copy of this repository somebody's own app: the values in Vercel, the first login, the database in one file. Every key here is invented. */
'use strict';
const { describe, it, before, after } = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const { PGlite } = require('@electric-sql/pglite'), { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
const { database, login, AGENT, SUPABASE, SETUP, FIRST, SECOND } = require('./database.js'), { settings } = require('../tools/settings.js'), { build } = require('../tools/build.js'), handler = require('../api/claim.js'), { claim } = handler, awake = require('../api/awake.js');

const ID = 'abcdefghijklmnopqrst', URL_ = `https://${ID}.supabase.co`, PUBLIC = 'sb_publishable_invented_for_a_test', SECRET = 'sb_secret_invented_for_a_test', ENV = { SUPABASE_URL: URL_, SUPABASE_PUBLISHABLE_KEY: PUBLIC, SUPABASE_SECRET_KEY: SECRET };
const old = role => ['{"alg":"HS256"}', JSON.stringify({ iss: 'supabase', role })].map(x => Buffer.from(x).toString('base64url')).join('.') + '.x';
const reply = () => { const said = { headers: {} }, res = { setHeader(k, v) { said.headers[k] = v; }, status(n) { said.status = n; return res; }, json(v) { said.body = v; } }; return { said, res }; };
const withEnv = async (env, f) => { const was = { ...process.env }; Object.assign(process.env, env); try { return await f(); } finally { Object.keys(env).forEach(k => { if (was[k] === undefined) delete process.env[k]; else process.env[k] = was[k]; }); } };

describe('the three values', () => {
  it('are taken however they were copied', () => {
    for (const url of [URL_, URL_ + '/', ` "${URL_}" `, ID, `https://supabase.com/dashboard/project/${ID}`, `https://supabase.com/dashboard/project/${ID}/settings/api-keys`, `https://supabase.com/dashboard/project/${ID}?showConnect=true`, `https://supabase.com/dashboard/project/${ID}#top`, URL_ + '/rest/v1/']) assert.equal(settings({ ...ENV, SUPABASE_URL: url }).url, URL_, url);
    assert.deepEqual(settings(ENV), { url: URL_, key: PUBLIC, secret: SECRET, none: false, problems: [] });
    assert.deepEqual(settings({ NEXT_PUBLIC_SUPABASE_URL: URL_, SUPABASE_ANON_KEY: old('anon'), SUPABASE_SERVICE_ROLE_KEY: old('service_role') }).problems, [], 'the older long keys work too');
    assert.equal(settings({}).none, true);
  });
  it('a mistake is named in plain words', () => {
    const says = env => settings({ ...ENV, ...env }).problems.join(' ');
    assert.match(says({ SUPABASE_URL: 'https://example.com' }), /SUPABASE_URL should look like/); assert.match(says({ SUPABASE_URL: '' }), /SUPABASE_URL is missing/); assert.match(says({ SUPABASE_PUBLISHABLE_KEY: 'hello' }), /should start with sb_publishable_/); assert.match(says({ SUPABASE_SECRET_KEY: PUBLIC }), /should start with sb_secret_/); assert.match(says({ SUPABASE_SECRET_KEY: '' }), /nobody can create a login/);
  });
  it('a secret key can never get into the page', () => { for (const bad of [SECRET, old('service_role')]) { const s = settings({ ...ENV, SUPABASE_PUBLISHABLE_KEY: bad }); assert.equal(s.key, ''); assert.match(s.problems.join(), /SECRET key/); } });
});

describe('before every deployment', () => {
  let dir; const read = f => fs.readFileSync(path.join(dir, f), 'utf8'), said = [];
  before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fort-')); for (const f of ['index.html', 'config.js']) fs.copyFileSync(path.join(__dirname, '..', 'public', f), path.join(dir, f)); }); after(() => fs.rmSync(dir, { recursive: true }));
  it('without values it is for everybody: the numbers stay on the device, and the page may talk to nobody else', () => {
    const was = read('config.js'); for (let i = 0; i < 2; i++) assert.equal(build({}, dir, x => said.push(x)), false); assert.equal(read('config.js'), was); assert.match(said.join(), /on their own device/); const html = read('index.html'); assert.equal(html.split('Content-Security-Policy').length, 2); assert.match(html, /content="connect-src 'self'"/); assert.ok(!html.includes('supabase.js') && !html.includes('og:image')); assert.match(html, /noindex/, 'a copy that is only being tried stays out of search engines');
  });
  it('the website itself can be found, and shows a picture when its link is shared', () => {
    const own = fs.mkdtempSync(path.join(os.tmpdir(), 'site-')); for (const f of ['index.html', 'config.js']) fs.copyFileSync(path.join(__dirname, '..', 'public', f), path.join(own, f)); const env = { VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: 'example.vercel.app' }; build(env, own, () => {}); const once = fs.readFileSync(path.join(own, 'index.html'), 'utf8'); build(env, own, () => {}); assert.equal(fs.readFileSync(path.join(own, 'index.html'), 'utf8'), once, 'a second time changes nothing');
    assert.match(once, /<meta property="og:image" content="https:\/\/example\.vercel\.app\/social\.jpg">/); assert.ok(!/noindex/.test(once)); const img = fs.readFileSync(path.join(__dirname, '..', 'public', 'social.jpg')); assert.ok(img.length < 300000 && img.subarray(0, 2).toString('hex') === 'ffd8'); fs.rmSync(own, { recursive: true });
  });
  it('with a wrong value it stops, and the page stays as it was', () => { const was = read('config.js') + read('index.html'); assert.throws(() => build({ ...ENV, SUPABASE_PUBLISHABLE_KEY: SECRET }, dir), /SECRET key.*\n.*Vercel/); assert.equal(read('config.js') + read('index.html'), was); });
  it('with your values the page knows your database, and may talk to nothing else', () => {
    for (let i = 0; i < 2; i++) assert.equal(build(ENV, dir, () => {}), true); const w = {}; new Function('window', read('config.js'))(w); assert.deepEqual(w.KINGDOM, { url: URL_, key: PUBLIC }); assert.ok(!(read('config.js') + read('index.html')).includes(SECRET));
    const rules = read('index.html').match(/<meta http-equiv="Content-Security-Policy"[^>]*>/g); assert.deepEqual(rules, [`<meta http-equiv="Content-Security-Policy" content="connect-src 'self' ${URL_} wss://${ID}.supabase.co">`]); assert.ok(read('index.html').indexOf(rules[0]) < read('index.html').indexOf('<script'), 'it stands before the first script'); assert.ok(read('index.html').indexOf('/vendor/supabase.js') < read('index.html').indexOf('/config.js')); assert.match(read('index.html'), /noindex/, 'your own copy stays out of search engines');
  });
  it('Vercel runs it, and leaves everything that is not the app at home', () => { const v = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8')); assert.equal(v.buildCommand, 'node tools/build.js'); assert.equal(v.outputDirectory, 'public'); const out = fs.readFileSync(path.join(__dirname, '..', '.vercelignore'), 'utf8').split('\n'); assert.ok(['tests', 'supabase', 'models', 'docs', 'home', 'start.js', 'my-data'].every(x => out.includes(x)) && !out.includes('tools') && !out.includes('api')); });
});

describe('the first login', () => {
  const P = { email: ' Someone@Example.com ', password: 'an invented password', code: 'abcd-efgh-jkmn' }, K = { url: URL_, secret: SECRET };
  /** A stand-in for Supabase that remembers what it was asked. */
  const supabase = (answers, asked = []) => Object.assign(async (url, o) => { const name = url.slice(URL_.length); asked.push([o.method, name, o.body ? JSON.parse(o.body) : null, o.headers]); const [status, v] = answers[name] || answers[name.replace(/\/[^/]+$/, '/*')] || [200, null]; return { ok: status < 300, status, text: async () => (v === null ? '' : JSON.stringify(v)) }; }, { asked });
  const CODE = '/rest/v1/rpc/kingdom_check_code', OWNER = '/rest/v1/rpc/kingdom_owner', USERS = '/auth/v1/admin/users';
  it('needs the right code, then the account is made', async () => {
    const ask = supabase({ [CODE]: [200, true], [OWNER]: [200, null], [USERS]: [200, { id: 'x' }] }); assert.deepEqual(await claim(P, { ...K, ask }), { status: 200, body: { ok: true, made: true } });
    assert.deepEqual(ask.asked.map(x => x[1]), [CODE, OWNER, USERS]); assert.deepEqual(ask.asked[2][2], { email: 'someone@example.com', password: P.password, email_confirm: true, user_metadata: { setup_code: P.code } }); assert.equal(ask.asked[0][3].apikey, SECRET);
    const no = supabase({ [CODE]: [200, false] }); assert.deepEqual(await claim(P, { ...K, ask: no }), { status: 403, body: { error: 'WRONG_CODE' } }); assert.equal(no.asked.length, 1);
  });
  it('a forgotten password gets a new one, only for the owner', async () => {
    const ask = supabase({ [CODE]: [200, true], [OWNER]: [200, { id: 'me', email: 'someone@example.com' }] }); assert.deepEqual((await claim(P, { ...K, ask })).body, { ok: true, made: false }); assert.deepEqual(ask.asked[2].slice(0, 3), ['PUT', USERS + '/me', { password: P.password }]); assert.equal(ask.asked[3][1], '/rest/v1/rpc/kingdom_used_code');
    assert.equal((await claim({ ...P, email: 'other@example.com' }, { ...K, ask })).body.error, 'OTHER_EMAIL');
    const gone = supabase({ [CODE]: [200, true], [OWNER]: [200, { id: 'me', email: 'someone@example.com' }], [USERS + '/me/factors']: [200, [{ id: 'one' }, { id: 'two' }]], [USERS + '/me/factors/*']: [200, {}] }); assert.deepEqual((await claim({ ...P, app: 'gone' }, { ...K, ask: gone })).body, { ok: true, made: false });
    assert.deepEqual(gone.asked.slice(2).map(x => x.slice(0, 2).join(' ')), [`PUT ${USERS}/me`, `GET ${USERS}/me/factors`, `DELETE ${USERS}/me/factors/one`, `DELETE ${USERS}/me/factors/two`, 'POST /rest/v1/rpc/kingdom_used_code'], 'a lost authenticator app is taken off too'); assert.ok(!ask.asked.some(x => /factors/.test(x[1])), 'and only when asked');
  });
  it('says what is missing in the setup', async () => {
    const error = async (answers, p = P, k = K) => (await claim(p, { ...k, ask: supabase(answers) })).body.error;
    assert.equal(await error({}, P, { url: URL_, secret: '' }), 'NO_KEYS'); assert.equal(await error({ [CODE]: [401, {}] }), 'WRONG_KEYS'); assert.equal(await error({ [CODE]: [404, { code: 'PGRST202' }] }), 'NO_DATABASE'); assert.equal(await error({}, { ...P, email: 'x' }), 'BAD_EMAIL'); assert.equal(await error({}, { ...P, password: 'short' }), 'SHORT_PASSWORD');
    assert.equal(await error({ [CODE]: [200, true], [OWNER]: [200, null], [USERS]: [422, { msg: 'Password is known to be weak' }] }), 'WEAK_PASSWORD');
  });
  it('the address answers only a POST, and never with a secret', async () => {
    const get = reply(); await handler({ method: 'GET' }, get.res); assert.equal(get.said.status, 405);
    const real = global.fetch; global.fetch = supabase({ [CODE]: [200, false] }); try { for (const body of [P, JSON.stringify(P)]) { const r = reply(); await withEnv(ENV, () => handler({ method: 'POST', body }, r.res)); assert.deepEqual([r.said.status, r.said.body], [403, { error: 'WRONG_CODE' }]); assert.equal(r.said.headers['Cache-Control'], 'no-store'); }
      global.fetch = async () => { throw new Error('down ' + SECRET); }; const r = reply(); await withEnv(ENV, () => handler({ method: 'POST', body: P }, r.res)); assert.deepEqual([r.said.status, r.said.body], [502, { error: 'NO_ANSWER' }]); } finally { global.fetch = real; }
  });
});

describe('the whole way, with the real database', () => {
  it('from an empty project to the first login, a forgotten password, and nobody else', async () => {
    const d = await database(), code = async () => (await d.sql('select kingdom_private.new_setup_code() c'))[0].c, users = () => d.sql('select email, encrypted_password password, email_confirmed_at is not null ok, raw_user_meta_data m from auth.users');
    const say = (status, v) => ({ ok: status < 300, status, text: async () => (v === null || v === undefined ? '' : JSON.stringify(v)) });
    /* what Supabase does with these requests: the database answers itself, and new users go past its trigger */
    const ask = async (url, o) => {
      const path = url.slice(URL_.length), p = JSON.parse(o.body); assert.equal(o.headers.apikey, SECRET);
      try { if (path.startsWith('/rest/v1/rpc/')) return say(200, await d.rpc('service_role', {}, path.split('/').pop(), p)); if (o.method === 'POST') return say(200, (await d.sql('insert into auth.users (email, encrypted_password, raw_user_meta_data, email_confirmed_at) values ($1, $2, $3, now()) returning id', [p.email, p.password, JSON.stringify(p.user_metadata)]))[0]); await d.sql('update auth.users set encrypted_password = $1 where id = $2', [p.password, path.split('/').pop()]); return say(200, {}); } catch (e) { return say(500, { msg: 'Database error creating new user' }); }
    };
    const go = async (email, password, c) => (await claim({ email, password, code: c }, { url: URL_, secret: SECRET, ask })).body, first = await code();
    assert.deepEqual(await go('me@example.com', 'my first password', 'AAAA-BBBB-CCCC'), { error: 'WRONG_CODE' }); assert.deepEqual(await go('me@example.com', 'my first password', ` ${first.toLowerCase()} `), { ok: true, made: true });
    assert.deepEqual(await users(), [{ email: 'me@example.com', password: 'my first password', ok: true, m: {} }], 'and the code is not kept with the account'); assert.deepEqual(await go('me@example.com', 'my first password', first), { error: 'WRONG_CODE' }, 'a code works once');
    const second = await code(); assert.deepEqual(await go('thief@example.com', 'another password', second), { error: 'OTHER_EMAIL' }); assert.deepEqual(await go('me@example.com', 'my second password', second), { ok: true, made: false }); assert.deepEqual((await users()).map(u => u.password), ['my second password']); assert.deepEqual(await go('me@example.com', 'my third password', second), { error: 'WRONG_CODE' });
    await assert.rejects(d.rpc('authenticated', { sub: 'x' }, 'kingdom_check_code', { code: second }), /permission denied/); await assert.rejects(d.rpc('anon', {}, 'kingdom_owner'), /permission denied/); await d.close();
  });
});

describe('the database in one file', () => {
  it('is pasted once, and gives the setup code at the end', async () => {
    const pg = new PGlite({ extensions: { pgcrypto } }); await pg.exec(SUPABASE); const out = await pg.exec(SETUP), last = out.at(-1).rows; assert.equal(last.length, 1); const code = last[0]['YOUR SETUP CODE']; assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    assert.equal((await pg.query('select kingdom_private.right_code($1) ok', [code.toLowerCase()])).rows[0].ok, true, 'the code works, however it is typed');
    await pg.query(`insert into auth.users (email, raw_user_meta_data) values ('someone@example.com', $1)`, [JSON.stringify({ setup_code: code })]); await assert.rejects(pg.query(`insert into auth.users (email, raw_user_meta_data) values ('other@example.com', $1)`, [JSON.stringify({ setup_code: code })]), /has its owner already/);
    const twice = await pg.exec(SETUP); assert.match(twice.at(-1).rows[0]['YOUR SETUP CODE'], /No code needed.*your PIN are as they were/); assert.equal((await pg.query('select count(*)::int n from auth.users')).rows[0].n, 1); await pg.close();
  });
  it('pasted into a database of an older version it brings everything new. Every number, the login, the PIN and the open devices stay', async () => {
    const shape = d => d.sql(`select 'f ' || p.oid::regprocedure::text || ' ' || md5(p.prosrc) || ' ' || p.prosecdef || ' ' || p.provolatile::text || ' ' || coalesce((select string_agg(x::text, ',' order by x::text) from unnest(p.proacl) x), '') s from pg_proc p where p.pronamespace in ('public'::regnamespace, 'kingdom_private'::regnamespace)
      union all select 't ' || c.relname || ' ' || c.relrowsecurity || ' ' || coalesce((select string_agg(x::text, ',' order by x::text) from unnest(c.relacl) x), '') from pg_class c where c.relkind = 'r' and c.relnamespace in ('public'::regnamespace, 'kingdom_private'::regnamespace) union all select 'c ' || table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '') from information_schema.columns where table_schema in ('public', 'kingdom_private')
      union all select 'k ' || conrelid::regclass || ' ' || pg_get_constraintdef(oid) from pg_constraint where connamespace in ('public'::regnamespace, 'kingdom_private'::regnamespace) union all select 'p ' || tablename || ' ' || policyname || ' ' || cmd || ' ' || coalesce(qual, '') || ' ' || coalesce(with_check, '') from pg_policies union all select 'g ' || tgname || ' ' || pg_get_triggerdef(oid) from pg_trigger where not tgisinternal order by 1`).then(r => r.map(x => x.s));
    const fresh = await database(), same = await shape(fresh); await fresh.close(); const hours = d => d.sql(`select count(*)::int n from kingdom_private.doors`).then(r => r[0].n);
    for (const [name, first] of [['the first', FIRST], ['the second', SECOND]]) {
      const d = await database(first), [{ c }] = await d.sql('select kingdom_private.new_setup_code() c'), [{ id: me }] = await d.sql('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id', ['me@example.com', JSON.stringify({ setup_code: c })]), phone = login(me, 5, { agent: AGENT.iphone }), ask = (who, name, args) => d.rpc('authenticated', who, name, args), PIN = first === FIRST ? '2468' : '713905';
      assert.deepEqual(await ask(phone, 'kingdom_create_pin', { pin: PIN }), { ok: true }); await ask(phone, 'kingdom_save', { p: { months: { '2026-12': [{ t: 'income', n: 'Salary', a: 100 }] }, entries: [{ id: 'typed-aaaaaa', d: '2026-12-01', n: 'Tea', a: 20, t: 'daily' }], settings: { values: { dailyLimit: 9000 } } } }); const was = await ask(phone, 'kingdom_load'); await d.sql(`insert into kingdom_private.doors${first === FIRST ? '' : ' (session, owner, until)'} select gen_random_uuid(), $1, now() + interval '3 hours' where $2`, [me, first === FIRST]);
      for (let i = 0; i < 2; i++) await d.pg.exec(SETUP); assert.deepEqual(await shape(d), same, name + ': an update leads to exactly the same database as a new start'); assert.equal(await hours(d), 1, 'doors without a login are gone');
      const now = await ask(phone, 'kingdom_load'); assert.deepEqual([now.months, now.entries, now.settings, now.pulse], [was.months, was.entries, was.settings, was.pulse], name + ': also a device that was open goes on'); assert.deepEqual(await ask(phone, 'kingdom_door'), { pin: true, kind: PIN.length + '', may: false, wait: 0, ok: true, code: false, number: null }); assert.equal((await ask(phone, 'kingdom_safety')).devices[0].name, 'iPhone, app');
      const mac = login(me, 5, { agent: AGENT.mac }); assert.equal((await ask(mac, 'kingdom_door')).ok, false, 'a new one waits'); assert.deepEqual(await ask(mac, 'kingdom_unlock', { pin: PIN }), { ok: false, new: true }); assert.deepEqual(await ask(phone, 'kingdom_change_pin', { old_pin: PIN, new_pin: '482193' }), { ok: true }); assert.equal((await ask(phone, 'kingdom_door')).kind, '6'); assert.deepEqual(await ask(phone, 'kingdom_sure', { pin: '482193' }), { ok: true });
      const safe = await ask(phone, 'kingdom_load'); assert.equal(safe.safety.asking.length, 1); assert.deepEqual(await ask(phone, 'kingdom_allow', { device: safe.safety.asking[0].id, number: (await ask(mac, 'kingdom_door')).number }), { ok: true }); assert.deepEqual(await ask(mac, 'kingdom_unlock', { pin: '482193' }), { ok: true }); await d.close();
    }
  });
  it('the daily call wakes it, and waits quietly while there is none', async () => {
    const real = global.fetch; try {
      let n = 0; global.fetch = async (url, o) => { n++; assert.equal(url, `${URL_}/rest/v1/rpc/kingdom_awake`); assert.equal(o.headers.apikey, PUBLIC); return { ok: true, json: async () => 'awake' }; }; let r = reply(); await withEnv(ENV, () => awake({}, r.res)); assert.deepEqual([n, r.said.status, r.said.body], [5, 200, { database: 'awake' }]); assert.match(r.said.headers['Cache-Control'], /s-maxage=3600/, 'however often somebody calls it, the database is asked once an hour');
      global.fetch = async () => { throw new Error('down'); }; r = reply(); await withEnv(ENV, () => awake({}, r.res)); assert.equal(r.said.status, 502); r = reply(); await awake({}, r.res); assert.deepEqual(r.said.body, { database: 'none yet' });
    } finally { global.fetch = real; }
  });
});
