-- Only the owner changes prices.
create or replace function app.can_edit_price(target uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select app.role_at(null, array['owner'])
$$;
-- Who added a customer, and when an order was handed over.
alter table public.customers add column added_by text;
alter table public.orders add column completed_at timestamptz;
create function app.stamp_added_by() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.added_by := (select display_name from public.memberships
    where tenant_id = new.tenant_id and user_id = app.user_id());
  return new;
end $$;
create function app.stamp_completed() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'claimed' then new.completed_at := now();
  elsif new.status = 'rewash' then new.completed_at := null;
  end if;
  return new;
end $$;
revoke execute on function app.stamp_added_by(), app.stamp_completed() from public;
create trigger added_by before insert on public.customers for each row execute function app.stamp_added_by();
create trigger completed before update of status on public.orders for each row execute function app.stamp_completed();
update public.orders o set completed_at = (select max(e.created_at) from public.order_events e
  where e.order_id = o.id and e.status = 'claimed') where o.status = 'claimed';
