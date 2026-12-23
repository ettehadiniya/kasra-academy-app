import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_ROLES = new Set([
  "admin",
  "manager",
  "coach",
  "instructor",
  "athlete",
  "parent",
]);

const ALLOWED_PATCH_KEYS = new Set([
  "full_name",
  "phone",
  "role",
  "parent_id",
  "avatar_url",
  "is_active",
  "panel_access_restricted",
  "panel_restriction_category",
  "panel_restriction_reason",
  "national_id",
  "blood_type",
  "emergency_phone",
  "insurance_status",
  "insurance_expiry_jalali",
  "playing_position",
  "jersey_number",
  "shoe_size",
  "wingspan_cm",
  "standing_reach_cm",
  "sitting_height_cm",
  "father_height_cm",
  "mother_height_cm",
  "school_name",
  "school_grade",
  "term_goal",
  "training_waiver_signed",
  "media_consent_signed",
  "waiver_signed_at",
]);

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

    const body = (await req.json().catch(() => null)) as {
      actorProfileId?: string;
      targetProfileId?: string;
      patch?: Record<string, unknown>;
    } | null;

    const actorProfileId = String(body?.actorProfileId || "").trim();
    const targetProfileId = String(body?.targetProfileId || "").trim();
    const rawPatch = body?.patch;

    if (!UUID_REGEX.test(actorProfileId) || !UUID_REGEX.test(targetProfileId)) {
      return NextResponse.json(
        { error: "شناسه کاربر نامعتبر است." },
        { status: 400 }
      );
    }

    if (!rawPatch || typeof rawPatch !== "object") {
      return NextResponse.json(
        { error: "بدنه تغییرات نامعتبر است." },
        { status: 400 }
      );
    }

    const { data: actor, error: actorErr } = await supabaseAdmin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    if (actorErr || !actor || actor.is_active === false) {
      return NextResponse.json(
        { error: "دسترسی غیرمجاز است." },
        { status: 403 }
      );
    }

    const actorRole = String(actor.role || "").toLowerCase();
    const isAdminOrManager = actorRole === "admin" || actorRole === "manager";

    const { data: target, error: targetErr } = await supabaseAdmin
      .from("profiles")
      .select("id, parent_id")
      .eq("id", targetProfileId)
      .maybeSingle();

    if (targetErr || !target) {
      return NextResponse.json(
        { error: "پروفایل هدف یافت نشد." },
        { status: 404 }
      );
    }

    const isParentOfTarget =
      actorRole === "parent" && target.parent_id === actorProfileId;
    const isSelf = actorProfileId === targetProfileId;

    if (!isAdminOrManager && !isParentOfTarget && !isSelf) {
      return NextResponse.json(
        { error: "شما مجاز به ویرایش این پروفایل نیستید." },
        { status: 403 }
      );
    }

    const cleanPatch: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(rawPatch)) {
      if (!ALLOWED_PATCH_KEYS.has(key)) continue;

      // فیلدهای مدیریتی فقط برای admin/manager مجازند
      if (
        (key === "role" ||
          key === "parent_id" ||
          key === "is_active" ||
          key === "panel_access_restricted" ||
          key === "panel_restriction_category" ||
          key === "panel_restriction_reason") &&
        !isAdminOrManager
      ) {
        continue;
      }

      if (key === "role") {
        const r = String(val || "").toLowerCase();
        if (!VALID_ROLES.has(r)) continue;
        cleanPatch.role = r;
        continue;
      }

      if (key === "parent_id") {
        const pId = String(val || "").trim();
        cleanPatch.parent_id = UUID_REGEX.test(pId) ? pId : null;
        continue;
      }

      cleanPatch[key] = val;
    }

    if (Object.keys(cleanPatch).length === 0) {
      return NextResponse.json(
        { error: "تغییر معتبری برای ذخیره ارسال نشده است." },
        { status: 400 }
      );
    }

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from("profiles")
      .update(cleanPatch)
      .eq("id", targetProfileId)
      .select("id")
      .single();

    if (updateErr) {
      return NextResponse.json(
        {
          error:
            updateErr.code === "23505"
              ? "این شماره موبایل یا شناسه برای عضو دیگری ثبت شده است."
              : "خطا در ذخیره تغییرات: " + updateErr.message,
        },
        { status: updateErr.code === "23505" ? 409 : 500 }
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
