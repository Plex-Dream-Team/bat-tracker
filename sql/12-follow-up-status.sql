-- Patch 1.35 (Josh, Dec 4, 2026): add the status Follow Up (key 'follow_up'). Changes no existing data. Safe to run twice.

alter table public.entries drop constraint if exists entries_status_check;
alter table public.entries add constraint entries_status_check check (status in ('new','voicemail','follow_up','emailed','faxed','escalate','incoming_fax','incoming_email'));
