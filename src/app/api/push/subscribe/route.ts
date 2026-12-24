import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSupabaseAdmin() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  if (!url || !serviceRoleKey) {
    return null;
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

interface SubscribeBody {
  profileId?: string;
  subscription?: {
    endpoint?: string;
    keys?: {
      p256dh?: string;
      auth?: string;
    };
  };
}

interface UnsubscribeBody {
  profileId?: string;
  endpoint?: string;
}

export async function POST(req: Request) {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات Supabase در سرور ناقص است." },
        { status: 500 }
      );
    }

    const body = (await req.json()) as SubscribeBody;
    const profileId = String(body.profileId || "").trim();
    const endpoint = String(body.subscription?.endpoint || "").trim();
    const p256dh = String(body.subscription?.keys?.p256dh || "").trim();
    const auth = String(body.subscription?.keys?.auth || "").trim();

    if (!UUID_REGEX.test(profileId)) {
      return NextResponse.json(
        { error: "شناسه کاربر نامعتبر است." },
        { status: 400 }
      );
    }

    if (!endpoint.startsWith("https://") || !p256dh || !auth) {
      return NextResponse.json(
        { error: "اطلاعات اشتراک اعلان مرورگر ناقص یا نامعتبر است." },
        { status: 400 }
      );
    }

    const { data: profile, error: profErr } = await supabase
      .from("profiles")
      .select("id, is_active")
      .eq("id", profileId)
      .maybeSingle();

    if (profErr || !profile) {
      return NextResponse.json(
        { error: "حساب کاربری یافت نشد." },
        { status: 404 }
      );
    }

    if (profile.is_active === false) {
      return NextResponse.json(
        { error: "حساب کاربری غیرفعال است." },
        { status: 403 }
      );
    }

    const userAgent = (req.headers.get("user-agent") || "").slice(0, 500) || null;

    const { error: upsertErr } = await supabase
      .from("push_subscriptions")
      .upsert(
        {
          profile_id: profileId,
          endpoint,
          p256dh,
          auth,
          user_agent: userAgent,
          is_active: true,
        },
        { onConflict: "endpoint" }
      );

    if (upsertErr) {
      return NextResponse.json(
        { error: "خطا در ذخیره اشتراک اعلان: " + upsertErr.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "خطای غیرمنتظره در ثبت اعلان.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات Supabase در سرور ناقص است." },
        { status: 500 }
      );
    }

    const body = (await req.json()) as UnsubscribeBody;
    const endpoint = String(body.endpoint || "").trim();
    const profileId = String(body.profileId || "").trim();

    if (!endpoint) {
      return NextResponse.json(
        { error: "نشانی اشتراک ارسال نشده است." },
        { status: 400 }
      );
    }

    let query = supabase
      .from("push_subscriptions")
      .update({ is_active: false })
      .eq("endpoint", endpoint);

    if (profileId && UUID_REGEX.test(profileId)) {
      query = query.eq("profile_id", profileId);
    }

    const { error } = await query;
    if (error) {
      return NextResponse.json(
        { error: "خطا در غیرفعال‌سازی اعلان: " + error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "خطای غیرمنتظره در لغو اعلان.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
