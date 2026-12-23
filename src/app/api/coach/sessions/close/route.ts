import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STAFF_ROLES = new Set(["admin", "manager", "coach", "instructor"]);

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
  requireAdminOnly = false
): Promise<{
  error: NextResponse | null;
  role: string;
}> {
  if (!UUID_REGEX.test(actorProfileId) || !UUID_REGEX.test(classId)) {
    return {
      error: NextResponse.json(
        { error: "شناسه کاربر یا کلاس نامعتبر است." },
        { status: 400 }
      ),
      role: "",
    };
  }

  const [actorRes, classRes] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle(),
    supabaseAdmin
      .from("classes")
      .select("id, coach_id, assistant_coach_id")
      .eq("id", classId)
      .maybeSingle(),
  ]);

  if (actorRes.error || !actorRes.data || actorRes.data.is_active === false) {
    return {
      error: NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 }),
      role: "",
    };
  }

  if (classRes.error || !classRes.data) {
    return {
      error: NextResponse.json(
        { error: "کلاس مورد نظر یافت نشد." },
        { status: 404 }
      ),
      role: "",
    };
  }

  const role = String(actorRes.data.role || "").toLowerCase();
  const isAdmin = role === "admin" || role === "manager";

  if (requireAdminOnly && !isAdmin) {
    return {
      error: NextResponse.json(
        { error: "بازگشایی اضطراری پرونده جلسه فقط توسط مدیر مجاز است." },
        { status: 403 }
      ),
      role,
    };
  }

  if (!STAFF_ROLES.has(role)) {
    return {
      error: NextResponse.json(
        { error: "فقط مربی یا مدیر مجاز به مدیریت پرونده جلسات است." },
        { status: 403 }
      ),
      role,
    };
  }

  if (!isAdmin) {
    const isAssignedCoach =
      classRes.data.coach_id === actorProfileId ||
      classRes.data.assistant_coach_id === actorProfileId;
    if (!isAssignedCoach) {
      return {
        error: NextResponse.json(
          { error: "شما مربی این کلاس نیستید." },
          { status: 403 }
        ),
        role,
      };
    }
  }

  return { error: null, role };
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

    const sp = req.nextUrl.searchParams;
    const actorProfileId = String(sp.get("actorProfileId") ?? "").trim();
    const classId = String(sp.get("classId") ?? "").trim();
    const sessionNumberRaw = sp.get("sessionNumber");

    const auth = await verifyStaffForClass(
      supabaseAdmin,
      actorProfileId,
      classId,
      false
    );
    if (auth.error) return auth.error;

    let query = supabaseAdmin
      .from("class_session_closures")
      .select("id, class_id, session_number, closed_by, summary_note, is_locked, closed_at")
      .eq("class_id", classId)
      .order("session_number", { ascending: true });

    if (sessionNumberRaw !== null && sessionNumberRaw.trim() !== "") {
      const sn = Number(sessionNumberRaw);
      if (Number.isInteger(sn) && sn >= 1 && sn <= 60) {
        query = query.eq("session_number", sn);
      }
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const closures = data ?? [];
    const lockedSessions = closures
      .filter((c) => c.is_locked)
      .map((c) => c.session_number);

    return NextResponse.json(
      {
        ok: true,
        closures,
        lockedSessions,
      },
      { headers: { "Cache-Control": "no-store" } }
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
    const summaryNote = String(body.summaryNote ?? body.summary_note ?? "").trim() || null;
    const force = Boolean(body.force);

    if (!Number.isInteger(sessionNumber) || sessionNumber < 1 || sessionNumber > 60) {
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

    // بررسی ثبت حضور و غیاب و ارزیابی فنی برای این جلسه
    const [attRes, evalRes] = await Promise.all([
      supabaseAdmin
        .from("attendance")
        .select("id", { count: "exact", head: true })
        .eq("class_id", classId)
        .eq("session_number", sessionNumber),
      supabaseAdmin
        .from("athlete_curriculum_assessments")
        .select("id", { count: "exact", head: true })
        .eq("class_id", classId)
        .eq("session_number", sessionNumber),
    ]);

    const attendanceCount = attRes.error ? -1 : (attRes.count ?? 0);
    const assessmentCount = evalRes.error ? -1 : (evalRes.count ?? 0);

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

export async function PATCH(req: NextRequest) {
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
    const isLocked = Boolean(body.isLocked ?? false);

    if (!Number.isInteger(sessionNumber) || sessionNumber < 1 || sessionNumber > 60) {
      return NextResponse.json(
        { error: "شماره جلسه نامعتبر است." },
        { status: 400 }
      );
    }

    // فقط مدیر/سرپرست مجاز به بازگشایی اضطراری پرونده است
    const auth = await verifyStaffForClass(
      supabaseAdmin,
      actorProfileId,
      classId,
      true
    );
    if (auth.error) return auth.error;

    const { data: updated, error: updErr } = await supabaseAdmin
      .from("class_session_closures")
      .update({
        is_locked: isLocked,
        summary_note:
          body.summaryNote !== undefined
            ? String(body.summaryNote ?? "").trim() || null
            : undefined,
      })
      .eq("class_id", classId)
      .eq("session_number", sessionNumber)
      .select("*")
      .maybeSingle();

    if (updErr) {
      return NextResponse.json(
        { error: `خطا در تغییر وضعیت قفل جلسه: ${updErr.message}` },
        { status: 500 }
      );
    }

    if (!updated) {
      return NextResponse.json(
        { error: "پرونده بسته‌شده‌ای برای این جلسه یافت نشد." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { ok: true, closure: updated },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
