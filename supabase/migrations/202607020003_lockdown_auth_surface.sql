-- Force all business data access through the Edge Function permission gate.

drop policy if exists product_categories_authenticated_all on product_categories;
drop policy if exists products_authenticated_all on products;
drop policy if exists product_variants_authenticated_all on product_variants;
drop policy if exists inventory_transactions_authenticated_all on inventory_transactions;
drop policy if exists sales_orders_authenticated_all on sales_orders;
drop policy if exists sales_order_items_authenticated_all on sales_order_items;
drop policy if exists sales_order_extra_costs_authenticated_all on sales_order_extra_costs;
drop policy if exists sales_order_shipping_history_authenticated_all on sales_order_shipping_history;
drop policy if exists shipping_providers_authenticated_all on shipping_providers;
drop policy if exists shipping_provider_shippers_authenticated_all on shipping_provider_shippers;
drop policy if exists sale_records_authenticated_all on sale_records;

revoke all on product_categories from public, anon, authenticated;
revoke all on products from public, anon, authenticated;
revoke all on product_variants from public, anon, authenticated;
revoke all on inventory_transactions from public, anon, authenticated;
revoke all on sales_orders from public, anon, authenticated;
revoke all on sales_order_items from public, anon, authenticated;
revoke all on sales_order_extra_costs from public, anon, authenticated;
revoke all on sales_order_shipping_history from public, anon, authenticated;
revoke all on shipping_providers from public, anon, authenticated;
revoke all on shipping_provider_shippers from public, anon, authenticated;
revoke all on sale_records from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profiles (id, email, role, permissions)
  values (new.id, coalesce(new.email, ''), 'staff', '{}'::jsonb)
  on conflict (id) do nothing;
  return new;
end;
$$;
