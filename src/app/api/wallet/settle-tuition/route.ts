import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(req: NextRequest) {
  try {
    const supabase = getServiceClient();
    if (!supabase) {
      return NextResponse.json({ error: "تنظیمات سرور ناقص است." }, { status: 500 });
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const actorId = String(body?.actorProfileId ?? "").trim();
    const athleteId = String(body?.athleteId ?? "").trim();
    const enrollmentId = String(body?.enrollmentId ?? "").trim();
    const amountToman = Math.round(Number(body?.amountToman ?? 0));

    if (
      !UUID_REGEX.test(actorId) ||
      !UUID_REGEX.test(athleteId) ||
      !UUID_REGEX.test(enrollmentId) ||
      amountToman <= 0
    ) {
      return NextResponse.json({ error: "اطلاعات تسویه نامعتبر است." }, { status: 400 });
    }

    const [actorRes, athleteRes, enrRes] = await Promise.all([
      supabase.from("profiles").select("id, role, is_active").eq("id", actorId).maybeSingle(),
      supabase.from("profiles").select("id, parent_id").eq("id", athleteId).maybeSingle(),
      supabase
        .from("enrollments")
        .select("id, athlete_id, tuition_amount, discount_amount, paid_amount, payment_status")
        .eq("id", enrollmentId)
        .eq("athlete_id", athleteId)
        .maybeSingle(),
    ]);

    if (!actorRes.data || actorRes.data.is_active === false || !athleteRes.data || !enrRes.data) {
      return NextResponse.json({ error: "دسترسی یا ثبت‌نام نامعتبر است." }, { status: 403 });
    }

    const role = String(actorRes.data.role || "").toLowerCase();
    const allowed =
      role === "admin" ||
      role === "manager" ||
      actorId === athleteId ||
      (role === "parent" && athleteRes.data.parent_id === actorId);

    if (!allowed) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const netTuition = Math.max(
      0,
      Number(enrRes.data.tuition_amount || 0) - Number(enrRes.data.discount_amount || 0)
    );
    const paidSoFar = Math.max(0, Number(enrRes.data.paid_amount || 0));
    const remaining = Math.max(0, netTuition - paidSoFar);

    if (amountToman > remaining) {
      return NextResponse.json(
        { error: `مبلغ درخواستی از مانده شهریه (${remaining.toLocaleString("fa-IR")} تومان) بیشتر است.` },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.rpc("spend_wallet_on_tuition", {
      p_athlete_id: athleteId,
      p_actor_id: actorId,
      p_enrollment_id: enrollmentId,
      p_amount_toman: amountToman,
      p_note: "تسویه شهریه ترم از کیف پول",
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.ok) {
      return NextResponse.json({ error: row?.message || "تسویه ناموفق بود." }, { status: 400 });
    }

    const nextPaid = paidSoFar + amountToman;
    const nextStatus = nextPaid >= netTuition ? "paid" : "partial";

    const { error: updErr } = await supabase
      .from("enrollments")
      .update({ paid_amount: nextPaid, payment_status: nextStatus })
      .eq("id", enrollmentId);

    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });

    return NextResponse.json({
      ok: true,
      balanceAfter: Number(row.balance_after ?? 0),
      paidAmount: nextPaid,
      paymentStatus: nextStatus,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
