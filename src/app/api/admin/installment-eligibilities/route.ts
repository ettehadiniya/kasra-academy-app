import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function verifyAdmin(
  supabaseAdmin: NonNullable<ReturnType<typeof getServiceClient>>,
  actorProfileId: string
) {
  if (!UUID_REGEX.test(actorProfileId)) {
    return { ok: false as const, status: 401, error: "شناسه مدیر نامعتبر است." };
  }
  const { data: actor, error } = await supabaseAdmin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();

  const role = String(actor?.role || "").toLowerCase();
  if (
    error ||
    !actor ||
    actor.is_active === false ||
    (role !== "admin" && role !== "manager")
  ) {
    return { ok: false as const, status: 403, error: "دسترسی غیرمجاز است." };
  }
  return { ok: true as const };
}

export async function GET(req: NextRequest) {
  const supabaseAdmin = getServiceClient();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY در سرور تنظیم نشده است." },
      { status: 500 }
    );
  }

  const actorProfileId = String(
    req.nextUrl.searchParams.get("actorProfileId") || ""
  ).trim();
  const auth = await verifyAdmin(supabaseAdmin, actorProfileId);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [athRes, eligRes] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id, full_name, phone")
      .eq("role", "athlete")
      .eq("is_active", true)
      .order("full_name", { ascending: true }),
    supabaseAdmin
      .from("tuition_installment_eligibilities")
      .select("athlete_id, installment_count, is_enabled, note, updated_at"),
  ]);

  if (athRes.error || eligRes.error) {
    return NextResponse.json(
      { error: athRes.error?.message || eligRes.error?.message },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      athletes: athRes.data ?? [],
      eligibilities: eligRes.data ?? [],
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const supabaseAdmin = getServiceClient();
  if (!supabaseAdmin) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY در سرور تنظیم نشده است." },
      { status: 500 }
    );
  }

  const body = (await req.json().catch(() => null)) as {
    actorProfileId?: string;
    athleteIds?: string[];
    isEnabled?: boolean;
    note?: string;
  } | null;

  const actorProfileId = String(body?.actorProfileId || "").trim();
  const auth = await verifyAdmin(supabaseAdmin, actorProfileId);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const athleteIds = Array.from(
    new Set((body?.athleteIds || []).filter((id) => UUID_REGEX.test(id)))
  );
  if (athleteIds.length === 0) {
    return NextResponse.json(
      { error: "حداقل یک عضو را انتخاب کنید." },
      { status: 400 }
    );
  }

  const isEnabled = body?.isEnabled !== false;
  const note = String(body?.note || "").trim() || null;
  const now = new Date().toISOString();

  const rows = athleteIds.map((athlete_id) => ({
    athlete_id,
    installment_count: 2,
    is_enabled: isEnabled,
    note,
    updated_by: actorProfileId,
    updated_at: now,
  }));

  const { error } = await supabaseAdmin
    .from("tuition_installment_eligibilities")
    .upsert(rows, { onConflict: "athlete_id" });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(
    { ok: true, count: rows.length, isEnabled },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
