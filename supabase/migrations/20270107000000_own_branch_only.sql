-- A customer belongs only to the branch that added them. Numbers stay unique in the business.
drop policy read on public.customers;
drop policy edit on public.customers;
create policy read on public.customers for select to app_user
  using (tenant_id = app.tenant_id() and app.can_see_customers(branch_id));
create policy edit on public.customers for update to app_user
  using (tenant_id = app.tenant_id() and app.can_edit_customers(branch_id))
  with check (tenant_id = app.tenant_id() and app.can_edit_customers(branch_id));
drop policy add on public.customer_addresses;
create policy add on public.customer_addresses for insert to app_user
  with check (tenant_id = app.tenant_id() and exists (select 1 from public.customers c
    where c.id = customer_id and app.can_edit_customers(c.branch_id)));
create or replace function app.check_order_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.customers c
                 where c.id = new.customer_id and c.branch_id = new.branch_id) then
    raise exception 'customer belongs to another branch' using errcode = '22023';
  end if;
  return new;
end $$;
-- Removes only the extra branch-list links. No customer or order is deleted.
drop function app.join_branch(uuid, text), app.on_list(uuid, uuid), app.sees_customer(uuid, uuid, boolean);
drop table public.customer_branches;
