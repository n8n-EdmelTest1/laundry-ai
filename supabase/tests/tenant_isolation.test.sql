begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(12);

-- Two businesses. u1 owns A, u2 owns B, u3 is a cashier at A's first branch only.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001','a@test.local'),
  ('00000000-0000-0000-0000-000000000002','b@test.local'),
  ('00000000-0000-0000-0000-000000000003','c@test.local');
insert into organizations (id, name) values
  ('10000000-0000-0000-0000-00000000000a','Shop A'),
  ('10000000-0000-0000-0000-00000000000b','Shop B');
insert into branches (id, tenant_id, code, name) values
  ('20000000-0000-0000-0000-0000000000a1','10000000-0000-0000-0000-00000000000a','A1','A Main'),
  ('20000000-0000-0000-0000-0000000000a2','10000000-0000-0000-0000-00000000000a','A2','A Two'),
  ('20000000-0000-0000-0000-0000000000b1','10000000-0000-0000-0000-00000000000b','B1','B Main');
insert into memberships (id, tenant_id, user_id) values
  ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-000000000002'),
  ('30000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-000000000003');
insert into membership_roles (tenant_id, membership_id, role_key, branch_id) values
  ('10000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-000000000001','owner',null),
  ('10000000-0000-0000-0000-00000000000b','30000000-0000-0000-0000-000000000002','owner',null),
  ('10000000-0000-0000-0000-00000000000a','30000000-0000-0000-0000-000000000003','cashier','20000000-0000-0000-0000-0000000000a1');

-- Runs one statement as the app, for a given user and business.
-- Returns the number it selects, or the error code if it is refused.
create function pg_temp.run(u int, t text, q text) returns text language plpgsql as $$
declare n bigint;
begin
  perform set_config('app.user_id', '00000000-0000-0000-0000-00000000000' || u, true);
  perform set_config('app.tenant_id', '10000000-0000-0000-0000-00000000000' || t, true);
  execute 'set local role app_user';
  execute q into n;
  execute 'reset role';
  return n::text;
exception when others then
  return sqlstate;
end $$;

select is(pg_temp.run(1,'a','select count(*) from branches'), '2', 'owner A sees A branches');
select is(pg_temp.run(2,'b','select count(*) from branches'), '1', 'owner B sees B branches');
select is(pg_temp.run(1,'b','select count(*) from branches'), '0', 'owner A cannot switch to B');
select is(pg_temp.run(1,'b','select count(*) from organizations'), '0', 'owner A cannot read B');
select is(pg_temp.run(1,'a','select count(*) from memberships'), '2', 'owner A sees only A members');
select is(pg_temp.run(3,'a','select count(*) from branches'), '1', 'cashier sees only own branch');
select is(pg_temp.run(3,'a','select count(*) from memberships'), '1', 'cashier sees only self');
select is(pg_temp.run(1,'a',$q$with x as (update branches set name='x'
  where code='B1' returning 1) select count(*) from x$q$), '0', 'owner A cannot edit B');
select is(pg_temp.run(1,'a',$q$with x as (insert into branches (tenant_id,code,name)
  values ('10000000-0000-0000-0000-00000000000b','ZZ','z') returning 1)
  select count(*) from x$q$), '42501', 'owner A cannot add a branch to B');
select is(pg_temp.run(3,'a',$q$with x as (insert into branches (tenant_id,code,name)
  values ('10000000-0000-0000-0000-00000000000a','A3','z') returning 1)
  select count(*) from x$q$), '42501', 'cashier cannot add a branch');
select is((select count(*) from pg_tables where schemaname='public' and not rowsecurity),
  0::bigint, 'every public table has RLS on');

select is(pg_temp.run(3,'a',$q$with x as (update branches set name='x'
  returning 1) select count(*) from x$q$), '0', 'cashier cannot rename a branch');

select * from finish();
rollback;
