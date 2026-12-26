begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(8);

insert into auth.users (id, email)
  select ('00000000-0000-0000-0000-0000000000c' || n)::uuid, 'c' || n || '@t.local' from generate_series(1,3) n;
insert into organizations (id, name) values
  ('10000000-0000-0000-0000-0000000000ca','A'), ('10000000-0000-0000-0000-0000000000cb','B');
insert into branches (id, tenant_id, code, name) values
  ('20000000-0000-0000-0000-0000000000c1','10000000-0000-0000-0000-0000000000ca','C1','one'),
  ('20000000-0000-0000-0000-0000000000c2','10000000-0000-0000-0000-0000000000ca','C2','two');
-- c1 owner A, c2 cashier at A branch one, c3 owner B
insert into memberships (id, tenant_id, user_id)
  select ('30000000-0000-0000-0000-0000000000c' || n)::uuid,
    ('10000000-0000-0000-0000-0000000000c' || case n when 3 then 'b' else 'a' end)::uuid,
    ('00000000-0000-0000-0000-0000000000c' || n)::uuid from generate_series(1,3) n;
insert into membership_roles (tenant_id, membership_id, role_key, branch_id) values
  ('10000000-0000-0000-0000-0000000000ca','30000000-0000-0000-0000-0000000000c1','owner',null),
  ('10000000-0000-0000-0000-0000000000ca','30000000-0000-0000-0000-0000000000c2','cashier','20000000-0000-0000-0000-0000000000c1'),
  ('10000000-0000-0000-0000-0000000000cb','30000000-0000-0000-0000-0000000000c3','owner',null);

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
create function pg_temp.add(name text, price numeric, branch text) returns text language sql as $$
  select format($q$with x as (insert into price_items (tenant_id, branch_id, name, category, unit, price)
    values ('10000000-0000-0000-0000-0000000000ca', %L, %L, 'extra', 'per_load', %s) returning 1)
    select count(*) from x$q$, '20000000-0000-0000-0000-0000000000' || branch, name, price)
$$;

select is(pg_temp.run('c1','ca', pg_temp.add('Soap', 18, null)), '1', 'owner adds a price');
select is(pg_temp.run('c1','ca', pg_temp.add('Soap', 20, 'c2')), '1', 'a branch can have its own price');
select is(pg_temp.run('c1','ca', pg_temp.add('Soap', 19, null)), '23505', 'no duplicate item');
select is(pg_temp.run('c1','ca', pg_temp.add('Bad', -1, null)), '23514', 'no negative price');
select is(pg_temp.run('c2','ca', 'select count(*) from price_items'), '1', 'cashier sees only own branch prices');
select is(pg_temp.run('c2','ca', 'with x as (update price_items set price = 1 returning 1) select count(*) from x'),
  '0', 'cashier cannot change prices');
select is(pg_temp.run('c3','ca', 'select count(*) from price_items'), '0', 'other business cannot read');
select is(pg_temp.run('c3','cb', pg_temp.add('X', 1, null)), '42501', 'other business cannot add');

select * from finish();
rollback;
