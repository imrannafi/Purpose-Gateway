/* Supabase client for the developer portal.
   The URL and publishable key are public values (safe in the browser); every
   read is limited to the signed-in member's merchant by row-level security.
   Actions that need server-side secrets (keys, webhook secrets, test
   payments) go through the deployed "dashboard" Edge Function. */
import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || "https://afxkblqmnburvqmjgffk.supabase.co").replace(/\/+$/, "");
const PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_CTDPZKiIUIZTv5Bj9l72jg_5zdV5XDU";

export const AUTH_STORAGE_KEY = "pg.developer.auth";

export const supabase = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: AUTH_STORAGE_KEY },
});
