begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(3);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000071','m7@t.local'), ('00000000-0000-0000-0000-000000000072','c7@t.local');
insert into organizations (id, name) values ('10000000-0000-0000-0000-000000000071','A');
insert into branches (id, tenant_id, code, name) values
  ('20000000-0000-0000-0000-000000000071','10000000-0000-0000-0000-000000000071','S1','one');
insert into memberships (id, tenant_id, user_id) values
  ('30000000-0000-0000-0000-000000000071','10000000-0000-0000-0000-000000000071','00000000-0000-0000-0000-000000000071'),
  ('30000000-0000-0000-0000-000000000072','10000000-0000-0000-0000-000000000071','00000000-0000-0000-0000-000000000072');
insert into membership_roles (tenant_id, membership_id, role_key, branch_id) values
  ('10000000-0000-0000-0000-000000000071','30000000-0000-0000-0000-000000000071','branch_manager','20000000-0000-0000-0000-000000000071'),
  ('10000000-0000-0000-0000-000000000071','30000000-0000-0000-0000-000000000072','cashier','20000000-0000-0000-0000-000000000071');

create function pg_temp.run(u text, q text) returns text language plpgsql as $$
declare n text;
begin
  perform set_config('app.user_id', '00000000-0000-0000-0000-0000000000' || u, true);
  perform set_config('app.tenant_id', '10000000-0000-0000-0000-000000000071', true);
  execute 'set local role app_user';
  execute q into n;
  execute 'reset role';
  return coalesce(n, '');
exception when others then
  return sqlstate;
end $$;
create function pg_temp.send(u text) returns text language sql as $$
  select pg_temp.run(u, format($q$with x as (insert into sms_campaigns (tenant_id, branch_id, message, recipients, sent_by)
    values ('10000000-0000-0000-0000-000000000071','20000000-0000-0000-0000-000000000071','hi',1,%L)
    returning 1) select count(*) from x$q$, '00000000-0000-0000-0000-0000000000' || u))
$$;

select is(pg_temp.send('71'), '1', 'manager can send');
select is(pg_temp.send('72'), '42501', 'cashier cannot send');
select is(pg_temp.run('72', 'select count(*) from sms_campaigns'), '0', 'cashier cannot read the send log');

select * from finish();
rollback;
