// Payment provider adapter layer.
//
// A payment method is offered on the hosted checkout ONLY when all of these hold:
//   1. an adapter for the provider is registered in ADAPTERS below,
//   2. the adapter reports its credentials are configured for the environment
//      (credentials live in Edge Function secrets, never in the database/browser),
//   3. payment_providers.integration_status = 'available' (set by a platform admin).
//
// Registered today: DEMO adapters for the 11 mobile-banking providers
// (demo_provider.ts, university showcase). They send the customer to the
// clearly labelled demo simulator instead of the real provider and work with
// test API keys only. A payment still becomes `succeeded` only through
// gw_apply_verification() after verifyPayment() has confirmed the outcome
// server-to-server. Replace a demo adapter with a real one by registering it
// under the same code below.
import { DEMO_ADAPTERS } from "./demo_provider.ts";

export type Environment = "test" | "live";

export interface CreateContext {
  environment: Environment;
  paymentId: string;          // our public payment id (PGT-…)
  attemptId: string;          // payment_attempts.id
  amountMinor: number;
  currency: string;
  description: string | null;
  merchantName: string;
  callbackUrl: string;        // provider returns the customer here (checkout function)
  payerAccount?: string;      // e.g. MFS wallet number entered by the customer (never OTP/PIN)
}

export interface CreateResult {
  providerPaymentId: string;
  redirectUrl: string;        // provider-hosted page (OTP/PIN/card entry happen there)
  raw?: Record<string, unknown>; // sanitised, no credentials
}

export interface VerifyContext {
  environment: Environment;
  providerPaymentId: string;
  amountMinor: number;        // must match what the provider reports
  currency: string;
  callbackParams?: Record<string, string>;
}

export interface VerifyResult {
  outcome: "succeeded" | "failed" | "pending";
  providerReference?: string; // provider transaction id
  payerMasked?: string;
  failureCode?: string;
  failureMessage?: string;
  raw?: Record<string, unknown>;
}

export interface ProviderAdapter {
  code: string;                               // payment_providers.code
  demo?: boolean;                             // true for the demo simulator adapters
  isConfigured(env: Environment): boolean;    // credentials present for this environment
  createPayment(ctx: CreateContext): Promise<CreateResult>;
  verifyPayment(ctx: VerifyContext): Promise<VerifyResult>;
  refund?(ctx: { environment: Environment; providerReference: string; amountMinor: number; reason: string }):
    Promise<{ outcome: "succeeded" | "failed" | "pending"; providerReference?: string; raw?: Record<string, unknown> }>;
}

// Register real adapters here, e.g. `bkash: bkashAdapter` (a real adapter overrides the demo one).
const ADAPTERS: Record<string, ProviderAdapter> = { ...DEMO_ADAPTERS };

export function adapterFor(code: string): ProviderAdapter | null {
  return ADAPTERS[code] ?? null;
}

export type Availability = { available: true } | { available: false; reason: "integration_pending" | "disabled" | "not_supported" };

export function availability(
  provider: { code: string; is_active: boolean; integration_status: string },
  environment: Environment,
): Availability {
  if (!provider.is_active || provider.integration_status === "disabled") return { available: false, reason: "disabled" };
  const a = adapterFor(provider.code);
  if (!a || !a.isConfigured(environment) || provider.integration_status !== "available") {
    return { available: false, reason: "integration_pending" };
  }
  return { available: true };
}

/** Amounts must match exactly what we asked the provider to charge. */
export function assertAmountMatches(expectedMinor: number, reportedMinor: number | undefined): boolean {
  return typeof reportedMinor === "number" && Math.round(reportedMinor) === expectedMinor;
}
