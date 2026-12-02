-- =====================================================================
-- Purpose Gateway — hosted checkout core + security hardening
--
-- Builds on the existing unified schema (created before migrations were
-- tracked). Additive only: no existing table is dropped.
--
--  1. Security fixes found in the audit
--  2. Payments created through the API (nullable method until chosen,
--     webhook URL, idempotency request fingerprint)
--  3. payment_attempts: one row per provider attempt
--  4. webhook_signing_secrets: per merchant + environment, encrypted
--  5. Provider integration status (no fabricated health metrics)
--  6. Realtime publication for dashboard sync
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1a. Merchants must not be able to switch on live mode themselves.
--     (guard_merchant already protects status/KYC/mode/risk, but not
--     live_mode_enabled.)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.guard_merchant()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  IF private.is_privileged() THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending';  NEW.kyc_status := 'not_started'; NEW.kyc_verified_at := NULL;
    NEW.mode := 'test';       NEW.risk_level := 'low';
    NEW.live_mode_enabled := false;
    NEW.approved_by := NULL;  NEW.approved_at := NULL;
    NEW.suspended_reason := NULL; NEW.suspended_at := NULL; NEW.deleted_at := NULL;
    NEW.created_by := auth.uid();
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status OR NEW.kyc_status IS DISTINCT FROM OLD.kyc_status
     OR NEW.kyc_verified_at IS DISTINCT FROM OLD.kyc_verified_at OR NEW.mode IS DISTINCT FROM OLD.mode
     OR NEW.live_mode_enabled IS DISTINCT FROM OLD.live_mode_enabled
     OR NEW.risk_level IS DISTINCT FROM OLD.risk_level OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
     OR NEW.approved_at IS DISTINCT FROM OLD.approved_at OR NEW.suspended_reason IS DISTINCT FROM OLD.suspended_reason
     OR NEW.suspended_at IS DISTINCT FROM OLD.suspended_at OR NEW.merchant_code IS DISTINCT FROM OLD.merchant_code
     OR NEW.settlement_cycle_days IS DISTINCT FROM OLD.settlement_cycle_days OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'Only platform admins can change status, KYC, risk, mode, live mode or settlement fields' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;

-- ---------------------------------------------------------------------
-- 1b. API keys are managed only by the server (Edge Function "keys").
--     Members could previously UPDATE key_hash / status / scopes from the
--     browser, e.g. re-activate a revoked key.
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS member_update ON public.api_keys;

-- Publishable keys are not secret; store them in full so the dashboard can
-- show them. Secret keys are only ever stored as a SHA-256 hash.
ALTER TABLE public.api_keys ADD COLUMN IF NOT EXISTS publishable_key text;
ALTER TABLE public.api_keys DROP CONSTRAINT IF EXISTS api_keys_publishable_only;
ALTER TABLE public.api_keys ADD CONSTRAINT api_keys_publishable_only
  CHECK (publishable_key IS NULL OR key_type = 'publishable');

-- ---------------------------------------------------------------------
-- 1c. SECURITY DEFINER functions callable by anyone through /rest/v1/rpc.
--     The hosted checkout now goes through the "checkout" Edge Function.
-- ---------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.get_checkout_session(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_group_invite(text)     FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Payments created through the merchant API
-- ---------------------------------------------------------------------
-- The customer chooses the method on the hosted checkout, after creation.
ALTER TABLE public.transactions ALTER COLUMN payment_method_id DROP NOT NULL;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS webhook_url text;
-- SHA-256 of the canonical create request: an Idempotency-Key reused with a
-- different body is rejected instead of silently returning another payment.
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS idempotency_request_hash text;
CREATE INDEX IF NOT EXISTS idx_tx_merchant_env_created
  ON public.transactions (merchant_id, environment, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_checkout_session ON public.transactions (checkout_session_id);

-- ---------------------------------------------------------------------
-- 3. Payment attempts: one row each time a customer starts paying with a
--    provider. Status is only ever advanced by server-side verification.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_attempts (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id       uuid NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  merchant_id          uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  environment          public.environment NOT NULL,
  provider_id          smallint REFERENCES public.payment_providers(id),
  status               text NOT NULL DEFAULT 'created'
                       CHECK (status IN ('created','redirected','verifying','succeeded','failed','cancelled','error')),
  provider_payment_id  text,
  redirect_url         text,
  failure_code         text,
  failure_message      text,
  -- Sanitised provider responses (never credentials, OTPs or PINs)
  provider_response    jsonb NOT NULL DEFAULT '{}'::jsonb,
  client_ip            inet,
  user_agent           text,
  verified_at          timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_attempts_tx ON public.payment_attempts (transaction_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attempts_merchant ON public.payment_attempts (merchant_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_attempts_provider_payment
  ON public.payment_attempts (provider_id, provider_payment_id) WHERE provider_payment_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_payment_attempts_updated_at ON public.payment_attempts;
CREATE TRIGGER trg_payment_attempts_updated_at BEFORE UPDATE ON public.payment_attempts
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

ALTER TABLE public.payment_attempts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_all ON public.payment_attempts;
CREATE POLICY admin_all ON public.payment_attempts TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS member_read ON public.payment_attempts;
CREATE POLICY member_read ON public.payment_attempts FOR SELECT TO authenticated
  USING ((SELECT private.is_merchant_member(payment_attempts.merchant_id)));

-- ---------------------------------------------------------------------
-- 4. Webhook signing secrets (one per merchant + environment).
--    secret_ciphertext is AES-GCM encrypted with GATEWAY_ENCRYPTION_KEY,
--    which exists only as an Edge Function secret. Browsers can read the
--    last four characters, never the ciphertext.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.webhook_signing_secrets (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id        uuid NOT NULL REFERENCES public.merchants(id) ON DELETE CASCADE,
  environment        public.environment NOT NULL,
  secret_ciphertext  text NOT NULL,
  last_four          char(4) NOT NULL,
  created_by         uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  rotated_at         timestamptz,
  UNIQUE (merchant_id, environment)
);
ALTER TABLE public.webhook_signing_secrets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS admin_all ON public.webhook_signing_secrets;
CREATE POLICY admin_all ON public.webhook_signing_secrets TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS member_read ON public.webhook_signing_secrets;
CREATE POLICY member_read ON public.webhook_signing_secrets FOR SELECT TO authenticated
  USING ((SELECT private.is_merchant_member(webhook_signing_secrets.merchant_id, '{owner,admin,developer}'::public.merchant_role[])));
REVOKE ALL ON public.webhook_signing_secrets FROM anon, authenticated;
GRANT SELECT (id, merchant_id, environment, last_four, created_at, rotated_at)
  ON public.webhook_signing_secrets TO authenticated;

-- The endpoint's own encrypted secret column is likewise server-only.
-- (A column-level REVOKE has no effect while a table-level SELECT grant
-- exists, so revoke the table grant and re-grant the safe columns.)
REVOKE SELECT ON public.webhook_endpoints FROM anon, authenticated;
GRANT SELECT (id, merchant_id, environment, url, description, enabled_events, signing_secret_ref,
              signing_secret_last_four, api_version, status, consecutive_failures, disabled_reason,
              created_by, created_at, updated_at)
  ON public.webhook_endpoints TO authenticated;

-- ---------------------------------------------------------------------
-- 5. Provider integration status. A method can only be offered when the
--    gateway has a working, credentialed integration for it.
--    The seeded health metrics were fabricated: reset them.
-- ---------------------------------------------------------------------
ALTER TABLE public.payment_providers ADD COLUMN IF NOT EXISTS integration_status text NOT NULL DEFAULT 'pending'
  CHECK (integration_status IN ('pending','available','disabled'));
ALTER TABLE public.payment_providers ALTER COLUMN health_status DROP NOT NULL;
UPDATE public.payment_providers
   SET integration_status = 'pending', health_status = NULL, uptime_30d = NULL,
       success_rate_24h = NULL, avg_latency_ms = NULL, last_health_check_at = NULL;

-- ---------------------------------------------------------------------
-- 6. Realtime: dashboards subscribe to these (RLS still applies to every
--    subscriber, so merchants only receive their own rows).
-- ---------------------------------------------------------------------
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['transactions','payment_attempts','refunds','checkout_sessions','webhook_deliveries','events','api_keys','merchants']
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;
