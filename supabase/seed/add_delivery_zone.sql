-- Run in the Supabase SQL editor. Adds ONE delivery option so the map picker appears at checkout.
-- EDIT THE FEE FIRST (replace XX.XX with your flat delivery fee in GHS); it will not run until you do.
-- Today the fee is a flat per-zone fee. A live BikesDrop price needs the BikesDrop API docs.
insert into public.delivery_zones (slug, name, fee, free_over, is_pickup, is_active, display_order, notes)
values ('bikesdrop-delivery', 'Delivery to your address', XX.XX, null, false, true, 20,
        'Choose your location on the map')
on conflict (slug) do nothing;

-- To remove it again:
-- update public.delivery_zones set is_active = false where slug = 'bikesdrop-delivery';
