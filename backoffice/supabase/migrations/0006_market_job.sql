-- Market watch: give the hourly collector (it signs in with the secret key, role service_role)
-- the rights it needs. New Supabase projects grant nothing on new tables by themselves.
-- Safe to run more than once. The collector never deletes anything.
grant usage on schema public to service_role;
grant select, update on public.competitors to service_role;
grant select, insert, update on public.market_products, public.market_variants to service_role;
grant select, insert on public.market_prices, public.market_runs to service_role;
