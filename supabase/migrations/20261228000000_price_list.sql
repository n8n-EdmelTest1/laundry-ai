-- Price list. A row with a branch replaces the all-branches row of the same name there.
create table public.price_items (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.organizations(id),
  branch_id   uuid,
  name        text not null check (length(trim(name)) between 1 and 80),
  category    text not null check (category in ('full_service','self_service','comforter','special','extra')),
  unit        text not null check (unit in ('per_load','per_piece','per_kilo')),
  price       numeric(12,2) not null check (price >= 0),
  max_kg      numeric(10,3) check (max_kg > 0),
  starts_at   boolean not null default false,  -- true: price is the lowest staff may charge
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id),
  unique nulls not distinct (tenant_id, branch_id, name)
);
alter table public.price_items enable row level security;
revoke all on public.price_items from anon, authenticated;
grant select, insert on public.price_items to app_user;
grant update (price, max_kg, active) on public.price_items to app_user;

create policy read on public.price_items for select to app_user
  using (tenant_id = app.tenant_id() and app.is_member()
         and (branch_id is null or app.can_see_branch(branch_id)));
create policy add on public.price_items for insert to app_user
  with check (tenant_id = app.tenant_id() and app.is_admin());
create policy edit on public.price_items for update to app_user
  using (tenant_id = app.tenant_id() and app.is_admin())
  with check (tenant_id = app.tenant_id() and app.is_admin());

create trigger audit after insert or update or delete on public.price_items
  for each row execute function app.write_audit();
