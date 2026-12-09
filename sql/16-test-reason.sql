-- Patch 1.53: the test reason from page 1 of the results ("Random", "Pre-Employment" and so on), shown on each row.
-- Adds one empty text column. Changes no existing data. Safe to run twice.
-- NOT APPLIED YET: the connector's safety check refused it on Dec 9, 2026. Apply after Josh approves in the chat, or he can paste it into Supabase, SQL Editor, and click Run. The app works without it (a test reason just isn't kept, and the save says so).

alter table public.entries add column if not exists test_reason text not null default '';
