import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const STAFF_ROLES = new Set(["admin", "manager", "coach", "instructor"]);
const ADMIN_ROLES = new Set(["admin", "manager"]);

export type TestType =
  | "wall_sit"
  | "forearm_plank"
  | "push_up"
  | "bodyweight_squat"
  | "single_leg_balance";

export type TestPhase = "baseline" | "midterm" | "final" | "practice";

const TEST_SPECS: Record<
  TestType,
  { unit: "seconds" | "reps"; variants: readonly string[]; defaultVariant: string }
> = {
  wall_sit: { unit: "seconds", variants: ["standard"], defaultVariant: "standard" },
  forearm_plank: {
    unit: "seconds",
    variants: ["standard"],
    defaultVariant: "standard",
  },
  push_up: {
    unit: "reps",
    variants: ["wall", "knee", "standard"],
    defaultVariant: "knee",
  },
  bodyweight_squat: {
    unit: "reps",
    variants: ["standard"],
    defaultVariant: "standard",
  },
  single_leg_balance: {
    unit: "seconds",
    variants: ["right_leg", "left_leg"],
    defaultVariant: "right_leg",
  },
};

const VALID_PHASES = new Set<TestPhase>([
  "baseline",
  "midterm",
  "final",
  "practice",
]);

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

function getTehranDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function isValidCalendarDate(ymd: string): boolean {
  if (!DATE_REGEX.test(ymd)) return false;
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function formatJalaliFull(ymd: string): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(`${ymd}T12:00:00Z`));
  } catch {
    return ymd;
  }
}

interface ActorAccess {
  allowed: boolean;
  role: string;
  isAdmin: boolean;
  isCoach: boolean;
  isStaff: boolean;
  canRecordOfficial: boolean;
}

async function getActorAccess(
  supabaseAdmin: ServiceClient,
  actorProfileId: string,
  athleteId: string
): Promise<ActorAccess> {
  const denied: ActorAccess = {
    allowed: false,
    role: "",
    isAdmin: false,
    isCoach: false,
    isStaff: false,
    canRecordOfficial: false,
  };

  if (!UUID_REGEX.test(actorProfileId) || !UUID_REGEX.test(athleteId)) {
    return denied;
  }

  const [actorRes, athleteRes] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle(),
    supabaseAdmin
      .from("profiles")
      .select("id, parent_id, role")
      .eq("id", athleteId)
      .maybeSingle(),
  ]);

  if (!actorRes.data || actorRes.data.is_active === false || !athleteRes.data) {
    return denied;
  }

  const role = String(actorRes.data.role || "").toLowerCase();
  const isAdmin = ADMIN_ROLES.has(role);
  const isCoach = STAFF_ROLES.has(role) && !isAdmin;

  if (isAdmin) {
    return {
      allowed: true,
      role,
      isAdmin: true,
      isCoach: false,
      isStaff: true,
      canRecordOfficial: true,
    };
  }

  if (isCoach) {
    const { data: coachClasses } = await supabaseAdmin
      .from("classes")
      .select("id")
      .or(`coach_id.eq.${actorProfileId},assistant_coach_id.eq.${actorProfileId}`);
    const classIds = (coachClasses ?? []).map((c: { id: string }) => c.id);
    if (classIds.length === 0) return denied;

    const { data: enr } = await supabaseAdmin
      .from("enrollments")
      .select("athlete_id")
      .eq("athlete_id", athleteId)
      .in("class_id", classIds)
      .eq("enrollment_status", "active")
      .limit(1)
      .maybeSingle();

    if (!enr) return denied;

    return {
      allowed: true,
      role,
      isAdmin: false,
      isCoach: true,
      isStaff: true,
      canRecordOfficial: true,
    };
  }

  if (role === "parent" && athleteRes.data.parent_id === actorProfileId) {
    return {
      allowed: true,
      role,
      isAdmin: false,
      isCoach: false,
      isStaff: false,
      canRecordOfficial: false,
    };
  }

  if (actorProfileId === athleteId) {
    return {
      allowed: true,
      role: role || "athlete",
      isAdmin: false,
      isCoach: false,
      isStaff: false,
      canRecordOfficial: false,
    };
  }

  return denied;
}

async function resolveActiveContext(
  supabaseAdmin: ServiceClient,
  athleteId: string,
  requestedTermId = "",
  requestedClassId = ""
): Promise<{
  termId: string | null;
  classId: string | null;
  classCode: string | null;
  classTitle: string | null;
}> {
  let termId = UUID_REGEX.test(requestedTermId) ? requestedTermId : null;
  let classId = UUID_REGEX.test(requestedClassId) ? requestedClassId : null;
  let classCode: string | null = null;
  let classTitle: string | null = null;

  if (classId) {
    const { data: cls } = await supabaseAdmin
      .from("classes")
      .select("id, term_id, class_code, title")
      .eq("id", classId)
      .maybeSingle();
    if (cls) {
      classId = cls.id;
      classCode = cls.class_code || null;
      classTitle = cls.title || null;
      if (!termId && cls.term_id) termId = cls.term_id;
    } else {
      classId = null;
    }
  } else {
    const { data: enr } = await supabaseAdmin
      .from("enrollments")
      .select("class_id, term_id, classes:class_id (id, term_id, class_code, title)")
      .eq("athlete_id", athleteId)
      .eq("enrollment_status", "active")
      .order("enrolled_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (enr) {
      const clsRaw = (enr as { classes?: unknown }).classes;
      const cls = Array.isArray(clsRaw) ? clsRaw[0] : clsRaw;
      const clsObj = cls as {
        id?: string;
        term_id?: string | null;
        class_code?: string | null;
        title?: string | null;
      } | null;
      classId = clsObj?.id || enr.class_id || null;
      classCode = clsObj?.class_code || null;
      classTitle = clsObj?.title || null;
      if (!termId) termId = clsObj?.term_id || enr.term_id || null;
    }
  }

  if (!termId) {
    const { data: activeTerm } = await supabaseAdmin
      .from("terms")
      .select("id")
      .eq("status", "active")
      .order("start_date", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (activeTerm?.id && UUID_REGEX.test(activeTerm.id)) {
      termId = activeTerm.id;
    }
  }

  return { termId, classId, classCode, classTitle };
}

interface TestRow {
  id: string;
  athlete_id: string;
  term_id: string | null;
  class_id: string | null;
  test_type: TestType;
  variant: string;
  metric_unit: "seconds" | "reps";
  metric_value: number;
  phase: TestPhase;
  is_official: boolean;
  record_date: string;
  record_date_jalali: string | null;
  note: string | null;
  recorded_by: string | null;
  created_at: string;
  updated_at: string;
}

function validateAndNormalizePayload(
  rawTestType: unknown,
  rawVariant: unknown,
  rawValue: unknown,
  rawPhase: unknown,
  rawIsOfficial: unknown,
  rawDate: unknown,
  canRecordOfficial: boolean
):
  | {
      ok: true;
      testType: TestType;
      variant: string;
      metricUnit: "seconds" | "reps";
      metricValue: number;
      phase: TestPhase;
      isOfficial: boolean;
      recordDate: string;
      recordDateJalali: string;
    }
  | { ok: false; error: string } {
  const testType = String(rawTestType ?? "").trim() as TestType;
  const spec = TEST_SPECS[testType];
  if (!spec) {
    return { ok: false, error: "نوع تست انتخاب‌شده معتبر نیست." };
  }

  const candidateVariant = String(rawVariant ?? spec.defaultVariant).trim();
  const variant = spec.variants.includes(candidateVariant)
    ? candidateVariant
    : "";
  if (!variant) {
    return { ok: false, error: "نسخه (variant) انتخاب‌شده برای این تست معتبر نیست." };
  }

  const parsedNum = Number(rawValue);
  if (!Number.isFinite(parsedNum) || parsedNum <= 0) {
    return { ok: false, error: "مقدار رکورد باید عددی مثبت باشد." };
  }

  let metricValue: number;
  if (spec.unit === "reps") {
    if (!Number.isInteger(parsedNum) || parsedNum > 300) {
      return {
        ok: false,
        error: "تعداد تکرار باید یک عدد صحیح بین ۱ تا ۳۰۰ باشد.",
      };
    }
    metricValue = parsedNum;
  } else {
    if (parsedNum > 1800) {
      return {
        ok: false,
        error: "مدت زمان تست نمی‌تواند بیشتر از ۱۸۰۰ ثانیه (۳۰ دقیقه) باشد.",
      };
    }
    metricValue = Math.round(parsedNum * 10) / 10;
  }

  const requestedPhase = String(rawPhase ?? "").trim() as TestPhase;
  const requestedOfficial = Boolean(rawIsOfficial);

  let isOfficial = false;
  let phase: TestPhase = "practice";

  if (canRecordOfficial && requestedOfficial) {
    if (
      !VALID_PHASES.has(requestedPhase) ||
      requestedPhase === "practice"
    ) {
      return {
        ok: false,
        error:
          "برای ثبت تست رسمی باید مرحله (پیش‌آزمون، میان‌ترم یا پس‌آزمون) مشخص شود.",
      };
    }
    isOfficial = true;
    phase = requestedPhase;
  } else {
    isOfficial = false;
    phase = "practice";
  }

  const todayTehran = getTehranDateString();
  const recordDate = String(rawDate ?? todayTehran).trim();
  if (!isValidCalendarDate(recordDate)) {
    return { ok: false, error: "فرمت تاریخ ثبت نامعتبر است." };
  }
  if (recordDate > todayTehran) {
    return { ok: false, error: "ثبت رکورد برای تاریخ آینده مجاز نیست." };
  }

  return {
    ok: true,
    testType,
    variant,
    metricUnit: spec.unit,
    metricValue,
    phase,
    isOfficial,
    recordDate,
    recordDateJalali: formatJalaliFull(recordDate),
  };
}

function buildSummaries(tests: TestRow[]) {
  const byKey = new Map<string, TestRow[]>();
  for (const row of tests) {
    const key = `${row.test_type}::${row.variant}`;
    const arr = byKey.get(key) ?? [];
    arr.push(row);
    byKey.set(key, arr);
  }

  const summaries: Array<{
    key: string;
    test_type: TestType;
    variant: string;
    metric_unit: "seconds" | "reps";
    official_count: number;
    practice_count: number;
    official_baseline: {
      value: number;
      record_date: string;
      record_date_jalali: string;
    } | null;
    official_midterm: {
      value: number;
      record_date: string;
      record_date_jalali: string;
    } | null;
    official_final: {
      value: number;
      record_date: string;
      record_date_jalali: string;
    } | null;
    official_latest: {
      value: number;
      record_date: string;
      record_date_jalali: string;
      phase: TestPhase;
    } | null;
    official_best: {
      value: number;
      record_date: string;
      record_date_jalali: string;
      phase: TestPhase;
    } | null;
    practice_best: {
      value: number;
      record_date: string;
      record_date_jalali: string;
    } | null;
    abs_change: number | null;
    growth_pct: number | null;
  }> = [];

  for (const [key, rows] of byKey.entries()) {
    const sortedAsc = [...rows].sort(
      (a, b) =>
        a.record_date.localeCompare(b.record_date) ||
        a.created_at.localeCompare(b.created_at)
    );
    const sortedDesc = [...sortedAsc].reverse();

    const officialAsc = sortedAsc.filter((r) => r.is_official);
    const officialDesc = sortedDesc.filter((r) => r.is_official);
    const practiceRows = sortedDesc.filter((r) => !r.is_official);

    const pickPhaseLatest = (phase: TestPhase) => {
      const found = officialDesc.find((r) => r.phase === phase);
      if (!found) return null;
      return {
        value: Number(found.metric_value),
        record_date: found.record_date,
        record_date_jalali:
          found.record_date_jalali || formatJalaliFull(found.record_date),
      };
    };

    const baselineCandidate =
      officialAsc.find((r) => r.phase === "baseline") || officialAsc[0] || null;
    const latestOfficial = officialDesc[0] || null;

    const bestOfficial =
      officialDesc.length > 0
        ? officialDesc.reduce((best, cur) =>
            Number(cur.metric_value) > Number(best.metric_value) ? cur : best
          )
        : null;

    const bestPractice =
      practiceRows.length > 0
        ? practiceRows.reduce((best, cur) =>
            Number(cur.metric_value) > Number(best.metric_value) ? cur : best
          )
        : null;

    let absChange: number | null = null;
    let growthPct: number | null = null;
    if (officialAsc.length >= 2 && baselineCandidate && latestOfficial) {
      const bVal = Number(baselineCandidate.metric_value);
      const lVal = Number(latestOfficial.metric_value);
      absChange = Math.round((lVal - bVal) * 10) / 10;
      if (bVal > 0) {
        growthPct = Math.round(((lVal - bVal) / bVal) * 1000) / 10;
      }
    }

    summaries.push({
      key,
      test_type: rows[0].test_type,
      variant: rows[0].variant,
      metric_unit: rows[0].metric_unit,
      official_count: officialAsc.length,
      practice_count: practiceRows.length,
      official_baseline: baselineCandidate
        ? {
            value: Number(baselineCandidate.metric_value),
            record_date: baselineCandidate.record_date,
            record_date_jalali:
              baselineCandidate.record_date_jalali ||
              formatJalaliFull(baselineCandidate.record_date),
          }
        : null,
      official_midterm: pickPhaseLatest("midterm"),
      official_final: pickPhaseLatest("final"),
      official_latest: latestOfficial
        ? {
            value: Number(latestOfficial.metric_value),
            record_date: latestOfficial.record_date,
            record_date_jalali:
              latestOfficial.record_date_jalali ||
              formatJalaliFull(latestOfficial.record_date),
            phase: latestOfficial.phase,
          }
        : null,
      official_best: bestOfficial
        ? {
            value: Number(bestOfficial.metric_value),
            record_date: bestOfficial.record_date,
            record_date_jalali:
              bestOfficial.record_date_jalali ||
              formatJalaliFull(bestOfficial.record_date),
            phase: bestOfficial.phase,
          }
        : null,
      practice_best: bestPractice
        ? {
            value: Number(bestPractice.metric_value),
            record_date: bestPractice.record_date,
            record_date_jalali:
              bestPractice.record_date_jalali ||
              formatJalaliFull(bestPractice.record_date),
          }
        : null,
      abs_change: absChange,
      growth_pct: growthPct,
    });
  }

  return summaries;
}

function buildBalanceAsymmetry(tests: TestRow[]) {
  const balanceRows = tests
    .filter((r) => r.test_type === "single_leg_balance")
    .sort(
      (a, b) =>
        b.record_date.localeCompare(a.record_date) ||
        b.created_at.localeCompare(a.created_at)
    );

  const rightOfficial = balanceRows.find(
    (r) => r.variant === "right_leg" && r.is_official
  );
  const leftOfficial = balanceRows.find(
    (r) => r.variant === "left_leg" && r.is_official
  );

  let rightRow = rightOfficial;
  let leftRow = leftOfficial;
  let source: "official" | "practice" = "official";

  if (!rightRow || !leftRow) {
    rightRow = balanceRows.find((r) => r.variant === "right_leg");
    leftRow = balanceRows.find((r) => r.variant === "left_leg");
    source = "practice";
  }

  if (!rightRow || !leftRow) return null;

  const rightValue = Number(rightRow.metric_value);
  const leftValue = Number(leftRow.metric_value);
  const higher = Math.max(rightValue, leftValue);
  const diffSeconds = Math.round(Math.abs(rightValue - leftValue) * 10) / 10;
  const diffPct = higher > 0 ? Math.round((diffSeconds / higher) * 100) : 0;

  let weakerSide: "right_leg" | "left_leg" | "balanced" = "balanced";
  if (diffPct > 10) {
    weakerSide = rightValue < leftValue ? "right_leg" : "left_leg";
  }

  return {
    rightValue,
    leftValue,
    diffSeconds,
    diffPct,
    weakerSide,
    source,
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

    const sp = req.nextUrl.searchParams;
    const actorProfileId = String(sp.get("actorProfileId") ?? "").trim();
    const athleteId = String(sp.get("athleteId") ?? "").trim();
    const termIdFilter = String(sp.get("termId") ?? "").trim();
    const testTypeFilter = String(sp.get("testType") ?? "").trim();
    const variantFilter = String(sp.get("variant") ?? "").trim();

    const access = await getActorAccess(
      supabaseAdmin,
      actorProfileId,
      athleteId
    );
    if (!access.allowed) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    let query = supabaseAdmin
      .from("athlete_conditioning_tests")
      .select(
        "id, athlete_id, term_id, class_id, test_type, variant, metric_unit, metric_value, phase, is_official, record_date, record_date_jalali, note, recorded_by, created_at, updated_at"
      )
      .eq("athlete_id", athleteId)
      .order("record_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500);

    if (UUID_REGEX.test(termIdFilter)) {
      query = query.eq("term_id", termIdFilter);
    }
    if (testTypeFilter && testTypeFilter in TEST_SPECS) {
      query = query.eq("test_type", testTypeFilter);
    }
    if (variantFilter) {
      query = query.eq("variant", variantFilter);
    }

    const [testsRes, activeContext] = await Promise.all([
      query,
      resolveActiveContext(supabaseAdmin, athleteId, termIdFilter),
    ]);

    if (testsRes.error) {
      return NextResponse.json(
        {
          error: `خطا در دریافت رکوردهای بدنسازی (از اجرای اسکریپت SQL مطمئن شوید): ${testsRes.error.message}`,
        },
        { status: 500 }
      );
    }

    const tests = ((testsRes.data ?? []) as Array<Record<string, unknown>>).map(
      (r) => ({
        id: String(r.id),
        athlete_id: String(r.athlete_id),
        term_id: r.term_id ? String(r.term_id) : null,
        class_id: r.class_id ? String(r.class_id) : null,
        test_type: String(r.test_type) as TestType,
        variant: String(r.variant),
        metric_unit: String(r.metric_unit) as "seconds" | "reps",
        metric_value: Number(r.metric_value || 0),
        phase: String(r.phase) as TestPhase,
        is_official: Boolean(r.is_official),
        record_date: String(r.record_date),
        record_date_jalali: r.record_date_jalali
          ? String(r.record_date_jalali)
          : formatJalaliFull(String(r.record_date)),
        note: r.note ? String(r.note) : null,
        recorded_by: r.recorded_by ? String(r.recorded_by) : null,
        created_at: String(r.created_at),
        updated_at: String(r.updated_at),
      })
    );

    // گردآوری نام ثبت‌کننده‌ها
    const recorderIds = Array.from(
      new Set(tests.map((t) => t.recorded_by).filter((id): id is string => Boolean(id)))
    );
    const recorderNames: Record<string, string> = {};
    if (recorderIds.length > 0) {
      const { data: profs } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name")
        .in("id", recorderIds);
      for (const p of (profs ?? []) as Array<{ id: string; full_name: string | null }>) {
        recorderNames[p.id] = p.full_name || "کاربر";
      }
    }

    const todayTehran = getTehranDateString();

    return NextResponse.json(
      {
        ok: true,
        today: {
          tehranDate: todayTehran,
          jalaliDate: formatJalaliFull(todayTehran),
        },
        access: {
          role: access.role,
          isAdmin: access.isAdmin,
          isCoach: access.isCoach,
          canRecordOfficial: access.canRecordOfficial,
          canRecordPractice: true,
        },
        activeContext,
        tests,
        summaries: buildSummaries(tests),
        balanceAsymmetry: buildBalanceAsymmetry(tests),
        recorderNames,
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

    const action = String(body.action ?? "create").trim();
    const actorProfileId = String(body.actorProfileId ?? "").trim();
    const athleteId = String(body.athleteId ?? "").trim();

    const access = await getActorAccess(
      supabaseAdmin,
      actorProfileId,
      athleteId
    );
    if (!access.allowed) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    // ۱. ثبت رکورد جدید
    if (action === "create") {
      const validated = validateAndNormalizePayload(
        body.test_type,
        body.variant,
        body.metric_value,
        body.phase,
        body.is_official,
        body.record_date,
        access.canRecordOfficial
      );
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }

      const activeContext = await resolveActiveContext(
        supabaseAdmin,
        athleteId,
        String(body.term_id ?? "").trim(),
        String(body.class_id ?? "").trim()
      );
      const note = String(body.note ?? "").trim().slice(0, 300) || null;

      const { data: inserted, error: insErr } = await supabaseAdmin
        .from("athlete_conditioning_tests")
        .insert({
          athlete_id: athleteId,
          term_id: activeContext.termId,
          class_id: activeContext.classId,
          test_type: validated.testType,
          variant: validated.variant,
          metric_unit: validated.metricUnit,
          metric_value: validated.metricValue,
          phase: validated.phase,
          is_official: validated.isOfficial,
          record_date: validated.recordDate,
          record_date_jalali: validated.recordDateJalali,
          note,
          recorded_by: actorProfileId,
        })
        .select("*")
        .single();

      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 500 });
      }

      return NextResponse.json(
        { ok: true, test: inserted },
        { status: 201, headers: { "Cache-Control": "no-store" } }
      );
    }

    // ۲. ویرایش رکورد موجود
    if (action === "update") {
      const id = String(body.id ?? "").trim();
      if (!UUID_REGEX.test(id)) {
        return NextResponse.json(
          { error: "شناسه رکورد نامعتبر است." },
          { status: 400 }
        );
      }

      const { data: existing } = await supabaseAdmin
        .from("athlete_conditioning_tests")
        .select("*")
        .eq("id", id)
        .eq("athlete_id", athleteId)
        .maybeSingle();

      if (!existing) {
        return NextResponse.json(
          { error: "رکورد مورد نظر یافت نشد." },
          { status: 404 }
        );
      }

      const canModify =
        access.isAdmin ||
        (access.isCoach &&
          (existing.is_official || existing.recorded_by === actorProfileId)) ||
        (!access.isStaff && !existing.is_official);

      if (!canModify) {
        return NextResponse.json(
          { error: "شما مجاز به ویرایش این رکورد نیستید." },
          { status: 403 }
        );
      }

      const validated = validateAndNormalizePayload(
        body.test_type ?? existing.test_type,
        body.variant ?? existing.variant,
        body.metric_value ?? existing.metric_value,
        body.phase ?? existing.phase,
        body.is_official ?? existing.is_official,
        body.record_date ?? existing.record_date,
        access.canRecordOfficial
      );
      if (!validated.ok) {
        return NextResponse.json({ error: validated.error }, { status: 400 });
      }

      const note =
        body.note !== undefined
          ? String(body.note ?? "").trim().slice(0, 300) || null
          : existing.note;

      const { data: updated, error: updErr } = await supabaseAdmin
        .from("athlete_conditioning_tests")
        .update({
          test_type: validated.testType,
          variant: validated.variant,
          metric_unit: validated.metricUnit,
          metric_value: validated.metricValue,
          phase: validated.phase,
          is_official: validated.isOfficial,
          record_date: validated.recordDate,
          record_date_jalali: validated.recordDateJalali,
          note,
        })
        .eq("id", id)
        .eq("athlete_id", athleteId)
        .select("*")
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }

      return NextResponse.json(
        { ok: true, test: updated },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // ۳. حذف رکورد
    if (action === "delete") {
      const id = String(body.id ?? "").trim();
      if (!UUID_REGEX.test(id)) {
        return NextResponse.json(
          { error: "شناسه رکورد نامعتبر است." },
          { status: 400 }
        );
      }

      const { data: existing } = await supabaseAdmin
        .from("athlete_conditioning_tests")
        .select("id, is_official, recorded_by")
        .eq("id", id)
        .eq("athlete_id", athleteId)
        .maybeSingle();

      if (!existing) {
        return NextResponse.json(
          { error: "رکورد مورد نظر یافت نشد." },
          { status: 404 }
        );
      }

      const canDelete =
        access.isAdmin ||
        (access.isCoach &&
          (existing.is_official || existing.recorded_by === actorProfileId)) ||
        (!access.isStaff && !existing.is_official);

      if (!canDelete) {
        return NextResponse.json(
          {
            error: existing.is_official
              ? "حذف رکورد رسمی فقط توسط مربی یا مدیر مجاز است."
              : "شما مجاز به حذف این رکورد نیستید.",
          },
          { status: 403 }
        );
      }

      const { error: delErr } = await supabaseAdmin
        .from("athlete_conditioning_tests")
        .delete()
        .eq("id", id)
        .eq("athlete_id", athleteId);

      if (delErr) {
        return NextResponse.json({ error: delErr.message }, { status: 500 });
      }

      return NextResponse.json(
        { ok: true, deletedId: id },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json({ error: "عملیات نامعتبر است." }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
