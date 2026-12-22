-- AÏNE back office: tables, security and the website's brief intake.
-- Run once in the Supabase SQL editor.

create table public.members (
  email text primary key,
  name text not null,
  initials text not null
);

create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  client_name text not null,
  email text,
  phone text,
  instagram text,
  for_whom text,
  source text not null check (source in ('website', 'instagram', 'email', 'referral', 'pinterest', 'other')),
  segment text check (segment in ('A', 'B', 'C', 'D')),
  owner_email text references public.members (email) on update cascade on delete set null,
  stage text not null default 'enquiry'
    check (stage in ('enquiry', 'replied', 'render', 'approved', 'maker', 'balance', 'delivered', 'closed')),
  closed_reason text,
  shape text, size text, setting text, band text, metal text,
  guide_range text, wears_now text, occasion_date text, notes text,
  quote_cents integer check (quote_cents >= 0),
  deposit_cents integer check (deposit_cents >= 0),
  deposit_paid_on date,
  balance_cents integer check (balance_cents >= 0),
  balance_paid_on date,
  maker_cost_cents integer check (maker_cost_cents >= 0),
  maker_ref text,
  maker_sent_on date,
  maker_due_on date,
  maker_received_on date,
  next_step text,
  next_step_owner text references public.members (email) on update cascade on delete set null,
  next_step_due date,
  last_contact_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.history (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (kind in ('contact', 'note', 'stage', 'payment', 'created')),
  actor text not null,
  body text not null
);

create index history_enquiry_idx on public.history (enquiry_id, at desc);

create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger enquiries_touch before update on public.enquiries
  for each row execute function public.touch_updated_at();

-- Who counts as a member: the signed-in email is on the members list.
create function public.is_member() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.members m
    where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
$$;

alter table public.members enable row level security;
alter table public.enquiries enable row level security;
alter table public.history enable row level security;

-- Members read and write. There is no delete policy: records are removed
-- only by the owner, in the Supabase dashboard.
create policy members_read on public.members for select to authenticated using (public.is_member());

create policy enquiries_read on public.enquiries for select to authenticated using (public.is_member());
create policy enquiries_add on public.enquiries for insert to authenticated with check (public.is_member());
create policy enquiries_change on public.enquiries for update to authenticated
  using (public.is_member()) with check (public.is_member());

create policy history_read on public.history for select to authenticated using (public.is_member());
create policy history_add on public.history for insert to authenticated with check (public.is_member());

-- The website's only way in: add one brief. It returns the new record's id
-- and can read, change or delete nothing.
create function public.submit_brief(payload jsonb) returns uuid
  language plpgsql security definer set search_path = public as $$
declare
  v_name text := left(btrim(coalesce(payload ->> 'name', '')), 120);
  v_email text := left(btrim(coalesce(payload ->> 'email', '')), 200);
  v_id uuid;
  f text;
begin
  if v_name = '' then
    raise exception 'A name is required';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'A valid email is required';
  end if;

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

revoke all on public.members, public.enquiries, public.history from anon;
revoke all on function public.submit_brief(jsonb) from public;
revoke all on function public.is_member() from public;
revoke all on function public.touch_updated_at() from public;
grant execute on function public.submit_brief(jsonb) to anon;
grant execute on function public.is_member() to authenticated;
grant select on public.members to authenticated;
grant select, insert, update on public.enquiries, public.history to authenticated;
revoke delete on public.enquiries, public.history, public.members from authenticated;
revoke insert, update on public.members from authenticated;
