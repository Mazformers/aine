-- AÏNE back office: market watch. Competitors' published jewellery, collected weekly by the
-- GitHub Actions job (market/run.mjs) with the secret key, and read by the team in the back office.
-- Run once in the Supabase SQL editor, after 0001 to 0004.

create table public.competitors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  url text not null check (url ~ '^https://[^/\s]+$'),
  method text not null default 'none' check (method in ('shop-feed', 'product-pages', 'none')),
  status text not null default 'new' check (status in ('new', 'ok', 'not-collected', 'error')),
  note text,
  active boolean not null default true,
  check_requested boolean not null default true,
  last_checked_at timestamptz,
  product_count integer not null default 0,
  created_at timestamptz not null default now(),
  unique (url)
);

create table public.market_products (
  id uuid primary key default gen_random_uuid(),
  competitor_id uuid not null references public.competitors (id) on delete cascade,
  external_id text not null,
  url text not null,
  title text not null,
  piece text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  removed_at timestamptz,
  unique (competitor_id, external_id)
);

create table public.market_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.market_products (id) on delete cascade,
  external_id text not null,
  title text,
  shape text,
  carat numeric(6,2),
  setting text,
  band text,
  metal text,
  stone_type text,
  price_cents integer,
  currency text,
  complete boolean not null default false,
  last_seen_at timestamptz not null default now(),
  unique (product_id, external_id)
);
create index market_variants_matrix_idx on public.market_variants (complete, shape, metal, stone_type);

create table public.market_prices (
  variant_id uuid not null references public.market_variants (id) on delete cascade,
  price_cents integer not null,
  seen_at timestamptz not null default now()
);
create index market_prices_idx on public.market_prices (variant_id, seen_at desc);

create table public.market_runs (
  id uuid primary key default gen_random_uuid(),
  competitor_id uuid not null references public.competitors (id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  found integer not null default 0,
  added integer not null default 0,
  removed integer not null default 0,
  changed integer not null default 0,
  error text
);

-- The team reads everything and manages the competitor list. Only the job writes market data:
-- it uses the secret key, which Supabase lets past these rules.
alter table public.competitors enable row level security;
alter table public.market_products enable row level security;
alter table public.market_variants enable row level security;
alter table public.market_prices enable row level security;
alter table public.market_runs enable row level security;

create policy competitors_read on public.competitors for select to authenticated using (public.is_member());
create policy competitors_add on public.competitors for insert to authenticated with check (public.is_member());
create policy competitors_change on public.competitors for update to authenticated using (public.is_member()) with check (public.is_member());
create policy market_products_read on public.market_products for select to authenticated using (public.is_member());
create policy market_variants_read on public.market_variants for select to authenticated using (public.is_member());
create policy market_prices_read on public.market_prices for select to authenticated using (public.is_member());
create policy market_runs_read on public.market_runs for select to authenticated using (public.is_member());

revoke all on public.competitors, public.market_products, public.market_variants, public.market_prices, public.market_runs from anon, authenticated;
grant select, insert, update on public.competitors to authenticated;
grant select on public.market_products, public.market_variants, public.market_prices, public.market_runs to authenticated;
