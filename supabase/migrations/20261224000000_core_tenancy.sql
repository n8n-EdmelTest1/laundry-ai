-- Core multi-tenant tables and row level security (Phase 1, unit 2)
-- Rollback: drop schema app cascade; drop table public.membership_roles, public.roles,
--   public.memberships, public.branches, public.organizations; drop role app_user;

create table public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  status     text not null default 'trial' check (status in ('trial','active','suspended')),
  timezone   text not null default 'Asia/Manila',
  created_at timestamptz not null default now()
);

create table public.branches (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.organizations(id),
  code       text not null check (code ~ '^[A-Z0-9]{2,8}$'),
  name       text not null check (length(trim(name)) > 0),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, code),
  unique (tenant_id, id)
);

create table public.memberships (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.organizations(id),
  user_id    uuid not null references auth.users(id),
  status     text not null default 'active' check (status in ('invited','active','disabled')),
  created_at timestamptz not null default now(),
  unique (tenant_id, user_id),
  unique (tenant_id, id)
);

create table public.roles (
  key  text primary key,
  name text not null
);
insert into public.roles (key, name) values
  ('owner','Business Owner'), ('org_admin','Organization Administrator'),
  ('franchise_admin','Franchise Administrator'), ('branch_manager','Branch Manager'),
  ('cashier','Cashier'), ('laundry_staff','Laundry Staff'), ('rider','Rider'),
  ('inventory_manager','Inventory Manager'), ('accountant','Accountant');

-- branch_id null means the role applies to every branch
create table public.membership_roles (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null,
  membership_id uuid not null,
  role_key      text not null references public.roles(key),
  branch_id     uuid,
  foreign key (tenant_id, membership_id) references public.memberships (tenant_id, id),
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id),
  unique nulls not distinct (membership_id, role_key, branch_id)
);

-- The application server connects as a member of this role. It cannot bypass RLS.
create role app_user nologin nobypassrls;
grant app_user to postgres with set true, inherit false;

create schema app;
grant usage on schema app to app_user;

create function app.user_id() returns uuid language sql stable
  as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
create function app.tenant_id() returns uuid language sql stable
  as $$ select nullif(current_setting('app.tenant_id', true), '')::uuid $$;

create function app.is_member() returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m
    where m.tenant_id = app.tenant_id() and m.user_id = app.user_id() and m.status = 'active')
$$;

create function app.is_admin() returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m
    join public.membership_roles r on r.membership_id = m.id
    where m.tenant_id = app.tenant_id() and m.user_id = app.user_id() and m.status = 'active'
      and r.role_key in ('owner','org_admin') and r.branch_id is null)
$$;

create function app.can_see_branch(target uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships m
    join public.membership_roles r on r.membership_id = m.id
    where m.tenant_id = app.tenant_id() and m.user_id = app.user_id() and m.status = 'active'
      and (r.branch_id is null or r.branch_id = target))
$$;

revoke execute on all functions in schema app from public;
grant execute on all functions in schema app to app_user;

alter table public.organizations    enable row level security;
alter table public.branches         enable row level security;
alter table public.memberships      enable row level security;
alter table public.roles            enable row level security;
alter table public.membership_roles enable row level security;

-- Browsers get no direct table access; everything goes through our server.
revoke all on public.organizations, public.branches, public.memberships,
  public.roles, public.membership_roles from anon, authenticated;

grant select on public.organizations, public.memberships, public.roles,
  public.membership_roles to app_user;
grant select, insert, update on public.branches to app_user;

create policy org_read on public.organizations for select to app_user
  using (id = app.tenant_id() and app.is_member());
create policy roles_read on public.roles for select to app_user using (true);
create policy membership_read on public.memberships for select to app_user
  using (tenant_id = app.tenant_id() and app.is_member()
         and (user_id = app.user_id() or app.is_admin()));
create policy membership_role_read on public.membership_roles for select to app_user
  using (tenant_id = app.tenant_id() and app.is_member()
         and (app.is_admin() or membership_id in
              (select id from public.memberships where user_id = app.user_id())));
create policy branch_read on public.branches for select to app_user
  using (tenant_id = app.tenant_id() and app.can_see_branch(id));
create policy branch_insert on public.branches for insert to app_user
  with check (tenant_id = app.tenant_id() and app.is_admin());
create policy branch_update on public.branches for update to app_user
  using (tenant_id = app.tenant_id() and app.is_admin())
  with check (tenant_id = app.tenant_id() and app.is_admin());
