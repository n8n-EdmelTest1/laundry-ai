-- No one, the owner included, can release an order that is not fully paid.
create or replace function app.check_payment_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'claimed' and app.paid(new.id) < new.total then
    raise exception 'record the payment first' using errcode = '22023';
  end if;
  if new.status = 'cancelled' and app.paid(new.id) <> 0 then
    raise exception 'void the payment first' using errcode = '22023';
  end if;
  return new;
end $$;
