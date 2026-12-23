import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_FIELDS = new Set([
  "full_name",
  "phone",
  "birth_date",
  "height_cm",
  "weight_kg",
  "dominant_hand",
  "jersey_size",
  "experience_years",
  "medical_notes",
  "insurance_status",
  "insurance_expiry_jalali",
]);

const NUMERIC_FIELDS = new Set([
  "height_cm",
  "weight_kg",
  "experience_years",
]);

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

export async function POST(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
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
    const targetProfileId = String(body.targetProfileId ?? "").trim();

    if (!UUID_REGEX.test(actorProfileId) || !UUID_REGEX.test(targetProfileId)) {
      return NextResponse.json(
        { error: "شناسه کاربر یا ورزشکار نامعتبر است." },
        { status: 400 }
      );
    }

    // بررسی نقش: فقط مدیر یا سرپرست فعال مجاز به ویرایش پروفایل است
    const { data: actor, error: actorErr } = await supabaseAdmin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    if (actorErr || !actor || actor.is_active === false) {
      return NextResponse.json(
        { error: "حساب کاربری یافت نشد یا غیرفعال است." },
        { status: 403 }
      );
    }

    const role = String(actor.role || "").toLowerCase();
    if (role !== "admin" && role !== "manager") {
      return NextResponse.json(
        { error: "ویرایش اطلاعات پروفایل ورزشکاران فقط توسط مدیریت آکادمی مجاز است." },
        { status: 403 }
      );
    }

    const rawPatch =
      body.patch && typeof body.patch === "object" && !Array.isArray(body.patch)
        ? (body.patch as Record<string, unknown>)
        : null;

    if (!rawPatch) {
      return NextResponse.json(
        { error: "داده‌های ویرایش (patch) ارسال نشده است." },
        { status: 400 }
      );
    }

    const safePatch: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    let hasValidField = false;

    for (const [key, rawVal] of Object.entries(rawPatch)) {
      if (!ALLOWED_FIELDS.has(key)) continue;

      if (rawVal === null || rawVal === undefined || String(rawVal).trim() === "") {
        if (key === "full_name") {
          return NextResponse.json(
            { error: "نام و نام خانوادگی نمی‌تواند خالی باشد." },
            { status: 400 }
          );
        }
        safePatch[key] = null;
        hasValidField = true;
        continue;
      }

      if (NUMERIC_FIELDS.has(key)) {
        const cleaned = normalizeDigits(String(rawVal)).replace(/[٫,]/g, ".");
        const num = Number(cleaned);
        if (!Number.isFinite(num) || num < 0) {
          return NextResponse.json(
            { error: `مقدار فیلد ${key} باید عددی معتبر و غیرمنفی باشد.` },
            { status: 400 }
          );
        }
        safePatch[key] = num;
        hasValidField = true;
        continue;
      }

      const strVal =
        key === "phone" || key === "insurance_expiry_jalali" || key === "birth_date"
          ? normalizeDigits(String(rawVal))
          : String(rawVal).trim();

      safePatch[key] = strVal;
      hasValidField = true;
    }

    if (!hasValidField) {
      return NextResponse.json(
        { error: "هیچ فیلد مجازی برای ذخیره ارسال نشده است." },
        { status: 400 }
      );
    }

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from("profiles")
      .update(safePatch)
      .eq("id", targetProfileId)
      .select(
        "id, full_name, phone, birth_date, height_cm, weight_kg, dominant_hand, jersey_size, experience_years, medical_notes, insurance_status, insurance_expiry_jalali, updated_at"
      )
      .maybeSingle();

    if (updateErr) {
      return NextResponse.json(
        { error: `خطا در ذخیره پروفایل: ${updateErr.message}` },
        { status: 500 }
      );
    }

    if (!updated) {
      return NextResponse.json(
        { error: "پروفایل ورزشکار یافت نشد." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { ok: true, profile: updated },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
