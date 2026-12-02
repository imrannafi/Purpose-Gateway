// Verify Purpose Gateway webhook signatures:
//   PG-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>
import { createHmac, timingSafeEqual } from "node:crypto";

export const TOLERANCE_SECONDS = 300;

export function verifySignature(rawBody, header, secret, now = Math.floor(Date.now() / 1000)) {
  if (!secret) return { ok: false, reason: "PG_WEBHOOK_SECRET is not configured" };
  const parts = Object.fromEntries(String(header || "").split(",").map((p) => p.trim().split("=", 2)));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || !/^[0-9a-f]{64}$/.test(parts.v1 || "")) return { ok: false, reason: "malformed signature header" };
  if (Math.abs(now - t) > TOLERANCE_SECONDS) return { ok: false, reason: "timestamp outside tolerance" };
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  const ok = timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(parts.v1, "hex"));
  return ok ? { ok: true } : { ok: false, reason: "signature mismatch" };
}
