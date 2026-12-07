-- Patch 1.47: the Primary ID from page 1 of the results (usually the state and driver's license number), so the search can find it.
-- Adds one empty text column. Changes no existing data. Safe to run twice.
-- Applied by Claude through the Supabase connector on Dec 7, 2026 (after Josh approved in the chat).

alter table public.entries add column if not exists primary_id text not null default '';
