-- Patch 1.11: remember when the CCF in the results PDF has no date of birth, so the tracker can show
-- "No DOB on CCF" instead of "Add DOB" and nobody hunts for it again.
-- Adds one yes/no column, off for every existing entry. Changes no existing data. Safe to run twice.
-- The connector's safety check refused it on Dec 3, 2026, so Josh runs it in Supabase, SQL Editor.
-- Check it ran: select count(*) from information_schema.columns where table_name = 'entries' and column_name = 'dob_missing';  (1 = done)
-- Until it runs, the app still works; "No DOB on CCF" just isn't saved with the entry.

alter table public.entries add column if not exists dob_missing boolean not null default false;
