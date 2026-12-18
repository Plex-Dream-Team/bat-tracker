-- Patch 1.67: Clinic Notes. Mayra asked for "a way to log specific notes about clinics" (Dec 18, 2026). Each note belongs to
-- a remembered site (public.sites), not to an entry, so it stays after entries are removed. The database stamps who wrote
-- it and when, like entry notes: people edit only their own, and remove their own (the admin can remove any).
-- New table only; changes no existing data. Safe to run twice.
-- Applied by Claude through the Supabase connector on Dec 18, 2026, under Josh's standing approval ("consider all database
-- changes now and moving forward to be auto-approved by me").

create table if not exists public.site_notes (
  id bigint generated always as identity primary key,
  site_id uuid not null references public.sites(id) on delete cascade,
  body text not null check (btrim(body) <> '' and length(body) <= 2000),
  author uuid references auth.users(id) on delete set null,
  author_name text not null default '',
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index if not exists site_notes_site_idx on public.site_notes (site_id, created_at desc);
create index if not exists site_notes_author_idx on public.site_notes (author);

create or replace function public.site_notes_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.author := auth.uid();
      new.author_name := public.my_name();
      new.created_at := now();
      new.edited_at := null;
    end if;
  else
    new.site_id := old.site_id; new.author_name := old.author_name; new.created_at := old.created_at;
    -- the author can only change to empty, which is what deleting a login does (on delete set null)
    if new.author is not null then new.author := old.author; end if;
    if new.body is distinct from old.body then new.edited_at := now(); else new.edited_at := old.edited_at; end if;
  end if;
  return new;
end $$;
revoke execute on function public.site_notes_guard() from public, anon, authenticated;

drop trigger if exists site_notes_biu on public.site_notes;
create trigger site_notes_biu before insert or update on public.site_notes
  for each row execute function public.site_notes_guard();

alter table public.site_notes enable row level security;
drop policy if exists "read" on public.site_notes;
create policy "read" on public.site_notes for select to authenticated using (true);
drop policy if exists "add" on public.site_notes;
create policy "add" on public.site_notes for insert to authenticated with check (true);
drop policy if exists "edit own" on public.site_notes;
create policy "edit own" on public.site_notes for update to authenticated
  using (author = (select auth.uid())) with check (author = (select auth.uid()));
drop policy if exists "remove own" on public.site_notes;
create policy "remove own" on public.site_notes for delete to authenticated
  using (author = (select auth.uid()) or public.is_admin());

revoke all on public.site_notes from anon;
grant select, insert, update, delete on public.site_notes to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'site_notes') then
    alter publication supabase_realtime add table public.site_notes;
  end if;
end $$;
