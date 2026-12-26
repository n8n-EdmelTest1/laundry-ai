-- Each branch keeps its own customer list.
alter table public.customers add column branch_id uuid;
alter table public.customers drop constraint customers_tenant_id_mobile_key;

-- Existing customers go to the branch of their latest order, else the first branch.
update public.customers c set branch_id = coalesce(
  (select o.branch_id from public.orders o where o.customer_id = c.id order by o.created_at desc limit 1),
  (select b.id from public.branches b where b.tenant_id = c.tenant_id order by b.code limit 1));

-- Someone who also ordered at another branch gets a copy there, so those orders stay with that branch.
do $$
declare pair record; copy uuid;
begin
  for pair in select distinct o.customer_id, o.branch_id from public.orders o
              join public.customers c on c.id = o.customer_id where o.branch_id <> c.branch_id loop
    insert into public.customers (tenant_id, branch_id, name, mobile, notes)
      select tenant_id, pair.branch_id, name, mobile, notes from public.customers where id = pair.customer_id
      returning id into copy;
    insert into public.customer_addresses (tenant_id, customer_id, label, address)
      select tenant_id, copy, label, address from public.customer_addresses where customer_id = pair.customer_id;
    update public.orders set customer_id = copy
      where customer_id = pair.customer_id and branch_id = pair.branch_id;
  end loop;
end $$;

alter table public.customers
  alter column branch_id set not null,
  add foreign key (tenant_id, branch_id) references public.branches (tenant_id, id),
  add unique (tenant_id, branch_id, mobile);

create function app.can_edit_customers(branch uuid) returns boolean language sql stable
  as $$ select app.role_at(branch, array['owner','org_admin','franchise_admin','branch_manager','cashier']) $$;
create function app.can_see_customers(branch uuid) returns boolean language sql stable
  as $$ select app.can_edit_customers(branch) or app.role_at(branch, array['laundry_staff']) $$;
revoke execute on function app.can_edit_customers(uuid), app.can_see_customers(uuid) from public;
grant execute on function app.can_edit_customers(uuid), app.can_see_customers(uuid) to app_user;

drop policy read on public.customers;
drop policy add on public.customers;
drop policy edit on public.customers;
create policy read on public.customers for select to app_user
  using (tenant_id = app.tenant_id() and app.can_see_customers(branch_id));
create policy add on public.customers for insert to app_user
  with check (tenant_id = app.tenant_id() and app.can_edit_customers(branch_id));
create policy edit on public.customers for update to app_user
  using (tenant_id = app.tenant_id() and app.can_edit_customers(branch_id))
  with check (tenant_id = app.tenant_id() and app.can_edit_customers(branch_id));

drop policy read on public.customer_addresses;
drop policy add on public.customer_addresses;
create policy read on public.customer_addresses for select to app_user
  using (tenant_id = app.tenant_id() and customer_id in (select id from public.customers));
create policy add on public.customer_addresses for insert to app_user
  with check (tenant_id = app.tenant_id() and exists (select 1 from public.customers c
    where c.id = customer_id and app.can_edit_customers(c.branch_id)));

-- An order can only use a customer from its own branch.
create function app.check_order_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.customers c
                 where c.id = new.customer_id and c.branch_id = new.branch_id) then
    raise exception 'customer belongs to another branch' using errcode = '22023';
  end if;
  return new;
end $$;
revoke execute on function app.check_order_customer() from public;
create trigger same_branch before insert on public.orders
  for each row execute function app.check_order_customer();
