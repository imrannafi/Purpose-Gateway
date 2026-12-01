-- merchants.live_mode_enabled is a GENERATED column (mode = 'live') and `mode`
-- is already protected, so the live_mode_enabled lines added to
-- private.guard_merchant() in 20261202000100 were redundant (and assigning to
-- a generated column in a trigger is fragile). Restore the original function.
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
    NEW.approved_by := NULL;  NEW.approved_at := NULL;
    NEW.suspended_reason := NULL; NEW.suspended_at := NULL; NEW.deleted_at := NULL;
    NEW.created_by := auth.uid();
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status OR NEW.kyc_status IS DISTINCT FROM OLD.kyc_status
     OR NEW.kyc_verified_at IS DISTINCT FROM OLD.kyc_verified_at OR NEW.mode IS DISTINCT FROM OLD.mode
     OR NEW.risk_level IS DISTINCT FROM OLD.risk_level OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
     OR NEW.approved_at IS DISTINCT FROM OLD.approved_at OR NEW.suspended_reason IS DISTINCT FROM OLD.suspended_reason
     OR NEW.suspended_at IS DISTINCT FROM OLD.suspended_at OR NEW.merchant_code IS DISTINCT FROM OLD.merchant_code
     OR NEW.settlement_cycle_days IS DISTINCT FROM OLD.settlement_cycle_days OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'Only platform admins can change status, KYC, risk, mode or settlement fields' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;
