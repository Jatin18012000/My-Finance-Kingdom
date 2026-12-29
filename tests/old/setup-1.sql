-- MY FINANCE KINGDOM: the whole database in one file.
--
-- Paste all of it into the SQL Editor of your own, new Supabase project and press Run:
--   https://supabase.com/dashboard/project/_/sql/new
-- The answer at the end is your SETUP CODE. You need it once, to create your login in the app. It is good for seven days.
-- For a new code (also when you forgot your password) run only this line:  select kingdom_private.new_setup_code();
--
-- Three locks stand in front of every amount:
--   1. your login (Supabase Auth). Only one account can ever exist, see kingdom_private.only_the_owner().
--   2. your PIN. It is checked here and not on the device: a login that has not given the PIN sees nothing.
--   3. row level security: a login reads and writes its own rows only.
--
-- The app never touches the tables directly in more than one step. It calls kingdom_load() and kingdom_save(),
-- and one save is one transaction: it happens completely or not at all.

do $$ begin
  if to_regclass('public.kingdom_settings') is not null then raise exception 'This database is ready already, nothing was changed. For a new setup code run only: select kingdom_private.new_setup_code();'; end if;
end $$;

create extension if not exists pgcrypto with schema extensions;

create schema if not exists kingdom_private;
revoke all on schema kingdom_private from public;

-- ---------------------------------------------------------------- tables

create table public.kingdom_settings (
  owner uuid primary key default auth.uid() references auth.users (id) on delete restrict,
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and length(data::text) < 200000),
  changed timestamptz not null default now()
);
create table public.kingdom_months (
  owner uuid not null default auth.uid() references auth.users (id) on delete restrict,
  key text not null check (key ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  lines jsonb not null default '[]' check (jsonb_typeof(lines) = 'array' and length(lines::text) < 200000),
  changed timestamptz not null default now(),
  primary key (owner, key)
);
create table public.kingdom_entries (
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
-- A counter that goes up with every save. Your other devices listen to it. It holds no amounts.
create table public.kingdom_pulse (
  owner uuid primary key default auth.uid() references auth.users (id) on delete restrict,
  n bigint not null default 0
);

create table kingdom_private.pins (
  owner uuid primary key references auth.users (id) on delete cascade,
  hash text not null,
  bad integer not null default 0,
  until timestamptz not null default '-infinity'
);
-- The logins that gave the right PIN, and until when that counts.
create table kingdom_private.doors (
  session uuid primary key,
  owner uuid not null references auth.users (id) on delete cascade,
  until timestamptz not null
);
create index doors_owner on kingdom_private.doors (owner);
create table kingdom_private.setup (
  one boolean primary key default true check (one),
  hash text not null,
  until timestamptz not null,
  tries integer not null default 0
);

-- ---------------------------------------------------------------- who is asking

create function kingdom_private.session_id() returns uuid
language sql stable set search_path = '' as $$ select nullif(auth.jwt() ->> 'session_id', '')::uuid $$;

create function kingdom_private.is_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from kingdom_private.doors d where d.session = kingdom_private.session_id() and d.owner = auth.uid() and d.until > now())
$$;

-- Every use keeps the door open for six more hours.
create function kingdom_private.need_open() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'SIGNED_OUT'; end if;
  update kingdom_private.doors set until = now() + interval '6 hours' where session = kingdom_private.session_id() and owner = auth.uid() and until > now();
  if not found then raise exception 'LOCKED'; end if;
end $$;

alter table public.kingdom_settings enable row level security;
alter table public.kingdom_months enable row level security;
alter table public.kingdom_entries enable row level security;
alter table public.kingdom_pulse enable row level security;
alter table kingdom_private.pins enable row level security;
alter table kingdom_private.doors enable row level security;
alter table kingdom_private.setup enable row level security;

create policy "own settings, PIN given" on public.kingdom_settings for all to authenticated
  using ((select auth.uid()) = owner and (select kingdom_private.is_open())) with check ((select auth.uid()) = owner and (select kingdom_private.is_open()));
create policy "own months, PIN given" on public.kingdom_months for all to authenticated
  using ((select auth.uid()) = owner and (select kingdom_private.is_open())) with check ((select auth.uid()) = owner and (select kingdom_private.is_open()));
create policy "own entries, PIN given" on public.kingdom_entries for all to authenticated
  using ((select auth.uid()) = owner and (select kingdom_private.is_open())) with check ((select auth.uid()) = owner and (select kingdom_private.is_open()));
create policy "own counter" on public.kingdom_pulse for select to authenticated using ((select auth.uid()) = owner);
create policy "own counter goes up, PIN given" on public.kingdom_pulse for insert to authenticated with check ((select auth.uid()) = owner and (select kingdom_private.is_open()));
create policy "own counter changes, PIN given" on public.kingdom_pulse for update to authenticated
  using ((select auth.uid()) = owner and (select kingdom_private.is_open())) with check ((select auth.uid()) = owner and (select kingdom_private.is_open()));

revoke all on public.kingdom_settings, public.kingdom_months, public.kingdom_entries, public.kingdom_pulse from public, anon, authenticated;
grant select, insert, update, delete on public.kingdom_settings, public.kingdom_months, public.kingdom_entries to authenticated;
grant select, insert, update on public.kingdom_pulse to authenticated;

-- ---------------------------------------------------------------- the PIN

create function kingdom_private.store_pin(pin text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into kingdom_private.pins (owner, hash) values (auth.uid(), extensions.crypt(pin, extensions.gen_salt('bf', 8)))
  on conflict (owner) do update set hash = excluded.hash, bad = 0, until = '-infinity';
end $$;

-- Five wrong tries lock the door for five minutes, and every wrong try after that does too.
create function kingdom_private.try_pin(pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p kingdom_private.pins;
begin
  select * into p from kingdom_private.pins where owner = auth.uid() for update;
  if not found then return '{"ok": false, "create": true}'; end if;
  if p.until > now() then return jsonb_build_object('ok', false, 'wait', ceil(extract(epoch from p.until - now()) / 60)::int); end if;
  if extensions.crypt(coalesce(pin, ''), p.hash) = p.hash then
    update kingdom_private.pins set bad = 0, until = '-infinity' where owner = p.owner;
    return '{"ok": true}';
  end if;
  update kingdom_private.pins set bad = p.bad + 1, until = case when p.bad + 1 >= 5 then now() + interval '5 minutes' else '-infinity'::timestamptz end where owner = p.owner;
  return case when p.bad + 1 >= 5 then '{"ok": false, "wait": 5}'::jsonb else jsonb_build_object('ok', false, 'left', 4 - p.bad) end;
end $$;

create function kingdom_private.open_door() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if kingdom_private.session_id() is null then raise exception 'SIGNED_OUT'; end if;
  delete from kingdom_private.doors where owner = auth.uid() and until < now();
  insert into kingdom_private.doors (session, owner, until) values (kingdom_private.session_id(), auth.uid(), now() + interval '6 hours')
  on conflict (session) do update set owner = excluded.owner, until = excluded.until;
end $$;

-- Did you type your password in the last ten minutes? Only then can a forgotten PIN be replaced.
create function kingdom_private.just_signed_in() returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]' end) m
    where m ->> 'method' = 'password' and (m ->> 'timestamp')::numeric > extract(epoch from now()) - 600)
$$;

create function public.kingdom_door() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'SIGNED_OUT'; end if;
  return jsonb_build_object('pin', exists (select 1 from kingdom_private.pins where owner = auth.uid()), 'fresh', kingdom_private.just_signed_in());
end $$;

create function public.kingdom_unlock(pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if auth.uid() is null then raise exception 'SIGNED_OUT'; end if;
  r := kingdom_private.try_pin(pin);
  if (r ->> 'ok')::boolean then perform kingdom_private.open_door(); end if;
  return r;
end $$;

-- The first PIN, or a new one after "Forgot?", which needs a fresh login with the password.
create function public.kingdom_create_pin(pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'SIGNED_OUT'; end if;
  if coalesce(pin, '') !~ '^[0-9]{4}$' then return '{"ok": false}'; end if;
  if exists (select 1 from kingdom_private.pins where owner = auth.uid()) and not kingdom_private.just_signed_in() then return '{"ok": false, "exists": true}'; end if;
  delete from kingdom_private.doors where owner = auth.uid();
  perform kingdom_private.store_pin(pin);
  perform kingdom_private.open_door();
  return '{"ok": true}';
end $$;

-- A new PIN also locks your other devices.
create function public.kingdom_change_pin(old_pin text, new_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if auth.uid() is null then raise exception 'SIGNED_OUT'; end if;
  r := kingdom_private.try_pin(old_pin);
  if not (r ->> 'ok')::boolean then return r; end if;
  if coalesce(new_pin, '') !~ '^[0-9]{4}$' then return '{"ok": false}'; end if;
  perform kingdom_private.store_pin(new_pin);
  delete from kingdom_private.doors where owner = auth.uid() and session is distinct from kingdom_private.session_id();
  return '{"ok": true}';
end $$;

create function public.kingdom_lock() returns void
language sql security definer set search_path = '' as $$ delete from kingdom_private.doors where session = kingdom_private.session_id() and owner = auth.uid() $$;

-- ---------------------------------------------------------------- reading and saving

create function public.kingdom_load() returns jsonb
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
create function public.kingdom_save(p jsonb) returns jsonb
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
  insert into public.kingdom_pulse as q (owner, n) values (me, 1) on conflict (owner) do update set n = q.n + 1;
  return public.kingdom_load();
end $$;

-- ---------------------------------------------------------------- the only account, and a forgotten password

/*
  Makes a one-time code, good for seven days. It is needed to create the account, and to set a new password later.
  Run it in the SQL editor of your own Supabase project:  select kingdom_private.new_setup_code();
*/
create function kingdom_private.new_setup_code() returns text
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

create function kingdom_private.right_code(code text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from kingdom_private.setup s where s.until > now() and s.tries < 20
    and s.hash = extensions.crypt(upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g')), s.hash))
$$;

-- For api/claim.js only, which runs on the server with the secret key.
-- Supabase refuses an UPDATE or DELETE without WHERE when it comes from the internet.
create function public.kingdom_check_code(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if kingdom_private.right_code(code) then return true; end if;
  update kingdom_private.setup set tries = tries + 1 where one;
  return false;
end $$;
create function public.kingdom_used_code() returns void
language sql security definer set search_path = '' as $$ delete from kingdom_private.setup where one $$;
create function public.kingdom_owner() returns jsonb
language sql stable security definer set search_path = '' as $$ select jsonb_build_object('id', id, 'email', email) from auth.users order by created_at limit 1 $$;

-- Stands in front of every new account, however it is made: only the first one passes, and only with the code.
create function kingdom_private.only_the_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(4021226);
  if exists (select 1 from auth.users) then raise exception 'This app has its owner already'; end if;
  if not kingdom_private.right_code(new.raw_user_meta_data ->> 'setup_code') then raise exception 'The setup code is missing or wrong'; end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'setup_code';
  delete from kingdom_private.setup where one;
  return new;
end $$;
create trigger kingdom_only_the_owner before insert on auth.users for each row execute function kingdom_private.only_the_owner();

-- Vercel calls this every day, so that Supabase does not put a free project to sleep.
create function public.kingdom_awake() returns text
language sql stable security invoker set search_path = '' as $$ select 'awake' $$;

-- ---------------------------------------------------------------- who may call what

revoke all on all functions in schema kingdom_private from public;
revoke all on all tables in schema kingdom_private from public;
revoke all on function public.kingdom_door(), public.kingdom_unlock(text), public.kingdom_create_pin(text), public.kingdom_change_pin(text, text), public.kingdom_lock(),
  public.kingdom_load(), public.kingdom_save(jsonb), public.kingdom_check_code(text), public.kingdom_used_code(), public.kingdom_owner(), public.kingdom_awake() from public, anon, authenticated, service_role;
grant execute on function public.kingdom_door(), public.kingdom_unlock(text), public.kingdom_create_pin(text), public.kingdom_change_pin(text, text), public.kingdom_lock(),
  public.kingdom_load(), public.kingdom_save(jsonb) to authenticated;
grant execute on function public.kingdom_check_code(text), public.kingdom_used_code(), public.kingdom_owner() to service_role;
grant execute on function public.kingdom_awake() to anon;
grant usage on schema kingdom_private to authenticated;
grant execute on function kingdom_private.session_id(), kingdom_private.is_open(), kingdom_private.need_open() to authenticated;

-- Your other devices hear about a save through this counter alone.
alter publication supabase_realtime add table public.kingdom_pulse;

-- ---------------------------------------------------------------- your setup code

select kingdom_private.new_setup_code() as "YOUR SETUP CODE";
