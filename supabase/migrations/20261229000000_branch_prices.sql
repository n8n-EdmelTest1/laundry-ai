-- Branch managers may set prices for their own branch. Standard prices stay with owners.
create function app.can_edit_price(target uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select app.is_admin() or (target is not null and exists (
    select 1 from public.memberships m
    join public.membership_roles r on r.membership_id = m.id
    where m.tenant_id = app.tenant_id() and m.user_id = app.user_id() and m.status = 'active'
      and r.role_key = 'branch_manager' and (r.branch_id is null or r.branch_id = target)))
$$;
revoke execute on function app.can_edit_price(uuid) from public;
grant execute on function app.can_edit_price(uuid) to app_user;

drop policy add on public.price_items;
drop policy edit on public.price_items;
create policy add on public.price_items for insert to app_user
  with check (tenant_id = app.tenant_id() and app.can_edit_price(branch_id));
create policy edit on public.price_items for update to app_user
  using (tenant_id = app.tenant_id() and app.can_edit_price(branch_id))
  with check (tenant_id = app.tenant_id() and app.can_edit_price(branch_id));

-- Removing a branch price returns that branch to the standard price.
grant delete on public.price_items to app_user;
create policy remove on public.price_items for delete to app_user
  using (tenant_id = app.tenant_id() and branch_id is not null and app.can_edit_price(branch_id));
