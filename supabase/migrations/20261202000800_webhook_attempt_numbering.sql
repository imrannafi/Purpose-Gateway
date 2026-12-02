-- webhook_deliveries.attempt is the attempt number (CHECK 1..20): queue new
-- deliveries as attempt 1 instead of 0.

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
  SELECT w.id, v_tx.merchant_id, v_tx.environment, v_event, p_type, p_tx, 1, 'pending', now()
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
    VALUES (v_tx.webhook_url, v_tx.merchant_id, v_tx.environment, v_event, p_type, p_tx, 1, 'pending', now());
  END IF;

  RETURN v_event;
END $function$;
