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
  if (!UUID_REGEX.test(actorProfileId)) return false;
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();
  const role = String(data?.role || "").toLowerCase();
  return Boolean(data && data.is_active !== false && (role === "admin" || role === "manager"));
}

export async function GET(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
      );
    }

    const actorProfileId = String(
      req.nextUrl.searchParams.get("actorProfileId") ?? ""
    ).trim();

    if (!(await verifyAdmin(supabaseAdmin, actorProfileId))) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const { data, error } = await supabaseAdmin
      .from("enrollments")
      .select(
        "id, athlete_id, tuition_amount, discount_amount, admin_discount_percent, paid_amount, profiles!enrollments_athlete_id_fkey(full_name)"
      )
      .eq("enrollment_status", "active")
      .order("enrolled_at", { ascending: false });

    if (error) {
      return NextResponse.json(
        { error: `خطا در دریافت لیست ثبت‌نام‌ها: ${error.message}` },
        { status: 500 }
      );
    }

    const rows = (data || []).map((row) => {
      const prof = (row as { profiles?: { full_name?: string } | { full_name?: string }[] | null }).profiles;
      const fullName = Array.isArray(prof)
        ? prof[0]?.full_name || "ورزشکار"
        : prof?.full_name || "ورزشکار";
      return {
        enrollment_id: row.id,
        athlete_id: row.athlete_id,
        full_name: fullName,
        tuition_amount: Number(row.tuition_amount || 0),
        discount_amount: Number(row.discount_amount || 0),
        admin_discount_percent: Number(row.admin_discount_percent || 0),
        paid_amount: Number(row.paid_amount || 0),
      };
    });

    return NextResponse.json(
      { ok: true, items: rows },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ error: "بدنه درخواست نامعتبر است." }, { status: 400 });
    }

    const actorProfileId = String(body.actorProfileId ?? "").trim();
    if (!(await verifyAdmin(supabaseAdmin, actorProfileId))) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const rawIds = Array.isArray(body.enrollmentIds) ? body.enrollmentIds : [];
    const enrollmentIds = rawIds
      .map((id) => String(id).trim())
      .filter((id) => UUID_REGEX.test(id));

    const discountPercent = Number(body.discountPercent);
    if (
      enrollmentIds.length === 0 ||
      !Number.isInteger(discountPercent) ||
      discountPercent < 0 ||
      discountPercent > 100
    ) {
      return NextResponse.json(
        { error: "انتخاب حداقل یک ورزشکار و وارد کردن درصد معتبر (۰ تا ۱۰۰) الزامی است." },
        { status: 400 }
      );
    }

    const { data: enrollments, error: fetchErr } = await supabaseAdmin
      .from("enrollments")
      .select("id, tuition_amount")
      .in("id", enrollmentIds);

    if (fetchErr || !enrollments) {
      return NextResponse.json(
        { error: `خطا در خواندن ثبت‌نام‌ها: ${fetchErr?.message || ""}` },
        { status: 500 }
      );
    }

    for (const enr of enrollments) {
      const tuition = Math.max(0, Number(enr.tuition_amount || 0));
      const nextDiscountAmount = Math.round((tuition * discountPercent) / 100);
      const { error: updErr } = await supabaseAdmin
        .from("enrollments")
        .update({
          admin_discount_percent: discountPercent,
          discount_amount: nextDiscountAmount,
        })
        .eq("id", enr.id);

      if (updErr) {
        return NextResponse.json(
          { error: `خطا در اعمال تخفیف: ${updErr.message}` },
          { status: 500 }
        );
      }
    }

    return NextResponse.json(
      { ok: true, updatedCount: enrollments.length, discountPercent },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
