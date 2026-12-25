import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getAdminClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(req: NextRequest) {
  try {
    const supabaseAdmin = getAdminClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY ناقص است." },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const profileId = String(body.profileId || "").trim();
    const sub = body.subscription || {};
    const endpoint = String(sub.endpoint || "").trim();
    const p256dh = String(sub.keys?.p256dh || "").trim();
    const auth = String(sub.keys?.auth || "").trim();

    if (!UUID_REGEX.test(profileId) || !endpoint || !p256dh || !auth) {
      return NextResponse.json(
        { error: "اطلاعات اشتراک نوتیفیکیشن ناقص است." },
        { status: 400 }
      );
    }

    const { error } = await supabaseAdmin.from("push_subscriptions").upsert(
      {
        profile_id: profileId,
        endpoint,
        p256dh,
        auth,
        user_agent: req.headers.get("user-agent") || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "endpoint" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطا در ثبت اشتراک" },
      { status: 500 }
    );
  }
}
