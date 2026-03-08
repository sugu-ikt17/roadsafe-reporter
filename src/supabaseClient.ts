import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

const isMissingCreds =
  !supabaseUrl ||
  !supabaseAnonKey ||
  supabaseUrl === 'YOUR_SUPABASE_URL' ||
  supabaseAnonKey === 'YOUR_SUPABASE_ANON_KEY';

if (isMissingCreds) {
  console.warn(
    'Supabase credentials are missing or still set to placeholder values.\n' +
    'Please update your .env file with real VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY values.'
  );
}

// Provide a safe fallback URL so createClient doesn't throw
const safeUrl = isMissingCreds ? 'https://placeholder.supabase.co' : supabaseUrl;
const safeKey = isMissingCreds ? 'placeholder-key' : supabaseAnonKey;

export const supabase = createClient(safeUrl, safeKey);
export const isSupabaseConfigured = !isMissingCreds;
