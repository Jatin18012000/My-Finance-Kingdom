-- MY FINANCE KINGDOM: the whole database in one file.
--
-- Paste all of it into the SQL Editor of your own Supabase project and press Run:
--   https://supabase.com/dashboard/project/_/sql/new
-- The first time, the answer at the end is your SETUP CODE. You need it once, to create your login in the app. It is good for seven days.
-- For a new code (when you forgot your password or your PIN) run only this line:  select kingdom_private.new_setup_code();
--
-- A NEWER VERSION OF THE APP? Paste the newest file and press Run again. Your numbers, your login and your PIN stay.
--
-- What stands in front of every amount:
--   1. your login (Supabase Auth). Only one account can ever exist, see kingdom_private.only_the_owner(). It counts only when it was made
--      with the password, and from the moment it ends nothing is given out any more. Seven days without use end it.
--   2. your other device. A new one has to be allowed on a device you already use, or with a setup code. And once you have set up an
--      authenticator app, a login needs its code too.
--   3. your PIN or password of the app. It is checked here and not on the device. Wrong ones cost more time each time, ten in a row throw the device out.
--   4. row level security: the rows can be reached only from inside the functions below, and only your own.
--
-- Deleting a month or replacing everything asks for the PIN again. A copy of every day is kept here, and a diary of who came in and what changed.
-- What is worth a message goes to your phone, see api/alarm.js.
--
-- The app never touches the tables directly in more than one step. It calls kingdom_load() and kingdom_save(),
-- and one save is one transaction: it happens completely or not at all.

create extension if not exists pgcrypto with schema extensions;
do $$ begin create extension if not exists pg_net with schema extensions; exception when others then raise notice 'no pg_net here: messages to the phone stay off'; end $$;

-- Logins that are open when the list of devices comes for the first time stay in, see the end of this file.
do $$ begin perform set_config('kingdom.old_logins', case when to_regclass('kingdom_private.devices') is null then 'stay' else '' end, false); end $$;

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
alter table kingdom_private.doors add column if not exists sure timestamptz not null default '-infinity'; -- until when something big is allowed
alter table kingdom_private.doors drop constraint if exists doors_login;
alter table kingdom_private.doors add constraint doors_login foreign key (session) references auth.sessions (id) on delete cascade;
create table if not exists kingdom_private.setup (
  one boolean primary key default true check (one),
  hash text not null,
  until timestamptz not null,
  tries integer not null default 0
);
-- A setup code set a new password a moment ago: the next login needs no other device, and may choose a new PIN.
create table if not exists kingdom_private.pass (
  one boolean primary key default true check (one),
  until timestamptz not null
);

create table if not exists kingdom_private.devices (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade,
  session uuid unique references auth.sessions (id) on delete set null, -- its login. When that ends, the device is known but no longer in
  key_hash text, -- of a secret that only this browser keeps, so that it is known when it signs in again
  name text not null default '',
  ip text not null default '',
  number smallint not null default 0, -- it stands on the new device and is typed on the old one
  wrong smallint not null default 0,
  told boolean not null default false,
  asked timestamptz not null default now(),
  allowed timestamptz,
  wants_pin timestamptz, -- it forgot the PIN and asks another device
  may_pin timestamptz not null default '-infinity', -- until then it may choose a new one
  seen timestamptz not null default now(), -- the last time the PIN was right
  unique (owner, key_hash)
);

create table if not exists kingdom_private.diary (
  id bigint generated always as identity primary key,
  owner uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default clock_timestamp(),
  what text not null,
  device text not null default '',
  about text not null default '',
  n integer not null default 1,
  loud boolean not null default false,  -- worth a message
  sent boolean not null default false,
  seen boolean not null default true
);
create index if not exists diary_owner on kingdom_private.diary (owner, id desc);

create table if not exists kingdom_private.copies (
  owner uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default clock_timestamp(),
  day date not null,
  why text not null check (why in ('day', 'before')), -- how the day began, or how it was before something big
  data jsonb not null,
  primary key (owner, at)
);
create unique index if not exists copies_day on kingdom_private.copies (owner, day) where why = 'day';

-- Where messages go: only to the message services of Apple, Google, Mozilla and Microsoft.
create table if not exists kingdom_private.phones (
  endpoint text primary key check (length(endpoint) < 700 and endpoint ~ '^https://(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)/'),
  owner uuid not null references auth.users (id) on delete cascade,
  device uuid not null references kingdom_private.devices (id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,40}$'),
  made timestamptz not null default now()
);
create index if not exists phones_device on kingdom_private.phones (device);
create index if not exists phones_owner on kingdom_private.phones (owner);
create table if not exists kingdom_private.post_keys (one boolean primary key default true check (one), public text not null, private text not null);
-- The address of your app, so that the database can ring there. api/alarm.js writes it down when you turn messages on.
create table if not exists kingdom_private.place (one boolean primary key default true check (one), url text not null check (url ~ '^https://[a-z0-9.-]+$'));

-- ---------------------------------------------------------------- who is asking

create or replace function kingdom_private.session_id() returns uuid
language sql stable set search_path = '' as $$ select nullif(auth.jwt() ->> 'session_id', '')::uuid $$;

-- Only a login made with the password counts, and only until it ends. A link in an e-mail is not enough.
create or replace function kingdom_private.signed_in() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.sessions s where s.id = kingdom_private.session_id() and s.user_id = auth.uid())
    and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]' end) m where m ->> 'method' = 'password')
$$;

-- An authenticator app is set up, and this login has not given its code.
create or replace function kingdom_private.owes_code(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.sessions a join auth.mfa_factors f on f.user_id = a.user_id and f.status::text = 'verified' where a.id = s and a.aal::text is distinct from 'aal2')
$$;

-- This login belongs to a device that you have allowed.
create or replace function kingdom_private.is_known() returns boolean
language sql stable security definer set search_path = '' as $$
  select kingdom_private.signed_in() and exists (select 1 from kingdom_private.devices d where d.session = kingdom_private.session_id() and d.owner = auth.uid() and d.allowed is not null and d.seen > now() - interval '7 days')
    and not kingdom_private.owes_code(kingdom_private.session_id())
$$;

-- The rows can be reached only from inside the functions of the app, with an open door. The flag lives for one request and cannot be set from outside.
create or replace function kingdom_private.is_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(current_setting('kingdom.inside', true), '') = 'yes' and kingdom_private.is_known()
    and exists (select 1 from kingdom_private.doors d where d.session = kingdom_private.session_id() and d.owner = auth.uid() and d.until > now())
$$;

-- Every use keeps the door open for one more hour.
create or replace function kingdom_private.need_open() returns void
language plpgsql security definer set search_path = '' as $$
declare open_until timestamptz;
begin
  if auth.uid() is null or not kingdom_private.is_known() then raise exception 'SIGNED_OUT'; end if;
  select d.until into open_until from kingdom_private.doors d where d.session = kingdom_private.session_id() and d.owner = auth.uid();
  if open_until is null or open_until <= now() then raise exception 'LOCKED'; end if;
  -- written down once in a while only: two notes in one save could collide with a device that is thrown out at that very moment
  if open_until < now() + interval '58 minutes' then update kingdom_private.doors set until = now() + interval '1 hour' where session = kingdom_private.session_id(); end if;
  update kingdom_private.devices set seen = now() where session = kingdom_private.session_id() and seen < now() - interval '1 minute';
  perform set_config('kingdom.inside', 'yes', true);
end $$;

-- For what is big: the PIN was typed again within the last three minutes.
create or replace function kingdom_private.need_sure() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform kingdom_private.need_open();
  if not exists (select 1 from kingdom_private.doors where session = kingdom_private.session_id() and sure > now()) then raise exception 'SURE'; end if;
end $$;

alter table public.kingdom_settings enable row level security;
alter table public.kingdom_months enable row level security;
alter table public.kingdom_entries enable row level security;
alter table public.kingdom_pulse enable row level security;
alter table kingdom_private.pins enable row level security;
alter table kingdom_private.doors enable row level security;
alter table kingdom_private.setup enable row level security;
alter table kingdom_private.pass enable row level security;
alter table kingdom_private.devices enable row level security;
alter table kingdom_private.diary enable row level security;
alter table kingdom_private.copies enable row level security;
alter table kingdom_private.phones enable row level security;
alter table kingdom_private.post_keys enable row level security;
alter table kingdom_private.place enable row level security;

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
drop policy if exists "own counter, on a device you allowed" on public.kingdom_pulse;
create policy "own counter, on a device you allowed" on public.kingdom_pulse for select to authenticated using ((select auth.uid()) = owner and (select kingdom_private.is_known()));
drop policy if exists "own counter goes up, PIN given" on public.kingdom_pulse;
create policy "own counter goes up, PIN given" on public.kingdom_pulse for insert to authenticated with check ((select auth.uid()) = owner and (select kingdom_private.is_open()));
drop policy if exists "own counter changes, PIN given" on public.kingdom_pulse;
create policy "own counter changes, PIN given" on public.kingdom_pulse for update to authenticated
  using ((select auth.uid()) = owner and (select kingdom_private.is_open())) with check ((select auth.uid()) = owner and (select kingdom_private.is_open()));

revoke all on public.kingdom_settings, public.kingdom_months, public.kingdom_entries, public.kingdom_pulse from public, anon, authenticated;
grant select, insert, update, delete on public.kingdom_settings, public.kingdom_months, public.kingdom_entries to authenticated;
grant select, insert, update on public.kingdom_pulse to authenticated;

-- ---------------------------------------------------------------- small helpers

create or replace function kingdom_private.two_digits() returns smallint
language sql volatile set search_path = '' as $$ select (10 + get_byte(extensions.gen_random_bytes(1), 0) % 90)::smallint $$;

create or replace function kingdom_private.header(name text) returns text
language sql stable set search_path = '' as $$ select nullif(current_setting('request.headers', true), '')::jsonb ->> name $$;

create or replace function kingdom_private.name_of(agent text, hint text default '') returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(concat_ws(', ',
    case when agent ~ 'iPhone' then 'iPhone' when agent ~ 'iPad' or (agent ~ 'Macintosh' and hint = 'iPad') then 'iPad' when agent ~ 'Android' then 'Android'
      when agent ~ 'Macintosh' then 'Mac' when agent ~ 'Windows' then 'Windows' when agent ~ 'CrOS' then 'Chromebook' when agent ~ 'Linux' then 'Linux' end,
    case when agent ~ 'Edg' then 'Edge' when agent ~ 'OPR/' then 'Opera' when agent ~ 'SamsungBrowser' then 'Samsung Internet' when agent ~ 'Firefox|FxiOS' then 'Firefox'
      when agent ~ 'Chrome|CriOS' then 'Chrome' when agent ~ 'Safari/' then 'Safari' when agent ~ 'iPhone|iPad|Macintosh' then 'app' end), ''), 'Unknown device')
$$;

-- Rings at api/alarm.js of your own app, which sends the messages. A message that cannot be sent never stops anything.
create or replace function kingdom_private.ring() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from kingdom_private.phones) and exists (select 1 from kingdom_private.place) then
    perform net.http_post(url := (select p.url from kingdom_private.place p) || '/api/alarm', body := '{}'::jsonb);
  end if;
exception when others then null;
end $$;

-- One line in the diary. The same quiet thing again within half an hour stays one line.
create or replace function kingdom_private.note(me uuid, word text, dev text default null, is_loud boolean default false, more text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare who text := coalesce(dev, (select d.name from kingdom_private.devices d where d.session = kingdom_private.session_id()), '');
begin
  if not is_loud then
    update kingdom_private.diary set n = n + 1, at = clock_timestamp() where id = (
      select x.id from kingdom_private.diary x where x.owner = me and x.what = word and x.device = who and x.about = left(more, 80) and not x.loud and x.at > now() - interval '30 minutes' order by x.id desc limit 1);
    if found then return; end if;
  end if;
  insert into kingdom_private.diary (owner, what, device, about, loud, seen) values (me, word, who, left(more, 80), is_loud, not is_loud);
  if is_loud then perform kingdom_private.ring(); end if;
end $$;

-- Your open devices look again, see "listen" in store.js.
create or replace function kingdom_private.knock(me uuid) returns void
language sql security definer set search_path = '' as $$ insert into public.kingdom_pulse as q (owner, n) values (me, 1) on conflict (owner) do update set n = q.n + 1 $$;

-- The device is forgotten and its login ends, with its door.
create or replace function kingdom_private.throw_out(dev uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s uuid;
begin
  delete from kingdom_private.devices where id = dev returning session into s;
  delete from auth.sessions where id = s;
end $$;

-- Ends what nobody uses: seven days without the PIN, or a request that nobody answered within half an hour.
create or replace function kingdom_private.sweep(me uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.sessions s using kingdom_private.devices d where d.session = s.id and d.owner = me
    and ((d.allowed is not null and d.seen < now() - interval '7 days') or (d.allowed is null and d.asked < now() - interval '30 minutes'));
  delete from auth.sessions s where s.user_id = me and s.created_at < now() - interval '30 minutes' and not exists (select 1 from kingdom_private.devices d where d.session = s.id);
  delete from kingdom_private.devices d where d.owner = me and d.session is null and (d.allowed is null or d.seen < now() - interval '90 days');
  update kingdom_private.devices set wants_pin = null where owner = me and wants_pin < now() - interval '30 minutes';
  delete from kingdom_private.diary where owner = me and at < now() - interval '90 days';
end $$;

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

-- Five wrong tries: 5 minutes. The sixth: half an hour. Every one after that: two hours. The tenth in a row throws the device out.
create or replace function kingdom_private.try_pin(pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p kingdom_private.pins; b integer; rest interval;
begin
  select * into p from kingdom_private.pins where owner = auth.uid() for update;
  if not found then return '{"ok": false, "create": true}'; end if;
  if p.until > now() then return jsonb_build_object('ok', false, 'wait', ceil(extract(epoch from p.until - now()) / 60)::int); end if;
  if extensions.crypt(left(coalesce(pin, ''), 72), p.hash) = p.hash then
    update kingdom_private.pins set bad = 0, until = '-infinity' where owner = p.owner;
    return '{"ok": true}';
  end if;
  b := p.bad + 1;
  rest := case when b < 5 then null when b = 5 then interval '5 minutes' when b = 6 then interval '30 minutes' else interval '2 hours' end;
  update kingdom_private.pins set bad = b, until = coalesce(now() + rest, '-infinity') where owner = p.owner;
  if b >= 10 then
    perform kingdom_private.note(p.owner, 'ten', null, true);
    perform kingdom_private.throw_out((select d.id from kingdom_private.devices d where d.session = kingdom_private.session_id()));
    return '{"ok": false, "out": true}';
  end if;
  perform kingdom_private.note(p.owner, case when b = 5 then 'five' else 'wrong' end, null, b = 5);
  return case when rest is null then jsonb_build_object('ok', false, 'left', 5 - b) else jsonb_build_object('ok', false, 'wait', ceil(extract(epoch from rest) / 60)::int) end;
end $$;

create or replace function kingdom_private.open_door() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not kingdom_private.is_known() then raise exception 'SIGNED_OUT'; end if;
  delete from kingdom_private.doors where owner = auth.uid() and until < now();
  insert into kingdom_private.doors (session, owner, until) values (kingdom_private.session_id(), auth.uid(), now() + interval '1 hour')
  on conflict (session) do update set owner = excluded.owner, until = excluded.until, sure = '-infinity';
  update kingdom_private.devices set seen = now(), wants_pin = null, may_pin = '-infinity' where session = kingdom_private.session_id();
end $$;

create or replace function kingdom_private.give_pass() returns void
language sql security definer set search_path = '' as $$ insert into kingdom_private.pass as p (one, until) values (true, now() + interval '10 minutes') on conflict (one) do update set until = excluded.until $$;

/*
  The first thing the page asks after the login. It says what this login still needs:
    ok       the device is allowed, the PIN is all that is missing
    code     the code of the authenticator app comes first
    number   the device waits until you type this number on another one
    may      it may choose a new PIN now
    kind     what opens it: 4 digits, 6 digits, or a password ('word')
    out      the login has ended
  key: the secret of this browser. hint: "iPad", because an iPad says it is a Mac.
*/
drop function if exists public.kingdom_door(); -- from an older version, without what this device says about itself
create or replace function public.kingdom_door(key text default '', hint text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); s uuid := kingdom_private.session_id(); d kingdom_private.devices; k kingdom_private.devices; p kingdom_private.pins;
  h text := case when key ~ '^[0-9a-f]{64}$' then encode(sha256(convert_to(key, 'UTF8')), 'hex') end; agent text := kingdom_private.header('user-agent'); code boolean; free boolean := false;
begin
  if me is null or s is null then raise exception 'SIGNED_OUT'; end if;
  perform kingdom_private.sweep(me);
  if not kingdom_private.signed_in() then return '{"out": true, "ok": false, "pin": true}'; end if;
  code := kingdom_private.owes_code(s);
  insert into kingdom_private.devices (owner, session, number) values (me, s, kingdom_private.two_digits()) on conflict (session) do nothing;
  update kingdom_private.devices set name = case when agent is null then name else kingdom_private.name_of(agent, hint) end,
    ip = coalesce(left(split_part(kingdom_private.header('x-forwarded-for'), ',', 1), 45), ip) where session = s returning * into d;
  if d.allowed is null then
    select * into k from kingdom_private.devices where owner = me and key_hash = h and allowed is not null for update;
    if found then -- a device of yours signs in again
      if not code then
        delete from kingdom_private.devices where id = d.id;
        delete from auth.sessions where id = k.session;
        update kingdom_private.devices set session = s, name = d.name, ip = d.ip, seen = now() where id = k.id returning * into d;
        perform kingdom_private.note(me, 'again', d.name);
      end if;
    else
      delete from kingdom_private.devices where owner = me and key_hash = h and id <> d.id; -- the same browser asked before
      update kingdom_private.devices set key_hash = h where id = d.id returning * into d;
      if not code then delete from kingdom_private.pass where one and until > now(); free := found; end if; -- the one-time code was used a moment ago
      if free then
        update kingdom_private.devices set allowed = now(), seen = now(), may_pin = now() + interval '10 minutes' where id = d.id returning * into d;
        perform kingdom_private.note(me, 'allowed', d.name);
      elsif not d.told then
        update kingdom_private.devices set told = true where id = d.id;
        perform kingdom_private.note(me, 'asked', d.name, true); perform kingdom_private.knock(me);
      end if;
    end if;
  elsif d.key_hash is null and h is not null and not exists (select 1 from kingdom_private.devices where owner = me and key_hash = h) then
    update kingdom_private.devices set key_hash = h where id = d.id;
  end if;
  select * into p from kingdom_private.pins where owner = me;
  return jsonb_build_object('pin', p.owner is not null, 'kind', coalesce(p.kind, '6'), 'ok', d.allowed is not null and not code, 'code', code,
    'number', case when d.allowed is null or d.wants_pin is not null then d.number end, 'may', d.allowed is not null and not code and (p.owner is null or d.may_pin > now()),
    'wait', case when p.until > now() then ceil(extract(epoch from p.until - now()) / 60)::int else 0 end);
end $$;

create or replace function public.kingdom_unlock(pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if auth.uid() is null then raise exception 'SIGNED_OUT'; end if;
  if not kingdom_private.is_known() then return '{"ok": false, "new": true}'; end if;
  r := kingdom_private.try_pin(pin);
  if (r ->> 'ok')::boolean then
    perform kingdom_private.open_door(); perform kingdom_private.note(auth.uid(), 'opened');
  end if;
  return r;
end $$;

-- The PIN again, for something big.
create or replace function public.kingdom_sure(pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform kingdom_private.need_open();
  r := kingdom_private.try_pin(pin);
  if (r ->> 'ok')::boolean then update kingdom_private.doors set sure = now() + interval '3 minutes' where session = kingdom_private.session_id(); end if;
  return r;
end $$;

-- The first PIN, or a new one when another device or a setup code allowed it. Your password alone cannot replace a PIN.
create or replace function public.kingdom_create_pin(pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'SIGNED_OUT'; end if;
  if not kingdom_private.is_known() then return '{"ok": false, "new": true}'; end if;
  perform pg_catalog.pg_advisory_xact_lock(4021227); -- one after the other, so one permission gives exactly one new PIN
  if exists (select 1 from kingdom_private.pins where owner = auth.uid()) and not exists (select 1 from kingdom_private.devices where session = kingdom_private.session_id() and may_pin > now()) then return '{"ok": false, "exists": true}'; end if;
  if kingdom_private.kind_of(pin) is null then return '{"ok": false, "weak": true}'; end if;
  delete from kingdom_private.doors where owner = auth.uid();
  perform kingdom_private.store_pin(pin); perform kingdom_private.open_door(); perform kingdom_private.note(auth.uid(), 'pin');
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
  if kingdom_private.kind_of(new_pin) is null or new_pin = old_pin then return '{"ok": false, "weak": true}'; end if;
  perform kingdom_private.store_pin(new_pin); perform kingdom_private.note(auth.uid(), 'pin');
  delete from kingdom_private.doors where owner = auth.uid() and session is distinct from kingdom_private.session_id();
  return '{"ok": true}';
end $$;

create or replace function public.kingdom_lock() returns void
language sql security definer set search_path = '' as $$ delete from kingdom_private.doors where session = kingdom_private.session_id() and owner = auth.uid() $$;

-- ---------------------------------------------------------------- new devices, and a forgotten PIN

-- The PIN is forgotten: an open device of yours can allow a new one.
create or replace function public.kingdom_ask_pin() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x smallint := kingdom_private.two_digits();
begin
  if not kingdom_private.is_known() then return '{"ok": false, "new": true}'; end if;
  update kingdom_private.devices set wants_pin = now(), number = x, wrong = 0 where session = kingdom_private.session_id() and wants_pin is null;
  if found then perform kingdom_private.note(auth.uid(), 'forgot', null, true); perform kingdom_private.knock(auth.uid()); end if;
  return jsonb_build_object('ok', true, 'number', (select number from kingdom_private.devices where session = kingdom_private.session_id()));
end $$;

-- The question was answered, so its message is no news any more.
create or replace function kingdom_private.answered(me uuid, dev text) returns void
language sql security definer set search_path = '' as $$ update kingdom_private.diary set seen = true where owner = me and device = dev and what in ('asked', 'forgot') and not seen $$;

-- On an open device, with the PIN typed again: the number must be the one that stands on the other device. Three wrong ones end the request.
create or replace function public.kingdom_allow(device uuid, number integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); d kingdom_private.devices; nr integer := number;
begin
  perform kingdom_private.need_sure();
  select * into d from kingdom_private.devices x where x.id = device and x.owner = me and x.session is not null and (x.allowed is null or x.wants_pin is not null) and x.session <> kingdom_private.session_id() for update;
  if not found then return '{"ok": false, "gone": true}'; end if;
  if kingdom_private.owes_code(d.session) then return '{"ok": false, "code": true}'; end if;
  if d.number is distinct from nr then
    if d.wrong >= 2 then
      if d.allowed is null then perform kingdom_private.throw_out(d.id); else update kingdom_private.devices x set wants_pin = null where x.id = d.id; end if;
      perform kingdom_private.note(me, 'refused', d.name); perform kingdom_private.answered(me, d.name); return '{"ok": false, "gone": true}';
    end if;
    update kingdom_private.devices x set wrong = x.wrong + 1 where x.id = d.id;
    return jsonb_build_object('ok', false, 'left', 2 - d.wrong);
  end if;
  if d.allowed is null then update kingdom_private.devices x set allowed = now(), seen = now(), told = true where x.id = d.id; perform kingdom_private.note(me, 'allowed', d.name);
  else update kingdom_private.devices x set wants_pin = null, may_pin = now() + interval '10 minutes', seen = now() where x.id = d.id; perform kingdom_private.note(me, 'newpin', d.name); end if;
  perform kingdom_private.answered(me, d.name);
  return '{"ok": true}';
end $$;

-- "That is not me": needs no PIN, because it only closes something.
create or replace function public.kingdom_refuse(device uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d kingdom_private.devices;
begin
  perform kingdom_private.need_open();
  select * into d from kingdom_private.devices x where x.id = device and x.owner = auth.uid();
  if d.id is null then return '{"ok": true}'; end if;
  if d.allowed is null then perform kingdom_private.throw_out(d.id); else update kingdom_private.devices x set wants_pin = null where x.id = d.id; end if;
  perform kingdom_private.note(auth.uid(), 'refused', d.name); perform kingdom_private.answered(auth.uid(), d.name);
  return '{"ok": true}';
end $$;

-- Throws one device out, or with null all others. It has to be allowed again before it comes back.
create or replace function public.kingdom_throw_out(device uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  perform kingdom_private.need_sure();
  for r in select d.id, d.name from kingdom_private.devices d where d.owner = auth.uid() and d.session is distinct from kingdom_private.session_id() and (device is null or d.id = device) loop
    perform kingdom_private.throw_out(r.id); perform kingdom_private.note(auth.uid(), 'out', r.name);
  end loop;
  if device is null then delete from auth.sessions where user_id = auth.uid() and id <> kingdom_private.session_id(); end if;
  return '{"ok": true}';
end $$;

-- ---------------------------------------------------------------- copies, reading and saving

-- How the day began, or how it was before something big. The app can bring one back, but not change or delete one. Invented sample entries need none.
create or replace function kingdom_private.keep_copy(reason text, today date) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if reason = 'day' and exists (select 1 from kingdom_private.copies c where c.owner = me and c.day = today and c.why = 'day') then return; end if;
  if not kingdom_private.has_own() then return; end if;
  insert into kingdom_private.copies (owner, day, why, data) values (me, today, reason, jsonb_build_object(
    'settings', coalesce((select data from public.kingdom_settings where owner = me), '{}'),
    'months', coalesce((select jsonb_object_agg(key, lines) from public.kingdom_months where owner = me), '{}'),
    'entries', coalesce((select jsonb_agg(to_jsonb(e) - 'owner' order by e.d, e.added, e.id) from public.kingdom_entries e where e.owner = me), '[]')));
  delete from kingdom_private.copies where owner = me and at in (select c.at from kingdom_private.copies c where c.owner = me and c.why = reason order by c.at desc offset case when reason = 'day' then 30 else 10 end);
end $$;

-- Is there anything of your own? The invented sample entries do not count.
create or replace function kingdom_private.has_own() returns boolean
language sql stable security definer set search_path = '' as $$
  select (exists (select 1 from public.kingdom_months where owner = auth.uid()) or exists (select 1 from public.kingdom_entries where owner = auth.uid()))
    and not exists (select 1 from public.kingdom_settings where owner = auth.uid() and data ->> 'sample' = 'true')
$$;

-- For the page: who wants to come in, what happened, and which protection is missing. No amounts.
create or replace function kingdom_private.short_safety() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'asking', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'ip', ip, 'at', coalesce(wants_pin, asked), 'pin', wants_pin is not null, 'code', kingdom_private.owes_code(session)) order by asked) from kingdom_private.devices
      where owner = auth.uid() and session is not null and session <> kingdom_private.session_id() and ((allowed is null and asked > now() - interval '30 minutes') or wants_pin is not null)), '[]'),
    'news', coalesce((select jsonb_agg(jsonb_build_object('what', what, 'device', device, 'at', at) order by id) from (select * from kingdom_private.diary where owner = auth.uid() and loud and not seen order by id desc limit 10) x), '[]'),
    'app', exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status::text = 'verified'),
    'phone', exists (select 1 from kingdom_private.phones where owner = auth.uid()))
$$;

create or replace function public.kingdom_load() returns jsonb
language plpgsql security invoker set search_path = '' as $$
begin
  perform kingdom_private.need_open();
  return jsonb_build_object(
    'made', floor(extract(epoch from clock_timestamp()) * 1000),
    'pulse', coalesce((select n from public.kingdom_pulse where owner = auth.uid()), 0),
    'safety', kingdom_private.short_safety(),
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
    today    the day where you are, for the copy of the day
  Throwing away numbers of your own, or a month, needs the PIN again: SURE.
*/
create or replace function public.kingdom_save(p jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare me uuid := auth.uid(); r record; clean boolean := coalesce((p ->> 'clean')::boolean, false); lost text; big boolean; own boolean; day date;
begin
  perform kingdom_private.need_open();
  lost := (select string_agg(m.key, ', ') from jsonb_each(case when jsonb_typeof(p -> 'months') = 'object' then p -> 'months' else '{}' end) m where jsonb_typeof(m.value) = 'null');
  own := kingdom_private.has_own(); big := (clean and own) or lost is not null;
  day := least(greatest(coalesce((p ->> 'today')::date, (now() at time zone 'Asia/Kolkata')::date), (now() at time zone 'UTC')::date - 1), (now() at time zone 'UTC')::date + 1); -- the day where you are
  if big then perform kingdom_private.need_sure(); end if; -- deleting a month or replacing everything asks for the PIN again
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text, 0)); -- two devices that save at the same moment take turns
  perform kingdom_private.keep_copy('day', day); if big then perform kingdom_private.keep_copy('before', day); end if;
  if clean then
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
  -- fifty amounts a day for a year, and fifty years of months: more than that is not a budget but an attack on the free space
  if (select count(*) from public.kingdom_entries where owner = me) > 20000 or (select count(*) from public.kingdom_months where owner = me) > 600 then raise exception 'TOO_MANY'; end if;
  perform kingdom_private.note_save(case when clean and own then 'replaced' when lost is not null then 'month' else 'saved' end, coalesce(lost, ''));
  insert into public.kingdom_pulse as q (owner, n) values (me, 1) on conflict (owner) do update set n = q.n + 1;
  return public.kingdom_load();
end $$;

-- What kingdom_save may write into the diary: only about its own login, and only these words.
create or replace function kingdom_private.note_save(word text, about text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if word in ('replaced', 'month', 'saved') then perform kingdom_private.note(auth.uid(), word, null, false, about); end if;
end $$;

-- ---------------------------------------------------------------- the page "Safety"

create or replace function public.kingdom_safety() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); here uuid := kingdom_private.session_id();
begin
  perform kingdom_private.need_open();
  return kingdom_private.short_safety() || jsonb_build_object(
    'devices', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'ip', ip, 'since', allowed, 'seen', seen, 'here', coalesce(session = here, false), 'in', session is not null) order by coalesce(session = here, false) desc, session is not null desc, seen desc) from kingdom_private.devices where owner = me and allowed is not null), '[]'),
    'diary', coalesce((select jsonb_agg(jsonb_build_object('at', at, 'what', what, 'device', device, 'about', about, 'n', n) order by id desc) from (select * from kingdom_private.diary where owner = me order by id desc limit 100) x), '[]'),
    'copies', coalesce((select jsonb_agg(jsonb_build_object('at', at, 'day', day, 'why', why, 'months', (select count(*) from jsonb_object_keys(data -> 'months')), 'entries', jsonb_array_length(data -> 'entries')) order by at desc) from kingdom_private.copies where owner = me), '[]'),
    'phone_here', exists (select 1 from kingdom_private.phones p join kingdom_private.devices d on d.id = p.device where d.session = here));
end $$;

create or replace function public.kingdom_seen() returns void
language plpgsql security definer set search_path = '' as $$
begin perform kingdom_private.need_open(); update kingdom_private.diary set seen = true where owner = auth.uid() and not seen; end $$;

-- Goes back to a copy. What is there now is kept too, so this can be undone.
create or replace function public.kingdom_bring_back(copy timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x jsonb;
begin
  perform kingdom_private.need_sure();
  select c.data into x from kingdom_private.copies c where c.owner = auth.uid() and c.at = copy;
  if x is null then raise exception 'NO_COPY'; end if;
  return public.kingdom_save(x || '{"clean": true}');
end $$;

create or replace function public.kingdom_phone(url text, key text, secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare dev uuid; me uuid := auth.uid();
begin
  perform kingdom_private.need_open();
  select d.id into dev from kingdom_private.devices d where d.session = kingdom_private.session_id();
  delete from kingdom_private.phones p where p.device = dev;
  insert into kingdom_private.phones (endpoint, owner, device, p256dh, auth) values (url, me, dev, key, secret)
  on conflict on constraint phones_pkey do update set owner = excluded.owner, device = excluded.device, p256dh = excluded.p256dh, auth = excluded.auth;
  return '{"ok": true}';
end $$;
create or replace function public.kingdom_phone_off() returns void
language plpgsql security definer set search_path = '' as $$
begin perform kingdom_private.need_open(); delete from kingdom_private.phones where device = (select d.id from kingdom_private.devices d where d.session = kingdom_private.session_id()); end $$;

-- ---------------------------------------------------------------- for api/alarm.js only, which runs on the server with the secret key

-- What has to be sent now. Whoever fetches it has it, so nothing is sent twice.
create or replace function public.kingdom_post() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare list jsonb;
begin
  with due as (update kingdom_private.diary set sent = true where id in (select id from kingdom_private.diary where loud and not sent and at > now() - interval '1 hour' order by id desc limit 5 for update skip locked) returning id, what, device)
    select jsonb_agg(jsonb_build_object('what', what, 'device', device) order by id) into list from due;
  return jsonb_build_object('letters', coalesce(list, '[]'), 'keys', (select jsonb_build_object('public', public, 'private', private) from kingdom_private.post_keys),
    'phones', coalesce((select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)) from kingdom_private.phones), '[]'));
end $$;
-- The two keys of the sender. The function makes them once, here they stay. Answers with the public one.
create or replace function public.kingdom_post_key(public_key text default null, private_key text default null) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if public_key ~ '^[A-Za-z0-9_-]{87}$' and private_key is not null then insert into kingdom_private.post_keys (public, private) values (public_key, private_key) on conflict (one) do nothing; end if;
  return (select k.public from kingdom_private.post_keys k);
end $$;
create or replace function public.kingdom_phone_gone(phone text) returns void
language sql security definer set search_path = '' as $$ delete from kingdom_private.phones where endpoint = phone $$;
-- Where the database has to ring.
create or replace function public.kingdom_place(url text) returns void
language sql security definer set search_path = '' as $$ insert into kingdom_private.place as p (one, url) values (true, url) on conflict (one) do update set url = excluded.url $$;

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
-- A new password was set with the code: every login ends at once, and the next one needs no other device.
create or replace function public.kingdom_used_code() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select u.id from auth.users u order by u.created_at limit 1);
begin
  delete from kingdom_private.setup where one;
  delete from auth.sessions where user_id = me;
  perform kingdom_private.give_pass();
end $$;
create or replace function public.kingdom_owner() returns jsonb
language sql stable security definer set search_path = '' as $$ select jsonb_build_object('id', id, 'email', email) from auth.users order by created_at limit 1 $$;

-- The code in place of another device: for a new device when no other is at hand, and for a forgotten PIN. It works once.
create or replace function public.kingdom_use_code(code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d kingdom_private.devices;
begin
  if auth.uid() is null then raise exception 'SIGNED_OUT'; end if;
  select * into d from kingdom_private.devices x where x.session = kingdom_private.session_id() and x.owner = auth.uid() for update;
  if d.id is null then return '{"ok": false, "out": true}'; end if;
  if not kingdom_private.right_code(code) then update kingdom_private.setup set tries = tries + 1 where one; return '{"ok": false}'; end if;
  delete from kingdom_private.setup where one;
  update kingdom_private.devices x set allowed = coalesce(x.allowed, now()), seen = now(), wants_pin = null, may_pin = now() + interval '10 minutes' where x.id = d.id;
  update kingdom_private.pins set bad = 0, until = '-infinity' where owner = auth.uid();
  perform kingdom_private.note(auth.uid(), 'code', d.name, true);
  return '{"ok": true}';
end $$;

-- Stands in front of every new account, however it is made: only the first one passes, and only with the code.
create or replace function kingdom_private.only_the_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(4021226);
  if exists (select 1 from auth.users) then raise exception 'This app has its owner already'; end if;
  if not kingdom_private.right_code(new.raw_user_meta_data ->> 'setup_code') then raise exception 'The setup code is missing or wrong'; end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'setup_code';
  delete from kingdom_private.setup where one;
  perform kingdom_private.give_pass();
  return new;
end $$;
create or replace trigger kingdom_only_the_owner before insert on auth.users for each row execute function kingdom_private.only_the_owner();

-- Vercel calls this every day, so that Supabase does not put a free project to sleep.
create or replace function public.kingdom_awake() returns text
language sql stable security invoker set search_path = '' as $$ select 'awake' $$;

-- ---------------------------------------------------------------- what happens to the login itself

-- A changed password is always a message, whatever way it was changed, also by a link in an e-mail.
create or replace function kingdom_private.new_password() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform kingdom_private.note(new.id, 'password', '', true); return new;
exception when others then return new;
end $$;
create or replace trigger kingdom_new_password after update of encrypted_password on auth.users for each row when (old.encrypted_password is distinct from new.encrypted_password) execute function kingdom_private.new_password();

-- Somebody set up a second key or took it away. A thief would do either, so both ring.
create or replace function kingdom_private.new_key() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status::text = 'verified' then perform kingdom_private.note(old.user_id, 'appoff', '', true); end if;
  elsif new.status::text = 'verified' and old.status::text <> 'verified' then perform kingdom_private.note(new.user_id, 'app', '', true);
  end if;
  return null;
exception when others then return null;
end $$;
create or replace trigger kingdom_new_key after update of status or delete on auth.mfa_factors for each row execute function kingdom_private.new_key();

-- Every login is seen, also one that never opens the page.
create or replace function kingdom_private.new_login() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into kingdom_private.devices (owner, session, name, ip, number) values (new.user_id, new.id, kingdom_private.name_of(coalesce(new.user_agent, '')), coalesce(host(new.ip), ''), kingdom_private.two_digits()) on conflict (session) do nothing;
  return new;
exception when others then return new; -- this list never stops a login
end $$;
create or replace trigger kingdom_new_login after insert on auth.sessions for each row execute function kingdom_private.new_login();

-- The devices that are signed in when this list comes for the first time stay in. They get the seven days from their last use.
insert into kingdom_private.devices (owner, session, name, ip, number, told, asked, allowed, seen)
  select s.user_id, s.id, kingdom_private.name_of(coalesce(s.user_agent, '')), coalesce(host(s.ip), ''), kingdom_private.two_digits(), true, s.created_at, now(), coalesce(s.refreshed_at at time zone 'UTC', s.created_at)
  from auth.sessions s where current_setting('kingdom.old_logins', true) = 'stay' on conflict (session) do nothing;

-- ---------------------------------------------------------------- who may call what

revoke all on all functions in schema kingdom_private from public;
revoke all on all tables in schema kingdom_private from public;
revoke all on function public.kingdom_door(text, text), public.kingdom_unlock(text), public.kingdom_sure(text), public.kingdom_create_pin(text), public.kingdom_change_pin(text, text), public.kingdom_lock(), public.kingdom_ask_pin(), public.kingdom_allow(uuid, integer),
  public.kingdom_refuse(uuid), public.kingdom_throw_out(uuid), public.kingdom_use_code(text), public.kingdom_load(), public.kingdom_save(jsonb), public.kingdom_safety(), public.kingdom_seen(), public.kingdom_bring_back(timestamptz),
  public.kingdom_phone(text, text, text), public.kingdom_phone_off(),
  public.kingdom_check_code(text), public.kingdom_used_code(), public.kingdom_owner(), public.kingdom_post(), public.kingdom_post_key(text, text), public.kingdom_phone_gone(text), public.kingdom_place(text), public.kingdom_awake() from public, anon, authenticated, service_role;
grant execute on function public.kingdom_door(text, text), public.kingdom_unlock(text), public.kingdom_sure(text), public.kingdom_create_pin(text), public.kingdom_change_pin(text, text), public.kingdom_lock(), public.kingdom_ask_pin(), public.kingdom_allow(uuid, integer),
  public.kingdom_refuse(uuid), public.kingdom_throw_out(uuid), public.kingdom_use_code(text), public.kingdom_load(), public.kingdom_save(jsonb), public.kingdom_safety(), public.kingdom_seen(), public.kingdom_bring_back(timestamptz),
  public.kingdom_phone(text, text, text), public.kingdom_phone_off() to authenticated;
grant execute on function public.kingdom_check_code(text), public.kingdom_used_code(), public.kingdom_owner(), public.kingdom_post(), public.kingdom_post_key(text, text), public.kingdom_phone_gone(text), public.kingdom_place(text) to service_role;
grant execute on function public.kingdom_awake() to anon;
grant usage on schema kingdom_private to authenticated;
grant execute on function kingdom_private.session_id(), kingdom_private.is_known(), kingdom_private.is_open(), kingdom_private.need_open(), kingdom_private.need_sure(), kingdom_private.has_own(), kingdom_private.keep_copy(text, date),
  kingdom_private.note_save(text, text), kingdom_private.short_safety() to authenticated;
drop function if exists kingdom_private.just_signed_in(); -- from the first version

-- Your other devices hear about a save through this counter alone.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'kingdom_pulse') then
    alter publication supabase_realtime add table public.kingdom_pulse;
  end if;
end $$;

-- ---------------------------------------------------------------- your setup code

select case when exists (select 1 from auth.users) then 'No code needed. Everything is up to date, and your numbers, your login and your PIN are as they were.' else kingdom_private.new_setup_code() end as "YOUR SETUP CODE";
