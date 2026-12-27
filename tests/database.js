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
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, password text, raw_user_meta_data jsonb, email_confirmed_at timestamptz, created_at timestamptz default clock_timestamp());
  create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
  create publication supabase_realtime;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`;
const SETUP = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'setup.sql'), 'utf8');

async function database() {
  const pg = new PGlite({ extensions: { pgcrypto } });
  await pg.exec(SUPABASE);
  await pg.exec(SETUP);
  /** Runs SQL the way a visitor does: with the role and the login that came with the request. */
  const as = (role, claims, sql, values = []) => pg.transaction(async tx => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims || {})]);
    await tx.exec(`set local role ${role}`);
    return (await tx.query(sql, values)).rows;
  });
  /** Calls one function of the database, as the app does through Supabase. */
  const rpc = async (role, claims, name, args = {}) => {
    if (!/^kingdom_[a-z_]+$/.test(name)) throw new Error('no such function: ' + name);
    const keys = Object.keys(args), rows = await as(role, claims, `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as answer`, keys.map(k => (typeof args[k] === 'object' && args[k] !== null ? JSON.stringify(args[k]) : args[k])));
    return rows[0].answer;
  };
  return { pg, as, rpc, sql: async (q, v) => (await pg.query(q, v)).rows, close: () => pg.close() };
}
/** What Supabase writes into the login of one device. signedIn: how many minutes ago the password was typed. */
const login = (user, signedIn = 60) => ({ sub: user, role: 'authenticated', session_id: crypto.randomUUID(), amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) - signedIn * 60 }] });

module.exports = { database, login, SUPABASE, SETUP };
