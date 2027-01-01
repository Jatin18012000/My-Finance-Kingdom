/**
 * The real database of the app on a real Postgres engine (PGlite), with the few parts of Supabase it needs around it.
 * Everything in it is invented.
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { PGlite } = require('@electric-sql/pglite'), { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');

const SUPABASE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create schema extensions; grant usage on schema auth, extensions, public to anon, authenticated, service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, encrypted_password text, raw_user_meta_data jsonb, email_confirmed_at timestamptz, created_at timestamptz default clock_timestamp());
  create type auth.aal_level as enum ('aal1', 'aal2', 'aal3'); create type auth.factor_status as enum ('unverified', 'verified');
  create table auth.sessions (id uuid primary key, user_id uuid not null references auth.users (id) on delete cascade, created_at timestamptz default now(), refreshed_at timestamp, aal auth.aal_level default 'aal1', user_agent text, ip inet);
  create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users (id) on delete cascade, status auth.factor_status not null default 'unverified', created_at timestamptz not null default now());
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
  create publication supabase_realtime;
  create schema net; create table net.calls (url text, at timestamptz default clock_timestamp());
  create function net.http_post(url text, body jsonb default '{}') returns bigint language sql security definer as $$ insert into net.calls (url) values (url); select 1::bigint $$;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`;
const SETUP = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'setup.sql'), 'utf8'), old = n => fs.readFileSync(path.join(__dirname, 'old', `setup-${n}.sql`), 'utf8'), FIRST = old(1), SECOND = old(2); /* the older versions, for the test of an update */

async function database(setup = SETUP) {
  const pg = new PGlite({ extensions: { pgcrypto } }), written = new Set(), sql = async (q, v) => (await pg.query(q, v)).rows;
  await pg.exec(SUPABASE);
  await pg.exec(setup);
  /** Supabase writes down every login. Here it happens when a login asks for the first time, and only once: a login that has ended stays ended. */
  const sign = async c => { if (!c || !c.session_id || !c.sub || written.has(c.session_id) || !/^[0-9a-f-]{36}$/.test(c.session_id) || !/^[0-9a-f-]{36}$/.test(c.sub)) return; written.add(c.session_id); await sql('insert into auth.sessions (id, user_id, aal, user_agent, ip) values ($1, $2, $3, $4, $5)', [c.session_id, c.sub, c.aal || 'aal1', c.agent || null, c.ip || null]); };
  const end = c => sql('delete from auth.sessions where id = $1', [c.session_id]);
  /** Runs SQL the way a visitor does: with the role and the login that came with the request. before: what happened just before, in the same moment. */
  const as = async (role, claims, words, values = [], before = '') => { if (role === 'authenticated') await sign(claims); return pg.transaction(async tx => {
    if (before) await tx.exec(before);
    await tx.query(`select set_config('request.jwt.claims', $1, true), set_config('request.headers', $2, true)`, [JSON.stringify(claims || {}), claims && claims.agent ? JSON.stringify({ 'user-agent': claims.agent, 'x-forwarded-for': claims.ip || '' }) : '']);
    await tx.exec(`set local role ${role}`);
    return (await tx.query(words, values)).rows;
  }); };
  /** Calls one function of the database, as the app does through Supabase. */
  const rpc = async (role, claims, name, args = {}, before = '') => {
    if (!/^kingdom_[a-z_]+$/.test(name)) throw new Error('no such function: ' + name);
    const keys = Object.keys(args), rows = await as(role, claims, `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as answer`, keys.map(k => (typeof args[k] === 'object' && args[k] !== null ? JSON.stringify(args[k]) : args[k])), before);
    return rows[0].answer;
  };
  /** This login belongs to a device that was allowed long ago. */
  const allow = async c => { await sign(c); await sql(`update kingdom_private.devices set allowed = now(), told = true where session = $1`, [c.session_id]); return c; };
  return { pg, as, rpc, sql, sign, allow, end, close: () => pg.close() };
}
/** What Supabase writes into the login of one device. signedIn: how many minutes ago the password was typed. */
const login = (user, signedIn = 60, more = {}) => ({ sub: user, role: 'authenticated', session_id: crypto.randomUUID(), aal: 'aal1', amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) - signedIn * 60 }], ...more });
/** How some devices present themselves */
const AGENT = {
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15'
};

module.exports = { database, login, AGENT, SUPABASE, SETUP, FIRST, SECOND };
