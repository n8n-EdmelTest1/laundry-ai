-- Staff accounts created by an owner. Writes go only through these checked functions.
alter table public.memberships
  add column display_name text,
  add column username text unique check (username ~ '^[a-z0-9._-]{3,30}$'),
  add column must_change_password boolean not null default false;

create function app.add_staff(new_user uuid, full_name text, login text, role text, branch uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare member uuid;
begin
  if not app.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if role not in ('branch_manager','cashier','laundry_staff','rider','inventory_manager','accountant')
     or branch is null or length(trim(full_name)) = 0 then
    raise exception 'invalid staff details' using errcode = '22023';
  end if;
  -- only an account made for this username can be attached
  if not exists (select 1 from auth.users u
                 where u.id = new_user and u.email = login || '@staff.laundryai.internal') then
    raise exception 'account does not match' using errcode = '22023';
  end if;
  insert into public.memberships (tenant_id, user_id, display_name, username, must_change_password)
    values (app.tenant_id(), new_user, trim(full_name), login, true) returning id into member;
  insert into public.membership_roles (tenant_id, membership_id, role_key, branch_id)
    values (app.tenant_id(), member, role, branch);
end $$;

-- The staff account the current admin may manage, or an error.
create function app.staff_user(member uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  select m.user_id into target from public.memberships m
  where m.id = member and m.tenant_id = app.tenant_id() and m.username is not null
    and m.user_id <> app.user_id() and app.is_admin()
    and not exists (select 1 from public.membership_roles r
                    where r.membership_id = m.id and r.role_key in ('owner','org_admin'));
  if target is null then raise exception 'not allowed' using errcode = '42501'; end if;
  return target;
end $$;

create function app.set_staff_status(member uuid, new_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.staff_user(member);
  update public.memberships set status = new_status where id = member;
end $$;

create function app.require_password_change(member uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target uuid := app.staff_user(member);
begin
  update public.memberships set must_change_password = true where id = member;
  return target;
end $$;

create function app.must_change_password() returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships
                 where user_id = app.user_id() and must_change_password)
$$;

create function app.password_changed() returns void
  language sql security definer set search_path = '' as $$
  update public.memberships set must_change_password = false where user_id = app.user_id()
$$;

revoke execute on all functions in schema app from public;
grant execute on all functions in schema app to app_user;
