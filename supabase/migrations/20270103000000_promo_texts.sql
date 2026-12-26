-- Customers who asked not to be texted, and a record of every promo send.
alter table public.customers add column no_promo boolean not null default false;
grant update (no_promo) on public.customers to app_user;

create table public.sms_campaigns (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references public.organizations(id),
  branch_id  uuid not null,
  message    text not null,
  recipients int not null,
  status     text not null default 'sending' check (status in ('sending','accepted','failed')),
  sent_by    uuid not null,
  created_at timestamptz not null default now(),
  foreign key (tenant_id, branch_id) references public.branches (tenant_id, id)
);
create function app.can_promote(branch uuid) returns boolean language sql stable
  as $$ select app.role_at(branch, array['owner','org_admin','franchise_admin','branch_manager']) $$;
revoke execute on function app.can_promote(uuid) from public;
grant execute on function app.can_promote(uuid) to app_user;

alter table public.sms_campaigns enable row level security;
revoke all on public.sms_campaigns from anon, authenticated;
grant select, insert on public.sms_campaigns to app_user;
grant update (status) on public.sms_campaigns to app_user;
create policy use on public.sms_campaigns for all to app_user
  using (tenant_id = app.tenant_id() and app.can_promote(branch_id))
  with check (tenant_id = app.tenant_id() and app.can_promote(branch_id));
