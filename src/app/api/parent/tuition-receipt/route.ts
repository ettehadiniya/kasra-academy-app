import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_EXTS = new Set(["jpg", "jpeg", "png", "webp", "pdf"]);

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

function normalizeJalaliDate(raw: string): string {
  const cleaned = normalizeDigits(raw)
    .replace(/[-.\\]/g, "/")
    .replace(/\s+/g, "");
  const parts = cleaned.split("/");
  if (parts.length !== 3) return "";
  const [y, m, d] = parts;
  if (!/^\d{4}$/.test(y) || !/^\d{1,2}$/.test(m) || !/^\d{1,2}$/.test(d)) {
    return "";
  }
  const yn = Number(y);
  const mn = Number(m);
  const dn = Number(d);
  if (yn < 1390 || yn > 1450 || mn < 1 || mn > 12 || dn < 1) return "";
  if (mn <= 6 && dn > 31) return "";
  if (mn > 6 && dn > 30) return "";
  return `${y}/${m.padStart(2, "0")}/${d.padStart(2, "0")}`;
}

async function authorizeParentOrAthlete(
  supabaseAdmin: ServiceClient,
  actorProfileId: string,
  athleteId: string
): Promise<NextResponse | null> {
  if (!UUID_REGEX.test(actorProfileId) || !UUID_REGEX.test(athleteId)) {
    return NextResponse.json(
      { error: "شناسه کاربری یا ورزشکار نامعتبر است." },
      { status: 400 }
    );
  }

  const [actorRes, athleteRes] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle(),
    supabaseAdmin
      .from("profiles")
      .select("id, parent_id")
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
      { error: "پروفایل ورزشکار یافت نشد." },
      { status: 404 }
    );
  }

  const role = String(actorRes.data.role || "").toLowerCase();
  const isAdmin = role === "admin" || role === "manager";
  const isSelf = actorProfileId === athleteId;
  const isParent =
    role === "parent" && athleteRes.data.parent_id === actorProfileId;

  if (!isAdmin && !isSelf && !isParent) {
    return NextResponse.json(
      { error: "شما مجاز به ثبت رسید برای این ورزشکار نیستید." },
      { status: 403 }
    );
  }

  return null;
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

    const contentType = req.headers.get("content-type") || "";
    let actorProfileId = "";
    let athleteId = "";
    let rawAmount = "";
    let rawDate = "";
    let trackingCode = "";
    let paymentMethod = "card_to_card";
    let receiptUrl = "";
    let receiptFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      actorProfileId = String(formData.get("actorProfileId") ?? "").trim();
      athleteId = String(formData.get("athleteId") ?? "").trim();
      rawAmount = String(formData.get("amount") ?? "").trim();
      rawDate = String(formData.get("receipt_date_jalali") ?? "").trim();
      trackingCode = normalizeDigits(
        String(formData.get("tracking_code") ?? "")
      );
      paymentMethod =
        String(formData.get("payment_method") ?? "card_to_card").trim() ||
        "card_to_card";
      receiptUrl = String(formData.get("receipt_url") ?? "").trim();
      const fileEntry = formData.get("file");
      if (fileEntry instanceof File && fileEntry.size > 0) {
        receiptFile = fileEntry;
      }
    } else {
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
      actorProfileId = String(body.actorProfileId ?? "").trim();
      athleteId = String(body.athleteId ?? "").trim();
      rawAmount = String(body.amount ?? "").trim();
      rawDate = String(body.receipt_date_jalali ?? "").trim();
      trackingCode = normalizeDigits(String(body.tracking_code ?? ""));
      paymentMethod =
        String(body.payment_method ?? "card_to_card").trim() || "card_to_card";
      receiptUrl = String(body.receipt_url ?? "").trim();
    }

    // ۱. بررسی دسترسی
    const authErr = await authorizeParentOrAthlete(
      supabaseAdmin,
      actorProfileId,
      athleteId
    );
    if (authErr) return authErr;

    // ۲. اعتبارسنجی اجباری مبلغ، تاریخ و فایل/لینک رسید
    const cleanAmountStr = normalizeDigits(rawAmount).replace(/[,،\s]/g, "");
    const amount = Number(cleanAmountStr);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "وارد کردن مبلغ معتبر (بزرگ‌تر از صفر) الزامی است." },
        { status: 400 }
      );
    }

    const receiptDateJalali = normalizeJalaliDate(rawDate);
    if (!receiptDateJalali) {
      return NextResponse.json(
        { error: "وارد کردن تاریخ معتبر واریز (مثلاً 1405/10/03) الزامی است." },
        { status: 400 }
      );
    }

    if (!receiptFile && !receiptUrl) {
      return NextResponse.json(
        { error: "بارگذاری تصویر یا فایل رسید واریز الزامی است." },
        { status: 400 }
      );
    }

    // ۳. بررسی عدم ثبت تکراری (Fingerprint سمت سرور)
    const { data: duplicates, error: dupErr } = await supabaseAdmin
      .from("tuition_payments")
      .select("id, status")
      .eq("athlete_id", athleteId)
      .eq("amount", Math.round(amount))
      .eq("receipt_date_jalali", receiptDateJalali)
      .in("status", ["pending", "verified"]);

    if (dupErr) {
      return NextResponse.json(
        { error: `خطا در بررسی سوابق رسید: ${dupErr.message}` },
        { status: 500 }
      );
    }

    const hasSameTracking = (duplicates ?? []).length > 0;
    if (hasSameTracking) {
      // اگر کد پیگیری هم مشابه (یا هر دو خالی) باشد، تکراری محسوب می‌شود
      const { data: exactMatch } = await supabaseAdmin
        .from("tuition_payments")
        .select("id, tracking_code")
        .eq("athlete_id", athleteId)
        .eq("amount", Math.round(amount))
        .eq("receipt_date_jalali", receiptDateJalali)
        .in("status", ["pending", "verified"]);

      const isDuplicate = (exactMatch ?? []).some(
        (row) => normalizeDigits(String(row.tracking_code ?? "")) === trackingCode
      );

      if (isDuplicate) {
        return NextResponse.json(
          {
            error:
              "این رسید با همین مبلغ، تاریخ و شماره پیگیری قبلاً ثبت شده است و امکان ارسال مجدد وجود ندارد.",
          },
          { status: 409 }
        );
      }
    }

    // ۴. آپلود فایل رسید در صورت ارسال به‌صورت FormData
    let finalReceiptUrl = receiptUrl;
    if (receiptFile) {
      if (receiptFile.size > MAX_RECEIPT_BYTES) {
        return NextResponse.json(
          { error: "حجم فایل رسید نباید بیشتر از ۵ مگابایت باشد." },
          { status: 400 }
        );
      }
      const rawExt = receiptFile.name.split(".").pop()?.toLowerCase() || "jpg";
      const ext = ALLOWED_EXTS.has(rawExt) ? rawExt : "jpg";
      const filePath = `${athleteId}/${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}.${ext}`;
      const buffer = Buffer.from(await receiptFile.arrayBuffer());

      const { error: uploadError } = await supabaseAdmin.storage
        .from("receipts")
        .upload(filePath, buffer, {
          contentType: receiptFile.type || "image/jpeg",
          cacheControl: "3600",
          upsert: false,
        });

      if (uploadError) {
        return NextResponse.json(
          { error: `خطا در آپلود فایل رسید: ${uploadError.message}` },
          { status: 500 }
        );
      }

      const { data: pub } = supabaseAdmin.storage
        .from("receipts")
        .getPublicUrl(filePath);
      finalReceiptUrl = pub.publicUrl;
    }

    // ۵. ثبت نهایی در جدول tuition_payments
    const { data: inserted, error: insertError } = await supabaseAdmin
      .from("tuition_payments")
      .insert({
        athlete_id: athleteId,
        amount: Math.round(amount),
        payment_method: paymentMethod,
        tracking_code: trackingCode || null,
        receipt_date_jalali: receiptDateJalali,
        receipt_url: finalReceiptUrl,
        status: "pending",
      })
      .select("*")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json(
          {
            error:
              "این رسید قبلاً ثبت شده است و امکان ارسال مجدد با اطلاعات یکسان وجود ندارد.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: `خطا در ثبت رسید: ${insertError.message}` },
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
