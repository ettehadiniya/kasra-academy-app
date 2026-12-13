import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://pcoaeqfvjahuaunoqkky.supabase.co";
const supabaseAnonKey = "sb_publishable_iKuDUBQO1r1ccEKjAQNy9w__-O9RLEZ";

export const isSupabaseConfigured = true;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export function getSupabaseAdmin() {
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || supabaseAnonKey;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });
}
