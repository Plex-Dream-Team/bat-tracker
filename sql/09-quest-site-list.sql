-- Patch 1.28: Quest's weekly collection site list (CollSite_Export_<date>_Complete.zip, emailed by Quest).
-- quest_sites: one row per Quest site code (the whole directory, about 5,400 sites). Sites that drop off a later
--   list are kept and marked removed_on, so older entries still show their site. Quest's data is confidential
--   (its terms limit it to staff who need it), so these tables are readable only by signed-in users, never anon,
--   and the data never goes in the GitHub repo or the dev kit.
-- quest_imports: one row per uploaded list, so everyone can see the latest list date and who uploaded it, and the
--   same list can't be imported twice (unique list_date).
-- Anyone signed in can upload (Josh, Dec 4, 2026). Safe to run twice.

create table if not exists public.quest_sites (
  code         text primary key,
  name         text not null default '',
  address1     text not null default '',
  address2     text not null default '',
  city         text not null default '',
  county       text not null default '',
  state        text not null default '',
  zip          text not null default '',
  phone        text not null default '',
  fax          text not null default '',
  site_type    text not null default '',
  hours        text not null default '',
  temp_closed  boolean not null default false,
  temp_message text not null default '',
  last_updated text not null default '',
  new_code     text not null default '',
  removed_on   date,
  list_date    date,
  updated_at   timestamptz not null default now()
);

create table if not exists public.quest_imports (
  id               bigint generated always as identity primary key,
  list_date        date not null unique,
  file_name        text not null default '',
  total            integer not null default 0,
  added            jsonb not null default '[]'::jsonb,
  removed          jsonb not null default '[]'::jsonb,
  renamed          jsonb not null default '[]'::jsonb,
  imported_by      uuid default auth.uid(),
  imported_by_name text not null default '',
  imported_at      timestamptz not null default now()
);

create or replace function public.quest_imports_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.imported_by := auth.uid();
    new.imported_by_name := public.my_name();
  end if;
  new.imported_at := now();
  return new;
end $$;
drop trigger if exists quest_imports_bi on public.quest_imports;
create trigger quest_imports_bi before insert on public.quest_imports for each row execute function public.quest_imports_stamp();

alter table public.quest_sites enable row level security;
alter table public.quest_imports enable row level security;
revoke all on public.quest_sites, public.quest_imports from anon;
grant select, insert, update on public.quest_sites to authenticated;
grant select, insert on public.quest_imports to authenticated;

drop policy if exists "read" on public.quest_sites;
drop policy if exists "upload" on public.quest_sites;
drop policy if exists "update" on public.quest_sites;
create policy "read"   on public.quest_sites for select to authenticated using (true);
create policy "upload" on public.quest_sites for insert to authenticated with check (true);
create policy "update" on public.quest_sites for update to authenticated using (true) with check (true);

drop policy if exists "read" on public.quest_imports;
drop policy if exists "record" on public.quest_imports;
create policy "read"   on public.quest_imports for select to authenticated using (true);
create policy "record" on public.quest_imports for insert to authenticated with check (true);
