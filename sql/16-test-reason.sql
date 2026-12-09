-- Patch 1.53: the test reason from page 1 of the results ("Random", "Pre-Employment" and so on), shown on each row.
-- Adds one empty text column. Changes no existing data. Safe to run twice.
-- Applied by Claude through the Supabase connector on Dec 9, 2026, after Josh approved in the chat ("do the database change"). The first try was refused by the safety check.

alter table public.entries add column if not exists test_reason text not null default '';
