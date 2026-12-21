import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface SchedulePayloadItem {
  class_code: string;
  session_number: number;
  session_date_jalali: string;
  topic_hint?: string | null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  if (!url || !serviceKey) {
    return null;
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function GET(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
      );
    }

    const { searchParams } = new URL(req.url);
    const classCode = String(searchParams.get("class_code") ?? "").trim();
    const sessionNumberParam = searchParams.get("session_number");

    if (!classCode) {
      return NextResponse.json(
        { error: "پارامتر class_code الزامی است." },
        { status: 400 }
      );
    }

    if (sessionNumberParam !== null && sessionNumberParam.trim() !== "") {
      const sessionNumber = Number(sessionNumberParam);
      if (
        !Number.isInteger(sessionNumber) ||
        sessionNumber < 1 ||
        sessionNumber > 60
      ) {
        return NextResponse.json(
          { error: "شماره جلسه نامعتبر است." },
          { status: 400 }
        );
      }

      const { data, error } = await supabaseAdmin
        .from("class_session_schedules")
        .select("session_number, session_date_jalali, topic_hint")
        .eq("class_code", classCode)
        .eq("session_number", sessionNumber)
        .maybeSingle();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ schedule: data ?? null });
    }

    const { data, error } = await supabaseAdmin
      .from("class_session_schedules")
      .select("session_number, session_date_jalali, topic_hint")
      .eq("class_code", classCode)
      .order("session_number", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ schedules: data ?? [] });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطای غیرمنتظره در سرور";
    return NextResponse.json({ error: message }, { status: 500 });
  }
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
    const items = Array.isArray(body.items)
      ? (body.items as SchedulePayloadItem[])
      : [];

    if (!UUID_REGEX.test(actorProfileId)) {
      return NextResponse.json(
        { error: "شناسه مدیر نامعتبر است." },
        { status: 400 }
      );
    }

    if (items.length === 0) {
      return NextResponse.json(
        { error: "حداقل یک ردیف تقویم برای ذخیره لازم است." },
        { status: 400 }
      );
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    if (profileError || !profile) {
      return NextResponse.json(
        { error: "پروفایل مدیر یافت نشد." },
        { status: 401 }
      );
    }

    if (
      profile.is_active === false ||
      (profile.role !== "admin" && profile.role !== "manager")
    ) {
      return NextResponse.json(
        { error: "فقط مدیر فعال اجازه ویرایش تقویم جلسات را دارد." },
        { status: 403 }
      );
    }

    const normalizedRows = items
      .map((item) => ({
        class_code: String(item.class_code ?? "").trim(),
        session_number: Number(item.session_number),
        session_date_jalali: String(item.session_date_jalali ?? "").trim(),
        topic_hint:
          typeof item.topic_hint === "string" && item.topic_hint.trim().length > 0
            ? item.topic_hint.trim()
            : null,
        updated_at: new Date().toISOString(),
      }))
      .filter(
        (row) =>
          row.class_code.length > 0 &&
          Number.isInteger(row.session_number) &&
          row.session_number >= 1 &&
          row.session_number <= 60 &&
          row.session_date_jalali.length > 0
      );

    if (normalizedRows.length === 0) {
      return NextResponse.json(
        { error: "هیچ ردیف معتبر با تاریخ شمسی ارسال نشده است." },
        { status: 400 }
      );
    }

    const { error: upsertError } = await supabaseAdmin
      .from("class_session_schedules")
      .upsert(normalizedRows, { onConflict: "class_code,session_number" });

    if (upsertError) {
      return NextResponse.json(
        { error: upsertError.message || "خطا در ذخیره‌سازی تقویم." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      savedCount: normalizedRows.length,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطای غیرمنتظره در سرور";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
