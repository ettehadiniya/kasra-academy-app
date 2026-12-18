import { createClient } from "@supabase/supabase-js";

const directSupabaseUrl = "https://pcoaeqfvjahuaunoqkky.supabase.co";
const envUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();

const supabaseUrl =
  envUrl.startsWith("https://") && envUrl.includes("supabase.co")
    ? envUrl
    : directSupabaseUrl;

const envAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();
const fallbackAnonKey =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBjb2FlcWZ2amFodWF1bm9xa2t5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMDkxMzUsImV4cCI6MjExMjY4NTEzNX0.DkNEmTIKt2XqHGY111zXdNnwBV2ER-sZqGZVi6eI7Ec";

const supabaseAnonKey = envAnonKey.startsWith("eyJ")
  ? envAnonKey
  : fallbackAnonKey;

export const isSupabaseConfigured = true;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export function getSupabaseAdmin() {
  const serviceRoleKey =
    (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim() || supabaseAnonKey;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });
}
