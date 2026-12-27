alter table public.customers drop constraint customers_tenant_id_mobile_key;
alter table public.customers add unique (tenant_id, branch_id, mobile);

-- Append-only. A mistake is corrected by a negative (void) row, never by editing.
create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  branch_id   uuid not null,
  order_id    uuid not null,
  amount      numeric(12,2) not null check (amount <> 0),
  method      text not null check (method in ('cash','gcash','maya','bank')),
  note        text not null default '',
  voids       uuid unique references public.payments(id),
  received_by text not null,
  created_at  timestamptz not null default now(),
  foreign key (tenant_id, order_id) references public.orders (tenant_id, id)
);
alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select on public.payments to app_user;
create policy read on public.payments for select to app_user
  using (order_id in (select id from public.orders));

create function app.paid(target uuid) returns numeric language sql stable security definer set search_path = '' as
  $$ select coalesce(sum(amount), 0) from public.payments where order_id = target $$;
create function app.my_name() returns text language sql stable security definer set search_path = '' as
  $$ select coalesce((select display_name from public.memberships
       where tenant_id = app.tenant_id() and user_id = app.user_id()), 'Unknown') $$;

create function app.record_payment(target uuid, value numeric, how text, memo text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = target and tenant_id = app.tenant_id() for update;
  if not found or not app.can_take_orders(o.branch_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if o.status = 'cancelled' or value is null or value <= 0 or value > o.total - app.paid(o.id) then
    raise exception 'amount is more than the balance, or not valid' using errcode = '22023';
  end if;
  insert into public.payments (tenant_id, branch_id, order_id, amount, method, note, received_by)
    values (o.tenant_id, o.branch_id, o.id, value, how, coalesce(left(memo, 100), ''), app.my_name());
end $$;

create function app.void_payment(target uuid, why text)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.payments;
begin
  select * into p from public.payments where id = target and tenant_id = app.tenant_id();
  if not found or not app.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p.amount < 0 or length(trim(coalesce(why, ''))) = 0
     or exists (select 1 from public.payments where voids = p.id) then
    raise exception 'give a reason; a payment can be voided once' using errcode = '22023';
  end if;
  insert into public.payments (tenant_id, branch_id, order_id, amount, method, note, voids, received_by)
    values (p.tenant_id, p.branch_id, p.order_id, -p.amount, p.method, left(trim(why), 100), p.id, app.my_name());
end $$;

-- Pay before release (the owner may release on credit). A paid order must be voided before cancelling.
create function app.check_payment_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'claimed' and app.paid(new.id) < new.total and not app.is_admin() then
    raise exception 'collect the balance first' using errcode = '22023';
  end if;
  if new.status = 'cancelled' and app.paid(new.id) <> 0 then
    raise exception 'void the payment first' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger payment_rule before update of status on public.orders
  for each row execute function app.check_payment_status();

revoke execute on function app.paid(uuid), app.my_name(), app.record_payment(uuid, numeric, text, text),
  app.void_payment(uuid, text), app.check_payment_status() from public;
grant execute on function app.paid(uuid), app.record_payment(uuid, numeric, text, text), app.void_payment(uuid, text) to app_user;
