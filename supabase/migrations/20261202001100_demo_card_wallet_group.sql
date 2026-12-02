-- Demo integrations for cards, Purpose Wallet and group payments (university showcase).
--
--   card    → Visa / Mastercard / Amex through the demo card processor
--             (test card numbers only; the full number never leaves the browser)
--   wallet  → Purpose Wallet (demo balance) through the demo simulator
--   group   → the order is split between friends; each pays a share with any
--             demo mobile-banking provider; the payment succeeds once every
--             share has been collected.

-- What the simulator is standing in for, and the outcome a test card produces.
ALTER TABLE public.demo_provider_payments
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'mfs' CHECK (kind IN ('mfs','card','wallet')),
  ADD COLUMN IF NOT EXISTS scenario text;

-- A share payment belongs to one group member (NULL for ordinary attempts).
ALTER TABLE public.payment_attempts
  ADD COLUMN IF NOT EXISTS group_member_id uuid REFERENCES public.group_payment_members(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS payment_attempts_group_member_idx ON public.payment_attempts(group_member_id) WHERE group_member_id IS NOT NULL;

-- Purpose Gateway's own wallet. (Google Pay / Apple Pay stay pending: no demo for real third-party brands.)
INSERT INTO public.payment_providers (payment_method_id, code, name, description, logo_url, integration_type,
                                      account_number_length, account_number_regex, is_featured, sort_order, integration_status)
SELECT pm.id, 'purpose_wallet', 'Purpose Wallet', 'Pay from your Purpose Wallet balance', NULL, 'redirect',
       10, '^1[3-9][0-9]{8}$', true, 0, 'available'
  FROM public.payment_methods pm
 WHERE pm.code = 'wallet' AND NOT EXISTS (SELECT 1 FROM public.payment_providers WHERE code = 'purpose_wallet');

UPDATE public.payment_providers SET integration_status = 'available'
 WHERE code IN ('visa','mastercard','amex','group');

-- ---------------------------------------------------------------------
-- Apply the verified outcome of one group member's share.
-- The payment succeeds when every share is collected.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gw_apply_share_verification(
  p_attempt uuid, p_outcome text, p_provider_reference text, p_payer_masked text,
  p_failure_code text, p_failure_message text, p_response jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_at     public.payment_attempts%ROWTYPE;
  v_member public.group_payment_members%ROWTYPE;
  v_group  public.group_payments%ROWTYPE;
  v_tx     public.transactions%ROWTYPE;
  v_group_provider smallint;
BEGIN
  IF p_outcome NOT IN ('succeeded','failed','pending') THEN RAISE EXCEPTION 'invalid outcome %', p_outcome; END IF;
  SELECT * INTO v_at FROM public.payment_attempts WHERE id = p_attempt FOR UPDATE;
  IF NOT FOUND OR v_at.group_member_id IS NULL THEN RAISE EXCEPTION 'share_attempt_not_found' USING ERRCODE = 'P0404'; END IF;
  SELECT * INTO v_tx     FROM public.transactions WHERE id = v_at.transaction_id FOR UPDATE;
  SELECT * INTO v_member FROM public.group_payment_members WHERE id = v_at.group_member_id FOR UPDATE;
  SELECT * INTO v_group  FROM public.group_payments WHERE id = v_member.group_payment_id FOR UPDATE;

  UPDATE public.payment_attempts
     SET status = CASE p_outcome WHEN 'pending' THEN 'verifying' ELSE p_outcome END,
         failure_code = p_failure_code, failure_message = p_failure_message,
         provider_response = coalesce(p_response, '{}'::jsonb),
         verified_at = CASE WHEN p_outcome = 'pending' THEN NULL ELSE now() END
   WHERE id = p_attempt;

  IF p_outcome <> 'succeeded' OR v_member.status = 'paid' THEN
    RETURN jsonb_build_object('changed', false, 'member_status', v_member.status);
  END IF;

  UPDATE public.group_payment_members SET status = 'paid', paid_at = now() WHERE id = v_member.id;
  UPDATE public.group_payments SET collected_minor = least(total_minor, collected_minor + v_member.share_minor)
   WHERE id = v_group.id RETURNING * INTO v_group;
  INSERT INTO public.transaction_events (transaction_id, event_type, from_status, to_status, source, payload)
  VALUES (v_tx.id, 'group.share_paid', v_tx.status, v_tx.status, 'provider_verification',
          jsonb_build_object('member', v_member.display_name, 'share_minor', v_member.share_minor,
                             'provider_reference', p_provider_reference, 'collected_minor', v_group.collected_minor));

  IF v_group.collected_minor < v_group.total_minor OR v_tx.status IN ('succeeded','refunded','partially_refunded') THEN
    RETURN jsonb_build_object('changed', true, 'member_status', 'paid', 'collected_minor', v_group.collected_minor);
  END IF;

  -- Every share collected: the payment succeeds.
  SELECT id INTO v_group_provider FROM public.payment_providers WHERE code = 'group';
  UPDATE public.group_payments SET status = 'completed', completed_at = now() WHERE id = v_group.id;
  UPDATE public.transactions
     SET status = 'succeeded', paid_at = now(), completed_at = now(), provider_id = v_group_provider,
         provider_reference = v_group.share_code, payer_account_masked = NULL,
         failure_code = NULL, failure_message = NULL
   WHERE id = v_tx.id;
  UPDATE public.checkout_sessions SET status = 'completed', completed_at = now(), current_step = 'complete'
   WHERE id = v_tx.checkout_session_id;
  UPDATE public.orders SET status = 'paid', paid_at = now(), amount_paid_minor = v_tx.amount_minor WHERE id = v_tx.order_id;
  UPDATE public.customers SET total_spent_minor = total_spent_minor + v_tx.amount_minor,
                              transactions_count = transactions_count + 1, last_seen_at = now()
   WHERE id = v_tx.customer_id;
  PERFORM public.gw_emit_event(v_tx.id, 'payment.succeeded', v_tx.status, 'provider_verification',
                               jsonb_build_object('group', v_group.share_code));
  RETURN jsonb_build_object('changed', true, 'member_status', 'paid', 'collected_minor', v_group.collected_minor, 'completed', true);
END $function$;

REVOKE EXECUTE ON FUNCTION public.gw_apply_share_verification(uuid, text, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gw_apply_share_verification(uuid, text, text, text, text, text, jsonb) TO service_role;
