-- Provider logo files shipped with the checkout are PNGs
-- (checkout deshboard/public/assets/img/mfs/*.png); the seeded paths pointed to .svg.
UPDATE public.payment_providers
   SET logo_url = regexp_replace(logo_url, '\.svg$', '.png')
 WHERE logo_url LIKE '/assets/img/mfs/%.svg';
