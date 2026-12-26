import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getAdminClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function PATCH(req: NextRequest) {
  try {
    const supabase = getAdminClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY ناقص است." },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const actorProfileId = String(body.actorProfileId || "").trim();
    const enrollmentId = String(body.enrollmentId || "").trim();
    const tuitionAmount = Math.max(0, Math.round(Number(body.tuitionAmount)));
    const discountAmount = Math.max(0, Math.round(Number(body.discountAmount || 0)));
    const joinedAtSession =
      body.joinedAtSession !== undefined && body.joinedAtSession !== ""
        ? Math.max(1, Math.round(Number(body.joinedAtSession)))
        : null;
    const tuitionNote = String(body.tuitionNote || "").trim() || null;

    if (!UUID_REGEX.test(actorProfileId) || !UUID_REGEX.test(enrollmentId)) {
      return NextResponse.json(
        { error: "شناسه مدیر یا ثبت‌نام نامعتبر است." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(tuitionAmount)) {
      return NextResponse.json(
        { error: "مبلغ شهریه نامعتبر است." },
        { status: 400 }
      );
    }

    const { data: actor } = await supabase
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    if (
      !actor ||
      actor.is_active === false ||
      !["admin", "manager"].includes(String(actor.role))
    ) {
      return NextResponse.json(
        { error: "فقط مدیر مجاز به تغییر مبلغ شهریه است." },
        { status: 403 }
      );
    }

    const { data, error } = await supabase
      .from("enrollments")
      .update({
        tuition_amount: tuitionAmount,
        discount_amount: discountAmount,
        joined_at_session: joinedAtSession,
        tuition_note: tuitionNote,
      })
      .eq("id", enrollmentId)
      .select("id, tuition_amount, discount_amount, joined_at_session, tuition_note")
      .single();

    if (error) {
      return NextResponse.json(
        { error: `خطا در بروزرسانی شهریه: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, enrollment: data });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره" },
      { status: 500 }
    );
  }
}
