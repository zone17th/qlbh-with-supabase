create type app_role as enum ('admin', 'staff');

create table user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role app_role not null default 'admin',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_user_profiles_updated_at before update on user_profiles
for each row execute function set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profiles (id, email, role)
  values (new.id, coalesce(new.email, ''), 'admin');
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

alter table user_profiles enable row level security;
alter table product_categories enable row level security;
alter table products enable row level security;
alter table product_variants enable row level security;
alter table inventory_transactions enable row level security;
alter table sales_orders enable row level security;
alter table sales_order_items enable row level security;
alter table sales_order_extra_costs enable row level security;
alter table sales_order_shipping_history enable row level security;
alter table shipping_providers enable row level security;
alter table shipping_provider_shippers enable row level security;
alter table sale_records enable row level security;

create or replace function public.current_user_role()
returns app_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.user_profiles where id = auth.uid()
$$;

create policy user_profiles_read_own
on user_profiles for select
using (id = auth.uid());

create policy user_profiles_admin_read_all
on user_profiles for select
using (public.current_user_role() = 'admin');

create policy user_profiles_admin_update_role
on user_profiles for update
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

revoke all on user_profiles from public, anon, authenticated;
grant usage on type app_role to authenticated;
grant select on user_profiles to authenticated;
grant update (role) on user_profiles to authenticated;

drop policy if exists product_categories_permit_all on product_categories;
drop policy if exists products_permit_all on products;
drop policy if exists product_variants_permit_all on product_variants;
drop policy if exists inventory_transactions_permit_all on inventory_transactions;
drop policy if exists sales_orders_permit_all on sales_orders;
drop policy if exists sales_order_items_permit_all on sales_order_items;
drop policy if exists sales_order_extra_costs_permit_all on sales_order_extra_costs;
drop policy if exists sales_order_shipping_history_permit_all on sales_order_shipping_history;
drop policy if exists shipping_providers_permit_all on shipping_providers;
drop policy if exists shipping_provider_shippers_permit_all on shipping_provider_shippers;
drop policy if exists sale_records_permit_all on sale_records;

create policy product_categories_authenticated_all on product_categories for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy products_authenticated_all on products for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy product_variants_authenticated_all on product_variants for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy inventory_transactions_authenticated_all on inventory_transactions for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy sales_orders_authenticated_all on sales_orders for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy sales_order_items_authenticated_all on sales_order_items for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy sales_order_extra_costs_authenticated_all on sales_order_extra_costs for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy sales_order_shipping_history_authenticated_all on sales_order_shipping_history for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy shipping_providers_authenticated_all on shipping_providers for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy shipping_provider_shippers_authenticated_all on shipping_provider_shippers for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy sale_records_authenticated_all on sale_records for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
