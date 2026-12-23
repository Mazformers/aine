-- AÏNE back office 1.5: where CAD images and grading reports are kept.
-- Run once in the Supabase SQL editor, after 0003_v1_5.sql.
-- A private bucket: nothing in it can be opened without signing in as a team member.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('commission-files', 'commission-files', false, 10485760, array['image/jpeg', 'application/pdf'])
on conflict (id) do update set public = false;

create policy commission_files_read on storage.objects for select to authenticated
  using (bucket_id = 'commission-files' and public.is_member());
create policy commission_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'commission-files' and public.is_member());
create policy commission_files_change on storage.objects for update to authenticated
  using (bucket_id = 'commission-files' and public.is_member());
create policy commission_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'commission-files' and public.is_member());
