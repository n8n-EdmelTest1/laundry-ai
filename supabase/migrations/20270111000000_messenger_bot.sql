alter table public.bookings drop constraint bookings_status_check;
alter table public.bookings add check (status in ('requested','booked','collected','cancelled'));
create table public.bot_sessions (
  tenant_id uuid not null references public.organizations(id),
  psid text not null,
  state jsonb not null default '{}',
  last_mid text,
  primary key (tenant_id, psid)
);
alter table public.bot_sessions enable row level security;
revoke all on public.bot_sessions from anon, authenticated;

-- The bot has its own role: it can run these functions and read no table.
create role app_bot nologin nobypassrls;
grant app_bot to postgres with set true, inherit false;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'app_server') then grant app_bot to app_server; end if;
end $$;
grant usage on schema app to app_bot;

-- Returns the saved conversation, or null when this message was already handled.
create function app.bot_begin(shop uuid, who text, mid text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.bot_sessions;
begin
  insert into public.bot_sessions (tenant_id, psid) values (shop, who) on conflict do nothing;
  select * into s from public.bot_sessions where tenant_id = shop and psid = who for update;
  if s.last_mid = mid then return null; end if;
  update public.bot_sessions set last_mid = mid where tenant_id = shop and psid = who;
  return s.state;
end $$;
create function app.bot_save(shop uuid, who text, data jsonb) returns void
language sql security definer set search_path = '' as
  $$ update public.bot_sessions set state = data where tenant_id = shop and psid = who $$;
create function app.bot_branches(shop uuid) returns table (id uuid, name text, phone text)
language sql security definer set search_path = '' as
  $$ select b.id, b.name, b.phone from public.branches b where b.tenant_id = shop and b.active order by b.code limit 12 $$;
create function app.bot_prices(shop uuid, branch uuid) returns table (name text, price numeric)
language sql security definer set search_path = '' as $$
  select x.name, x.price from (
    select distinct on (p.name) p.name, p.price, p.active, p.category from public.price_items p
    where p.tenant_id = shop and (p.branch_id is null or p.branch_id = branch)
    order by p.name, p.branch_id nulls last) x
  where x.active and x.category <> 'self_service' order by x.category = 'extra', x.name limit 20 $$;
-- Status is given only when both the ticket and the cell number match.
create function app.bot_track(shop uuid, branch uuid, ticket text, number text) returns text
language sql security definer set search_path = '' as $$
  select o.status from public.orders o join public.customers c on c.id = o.customer_id
  where o.tenant_id = shop and o.branch_id = branch and o.order_no = ticket and c.mobile = number $$;
-- A request waits for staff approval. Returns false if too many are already waiting.
create function app.bot_book(shop uuid, branch uuid, full_name text, number text, place text, kg numeric, wanted text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare b public.branches; customer uuid; amount numeric := 0; why text;
begin
  select * into b from public.branches where id = branch and tenant_id = shop and active;
  if not found then return false; end if;
  select id into customer from public.customers where tenant_id = shop and branch_id = branch and mobile = number;
  if customer is null then
    insert into public.customers (tenant_id, branch_id, name, mobile)
      values (shop, branch, left(trim(full_name), 100), number) returning id into customer;
  end if;
  if (select count(*) from public.bookings x where x.customer_id = customer and x.status = 'requested') >= 2 then
    return false;
  end if;
  if b.free_promo then why := 'free (branch promo)';
  elsif not exists (select 1 from public.bookings x where x.customer_id = customer and x.status <> 'cancelled')
    then why := 'free (first pickup)';
  else amount := b.delivery_fee; why := 'charged';
  end if;
  insert into public.bookings (tenant_id, branch_id, customer_id, address, est_kg, wanted_at, fee, fee_reason, status, booked_by)
    values (shop, branch, customer, left(trim(place), 300), kg, left(wanted, 100), amount, why, 'requested', 'Messenger');
  return true;
end $$;

create function app.approve_booking(booking uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.bookings set status = 'booked' where id = booking and tenant_id = app.tenant_id()
    and status = 'requested' and app.can_take_orders(branch_id);
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
end $$;
create or replace function app.cancel_booking(booking uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.bookings set status = 'cancelled'
    where id = booking and tenant_id = app.tenant_id() and status in ('requested','booked');
end $$;

do $$ declare f text; begin
  foreach f in array array['bot_begin(uuid,text,text)','bot_save(uuid,text,jsonb)','bot_branches(uuid)',
    'bot_prices(uuid,uuid)','bot_track(uuid,uuid,text,text)','bot_book(uuid,uuid,text,text,text,numeric,text)'] loop
    execute format('revoke execute on function app.%s from public; grant execute on function app.%s to app_bot', f, f);
  end loop;
end $$;
revoke execute on function app.approve_booking(uuid) from public;
grant execute on function app.approve_booking(uuid) to app_user;
