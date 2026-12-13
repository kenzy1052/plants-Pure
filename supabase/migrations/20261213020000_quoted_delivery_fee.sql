-- Creates the order and applies the live courier fee in one transaction. Server (service role) only.
create or replace function public.create_quoted_order(
  p_fee numeric, p_client_request_id uuid, p_user_id uuid, p_customer_name text, p_customer_phone text,
  p_customer_email text, p_delivery_address text, p_delivery_zone_id uuid, p_notes text, p_items jsonb
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r jsonb;
  o public.orders;
begin
  if p_fee is null or p_fee < 0 then raise exception 'DELIVERY_ZONE_INVALID' using errcode = 'P0001'; end if;
  r := public.create_checkout_order(p_client_request_id, p_user_id, p_customer_name, p_customer_phone,
         p_customer_email, p_delivery_address, p_delivery_zone_id, p_notes, p_items);
  if (r ->> 'reused')::boolean then return r; end if;
  update public.orders set delivery_fee = p_fee, total_amount = subtotal + p_fee
    where id = (r ->> 'order_id')::uuid returning * into o;
  return r || jsonb_build_object('delivery_fee', o.delivery_fee, 'total_amount', o.total_amount,
    'amount_minor', (o.total_amount * 100)::bigint);
end;
$$;
revoke all on function public.create_quoted_order(numeric, uuid, uuid, text, text, text, text, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_quoted_order(numeric, uuid, uuid, text, text, text, text, uuid, text, jsonb) to service_role;
