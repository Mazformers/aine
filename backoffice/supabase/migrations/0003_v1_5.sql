-- AÏNE back office 1.5: commission details as pick lists, CAD and report files,
-- deleting a duplicate, alert subscriptions, and a limit on the two public forms.
-- Run once in the Supabase SQL editor, after 0001 and 0002. Then run 0004_storage.sql.

-- 1. The stone and setting. Pick-list answers are stored as the option's id (see model.js).
alter table public.enquiries
  add column diamond_type text,
  add column carat numeric(5,2) check (carat > 0),
  add column colour text,
  add column clarity text,
  add column cut text,
  add column report_number text,
  add column claws text,
  add column head text,
  add column band_width_mm numeric(3,1) check (band_width_mm > 0),
  add column ring_size text,
  add column side_shape text,
  add column side_count integer check (side_count >= 0);

-- 2. CAD versions and grading reports. The files themselves live in Storage (0004).
create table public.files (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  kind text not null check (kind in ('cad', 'report')),
  version integer check (version > 0),
  path text not null,
  thumb_path text,
  width integer,
  height integer,
  bytes integer,
  uploaded_by text,
  uploaded_at timestamptz not null default now()
);
create index files_enquiry_idx on public.files (enquiry_id, kind, version desc);

alter table public.files enable row level security;
create policy files_read on public.files for select to authenticated using (public.is_member());
create policy files_add on public.files for insert to authenticated with check (public.is_member());
create policy files_remove on public.files for delete to authenticated using (public.is_member());

-- 3. Deleting a commission entered twice. History and files go with it.
create policy enquiries_remove on public.enquiries for delete to authenticated using (public.is_member());
create policy history_remove on public.history for delete to authenticated using (public.is_member());

-- 4. Phones and browsers that asked for new-brief alerts. Each member manages only their own.
create table public.push_subscriptions (
  endpoint text primary key,
  member_email text not null references public.members (email) on update cascade on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy push_own_read on public.push_subscriptions for select to authenticated
  using (lower(member_email) = lower(coalesce(auth.jwt() ->> 'email', '')) and public.is_member());
create policy push_own_add on public.push_subscriptions for insert to authenticated
  with check (lower(member_email) = lower(coalesce(auth.jwt() ->> 'email', '')) and public.is_member());
create policy push_own_remove on public.push_subscriptions for delete to authenticated
  using (lower(member_email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- 5. The limit on the public forms. Keys are hashed; nobody can read the log through the API.
create table public.form_log (
  kind text not null,
  key text not null,
  at timestamptz not null default now()
);
create index form_log_idx on public.form_log (kind, key, at);
alter table public.form_log enable row level security;

-- Counts this attempt and refuses once the limit for the last hour is passed.
create function public.form_limit(p_kind text, p_value text, p_max integer) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_key text;
  v_count integer;
begin
  if p_value is null or p_value = '' then
    return;
  end if;
  v_key := md5(p_kind || ':' || p_value);
  select count(*) into v_count from public.form_log
    where kind = p_kind and key = v_key and at > now() - interval '1 hour';
  if v_count >= p_max then
    raise exception 'Too many requests, please try again later';
  end if;
  insert into public.form_log (kind, key) values (p_kind, v_key);
end $$;

-- The caller's network address, as the API gateway passes it on. Empty when absent.
create function public.caller_address() returns text
  language sql stable set search_path = '' as $$
  select btrim(split_part(coalesce(nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for', ''), ',', 1))
$$;

create or replace function public.submit_brief(payload jsonb) returns uuid
  language plpgsql security definer set search_path = public as $$
declare
  v_name text := left(btrim(coalesce(payload ->> 'name', '')), 120);
  v_email text := left(btrim(coalesce(payload ->> 'email', '')), 200);
  v_id uuid;
begin
  if v_name = '' then
    raise exception 'A name is required';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'A valid email is required';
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

  insert into public.history (enquiry_id, kind, actor, body)
  values (v_id, 'created', 'website', 'Brief received from the website.');

  return v_id;
end $$;

create or replace function public.join_waitlist(p_email text, p_consent text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'A valid email is required';
  end if;
  delete from public.form_log where at < now() - interval '1 day';
  perform public.form_limit('waitlist-address', public.caller_address(), 10);
  insert into public.waitlist (email, consent)
  values (v_email, left(coalesce(nullif(btrim(p_consent), ''), 'Not recorded'), 300))
  on conflict (email) do nothing;
end $$;

-- Who may do what. New projects do not expose tables by themselves, so every grant is explicit.
revoke all on public.files, public.push_subscriptions, public.form_log from anon, authenticated;
grant select, insert, delete on public.files to authenticated;
grant select, insert, delete on public.push_subscriptions to authenticated;
grant delete on public.enquiries, public.history to authenticated;
revoke all on function public.form_limit(text, text, integer) from public, anon, authenticated;
revoke all on function public.caller_address() from public, anon, authenticated;
revoke all on function public.submit_brief(jsonb) from public;
revoke all on function public.join_waitlist(text, text) from public;
grant execute on function public.submit_brief(jsonb) to anon;
grant execute on function public.join_waitlist(text, text) to anon, authenticated;
