-- Patch 1.54: special instructions for calling a collection site ("Select option 4", "Ask to be transferred to the lab"),
-- kept on the remembered site so every entry for that site shows them and they stay after entries are removed.
-- Adds one empty text column. Changes no existing data. Safe to run twice.
-- Applied by Claude through the Supabase connector on Dec 9, 2026, after Josh gave standing approval for all database
-- changes ("consider all database changes now and moving forward to be auto-approved by me").

alter table public.sites add column if not exists instructions text not null default '';
