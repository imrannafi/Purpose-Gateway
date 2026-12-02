// Service-role Supabase client. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are
// injected by the Supabase Edge Runtime; they never reach a browser.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { env, HttpError } from "./http.ts";

let admin: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (!admin) {
    admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return admin;
}

/** Throw a 500 for unexpected database errors (details go to logs only). */
export function must<T>(res: { data: T; error: { message: string; code?: string } | null }, what: string): T {
  if (res.error) {
    console.error(`db error (${what})`, res.error.code, res.error.message);
    throw new HttpError(500, "database_error", `Could not ${what}.`);
  }
  return res.data;
}
