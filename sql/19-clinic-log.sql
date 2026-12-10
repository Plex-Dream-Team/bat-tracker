-- Patch 1.60: Clinic Report. Josh (Dec 10, 2026) wanted to see "which clinics are consistently giving us the most
-- issues" even after entries are deleted, without keeping donor details.
-- Every entry removed by a signed-in person (Result In) leaves one line in clinic_log: the client, the collection site,
-- the dates, how many notes it took, whether it was escalated to Quest and its last status. No donor name, DOB, IDs,
-- file number, collector, phone or note text. Ticking "Added by Mistake, Don't Count" in the Remove dialog sets
-- entries.skip_log first, and the trigger leaves that one out. Deletes run from the SQL Editor (no sign-in) aren't
-- logged, so cleanup and tests don't count.
-- Everyone signed in can read the log; only the trigger writes it; only the admin can remove a line.
-- Safe to run twice.
-- Applied by Claude through the Supabase connector on Dec 10, 2026, under Josh's standing approval for database changes.

alter table public.entries add column if not exists skip_log boolean not null default false;

create table if not exists public.clinic_log (
  id bigint generated always as identity primary key,
  site_code text not null default '',
  site_name text not null default '',
  site_city text not null default '',
  client_account text not null default '',
  client_name text not null default '',
  test_reason text not null default '',
  collected_on date,
  added_at timestamptz,
  removed_at timestamptz not null default now(),
  removed_by_name text not null default '',
  notes integer not null default 0,
  escalated boolean not null default false,
  last_status text not null default '',
  imported boolean not null default false
);
create index if not exists clinic_log_removed_idx on public.clinic_log (removed_at desc);

-- BEFORE delete, so the entry's notes and status history are still there to count (they go with the entry afterward).
create or replace function public.entries_log_removed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not coalesce(old.skip_log, false) then
    insert into public.clinic_log (site_code, site_name, site_city, client_account, client_name, test_reason, collected_on,
      added_at, removed_by_name, notes, escalated, last_status, imported)
    values (old.site_code, old.site_name, coalesce(old.site_city, ''), old.client_account, old.client_name,
      coalesce(old.test_reason, ''), old.collected_on, old.created_at, public.my_name(),
      (select count(*) from public.entry_events v where v.entry_id = old.id and v.kind = 'note'),
      old.status = 'escalate' or exists (select 1 from public.entry_events v where v.entry_id = old.id and v.kind = 'status' and v.body = 'escalate'),
      old.status, old.created_by is null);
  end if;
  return old;
end $$;
revoke execute on function public.entries_log_removed() from public, anon, authenticated;

drop trigger if exists entries_bd_log on public.entries;
create trigger entries_bd_log before delete on public.entries for each row execute function public.entries_log_removed();

alter table public.clinic_log enable row level security;
drop policy if exists "team reads" on public.clinic_log;
create policy "team reads" on public.clinic_log for select to authenticated using (true);
drop policy if exists "admin removes" on public.clinic_log;
create policy "admin removes" on public.clinic_log for delete to authenticated using (public.is_admin());
