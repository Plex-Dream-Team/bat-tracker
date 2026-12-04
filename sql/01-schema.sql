-- BAT Tracker database setup, version 1.0
-- Paste this whole file into Supabase > SQL Editor > New query, then click Run.
-- Safe to read: it holds no donor data, client names or emails.


-- ---------- people ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.my_name() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(display_name, '') from public.profiles where id = auth.uid()), 'Someone');
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'name', ''), initcap(split_part(new.email, '@', 1))))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- profiles for anyone who already exists
insert into public.profiles (id, display_name)
select u.id, initcap(split_part(u.email, '@', 1)) from auth.users u
on conflict (id) do nothing;

-- ---------- clients and collection sites ----------
create table if not exists public.clients (
  account text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.sites (
  id uuid primary key default gen_random_uuid(),
  code text not null default '',
  name text not null default '',
  phone text not null default '',
  updated_at timestamptz not null default now()
);

-- ---------- entries and their log ----------
create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  file_number text not null default '',
  donor_name text not null default '',
  dob date,
  collected text not null default '',
  collected_on date,
  specimen_id text not null default '',
  site_code text not null default '',
  site_name text not null default '',
  site_phone text not null default '',
  collector text not null default '',
  client_account text not null default '',
  client_name text not null default '',
  status text not null default 'new' check (status in ('new', 'voicemail', 'requested', 'escalate')),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  touched_at timestamptz not null default now(),
  touched_by_name text not null default ''
);

create table if not exists public.entry_events (
  id bigint generated always as identity primary key,
  entry_id uuid not null references public.entries(id) on delete cascade,
  kind text not null check (kind in ('note', 'status', 'created')),
  body text not null default '',
  author uuid references auth.users(id) on delete set null,
  author_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists entry_events_entry_idx on public.entry_events (entry_id, created_at desc);

-- A signed-in person's name and the time are stamped by the database, so they can't be typed or changed.
-- Rows added from the SQL Editor (the spreadsheet import) keep the values they were given.
create or replace function public.entries_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
    new.created_at := now();
    new.touched_at := now();
    new.touched_by_name := public.my_name();
  end if;
  return new;
end $$;

create or replace function public.entries_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    insert into public.entry_events (entry_id, kind, body) values (new.id, 'created', 'Added the entry');
  end if;
  return new;
end $$;

create or replace function public.entries_status_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and auth.uid() is not null then
    insert into public.entry_events (entry_id, kind, body) values (new.id, 'status', new.status);
  end if;
  return new;
end $$;

create or replace function public.events_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.author := auth.uid();
    new.author_name := public.my_name();
    new.created_at := now();
  end if;
  return new;
end $$;

create or replace function public.events_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind in ('note', 'status') then
    update public.entries
       set touched_at = new.created_at, touched_by_name = new.author_name
     where id = new.entry_id and touched_at <= new.created_at;
  end if;
  return new;
end $$;

drop trigger if exists entries_bi on public.entries;
create trigger entries_bi before insert on public.entries for each row execute function public.entries_before_insert();
drop trigger if exists entries_ai on public.entries;
create trigger entries_ai after insert on public.entries for each row execute function public.entries_after_insert();
drop trigger if exists entries_au_status on public.entries;
create trigger entries_au_status after update of status on public.entries for each row execute function public.entries_status_log();
drop trigger if exists events_bi on public.entry_events;
create trigger events_bi before insert on public.entry_events for each row execute function public.events_before_insert();
drop trigger if exists events_ai on public.entry_events;
create trigger events_ai after insert on public.entry_events for each row execute function public.events_after_insert();

-- ---------- suggestion box ----------
create table if not exists public.suggestions (
  id text primary key,
  kind text not null check (kind in ('idea', 'bug')),
  text text not null,
  page text not null default '',
  created timestamptz not null default now(),
  status text not null default 'open' check (status in ('open', 'done')),
  images jsonb not null default '[]'::jsonb,
  expect text not null default '',
  device text not null default '',
  edited timestamptz,
  done_note text not null default '',
  author uuid references auth.users(id) on delete set null,
  author_name text not null default ''
);

create or replace function public.suggestions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.author := auth.uid();
      new.author_name := public.my_name();
    end if;
  elsif (new.status is distinct from old.status or new.done_note is distinct from old.done_note)
        and auth.uid() is not null and not public.is_admin() then
    raise exception 'Only the admin can mark suggestions done';
  end if;
  return new;
end $$;

drop trigger if exists suggestions_biu on public.suggestions;
create trigger suggestions_biu before insert or update on public.suggestions
  for each row execute function public.suggestions_guard();

-- ---------- settings ----------
create table if not exists public.settings (
  key text primary key,
  value jsonb not null
);
insert into public.settings (key, value) values ('aging', '{"amber": 2, "red": 5}')
on conflict (key) do nothing;

-- ---------- access rules (Row Level Security) ----------
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.sites enable row level security;
alter table public.entries enable row level security;
alter table public.entry_events enable row level security;
alter table public.suggestions enable row level security;
alter table public.settings enable row level security;

drop policy if exists "read" on public.profiles;
create policy "read" on public.profiles for select to authenticated using (true);
drop policy if exists "admin edits" on public.profiles;
create policy "admin edits" on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "read" on public.clients;
create policy "read" on public.clients for select to authenticated using (true);
drop policy if exists "admin writes" on public.clients;
create policy "admin writes" on public.clients for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "team" on public.sites;
create policy "team" on public.sites for all to authenticated using (true) with check (true);

drop policy if exists "team" on public.entries;
create policy "team" on public.entries for all to authenticated using (true) with check (true);

drop policy if exists "read" on public.entry_events;
create policy "read" on public.entry_events for select to authenticated using (true);
drop policy if exists "add" on public.entry_events;
create policy "add" on public.entry_events for insert to authenticated with check (true);
drop policy if exists "remove own notes" on public.entry_events;
create policy "remove own notes" on public.entry_events for delete to authenticated
  using (kind = 'note' and (author = auth.uid() or public.is_admin()));

drop policy if exists "read" on public.suggestions;
create policy "read" on public.suggestions for select to authenticated using (true);
drop policy if exists "add" on public.suggestions;
create policy "add" on public.suggestions for insert to authenticated with check (true);
drop policy if exists "edit own" on public.suggestions;
create policy "edit own" on public.suggestions for update to authenticated
  using (author = auth.uid() or public.is_admin()) with check (author = auth.uid() or public.is_admin());
drop policy if exists "remove own" on public.suggestions;
create policy "remove own" on public.suggestions for delete to authenticated
  using (author = auth.uid() or public.is_admin());

drop policy if exists "read" on public.settings;
create policy "read" on public.settings for select to authenticated using (true);
drop policy if exists "admin writes" on public.settings;
create policy "admin writes" on public.settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Signed-in people only. Nobody without a login can read or write anything.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles, public.clients, public.sites, public.entries,
  public.entry_events, public.suggestions, public.settings to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.is_admin(), public.my_name() to authenticated;
revoke all on public.profiles, public.clients, public.sites, public.entries,
  public.entry_events, public.suggestions, public.settings from anon;

-- ---------- screenshot storage for the suggestion box (private) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('suggestion-shots', 'suggestion-shots', false, 20971520)
on conflict (id) do nothing;

drop policy if exists "bat shots read" on storage.objects;
create policy "bat shots read" on storage.objects for select to authenticated using (bucket_id = 'suggestion-shots');
drop policy if exists "bat shots add" on storage.objects;
create policy "bat shots add" on storage.objects for insert to authenticated with check (bucket_id = 'suggestion-shots');
drop policy if exists "bat shots remove" on storage.objects;
create policy "bat shots remove" on storage.objects for delete to authenticated using (bucket_id = 'suggestion-shots');

-- ---------- live updates ----------
do $$
declare t text;
begin
  foreach t in array array['entries', 'entry_events', 'suggestions', 'clients', 'sites', 'settings', 'profiles'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

select 'BAT Tracker setup finished' as result;
