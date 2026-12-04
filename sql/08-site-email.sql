-- Patch 1.27: email address(es) for a collection site, kept on the remembered site so they stay after entries are
-- removed (like site names, codes, phones and cities). Adds one empty text column. Changes no existing data.
-- Safe to run twice.

alter table public.sites add column if not exists email text not null default '';
