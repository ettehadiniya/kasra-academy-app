import { createClient } from "@supabase/supabase-js";

const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "")
  .trim()
  .replace(/^["']|["']$/g, "");

const isValidUrl =
  rawUrl.startsWith("https://") || rawUrl.startsWith("http://");

const supabaseUrl = isValidUrl ? rawUrl : "https://placeholder.supabase.co";
const supabaseAnonKey = (
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-anon-key"
)
  .trim()
  .replace(/^["']|["']$/g, "");

export const isSupabaseConfigured =
  isValidUrl && Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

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
