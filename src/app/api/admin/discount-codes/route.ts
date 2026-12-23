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

  if (error || !actor) {
    return { ok: false as const, status: 403, error: "پروفایل مدیر یافت نشد." };
  }
  if (actor.is_active === false) {
    return { ok: false as const, status: 403, error: "حساب مدیر غیرفعال است." };
  }
  const role = String(actor.role || "").toLowerCase();
  if (role !== "admin" && role !== "manager") {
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
  if (actorProfileId) {
    const auth = await verifyAdmin(supabaseAdmin, actorProfileId);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
  }

  const [codeRes, assignRes] = await Promise.all([
    supabaseAdmin
      .from("discount_codes")
      .select("id, code, discount_type, value, is_active, expires_at, created_at")
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("discount_code_assignments")
      .select("discount_code_id, athlete_id, is_used"),
  ]);

  if (codeRes.error) {
    return NextResponse.json(
      {
        error: codeRes.error.message,
        code: codeRes.error.code,
        details: codeRes.error.details,
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      codes: codeRes.data ?? [],
      assignments: assignRes.data ?? [],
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
    code?: string;
    discount_type?: "percent" | "fixed";
    value?: number;
    athleteIds?: string[];
  } | null;

  const auth = await verifyAdmin(
    supabaseAdmin,
    String(body?.actorProfileId || "").trim()
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const cleanCode = String(body?.code || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  const discountType = body?.discount_type === "fixed" ? "fixed" : "percent";
  const value = Number(body?.value || 0);
  const athleteIds = Array.from(
    new Set((body?.athleteIds || []).filter((id) => UUID_REGEX.test(id)))
  );

  if (!cleanCode || !Number.isFinite(value) || value <= 0) {
    return NextResponse.json(
      { error: "کد تخفیف و مقدار معتبر وارد کنید." },
      { status: 400 }
    );
  }

  if (athleteIds.length === 0) {
    return NextResponse.json(
      { error: "حداقل یک عضو منتخب انتخاب کنید." },
      { status: 400 }
    );
  }

  const { data: codeRow, error: codeErr } = await supabaseAdmin
    .from("discount_codes")
    .upsert(
      {
        code: cleanCode,
        discount_type: discountType,
        value,
        is_active: true,
      },
      { onConflict: "code" }
    )
    .select("id, code")
    .single();

  if (codeErr || !codeRow) {
    return NextResponse.json(
      {
        error: codeErr?.message || "خطا در ثبت کد تخفیف.",
        code: codeErr?.code,
        details: codeErr?.details,
      },
      { status: 500 }
    );
  }

  const rows = athleteIds.map((athlete_id) => ({
    discount_code_id: codeRow.id,
    athlete_id,
  }));

  const { error: assignErr } = await supabaseAdmin
    .from("discount_code_assignments")
    .upsert(rows, {
      onConflict: "discount_code_id,athlete_id",
      ignoreDuplicates: true,
    });

  if (assignErr) {
    return NextResponse.json(
      {
        error: assignErr.message,
        code: assignErr.code,
        details: assignErr.details,
      },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { ok: true, code: codeRow, assigned: rows.length },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
