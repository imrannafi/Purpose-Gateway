-- Orders created through the merchant API carry the merchant's own order
-- reference; customer contact details are optional there (the merchant holds
-- them). Keep the original rule for every other order.
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_check CHECK (
  profile_id IS NOT NULL OR guest_email IS NOT NULL OR guest_phone IS NOT NULL
  OR (metadata ? 'merchant_order_id' AND nullif(metadata ->> 'merchant_order_id', '') IS NOT NULL)
);
