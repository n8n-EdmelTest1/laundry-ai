-- One customer per cell number in the whole business. A customer can be on several branch lists.
create table public.customer_branches (
  tenant_id   uuid not null,
  customer_id uuid not null,
  branch_id   uuid not null,
  primary key (customer_id, branch_id),
  foreign key (tenant_id, customer_id) references public.customers (tenant_id, id),
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id)
);
alter table public.customer_branches enable row level security;
revoke all on public.customer_branches from anon, authenticated;
grant select on public.customer_branches to app_user;
create policy read on public.customer_branches for select to app_user
  using (tenant_id = app.tenant_id() and app.is_member());

-- Merge records that share a number into the oldest. Orders and addresses move with them,
-- and the activity log keeps a copy of every removed record.
do $$
declare d record;
begin
  for d in select * from (
      select id, tenant_id, branch_id, notes, promo_ok, no_promo,
        first_value(id) over (partition by tenant_id, mobile order by created_at, id) as keep
      from public.customers where mobile is not null) x
    where id <> keep loop
    insert into public.customer_branches values (d.tenant_id, d.keep, d.branch_id) on conflict do nothing;
    update public.orders set customer_id = d.keep where customer_id = d.id;
    update public.customer_addresses set customer_id = d.keep where customer_id = d.id;
    update public.customers set
      promo_ok = promo_ok or d.promo_ok, no_promo = no_promo or d.no_promo,
      notes = left(concat_ws(' / ', nullif(notes, ''), nullif(nullif(d.notes, ''), notes)), 1000)
      where id = d.keep;
    delete from public.customers where id = d.id;
  end loop;
end $$;
alter table public.customers drop constraint customers_tenant_id_branch_id_mobile_key;
alter table public.customers add unique (tenant_id, mobile);

create function app.on_list(customer uuid, branch uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.customers c where c.id = customer and c.branch_id = branch)
      or exists (select 1 from public.customer_branches l where l.customer_id = customer and l.branch_id = branch)
$$;
create function app.sees_customer(customer uuid, home uuid, edit boolean) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from (
      select home as branch union all
      select l.branch_id from public.customer_branches l where l.customer_id = customer) b
    where case when edit then app.can_edit_customers(b.branch) else app.can_see_customers(b.branch) end)
$$;

-- Staff enter the number the customer gives; the existing record joins this branch's list.
create function app.join_branch(branch uuid, number text) returns text
language plpgsql security definer set search_path = '' as $$
declare existing public.customers;
begin
  if not app.can_edit_customers(branch) then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into existing from public.customers where tenant_id = app.tenant_id() and mobile = number;
  if not found then return null; end if;
  if existing.branch_id <> branch then
    insert into public.customer_branches values (existing.tenant_id, existing.id, branch) on conflict do nothing;
  end if;
  return existing.name;
end $$;
revoke execute on function app.on_list(uuid, uuid), app.sees_customer(uuid, uuid, boolean), app.join_branch(uuid, text) from public;
grant execute on function app.on_list(uuid, uuid), app.sees_customer(uuid, uuid, boolean), app.join_branch(uuid, text) to app_user;

drop policy read on public.customers;
drop policy edit on public.customers;
create policy read on public.customers for select to app_user
  using (tenant_id = app.tenant_id() and app.sees_customer(id, branch_id, false));
create policy edit on public.customers for update to app_user
  using (tenant_id = app.tenant_id() and app.sees_customer(id, branch_id, true))
  with check (tenant_id = app.tenant_id() and app.sees_customer(id, branch_id, true));
drop policy add on public.customer_addresses;
create policy add on public.customer_addresses for insert to app_user
  with check (tenant_id = app.tenant_id() and exists (select 1 from public.customers c
    where c.id = customer_id and app.sees_customer(c.id, c.branch_id, true)));

create or replace function app.check_order_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not app.on_list(new.customer_id, new.branch_id) then
    raise exception 'customer is not on this branch list' using errcode = '22023';
  end if;
  return new;
end $$;
