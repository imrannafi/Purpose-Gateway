/* Supabase client for the admin dashboard.
   The URL and publishable key are public values (safe in the browser). Every
   query runs as the signed-in user, and row-level security only opens platform
   data to accounts with an active row in public.admin_users. */
import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || 'https://afxkblqmnburvqmjgffk.supabase.co').replace(/\/+$/, '');
const PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_CTDPZKiIUIZTv5Bj9l72jg_5zdV5XDU';

export const AUTH_STORAGE_KEY = 'pg.admin.auth';

export const supabase = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: AUTH_STORAGE_KEY },
});
