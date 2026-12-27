-- LOCAL TEST DATA ONLY. Never run this against an online database.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'app_server') then
    create role app_server login noinherit nobypassrls password 'local_dev_only';
  end if;
end $$;
grant app_user to app_server;
grant app_bot to app_server;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new)
select '00000000-0000-0000-0000-000000000000', u.id::uuid, 'authenticated', 'authenticated', u.email,
  extensions.crypt('Laundry123!', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
from (values ('a0000000-0000-4000-8000-000000000001', 'owner@cleanwave.test'),
             ('a0000000-0000-4000-8000-000000000002', 'owner@freshfold.test'),
             ('a0000000-0000-4000-8000-000000000003', 'cashier@cleanwave.test'),
             ('a0000000-0000-4000-8000-000000000004', 'manager@cleanwave.test')) as u(id, email);

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select id::text, id, jsonb_build_object('sub', id::text, 'email', email), 'email', now(), now(), now()
from auth.users where email like '%.test';

insert into public.organizations (id, name) values
  ('b0000000-0000-4000-8000-000000000001', 'CleanWave Laundry'),
  ('b0000000-0000-4000-8000-000000000002', 'FreshFold Laundry');
insert into public.branches (tenant_id, code, name) values
  ('b0000000-0000-4000-8000-000000000001', 'CW1', 'CleanWave Main (SM Nuvali)'),
  ('b0000000-0000-4000-8000-000000000001', 'CW2', 'CleanWave SM MOA Branch'),
  ('b0000000-0000-4000-8000-000000000002', 'FF1', 'FreshFold Main');
insert into public.memberships (id, tenant_id, user_id) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002');
insert into public.membership_roles (tenant_id, membership_id, role_key)
select tenant_id, id, 'owner' from public.memberships;

-- A cashier limited to CleanWave Main
insert into public.memberships (id, tenant_id, user_id) values
  ('c0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003');
insert into public.membership_roles (tenant_id, membership_id, role_key, branch_id)
select tenant_id, 'c0000000-0000-4000-8000-000000000003', 'cashier', id from public.branches where code = 'CW1';

update public.memberships set display_name = 'CleanWave Owner' where id = 'c0000000-0000-4000-8000-000000000001';
update public.memberships set display_name = 'FreshFold Owner' where id = 'c0000000-0000-4000-8000-000000000002';
update public.memberships set display_name = 'Sample Cashier' where id = 'c0000000-0000-4000-8000-000000000003';

insert into public.customers (tenant_id, branch_id, name, mobile)
select b.tenant_id, b.id, v.name, v.mobile from (values
  ('CW1', 'Maria Santos', '+639170000001'),
  ('CW2', 'Liza Cruz', '+639170000003'),
  ('FF1', 'Jose Reyes', '+639170000002')) as v(code, name, mobile)
join public.branches b on b.code = v.code;

-- Sample prices from one shop's list. Owners change these; nothing in the app assumes them.
insert into public.price_items (tenant_id, name, category, unit, price, max_kg, starts_at)
select 'b0000000-0000-4000-8000-000000000001', v.* from (values
  ('Full service - Giant', 'full_service', 'per_load', 210, 8, false),
  ('Full service - Titan', 'full_service', 'per_load', 310, 13, false),
  ('Heavy load - Giant', 'full_service', 'per_load', 210, 6, false),
  ('Heavy load - Titan', 'full_service', 'per_load', 310, 10, false),
  ('Wash - Giant', 'self_service', 'per_load', 70, 8, false),
  ('Dry - Giant', 'self_service', 'per_load', 75, 8, false),
  ('Fold - Giant', 'self_service', 'per_load', 30, 8, false),
  ('Wash - Titan', 'self_service', 'per_load', 90, 13, false),
  ('Dry - Titan', 'self_service', 'per_load', 100, 13, false),
  ('Fold - Titan', 'self_service', 'per_load', 40, 13, false),
  ('Comforter - Single/Twin', 'comforter', 'per_piece', 290, null, false),
  ('Comforter - Double/Queen', 'comforter', 'per_piece', 320, null, false),
  ('Comforter - King', 'comforter', 'per_piece', 350, null, false),
  ('Dry cleaning / special care', 'special', 'per_piece', 200, null, true),
  ('Liquid detergent', 'extra', 'per_load', 18, null, false),
  ('Fabric conditioner', 'extra', 'per_load', 18, null, false),
  ('Bleach', 'extra', 'per_load', 15, null, false),
  ('Rush service (8 business hours)', 'extra', 'per_load', 50, null, false),
  ('Extra dry 10 min - Giant', 'extra', 'per_load', 15, null, false),
  ('Extra dry 10 min - Titan', 'extra', 'per_load', 25, null, false)
) as v(name, category, unit, price, max_kg, starts_at);

-- A manager of CleanWave Annex
insert into public.memberships (id, tenant_id, user_id, display_name) values
  ('c0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', 'Sample Manager');
insert into public.membership_roles (tenant_id, membership_id, role_key, branch_id)
select tenant_id, 'c0000000-0000-4000-8000-000000000004', 'branch_manager', id from public.branches where code = 'CW2';
