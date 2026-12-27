begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(5);
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000081','b8@t.local');
insert into organizations (id, name) values ('10000000-0000-0000-0000-000000000081','A');
insert into branches (id, tenant_id, code, name, delivery_fee) values
  ('20000000-0000-0000-0000-000000000081','10000000-0000-0000-0000-000000000081','K1','one',50),
  ('20000000-0000-0000-0000-000000000082','10000000-0000-0000-0000-000000000081','K2','two',50);
insert into memberships (id, tenant_id, user_id) values
  ('30000000-0000-0000-0000-000000000081','10000000-0000-0000-0000-000000000081','00000000-0000-0000-0000-000000000081');
insert into membership_roles (tenant_id, membership_id, role_key, branch_id) values
  ('10000000-0000-0000-0000-000000000081','30000000-0000-0000-0000-000000000081','cashier','20000000-0000-0000-0000-000000000081');
create function pg_temp.run(q text) returns text language plpgsql as $$
declare n text;
begin
  perform set_config('app.user_id', '00000000-0000-0000-0000-000000000081', true);
  perform set_config('app.tenant_id', '10000000-0000-0000-0000-000000000081', true);
  execute 'set local role app_user';
  execute q into n;
  execute 'reset role';
  return coalesce(n, '');
exception when others then
  return sqlstate;
end $$;
create function pg_temp.book(branch text) returns text language sql as $$
  select format('select app.create_booking(%L, %L, %L, %L, 5, %L, %L)',
    '20000000-0000-0000-0000-0000000000' || branch, 'P', '+639990008888', 'Street', 'today', 'rule')
$$;
select is(pg_temp.run(pg_temp.book('81')), '', 'cashier books a pickup');
select is(pg_temp.run(pg_temp.book('81')), '', 'and a second one');
select is((select string_agg(fee::text, ',' order by fee) from bookings where tenant_id = '10000000-0000-0000-0000-000000000081'),
  '0.00,50.00', 'first pickup free, then charged');
select is(pg_temp.run(pg_temp.book('82')), '42501', 'not for another branch');
select is(pg_temp.run('select app.cancel_booking(gen_random_uuid())'), '42501', 'staff cannot cancel');
select * from finish();
rollback;
