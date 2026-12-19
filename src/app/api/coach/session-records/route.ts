import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    return null;
  }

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

    const body = await req.json();
    const action = String(body?.action ?? "").trim();
    const actorProfileId = String(body?.actorProfileId ?? "").trim();

    if (!UUID_REGEX.test(actorProfileId)) {
      return NextResponse.json(
        { error: "شناسه مربی/مدیر نامعتبر است. لطفاً مجدداً وارد شوید." },
        { status: 401 }
      );
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    if (profileError || !profile) {
      return NextResponse.json(
        { error: "پروفایل کاربری یافت نشد." },
        { status: 401 }
      );
    }

    if (
      profile.is_active === false ||
      !["coach", "admin"].includes(String(profile.role))
    ) {
      return NextResponse.json(
        { error: "فقط مربی یا مدیر فعال اجازه ثبت جلسه و حضورغیاب را دارد." },
        { status: 403 }
      );
    }

    if (action === "session_log") {
      const classId = String(body?.class_id ?? "").trim();
      const sessionNumber = Number(body?.session_number);
      const coachNote =
        typeof body?.coach_note === "string" && body.coach_note.trim().length > 0
          ? body.coach_note.trim()
          : null;
      const curriculumItemIds = Array.isArray(body?.curriculum_item_ids)
        ? body.curriculum_item_ids
            .map((id: unknown) => String(id).trim())
            .filter((id: string) => UUID_REGEX.test(id))
        : [];

      if (!UUID_REGEX.test(classId) || !Number.isInteger(sessionNumber) || sessionNumber < 1) {
        return NextResponse.json(
          { error: "شناسه کلاس یا شماره جلسه نامعتبر است." },
          { status: 400 }
        );
      }

      const { data: logData, error: logError } = await supabaseAdmin
        .from("session_logs")
        .upsert(
          {
            class_id: classId,
            session_number: sessionNumber,
            coach_id: actorProfileId,
            coach_note: coachNote,
          },
          { onConflict: "class_id,session_number" }
        )
        .select("id")
        .single();

      if (logError || !logData) {
        return NextResponse.json(
          { error: logError?.message || "خطا در ثبت اطلاعات جلسه." },
          { status: 500 }
        );
      }

      const { error: delError } = await supabaseAdmin
        .from("session_curriculum_items")
        .delete()
        .eq("session_log_id", logData.id);

      if (delError) {
        return NextResponse.json(
          { error: `خطا در به‌روزرسانی سرفصل‌ها: ${delError.message}` },
          { status: 500 }
        );
      }

      if (curriculumItemIds.length > 0) {
        const rows = curriculumItemIds.map((cid: string) => ({
          session_log_id: logData.id,
          curriculum_item_id: cid,
          delivery_stage: "practiced",
        }));

        const { error: insError } = await supabaseAdmin
          .from("session_curriculum_items")
          .insert(rows);

        if (insError) {
          return NextResponse.json(
            { error: `خطا در ثبت سرفصل‌های جلسه: ${insError.message}` },
            { status: 500 }
          );
        }
      }

      return NextResponse.json({ ok: true, sessionLogId: logData.id });
    }

    if (action === "attendance") {
      const classId = String(body?.class_id ?? "").trim();
      const athleteId = String(body?.athlete_id ?? "").trim();
      const sessionNumber = Number(body?.session_number);
      const status = String(body?.status ?? "").trim();

      if (
        !UUID_REGEX.test(classId) ||
        !UUID_REGEX.test(athleteId) ||
        !Number.isInteger(sessionNumber) ||
        sessionNumber < 1 ||
        !["present", "late", "absent"].includes(status)
      ) {
        return NextResponse.json(
          { error: "اطلاعات حضور و غیاب نامعتبر است." },
          { status: 400 }
        );
      }

      const { error: attError } = await supabaseAdmin
        .from("attendance")
        .upsert(
          {
            class_id: classId,
            athlete_id: athleteId,
            session_number: sessionNumber,
            status,
            recorded_by: actorProfileId,
          },
          { onConflict: "class_id,athlete_id,session_number" }
        );

      if (attError) {
        return NextResponse.json(
          { error: attError.message || "خطا در ثبت حضور و غیاب." },
          { status: 500 }
        );
      }

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(
      { error: "نوع عملیات (action) نامعتبر است." },
      { status: 400 }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطای غیرمنتظره در سرور";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
