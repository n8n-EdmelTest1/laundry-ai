-- Branch staff work with all of their branch's customers, orders and prices, but cannot cancel.
create or replace function app.can_take_orders(branch uuid) returns boolean language sql stable
  as $$ select app.role_at(branch, array['owner','org_admin','franchise_admin','branch_manager','cashier','laundry_staff']) $$;
create or replace function app.can_edit_customers(branch uuid) returns boolean language sql stable
  as $$ select app.role_at(branch, array['owner','org_admin','franchise_admin','branch_manager','cashier','laundry_staff']) $$;
create or replace function app.can_edit_price(target uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select app.is_admin() or (target is not null
    and app.role_at(target, array['branch_manager','cashier','laundry_staff']))
$$;

create or replace function app.set_order_status(target uuid, new_status text, why text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where id = target and tenant_id = app.tenant_id() for update;
  if not found or not (app.can_take_orders(o.branch_id) or app.role_at(o.branch_id, array['laundry_staff'])) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- only the owner or an organization admin may cancel; nobody can delete
  if new_status = 'cancelled' and not app.is_admin() then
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

