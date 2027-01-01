-- MY FINANCE KINGDOM: the whole database in one file.
--
-- Paste all of it into the SQL Editor of your own Supabase project and press Run:
--   https://supabase.com/dashboard/project/_/sql/new
-- The first time, the answer at the end is your SETUP CODE. You need it once, to create your login in the app. It is good for seven days.
-- For a new code (when you forgot your password or your PIN) run only this line:  select kingdom_private.new_setup_code();
--
-- A NEWER VERSION OF THE APP? Paste the newest file and press Run again. Your numbers, your login and your PIN stay.
--
-- Three locks stand in front of every amount:
--   1. your login (Supabase Auth). Only one account can ever exist, see kingdom_private.only_the_owner(). It counts only when it was made
--      with the password, and from the moment it ends nothing is given out any more.
--   2. your PIN or password of the app. It is checked here and not on the device: a login that has not given it sees nothing.
--   3. row level security: a login reads and writes its own rows only.
--
-- The app never touches the tables directly in more than one step. It calls kingdom_load() and kingdom_save(),
-- and one save is one transaction: it happens completely or not at all.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists kingdom_private;
revoke all on schema kingdom_private from public;

-- ---------------------------------------------------------------- tables

create table if not exists public.kingdom_settings (
  owner uuid primary key default auth.uid() references auth.users (id) on delete restrict,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and length(data::text) < 200000),
  changed timestamptz not null default now()
);
create table if not exists public.kingdom_months (
  owner uuid not null default auth.uid() references auth.users (id) on delete restrict,
  key text not null check (key ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  lines jsonb not null default '[]' check (jsonb_typeof(lines) = 'array' and length(lines::text) < 200000),
  changed timestamptz not null default now(),
  primary key (owner, key)
);
create table if not exists public.kingdom_entries (
  owner uuid not null default auth.uid() references auth.users (id) on delete restrict,
  id text not null check (id ~ '^[a-z0-9-]{6,40}$'),
  d date not null check (d between '2000-01-01' and '2099-12-31'),
  n text not null default '' check (length(n) <= 60),
  a numeric(11, 2) not null check (a <> 0),
  t text not null check (t in ('income', 'bonus', 'carry', 'emi', 'card', 'bill', 'daily', 'oneoff', 'invest')),
  c text not null default '' check (length(c) <= 30),
  part boolean not null default false,
  top boolean not null default false,
  via text not null default '' check (via in ('', 'upi', 'cash', 'card')), -- how it was paid. What is paid with a card counts when the card bill is paid
  added timestamptz not null default clock_timestamp(),
  primary key (owner, id)
);
alter table public.kingdom_entries drop constraint if exists kingdom_entries_a_real_amount;
alter table public.kingdom_entries add constraint kingdom_entries_a_real_amount check (a <> 'NaN') not valid; -- "not a number" would spoil every sum
-- A counter that goes up with every save. Your other devices listen to it. It holds no amounts.
create table if not exists public.kingdom_pulse (
  owner uuid primary key default auth.uid() references auth.users (id) on delete restrict,
  n bigint not null default 0
);

create table if not exists kingdom_private.pins (
  owner uuid primary key references auth.users (id) on delete cascade,
  hash text not null,
  bad integer not null default 0,
  until timestamptz not null default '-infinity'
);
-- What opens the app: 6 digits, a password ('word'), or 4 digits from the first version. Those go on working until you change them.
alter table kingdom_private.pins add column if not exists kind text not null default '4' check (kind in ('4', '6', 'word'));
-- The logins that gave the right PIN, and until when that counts. A door is gone together with its login.
create table if not exists kingdom_private.doors (
  session uuid primary key,
  owner uuid not null references auth.users (id) on delete cascade,
  until timestamptz not null
);
create index if not exists doors_owner on kingdom_private.doors (owner);
delete from kingdom_private.doors d where not exists (select 1 from auth.sessions s where s.id = d.session);
alter table kingdom_private.doors drop constraint if exists doors_login;
alter table kingdom_private.doors add constraint doors_login foreign key (session) references auth.sessions (id) on delete cascade;
create table if not exists kingdom_private.setup (
  one boolean primary key default true check (one),
  hash text not null,
  until timestamptz not null,
  tries integer not null default 0
);
-- For ten minutes after a setup code was used, a new PIN may be chosen.
create table if not exists kingdom_private.pass (
  one boolean primary key default true check (one),
  until timestamptz not null
);

-- ---------------------------------------------------------------- who is asking

create or replace function kingdom_private.session_id() returns uuid
language sql stable set search_path = '' as $$ select nullif(auth.jwt() ->> 'session_id', '')::uuid $$;

-- Only a login made with the password counts, and only until it ends. A link in an e-mail is not enough.
create or replace function kingdom_private.signed_in() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.sessions s where s.id = kingdom_private.session_id() and s.user_id = auth.uid())
    and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]' end) m where m ->> 'method' = 'password')
$$;

create or replace function kingdom_private.is_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select kingdom_private.signed_in() and exists (select 1 from kingdom_private.doors d where d.session = kingdom_private.session_id() and d.owner = auth.uid() and d.until > now())
$$;

-- Every use keeps the door open for six more hours. It is written down every five minutes only: two notes in one save could collide with a password change.
create or replace function kingdom_private.need_open() returns void
language plpgsql security definer set search_path = '' as $$
declare open_until timestamptz;
begin
  if not kingdom_private.signed_in() then raise exception 'SIGNED_OUT'; end if;
  select d.until into open_until from kingdom_private.doors d where d.session = kingdom_private.session_id() and d.owner = auth.uid();
  if open_until is null or open_until <= now() then raise exception 'LOCKED'; end if;
  if open_until < now() + interval '5 hours 55 minutes' then update kingdom_private.doors set until = now() + interval '6 hours' where session = kingdom_private.session_id(); end if;
end $$;

alter table public.kingdom_settings enable row level security;
alter table public.kingdom_months enable row level security;
alter table public.kingdom_entries enable row level security;
alter table public.kingdom_pulse enable row level security;
alter table kingdom_private.pins enable row level security;
alter table kingdom_private.doors enable row level security;
alter table kingdom_private.setup enable row level security;
alter table kingdom_private.pass enable row level security;

drop policy if exists "own settings, PIN given" on public.kingdom_settings;
create policy "own settings, PIN given" on public.kingdom_settings for all to authenticated
  using ((select auth.uid()) = owner and (select kingdom_private.is_open())) with check ((select auth.uid()) = owner and (select kingdom_private.is_open()));
drop policy if exists "own months, PIN given" on public.kingdom_months;
create policy "own months, PIN given" on public.kingdom_months for all to authenticated
  using ((select auth.uid()) = owner and (select kingdom_private.is_open())) with check ((select auth.uid()) = owner and (select kingdom_private.is_open()));
drop policy if exists "own entries, PIN given" on public.kingdom_entries;
create policy "own entries, PIN given" on public.kingdom_entries for all to authenticated
  using ((select auth.uid()) = owner and (select kingdom_private.is_open())) with check ((select auth.uid()) = owner and (select kingdom_private.is_open()));
drop policy if exists "own counter" on public.kingdom_pulse;
create policy "own counter" on public.kingdom_pulse for select to authenticated using ((select auth.uid()) = owner);
drop policy if exists "own counter goes up, PIN given" on public.kingdom_pulse;
create policy "own counter goes up, PIN given" on public.kingdom_pulse for insert to authenticated with check ((select auth.uid()) = owner and (select kingdom_private.is_open()));
drop policy if exists "own counter changes, PIN given" on public.kingdom_pulse;
create policy "own counter changes, PIN given" on public.kingdom_pulse for update to authenticated
  using ((select auth.uid()) = owner and (select kingdom_private.is_open())) with check ((select auth.uid()) = owner and (select kingdom_private.is_open()));

revoke all on public.kingdom_settings, public.kingdom_months, public.kingdom_entries, public.kingdom_pulse from public, anon, authenticated;
grant select, insert, update, delete on public.kingdom_settings, public.kingdom_months, public.kingdom_entries to authenticated;
grant select, insert, update on public.kingdom_pulse to authenticated;

-- ---------------------------------------------------------------- the PIN

-- What kind of PIN this is: '6' for six digits, 'word' for a password with 8 characters or more. Nothing for one that is too short or easy to guess.
-- pinKind() in public/rules.js says the same.
create or replace function kingdom_private.kind_of(pin text) returns text
language sql immutable set search_path = '' as $$
  select case
    when pin is null or strpos('01234567890123456789 98765432109876543210 abcdefghijklmnopqrstuvwxyz qwertyuiop asdfghjkl', lower(pin)) > 0 then null
    when pin ~ '^[0-9]{6}$' then case when pin !~ '^(.)\1+$' and pin !~ '^(..)\1\1$' and pin !~ '^(...)\1$' then '6' end
    when length(pin) >= 8 and octet_length(pin) <= 72 and (select count(distinct c) from regexp_split_to_table(lower(pin), '') c) >= 5
      and lower(pin) !~ '^(password|passwort|qwerty|iloveyou|welcome)[0-9!.@]*$' then 'word' end
$$;

create or replace function kingdom_private.store_pin(pin text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into kingdom_private.pins (owner, hash, kind) values (auth.uid(), extensions.crypt(pin, extensions.gen_salt('bf', 10)), kingdom_private.kind_of(pin))
  on conflict (owner) do update set hash = excluded.hash, kind = excluded.kind, bad = 0, until = '-infinity';
end $$;

-- Five wrong tries lock the door for 5 minutes, the sixth for half an hour, and every one after that for 2 hours. The right one starts the count anew.
create or replace function kingdom_private.try_pin(pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p kingdom_private.pins; b integer; rest integer;
begin
  select * into p from kingdom_private.pins where owner = auth.uid() for update;
  if not found then return '{"ok": false, "create": true}'; end if;
  if p.until > now() then return jsonb_build_object('ok', false, 'wait', ceil(extract(epoch from p.until - now()) / 60)::int); end if;
  if extensions.crypt(left(coalesce(pin, ''), 72), p.hash) = p.hash then
    update kingdom_private.pins set bad = 0, until = '-infinity' where owner = p.owner;
    return '{"ok": true}';
  end if;
  b := p.bad + 1;
  rest := case when b < 5 then 0 when b = 5 then 5 when b = 6 then 30 else 120 end;
  update kingdom_private.pins set bad = b, until = case when rest > 0 then now() + make_interval(mins => rest) else '-infinity'::timestamptz end where owner = p.owner;
  return case when rest > 0 then jsonb_build_object('ok', false, 'wait', rest) else jsonb_build_object('ok', false, 'left', 5 - b) end;
end $$;

create or replace function kingdom_private.open_door() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not kingdom_private.signed_in() then raise exception 'SIGNED_OUT'; end if;
  delete from kingdom_private.doors where owner = auth.uid() and until < now();
  insert into kingdom_private.doors (session, owner, until) values (kingdom_private.session_id(), auth.uid(), now() + interval '6 hours')
  on conflict (session) do update set owner = excluded.owner, until = excluded.until;
end $$;

create or replace function kingdom_private.give_pass() returns void
language sql security definer set search_path = '' as $$ insert into kingdom_private.pass as p (one, until) values (true, now() + interval '10 minutes') on conflict (one) do update set until = excluded.until $$;

-- may: a new PIN can be chosen now, because there is none yet or because a setup code was just used.
create or replace function public.kingdom_door() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare p kingdom_private.pins;
begin
  if not kingdom_private.signed_in() then raise exception 'SIGNED_OUT'; end if;
  select * into p from kingdom_private.pins where owner = auth.uid();
  return jsonb_build_object('pin', p.owner is not null, 'kind', coalesce(p.kind, '6'), 'may', p.owner is null or exists (select 1 from kingdom_private.pass where until > now()),
    'wait', case when p.until > now() then ceil(extract(epoch from p.until - now()) / 60)::int else 0 end);
end $$;

create or replace function public.kingdom_unlock(pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if not kingdom_private.signed_in() then raise exception 'SIGNED_OUT'; end if;
  r := kingdom_private.try_pin(pin);
  if (r ->> 'ok')::boolean then perform kingdom_private.open_door(); end if;
  return r;
end $$;

-- The first PIN, or a new one after "Forgot?". Your password alone cannot replace a PIN: that needs a setup code from this database.
create or replace function public.kingdom_create_pin(pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not kingdom_private.signed_in() then raise exception 'SIGNED_OUT'; end if;
  if kingdom_private.kind_of(pin) is null then return '{"ok": false, "weak": true}'; end if;
  perform pg_catalog.pg_advisory_xact_lock(4021227); -- one after the other, so a setup code gives exactly one new PIN
  if exists (select 1 from kingdom_private.pins where owner = auth.uid()) then
    delete from kingdom_private.pass where one and until > now();
    if not found then return '{"ok": false, "exists": true}'; end if;
  end if;
  delete from kingdom_private.doors where owner = auth.uid();
  perform kingdom_private.store_pin(pin);
  perform kingdom_private.open_door();
  return '{"ok": true}';
end $$;

-- "Forgot?" on a device that is signed in. The code works once.
create or replace function public.kingdom_use_code(code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not kingdom_private.signed_in() then raise exception 'SIGNED_OUT'; end if;
  if not kingdom_private.right_code(code) then update kingdom_private.setup set tries = tries + 1 where one; return '{"ok": false}'; end if;
  delete from kingdom_private.setup where one;
  perform kingdom_private.give_pass();
  return '{"ok": true}';
end $$;

-- A new PIN also locks your other devices.
create or replace function public.kingdom_change_pin(old_pin text, new_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform kingdom_private.need_open();
  r := kingdom_private.try_pin(old_pin);
  if not (r ->> 'ok')::boolean then return r; end if;
  if kingdom_private.kind_of(new_pin) is null then return '{"ok": false, "weak": true}'; end if;
  perform kingdom_private.store_pin(new_pin);
  delete from kingdom_private.doors where owner = auth.uid() and session is distinct from kingdom_private.session_id();
  return '{"ok": true}';
end $$;

create or replace function public.kingdom_lock() returns void
language sql security definer set search_path = '' as $$ delete from kingdom_private.doors where session = kingdom_private.session_id() and owner = auth.uid() $$;

-- ---------------------------------------------------------------- reading and saving

create or replace function public.kingdom_load() returns jsonb
language plpgsql security invoker set search_path = '' as $$
begin
  perform kingdom_private.need_open();
  return jsonb_build_object(
    'made', floor(extract(epoch from clock_timestamp()) * 1000),
    'pulse', coalesce((select n from public.kingdom_pulse where owner = auth.uid()), 0),
    'settings', coalesce((select data from public.kingdom_settings where owner = auth.uid()), '{}'),
    'months', coalesce((select jsonb_object_agg(key, lines) from public.kingdom_months where owner = auth.uid()), '{}'),
    'entries', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'd', d, 'n', n, 'a', a, 't', t, 'c', c, 'part', part, 'top', top, 'via', via, 'added', added) order by d, added, id) from public.kingdom_entries where owner = auth.uid()), '[]'));
end $$;

/*
  One save, all of it or nothing. Every part may be left out:
    clean    true: throw away everything first (bringing back a backup)
    settings {values: {...only what changed}, emis: [...], cards: [...], allies: [...]}
    renames  [{was: ["old name", ...], now: "new name"}]: a new EMI name also changes in the months and entries
    months   {"2026-12": [lines], "2026-11": null}: null deletes the month
    entries  [entry, ...]: added, or changed when the id is already there. So a save that is sent twice adds one row.
    gone     [id, ...]: deleted entries
*/
create or replace function public.kingdom_save(p jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare me uuid := auth.uid(); r record;
begin
  perform kingdom_private.need_open();
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text, 0)); -- two devices that save at the same moment take turns
  if (p ->> 'clean')::boolean then
    delete from public.kingdom_months where owner = me;
    delete from public.kingdom_entries where owner = me;
    delete from public.kingdom_settings where owner = me;
  end if;
  if jsonb_typeof(p -> 'settings') = 'object' then
    insert into public.kingdom_settings as s (owner, data) values (me, p -> 'settings')
    on conflict (owner) do update set changed = now(), data = s.data || excluded.data || jsonb_build_object('values', coalesce(s.data -> 'values', '{}') || coalesce(excluded.data -> 'values', '{}'));
  end if;
  for r in select x -> 'was' as was, x ->> 'now' as now_ from jsonb_array_elements(coalesce(p -> 'renames', '[]')) x loop
    update public.kingdom_entries set n = r.now_ where owner = me and t = 'emi' and r.was ? n;
    update public.kingdom_months m set changed = now(), lines = (
        select jsonb_agg(case when l ->> 't' = 'emi' and r.was ? coalesce(nullif(l ->> 'e', ''), l ->> 'n', '') then l || jsonb_build_object('e', r.now_) else l end order by i)
        from jsonb_array_elements(m.lines) with ordinality x (l, i))
      where owner = me and exists (select 1 from jsonb_array_elements(m.lines) l where l ->> 't' = 'emi' and r.was ? coalesce(nullif(l ->> 'e', ''), l ->> 'n', ''));
  end loop;
  for r in select key, value from jsonb_each(coalesce(p -> 'months', '{}')) loop
    if jsonb_typeof(r.value) = 'null' then delete from public.kingdom_months where owner = me and key = r.key;
    else insert into public.kingdom_months (owner, key, lines) values (me, r.key, r.value) on conflict (owner, key) do update set lines = excluded.lines, changed = now();
    end if;
  end loop;
  insert into public.kingdom_entries as e (owner, id, d, n, a, t, c, part, top, via, added)
    select me, x.id, x.d, coalesce(x.n, ''), x.a, x.t, coalesce(x.c, ''), coalesce(x.part, false), coalesce(x.top, false), coalesce(x.via, ''), coalesce(x.added, clock_timestamp())
    from jsonb_to_recordset(coalesce(p -> 'entries', '[]')) x (id text, d date, n text, a numeric, t text, c text, part boolean, top boolean, via text, added timestamptz)
    on conflict (owner, id) do update set d = excluded.d, n = excluded.n, a = excluded.a, t = excluded.t, c = excluded.c, part = excluded.part, top = excluded.top, via = excluded.via;
  delete from public.kingdom_entries where owner = me and coalesce(p -> 'gone', '[]') ? id;
  if (select count(*) from public.kingdom_entries where owner = me) > 20000 or (select count(*) from public.kingdom_months where owner = me) > 600 then raise exception 'TOO_MANY'; end if;
  insert into public.kingdom_pulse as q (owner, n) values (me, 1) on conflict (owner) do update set n = q.n + 1;
  return public.kingdom_load();
end $$;

-- ---------------------------------------------------------------- the only account, and a forgotten password

/*
  Makes a one-time code, good for seven days. It is needed to create the account, and to set a new password later.
  Run it in the SQL editor of your own Supabase project:  select kingdom_private.new_setup_code();
*/
create or replace function kingdom_private.new_setup_code() returns text
language plpgsql security definer set search_path = '' as $$
declare abc text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; code text := ''; b bytea := extensions.gen_random_bytes(64); i int := 0;
begin
  while length(code) < 12 loop
    if get_byte(b, i) < 248 then code := code || substr(abc, get_byte(b, i) % 31 + 1, 1); end if;
    i := i + 1;
  end loop;
  insert into kingdom_private.setup (one, hash, until) values (true, extensions.crypt(code, extensions.gen_salt('bf', 8)), now() + interval '7 days')
  on conflict (one) do update set hash = excluded.hash, until = excluded.until, tries = 0;
  return substr(code, 1, 4) || '-' || substr(code, 5, 4) || '-' || substr(code, 9, 4);
end $$;

create or replace function kingdom_private.right_code(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s kingdom_private.setup;
begin
  select * into s from kingdom_private.setup x where x.one for update; -- one guess after the other, so nobody gets more than twenty
  return s.hash is not null and s.until > now() and s.tries < 20 and s.hash = extensions.crypt(upper(regexp_replace(left(coalesce(code, ''), 40), '[^A-Za-z0-9]', '', 'g')), s.hash);
end $$;

-- For api/claim.js only, which runs on the server with the secret key.
-- Supabase refuses an UPDATE or DELETE without WHERE when it comes from the internet.
create or replace function public.kingdom_check_code(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if kingdom_private.right_code(code) then return true; end if;
  update kingdom_private.setup set tries = tries + 1 where one;
  return false;
end $$;
-- A new password ends every login that was made with the old one, at once.
create or replace function public.kingdom_used_code() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from kingdom_private.setup where one;
  delete from auth.sessions where user_id = (select u.id from auth.users u order by u.created_at limit 1);
  perform kingdom_private.give_pass();
end $$;
create or replace function public.kingdom_owner() returns jsonb
language sql stable security definer set search_path = '' as $$ select jsonb_build_object('id', id, 'email', email) from auth.users order by created_at limit 1 $$;

-- Stands in front of every new account, however it is made: only the first one passes, and only with the code.
create or replace function kingdom_private.only_the_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(4021226);
  if exists (select 1 from auth.users) then raise exception 'This app has its owner already'; end if;
  if not kingdom_private.right_code(new.raw_user_meta_data ->> 'setup_code') then raise exception 'The setup code is missing or wrong'; end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'setup_code';
  delete from kingdom_private.setup where one;
  return new;
end $$;
create or replace trigger kingdom_only_the_owner before insert on auth.users for each row execute function kingdom_private.only_the_owner();

-- Vercel calls this every day, so that Supabase does not put a free project to sleep.
create or replace function public.kingdom_awake() returns text
language sql stable security invoker set search_path = '' as $$ select 'awake' $$;

-- ---------------------------------------------------------------- who may call what

revoke all on all functions in schema kingdom_private from public;
revoke all on all tables in schema kingdom_private from public;
revoke all on function public.kingdom_door(), public.kingdom_unlock(text), public.kingdom_create_pin(text), public.kingdom_change_pin(text, text), public.kingdom_use_code(text), public.kingdom_lock(),
  public.kingdom_load(), public.kingdom_save(jsonb), public.kingdom_check_code(text), public.kingdom_used_code(), public.kingdom_owner(), public.kingdom_awake() from public, anon, authenticated, service_role;
grant execute on function public.kingdom_door(), public.kingdom_unlock(text), public.kingdom_create_pin(text), public.kingdom_change_pin(text, text), public.kingdom_use_code(text), public.kingdom_lock(),
  public.kingdom_load(), public.kingdom_save(jsonb) to authenticated;
grant execute on function public.kingdom_check_code(text), public.kingdom_used_code(), public.kingdom_owner() to service_role;
grant execute on function public.kingdom_awake() to anon;
grant usage on schema kingdom_private to authenticated;
grant execute on function kingdom_private.session_id(), kingdom_private.is_open(), kingdom_private.need_open() to authenticated;
drop function if exists kingdom_private.just_signed_in(); -- from the first version

-- Your other devices hear about a save through this counter alone.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'kingdom_pulse') then
    alter publication supabase_realtime add table public.kingdom_pulse;
  end if;
end $$;

-- ---------------------------------------------------------------- your setup code

select case when exists (select 1 from auth.users) then 'No code needed. Everything is up to date, and your numbers, your login and your PIN are as they were.' else kingdom_private.new_setup_code() end as "YOUR SETUP CODE";
