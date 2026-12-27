begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(16);

insert into auth.users (id, email)
  select ('00000000-0000-0000-0000-0000000000a' || n)::uuid, 'o' || n || '@t.local' from generate_series(1,3) n;
insert into organizations (id, name) values
  ('10000000-0000-0000-0000-0000000000aa','A'), ('10000000-0000-0000-0000-0000000000ab','B');
insert into branches (id, tenant_id, code, name) values
  ('20000000-0000-0000-0000-0000000000a5','10000000-0000-0000-0000-0000000000aa','O1','one'),
  ('20000000-0000-0000-0000-0000000000a6','10000000-0000-0000-0000-0000000000aa','O2','two');
-- a1 cashier at O1, a2 laundry staff at O1, a3 owner of B
insert into memberships (id, tenant_id, user_id)
  select ('30000000-0000-0000-0000-0000000000a' || n)::uuid,
    ('10000000-0000-0000-0000-0000000000a' || case n when 3 then 'b' else 'a' end)::uuid,
    ('00000000-0000-0000-0000-0000000000a' || n)::uuid from generate_series(1,3) n;
insert into membership_roles (tenant_id, membership_id, role_key, branch_id) values
  ('10000000-0000-0000-0000-0000000000aa','30000000-0000-0000-0000-0000000000a1','cashier','20000000-0000-0000-0000-0000000000a5'),
  ('10000000-0000-0000-0000-0000000000aa','30000000-0000-0000-0000-0000000000a2','laundry_staff','20000000-0000-0000-0000-0000000000a5'),
  ('10000000-0000-0000-0000-0000000000ab','30000000-0000-0000-0000-0000000000a3','owner',null);
insert into customers (id, tenant_id, branch_id, name, mobile) values
  ('40000000-0000-0000-0000-0000000000a1','10000000-0000-0000-0000-0000000000aa','20000000-0000-0000-0000-0000000000a5','M','+639990000001'),
  ('40000000-0000-0000-0000-0000000000a2','10000000-0000-0000-0000-0000000000aa','20000000-0000-0000-0000-0000000000a6','N','+639990000002');
insert into price_items (id, tenant_id, branch_id, name, category, unit, price) values
  ('50000000-0000-0000-0000-0000000000a1','10000000-0000-0000-0000-0000000000aa',null,'Full','full_service','per_load',210),
  ('50000000-0000-0000-0000-0000000000a2','10000000-0000-0000-0000-0000000000aa','20000000-0000-0000-0000-0000000000a5','Full','full_service','per_load',250);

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
create function pg_temp.make(branch text, item text) returns text language sql as $$
  select format('select app.create_order(%L, %L, %L, 9, %L)', '20000000-0000-0000-0000-0000000000' || branch,
    '40000000-0000-0000-0000-0000000000a1',
    json_build_array(json_build_object('item', '50000000-0000-0000-0000-0000000000' || item, 'quantity', 2, 'price', 1)), '')
$$;
create function pg_temp.move(status text, why text) returns text language sql as $$
  select format('select app.set_order_status(%L, %L, %L)',
    (select id from orders where order_no = 'O1-00001' and tenant_id = '10000000-0000-0000-0000-0000000000aa'), status, why)
$$;

select is(pg_temp.run('a1','aa', pg_temp.make('a5','a1')), '22023', 'standard price refused where the branch has its own');
select ok(length(pg_temp.run('a1','aa', pg_temp.make('a5','a2'))) = 36, 'cashier creates an order');
select is((select total::text from orders where order_no = 'O1-00001' and tenant_id = '10000000-0000-0000-0000-0000000000aa'),
  '500.00', 'branch price used, typed price ignored');
select is(pg_temp.run('a1','aa', pg_temp.make('a6','a1')), '42501', 'no orders for another branch');
select is(pg_temp.run('a3','ab', 'select count(*) from orders'), '0', 'other business sees no orders');
select is(pg_temp.run('a1','aa', 'with x as (update orders set total = 0 returning 1) select count(*) from x'),
  '42501', 'totals cannot be edited directly');
select is(pg_temp.run('a2','aa', pg_temp.move('washing','')), '', 'laundry staff move the work along');
select is(pg_temp.run('a2','aa', pg_temp.move('received','')), '22023', 'cannot go backwards');
select is(pg_temp.run('a1','aa', pg_temp.move('on_hold','')), '22023', 'a hold needs a reason');
select is(pg_temp.run('a1','aa', pg_temp.move('ready','')), '', 'ready');
select is(pg_temp.run('a2','aa', pg_temp.move('claimed','')), '22023', 'unpaid order cannot be handed over');
select is(pg_temp.run('a1','aa', format('select app.record_payment(%L, 501, %L, %L)',
  (select id from orders where order_no = 'O1-00001' and tenant_id = '10000000-0000-0000-0000-0000000000aa'), 'cash', '')),
  '22023', 'cannot collect more than the balance');
select pg_temp.run('a1','aa', format('select app.record_payment(%L, 500, %L, %L)',
  (select id from orders where order_no = 'O1-00001' and tenant_id = '10000000-0000-0000-0000-0000000000aa'), 'cash', ''));
select is(pg_temp.run('a2','aa', pg_temp.move('claimed','')), '', 'paid order is handed over');
select ok(length(pg_temp.run('a2','aa', pg_temp.make('a5','a2'))) = 36, 'laundry staff can create an order');
select is(pg_temp.run('a1','aa', format('select app.set_order_status(%L, %L, %L)',
  (select id from orders where order_no = 'O1-00002' and tenant_id = '10000000-0000-0000-0000-0000000000aa'),
  'cancelled', 'x')), '42501', 'staff cannot cancel');

select is(pg_temp.run('a1','aa', replace(pg_temp.make('a5','a2'),
  '40000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a2')), '22023',
  'no order for another branch''s customer');

select * from finish();
rollback;
