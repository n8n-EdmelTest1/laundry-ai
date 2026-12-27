begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(4);
insert into organizations (id, name) values ('10000000-0000-0000-0000-000000000091','A');
insert into branches (id, tenant_id, code, name) values
  ('20000000-0000-0000-0000-000000000091','10000000-0000-0000-0000-000000000091','B9','one');
create function pg_temp.run(q text) returns text language plpgsql as $$
declare n text;
begin
  execute 'set local role app_bot';
  execute q into n;
  execute 'reset role';
  return coalesce(n, '');
exception when others then
  return sqlstate;
end $$;
create function pg_temp.book() returns text language sql as $$
  select pg_temp.run($q$select app.bot_book('10000000-0000-0000-0000-000000000091',
    '20000000-0000-0000-0000-000000000091','Bot Person','+639990009999','Street',3,'Tomorrow 9 AM')$q$)
$$;
select is(pg_temp.book(), 'true', 'bot can request a pickup');
select is((select status from bookings where booked_by = 'Messenger' and tenant_id = '10000000-0000-0000-0000-000000000091'),
  'requested', 'it waits for staff approval');
select is(pg_temp.run('select count(*) from customers'), '42501', 'bot cannot read customer records');
select is((select pg_temp.book() || pg_temp.book()), 'truefalse', 'repeat requests are limited');
select * from finish();
rollback;
