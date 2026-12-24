begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(8);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1','boss-a@t.local'),
  ('00000000-0000-0000-0000-0000000000d2','boss-b@t.local'),
  ('00000000-0000-0000-0000-0000000000d3','t.juan@staff.laundryai.internal');
insert into organizations (id, name) values
  ('10000000-0000-0000-0000-0000000000da','A'), ('10000000-0000-0000-0000-0000000000db','B');
insert into branches (id, tenant_id, code, name) values
  ('20000000-0000-0000-0000-0000000000da','10000000-0000-0000-0000-0000000000da','DA','a'),
  ('20000000-0000-0000-0000-0000000000db','10000000-0000-0000-0000-0000000000db','DB','b');
insert into memberships (id, tenant_id, user_id) values
  ('30000000-0000-0000-0000-0000000000d1','10000000-0000-0000-0000-0000000000da','00000000-0000-0000-0000-0000000000d1'),
  ('30000000-0000-0000-0000-0000000000d2','10000000-0000-0000-0000-0000000000db','00000000-0000-0000-0000-0000000000d2');
insert into membership_roles (tenant_id, membership_id, role_key)
  select tenant_id, id, 'owner' from memberships where id::text like '30000000-0000-0000-0000-0000000000d%';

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

create function pg_temp.add(role text, branch text) returns text language sql as $$
  select format('select app.add_staff(%L, %L, %L, %L, %L)', '00000000-0000-0000-0000-0000000000d3',
    'Juan', 't.juan', role, '20000000-0000-0000-0000-0000000000' || branch)
$$;

select is(pg_temp.run('d1','da', pg_temp.add('owner','da')), '22023', 'cannot create another owner');
select is(pg_temp.run('d1','da', pg_temp.add('cashier','db')), '23503', 'cannot use another business''s branch');
select is(pg_temp.run('d2','da', pg_temp.add('cashier','da')), '42501', 'outsider cannot add staff');
select is(pg_temp.run('d1','da', pg_temp.add('cashier','da')), '', 'owner adds a cashier');
select set_config('test.member', (select id::text from memberships where username = 't.juan'), true);
select is(pg_temp.run('d3','da', pg_temp.add('cashier','da')), '42501', 'cashier cannot add staff');
select is(pg_temp.run('d2','db', format('select app.set_staff_status(%L, %L)',
  current_setting('test.member'), 'disabled')), '42501', 'owner B cannot disable A staff');
select is(pg_temp.run('d1','da', format('select app.set_staff_status(%L, %L)',
  current_setting('test.member'), 'disabled')), '', 'owner disables the cashier');
select is(pg_temp.run('d3','da', 'select count(*) from branches'), '0', 'disabled staff sees nothing');

select * from finish();
rollback;
