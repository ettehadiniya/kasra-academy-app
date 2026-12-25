import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";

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

function initWebPush(): boolean {
  const pubKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
  const privKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
  const subject = (
    process.env.VAPID_SUBJECT || "mailto:admin@kasrasport.ir"
  ).trim();
  if (!pubKey || !privKey) return false;
  webpush.setVapidDetails(subject, pubKey, privKey);
  return true;
}

async function sendPushToProfiles(
  supabaseAdmin: NonNullable<ReturnType<typeof getAdminClient>>,
  profileIds: string[],
  payload: { title: string; body: string; url?: string }
): Promise<number> {
  if (profileIds.length === 0 || !initWebPush()) return 0;

  const { data: subs } = await supabaseAdmin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("profile_id", profileIds);

  if (!subs || subs.length === 0) return 0;

  let delivered = 0;
  const bodyStr = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || "/dashboard",
  });

  for (const s of subs) {
    try {
      await webpush.sendNotification(
        {
          endpoint: s.endpoint,
          keys: { p256dh: s.p256dh, auth: s.auth },
        },
        bodyStr
      );
      delivered++;
    } catch (err: any) {
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        await supabaseAdmin
          .from("push_subscriptions")
          .delete()
          .eq("id", s.id);
      }
    }
  }
  return delivered;
}

export async function GET(req: NextRequest) {
  try {
    const supabaseAdmin = getAdminClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY ناقص است." },
        { status: 500 }
      );
    }

    const profileId = String(
      req.nextUrl.searchParams.get("profileId") || ""
    ).trim();
    if (!UUID_REGEX.test(profileId)) {
      return NextResponse.json(
        { error: "شناسه کاربر نامعتبر است." },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("app_notifications")
      .select(
        "id, recipient_id, sender_id, target_role, athlete_id, class_id, title, body, is_read, read_at, created_at"
      )
      .eq("recipient_id", profileId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = data || [];
    const unreadCount = rows.filter((r: any) => !r.is_read).length;
    return NextResponse.json(
      { notifications: rows, unreadCount },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطا در خواندن پیام‌ها" },
      { status: 500 }
    );
  }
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
    const actorProfileId = String(body.actorProfileId || "").trim();
    const targetType = String(body.targetType || "").trim(); // "coach" | "parent" | "athlete"
    const athleteId = String(body.athleteId || "").trim();
    const classId = String(body.classId || "").trim();
    const title = String(body.title || "گزارش هوشمند آکادمی کسری").trim();
    const message = String(body.message || "").trim();

    if (!UUID_REGEX.test(actorProfileId)) {
      return NextResponse.json(
        { error: "شناسه ارسال‌کننده نامعتبر است." },
        { status: 401 }
      );
    }
    if (message.length < 3) {
      return NextResponse.json(
        { error: "متن پیام خالی است." },
        { status: 400 }
      );
    }

    const { data: actor } = await supabaseAdmin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    if (
      !actor ||
      actor.is_active === false ||
      !["admin", "manager", "coach", "instructor"].includes(String(actor.role))
    ) {
      return NextResponse.json(
        { error: "شما مجوز ارسال پیام ندارید." },
        { status: 403 }
      );
    }

    const recipientIds = new Set<string>();
    let targetRole: "coach" | "parent" | "athlete" = "coach";
    let recipientLabel = "گیرنده";

    if (targetType === "athlete") {
      targetRole = "athlete";
      if (!UUID_REGEX.test(athleteId)) {
        return NextResponse.json(
          { error: "شناسه ورزشکار نامعتبر است." },
          { status: 400 }
        );
      }
      const { data: ath } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name")
        .eq("id", athleteId)
        .maybeSingle();
      if (ath?.id) recipientIds.add(ath.id);
      recipientLabel = ath?.full_name || "ورزشکار";
    } else if (targetType === "parent") {
      targetRole = "parent";
      if (!UUID_REGEX.test(athleteId)) {
        return NextResponse.json(
          { error: "شناسه ورزشکار نامعتبر است." },
          { status: 400 }
        );
      }
      const { data: ath } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name, parent_id")
        .eq("id", athleteId)
        .maybeSingle();
      if (ath?.parent_id) {
        recipientIds.add(ath.parent_id);
        const { data: par } = await supabaseAdmin
          .from("profiles")
          .select("full_name")
          .eq("id", ath.parent_id)
          .maybeSingle();
        recipientLabel = par?.full_name || "ولی ورزشکار";
      } else if (ath?.id) {
        // اگر حساب والد جدا ثبت نشده بود، به حساب ورزشکار می‌رود تا پیام از بین نرود
        recipientIds.add(ath.id);
        recipientLabel = `${ath.full_name || "ورزشکار"} (حساب اصلی)`;
      }
    } else if (targetType === "coach") {
      targetRole = "coach";
      let resolvedClassId = UUID_REGEX.test(classId) ? classId : "";
      if (!resolvedClassId && UUID_REGEX.test(athleteId)) {
        const { data: enroll } = await supabaseAdmin
          .from("enrollments")
          .select("class_id")
          .eq("athlete_id", athleteId)
          .order("enrolled_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (enroll?.class_id) resolvedClassId = String(enroll.class_id);
      }

      if (resolvedClassId) {
        const { data: cls } = await supabaseAdmin
          .from("classes")
          .select("coach_id, assistant_coach_id")
          .eq("id", resolvedClassId)
          .maybeSingle();
        if (cls?.coach_id) recipientIds.add(cls.coach_id);
        if (cls?.assistant_coach_id) recipientIds.add(cls.assistant_coach_id);

        if (cls?.coach_id) {
          const { data: coach } = await supabaseAdmin
            .from("profiles")
            .select("full_name")
            .eq("id", cls.coach_id)
            .maybeSingle();
          recipientLabel = coach?.full_name || "مربی کلاس";
        }
      }
    } else {
      return NextResponse.json(
        { error: "نوع گیرنده نامعتبر است." },
        { status: 400 }
      );
    }

    if (recipientIds.size === 0) {
      return NextResponse.json(
        { error: `گیرنده‌ای برای «${recipientLabel}» یافت نشد.` },
        { status: 404 }
      );
    }

    const inserts = Array.from(recipientIds).map((recId) => ({
      recipient_id: recId,
      sender_id: actorProfileId,
      target_role: targetRole,
      athlete_id: UUID_REGEX.test(athleteId) ? athleteId : null,
      class_id: UUID_REGEX.test(classId) ? classId : null,
      title,
      body: message,
      is_read: false,
    }));

    const { error: insErr } = await supabaseAdmin
      .from("app_notifications")
      .insert(inserts);

    if (insErr) {
      return NextResponse.json(
        { error: `خطا در ثبت پیام داخلی: ${insErr.message}` },
        { status: 500 }
      );
    }

    const pushDelivered = await sendPushToProfiles(
      supabaseAdmin,
      Array.from(recipientIds),
      {
        title,
        body: message.slice(0, 180),
        url:
          targetRole === "athlete" && UUID_REGEX.test(athleteId)
            ? `/dashboard/athletes/${athleteId}`
            : "/dashboard",
      }
    );

    return NextResponse.json({
      ok: true,
      recipient: recipientLabel,
      savedCount: inserts.length,
      pushDelivered,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطا در ارسال پیام" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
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
    const notificationId = String(body.notificationId || "").trim();

    if (!UUID_REGEX.test(profileId)) {
      return NextResponse.json(
        { error: "شناسه کاربر نامعتبر است." },
        { status: 400 }
      );
    }

    let query = supabaseAdmin
      .from("app_notifications")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("recipient_id", profileId)
      .eq("is_read", false);

    if (notificationId && UUID_REGEX.test(notificationId)) {
      query = query.eq("id", notificationId);
    }

    const { error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطا در بروزرسانی وضعیت" },
      { status: 500 }
    );
  }
}
