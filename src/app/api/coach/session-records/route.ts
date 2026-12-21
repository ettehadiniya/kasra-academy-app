import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_PERIODS = ["baseline", "midterm", "final"] as const;
const VALID_BEHAVIOR_TYPES = [
  "positive",
  "attention",
  "health_readiness",
] as const;
const VALID_ATTENDANCE_STATUSES = ["present", "late", "absent"] as const;
const ALLOWED_ACTOR_ROLES = ["coach", "instructor", "admin", "manager"] as const;

type AttendanceStatus = (typeof VALID_ATTENDANCE_STATUSES)[number];
type ActorRole = (typeof ALLOWED_ACTOR_ROLES)[number];

const MAX_SESSION_NUMBER = 24;
const MAX_BULK_RECORDS = 200;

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

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

async function authorizeActor(
  supabaseAdmin: ServiceClient,
  actorProfileId: string
): Promise<{ ok: true; role: ActorRole } | { ok: false; response: NextResponse }> {
  if (!UUID_REGEX.test(actorProfileId)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "شناسه مربی/مدیر نامعتبر است. لطفاً مجدداً وارد شوید." },
        { status: 401 }
      ),
    };
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();

  if (profileError || !profile) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "پروفایل کاربری یافت نشد." },
        { status: 401 }
      ),
    };
  }

  const role = String(profile.role);
  if (
    profile.is_active === false ||
    !ALLOWED_ACTOR_ROLES.includes(role as ActorRole)
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "فقط مربی یا مدیر فعال به این بخش دسترسی دارد." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, role: role as ActorRole };
}

async function ensureClassAccess(
  supabaseAdmin: ServiceClient,
  classId: string,
  actorProfileId: string,
  role: ActorRole
): Promise<NextResponse | null> {
  const { data: cls, error: clsError } = await supabaseAdmin
    .from("classes")
    .select("id, coach_id, assistant_coach_id")
    .eq("id", classId)
    .maybeSingle();

  if (clsError) {
    return NextResponse.json(
      { error: `خطا در بررسی کلاس: ${clsError.message}` },
      { status: 500 }
    );
  }

  if (!cls) {
    return NextResponse.json(
      { error: "کلاس مورد نظر یافت نشد." },
      { status: 404 }
    );
  }

  if (
    (role === "coach" || role === "instructor") &&
    cls.coach_id !== actorProfileId &&
    cls.assistant_coach_id !== actorProfileId
  ) {
    return NextResponse.json(
      { error: "شما مجاز به دسترسی به اطلاعات این کلاس نیستید." },
      { status: 403 }
    );
  }

  return null;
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

    const searchParams = req.nextUrl.searchParams;
    const actorProfileId = String(searchParams.get("actorProfileId") ?? "").trim();
    const classId = String(searchParams.get("class_id") ?? "").trim();
    const sessionNumber = Number(searchParams.get("session_number"));
    const includeLogParam = String(searchParams.get("include_log") ?? "")
      .trim()
      .toLowerCase();
    const includeLog = includeLogParam === "1" || includeLogParam === "true";

    const auth = await authorizeActor(supabaseAdmin, actorProfileId);
    if (!auth.ok) return auth.response;

    if (
      !UUID_REGEX.test(classId) ||
      !Number.isInteger(sessionNumber) ||
      sessionNumber < 1 ||
      sessionNumber > MAX_SESSION_NUMBER
    ) {
      return NextResponse.json(
        { error: "شناسه کلاس یا شماره جلسه (۱ تا ۲۴) نامعتبر است." },
        { status: 400 }
      );
    }

    const accessError = await ensureClassAccess(
      supabaseAdmin,
      classId,
      actorProfileId,
      auth.role
    );
    if (accessError) return accessError;

    const { data: attendanceRows, error: attendanceError } = await supabaseAdmin
      .from("attendance")
      .select("athlete_id, status")
      .eq("class_id", classId)
      .eq("session_number", sessionNumber);

    if (attendanceError) {
      return NextResponse.json(
        { error: attendanceError.message || "خطا در دریافت حضور و غیاب." },
        { status: 500 }
      );
    }

    const attendance = (attendanceRows ?? [])
      .filter(
        (row) =>
          typeof row.athlete_id === "string" &&
          VALID_ATTENDANCE_STATUSES.includes(row.status as AttendanceStatus)
      )
      .map((row) => ({
        athlete_id: row.athlete_id as string,
        status: row.status as AttendanceStatus,
      }));

    if (!includeLog) {
      return NextResponse.json(
        { ok: true, attendance },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const { data: logData, error: logError } = await supabaseAdmin
      .from("session_logs")
      .select("id, coach_note")
      .eq("class_id", classId)
      .eq("session_number", sessionNumber)
      .maybeSingle();

    if (logError) {
      return NextResponse.json(
        { error: logError.message || "خطا در دریافت اطلاعات جلسه." },
        { status: 500 }
      );
    }

    let curriculumItemIds: string[] = [];
    if (logData?.id) {
      const { data: taughtItems, error: itemsError } = await supabaseAdmin
        .from("session_curriculum_items")
        .select("curriculum_item_id")
        .eq("session_log_id", logData.id);

      if (itemsError) {
        return NextResponse.json(
          { error: itemsError.message || "خطا در دریافت سرفصل‌های جلسه." },
          { status: 500 }
        );
      }

      curriculumItemIds = (taughtItems ?? [])
        .map((r: { curriculum_item_id: string | null }) =>
          String(r.curriculum_item_id ?? "").trim()
        )
        .filter((id) => UUID_REGEX.test(id));
    }

    return NextResponse.json(
      {
        ok: true,
        attendance,
        session_log: {
          id: logData?.id ?? null,
          coach_note:
            typeof logData?.coach_note === "string" ? logData.coach_note : "",
          curriculum_item_ids: curriculumItemIds,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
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

    let body: Record<string, unknown>;
    try {
      const parsed = await req.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return NextResponse.json(
          { error: "بدنه درخواست نامعتبر است." },
          { status: 400 }
        );
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: "فرمت JSON درخواست نامعتبر است." },
        { status: 400 }
      );
    }

    const action = String(body.action ?? "").trim();
    const actorProfileId = String(body.actorProfileId ?? "").trim();

    const auth = await authorizeActor(supabaseAdmin, actorProfileId);
    if (!auth.ok) return auth.response;

    const role = auth.role;

    // ۱. ذخیره محتوای جلسه تمرینی
    if (action === "session_log") {
      const classId = String(body.class_id ?? "").trim();
      const sessionNumber = Number(body.session_number);
      const coachNote =
        typeof body.coach_note === "string" && body.coach_note.trim().length > 0
          ? body.coach_note.trim()
          : null;
      const curriculumItemIds: string[] = Array.isArray(body.curriculum_item_ids)
        ? Array.from(
            new Set<string>(
              body.curriculum_item_ids
                .map((id: unknown) => String(id).trim())
                .filter((id: string) => UUID_REGEX.test(id))
            )
          )
        : [];

      if (
        !UUID_REGEX.test(classId) ||
        !Number.isInteger(sessionNumber) ||
        sessionNumber < 1 ||
        sessionNumber > MAX_SESSION_NUMBER
      ) {
        return NextResponse.json(
          { error: "شناسه کلاس یا شماره جلسه (۱ تا ۲۴) نامعتبر است." },
          { status: 400 }
        );
      }

      const accessError = await ensureClassAccess(
        supabaseAdmin,
        classId,
        actorProfileId,
        role
      );
      if (accessError) return accessError;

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
        const rows = curriculumItemIds.map((cid) => ({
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

      return NextResponse.json({
        ok: true,
        sessionLogId: logData.id,
        curriculumCount: curriculumItemIds.length,
      });
    }

    // ۲. ثبت حضور و غیاب تکی
    if (action === "attendance") {
      const classId = String(body.class_id ?? "").trim();
      const athleteId = String(body.athlete_id ?? "").trim();
      const sessionNumber = Number(body.session_number);
      const status = String(body.status ?? "").trim();

      if (
        !UUID_REGEX.test(classId) ||
        !UUID_REGEX.test(athleteId) ||
        !Number.isInteger(sessionNumber) ||
        sessionNumber < 1 ||
        sessionNumber > MAX_SESSION_NUMBER ||
        !VALID_ATTENDANCE_STATUSES.includes(status as AttendanceStatus)
      ) {
        return NextResponse.json(
          { error: "اطلاعات حضور و غیاب نامعتبر است." },
          { status: 400 }
        );
      }

      const accessError = await ensureClassAccess(
        supabaseAdmin,
        classId,
        actorProfileId,
        role
      );
      if (accessError) return accessError;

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

    // ۲-ب. ثبت گروهی حضور و غیاب (در یک درخواست و یک upsert)
    if (action === "attendance_bulk") {
      const classId = String(body.class_id ?? "").trim();
      const sessionNumber = Number(body.session_number);
      const rawRecords = Array.isArray(body.records) ? body.records : [];

      if (
        !UUID_REGEX.test(classId) ||
        !Number.isInteger(sessionNumber) ||
        sessionNumber < 1 ||
        sessionNumber > MAX_SESSION_NUMBER ||
        rawRecords.length === 0
      ) {
        return NextResponse.json(
          { error: "اطلاعات ثبت گروهی حضور و غیاب نامعتبر است." },
          { status: 400 }
        );
      }

      if (rawRecords.length > MAX_BULK_RECORDS) {
        return NextResponse.json(
          { error: `حداکثر ${MAX_BULK_RECORDS} ردیف در هر ثبت گروهی مجاز است.` },
          { status: 400 }
        );
      }

      const accessError = await ensureClassAccess(
        supabaseAdmin,
        classId,
        actorProfileId,
        role
      );
      if (accessError) return accessError;

      const deduped = new Map<
        string,
        {
          class_id: string;
          athlete_id: string;
          session_number: number;
          status: AttendanceStatus;
          recorded_by: string;
        }
      >();

      for (const item of rawRecords) {
        const rec = (item ?? {}) as { athlete_id?: unknown; status?: unknown };
        const athleteId = String(rec.athlete_id ?? "").trim();
        const status = String(rec.status ?? "").trim();

        if (
          UUID_REGEX.test(athleteId) &&
          VALID_ATTENDANCE_STATUSES.includes(status as AttendanceStatus)
        ) {
          deduped.set(athleteId, {
            class_id: classId,
            athlete_id: athleteId,
            session_number: sessionNumber,
            status: status as AttendanceStatus,
            recorded_by: actorProfileId,
          });
        }
      }

      const rows = Array.from(deduped.values());
      if (rows.length === 0) {
        return NextResponse.json(
          { error: "هیچ ردیف معتبری برای ثبت گروهی ارسال نشده است." },
          { status: 400 }
        );
      }

      const { error: bulkError } = await supabaseAdmin
        .from("attendance")
        .upsert(rows, { onConflict: "class_id,athlete_id,session_number" });

      if (bulkError) {
        return NextResponse.json(
          { error: bulkError.message || "خطا در ثبت گروهی حضور و غیاب." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        ok: true,
        savedCount: rows.length,
        savedAthleteIds: rows.map((r) => r.athlete_id),
      });
    }

    // ۳. ذخیره ارزیابی فنی سرفصل‌محور (۱ تا ۴)
    if (action === "assessment") {
      const athleteId = String(body.athlete_id ?? "").trim();
      const classId = String(body.class_id ?? "").trim();
      const evalPeriod = String(body.eval_period ?? "").trim();
      const rawScores = Array.isArray(body.scores) ? body.scores : [];

      if (
        !UUID_REGEX.test(athleteId) ||
        !UUID_REGEX.test(classId) ||
        !VALID_PERIODS.includes(evalPeriod as (typeof VALID_PERIODS)[number])
      ) {
        return NextResponse.json(
          { error: "اطلاعات پایه ارزیابی فنی نامعتبر است." },
          { status: 400 }
        );
      }

      const accessError = await ensureClassAccess(
        supabaseAdmin,
        classId,
        actorProfileId,
        role
      );
      if (accessError) return accessError;

      const dedupedScores = new Map<
        string,
        {
          athlete_id: string;
          class_id: string;
          curriculum_item_id: string;
          coach_id: string;
          eval_period: string;
          mastery_score: number;
        }
      >();

      for (const item of rawScores) {
        const rec = (item ?? {}) as {
          curriculum_item_id?: unknown;
          mastery_score?: unknown;
        };
        const curriculumItemId = String(rec.curriculum_item_id ?? "").trim();
        const masteryScore = Number(rec.mastery_score);

        if (
          UUID_REGEX.test(curriculumItemId) &&
          Number.isInteger(masteryScore) &&
          masteryScore >= 1 &&
          masteryScore <= 4
        ) {
          dedupedScores.set(curriculumItemId, {
            athlete_id: athleteId,
            class_id: classId,
            curriculum_item_id: curriculumItemId,
            coach_id: actorProfileId,
            eval_period: evalPeriod,
            mastery_score: masteryScore,
          });
        }
      }

      const rows = Array.from(dedupedScores.values());
      if (rows.length === 0) {
        return NextResponse.json(
          { error: "حداقل یک نمره معتبر (۱ تا ۴) برای ثبت لازم است." },
          { status: 400 }
        );
      }

      const { error: evalError } = await supabaseAdmin
        .from("athlete_curriculum_assessments")
        .upsert(rows, {
          onConflict: "athlete_id,class_id,curriculum_item_id,eval_period",
        });

      if (evalError) {
        return NextResponse.json(
          { error: evalError.message || "خطا در ذخیره ارزیابی فنی." },
          { status: 500 }
        );
      }

      return NextResponse.json({ ok: true, savedCount: rows.length });
    }

    // ۴. ثبت رکورد آمادگی جسمانی
    if (action === "fitness") {
      const athleteId = String(body.athlete_id ?? "").trim();
      const classIdRaw = String(body.class_id ?? "").trim();
      const hasValidClassId = UUID_REGEX.test(classIdRaw);
      const testId = String(body.test_id ?? "").trim();
      const evalPeriod = String(body.eval_period ?? "").trim();
      const resultValue = Number(body.result_value);

      if (
        !UUID_REGEX.test(athleteId) ||
        !UUID_REGEX.test(testId) ||
        !VALID_PERIODS.includes(evalPeriod as (typeof VALID_PERIODS)[number]) ||
        !Number.isFinite(resultValue) ||
        resultValue < 0
      ) {
        return NextResponse.json(
          { error: "اطلاعات رکورد آمادگی جسمانی نامعتبر است." },
          { status: 400 }
        );
      }

      if (hasValidClassId) {
        const accessError = await ensureClassAccess(
          supabaseAdmin,
          classIdRaw,
          actorProfileId,
          role
        );
        if (accessError) return accessError;
      }

      const { error: fitError } = await supabaseAdmin
        .from("athlete_fitness_results")
        .insert({
          athlete_id: athleteId,
          class_id: hasValidClassId ? classIdRaw : null,
          test_id: testId,
          coach_id: actorProfileId,
          eval_period: evalPeriod,
          result_value: resultValue,
        });

      if (fitError) {
        return NextResponse.json(
          { error: fitError.message || "خطا در ثبت رکورد آمادگی جسمانی." },
          { status: 500 }
        );
      }

      return NextResponse.json({ ok: true });
    }

    // ۵. ثبت تک‌کلیکی تگ رفتاری و سلامت
    if (action === "behavior") {
      const athleteId = String(body.athlete_id ?? "").trim();
      const classIdRaw = String(body.class_id ?? "").trim();
      const hasValidClassId = UUID_REGEX.test(classIdRaw);
      const logType = String(body.log_type ?? "").trim();
      const tag = String(body.tag ?? "").trim();

      if (
        !UUID_REGEX.test(athleteId) ||
        !VALID_BEHAVIOR_TYPES.includes(
          logType as (typeof VALID_BEHAVIOR_TYPES)[number]
        ) ||
        tag.length === 0
      ) {
        return NextResponse.json(
          { error: "اطلاعات گزارش رفتاری نامعتبر است." },
          { status: 400 }
        );
      }

      if (hasValidClassId) {
        const accessError = await ensureClassAccess(
          supabaseAdmin,
          classIdRaw,
          actorProfileId,
          role
        );
        if (accessError) return accessError;
      }

      const { error: behError } = await supabaseAdmin
        .from("athlete_behavior_logs")
        .insert({
          athlete_id: athleteId,
          class_id: hasValidClassId ? classIdRaw : null,
          coach_id: actorProfileId,
          log_type: logType,
          tag,
        });

      if (behError) {
        return NextResponse.json(
          { error: behError.message || "خطا در ثبت گزارش رفتاری." },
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
