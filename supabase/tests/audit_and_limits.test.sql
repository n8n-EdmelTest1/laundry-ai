begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e1','boss@t.local'),
  ('00000000-0000-0000-0000-0000000000e2','other@t.local'),
  ('00000000-0000-0000-0000-0000000000e3','l.ana@staff.laundryai.internal');
insert into organizations (id, name, max_branches, max_staff) values
  ('10000000-0000-0000-0000-0000000000ea','A',1,0), ('10000000-0000-0000-0000-0000000000eb','B',1,0);
insert into memberships (id, tenant_id, user_id) values
  ('30000000-0000-0000-0000-0000000000e1','10000000-0000-0000-0000-0000000000ea','00000000-0000-0000-0000-0000000000e1'),
  ('30000000-0000-0000-0000-0000000000e2','10000000-0000-0000-0000-0000000000eb','00000000-0000-0000-0000-0000000000e2');
insert into membership_roles (tenant_id, membership_id, role_key)
  select tenant_id, id, 'owner' from memberships where id::text like '30000000-0000-0000-0000-0000000000e%';

create function pg_temp.run(u text, t text, q text) returns text language plpgsql as $$
declare n text;
begin
  perform set_config('app.user_id', '00000000-0000-0000-0000-0000000000' || u, true);
  perform set_config('app.tenant_id', '10000000-0000-0000-0000-0000000000' || t, true);
  execute 'set local role app_user';
  execute q into n;
  execute 'reset role';
  return coalesce(n, '');
exception when others then
  return sqlstate;
end $$;

create function pg_temp.branch(code text) returns text language sql as $$
  select format($q$with x as (insert into branches (tenant_id, code, name)
    values ('10000000-0000-0000-0000-0000000000ea', %L, 'n') returning 1) select count(*) from x$q$, code)
$$;

select is(pg_temp.run('e1','ea', pg_temp.branch('E1')), '1', 'first branch is allowed');
select is(pg_temp.run('e1','ea', pg_temp.branch('E2')), 'LL001', 'branch over the limit is refused');
select is(pg_temp.run('e1','ea', $q$select app.add_staff('00000000-0000-0000-0000-0000000000e3',
  'Ana', 'l.ana', 'cashier', (select id from branches where code = 'E1'))$q$), 'LL001',
  'staff over the limit is refused');
select is(pg_temp.run('e1','ea', $q$select count(*) from audit_log where table_name = 'branches'
  and actor_id = '00000000-0000-0000-0000-0000000000e1'$q$), '1', 'the change is logged with who did it');
select is(pg_temp.run('e2','eb', $q$select count(*) from audit_log
  where tenant_id = '10000000-0000-0000-0000-0000000000ea'$q$), '0', 'another owner cannot read it');
select is(pg_temp.run('e1','ea', 'delete from audit_log'), '42501', 'the app cannot delete log entries');
select is(pg_temp.run('e1','ea', $q$update audit_log set action = 'x'$q$), '42501', 'or edit them');
select is(pg_temp.run('e1','ea', $q$insert into audit_log (tenant_id, table_name, action)
  values ('10000000-0000-0000-0000-0000000000ea','x','x')$q$), '42501', 'or forge them');
select is(pg_temp.run('e1','ea', 'update organizations set max_branches = 99'), '42501',
  'an owner cannot raise their own limit');

select * from finish();
rollback;
