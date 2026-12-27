alter table public.branches
  add column delivery_fee numeric(12,2) not null default 0 check (delivery_fee >= 0),
  add column free_promo boolean not null default false;

create table public.bookings (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  branch_id   uuid not null,
  customer_id uuid not null,
  address     text not null check (length(trim(address)) between 1 and 300),
  est_kg      numeric(10,3) check (est_kg > 0),
  wanted_at   text not null default '' check (length(wanted_at) <= 100),
  fee         numeric(12,2) not null,
  fee_reason  text not null,
  status      text not null default 'booked' check (status in ('booked','collected','cancelled')),
  order_id    uuid unique,
  booked_by   text not null,
  created_at  timestamptz not null default now(),
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id),
  foreign key (tenant_id, customer_id) references public.customers (tenant_id, id),
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id)
);
alter table public.bookings enable row level security;
revoke all on public.bookings from anon, authenticated;
grant select on public.bookings to app_user;
create policy read on public.bookings for select to app_user
  using (tenant_id = app.tenant_id() and app.can_take_orders(branch_id));

-- choice: 'rule' (first pickup free, then the branch fee, free during a promo), 'free' or 'charge'
create function app.create_booking(branch uuid, full_name text, number text, place text, kg numeric, wanted text, choice text)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.branches; customer uuid; amount numeric := 0; why text;
begin
  select * into b from public.branches where id = branch and tenant_id = app.tenant_id() and active;
  if not found or not app.can_take_orders(branch) then raise exception 'not allowed' using errcode = '42501'; end if;
  select id into customer from public.customers
    where tenant_id = b.tenant_id and branch_id = branch and mobile = number;
  if customer is null then
    insert into public.customers (tenant_id, branch_id, name, mobile)
      values (b.tenant_id, branch, trim(full_name), number) returning id into customer;
  end if;
  if choice = 'free' then why := 'free (chosen by staff)';
  elsif choice = 'charge' then amount := b.delivery_fee; why := 'charged (chosen by staff)';
  elsif b.free_promo then why := 'free (branch promo)';
  elsif not exists (select 1 from public.bookings x where x.customer_id = customer and x.status <> 'cancelled')
    then why := 'free (first pickup)';
  else amount := b.delivery_fee; why := 'charged';
  end if;
  insert into public.bookings (tenant_id, branch_id, customer_id, address, est_kg, wanted_at, fee, fee_reason, booked_by)
    values (b.tenant_id, branch, customer, trim(place), kg, left(trim(wanted), 100), amount, why, app.my_name());
end $$;

-- Links a new order to its booking and adds the fee to the order total.
create function app.attach_booking(target_order uuid, booking uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare k public.bookings; o public.orders;
begin
  select * into k from public.bookings where id = booking and tenant_id = app.tenant_id() for update;
  select * into o from public.orders where id = target_order and tenant_id = app.tenant_id();
  if k.id is null or o.id is null or not app.can_take_orders(k.branch_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if k.status <> 'booked' or k.customer_id <> o.customer_id or k.branch_id <> o.branch_id then
    raise exception 'this booking does not match the order' using errcode = '22023';
  end if;
  if k.fee > 0 then
    insert into public.order_lines (tenant_id, order_id, name, unit, unit_price, quantity, amount)
      values (o.tenant_id, o.id, 'Pickup and delivery', 'per_piece', k.fee, 1, k.fee);
    update public.orders set total = total + k.fee where id = o.id;
  end if;
  update public.bookings set status = 'collected', order_id = o.id where id = k.id;
end $$;

create function app.cancel_booking(booking uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.bookings set status = 'cancelled'
    where id = booking and tenant_id = app.tenant_id() and status = 'booked';
end $$;

revoke execute on function app.create_booking(uuid, text, text, text, numeric, text, text),
  app.attach_booking(uuid, uuid), app.cancel_booking(uuid) from public;
grant execute on function app.create_booking(uuid, text, text, text, numeric, text, text),
  app.attach_booking(uuid, uuid), app.cancel_booking(uuid) to app_user;
