-- Demo provider integrations (university showcase).
--
-- The 11 mobile-banking providers are connected through a DEMO adapter
-- (supabase/functions/_shared/demo_provider.ts). Instead of a real provider's
-- hosted page, the customer is sent to the Purpose Gateway demo simulator
-- (/demo-pay/<id> on the checkout site), which stands in for the provider:
-- it shows a demo OTP, lets the customer approve, decline or simulate a
-- failure, and records the outcome here. The gateway then verifies that
-- outcome server-to-server exactly as it would with a real provider.
--
-- No real money moves and no real OTP/PIN is ever requested.

CREATE TABLE IF NOT EXISTS public.demo_provider_payments (
  id               text PRIMARY KEY CHECK (id ~ '^dpay_[0-9A-Za-z]{32}$'),
  attempt_id       uuid NOT NULL REFERENCES public.payment_attempts(id) ON DELETE CASCADE,
  provider_code    text NOT NULL,
  environment      public.environment NOT NULL,
  merchant_name    text NOT NULL,
  amount_minor     bigint NOT NULL CHECK (amount_minor > 0),
  currency         char(3) NOT NULL DEFAULT 'BDT',
  payer_account    text,
  otp              text NOT NULL CHECK (otp ~ '^[0-9]{6}$'),
  otp_attempts     smallint NOT NULL DEFAULT 0,
  status           text NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','authorized','declined','failed')),
  failure_code     text,
  failure_message  text,
  trx_id           text UNIQUE,
  return_url       text NOT NULL,
  expires_at       timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
  decided_at       timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS demo_provider_payments_attempt_idx ON public.demo_provider_payments(attempt_id);

-- Server-only: reached through the Edge Functions (service_role), never the Data API.
ALTER TABLE public.demo_provider_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.demo_provider_payments FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.demo_provider_payments TO service_role;

-- Offer the 11 MFS providers on the hosted checkout (via the demo adapter).
UPDATE public.payment_providers
   SET integration_status = 'available'
 WHERE code IN ('bkash','nagad','rocket','upay','tap','surecash','ok_wallet','mcash','mycash','firstcash','cellfin');

-- ---------------------------------------------------------------------
-- Record a provider-confirmed refund atomically and queue webhooks.
-- Called by the merchant API only after the provider adapter reported success.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gw_apply_refund(
  p_tx uuid, p_amount_minor bigint, p_reason public.refund_reason, p_note text,
  p_provider_reference text, p_source text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_tx     public.transactions%ROWTYPE;
  v_refund public.refunds%ROWTYPE;
  v_total  bigint;
  v_status public.transaction_status;
BEGIN
  SELECT * INTO v_tx FROM public.transactions WHERE id = p_tx FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'transaction_not_found' USING ERRCODE = 'P0404'; END IF;
  IF v_tx.status NOT IN ('succeeded','partially_refunded') THEN
    RAISE EXCEPTION 'payment_not_refundable';
  END IF;
  IF p_amount_minor IS NULL OR p_amount_minor <= 0 THEN RAISE EXCEPTION 'invalid_amount'; END IF;
  v_total := v_tx.refunded_minor + p_amount_minor;
  IF v_total > v_tx.amount_minor THEN RAISE EXCEPTION 'refund_exceeds_payment'; END IF;
  v_status := CASE WHEN v_total = v_tx.amount_minor THEN 'refunded' ELSE 'partially_refunded' END;

  INSERT INTO public.refunds (merchant_id, transaction_id, environment, amount_minor, currency, reason, note,
                              status, provider_reference, processed_at)
  VALUES (v_tx.merchant_id, v_tx.id, v_tx.environment, p_amount_minor, v_tx.currency, p_reason, p_note,
          'succeeded', p_provider_reference, now())
  RETURNING * INTO v_refund;

  UPDATE public.transactions SET refunded_minor = v_total, status = v_status WHERE id = v_tx.id;
  UPDATE public.orders
     SET status = CASE WHEN v_status = 'refunded' THEN 'refunded'::public.order_status
                       ELSE 'partially_refunded'::public.order_status END
   WHERE id = v_tx.order_id;

  PERFORM public.gw_emit_event(v_tx.id, 'refund.succeeded', v_tx.status, p_source,
                               jsonb_build_object('refund_id', v_refund.public_id, 'amount_minor', p_amount_minor));

  RETURN jsonb_build_object(
    'refund_id', v_refund.public_id, 'status', 'succeeded',
    'amount', round(p_amount_minor / 100.0, 2), 'amount_minor', p_amount_minor, 'currency', v_tx.currency,
    'reason', p_reason, 'provider_reference', p_provider_reference, 'created_at', v_refund.created_at,
    'payment_status', v_status, 'refunded_amount', round(v_total / 100.0, 2));
END $function$;

REVOKE EXECUTE ON FUNCTION public.gw_apply_refund(uuid, bigint, public.refund_reason, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gw_apply_refund(uuid, bigint, public.refund_reason, text, text, text) TO service_role;
