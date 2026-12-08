-- =============================================================================
-- Migration 09 — Hubtel payments (replaces Paystack)
-- Plants & Pure
--
-- WHAT THIS DOES
--   1. Lets `payments.provider` be 'hubtel' (it only allowed 'paystack') and blocks
--      any NEW Paystack payment. Existing Paystack rows are NOT touched.
--   2. Adds the 'expired' payment status.
--   3. Adds columns that let us investigate and recover unfinished payments:
--      checkout id, expiry, customer-cancel / return signals, callback and
--      status-check bookkeeping, and a "check again at" schedule.
--   4. Replaces the payment functions so that
--        * a late "pending" notice can never move a cancelled / failed / expired /
--          review payment backwards,
--        * a verified success is never overwritten (unchanged guarantee),
--        * new attempts are created for Hubtel and old open Paystack attempts are
--          closed (not deleted).
--   5. Adds helper functions used by the status-check / reconciliation code.
--   6. Locks every payment function to the server (service_role) only.
--
-- SAFE TO RE-RUN. Nothing is deleted. Historical orders, payments, payment events
-- and the deprecated `orders.paystack_reference` column are preserved.
--
-- Rollback notes: supabase/rollback/20261206010000_hubtel_payments.down.sql
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Provider + status constraints
-- ---------------------------------------------------------------------------
alter table public.payments drop constraint if exists payments_provider_check;
alter table public.payments
  add constraint payments_provider_check check (provider in ('paystack', 'hubtel'));

alter table public.payments alter column provider set default 'hubtel';
alter table public.payment_events alter column provider set default 'hubtel';
alter table public.orders alter column payment_method set default 'hubtel';

alter table public.payments drop constraint if exists payments_status_check;
alter table public.payments
  add constraint payments_status_check check (status in
    ('initiated', 'pending', 'success', 'failed', 'abandoned', 'cancelled', 'expired', 'refunded', 'review'));

-- Hubtel's Online Checkout `clientReference`: at most 32 characters; we use letters and digits only.
alter table public.payments drop constraint if exists payments_hubtel_reference_check;
alter table public.payments
  add constraint payments_hubtel_reference_check
  check (provider <> 'hubtel' or reference ~ '^[A-Za-z0-9]{8,32}$');

comment on column public.orders.paystack_reference is
  'DEPRECATED, historical (Paystack era). public.payments is the source of truth. Not written by any code.';
comment on column public.orders.payment_method is
  'How the customer paid. New orders default to ''hubtel''; older orders keep ''paystack''.';

-- ---------------------------------------------------------------------------
-- 2. New bookkeeping columns on payments
-- ---------------------------------------------------------------------------
alter table public.payments
  add column if not exists checkout_id              text,
  add column if not exists external_transaction_id  text,
  add column if not exists expires_at               timestamptz,
  add column if not exists cancel_signalled_at      timestamptz,
  add column if not exists returned_at              timestamptz,
  add column if not exists last_callback_at         timestamptz,
  add column if not exists last_callback_code       text,
  add column if not exists callback_count           integer not null default 0,
  add column if not exists last_checked_at          timestamptz,
  add column if not exists next_check_at            timestamptz,
  add column if not exists check_lease_until        timestamptz,
  add column if not exists check_count              integer not null default 0,
  add column if not exists check_failures           integer not null default 0,
  add column if not exists last_check_error         text,
  add column if not exists last_provider_status     text;

comment on column public.payments.authorization_url is
  'Hosted checkout URL. Paystack: authorization_url. Hubtel: checkoutUrl.';
comment on column public.payments.access_code is
  'Paystack only (historical). Hubtel uses checkout_id.';
comment on column public.payments.checkout_id is 'Hubtel checkoutId (Hubtel''s own reference for the checkout).';
comment on column public.payments.expires_at is
  'End of OUR payment window for this attempt (a business rule, not a Hubtel timeout). After it, an unpaid attempt is shown as expired; it is still re-checked for a while in case money arrives late.';
comment on column public.payments.cancel_signalled_at is
  'The customer came back through Hubtel''s cancellation URL. A hint only: the status is confirmed with Hubtel before the payment is marked cancelled.';
comment on column public.payments.last_callback_code is 'ResponseCode of the last Hubtel callback (0000 paid, 2001 failed).';
comment on column public.payments.next_check_at is 'When the background job should next ask Hubtel about this payment. NULL = no more checks needed.';
comment on column public.payments.check_failures is 'Consecutive status checks that could not be completed (network, 403 IP not allow-listed, 5xx).';
comment on column public.payments.last_provider_status is 'Raw Hubtel status-check value: Paid, Unpaid or Refunded.';

create unique index if not exists payments_provider_txn_key
  on public.payments (provider, provider_transaction_id) where provider_transaction_id is not null;
create unique index if not exists payments_checkout_id_key
  on public.payments (checkout_id) where checkout_id is not null;
create index if not exists payments_next_check_idx
  on public.payments (next_check_at) where next_check_at is not null;

-- ---------------------------------------------------------------------------
-- 3. Guards: no new Paystack payments; keep the check schedule in step with status
-- ---------------------------------------------------------------------------
create or replace function public.payments_block_new_paystack()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.provider = 'paystack' then
    raise exception 'PROVIDER_RETIRED' using errcode = 'P0001', detail = 'Paystack is no longer used; create Hubtel payments only.';
  end if;
  return new;
end;
$$;

drop trigger if exists payments_block_new_paystack on public.payments;
create trigger payments_block_new_paystack
  before insert on public.payments
  for each row execute function public.payments_block_new_paystack();

-- When should the background job look at this payment next?
--   open attempts      → first look 5 minutes after creation (Hubtel: "check after 5 minutes"), then every minute
--                        for a while, then less often;
--   closed-but-unpaid  → keep an eye out for a LATE payment for 3 days, with growing gaps;
--   paid / refunded / under review → never.
create or replace function public.payment_next_check(p_status text, p_created_at timestamptz)
returns timestamptz language sql stable set search_path = '' as $$
  select case
    when p_status in ('success', 'refunded', 'review') then null
    when p_status in ('initiated', 'pending') then
      case when now() - p_created_at < interval '5 minutes'  then p_created_at + interval '5 minutes'
           when now() - p_created_at < interval '15 minutes' then now() + interval '1 minute'
           when now() - p_created_at < interval '2 hours'    then now() + interval '5 minutes'
           else now() + interval '30 minutes' end
    else
      case when now() - p_created_at < interval '2 hours'  then now() + interval '10 minutes'
           when now() - p_created_at < interval '24 hours' then now() + interval '1 hour'
           when now() - p_created_at < interval '72 hours' then now() + interval '6 hours'
           else null end
  end
$$;

create or replace function public.payments_schedule_check()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.next_check_at := case when new.provider = 'hubtel' then public.payment_next_check(new.status, new.created_at) end;
  elsif new.status is distinct from old.status then
    new.next_check_at := case when new.provider = 'hubtel' then public.payment_next_check(new.status, new.created_at) end;
    new.check_lease_until := null;
  end if;
  return new;
end;
$$;

drop trigger if exists payments_schedule_check on public.payments;
create trigger payments_schedule_check
  before insert or update of status on public.payments
  for each row execute function public.payments_schedule_check();

-- ---------------------------------------------------------------------------
-- 4. begin_payment_attempt — Hubtel attempts, legacy Paystack attempts closed
-- ---------------------------------------------------------------------------
create or replace function public.begin_payment_attempt(p_order_id uuid, p_reference text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  c_reuse_window     constant interval := interval '30 minutes';  -- also the length of OUR payment window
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
    if v_pay.provider = 'hubtel' and v_pay.status = 'pending' and v_pay.authorization_url is not null
       and v_pay.cancel_signalled_at is null
       and v_pay.created_at > now() - c_reuse_window then
      -- the customer is still inside the same payment window: hand back the same checkout page
      return jsonb_build_object(
        'payment_id', v_pay.id, 'reference', v_pay.reference, 'status', v_pay.status,
        'amount_minor', v_pay.amount_minor, 'authorization_url', v_pay.authorization_url,
        'access_code', v_pay.access_code, 'reused', true);
    elsif v_pay.provider = 'hubtel' and v_pay.status = 'initiated' and v_pay.created_at > now() - c_in_flight_window then
      raise exception 'PAYMENT_INIT_IN_PROGRESS' using errcode = 'P0001';
    elsif v_pay.provider = 'paystack' then
      -- Paystack has been retired and can no longer be verified: close the old attempt, keep the row.
      update public.payments set status = 'abandoned', failure_reason = 'provider_retired_paystack'
      where id = v_pay.id;
    else
      -- stale open attempt: close it. A late success can still settle it (the background job keeps watching).
      update public.payments set status = 'abandoned', failure_reason = 'superseded_by_new_attempt'
      where id = v_pay.id;
    end if;
  end loop;

  insert into public.payments (order_id, provider, reference, status, amount_minor, currency, expires_at)
  values (p_order_id, 'hubtel', p_reference, 'initiated', (v_order.total_amount * 100)::bigint, v_order.currency,
          now() + c_reuse_window)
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

-- Hubtel returned a checkout page for this attempt.
create or replace function public.mark_checkout_created(p_reference text, p_checkout_id text, p_checkout_url text)
returns void language sql security definer set search_path = '' as $$
  update public.payments
     set status = 'pending', checkout_id = left(p_checkout_id, 100), authorization_url = p_checkout_url,
         last_event_at = now()
   where reference = p_reference and provider = 'hubtel' and status = 'initiated'
$$;

-- ---------------------------------------------------------------------------
-- 5. apply_payment_result — same contract as before, plus
--      * 'expired' status
--      * no payment can move BACKWARDS (late "pending" can't undo cancelled / failed / expired / review)
--      * a payment under 'review' stays there unless a verified success settles it
-- ---------------------------------------------------------------------------
create or replace function public.apply_payment_result(
  p_reference text, p_provider_status text, p_paid_amount_minor bigint, p_currency text,
  p_provider_txn_id text, p_channel text, p_gateway_response text, p_paid_at timestamptz)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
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
  v_rank_old   integer;
  v_rank_new   integer;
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
    when 'expired'    then 'expired'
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

    -- Commit: payment -> success, order -> paid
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

  -- ---- A payment under review waits for a human (only a verified success can move it) ----
  if v_pay.status = 'review' then
    update public.payments set last_event_at = now() where id = v_pay.id;
    return v_result || jsonb_build_object('outcome', 'stale', 'transitioned', false,
                                          'payment_status', v_order.payment_status);
  end if;

  -- ---- Pending / failed / abandoned / cancelled / expired ---------------------
  -- Never move backwards. Strength: initiated 0 < pending 1 < abandoned/expired 2 < failed/cancelled 3.
  -- (A payment can still be SETTLED later by a verified success — handled above.)
  v_rank_old := case v_pay.status
    when 'initiated' then 0 when 'pending' then 1 when 'abandoned' then 2 when 'expired' then 2
    when 'failed' then 3 when 'cancelled' then 3 else 0 end;
  v_rank_new := case v_new
    when 'pending' then 1 when 'abandoned' then 2 when 'expired' then 2
    when 'failed' then 3 when 'cancelled' then 3 else 0 end;

  if v_pay.status <> v_new and v_rank_new <= v_rank_old then
    -- A weaker or equal-strength signal for a payment that has already moved on (for example a
    -- delayed "pending", or a "failed" arriving after "cancelled"): keep what we have.
    update public.payments set last_event_at = now(), verified_at = now() where id = v_pay.id;
    return v_result || jsonb_build_object('outcome', 'stale', 'transitioned', false,
                                          'payment_status', v_order.payment_status);
  end if;

  update public.payments
     set status = v_new,
         channel = coalesce(p_channel, channel),
         gateway_response = coalesce(left(p_gateway_response, 300), gateway_response),
         failure_reason = case when v_new in ('failed', 'abandoned', 'cancelled', 'expired')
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

-- ---------------------------------------------------------------------------
-- 6. Event ledger now records Hubtel callbacks
-- ---------------------------------------------------------------------------
create or replace function public.record_payment_event(
  p_dedupe_key text, p_event_type text, p_reference text, p_payload jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_id     bigint;
  v_status text;
begin
  insert into public.payment_events (provider, dedupe_key, event_type, reference, payload)
  values ('hubtel', p_dedupe_key, p_event_type, p_reference, p_payload)
  on conflict (provider, dedupe_key) do nothing
  returning id into v_id;

  if v_id is not null then
    return jsonb_build_object('event_id', v_id, 'already_processed', false);
  end if;

  update public.payment_events
     set attempts = attempts + 1
   where provider = 'hubtel' and dedupe_key = p_dedupe_key
  returning id, processing_status into v_id, v_status;

  return jsonb_build_object('event_id', v_id,
                            'already_processed', v_status in ('processed', 'ignored'));
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Helpers for status checks and background recovery
-- ---------------------------------------------------------------------------
-- Record something that happened, WITHOUT changing the payment's status.
--   status_ok / status_failed  — result of asking Hubtel (kept for investigation and for scheduling)
--   callback                   — Hubtel called us (we then verify; the callback itself proves nothing)
--   customer_cancelled         — customer returned through Hubtel's cancellation URL (a hint)
--   customer_returned          — customer returned through the return URL
--   recheck_soon               — a callback said "paid" but Hubtel has not confirmed yet: look again in ~30 seconds
create or replace function public.note_payment_signal(
  p_reference text, p_kind text, p_code text default null, p_detail text default null,
  p_raw_status text default null, p_external_id text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v public.payments;
begin
  if p_kind not in ('status_ok', 'status_failed', 'callback', 'customer_cancelled', 'customer_returned', 'recheck_soon') then
    raise exception 'UNKNOWN_SIGNAL' using errcode = 'P0001', detail = p_kind;
  end if;
  select * into v from public.payments p where p.reference = p_reference for update;
  if not found then
    return;
  end if;

  if p_kind = 'status_ok' then
    update public.payments
       set last_checked_at = now(), check_count = check_count + 1, check_failures = 0, last_check_error = null,
           last_provider_status = coalesce(left(p_raw_status, 40), last_provider_status),
           external_transaction_id = coalesce(left(p_external_id, 100), external_transaction_id),
           next_check_at = case when provider = 'hubtel' then public.payment_next_check(status, created_at) end,
           check_lease_until = null
     where id = v.id;
  elsif p_kind = 'status_failed' then
    update public.payments
       set last_checked_at = now(), check_count = check_count + 1, check_failures = check_failures + 1,
           last_check_error = left(p_detail, 300),
           next_check_at = case when status in ('success', 'refunded', 'review') or provider <> 'hubtel' then null
                                else now() + least(interval '30 minutes',
                                                   interval '1 minute' * power(2, least(check_failures, 5))::int) end,
           check_lease_until = null
     where id = v.id;
  elsif p_kind = 'callback' then
    update public.payments
       set last_callback_at = now(), callback_count = callback_count + 1, last_callback_code = left(p_code, 20),
           -- keep Hubtel's own wording (e.g. "insufficient funds") with an unsettled payment
           gateway_response = case when status in ('success', 'refunded', 'review') then gateway_response
                                   else coalesce(left(p_detail, 300), gateway_response) end,
           next_check_at = case when status in ('success', 'refunded', 'review') or provider <> 'hubtel'
                                then next_check_at else now() end
     where id = v.id;
  elsif p_kind = 'customer_cancelled' then
    update public.payments
       set cancel_signalled_at = coalesce(cancel_signalled_at, now()),
           next_check_at = case when status in ('success', 'refunded', 'review') or provider <> 'hubtel'
                                then next_check_at else now() end
     where id = v.id;
  elsif p_kind = 'recheck_soon' then
    update public.payments
       set next_check_at = case when status in ('success', 'refunded', 'review') or provider <> 'hubtel'
                                then next_check_at else now() + interval '30 seconds' end
     where id = v.id;
  else
    update public.payments set returned_at = coalesce(returned_at, now()) where id = v.id;
  end if;
end;
$$;

-- Cheap protection against a browser (or a script) asking Hubtel about the same payment many times a second.
-- Returns true when the caller may go ahead and ask Hubtel now.
create or replace function public.claim_payment_check(p_reference text, p_min_interval interval default interval '4 seconds')
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_gap interval := least(greatest(p_min_interval, interval '1 second'), interval '5 minutes');
  v_id  uuid;
begin
  update public.payments
     set last_checked_at = now()
   where reference = p_reference and provider = 'hubtel' and status not in ('success', 'refunded', 'review')
     and (last_checked_at is null or last_checked_at < now() - v_gap)
  returning id into v_id;
  return v_id is not null;
end;
$$;

-- The background job asks for work here. Rows are leased so two overlapping runs never check the same payment.
create or replace function public.claim_payments_to_check(p_limit integer default 20, p_lease interval default interval '90 seconds')
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_lease interval := least(greatest(p_lease, interval '10 seconds'), interval '10 minutes');
  v_rows  jsonb;
begin
  with due as (
    select p.id
      from public.payments p
     where p.provider = 'hubtel'
       and p.next_check_at is not null and p.next_check_at <= now()
       and (p.check_lease_until is null or p.check_lease_until < now())
       and p.status not in ('success', 'refunded', 'review')
     order by p.next_check_at
     limit least(greatest(p_limit, 1), 100)
       for update skip locked
  ), leased as (
    update public.payments p
       set check_lease_until = now() + v_lease
      from due
     where p.id = due.id
    returning p.reference, p.status, p.created_at, p.next_check_at, p.checkout_id, p.authorization_url
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'reference', l.reference, 'status', l.status, 'created_at', l.created_at,
           'has_checkout', (l.checkout_id is not null or l.authorization_url is not null)
         ) order by l.next_check_at), '[]'::jsonb)
    into v_rows
    from leased l;
  return v_rows;
end;
$$;

-- One read for everything the status code needs (the payment, its order and the order's other attempts).
create or replace function public.get_payment_snapshot(p_reference text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'payment', jsonb_build_object(
      'provider', p.provider, 'reference', p.reference, 'status', p.status,
      'amount_minor', p.amount_minor, 'currency', p.currency,
      'checkout_url', p.authorization_url, 'checkout_id', p.checkout_id,
      'created_at', p.created_at, 'expires_at', p.expires_at,
      'cancel_signalled_at', p.cancel_signalled_at, 'returned_at', p.returned_at,
      'last_callback_at', p.last_callback_at, 'last_callback_code', p.last_callback_code,
      'last_provider_status', p.last_provider_status, 'last_checked_at', p.last_checked_at,
      'check_failures', p.check_failures, 'failure_reason', p.failure_reason, 'gateway_response', p.gateway_response),
    'order', jsonb_build_object(
      'id', o.id, 'order_number', o.order_number, 'public_id', o.public_id,
      'payment_status', o.payment_status, 'total_amount', o.total_amount, 'currency', o.currency),
    'attempts', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'reference', s.reference, 'status', s.status, 'provider', s.provider, 'created_at', s.created_at,
               'expires_at', s.expires_at, 'cancel_signalled_at', s.cancel_signalled_at)
             order by s.created_at desc), '[]'::jsonb)
        from public.payments s where s.order_id = p.order_id)
  )
  from public.payments p
  join public.orders o on o.id = p.order_id
  where p.reference = p_reference
$$;

create or replace function public.get_order_payment_attempts(p_order_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'reference', s.reference, 'status', s.status, 'provider', s.provider, 'created_at', s.created_at,
           'expires_at', s.expires_at, 'cancel_signalled_at', s.cancel_signalled_at)
         order by s.created_at desc), '[]'::jsonb)
    from public.payments s where s.order_id = p_order_id
$$;

-- ---------------------------------------------------------------------------
-- 8. Lock the functions down: server (service_role) only
-- ---------------------------------------------------------------------------
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.begin_payment_attempt(uuid,text)',
    'public.mark_checkout_created(text,text,text)',
    'public.apply_payment_result(text,text,bigint,text,text,text,text,timestamptz)',
    'public.record_payment_event(text,text,text,jsonb)',
    'public.note_payment_signal(text,text,text,text,text,text)',
    'public.claim_payment_check(text,interval)',
    'public.claim_payments_to_check(integer,interval)',
    'public.get_payment_snapshot(text)',
    'public.get_order_payment_attempts(uuid)',
    'public.payment_next_check(text,timestamptz)',
    'public.payments_block_new_paystack()',
    'public.payments_schedule_check()'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
