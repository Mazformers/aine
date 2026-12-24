-- AÏNE back office: the website's enquiry form can attach one photo the client loves.
-- Run once in the Supabase SQL editor, after 0004_storage.sql (0005 and 0006 can come before or after).
--
-- The photo goes into the private commission-files bucket under inspiration/, named by a random id.
-- The public can add a photo there and nothing else: it cannot read, list, change or remove any file.
-- submit_brief attaches the photo to the new commission only if it was uploaded and not already used.

-- 1. A third kind of file: the client's own photo.
alter table public.files drop constraint files_kind_check;
alter table public.files add constraint files_kind_check check (kind in ('cad', 'report', 'inspiration'));

-- 2. The public may add one JPEG under inspiration/, named <uuid>.jpg. Nothing else.
create policy enquiry_photo_add on storage.objects for insert to anon
  with check (
    bucket_id = 'commission-files'
    and name ~ '^inspiration/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  );

-- 3. The brief, now with an optional photo.
create or replace function public.submit_brief(payload jsonb) returns uuid
  language plpgsql security definer set search_path = public as $$
declare
  v_name text := left(btrim(coalesce(payload ->> 'name', '')), 120);
  v_email text := left(btrim(coalesce(payload ->> 'email', '')), 200);
  v_photo text := nullif(btrim(coalesce(payload ->> 'photo', '')), '');
  v_id uuid;
begin
  if v_name = '' then
    raise exception 'A name is required';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'A valid email is required';
  end if;
  if v_photo is not null and (
    v_photo !~ '^inspiration/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    or not exists (select 1 from storage.objects o where o.bucket_id = 'commission-files' and o.name = v_photo)
    or exists (select 1 from public.files f where f.path = v_photo)
  ) then
    raise exception 'That photo could not be attached';
  end if;

  delete from public.form_log where at < now() - interval '1 day';
  perform public.form_limit('brief-email', lower(v_email), 3);
  perform public.form_limit('brief-address', public.caller_address(), 5);

  insert into public.enquiries (
    client_name, email, source, stage,
    shape, size, setting, band, metal, guide_range, wears_now, occasion_date, notes
  ) values (
    v_name, v_email, 'website', 'enquiry',
    left(payload ->> 'shape', 200), left(payload ->> 'size', 200), left(payload ->> 'setting', 200),
    left(payload ->> 'band', 200), left(payload ->> 'metal', 200), left(payload ->> 'guide_range', 200),
    left(payload ->> 'wears_now', 500), left(payload ->> 'date', 200), left(payload ->> 'notes', 1000)
  ) returning id into v_id;

  if v_photo is not null then
    insert into public.files (enquiry_id, kind, path, uploaded_by) values (v_id, 'inspiration', v_photo, 'website');
  end if;

  insert into public.history (enquiry_id, kind, actor, body)
  values (v_id, 'created', 'website', case when v_photo is null then 'Brief received from the website.' else 'Brief received from the website, with a photo.' end);

  return v_id;
end $$;

revoke all on function public.submit_brief(jsonb) from public;
grant execute on function public.submit_brief(jsonb) to anon;
