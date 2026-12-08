-- =============================================================================
-- ROLLBACK for 20261206010000_hubtel_payments.sql
--
-- Restores the three payment functions exactly as they were in the live database
-- before the Hubtel migration (taken from the pure5.sql dump).
--
-- It deliberately does NOT drop the new columns, the 'expired' status or the
-- 'hubtel' provider value: those are additive, and dropping them would destroy
-- Hubtel payment history. Rolling back the SQL is only useful if you also put the
-- old Paystack code back, and Paystack payments can only be created again if there
-- are no Hubtel payment rows (the provider check below is re-created as it was).
--
-- Run in the Supabase SQL editor. Review before running.
-- =============================================================================

begin;

drop trigger if exists payments_block_new_paystack on public.payments;
drop trigger if exists payments_schedule_check on public.payments;

CREATE OR REPLACE FUNCTION public.begin_payment_attempt(p_order_id uuid, p_reference text) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c_reuse_window    constant interval := interval '30 minutes';
  c_in_flight_window constant interval := interval '60 seconds';
  v_order public.orders;
  v_pay   public.payments;
begin
  select * into v_order from public.orders o where o.id = p_order_id for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_order.payment_status not in ('pending', 'failed') then
    raise exception 'ORDER_NOT_PAYABLE' using errcode = 'P0001', detail = v_order.payment_status;
  end if;

  for v_pay in
    select * from public.payments p
    where p.order_id = p_order_id and p.status in ('initiated', 'pending')
    order by p.created_at desc
    for update
  loop
    if v_pay.status = 'pending' and v_pay.authorization_url is not null
       and v_pay.created_at > now() - c_reuse_window then
      return jsonb_build_object(
        'payment_id', v_pay.id, 'reference', v_pay.reference, 'status', v_pay.status,
        'amount_minor', v_pay.amount_minor, 'authorization_url', v_pay.authorization_url,
        'access_code', v_pay.access_code, 'reused', true);
    elsif v_pay.status = 'initiated' and v_pay.created_at > now() - c_in_flight_window then
      raise exception 'PAYMENT_INIT_IN_PROGRESS' using errcode = 'P0001';
    else
      -- stale open attempt: close it. A late success webhook can still settle it.
      update public.payments set status = 'abandoned', failure_reason = 'superseded_by_new_attempt'
      where id = v_pay.id;
    end if;
  end loop;

  insert into public.payments (order_id, reference, status, amount_minor, currency)
  values (p_order_id, p_reference, 'initiated', (v_order.total_amount * 100)::bigint, v_order.currency)
  returning * into v_pay;

  if v_order.payment_status = 'failed' then
    update public.orders set payment_status = 'pending' where id = v_order.id;
  end if;

  return jsonb_build_object(
    'payment_id', v_pay.id, 'reference', v_pay.reference, 'status', v_pay.status,
    'amount_minor', v_pay.amount_minor, 'authorization_url', null, 'access_code', null,
    'reused', false);
end;
$$;


CREATE OR REPLACE FUNCTION public.apply_payment_result(p_reference text, p_provider_status text, p_paid_amount_minor bigint, p_currency text, p_provider_txn_id text, p_channel text, p_gateway_response text, p_paid_at timestamp with time zone) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_pay        public.payments;
  v_order      public.orders;
  v_new        text;
  v_item       record;
  v_short      jsonb := '[]'::jsonb;
  v_available  integer;
  v_note       text;
  v_other_open boolean;
  v_result     jsonb;
begin
  select * into v_pay from public.payments p where p.reference = p_reference;
  if not found then
    return jsonb_build_object('outcome', 'unknown_reference', 'transitioned', false);
  end if;

  -- Serialise everything for this order, then re-read the payment under the lock.
  select * into v_order from public.orders o where o.id = v_pay.order_id for update;
  select * into v_pay   from public.payments p where p.id = v_pay.id for update;

  v_new := case lower(coalesce(p_provider_status, ''))
    when 'success'    then 'success'
    when 'failed'     then 'failed'
    when 'abandoned'  then 'abandoned'
    when 'cancelled'  then 'cancelled'
    when 'reversed'   then 'refunded'
    when 'refunded'   then 'refunded'
    when 'pending'    then 'pending'
    when 'ongoing'    then 'pending'
    when 'processing' then 'pending'
    when 'queued'     then 'pending'
    else null
  end;
  if v_new is null then
    raise exception 'UNKNOWN_PROVIDER_STATUS' using errcode = 'P0001', detail = p_provider_status;
  end if;

  v_result := jsonb_build_object(
    'order_id', v_order.id, 'order_number', v_order.order_number, 'public_id', v_order.public_id,
    'customer_email', v_order.customer_email, 'reference', v_pay.reference);

  -- ---- Already settled ------------------------------------------------------
  if v_pay.status = 'refunded' then
    return v_result || jsonb_build_object('outcome', 'already_refunded', 'transitioned', false,
                                          'payment_status', v_order.payment_status);
  end if;

  if v_pay.status = 'success' then
    if v_new = 'refunded' then
      update public.payments set status = 'refunded', last_event_at = now(),
             review_note = 'Refunded at provider. Stock was NOT restored automatically.'
       where id = v_pay.id;
      update public.orders set payment_status = 'refunded', requires_review = true where id = v_order.id;
      return v_result || jsonb_build_object('outcome', 'refunded', 'transitioned', false,
                                            'payment_status', 'refunded');
    end if;
    return v_result || jsonb_build_object('outcome', 'already_success', 'transitioned', false,
                                          'payment_status', v_order.payment_status);
  end if;

  -- ---- Success --------------------------------------------------------------
  if v_new = 'success' then
    if p_paid_amount_minor is distinct from v_pay.amount_minor
       or upper(coalesce(p_currency, '')) is distinct from v_pay.currency then
      update public.payments
         set status = 'review', paid_amount_minor = p_paid_amount_minor, paid_currency = p_currency,
             provider_transaction_id = p_provider_txn_id, channel = p_channel,
             gateway_response = left(p_gateway_response, 300), verified_at = now(), last_event_at = now(),
             failure_reason = 'amount_or_currency_mismatch',
             review_note = format('Expected %s %s minor units, provider reported %s %s.',
                                  v_pay.currency, v_pay.amount_minor, coalesce(p_currency, '?'), p_paid_amount_minor)
       where id = v_pay.id;
      update public.orders set payment_status = 'review', requires_review = true where id = v_order.id;
      return v_result || jsonb_build_object('outcome', 'mismatch', 'transitioned', false,
                                            'payment_status', 'review');
    end if;

    if v_order.payment_status in ('paid', 'refunded') then
      -- A different attempt already settled this order: this is a duplicate charge.
      update public.payments
         set status = 'review', paid_amount_minor = p_paid_amount_minor, paid_currency = p_currency,
             provider_transaction_id = p_provider_txn_id, channel = p_channel, verified_at = now(),
             last_event_at = now(), failure_reason = 'duplicate_payment',
             review_note = 'Customer paid this order more than once. Refund this reference.'
       where id = v_pay.id;
      update public.orders set requires_review = true where id = v_order.id;
      return v_result || jsonb_build_object('outcome', 'duplicate_payment', 'transitioned', false,
                                            'payment_status', v_order.payment_status);
    end if;

    if v_order.payment_status = 'cancelled' then
      update public.payments
         set status = 'review', paid_amount_minor = p_paid_amount_minor, paid_currency = p_currency,
             provider_transaction_id = p_provider_txn_id, channel = p_channel, verified_at = now(),
             last_event_at = now(), failure_reason = 'paid_after_cancellation',
             review_note = 'Payment received after the order was cancelled. Refund or reinstate.'
       where id = v_pay.id;
      update public.orders set payment_status = 'review', requires_review = true where id = v_order.id;
      return v_result || jsonb_build_object('outcome', 'paid_after_cancellation', 'transitioned', false,
                                            'payment_status', 'review');
    end if;

    -- Commit: payment ΓåÆ success, order ΓåÆ paid
    update public.payments
       set status = 'success', paid_amount_minor = p_paid_amount_minor, paid_currency = upper(p_currency),
           provider_transaction_id = p_provider_txn_id, channel = p_channel,
           gateway_response = left(p_gateway_response, 300),
           paid_at = coalesce(p_paid_at, now()), verified_at = now(), last_event_at = now(),
           failure_reason = null
     where id = v_pay.id;

    update public.orders
       set payment_status = 'paid', paid_at = coalesce(p_paid_at, now())
     where id = v_order.id;

    -- Stock: conditional decrement per line, in product-id order (no deadlocks),
    -- labelled for the inventory ledger.
    perform set_config('app.stock_reason', 'sale', true);
    perform set_config('app.order_id', v_order.id::text, true);

    for v_item in
      select oi.product_id, oi.quantity, oi.product_title
      from public.order_items oi
      where oi.order_id = v_order.id and oi.product_id is not null
      order by oi.product_id
    loop
      update public.products p
         set stock = p.stock - v_item.quantity
       where p.id = v_item.product_id and p.stock >= v_item.quantity;
      if not found then
        select p.stock into v_available from public.products p where p.id = v_item.product_id;
        v_short := v_short || jsonb_build_object(
          'product_id', v_item.product_id, 'title', v_item.product_title,
          'requested', v_item.quantity, 'available', coalesce(v_available, 0));
      end if;
    end loop;

    perform set_config('app.stock_reason', '', true);
    perform set_config('app.order_id', '', true);

    if jsonb_array_length(v_short) > 0 then
      -- Money is taken but we cannot ship everything: hold the order for a human.
      v_note := 'Paid, but stock was insufficient for: ' || (
        select string_agg(format('%s (wanted %s, had %s)', s ->> 'title', s ->> 'requested', s ->> 'available'), '; ')
        from jsonb_array_elements(v_short) s);
      update public.payments set review_note = left(v_note, 500) where id = v_pay.id;
      update public.orders set requires_review = true, fulfillment_status = 'on_hold' where id = v_order.id;
    end if;

    return v_result || jsonb_build_object(
      'outcome', 'paid', 'transitioned', true, 'payment_status', 'paid', 'shortfalls', v_short);
  end if;

  -- ---- Refund notice for something that never succeeded: ignore --------------
  if v_new = 'refunded' then
    return v_result || jsonb_build_object('outcome', 'ignored', 'transitioned', false,
                                          'payment_status', v_order.payment_status);
  end if;

  -- ---- Pending / failed / abandoned / cancelled ------------------------------
  update public.payments
     set status = v_new,
         channel = coalesce(p_channel, channel),
         gateway_response = coalesce(left(p_gateway_response, 300), gateway_response),
         failure_reason = case when v_new in ('failed', 'abandoned', 'cancelled')
                               then coalesce(left(p_gateway_response, 300), v_new) else failure_reason end,
         last_event_at = now(), verified_at = now()
   where id = v_pay.id;

  if v_new = 'failed' and v_order.payment_status = 'pending' then
    select exists (select 1 from public.payments p
                   where p.order_id = v_order.id and p.id <> v_pay.id and p.status in ('initiated', 'pending'))
      into v_other_open;
    if not v_other_open then
      update public.orders set payment_status = 'failed' where id = v_order.id;
    end if;
  end if;

  return v_result || jsonb_build_object(
    'outcome', v_new, 'transitioned', false,
    'payment_status', (select o.payment_status from public.orders o where o.id = v_order.id));
end;
$$;


CREATE OR REPLACE FUNCTION public.record_payment_event(p_dedupe_key text, p_event_type text, p_reference text, p_payload jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_id     bigint;
  v_status text;
begin
  insert into public.payment_events (provider, dedupe_key, event_type, reference, payload)
  values ('paystack', p_dedupe_key, p_event_type, p_reference, p_payload)
  on conflict (provider, dedupe_key) do nothing
  returning id into v_id;

  if v_id is not null then
    return jsonb_build_object('event_id', v_id, 'already_processed', false);
  end if;

  update public.payment_events
     set attempts = attempts + 1
   where provider = 'paystack' and dedupe_key = p_dedupe_key
  returning id, processing_status into v_id, v_status;

  return jsonb_build_object('event_id', v_id,
                            'already_processed', v_status in ('processed', 'ignored'));
end;
$$;


-- Put the old provider rule back ONLY if no Hubtel payment exists yet.
do $$
begin
  if exists (select 1 from public.payments where provider <> 'paystack') then
    raise notice 'Hubtel payments exist: leaving payments_provider_check as (paystack, hubtel). This is intentional.';
  else
    alter table public.payments drop constraint if exists payments_provider_check;
    alter table public.payments add constraint payments_provider_check check (provider = 'paystack');
    alter table public.payments alter column provider set default 'paystack';
    alter table public.payment_events alter column provider set default 'paystack';
    alter table public.orders alter column payment_method set default 'paystack';
  end if;
end $$;

-- 'expired' payments cannot be represented by the old status list: move them to 'abandoned' first.
update public.payments set status = 'abandoned' where status = 'expired';
alter table public.payments drop constraint if exists payments_status_check;
alter table public.payments add constraint payments_status_check check (status in
  ('initiated','pending','success','failed','abandoned','cancelled','refunded','review'));

commit;
