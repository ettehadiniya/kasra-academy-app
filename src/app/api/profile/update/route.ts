import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const GENERAL_FIELDS = new Set([
  "full_name",
  "phone",
  "birth_date",
  "jersey_size",
  "medical_notes",
  "insurance_status",
  "insurance_expiry_jalali",
]);

const TECHNICAL_FIELDS = new Set([
  "height_cm",
  "weight_kg",
  "dominant_hand",
  "experience_years",
]);

const ADMIN_ONLY_BOOLEAN_FIELDS = new Set([
  "is_active",
  "panel_access_restricted",
]);

const ADMIN_ONLY_TEXT_FIELDS = new Set([
  "panel_restriction_reason",
  "panel_restriction_category",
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

    const [actorRes, targetRes] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("id, role, is_active")
        .eq("id", actorProfileId)
        .maybeSingle(),
      supabaseAdmin
        .from("profiles")
        .select("id, parent_id")
        .eq("id", targetProfileId)
        .maybeSingle(),
    ]);

    if (actorRes.error || !actorRes.data || actorRes.data.is_active === false) {
      return NextResponse.json(
        { error: "حساب کاربری یافت نشد یا غیرفعال است." },
        { status: 403 }
      );
    }

    if (targetRes.error || !targetRes.data) {
      return NextResponse.json(
        { error: "پروفایل ورزشکار یافت نشد." },
        { status: 404 }
      );
    }

    const role = String(actorRes.data.role || "").toLowerCase();
    const isAdmin = role === "admin" || role === "manager";
    const isCoach = role === "coach" || role === "instructor";
    const isParentOfTarget =
      role === "parent" && targetRes.data.parent_id === actorProfileId;

    if (!isAdmin && !isCoach && !isParentOfTarget) {
      return NextResponse.json(
        { error: "شما مجاز به ویرایش پروفایل این ورزشکار نیستید." },
        { status: 403 }
      );
    }

    const allowedFields = new Set<string>();
    if (isAdmin) {
      GENERAL_FIELDS.forEach((f) => allowedFields.add(f));
      TECHNICAL_FIELDS.forEach((f) => allowedFields.add(f));
      ADMIN_ONLY_BOOLEAN_FIELDS.forEach((f) => allowedFields.add(f));
      ADMIN_ONLY_TEXT_FIELDS.forEach((f) => allowedFields.add(f));
    } else if (isCoach) {
      TECHNICAL_FIELDS.forEach((f) => allowedFields.add(f));
    } else if (isParentOfTarget) {
      GENERAL_FIELDS.forEach((f) => allowedFields.add(f));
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
      if (!allowedFields.has(key)) continue;

      if (ADMIN_ONLY_BOOLEAN_FIELDS.has(key)) {
        if (typeof rawVal !== "boolean") {
          return NextResponse.json(
            { error: `مقدار فیلد ${key} باید true یا false باشد.` },
            { status: 400 }
          );
        }
        safePatch[key] = rawVal;
        hasValidField = true;
        continue;
      }

      if (ADMIN_ONLY_TEXT_FIELDS.has(key)) {
        const cleaned =
          rawVal === null || rawVal === undefined
            ? null
            : String(rawVal).trim() || null;
        safePatch[key] = cleaned;
        hasValidField = true;
        continue;
      }

      if (
        rawVal === null ||
        rawVal === undefined ||
        String(rawVal).trim() === ""
      ) {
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
        key === "phone" ||
        key === "insurance_expiry_jalali" ||
        key === "birth_date"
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
        "id, full_name, phone, birth_date, height_cm, weight_kg, dominant_hand, jersey_size, experience_years, medical_notes, insurance_status, insurance_expiry_jalali, is_active, panel_access_restricted, panel_restriction_category, panel_restriction_reason, updated_at"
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
