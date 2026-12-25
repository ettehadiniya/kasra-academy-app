import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getAdminClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) {
    return {
      client: null,
      missing: [
        !url ? "NEXT_PUBLIC_SUPABASE_URL" : "",
        !serviceKey ? "SUPABASE_SERVICE_ROLE_KEY" : "",
      ].filter(Boolean),
    };
  }
  return {
    client: createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    missing: [] as string[],
  };
}

export async function POST(req: NextRequest) {
  try {
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
    const { client: supabaseAdmin, missing } = getAdminClient();

    if (!botToken || !supabaseAdmin) {
      const missingVars = [
        ...missing,
        !botToken ? "TELEGRAM_BOT_TOKEN" : "",
      ].filter(Boolean);
      return NextResponse.json(
        {
          error: `متغیرهای محیطی زیر در لیارا تنظیم یا پر نشده‌اند: ${missingVars.join("، ")}`,
        },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const actorProfileId = String(body.actorProfileId || "").trim();
    const targetType = String(body.targetType || "").trim();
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

    const { data: actor, error: actorErr } = await supabaseAdmin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    if (actorErr) {
      return NextResponse.json(
        { error: `خطا در بررسی حساب ارسال‌کننده: ${actorErr.message}` },
        { status: 500 }
      );
    }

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
      const { data: ath, error: athErr } = await supabaseAdmin
        .from("profiles")
        .select("full_name, telegram_user_id")
        .eq("id", athleteId)
        .maybeSingle();
      if (athErr) {
        return NextResponse.json(
          { error: `خطا در خواندن پروفایل ورزشکار: ${athErr.message}` },
          { status: 500 }
        );
      }
      chatId = String(ath?.telegram_user_id || "").trim();
      recipientLabel = ath?.full_name || "ورزشکار";
    } else if (targetType === "parent") {
      if (!UUID_REGEX.test(athleteId)) {
        return NextResponse.json(
          { error: "شناسه ورزشکار نامعتبر است." },
          { status: 400 }
        );
      }
      const { data: ath, error: athErr } = await supabaseAdmin
        .from("profiles")
        .select("parent_id, full_name")
        .eq("id", athleteId)
        .maybeSingle();
      if (athErr) {
        return NextResponse.json(
          { error: `خطا در خواندن اطلاعات والد: ${athErr.message}` },
          { status: 500 }
        );
      }
      if (ath?.parent_id) {
        const { data: parent, error: parentErr } = await supabaseAdmin
          .from("profiles")
          .select("full_name, telegram_user_id")
          .eq("id", ath.parent_id)
          .maybeSingle();
        if (parentErr) {
          return NextResponse.json(
            { error: `خطا در خواندن چت‌آیدی والد: ${parentErr.message}` },
            { status: 500 }
          );
        }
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
        const { data: cls, error: clsErr } = await supabaseAdmin
          .from("classes")
          .select("coach_id")
          .eq("id", resolvedClassId)
          .maybeSingle();

        if (clsErr) {
          return NextResponse.json(
            { error: `خطا در خواندن کلاس: ${clsErr.message}` },
            { status: 500 }
          );
        }

        if (cls?.coach_id) {
          const { data: coach, error: coachErr } = await supabaseAdmin
            .from("profiles")
            .select("full_name, telegram_user_id")
            .eq("id", cls.coach_id)
            .maybeSingle();

          if (coachErr) {
            return NextResponse.json(
              { error: `خطا در خواندن پروفایل مربی: ${coachErr.message}` },
              { status: 500 }
            );
          }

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
          error: `چت‌آیدی تلگرام برای «${recipientLabel}» در ستون telegram_user_id ثبت نشده است.`,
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
          error: `تلگرام پیام را رد کرد: ${tgJson?.description || "مطمئن شوید گیرنده ربات را Start زده است."}`,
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
          err instanceof Error
            ? `خطای سرور در ارسال تلگرام: ${err.message}`
            : "خطای غیرمنتظره در ارسال تلگرام",
      },
      { status: 500 }
    );
  }
}
