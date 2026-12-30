import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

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

export async function POST(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const actorProfileId = String(formData.get("actorProfileId") || "").trim();
    const athleteId = String(formData.get("athleteId") || "").trim();
    const amount = Number(formData.get("amount") || 0);
    const trackingCode = String(formData.get("trackingCode") || "").trim() || null;
    const receiptDateJalali = String(
      formData.get("receiptDateJalali") || ""
    ).trim();
    const requestedMode =
      String(formData.get("mode") || "full") === "installment_2"
        ? "installment_2"
        : "full";
    const rawStage = String(formData.get("installmentStage") || "full").trim();
    const requestedDiscountCode =
      String(formData.get("discountCode") || "").trim() || null;
    const requestedDiscountAmount = Math.max(
      0,
      Math.round(Number(formData.get("discountAmount") || 0))
    );
    const file = formData.get("file");

    if (!UUID_REGEX.test(actorProfileId) || !UUID_REGEX.test(athleteId)) {
      return NextResponse.json(
        { error: "شناسه والد یا ورزشکار نامعتبر است." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(amount) || amount <= 0 || !receiptDateJalali) {
      return NextResponse.json(
        { error: "مبلغ و تاریخ واریز الزامی است." },
        { status: 400 }
      );
    }

    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json(
        { error: "آپلود تصویر یا فایل رسید الزامی است." },
        { status: 400 }
      );
    }

    // تأیید رابطه والد و فرزند
    const { data: child } = await supabaseAdmin
      .from("profiles")
      .select("id, parent_id")
      .eq("id", athleteId)
      .maybeSingle();

    if (!child || child.parent_id !== actorProfileId) {
      return NextResponse.json(
        { error: "دسترسی غیرمجاز برای ثبت رسید این ورزشکار." },
        { status: 403 }
      );
    }

    // گارد سمت سرور برای پرداخت دو مرحله‌ای
    let installmentStage = "full";
    if (requestedMode === "installment_2") {
      const { data: elig, error: eligErr } = await supabaseAdmin
        .from("tuition_installment_eligibilities")
        .select("is_enabled")
        .eq("athlete_id", athleteId)
        .maybeSingle();

      if (eligErr || !elig?.is_enabled) {
        return NextResponse.json(
          {
            error:
              "امکان پرداخت دو مرحله‌ای برای این عضو فعال نیست. لطفاً پرداخت کامل را انتخاب کنید.",
          },
          { status: 403 }
        );
      }

      installmentStage =
        rawStage === "installment_1" || rawStage === "installment_2"
          ? rawStage
          : "installment_1";
    }

    // کنترل سمت سرور برای سقف کل تخفیف ترم (جلوگیری از تخفیف بیش از حد)
    let safeDiscountAmount = 0;
    if (requestedDiscountAmount > 0) {
      const [enrRes, refSettingsRes] = await Promise.all([
        supabaseAdmin
          .from("enrollments")
          .select(
            "tuition_amount, discount_amount, paid_amount, admin_discount_percent"
          )
          .eq("athlete_id", athleteId)
          .eq("enrollment_status", "active")
          .order("enrolled_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabaseAdmin
          .from("referral_settings")
          .select("max_credit_percent_per_term")
          .eq("id", 1)
          .maybeSingle(),
      ]);

      const tuition = Math.max(0, Number(enrRes.data?.tuition_amount || 0));
      const existingDisc = Math.max(
        0,
        Number(enrRes.data?.discount_amount || 0)
      );
      const paid = Math.max(0, Number(enrRes.data?.paid_amount || 0));
      const remainingTuition = Math.max(0, tuition - existingDisc - paid);

      const adminPct = Math.min(
        100,
        Math.max(0, Number(enrRes.data?.admin_discount_percent || 0))
      );
      const maxCapPct = Math.min(
        100,
        Math.max(
          0,
          Number(refSettingsRes.data?.max_credit_percent_per_term ?? 100)
        )
      );

      const effectiveCapPct =
        adminPct > 0 ? Math.max(0, maxCapPct - adminPct) : maxCapPct;
      const maxTotalDiscountCap = Math.round(
        (remainingTuition * effectiveCapPct) / 100
      );

      safeDiscountAmount =
        remainingTuition > 0
          ? Math.min(
              remainingTuition,
              maxTotalDiscountCap,
              requestedDiscountAmount
            )
          : 0;
    }

    const safeDiscountCode =
      safeDiscountAmount > 0 ? requestedDiscountCode : null;

    // جلوگیری از ثبت تکراری رسید با مبلغ، تاریخ و کد پیگیری یکسان
    if (trackingCode) {
      const { data: dup } = await supabaseAdmin
        .from("tuition_payments")
        .select("id")
        .eq("athlete_id", athleteId)
        .eq("amount", amount)
        .eq("receipt_date_jalali", receiptDateJalali)
        .eq("tracking_code", trackingCode)
        .neq("status", "rejected")
        .limit(1)
        .maybeSingle();

      if (dup) {
        return NextResponse.json(
          { error: "این رسید قبلاً ثبت شده است." },
          { status: 409 }
        );
      }
    }

    const ext = (file.name.split(".").pop() || "jpg")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const objectPath = `${athleteId}/${Date.now()}-${crypto.randomUUID()}.${
      ext || "jpg"
    }`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadErr } = await supabaseAdmin.storage
      .from("tuition-receipts")
      .upload(objectPath, buffer, {
        contentType: file.type || "image/jpeg",
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json(
        { error: `خطا در آپلود رسید: ${uploadErr.message}` },
        { status: 500 }
      );
    }

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from("tuition_payments")
      .insert({
        athlete_id: athleteId,
        submitted_by: actorProfileId,
        amount,
        tracking_code: trackingCode,
        receipt_date_jalali: receiptDateJalali,
        receipt_path: objectPath,
        installment_stage: installmentStage,
        discount_code: safeDiscountCode,
        discount_amount: safeDiscountAmount,
        status: "pending",
      })
      .select("id, status, discount_amount")
      .single();

    if (insertErr) {
      return NextResponse.json(
        { error: `خطا در ثبت رسید: ${insertErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { ok: true, payment: inserted },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
