import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_ASSET_KEYS = new Set([
  "logo_url",
  "hero_bg_url",
  "promo_banner_url",
  "member_card_bg_url",
]);

const ALLOWED_EXTS = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

const ALLOWED_SETTING_KEYS = new Set([
  "logo_url",
  "hero_bg_url",
  "promo_banner_url",
  "member_card_bg_url",
  "announcement_enabled",
  "announcement_text",
  "hero_badge",
  "hero_title",
  "hero_subtitle",
  "hero_cta_text",
  "hero_cta_link",
  "show_promo_banner",
  "registration_open",
  "contact_phone",
  "telegram_url",
  "instagram_url",
  "gym_address",
  "tuition_card_number",
  "tuition_card_holder",
  "tuition_bank_name",
]);

const BOOLEAN_KEYS = new Set([
  "announcement_enabled",
  "show_promo_banner",
  "registration_open",
]);

const MAX_FILE_BYTES = 2 * 1024 * 1024;

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function authorizeAdmin(
  supabaseAdmin: NonNullable<ReturnType<typeof getServiceClient>>,
  actorProfileId: string
): Promise<NextResponse | null> {
  if (!UUID_REGEX.test(actorProfileId)) {
    return NextResponse.json(
      { error: "شناسه مدیر نامعتبر است. لطفاً مجدداً وارد شوید." },
      { status: 401 }
    );
  }

  const { data: profile, error } = await supabaseAdmin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();

  if (error || !profile) {
    return NextResponse.json(
      { error: "پروفایل کاربری یافت نشد." },
      { status: 401 }
    );
  }

  if (
    profile.is_active === false ||
    (profile.role !== "admin" && profile.role !== "manager")
  ) {
    return NextResponse.json(
      { error: "فقط مدیر فعال اجازه تغییر تنظیمات سایت را دارد." },
      { status: 403 }
    );
  }

  return null;
}

// آپلود تصویر در باکت site-assets و ثبت URL در ردیف ۱ جدول site_settings
export async function POST(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور (Liara) کامل نیست." },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const actorProfileId = String(formData.get("actorProfileId") ?? "").trim();
    const assetKey = String(formData.get("assetKey") ?? "").trim();
    const file = formData.get("file");

    const authErr = await authorizeAdmin(supabaseAdmin, actorProfileId);
    if (authErr) return authErr;

    if (!ALLOWED_ASSET_KEYS.has(assetKey)) {
      return NextResponse.json(
        { error: "کلید تصویر نامعتبر است." },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "فایل تصویری ارسال نشده است." },
        { status: 400 }
      );
    }

    if (!file.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "لطفاً فقط فایل تصویری (JPG، PNG یا WebP) ارسال کنید." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "حجم فایل نباید بیشتر از ۲ مگابایت باشد." },
        { status: 400 }
      );
    }

    const rawExt = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const ext = ALLOWED_EXTS.has(rawExt) ? rawExt : "jpg";
    const filePath = `${assetKey}-${Date.now()}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabaseAdmin.storage
      .from("site-assets")
      .upload(filePath, buffer, {
        contentType: file.type,
        cacheControl: "3600",
        upsert: true,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: `خطا در آپلود فایل در Storage: ${uploadError.message}` },
        { status: 500 }
      );
    }

    const { data: pub } = supabaseAdmin.storage
      .from("site-assets")
      .getPublicUrl(filePath);
    const publicUrl = pub.publicUrl;

    const { data: updated, error: dbError } = await supabaseAdmin
      .from("site_settings")
      .upsert(
        {
          id: 1,
          [assetKey]: publicUrl,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();

    if (dbError) {
      return NextResponse.json(
        { error: `خطا در ذخیره لینک در site_settings: ${dbError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      assetKey,
      url: publicUrl,
      settings: updated,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطای غیرمنتظره در آپلود تصویر";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// ذخیره متون/تنظیمات یا حذف تصویر (مقداردهی null)
export async function PATCH(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور (Liara) کامل نیست." },
        { status: 500 }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      actorProfileId?: unknown;
      updates?: Record<string, unknown>;
    } | null;

    const actorProfileId = String(body?.actorProfileId ?? "").trim();
    const authErr = await authorizeAdmin(supabaseAdmin, actorProfileId);
    if (authErr) return authErr;

    const rawUpdates = body?.updates;
    if (!rawUpdates || typeof rawUpdates !== "object" || Array.isArray(rawUpdates)) {
      return NextResponse.json(
        { error: "داده‌های بروزرسانی نامعتبر است." },
        { status: 400 }
      );
    }

    const sanitized: Record<string, string | boolean | null> = {};
    for (const [k, v] of Object.entries(rawUpdates)) {
      if (!ALLOWED_SETTING_KEYS.has(k)) continue;
      if (BOOLEAN_KEYS.has(k)) {
        sanitized[k] = Boolean(v);
      } else if (v === null || v === undefined) {
        sanitized[k] = null;
      } else {
        sanitized[k] = String(v).trim();
      }
    }

    if (Object.keys(sanitized).length === 0) {
      return NextResponse.json(
        { error: "هیچ فیلد مجازی برای ذخیره ارسال نشده است." },
        { status: 400 }
      );
    }

    const { data: updated, error: dbError } = await supabaseAdmin
      .from("site_settings")
      .upsert(
        {
          id: 1,
          ...sanitized,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();

    if (dbError) {
      return NextResponse.json(
        { error: `خطا در ذخیره تنظیمات: ${dbError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, settings: updated });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطای غیرمنتظره در ذخیره تنظیمات";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
