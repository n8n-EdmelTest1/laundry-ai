-- Every new or edited customer needs a mobile number. Older rows are fixed when next saved.
alter table public.customers
  add constraint mobile_required check (mobile is not null) not valid,
  add column promo_ok boolean not null default false,
  add column promo_ok_at timestamptz;

create function app.stamp_promo() returns trigger language plpgsql set search_path = '' as $$
begin
  if not new.promo_ok then new.promo_ok_at := null;
  elsif tg_op = 'INSERT' or not old.promo_ok then new.promo_ok_at := now();
  end if;
  return new;
end $$;
revoke execute on function app.stamp_promo() from public;
create trigger stamp_promo before insert or update on public.customers
  for each row execute function app.stamp_promo();

grant update (promo_ok) on public.customers to app_user;
