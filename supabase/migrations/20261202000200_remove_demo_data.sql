-- =====================================================================
-- Remove the demo seed data found in the audit (approved by the owner).
--
-- Scope is explicit: the 8 seeded merchants (PG-M-000001 … PG-M-000008),
-- the 3 seeded auth accounts, and fabricated history tables. Reference
-- data is kept: payment methods, provider definitions, roles/permissions,
-- docs content, system service definitions, risk/routing rule config and
-- subscription plans. Anything created after the audit is not touched.
-- =====================================================================

CREATE TEMP TABLE demo_merchants ON COMMIT DROP AS
  SELECT id FROM public.merchants
   WHERE merchant_code IN ('PG-M-000001','PG-M-000002','PG-M-000003','PG-M-000004',
                           'PG-M-000005','PG-M-000006','PG-M-000007','PG-M-000008');

CREATE TEMP TABLE demo_profiles ON COMMIT DROP AS
  SELECT unnest(ARRAY['d0000000-0000-4000-8000-00000000ad01',
                      'b4a0c7de-2f61-4b8e-8d0a-91e6f3c2a7b5',
                      '8f6c1d2e-4b7a-4e0e-9c1a-0a1b2c3d4e5f']::uuid[]) AS id;

-- Append-only tables: the guard trigger blocks deletes, so lift it for the
-- cleanup only, then restore it.
ALTER TABLE public.ledger_entries DISABLE TRIGGER trg_ledger_append_only;
ALTER TABLE public.audit_logs     DISABLE TRIGGER trg_audit_append_only;

DELETE FROM public.ledger_entries WHERE merchant_id IN (SELECT id FROM demo_merchants);
DELETE FROM public.audit_logs
 WHERE merchant_id IN (SELECT id FROM demo_merchants)
    OR actor_profile_id IN (SELECT id FROM demo_profiles)
    OR (merchant_id IS NULL AND created_at < '2026-12-02');   -- seeded platform audit rows

ALTER TABLE public.ledger_entries ENABLE TRIGGER trg_ledger_append_only;
ALTER TABLE public.audit_logs     ENABLE TRIGGER trg_audit_append_only;

-- Children with ON DELETE RESTRICT towards merchants / transactions / orders
DELETE FROM public.refunds      WHERE merchant_id IN (SELECT id FROM demo_merchants);
DELETE FROM public.payouts      WHERE merchant_id IN (SELECT id FROM demo_merchants);
DELETE FROM public.settlements  WHERE merchant_id IN (SELECT id FROM demo_merchants);
DELETE FROM public.transactions WHERE merchant_id IN (SELECT id FROM demo_merchants);   -- cascades details/events
DELETE FROM public.orders       WHERE merchant_id IN (SELECT id FROM demo_merchants);   -- cascades items/checkout sessions
DELETE FROM public.products     WHERE merchant_id IN (SELECT id FROM demo_merchants);   -- cascades variants

-- Merchants (cascades keys, members, gateways, balances, settings, stats,
-- usage, notifications, customers, webhooks, payment links, tickets …)
DELETE FROM public.merchants WHERE id IN (SELECT id FROM demo_merchants);

-- Fabricated platform history (no real events have happened yet)
DELETE FROM public.service_uptime_daily WHERE day < '2026-12-02';
DELETE FROM public.activity_events      WHERE created_at < '2026-12-02';
DELETE FROM public.notifications        WHERE created_at < '2026-12-02';

-- Seeded accounts, including the unowned super_admin
DELETE FROM public.admin_users WHERE profile_id IN (SELECT id FROM demo_profiles);
DELETE FROM public.profiles    WHERE id         IN (SELECT id FROM demo_profiles);
DELETE FROM auth.users         WHERE id         IN (SELECT id FROM demo_profiles);
