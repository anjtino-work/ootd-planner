import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export function supabaseConfigured() { return Boolean(url && key && !key.includes("YOUR_")); }
export function supabaseBrowser() {
  if (!supabaseConfigured()) throw new Error("Add your Supabase URL and publishable key to .env.local.");
  return createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
}