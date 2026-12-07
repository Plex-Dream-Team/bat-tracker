-- Patch 1.48: keeps the uploaded results PDF with its entry, so it can be opened again until the entry is removed.
-- Adds one empty text column and a private storage bucket (PDF only, 25 MB each). Changes no existing data. Safe to run twice.
-- Applied by Claude through the Supabase connector on Dec 7, 2026 (after Josh approved in the chat).
-- File names are "<entry id>.<random>.pdf", never a donor's name.
-- Only signed-in people can read or add files. A file still linked to an entry can't be deleted; once the entry is removed
-- (or has a newer PDF), any signed-in person's tracker can delete it.

alter table public.entries add column if not exists doc_path text not null default '';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('result-pdfs', 'result-pdfs', false, 26214400, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "bat pdfs read" on storage.objects;
create policy "bat pdfs read" on storage.objects for select to authenticated using (bucket_id = 'result-pdfs');
drop policy if exists "bat pdfs add" on storage.objects;
create policy "bat pdfs add" on storage.objects for insert to authenticated
  with check (bucket_id = 'result-pdfs' and exists (select 1 from public.entries e where e.id::text = split_part(objects.name, '.', 1)));
drop policy if exists "bat pdfs remove" on storage.objects;
create policy "bat pdfs remove" on storage.objects for delete to authenticated
  using (bucket_id = 'result-pdfs' and not exists (select 1 from public.entries e where e.doc_path = objects.name));
