-- Orders. All writes go through checked functions; prices come from the database, not the browser.
create table public.orders (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.organizations(id),
  branch_id   uuid not null,
  customer_id uuid not null,
  order_no    text not null,
  status      text not null default 'received' check (status in
    ('received','washing','drying','folding','ready','claimed','on_hold','rewash','cancelled')),
  held_from   text,
  weight_kg   numeric(10,3) check (weight_kg > 0),
  notes       text not null default '' check (length(notes) <= 500),
  total       numeric(12,2) not null default 0,
  created_by  uuid not null,
  created_at  timestamptz not null default now(),
  unique (tenant_id, order_no),
  unique (tenant_id, id),
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id),
  foreign key (tenant_id, customer_id) references public.customers (tenant_id, id)
);
-- name and price are copied, so later price changes do not alter old orders
create table public.order_lines (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null,
  order_id   uuid not null,
  name       text not null,
  unit       text not null,
  unit_price numeric(12,2) not null,
  quantity   numeric(10,3) not null check (quantity > 0),
  amount     numeric(12,2) not null,
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id)
);
create table public.order_events (
  id         bigint generated always as identity primary key,
  tenant_id  uuid not null,
  order_id   uuid not null,
  status     text not null,
  reason     text not null default '',
  actor_id   uuid not null,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id)
);
create table public.order_numbers (
  tenant_id uuid not null,
  branch_id uuid not null,
  last      int not null,
  primary key (tenant_id, branch_id)
);

create function app.role_at(branch uuid, wanted text[]) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m
    join public.membership_roles r on r.membership_id = m.id
    where m.tenant_id = app.tenant_id() and m.user_id = app.user_id() and m.status = 'active'
      and r.role_key = any (wanted) and (r.branch_id is null or r.branch_id = branch))
$$;
create function app.can_take_orders(branch uuid) returns boolean language sql stable
  as $$ select app.role_at(branch, array['owner','org_admin','franchise_admin','branch_manager','cashier']) $$;
create function app.can_see_orders(branch uuid) returns boolean language sql stable
  as $$ select app.can_take_orders(branch) or app.role_at(branch, array['laundry_staff','accountant']) $$;

alter table public.orders enable row level security;
alter table public.order_lines enable row level security;
alter table public.order_events enable row level security;
alter table public.order_numbers enable row level security;
revoke all on public.orders, public.order_lines, public.order_events, public.order_numbers
  from anon, authenticated;
grant select on public.orders, public.order_lines, public.order_events to app_user;
create policy read on public.orders for select to app_user
  using (tenant_id = app.tenant_id() and app.can_see_orders(branch_id));
create policy read on public.order_lines for select to app_user
  using (order_id in (select id from public.orders));
create policy read on public.order_events for select to app_user
  using (order_id in (select id from public.orders));

-- lines: [{"item": uuid, "quantity": "2", "price": "250"}]  price only for starting-price items
create function app.create_order(branch uuid, customer uuid, lines jsonb, weight numeric, note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  shop uuid := app.tenant_id();
  new_id uuid := gen_random_uuid();
  code text; seq int; line jsonb; item public.price_items; qty numeric; price numeric;
begin
  if not app.can_take_orders(branch) then raise exception 'not allowed' using errcode = '42501'; end if;
  select b.code into code from public.branches b where b.id = branch and b.tenant_id = shop and b.active;
  if code is null
     or not exists (select 1 from public.customers c where c.id = customer and c.tenant_id = shop)
     or coalesce(jsonb_array_length(lines), 0) = 0 then
    raise exception 'invalid order' using errcode = '22023';
  end if;

  insert into public.order_numbers as n (tenant_id, branch_id, last) values (shop, branch, 1)
    on conflict (tenant_id, branch_id) do update set last = n.last + 1 returning n.last into seq;
  insert into public.orders (id, tenant_id, branch_id, customer_id, order_no, weight_kg, notes, created_by)
    values (new_id, shop, branch, customer, code || '-' || lpad(seq::text, 5, '0'), weight,
            coalesce(trim(note), ''), app.user_id());

  for line in select * from jsonb_array_elements(lines) loop
    select p.* into item from public.price_items p
      where p.id = (line->>'item')::uuid and p.tenant_id = shop and p.active
        and (p.branch_id = branch or (p.branch_id is null and not exists (
             select 1 from public.price_items o
             where o.tenant_id = shop and o.branch_id = branch and o.name = p.name)));
    if not found then raise exception 'price not available here' using errcode = '22023'; end if;
    qty := (line->>'quantity')::numeric;
    if qty is null or qty <= 0 or qty > 1000 or (item.unit <> 'per_kilo' and qty <> trunc(qty)) then
      raise exception 'invalid quantity' using errcode = '22023';
    end if;
    price := item.price;
    if item.starts_at then
      price := coalesce(nullif(line->>'price', '')::numeric, item.price);
      if price < item.price then raise exception 'below the starting price' using errcode = '22023'; end if;
    end if;
    insert into public.order_lines (tenant_id, order_id, name, unit, unit_price, quantity, amount)
      values (shop, new_id, item.name, item.unit, price, qty, round(price * qty, 2));
  end loop;

  update public.orders set total =
    (select sum(amount) from public.order_lines where order_id = new_id) where id = new_id;
  insert into public.order_events (tenant_id, order_id, status, actor_id)
    values (shop, new_id, 'received', app.user_id());
  return new_id;
end $$;

create function app.next_statuses(current text, held text) returns text[]
  language sql immutable as $$
  select case current
    when 'received' then array['washing','drying','folding','ready','on_hold','cancelled']
    when 'washing'  then array['drying','folding','ready','on_hold']
    when 'drying'   then array['folding','ready','on_hold']
    when 'folding'  then array['ready','on_hold']
    when 'ready'    then array['claimed','rewash','on_hold']
    when 'claimed'  then array['rewash']
    when 'rewash'   then array['washing','drying','folding','ready','on_hold']
    when 'on_hold'  then array[held] || case when held = 'received' then array['cancelled'] else '{}'::text[] end
    else '{}'::text[] end
$$;

create function app.set_order_status(target uuid, new_status text, why text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = target and tenant_id = app.tenant_id() for update;
  if not found or not (app.can_take_orders(o.branch_id) or app.role_at(o.branch_id, array['laundry_staff'])) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- laundry staff move the work along, but do not hand over or cancel
  if new_status in ('claimed','cancelled') and not app.can_take_orders(o.branch_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not coalesce(new_status = any (app.next_statuses(o.status, o.held_from)), false) then
    raise exception 'status change not allowed' using errcode = '22023';
  end if;
  if new_status in ('on_hold','rewash','cancelled') and length(trim(coalesce(why, ''))) = 0 then
    raise exception 'reason required' using errcode = '22023';
  end if;
  update public.orders set status = new_status,
    held_from = case when new_status = 'on_hold' then o.status end where id = target;
  insert into public.order_events (tenant_id, order_id, status, reason, actor_id)
    values (o.tenant_id, o.id, new_status, coalesce(left(trim(why), 300), ''), app.user_id());
end $$;

revoke execute on all functions in schema app from public;
grant execute on all functions in schema app to app_user;
