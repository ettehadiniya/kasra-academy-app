import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

async function verifyStaffForClass(
  supabaseAdmin: ServiceClient,
  actorProfileId: string,
  classId: string,
  allowAdminAnyClass = true
): Promise<{ error: NextResponse | null }> {
  if (!UUID_REGEX.test(actorProfileId)) {
    return {
      error: NextResponse.json(
        { error: "شناسه کاربر نامعتبر است." },
        { status: 401 }
      ),
    };
  }

  if (!UUID_REGEX.test(classId)) {
    return {
      error: NextResponse.json(
        { error: "شناسه کلاس نامعتبر است." },
        { status: 400 }
      ),
    };
  }

  const { data: actor, error: actorErr } = await supabaseAdmin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();

  if (actorErr || !actor || actor.is_active === false) {
    return {
      error: NextResponse.json(
        { error: "دسترسی غیرمجاز است." },
        { status: 403 }
      ),
    };
  }

  const role = String(actor.role || "").toLowerCase();
  if (allowAdminAnyClass && (role === "admin" || role === "manager")) {
    return { error: null };
  }

  const { data: cls, error: clsErr } = await supabaseAdmin
    .from("classes")
    .select("id, coach_id, assistant_coach_id")
    .eq("id", classId)
    .maybeSingle();

  if (clsErr || !cls) {
    return {
      error: NextResponse.json(
        { error: "کلاس مورد نظر یافت نشد." },
        { status: 404 }
      ),
    };
  }

  if (role === "admin" || role === "manager") {
    return { error: null };
  }

  if (
    (role === "coach" || role === "instructor") &&
    (cls.coach_id === actorProfileId || cls.assistant_coach_id === actorProfileId)
  ) {
    return { error: null };
  }

  return {
    error: NextResponse.json(
      { error: "شما مجاز به مدیریت پرونده این کلاس نیستید." },
      { status: 403 }
    ),
  };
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

    const actorProfileId = String(
      req.nextUrl.searchParams.get("actorProfileId") ?? ""
    ).trim();
    const classId = String(
      req.nextUrl.searchParams.get("classId") ??
        req.nextUrl.searchParams.get("class_id") ??
        ""
    ).trim();

    const auth = await verifyStaffForClass(
      supabaseAdmin,
      actorProfileId,
      classId,
      true
    );
    if (auth.error) return auth.error;

    const { data, error } = await supabaseAdmin
      .from("class_session_closures")
      .select("session_number, is_locked, closed_at, closed_by, summary_note")
      .eq("class_id", classId)
      .eq("is_locked", true)
      .order("session_number", { ascending: true });

    if (error) {
      return NextResponse.json(
        { error: `خطا در دریافت وضعیت قفل جلسات: ${error.message}` },
        { status: 500 }
      );
    }

    const closures = (data ?? []) as Array<{
      session_number: number;
      is_locked: boolean;
      closed_at: string | null;
      closed_by: string | null;
      summary_note: string | null;
    }>;

    const lockedSessions = Array.from(
      new Set(
        closures
          .map((r) => Number(r.session_number))
          .filter((n) => Number.isInteger(n) && n >= 1)
      )
    ).sort((a, b) => a - b);

    return NextResponse.json(
      {
        ok: true,
        classId,
        lockedSessions,
        closures,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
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
    const classId = String(body.classId ?? body.class_id ?? "").trim();
    const sessionNumber = Number(body.sessionNumber ?? body.session_number);
    const summaryNote =
      String(body.summaryNote ?? body.summary_note ?? "").trim() || null;
    const force = Boolean(body.force);

    if (
      !Number.isInteger(sessionNumber) ||
      sessionNumber < 1 ||
      sessionNumber > 60
    ) {
      return NextResponse.json(
        { error: "شماره جلسه باید عددی بین ۱ تا ۶۰ باشد." },
        { status: 400 }
      );
    }

    const auth = await verifyStaffForClass(
      supabaseAdmin,
      actorProfileId,
      classId,
      false
    );
    if (auth.error) return auth.error;

    // بررسی اینکه جلسه از قبل بسته نباشد
    const { data: existingClosure } = await supabaseAdmin
      .from("class_session_closures")
      .select("id, is_locked")
      .eq("class_id", classId)
      .eq("session_number", sessionNumber)
      .maybeSingle();

    if (existingClosure?.is_locked) {
      return NextResponse.json(
        {
          error: `پرونده جلسه ${sessionNumber} قبلاً بسته و قفل شده است. برای ویرایش نیاز به بازگشایی توسط مدیر است.`,
        },
        { status: 409 }
      );
    }

    // ۱. بررسی حضور و غیاب و استخراج تاریخ جلسه
    const {
      data: attRows,
      count: attCount,
      error: attErr,
    } = await supabaseAdmin
      .from("attendance")
      .select("session_date", { count: "exact" })
      .eq("class_id", classId)
      .eq("session_number", sessionNumber)
      .limit(1);

    const attendanceCount = attErr ? -1 : (attCount ?? 0);
    const sessionDate =
      (attRows?.[0]?.session_date as string | undefined) ||
      String(body.sessionDate ?? "").trim() ||
      new Date().toISOString().slice(0, 10);

    // ۲. بررسی ارزیابی فنی ثبت‌شده برای این کلاس در تاریخ جلسه
    const { count: evalCount, error: evalErr } = await supabaseAdmin
      .from("athlete_curriculum_assessments")
      .select("id", { count: "exact", head: true })
      .eq("class_id", classId)
      .eq("eval_date", sessionDate);

    const assessmentCount = evalErr ? -1 : (evalCount ?? 0);

    const warnings: string[] = [];
    if (attendanceCount === 0) {
      warnings.push("حضور و غیاب این جلسه هنوز ثبت نشده است.");
    }
    if (assessmentCount === 0) {
      warnings.push("ارزیابی فنی این جلسه هنوز ثبت نشده است.");
    }

    if (warnings.length > 0 && !force) {
      return NextResponse.json(
        {
          error: warnings.join(" "),
          warnings,
          requiresConfirmation: true,
          attendanceCount,
          assessmentCount,
        },
        { status: 422 }
      );
    }

    const { data: closure, error: upsertErr } = await supabaseAdmin
      .from("class_session_closures")
      .upsert(
        {
          class_id: classId,
          session_number: sessionNumber,
          closed_by: actorProfileId,
          summary_note: summaryNote,
          is_locked: true,
          closed_at: new Date().toISOString(),
        },
        { onConflict: "class_id,session_number" }
      )
      .select("*")
      .single();

    if (upsertErr) {
      return NextResponse.json(
        { error: `خطا در بستن پرونده جلسه: ${upsertErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        closure,
        nextSessionNumber: Math.min(60, sessionNumber + 1),
        attendanceCount,
        assessmentCount,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
