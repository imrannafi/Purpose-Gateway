// HTTP helpers shared by the Edge Functions.

export type Cors = "public" | "none";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, idempotency-key",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export function json(body: unknown, status = 200, cors: Cors = "none", extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...(cors === "public" ? CORS_HEADERS : {}),
      ...extra,
    },
  });
}

export function preflight(cors: Cors): Response | null {
  return new Response(null, { status: 204, headers: cors === "public" ? CORS_HEADERS : {} });
}

export function errorResponse(err: unknown, cors: Cors, requestId?: string): Response {
  if (err instanceof HttpError) {
    return json({ success: false, error: { code: err.code, message: err.message, details: err.details }, request_id: requestId }, err.status, cors);
  }
  console.error("unhandled", err);
  return json({ success: false, error: { code: "internal_error", message: "An internal error occurred." }, request_id: requestId }, 500, cors);
}

export async function readJson(req: Request, maxBytes = 64 * 1024): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "payload_too_large", "Request body is too large.");
  if (!text.trim()) return {};
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error();
    return v as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "invalid_json", "Request body must be a JSON object.");
  }
}

/** Path relative to the function root, e.g. "/api/v1/payments/x" -> "/v1/payments/x" for fn "api". */
export function routePath(req: Request, fn: string): string {
  const p = new URL(req.url).pathname.replace(/\/+$/, "");
  const marker = `/${fn}`;
  const i = p.indexOf(marker);
  const rest = i >= 0 ? p.slice(i + marker.length) : p;
  return rest || "/";
}

export function clientIp(req: Request): string | null {
  const xff = req.headers.get("x-forwarded-for");
  const ip = (xff ? xff.split(",")[0] : req.headers.get("x-real-ip") || "").trim();
  return /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : null;
}

export function env(name: string, fallback?: string): string {
  const v = Deno.env.get(name) ?? fallback;
  if (v === undefined || v === "") throw new Error(`Missing environment variable ${name}`);
  return v;
}
