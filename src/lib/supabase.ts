import { createClient } from "@supabase/supabase-js";

const directSupabaseUrl = "https://pcoaeqfvjahuaunoqkky.supabase.co";
const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || directSupabaseUrl;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_iKuDUBQO1r1ccEKjAQNy9w__-O9RLEZ";

export const isSupabaseConfigured = true;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export function getSupabaseAdmin() {
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || supabaseAnonKey;
  return createClient(directSupabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });
}
