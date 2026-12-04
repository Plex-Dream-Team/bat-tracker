-- Patch 1.33 (Josh, Dec 4, 2026): statuses are New, Left Voicemail, Emailed Request, Faxed Request, Escalated to Quest
-- (key stays 'escalate'), Results Incoming (Fax), Results Incoming (Email). Requested is gone.
-- Applied through the connector on Dec 4, 2026. The two entries that were Requested were moved by id to the statuses
-- Josh picked (not repeated here: no donor details in this public repo). Anything still Requested becomes Emailed Request.

alter table public.entries drop constraint if exists entries_status_check;
alter table public.entries add constraint entries_status_check check (status in ('new','voicemail','requested','emailed','faxed','escalate','incoming_fax','incoming_email'));
update public.entries set status = 'emailed' where status = 'requested';
alter table public.entries drop constraint entries_status_check;
alter table public.entries add constraint entries_status_check check (status in ('new','voicemail','emailed','faxed','escalate','incoming_fax','incoming_email'));
