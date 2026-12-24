-- Lets a signed-in user find their own businesses before one is selected.
create function app.my_tenants() returns setof uuid
  language sql stable security definer set search_path = '' as $$
  select tenant_id from public.memberships
  where user_id = app.user_id() and status = 'active'
  order by created_at, tenant_id
$$;
revoke execute on function app.my_tenants() from public;
grant execute on function app.my_tenants() to app_user;
