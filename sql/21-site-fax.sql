-- Patch 1.66: the fax number for a collection site, kept on the remembered site so it stays after entries are removed
-- (like site names, codes, phones, cities, emails and instructions). Adds one empty text column. Changes no existing data.
-- Safe to run twice. No grant needed: it's a column on a table signed-in users can already use.
-- Applied by Claude through the Supabase connector on Dec 18, 2026, under Josh's standing approval ("consider all database
-- changes now and moving forward to be auto-approved by me").

alter table public.sites add column if not exists fax text not null default '';
