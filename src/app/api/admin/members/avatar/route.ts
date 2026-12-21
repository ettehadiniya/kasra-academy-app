import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_FILE_BYTES = 2 * 1024 * 1024;

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

async function authorizeAdmin(
  supabaseAdmin: ServiceClient,
  actorProfileId: string,
  targetProfileId: string
): Promise<NextResponse | null> {
  if (!UUID_REGEX.test(actorProfileId) || !UUID_REGEX.test(targetProfileId)) {
    return NextResponse.json(
      { error: "شناسه کاربری نامعتبر است." },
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

  if (actor.role !== "admin" && actor.role !== "manager") {
    return NextResponse.json(
      { error: "فقط مدیر یا سرپرست مجاز به تغییر عکس اعضا است." },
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
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور کامل نیست." },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const actorProfileId = String(formData.get("actorProfileId") ?? "").trim();
    const targetProfileId = String(formData.get("targetProfileId") ?? "").trim();
    const file = formData.get("file");

    const authErr = await authorizeAdmin(
      supabaseAdmin,
      actorProfileId,
      targetProfileId
    );
    if (authErr) return authErr;

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "فایل تصویری ارسال نشده است." },
        { status: 400 }
      );
    }
    if (!file.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "فقط فایل تصویری مجاز است." },
        { status: 400 }
      );
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "حجم فایل نباید بیشتر از ۲ مگابایت باشد." },
        { status: 400 }
      );
    }

    const filePath = `${targetProfileId}.jpg`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabaseAdmin.storage
      .from("avatars")
      .upload(filePath, buffer, {
        contentType: file.type || "image/jpeg",
        cacheControl: "3600",
        upsert: true,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: `خطا در آپلود عکس: ${uploadError.message}` },
        { status: 500 }
      );
    }

    const { data: pub } = supabaseAdmin.storage
      .from("avatars")
      .getPublicUrl(filePath);
    const publicUrl = `${pub.publicUrl}?t=${Date.now()}`;

    const { error: dbError } = await supabaseAdmin
      .from("profiles")
      .update({ avatar_url: publicUrl })
      .eq("id", targetProfileId);

    if (dbError) {
      return NextResponse.json(
        { error: `ثبت در پروفایل خطا داد: ${dbError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, url: publicUrl });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور کامل نیست." },
        { status: 500 }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    const actorProfileId = String(body?.actorProfileId ?? "").trim();
    const targetProfileId = String(body?.targetProfileId ?? "").trim();

    const authErr = await authorizeAdmin(
      supabaseAdmin,
      actorProfileId,
      targetProfileId
    );
    if (authErr) return authErr;

    await supabaseAdmin.storage
      .from("avatars")
      .remove([`${targetProfileId}.jpg`]);

    const { error: dbError } = await supabaseAdmin
      .from("profiles")
      .update({ avatar_url: null })
      .eq("id", targetProfileId);

    if (dbError) {
      return NextResponse.json(
        { error: `حذف عکس از پروفایل خطا داد: ${dbError.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره" },
      { status: 500 }
    );
  }
}
