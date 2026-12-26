-- Phase 2: customer records, shared by all branches of one business.
create function app.has_role(wanted text[]) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m
    join public.membership_roles r on r.membership_id = m.id
    where m.tenant_id = app.tenant_id() and m.user_id = app.user_id()
      and m.status = 'active' and r.role_key = any (wanted))
$$;
create function app.can_edit_customers() returns boolean language sql stable
  as $$ select app.has_role(array['owner','org_admin','franchise_admin','branch_manager','cashier']) $$;
create function app.can_see_customers() returns boolean language sql stable
  as $$ select app.can_edit_customers() or app.has_role(array['laundry_staff']) $$;
revoke execute on function app.has_role(text[]), app.can_edit_customers(), app.can_see_customers() from public;
grant execute on function app.has_role(text[]), app.can_edit_customers(), app.can_see_customers() to app_user;

create table public.customers (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.organizations(id),
  name       text not null check (length(trim(name)) between 1 and 100),
  mobile     text check (mobile ~ '^\+639[0-9]{9}$'),
  notes      text not null default '' check (length(notes) <= 1000),
  created_at timestamptz not null default now(),
  unique (tenant_id, mobile),
  unique (tenant_id, id)
);
create table public.customer_addresses (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  customer_id uuid not null,
  label       text not null default 'Home' check (length(label) between 1 and 30),
  address     text not null check (length(trim(address)) between 1 and 300),
  created_at  timestamptz not null default now(),
  foreign key (tenant_id, customer_id) references public.customers (tenant_id, id)
);
create index on public.customer_addresses (tenant_id, customer_id);

alter table public.customers enable row level security;
alter table public.customer_addresses enable row level security;
revoke all on public.customers, public.customer_addresses from anon, authenticated;
grant select, insert on public.customers, public.customer_addresses to app_user;
grant update (name, mobile, notes) on public.customers to app_user;

create policy read on public.customers for select to app_user
  using (tenant_id = app.tenant_id() and app.can_see_customers());
create policy add on public.customers for insert to app_user
  with check (tenant_id = app.tenant_id() and app.can_edit_customers());
create policy edit on public.customers for update to app_user
  using (tenant_id = app.tenant_id() and app.can_edit_customers())
  with check (tenant_id = app.tenant_id() and app.can_edit_customers());
create policy read on public.customer_addresses for select to app_user
  using (tenant_id = app.tenant_id() and app.can_see_customers());
create policy add on public.customer_addresses for insert to app_user
  with check (tenant_id = app.tenant_id() and app.can_edit_customers());

create trigger audit after insert or update or delete on public.customers
  for each row execute function app.write_audit();
create trigger audit after insert or update or delete on public.customer_addresses
  for each row execute function app.write_audit();
