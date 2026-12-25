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
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
    if (!botToken) {
      return NextResponse.json(
        {
          error:
            "توکن ربات تلگرام (TELEGRAM_BOT_TOKEN) در متغیرهای محیطی لیارا تنظیم نشده است.",
        },
        { status: 500 }
      );
    }

    const supabaseAdmin = getAdminClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const actorProfileId = String(body.actorProfileId || "").trim();
    const targetType = String(body.targetType || "").trim(); // "coach" | "parent" | "athlete" | "admin"
    const athleteId = String(body.athleteId || "").trim();
    const classId = String(body.classId || "").trim();
    const message = String(body.message || "").trim();

    if (!UUID_REGEX.test(actorProfileId)) {
      return NextResponse.json(
        { error: "شناسه مدیر/کاربر نامعتبر است. مجدداً وارد پنل شوید." },
        { status: 401 }
      );
    }

    if (message.length < 3) {
      return NextResponse.json(
        { error: "متن پیام برای ارسال خالی است." },
        { status: 400 }
      );
    }

    // بررسی مجوز ارسال‌کننده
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
        { error: "شما مجوز ارسال پیام تلگرامی ندارید." },
        { status: 403 }
      );
    }

    let chatId = "";
    let recipientLabel = "گیرنده";

    if (targetType === "admin") {
      chatId = (process.env.TELEGRAM_ADMIN_CHAT_ID || "").trim();
      recipientLabel = "مدیریت";
    } else if (targetType === "athlete") {
      if (!UUID_REGEX.test(athleteId)) {
        return NextResponse.json(
          { error: "شناسه ورزشکار نامعتبر است." },
          { status: 400 }
        );
      }
      const { data: ath } = await supabaseAdmin
        .from("profiles")
        .select("full_name, telegram_user_id")
        .eq("id", athleteId)
        .maybeSingle();
      chatId = String(ath?.telegram_user_id || "").trim();
      recipientLabel = ath?.full_name || "ورزشکار";
    } else if (targetType === "parent") {
      if (!UUID_REGEX.test(athleteId)) {
        return NextResponse.json(
          { error: "شناسه ورزشکار نامعتبر است." },
          { status: 400 }
        );
      }
      const { data: ath } = await supabaseAdmin
        .from("profiles")
        .select("parent_id, telegram_user_id")
        .eq("id", athleteId)
        .maybeSingle();

      if (ath?.parent_id) {
        const { data: parent } = await supabaseAdmin
          .from("profiles")
          .select("full_name, telegram_user_id")
          .eq("id", ath.parent_id)
          .maybeSingle();
        chatId = String(parent?.telegram_user_id || "").trim();
        recipientLabel = parent?.full_name || "ولی ورزشکار";
      }
    } else if (targetType === "coach") {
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
          .select("coach_id")
          .eq("id", resolvedClassId)
          .maybeSingle();

        if (cls?.coach_id) {
          const { data: coach } = await supabaseAdmin
            .from("profiles")
            .select("full_name, telegram_user_id")
            .eq("id", cls.coach_id)
            .maybeSingle();
          chatId = String(coach?.telegram_user_id || "").trim();
          recipientLabel = coach?.full_name || "مربی کلاس";
        }
      }
    } else {
      return NextResponse.json(
        { error: "نوع گیرنده (targetType) نامعتبر است." },
        { status: 400 }
      );
    }

    if (!chatId) {
      return NextResponse.json(
        {
          error: `چت‌آیدی تلگرام برای «${recipientLabel}» در سیستم ثبت نشده است. ابتدا باید در پروفایل او ستون telegram_user_id ثبت شود.`,
        },
        { status: 400 }
      );
    }

    const tgRes = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
        }),
      }
    );

    const tgJson = await tgRes.json().catch(() => ({}));
    if (!tgRes.ok || tgJson?.ok === false) {
      return NextResponse.json(
        {
          error:
            "ارسال به تلگرام ناموفق بود. مطمئن شوید گیرنده حداقل یک‌بار ربات باشگاه را Start زده است.",
          details: tgJson?.description || null,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      recipient: recipientLabel,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "خطای غیرمنتظره در ارسال تلگرام",
      },
      { status: 500 }
    );
  }
}
