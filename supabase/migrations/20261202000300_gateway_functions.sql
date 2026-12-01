-- =====================================================================
-- Purpose Gateway — atomic payment operations used by the Edge Functions.
--
-- All functions are SECURITY DEFINER with an empty search_path and are
-- executable ONLY by service_role (the Edge Functions). Browsers cannot
-- call them through /rest/v1/rpc.
-- =====================================================================

-- Webhook deliveries can target a per-payment webhook_url (sent in the
-- create request) as well as endpoints configured in the dashboard.
ALTER TABLE public.webhook_deliveries ALTER COLUMN webhook_endpoint_id DROP NOT NULL;
ALTER TABLE public.webhook_deliveries ADD COLUMN IF NOT EXISTS target_url text;
ALTER TABLE public.webhook_deliveries ADD COLUMN IF NOT EXISTS merchant_id uuid REFERENCES public.merchants(id) ON DELETE CASCADE;
ALTER TABLE public.webhook_deliveries ADD COLUMN IF NOT EXISTS environment public.environment;
ALTER TABLE public.webhook_deliveries DROP CONSTRAINT IF EXISTS webhook_deliveries_target_chk;
ALTER TABLE public.webhook_deliveries ADD CONSTRAINT webhook_deliveries_target_chk
  CHECK (webhook_endpoint_id IS NOT NULL OR target_url IS NOT NULL);
CREATE INDEX IF NOT EXISTS idx_wh_deliveries_due
  ON public.webhook_deliveries (next_retry_at) WHERE status IN ('pending','retrying');
CREATE INDEX IF NOT EXISTS idx_wh_deliveries_merchant
  ON public.webhook_deliveries (merchant_id, created_at DESC);

-- Merchants read their deliveries by merchant_id too (per-payment URLs have no endpoint).
DROP POLICY IF EXISTS member_read_direct ON public.webhook_deliveries;
CREATE POLICY member_read_direct ON public.webhook_deliveries FOR SELECT TO authenticated
  USING (merchant_id IS NOT NULL
         AND (SELECT private.is_merchant_member(webhook_deliveries.merchant_id, '{owner,admin,developer}'::public.merchant_role[])));

-- ---------------------------------------------------------------------
-- Public JSON shape of a payment (used by the API, webhooks, checkout).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gw_payment_json(p_tx uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT jsonb_build_object(
    'payment_id',     t.public_id,
    'status',         CASE WHEN t.status = 'cancelled' AND t.failure_code = 'expired' THEN 'expired'
                           ELSE t.status::text END,
    'amount',         round(t.amount_minor / 100.0, 2),
    'amount_minor',   t.amount_minor,
    'currency',       t.currency,
    'order_id',       t.merchant_order_ref,
    'description',    t.description,
    'environment',    t.environment,
    'payment_method', pm.code,
    'provider',       pp.code,
    'provider_reference', t.provider_reference,
    'refunded_amount', round(t.refunded_minor / 100.0, 2),
    'customer',       CASE WHEN c.id IS NULL THEN NULL ELSE
                        jsonb_build_object('name', c.full_name, 'email', c.email, 'phone', c.phone) END,
    'metadata',       t.metadata,
    'failure',        CASE WHEN t.failure_code IS NULL THEN NULL ELSE
                        jsonb_build_object('code', t.failure_code, 'message', t.failure_message) END,
    'expires_at',     cs.expires_at,
    'created_at',     t.created_at,
    'paid_at',        t.paid_at,
    'cancelled_at',   t.cancelled_at,
    'updated_at',     t.updated_at
  )
  FROM public.transactions t
  LEFT JOIN public.customers c          ON c.id  = t.customer_id
  LEFT JOIN public.checkout_sessions cs ON cs.id = t.checkout_session_id
  LEFT JOIN public.payment_methods pm   ON pm.id = t.payment_method_id
  LEFT JOIN public.payment_providers pp ON pp.id = t.provider_id
  WHERE t.id = p_tx;
$function$;

-- ---------------------------------------------------------------------
-- Record a status change + domain event, and queue webhook deliveries.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gw_emit_event(p_tx uuid, p_type text, p_from public.transaction_status,
                                               p_source text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_tx    public.transactions%ROWTYPE;
  v_event uuid;
  v_body  jsonb;
BEGIN
  SELECT * INTO v_tx FROM public.transactions WHERE id = p_tx;
  IF NOT FOUND THEN RAISE EXCEPTION 'transaction % not found', p_tx; END IF;

  INSERT INTO public.transaction_events (transaction_id, event_type, from_status, to_status, source, payload)
  VALUES (p_tx, p_type, p_from, v_tx.status, p_source, p_payload);

  v_body := jsonb_build_object('payment', public.gw_payment_json(p_tx));
  INSERT INTO public.events (merchant_id, environment, type, resource_type, resource_id, payload)
  VALUES (v_tx.merchant_id, v_tx.environment, p_type, 'payment', p_tx, v_body)
  RETURNING id INTO v_event;

  -- Dashboard-configured endpoints subscribed to this event type
  INSERT INTO public.webhook_deliveries (webhook_endpoint_id, merchant_id, environment, event_id, event_type,
                                         transaction_id, attempt, status, next_retry_at)
  SELECT w.id, v_tx.merchant_id, v_tx.environment, v_event, p_type, p_tx, 0, 'pending', now()
  FROM public.webhook_endpoints w
  WHERE w.merchant_id = v_tx.merchant_id AND w.environment = v_tx.environment AND w.status = 'enabled'
    AND (w.enabled_events IS NULL OR cardinality(w.enabled_events) = 0
         OR p_type = ANY (w.enabled_events) OR '*' = ANY (w.enabled_events));

  -- The payment's own webhook_url, unless already covered by an endpoint above
  IF v_tx.webhook_url IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.webhook_deliveries d JOIN public.webhook_endpoints w ON w.id = d.webhook_endpoint_id
       WHERE d.event_id = v_event AND w.url = v_tx.webhook_url) THEN
    INSERT INTO public.webhook_deliveries (target_url, merchant_id, environment, event_id, event_type,
                                           transaction_id, attempt, status, next_retry_at)
    VALUES (v_tx.webhook_url, v_tx.merchant_id, v_tx.environment, v_event, p_type, p_tx, 0, 'pending', now());
  END IF;

  RETURN v_event;
END $function$;

-- ---------------------------------------------------------------------
-- Create a payment: customer (optional) + order + checkout session +
-- transaction, atomically. Idempotent per (merchant, environment, key).
-- Returns { transaction_id, replay }.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gw_create_payment(
  p_merchant uuid, p_env public.environment, p_api_key uuid,
  p_idempotency_key text, p_request_hash text,
  p_amount_minor bigint, p_currency text, p_order_ref text, p_description text,
  p_success_url text, p_cancel_url text, p_webhook_url text,
  p_customer jsonb, p_metadata jsonb, p_items jsonb,
  p_expires_minutes integer, p_checkout_token text, p_source text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_existing public.transactions%ROWTYPE;
  v_customer uuid;
  v_order    uuid;
  v_session  uuid;
  v_tx       uuid;
  v_email    text := nullif(trim(p_customer ->> 'email'), '');
  v_phone    text := nullif(trim(p_customer ->> 'phone'), '');
  v_name     text := nullif(trim(p_customer ->> 'name'), '');
BEGIN
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing FROM public.transactions
     WHERE merchant_id = p_merchant AND environment = p_env AND idempotency_key = p_idempotency_key;
    IF FOUND THEN
      IF v_existing.idempotency_request_hash IS DISTINCT FROM p_request_hash THEN
        RAISE EXCEPTION 'idempotency_conflict' USING ERRCODE = 'P0409';
      END IF;
      RETURN jsonb_build_object('transaction_id', v_existing.id, 'replay', true);
    END IF;
  END IF;

  IF v_email IS NOT NULL OR v_phone IS NOT NULL THEN
    SELECT id INTO v_customer FROM public.customers
     WHERE merchant_id = p_merchant AND environment = p_env AND deleted_at IS NULL
       AND ((v_email IS NOT NULL AND email::text = v_email) OR (v_phone IS NOT NULL AND phone = v_phone))
     ORDER BY created_at LIMIT 1;
    IF v_customer IS NULL THEN
      INSERT INTO public.customers (merchant_id, environment, full_name, email, phone, first_seen_at, last_seen_at)
      VALUES (p_merchant, p_env, v_name, v_email, v_phone, now(), now())
      RETURNING id INTO v_customer;
    ELSE
      UPDATE public.customers
         SET last_seen_at = now(), full_name = coalesce(full_name, v_name)
       WHERE id = v_customer;
    END IF;
  END IF;

  INSERT INTO public.orders (merchant_id, customer_id, guest_email, guest_phone, status, currency,
                             subtotal_minor, total_minor, metadata, placed_at)
  VALUES (p_merchant, v_customer, v_email, v_phone, 'pending_payment', p_currency,
          p_amount_minor, p_amount_minor,
          jsonb_build_object('merchant_order_id', p_order_ref, 'items', coalesce(p_items, '[]'::jsonb)),
          now())
  RETURNING id INTO v_order;

  INSERT INTO public.checkout_sessions (public_token, order_id, merchant_id, success_url, cancel_url, expires_at)
  VALUES (p_checkout_token, v_order, p_merchant, p_success_url, p_cancel_url,
          now() + make_interval(mins => p_expires_minutes))
  RETURNING id INTO v_session;

  BEGIN
    INSERT INTO public.transactions (merchant_id, environment, customer_id, order_id, checkout_session_id, api_key_id,
                                     status, amount_minor, currency, description, merchant_order_ref,
                                     idempotency_key, idempotency_request_hash, webhook_url, return_url, metadata)
    VALUES (p_merchant, p_env, v_customer, v_order, v_session, p_api_key,
            'pending', p_amount_minor, p_currency, p_description, p_order_ref,
            p_idempotency_key, p_request_hash, p_webhook_url, p_success_url, coalesce(p_metadata, '{}'::jsonb))
    RETURNING id INTO v_tx;
  EXCEPTION WHEN unique_violation THEN
    -- A concurrent request with the same Idempotency-Key won the race.
    RAISE EXCEPTION 'idempotency_retry' USING ERRCODE = 'P0409';
  END;

  PERFORM public.gw_emit_event(v_tx, 'payment.created', NULL, p_source,
                               jsonb_build_object('api_key_id', p_api_key));

  RETURN jsonb_build_object('transaction_id', v_tx, 'replay', false);
END $function$;

-- ---------------------------------------------------------------------
-- Cancel (customer on checkout, or merchant via API/dashboard) or expire.
-- Only open payments can be cancelled.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gw_cancel_payment(p_tx uuid, p_reason text, p_source text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_tx public.transactions%ROWTYPE;
BEGIN
  SELECT * INTO v_tx FROM public.transactions WHERE id = p_tx FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'payment_not_found' USING ERRCODE = 'P0404'; END IF;
  IF v_tx.status NOT IN ('initiated','pending','requires_action') THEN
    RETURN jsonb_build_object('changed', false, 'status', v_tx.status);
  END IF;

  UPDATE public.transactions
     SET status = 'cancelled', cancelled_at = now(),
         failure_code = CASE WHEN p_reason = 'expired' THEN 'expired' ELSE 'cancelled' END,
         failure_message = CASE p_reason
                             WHEN 'expired'  THEN 'The checkout session expired before payment.'
                             WHEN 'customer' THEN 'The customer cancelled the payment.'
                             ELSE 'The merchant cancelled the payment.' END
   WHERE id = p_tx;
  UPDATE public.checkout_sessions
     SET status = CASE WHEN p_reason = 'expired' THEN 'expired'::public.checkout_status
                       ELSE 'abandoned'::public.checkout_status END
   WHERE id = v_tx.checkout_session_id AND status = 'open';
  UPDATE public.orders SET status = 'cancelled', cancelled_at = now()
   WHERE id = v_tx.order_id AND status IN ('draft','pending_payment');
  UPDATE public.payment_attempts SET status = 'cancelled'
   WHERE transaction_id = p_tx AND status IN ('created','redirected');

  PERFORM public.gw_emit_event(p_tx, CASE WHEN p_reason = 'expired' THEN 'payment.expired' ELSE 'payment.cancelled' END,
                               v_tx.status, p_source, jsonb_build_object('reason', p_reason));
  RETURN jsonb_build_object('changed', true, 'status', 'cancelled');
END $function$;

-- ---------------------------------------------------------------------
-- Apply a provider verification result. Called ONLY after the Edge
-- Function has verified the payment server-to-server with the provider.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gw_apply_verification(
  p_attempt uuid, p_outcome text, p_provider_reference text, p_payer_masked text,
  p_failure_code text, p_failure_message text, p_response jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_at public.payment_attempts%ROWTYPE;
  v_tx public.transactions%ROWTYPE;
BEGIN
  IF p_outcome NOT IN ('succeeded','failed','pending') THEN
    RAISE EXCEPTION 'invalid outcome %', p_outcome;
  END IF;
  SELECT * INTO v_at FROM public.payment_attempts WHERE id = p_attempt FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'attempt_not_found' USING ERRCODE = 'P0404'; END IF;
  SELECT * INTO v_tx FROM public.transactions WHERE id = v_at.transaction_id FOR UPDATE;

  UPDATE public.payment_attempts
     SET status = CASE p_outcome WHEN 'pending' THEN 'verifying' ELSE p_outcome END,
         failure_code = p_failure_code, failure_message = p_failure_message,
         provider_response = coalesce(p_response, '{}'::jsonb),
         verified_at = CASE WHEN p_outcome = 'pending' THEN NULL ELSE now() END
   WHERE id = p_attempt;

  IF p_outcome = 'pending' OR v_tx.status IN ('succeeded','refunded','partially_refunded') THEN
    RETURN jsonb_build_object('changed', false, 'status', v_tx.status);
  END IF;

  IF p_outcome = 'succeeded' THEN
    UPDATE public.transactions
       SET status = 'succeeded', paid_at = now(), completed_at = now(), provider_id = v_at.provider_id,
           provider_reference = p_provider_reference, payer_account_masked = p_payer_masked,
           failure_code = NULL, failure_message = NULL
     WHERE id = v_tx.id;
    UPDATE public.checkout_sessions SET status = 'completed', completed_at = now(), current_step = 'complete'
     WHERE id = v_tx.checkout_session_id;
    UPDATE public.orders SET status = 'paid', paid_at = now(), amount_paid_minor = v_tx.amount_minor
     WHERE id = v_tx.order_id;
    UPDATE public.customers SET total_spent_minor = total_spent_minor + v_tx.amount_minor,
                                transactions_count = transactions_count + 1, last_seen_at = now()
     WHERE id = v_tx.customer_id;
    PERFORM public.gw_emit_event(v_tx.id, 'payment.succeeded', v_tx.status, 'provider_verification',
                                 jsonb_build_object('attempt_id', p_attempt));
  ELSE
    -- A failed attempt leaves the payment open so the customer can retry
    -- with another method until the session expires.
    UPDATE public.transactions
       SET status = 'pending', failure_code = p_failure_code, failure_message = p_failure_message
     WHERE id = v_tx.id;
    PERFORM public.gw_emit_event(v_tx.id, 'payment.attempt_failed', v_tx.status, 'provider_verification',
                                 jsonb_build_object('attempt_id', p_attempt, 'code', p_failure_code));
  END IF;
  RETURN jsonb_build_object('changed', true, 'status', p_outcome);
END $function$;

-- Only the Edge Functions (service_role) may call these.
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.gw_payment_json(uuid)',
    'public.gw_emit_event(uuid, text, public.transaction_status, text, jsonb)',
    'public.gw_create_payment(uuid, public.environment, uuid, text, text, bigint, text, text, text, text, text, text, jsonb, jsonb, jsonb, integer, text, text)',
    'public.gw_cancel_payment(uuid, text, text)',
    'public.gw_apply_verification(uuid, text, text, text, text, text, jsonb)']
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;
