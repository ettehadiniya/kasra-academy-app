import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) {
    return NextResponse.json({ allowed: false }, { status: 200 });
  }

  const parentId = String(req.nextUrl.searchParams.get("parentId") || "").trim();
  const athleteId = String(req.nextUrl.searchParams.get("athleteId") || "").trim();

  if (!UUID_REGEX.test(parentId) || !UUID_REGEX.test(athleteId)) {
    return NextResponse.json({ allowed: false }, { status: 200 });
  }

  const supabaseAdmin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // تأیید رابطه والد و فرزند
  const { data: child } = await supabaseAdmin
    .from("profiles")
    .select("id, parent_id")
    .eq("id", athleteId)
    .maybeSingle();

  if (!child || child.parent_id !== parentId) {
    return NextResponse.json({ allowed: false }, { status: 200 });
  }

  const { data: elig } = await supabaseAdmin
    .from("tuition_installment_eligibilities")
    .select("is_enabled, installment_count")
    .eq("athlete_id", athleteId)
    .maybeSingle();

  return NextResponse.json(
    {
      allowed: Boolean(elig?.is_enabled),
      installmentCount: elig?.is_enabled ? 2 : 1,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
