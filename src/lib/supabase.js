import { createClient } from '@supabase/supabase-js';

// These are the existing project's PUBLIC client settings, retained so Pages
// deployments keep their current data connection. Never use a service-role key.
const defaultURL = 'https://ndusjwlcvdovdjmivxkj.supabase.co';
const defaultKey = 'sb_publishable_c5vfP787ftelZv6qP2_zGQ__Jvc6_G2';
const url = import.meta.env.VITE_SUPABASE_URL || defaultURL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || defaultKey;
export const offlineMode = import.meta.env.VITE_OFFLINE_MODE === 'true';
let client = null;
try {
  if (!offlineMode && /^https:\/\//.test(url) && key) {
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
} catch { /* The bundled catalogue remains usable with an invalid local config. */ }
export const supabase = client;
