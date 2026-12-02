// Demo provider adapter (university showcase).
//
// Implements the same ProviderAdapter contract a real bKash/Nagad/… adapter
// would, but the "provider" is the Purpose Gateway demo simulator:
//
//   createPayment  → stores a demo provider payment and returns the simulator
//                    page (/demo-pay/<id> on the checkout site) as redirectUrl
//   (customer)     → approves / declines / simulates a failure on that page
//                    (demo-provider Edge Function records the outcome)
//   verifyPayment  → reads the recorded outcome server-to-server, checks the
//                    amount, and reports succeeded / failed / pending
//   refund         → confirms the refund with a demo reference
//
// Demo adapters run in TEST mode only (test API keys), unless the Edge
// Function secret DEMO_PROVIDERS_LIVE=true is set. No real money moves.
import { db, must } from "./db.ts";
import { randomBase62 } from "./crypto.ts";
import { env } from "./http.ts";
// Type-only import: providers.ts imports this module, so avoid a runtime cycle.
import type { Environment, ProviderAdapter } from "./providers.ts";

/** The 11 mobile-banking providers demonstrated through the simulator. */
export const DEMO_PROVIDER_CODES = [
  "bkash", "nagad", "rocket", "upay", "tap", "surecash", "ok_wallet", "mcash", "mycash", "firstcash", "cellfin",
] as const;

/** Short prefix for demo transaction ids, e.g. BKD-7Q2M9X4KTA. */
const TRX_PREFIX: Record<string, string> = {
  bkash: "BKD", nagad: "NGD", rocket: "RKD", upay: "UPD", tap: "TPD", surecash: "SCD",
  ok_wallet: "OKD", mcash: "MCD", mycash: "MYD", firstcash: "FCD", cellfin: "CFD",
};

export const DEMO_SESSION_MINUTES = 15;

export function demoEnabled(environment: Environment): boolean {
  return environment === "test" || Deno.env.get("DEMO_PROVIDERS_LIVE") === "true";
}

export function demoTrxId(code: string): string {
  return `${TRX_PREFIX[code] ?? "DMO"}-${randomBase62(10).toUpperCase()}`;
}

function demoOtp(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(n).padStart(6, "0");
}

function demoAdapter(code: string): ProviderAdapter {
  return {
    code,
    demo: true,
    isConfigured: demoEnabled,

    async createPayment(ctx) {
      const id = `dpay_${randomBase62(32)}`;
      const expires = new Date(Date.now() + DEMO_SESSION_MINUTES * 60_000).toISOString();
      must(await db().from("demo_provider_payments").insert({
        id, attempt_id: ctx.attemptId, provider_code: code, environment: ctx.environment,
        merchant_name: ctx.merchantName, amount_minor: ctx.amountMinor, currency: ctx.currency,
        payer_account: ctx.payerAccount ?? null, otp: demoOtp(), return_url: ctx.callbackUrl, expires_at: expires,
      }), "create demo provider payment");
      return {
        providerPaymentId: id,
        redirectUrl: `${env("CHECKOUT_BASE_URL").replace(/\/+$/, "")}/demo-pay/${id}`,
        raw: { demo: true, provider: code, demo_payment_id: id, expires_at: expires },
      };
    },

    async verifyPayment(ctx) {
      const row = must(await db().from("demo_provider_payments")
        .select("id, status, amount_minor, currency, trx_id, payer_account, failure_code, failure_message, expires_at")
        .eq("id", ctx.providerPaymentId).maybeSingle(), "load demo provider payment") as {
          id: string; status: string; amount_minor: number; currency: string; trx_id: string | null; payer_account: string | null;
          failure_code: string | null; failure_message: string | null; expires_at: string;
        } | null;

      if (!row) return { outcome: "failed", failureCode: "provider_payment_not_found", failureMessage: "The provider has no record of this payment." };
      const raw = { demo: true, provider: code, demo_payment_id: row.id, demo_status: row.status, trx_id: row.trx_id };

      if (row.status === "authorized") {
        if (Math.round(Number(row.amount_minor)) !== ctx.amountMinor || row.currency !== ctx.currency) {
          return { outcome: "failed", failureCode: "amount_mismatch", failureMessage: "The provider reported a different amount.", raw };
        }
        return { outcome: "succeeded", providerReference: row.trx_id ?? undefined, payerMasked: maskAccount(row.payer_account), raw };
      }
      if (row.status === "declined" || row.status === "failed") {
        return { outcome: "failed", failureCode: row.failure_code ?? "declined", failureMessage: row.failure_message ?? "The payment was not completed.", raw };
      }
      // Still pending: time out once the provider session lapsed.
      if (new Date(row.expires_at) <= new Date()) {
        const message = "The provider session timed out before the payment was approved.";
        must(await db().from("demo_provider_payments")
          .update({ status: "failed", failure_code: "provider_timeout", failure_message: message, decided_at: new Date().toISOString() })
          .eq("id", row.id).eq("status", "pending"), "expire demo provider payment");
        return { outcome: "failed", failureCode: "provider_timeout", failureMessage: message, raw };
      }
      return { outcome: "pending", raw };
    },

    async refund(ctx) {
      return { outcome: "succeeded", providerReference: `${demoTrxId(code)}-RF`, raw: { demo: true, provider: code, original: ctx.providerReference } };
    },
  };
}

export function maskAccount(account: string | null | undefined): string | undefined {
  if (!account) return undefined;
  const d = account.replace(/\D/g, "");
  if (d.length < 6) return undefined;
  return `${d.startsWith("880") ? "+880 " + d.slice(3, 5) : d.slice(0, 2)}••••${d.slice(-4)}`;
}

export const DEMO_ADAPTERS: Record<string, ProviderAdapter> = Object.fromEntries(
  DEMO_PROVIDER_CODES.map((code) => [code, demoAdapter(code)]),
);
