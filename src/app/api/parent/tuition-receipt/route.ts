import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "application/pdf",
]);

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8MB

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .trim();
}

function detectExtension(file: File): string {
  const mime = (file.type || "").toLowerCase();
  if (mime === "application/pdf") return "pdf";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  if (mime === "image/heic") return "heic";
  if (mime === "image/heif") return "heif";
  const fromName = (file.name.split(".").pop() || "jpg").toLowerCase();
  return /^[a-z0-9]{2,5}$/.test(fromName) ? fromName : "jpg";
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

    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json(
        { error: "فرمت ارسال اطلاعات نامعتبر است." },
        { status: 400 }
      );
    }

    const actorProfileId = String(formData.get("actorProfileId") ?? "").trim();
    const athleteId = String(formData.get("athleteId") ?? "").trim();
    const rawAmount = normalizeDigits(
      String(formData.get("amount") ?? "")
    ).replace(/[,٬\s]/g, "");
    const amount = Number(rawAmount);
    const trackingCode =
      normalizeDigits(String(formData.get("trackingCode") ?? "")) || null;
    const receiptDateJalali = normalizeDigits(
      String(formData.get("receiptDateJalali") ?? "")
    );
    const installmentStageRaw = String(
      formData.get("installmentStage") ?? "full"
    )
      .trim()
      .toLowerCase();
    const installmentStage = [
      "full",
      "installment_1",
      "installment_2",
    ].includes(installmentStageRaw)
      ? installmentStageRaw
      : "full";

    const rawDiscountCode = normalizeDigits(
      String(formData.get("discountCode") ?? "")
    )
      .toUpperCase()
      .replace(/\s+/g, "");

    const file = formData.get("file");

    if (!UUID_REGEX.test(actorProfileId) || !UUID_REGEX.test(athleteId)) {
      return NextResponse.json(
        { error: "شناسه کاربر یا ورزشکار نامعتبر است." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "مبلغ واریزی باید عددی بزرگ‌تر از صفر باشد." },
        { status: 400 }
      );
    }

    if (!receiptDateJalali) {
      return NextResponse.json(
        { error: "وارد کردن تاریخ شمسی واریز الزامی است." },
        { status: 400 }
      );
    }

    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json(
        { error: "آپلود تصویر یا فایل رسید واریز الزامی است." },
        { status: 400 }
      );
    }

    if (
      file.type &&
      !ALLOWED_MIME_TYPES.has(file.type.toLowerCase())
    ) {
      return NextResponse.json(
        { error: "فرمت فایل رسید مجاز نیست (فقط تصویر یا PDF)." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "حجم فایل رسید نباید بیشتر از ۸ مگابایت باشد." },
        { status: 400 }
      );
    }

    // بررسی هویت و رابطه والد-فرزند
    const [actorRes, athleteRes] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("id, role, is_active")
        .eq("id", actorProfileId)
        .maybeSingle(),
      supabaseAdmin
        .from("profiles")
        .select("id, parent_id, is_active")
        .eq("id", athleteId)
        .maybeSingle(),
    ]);

    if (actorRes.error || !actorRes.data || actorRes.data.is_active === false) {
      return NextResponse.json(
        { error: "حساب کاربری یافت نشد یا غیرفعال است." },
        { status: 403 }
      );
    }

    if (athleteRes.error || !athleteRes.data) {
      return NextResponse.json(
        { error: "پرونده ورزشکار یافت نشد." },
        { status: 404 }
      );
    }

    const actorRole = String(actorRes.data.role || "").toLowerCase();
    const isAdmin = actorRole === "admin" || actorRole === "manager";
    const isParentOfAthlete =
      actorRole === "parent" && athleteRes.data.parent_id === actorProfileId;
    const isSelfAthlete =
      actorRole === "athlete" && athleteRes.data.id === actorProfileId;

    if (!isAdmin && !isParentOfAthlete && !isSelfAthlete) {
      return NextResponse.json(
        { error: "شما مجاز به ثبت رسید برای این ورزشکار نیستید." },
        { status: 403 }
      );
    }

    // بررسی کد تخفیف اختصاصی اعضای منتخب در سمت سرور
    let verifiedDiscountCode: string | null = null;
    let verifiedDiscountAmount = 0;
    let discountAssignmentId: string | null = null;

    if (rawDiscountCode) {
      const { data: discountRow, error: discErr } = await supabaseAdmin
        .from("discount_codes")
        .select("id, code, discount_type, value, is_active, expires_at")
        .eq("code", rawDiscountCode)
        .maybeSingle();

      if (discErr || !discountRow || !discountRow.is_active) {
        return NextResponse.json(
          { error: "کد تخفیف واردشده معتبر یا فعال نیست." },
          { status: 400 }
        );
      }

      if (
        discountRow.expires_at &&
        new Date(discountRow.expires_at) < new Date()
      ) {
        return NextResponse.json(
          { error: "مهلت استفاده از کد تخفیف به پایان رسیده است." },
          { status: 400 }
        );
      }

      const { data: assignmentRow, error: assignErr } = await supabaseAdmin
        .from("discount_code_assignments")
        .select("id, is_used")
        .eq("discount_code_id", discountRow.id)
        .eq("athlete_id", athleteId)
        .maybeSingle();

      if (assignErr || !assignmentRow) {
        return NextResponse.json(
          { error: "این کد تخفیف برای این ورزشکار فعال نشده است." },
          { status: 403 }
        );
      }

      if (assignmentRow.is_used) {
        return NextResponse.json(
          { error: "این کد تخفیف قبلاً برای این ورزشکار استفاده شده است." },
          { status: 409 }
        );
      }

      const { data: activeEnrollment } = await supabaseAdmin
        .from("enrollments")
        .select("tuition_amount, discount_amount, paid_amount")
        .eq("athlete_id", athleteId)
        .eq("enrollment_status", "active")
        .order("enrolled_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const baseTuition = Math.max(
        0,
        Number(activeEnrollment?.tuition_amount || 0) -
          Number(activeEnrollment?.discount_amount || 0) -
          Number(activeEnrollment?.paid_amount || 0)
      );
      const refBase = baseTuition > 0 ? baseTuition : amount;
      const rawVal = Number(discountRow.value || 0);

      verifiedDiscountCode = discountRow.code;
      verifiedDiscountAmount =
        discountRow.discount_type === "percent"
          ? Math.round((refBase * Math.min(100, Math.max(0, rawVal))) / 100)
          : Math.min(refBase, Math.max(0, rawVal));
      discountAssignmentId = assignmentRow.id;
    }

    // جلوگیری از ثبت تکراری رسید در بازه کوتاه
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const { data: recentDupes } = await supabaseAdmin
      .from("tuition_payments")
      .select("id, amount, receipt_date_jalali, tracking_code")
      .eq("athlete_id", athleteId)
      .gte("created_at", fiveMinutesAgo);

    const isDuplicate = (recentDupes ?? []).some(
      (row: {
        amount?: number | null;
        receipt_date_jalali?: string | null;
        tracking_code?: string | null;
      }) =>
        Number(row.amount || 0) === amount &&
        (row.receipt_date_jalali || "") === receiptDateJalali &&
        ((trackingCode && row.tracking_code === trackingCode) || !trackingCode)
    );

    if (isDuplicate) {
      return NextResponse.json(
        {
          error:
            "این رسید با همین مبلغ و تاریخ در دقایق اخیر ثبت شده است. از ارسال تکراری خودداری کنید.",
        },
        { status: 409 }
      );
    }

    // آپلود فایل رسید در Storage
    const ext = detectExtension(file);
    const storagePath = `receipts/${athleteId}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${ext}`;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const { error: uploadErr } = await supabaseAdmin.storage
      .from("tuition-receipts")
      .upload(storagePath, buffer, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json(
        { error: `خطا در آپلود فایل رسید: ${uploadErr.message}` },
        { status: 500 }
      );
    }

    const { data: publicUrlData } = supabaseAdmin.storage
      .from("tuition-receipts")
      .getPublicUrl(storagePath);

    const receiptUrl = publicUrlData?.publicUrl || storagePath;

    const { data: inserted, error: insertErr } = await supabaseAdmin
      .from("tuition_payments")
      .insert({
        athlete_id: athleteId,
        submitted_by: actorProfileId,
        amount,
        status: "pending",
        installment_stage: installmentStage,
        discount_code: verifiedDiscountCode,
        discount_amount: verifiedDiscountAmount,
        tracking_code: trackingCode,
        receipt_date_jalali: receiptDateJalali,
        receipt_url: receiptUrl,
      })
      .select(
        "id, athlete_id, amount, status, installment_stage, discount_code, discount_amount, tracking_code, receipt_date_jalali, receipt_url, created_at"
      )
      .single();

    if (insertErr || !inserted) {
      return NextResponse.json(
        {
          error: `خطا در ثبت رسید در دیتابیس: ${
            insertErr?.message || "نامشخص"
          }`,
        },
        { status: 500 }
      );
    }

    if (discountAssignmentId) {
      await supabaseAdmin
        .from("discount_code_assignments")
        .update({ is_used: true, used_at: new Date().toISOString() })
        .eq("id", discountAssignmentId);
    }

    return NextResponse.json(
      { ok: true, payment: inserted },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور",
      },
      { status: 500 }
    );
  }
}
