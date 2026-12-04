-- Patch 1.17: city and state of the collection site ("Elk Grove Village, IL"), so callers know where the clinic is.
-- Stored on each entry and on the remembered site, so it fills in by itself the next time that site comes up.
-- Adds two empty text columns. Changes no existing data. Safe to run twice.
-- Applied by Claude through the Supabase connector on Dec 3, 2026 (first try, after Josh approved in the chat).

alter table public.entries add column if not exists site_city text not null default '';
alter table public.sites   add column if not exists city      text not null default '';
