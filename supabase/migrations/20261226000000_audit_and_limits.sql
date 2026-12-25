-- Audit log (written only by triggers) and plan limits.
create table public.audit_log (
  id         bigint generated always as identity primary key,
  tenant_id  uuid not null references public.organizations(id),
  actor_id   uuid,
  table_name text not null,
  action     text not null,
  before     jsonb,
  after      jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_log (tenant_id, id desc);
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to app_user;
create policy audit_read on public.audit_log for select to app_user
  using (tenant_id = app.tenant_id() and app.is_admin());

create function app.write_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare old_row jsonb; new_row jsonb;
begin
  if tg_op <> 'INSERT' then old_row := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then new_row := to_jsonb(new); end if;
  if old_row is not distinct from new_row then return null; end if;
  insert into public.audit_log (tenant_id, actor_id, table_name, action, before, after)
  values ((coalesce(new_row, old_row)->>'tenant_id')::uuid, app.user_id(), tg_table_name, tg_op, old_row, new_row);
  return null;
end $$;

alter table public.organizations
  add column max_branches int not null default 2 check (max_branches >= 0),
  add column max_staff    int not null default 10 check (max_staff >= 0);

-- AFTER triggers, so permission checks run first. The row lock stops two requests
-- from both taking the last place.
create function app.check_branch_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare allowed int;
begin
  if not new.active or (tg_op = 'UPDATE' and old.active) then return null; end if;
  select max_branches into allowed from public.organizations where id = new.tenant_id for update;
  if (select count(*) from public.branches where tenant_id = new.tenant_id and active) > allowed then
    raise exception 'branch limit reached' using errcode = 'LL001';
  end if;
  return null;
end $$;

create function app.check_staff_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare allowed int;
begin
  if new.username is null or new.status <> 'active'
     or (tg_op = 'UPDATE' and old.status = 'active') then return null; end if;
  select max_staff into allowed from public.organizations where id = new.tenant_id for update;
  if (select count(*) from public.memberships
      where tenant_id = new.tenant_id and username is not null and status = 'active') > allowed then
    raise exception 'staff limit reached' using errcode = 'LL001';
  end if;
  return null;
end $$;

revoke execute on function app.write_audit(), app.check_branch_limit(), app.check_staff_limit() from public;

create trigger audit after insert or update or delete on public.branches
  for each row execute function app.write_audit();
create trigger audit after insert or update or delete on public.memberships
  for each row execute function app.write_audit();
create trigger audit after insert or update or delete on public.membership_roles
  for each row execute function app.write_audit();
create trigger plan_limit after insert or update on public.branches
  for each row execute function app.check_branch_limit();
create trigger plan_limit after insert or update on public.memberships
  for each row execute function app.check_staff_limit();
