begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(6);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b9','m@t.local');
insert into organizations (id, name) values ('10000000-0000-0000-0000-0000000000b9','A');
insert into branches (id, tenant_id, code, name) values
  ('20000000-0000-0000-0000-0000000000b8','10000000-0000-0000-0000-0000000000b9','M1','mall'),
  ('20000000-0000-0000-0000-0000000000b7','10000000-0000-0000-0000-0000000000b9','M2','street');
insert into memberships (id, tenant_id, user_id) values
  ('30000000-0000-0000-0000-0000000000b9','10000000-0000-0000-0000-0000000000b9','00000000-0000-0000-0000-0000000000b9');
insert into membership_roles (tenant_id, membership_id, role_key, branch_id) values
  ('10000000-0000-0000-0000-0000000000b9','30000000-0000-0000-0000-0000000000b9','branch_manager','20000000-0000-0000-0000-0000000000b8');
insert into price_items (tenant_id, name, category, unit, price) values
  ('10000000-0000-0000-0000-0000000000b9','Wash','self_service','per_load',70);

create function pg_temp.run(q text) returns text language plpgsql as $$
declare n text;
begin
  perform set_config('app.user_id', '00000000-0000-0000-0000-0000000000b9', true);
  perform set_config('app.tenant_id', '10000000-0000-0000-0000-0000000000b9', true);
  execute 'set local role app_user';
  execute q into n;
  execute 'reset role';
  return coalesce(n, '');
exception when others then
  return sqlstate;
end $$;
create function pg_temp.add(branch text) returns text language sql as $$
  select format($q$with x as (insert into price_items (tenant_id, branch_id, name, category, unit, price)
    values ('10000000-0000-0000-0000-0000000000b9', %L, 'Wash', 'self_service', 'per_load', 90) returning 1)
    select count(*) from x$q$, '20000000-0000-0000-0000-0000000000' || branch)
$$;

select is(pg_temp.run(pg_temp.add('b8')), '1', 'manager sets a price for own branch');
select is(pg_temp.run(pg_temp.add('b7')), '42501', 'but not for another branch');
select is(pg_temp.run('with x as (update price_items set price = 1 where branch_id is null returning 1) select count(*) from x'),
  '0', 'manager cannot change the standard price');
select is(pg_temp.run('with x as (delete from price_items where branch_id is null returning 1) select count(*) from x'),
  '0', 'standard prices cannot be deleted');
select is(pg_temp.run('with x as (delete from price_items where branch_id is not null returning 1) select count(*) from x'),
  '1', 'manager returns own branch to standard');
select is((select price from price_items where tenant_id = '10000000-0000-0000-0000-0000000000b9'),
  70.00, 'standard price unchanged');

select * from finish();
rollback;
