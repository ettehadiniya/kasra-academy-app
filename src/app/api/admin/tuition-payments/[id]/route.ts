import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_STATUSES = new Set(["pending", "verified", "approved", "rejected"]);

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .trim();
}

async function authorizeAdmin(
  supabaseAdmin: ServiceClient,
  actorProfileId: string
): Promise<NextResponse | null> {
  if (!UUID_REGEX.test(actorProfileId)) {
    return NextResponse.json(
      { error: "شناسه مدیر نامعتبر است." },
      { status: 401 }
    );
  }

  const { data: actor, error } = await supabaseAdmin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();

  if (error || !actor || actor.is_active === false) {
    return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
  }

  const role = String(actor.role || "").toLowerCase();
  if (role !== "admin" && role !== "manager") {
    return NextResponse.json(
      { error: "فقط مدیر یا سرپرست مجاز به ویرایش و تأیید رسیدهای شهریه است." },
      { status: 403 }
    );
  }

  return null;
}

async function recalculateAthleteEnrollment(
  supabaseAdmin: ServiceClient,
  athleteId: string,
  discountToApply?: { code: string | null; amount: number; shouldApply: boolean }
) {
  const [verifiedRes, enrRes] = await Promise.all([
    supabaseAdmin
      .from("tuition_payments")
      .select("amount, status")
      .eq("athlete_id", athleteId)
      .in("status", ["verified", "approved"]),
    supabaseAdmin
      .from("enrollments")
      .select(
        "id, tuition_amount, discount_amount, discount_code, paid_amount, payment_status, enrollment_status, enrolled_at"
      )
      .eq("athlete_id", athleteId)
      .in("enrollment_status", ["active", "pending_approval"])
      .order("enrolled_at", { ascending: false })
      .limit(5),
  ]);

  if (verifiedRes.error || enrRes.error) {
    return {
      error:
        verifiedRes.error?.message ||
        enrRes.error?.message ||
        "خطا در بازمحاسبه شهریه",
      enrollment: null,
    };
  }

  const totalVerifiedPaid = (verifiedRes.data ?? []).reduce(
    (sum, row: { amount: number | null }) =>
      sum + Math.max(0, Number(row.amount || 0)),
    0
  );

  const enrollments = (enrRes.data ?? []) as Array<{
    id: string;
    tuition_amount: number | null;
    discount_amount: number | null;
    discount_code: string | null;
    paid_amount: number | null;
    payment_status: string | null;
    enrollment_status: string | null;
  }>;

  if (enrollments.length === 0) {
    return { error: null, enrollment: null };
  }

  // اولویت با ثبت‌نام فعال و دارای مبلغ شهریه
  enrollments.sort((a, b) => {
    const score = (r: typeof a) =>
      (r.enrollment_status === "active" ? 10 : 0) +
      (Number(r.tuition_amount || 0) > 0 ? 5 : 0);
    return score(b) - score(a);
  });

  const target = enrollments[0];

  // اعمال تخفیف یک‌باره هنگام تأیید رسید (بدون تکرار در ویرایش‌های بعدی)
  let nextDiscountAmount = Math.max(0, Number(target.discount_amount || 0));
  let nextDiscountCode = target.discount_code || null;

  if (discountToApply?.shouldApply && discountToApply.amount > 0) {
    const alreadyHasCode =
      Boolean(discountToApply.code) &&
      target.discount_code === discountToApply.code &&
      nextDiscountAmount >= discountToApply.amount;

    if (!alreadyHasCode) {
      nextDiscountAmount = Math.min(
        Math.max(0, Number(target.tuition_amount || 0)),
        nextDiscountAmount + Math.max(0, Number(discountToApply.amount || 0))
      );
      nextDiscountCode = discountToApply.code || nextDiscountCode;
    }
  }

  const netTuition = Math.max(
    0,
    Number(target.tuition_amount || 0) - nextDiscountAmount
  );

  let nextPaymentStatus = target.payment_status || "unpaid";
  if (nextPaymentStatus !== "exempt") {
    if (netTuition > 0 && totalVerifiedPaid >= netTuition) {
      nextPaymentStatus = "paid";
    } else if (totalVerifiedPaid > 0) {
      nextPaymentStatus = "partial";
    } else {
      nextPaymentStatus = "unpaid";
    }
  }

  const { data: updatedEnrollment, error: updErr } = await supabaseAdmin
    .from("enrollments")
    .update({
      paid_amount: totalVerifiedPaid,
      discount_amount: nextDiscountAmount,
      discount_code: nextDiscountCode,
      payment_status: nextPaymentStatus,
    })
    .eq("id", target.id)
    .select(
      "id, tuition_amount, discount_amount, discount_code, paid_amount, payment_status"
    )
    .single();

  if (updErr) {
    return { error: updErr.message, enrollment: null };
  }

  return { error: null, enrollment: updatedEnrollment };
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
      );
    }

    const { id: paymentId } = await context.params;
    if (!UUID_REGEX.test(paymentId)) {
      return NextResponse.json(
        { error: "شناسه رسید نامعتبر است." },
        { status: 400 }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body) {
      return NextResponse.json(
        { error: "بدنه درخواست نامعتبر است." },
        { status: 400 }
      );
    }

    const actorProfileId = String(body.actorProfileId ?? "").trim();
    const authErr = await authorizeAdmin(supabaseAdmin, actorProfileId);
    if (authErr) return authErr;

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from("tuition_payments")
      .select(
        "id, athlete_id, amount, status, tracking_code, admin_note, discount_code, discount_amount"
      )
      .eq("id", paymentId)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json(
        { error: "رسید مورد نظر یافت نشد." },
        { status: 404 }
      );
    }

    const patch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    let normalizedNextStatus: string | null = null;
    if (body.status !== undefined) {
      const nextStatus = String(body.status).trim().toLowerCase();
      if (!VALID_STATUSES.has(nextStatus)) {
        return NextResponse.json(
          {
            error:
              "وضعیت ارسال‌شده نامعتبر است (pending / verified / approved / rejected).",
          },
          { status: 400 }
        );
      }
      patch.status = nextStatus;
      normalizedNextStatus = nextStatus;
    }

    if (body.amount !== undefined) {
      const cleanAmount = normalizeDigits(String(body.amount)).replace(
        /[,،\s]/g,
        ""
      );
      const parsedAmount = Number(cleanAmount);
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        return NextResponse.json(
          { error: "مبلغ باید عددی معتبر و بزرگ‌تر از صفر باشد." },
          { status: 400 }
        );
      }
      patch.amount = Math.round(parsedAmount);
    }

    if (body.tracking_code !== undefined) {
      const cleanTracking = normalizeDigits(String(body.tracking_code ?? ""));
      patch.tracking_code = cleanTracking || null;
    }

    if (body.admin_note !== undefined) {
      const cleanNote = String(body.admin_note ?? "").trim();
      patch.admin_note = cleanNote || null;
    }

    const { data: updatedPayment, error: updateErr } = await supabaseAdmin
      .from("tuition_payments")
      .update(patch)
      .eq("id", paymentId)
      .select("*")
      .single();

    if (updateErr) {
      if (updateErr.code === "23505") {
        return NextResponse.json(
          {
            error:
              "رسید دیگری با همین مبلغ، تاریخ و شماره پیگیری از قبل وجود دارد.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: `خطا در ذخیره تغییرات رسید: ${updateErr.message}` },
        { status: 500 }
      );
    }

    const prevStatus = String(existing.status || "").toLowerCase();
    const isNewlyVerified =
      (normalizedNextStatus === "verified" ||
        normalizedNextStatus === "approved") &&
      prevStatus !== "verified" &&
      prevStatus !== "approved";

    const discountAmountFromRow = Number(
      updatedPayment?.discount_amount ?? existing.discount_amount ?? 0
    );
    const discountCodeFromRow =
      (updatedPayment?.discount_code ?? existing.discount_code ?? null) as
        | string
        | null;

    // بازمحاسبه خودکار paid_amount، discount_amount و payment_status در enrollments
    const recalc = await recalculateAthleteEnrollment(
      supabaseAdmin,
      existing.athlete_id,
      {
        code: discountCodeFromRow,
        amount: discountAmountFromRow,
        shouldApply: isNewlyVerified && discountAmountFromRow > 0,
      }
    );

    if (recalc.error) {
      return NextResponse.json(
        {
          ok: true,
          payment: updatedPayment,
          warning: `رسید ذخیره شد اما بازمحاسبه ثبت‌نام خطا داد: ${recalc.error}`,
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        payment: updatedPayment,
        enrollment: recalc.enrollment,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
