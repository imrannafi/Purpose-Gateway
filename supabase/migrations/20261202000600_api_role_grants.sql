-- =====================================================================
-- Explicit Data API grants.
--
-- This project uses Supabase's "explicit grants" default: tables created by
-- `postgres` give anon / authenticated / service_role only Dxtm — no SELECT,
-- INSERT or UPDATE. The existing schema never added grants, so nothing was
-- reachable through the API and its RLS policies were never exercised.
--
-- Model (least privilege, RLS is the gate):
--   service_role  : full DML (Edge Functions only — the key never reaches a browser)
--   authenticated : DML on tables, filtered row-by-row by the existing RLS
--                   policies; secret columns are never selectable
--   anon          : SELECT only on tables that have a public-read RLS policy
-- No ALTER DEFAULT PRIVILEGES: future tables must grant explicitly.
-- =====================================================================

DO $$
DECLARE
  r record;
  -- Columns no browser role may ever read.
  hidden constant jsonb := '{
    "api_keys":                ["key_hash"],
    "webhook_endpoints":       ["signing_secret_encrypted"],
    "webhook_signing_secrets": ["secret_ciphertext"],
    "provider_credentials":    ["config_enc"]
  }';
  anon_tables constant text[] := ARRAY[
    'api_endpoints','code_samples','doc_categories','doc_articles','tutorials','sdk_libraries',
    'incidents','incident_services','incident_updates','system_services','service_status_checks',
    'service_uptime_daily','onboarding_steps','payment_methods','payment_providers','provider_operators',
    'payment_provider_assets','subscription_plans','products','product_variants'];
  cols text;
BEGIN
  FOR r IN
    SELECT c.relname, c.relkind
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v')
      AND NOT c.relispartition                -- partitions are reached through their parent
      AND c.relname NOT LIKE 'e2e_%'          -- temporary test tables
  LOOP
    -- service_role: full DML
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', r.relname);

    IF r.relkind = 'v' THEN
      EXECUTE format('GRANT SELECT ON public.%I TO authenticated', r.relname);  -- security_invoker views
      CONTINUE;
    END IF;

    IF hidden ? r.relname THEN
      -- Column-level SELECT without the secret columns (a table-level grant would
      -- override column revokes, so grant the safe column list explicitly).
      SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum) INTO cols
      FROM pg_attribute a
      WHERE a.attrelid = format('public.%I', r.relname)::regclass AND a.attnum > 0 AND NOT a.attisdropped
        AND NOT (hidden -> r.relname) ? a.attname::text;
      EXECUTE format('REVOKE SELECT ON public.%I FROM authenticated, anon', r.relname);
      EXECUTE format('GRANT SELECT (%s) ON public.%I TO authenticated', cols, r.relname);
      -- Writes to these tables happen only in Edge Functions (service_role).
      CONTINUE;
    END IF;

    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', r.relname);

    IF r.relname = ANY (anon_tables) THEN
      EXECUTE format('GRANT SELECT ON public.%I TO anon', r.relname);
    END IF;
  END LOOP;

  -- Sequences behind DEFAULT nextval(...) columns (merchant_code, public ids …)
  FOR r IN
    SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'S' AND c.relname NOT LIKE 'e2e_%'
  LOOP
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE public.%I TO authenticated, service_role', r.relname);
  END LOOP;
END $$;

-- Realtime streams whole rows; api_keys now has a column-restricted SELECT, so
-- keep it out of the publication (dashboards re-fetch keys after each action).
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'api_keys') THEN
    ALTER PUBLICATION supabase_realtime DROP TABLE public.api_keys;
  END IF;
END $$;

-- Audit / ledger rows are append-only (trigger) and written by the server.
REVOKE UPDATE, DELETE ON public.audit_logs, public.ledger_entries FROM authenticated;
