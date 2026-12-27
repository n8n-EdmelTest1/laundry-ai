begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(13);

insert into auth.users (id, email)
  select ('00000000-0000-0000-0000-0000000000f' || n)::uuid, 'f' || n || '@t.local' from generate_series(1,4) n;
insert into organizations (id, name) values
  ('10000000-0000-0000-0000-0000000000fa','A'), ('10000000-0000-0000-0000-0000000000fb','B');
insert into branches (id, tenant_id, code, name) values
  ('20000000-0000-0000-0000-0000000000f1','10000000-0000-0000-0000-0000000000fa','F1','one'),
  ('20000000-0000-0000-0000-0000000000f2','10000000-0000-0000-0000-0000000000fa','F2','two');
-- f1 cashier A, f2 cashier B, f3 laundry staff A, f4 rider A
insert into memberships (id, tenant_id, user_id)
  select ('30000000-0000-0000-0000-0000000000f' || n)::uuid,
    ('10000000-0000-0000-0000-0000000000f' || case n when 2 then 'b' else 'a' end)::uuid,
    ('00000000-0000-0000-0000-0000000000f' || n)::uuid from generate_series(1,4) n;
insert into membership_roles (tenant_id, membership_id, role_key, branch_id)
  select tenant_id, id, case right(id::text,1) when '3' then 'laundry_staff' when '4' then 'rider' else 'cashier' end,
    case when tenant_id = '10000000-0000-0000-0000-0000000000fa' then '20000000-0000-0000-0000-0000000000f1'::uuid end
  from memberships where id::text like '30000000-0000-0000-0000-0000000000f%';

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
create function pg_temp.add(mobile text, branch text default 'f1') returns text language sql as $$
  select format($q$with x as (insert into customers (tenant_id, branch_id, name, mobile)
    values ('10000000-0000-0000-0000-0000000000fa', %L, 'Maria', %L) returning 1) select count(*) from x$q$,
    '20000000-0000-0000-0000-0000000000' || branch, mobile)
$$;

select is(pg_temp.run('f1','fa', pg_temp.add('+639171234567')), '1', 'cashier adds a customer');
select is(pg_temp.run('f1','fa', pg_temp.add('+639171234567')), '23505', 'same mobile is refused');
select is(pg_temp.run('f3','fa', 'select count(*) from customers'), '1', 'laundry staff can read');
select is(pg_temp.run('f3','fa', pg_temp.add('+639170000000')), '1', 'laundry staff can add too');
select is(pg_temp.run('f4','fa', 'select count(*) from customers'), '0', 'rider cannot browse customers');
select is(pg_temp.run('f2','fa', 'select count(*) from customers'), '0', 'other business cannot read');
select is(pg_temp.run('f2','fb', pg_temp.add('+639170000001')), '42501', 'other business cannot add');
select is(pg_temp.run('f1','fa', 'delete from customers'), '42501', 'customers cannot be deleted');

select is(pg_temp.run('f1','fa', pg_temp.add('+639170000009', 'f2')), '42501', 'cashier cannot add to another branch');
insert into customers (tenant_id, branch_id, name, mobile) values
  ('10000000-0000-0000-0000-0000000000fa','20000000-0000-0000-0000-0000000000f2','Maria','+639175550000');
select is(pg_temp.run('f1','fa', 'select count(*) from customers'), '2', 'cashier sees only own branch list');
select is(pg_temp.run('f1','fa', pg_temp.add('+639175550000')), '1', 'the same number can register at another branch');
select is(pg_temp.run('f1','fa', $q$with x as (insert into customers (tenant_id, branch_id, name)
  values ('10000000-0000-0000-0000-0000000000fa','20000000-0000-0000-0000-0000000000f1','No Number')
  returning 1) select count(*) from x$q$), '23514', 'a mobile number is required');
select is((select count(*) from customers where promo_ok and tenant_id = '10000000-0000-0000-0000-0000000000fa'),
  0::bigint, 'nobody is opted in to promotions by default');

select * from finish();
rollback;
