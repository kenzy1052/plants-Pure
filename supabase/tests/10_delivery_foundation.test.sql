-- =============================================================================
-- LOCAL TEST — NEVER APPLY TO A REAL SUPABASE PROJECT
-- Checks migration 20261210010000_delivery_foundation on a throwaway copy of the
-- schema (shim 00 + schema dump + shim 01 + migration). Everything runs inside a
-- transaction that is rolled back. Any failed assertion raises and stops psql.
-- Run: psql -v ON_ERROR_STOP=1 -d <copy> -f supabase/tests/10_delivery_foundation.test.sql
-- =============================================================================
begin;

do $$
declare
  v_order uuid;
  v_order2 uuid;
  v_quote uuid;
  v_ok boolean;
begin
  select id into v_order from public.orders order by created_at limit 1;
  select id into v_order2 from public.orders order by created_at desc limit 1;
  if v_order is null or v_order = v_order2 then
    raise exception 'test needs at least two existing orders';
  end if;

  insert into public.delivery_quotes (dest_lat, dest_lng, fee, expires_at)
  values (5.6037, -0.1870, 25.00, now() + interval '10 minutes') returning id into v_quote;

  insert into public.order_deliveries (order_id, quote_id, address, area, landmark, dest_lat, dest_lng)
  values (v_order, v_quote, '12 Example St', 'Osu', 'Near the mall', 5.6037, -0.1870);

  if (select status from public.order_deliveries where order_id = v_order) <> 'awaiting_payment' then
    raise exception 'default status should be awaiting_payment';
  end if;

  -- A quote can back only one order.
  v_ok := false;
  begin
    insert into public.order_deliveries (order_id, quote_id, address, area, landmark, dest_lat, dest_lng)
    values (v_order2, v_quote, 'x', 'y', 'z', 5.6, -0.18);
  exception when unique_violation then v_ok := true;
  end;
  if not v_ok then raise exception 'quote reuse was allowed'; end if;

  -- Unknown status rejected.
  v_ok := false;
  begin
    update public.order_deliveries set status = 'shipped' where order_id = v_order;
  exception when check_violation then v_ok := true;
  end;
  if not v_ok then raise exception 'invalid status was allowed'; end if;

  -- Negative fee rejected.
  v_ok := false;
  begin
    insert into public.delivery_quotes (dest_lat, dest_lng, fee, expires_at) values (5.6, -0.18, -1, now());
  exception when check_violation then v_ok := true;
  end;
  if not v_ok then raise exception 'negative fee was allowed'; end if;

  -- Atomic claim: only one caller moves ready_to_book -> booking.
  update public.order_deliveries set status = 'ready_to_book' where order_id = v_order;
  update public.order_deliveries set status = 'booking' where order_id = v_order and status = 'ready_to_book';
  if not found then raise exception 'first claim failed'; end if;
  update public.order_deliveries set status = 'booking' where order_id = v_order and status = 'ready_to_book';
  if found then raise exception 'second claim succeeded; booking would run twice'; end if;

  -- updated_at moves on update (set_updated_at trigger).
  update public.order_deliveries set updated_at = '2000-01-01' where order_id = v_order;
  update public.order_deliveries set last_error = 'probe' where order_id = v_order;
  if (select updated_at from public.order_deliveries where order_id = v_order) < now() - interval '1 minute' then
    raise exception 'updated_at not maintained';
  end if;

  -- Coordinates out of range rejected.
  v_ok := false;
  begin
    insert into public.delivery_quotes (dest_lat, dest_lng, fee, expires_at) values (95, -0.18, 1, now());
  exception when check_violation then v_ok := true;
  end;
  if not v_ok then raise exception 'latitude 95 was allowed'; end if;

  raise notice 'delivery_foundation: data rules OK';
end $$;

-- Browser roles see nothing and can write nothing.
set local role anon;
do $$
declare v_ok boolean := false;
begin
  begin
    perform 1 from public.delivery_quotes limit 1;
  exception when insufficient_privilege then v_ok := true;
  end;
  if not v_ok then raise exception 'anon can read delivery_quotes'; end if;
end $$;
reset role;

set local role authenticated;
do $$
declare v_ok boolean := false;
begin
  begin
    insert into public.order_deliveries (order_id, address, area, landmark, dest_lat, dest_lng)
    values (gen_random_uuid(), 'x', 'y', 'z', 5.6, -0.18);
  exception when insufficient_privilege then v_ok := true;
  end;
  if not v_ok then raise exception 'authenticated can write order_deliveries'; end if;
end $$;
reset role;

set local role service_role;
do $$ begin perform count(*) from public.order_deliveries; raise notice 'delivery_foundation: privileges OK'; end $$;
reset role;

rollback;
