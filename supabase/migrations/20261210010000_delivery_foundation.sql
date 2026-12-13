-- Additive only. Service-role access; RLS on, no policies.
begin;
create table public.delivery_quotes (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'bikesdrop',
  dest_lat double precision not null check (dest_lat between -90 and 90),
  dest_lng double precision not null check (dest_lng between -180 and 180),
  fee numeric(10,2) not null check (fee >= 0),
  provider_quote_ref text, expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table public.order_deliveries (
  order_id uuid primary key references public.orders(id) on delete cascade,
  quote_id uuid unique references public.delivery_quotes(id),
  address text not null, area text not null, landmark text not null, instructions text,
  dest_lat double precision not null check (dest_lat between -90 and 90),
  dest_lng double precision not null check (dest_lng between -180 and 180),
  status text not null default 'awaiting_payment' check (status in
    ('awaiting_payment','ready_to_book','booking','booked','booking_failed','booking_unknown','delivered','cancelled')),
  booking_ref text unique, tracking_ref text, last_error text, booked_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create trigger order_deliveries_set_updated_at before update on public.order_deliveries
  for each row execute function public.set_updated_at();
-- Booking worker looks for paid orders still to book, and for stuck ones.
create index order_deliveries_status_idx on public.order_deliveries (status)
  where status in ('ready_to_book','booking','booking_unknown','booking_failed');
alter table public.delivery_quotes enable row level security;
alter table public.order_deliveries enable row level security;
revoke all on public.delivery_quotes, public.order_deliveries from anon, authenticated;
commit;
