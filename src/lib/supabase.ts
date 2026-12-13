import { createClient } from "@supabase/supabase-js";

const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "")
  .trim()
  .replace(/^NEXT_PUBLIC_SUPABASE_URL=/, "")
  .replace(/^["']|["']$/g, "");

const rawKey = (
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  ""
)
  .trim()
  .replace(/^NEXT_PUBLIC_SUPABASE_(ANON|PUBLISHABLE)_KEY=/, "")
  .replace(/^["']|["']$/g, "");

const isValidUrl =
  rawUrl.startsWith("https://") || rawUrl.startsWith("http://");

const supabaseUrl = isValidUrl ? rawUrl : "https://placeholder.supabase.co";
const supabaseAnonKey = rawKey || "placeholder-anon-key";

export const isSupabaseConfigured = isValidUrl && Boolean(rawKey);

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export function getSupabaseAdmin() {
  const serviceRoleKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY || supabaseAnonKey
  )
    .trim()
    .replace(/^["']|["']$/g, "");
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });
}
