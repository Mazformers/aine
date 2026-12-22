-- AÏNE waiting list: people who asked to hear when commissions open.
-- Run once in the Supabase SQL editor, after 0001_back_office.sql.

create table public.waitlist (
  email text primary key,
  joined_at timestamptz not null default now(),
  source text not null default 'coming-soon',
  consent text not null
);

alter table public.waitlist enable row level security;

-- Only members can read it. Nobody can change or delete it through the API;
-- the owner removes entries in the Supabase dashboard if someone asks.
create policy waitlist_read on public.waitlist for select to authenticated using (public.is_member());

-- The coming soon page's only way in: add one email. It returns nothing,
-- so the page cannot tell whether an address was already on the list.
create function public.join_waitlist(p_email text, p_consent text) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'A valid email is required';
  end if;
  insert into public.waitlist (email, consent)
  values (v_email, left(coalesce(nullif(btrim(p_consent), ''), 'Not recorded'), 300))
  on conflict (email) do nothing;
end $$;

revoke all on public.waitlist from anon;
revoke all on public.waitlist from authenticated;
grant select on public.waitlist to authenticated;
revoke all on function public.join_waitlist(text, text) from public;
grant execute on function public.join_waitlist(text, text) to anon, authenticated;
