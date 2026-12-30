import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const STAFF_ROLES = new Set(["admin", "manager", "coach", "instructor"]);
const ADMIN_ROLES = new Set(["admin", "manager"]);

export type ShotType =
  | "form_shooting"
  | "free_throw"
  | "five_spot"
  | "mid_range"
  | "three_point"
  | "layup";

export type ShotPhase = "baseline" | "midterm" | "final" | "practice";

const SPOT_KEYS = [
  "left_corner",
  "left_wing",
  "top_key",
  "right_wing",
  "right_corner",
] as const;

type SpotKey = (typeof SPOT_KEYS)[number];

type SpotBreakdown = Record<SpotKey, { made: number; attempt: number }>;

const SHOT_SPECS: Record<
  ShotType,
  {
    variants: readonly string[];
    defaultVariant: string;
    standardCounts: readonly number[];
    minPbAttempts: number;
  }
> = {
  form_shooting: {
    variants: ["standard"],
    defaultVariant: "standard",
    standardCounts: [10, 20],
    minPbAttempts: 10,
  },
  free_throw: {
    variants: ["standard"],
    defaultVariant: "standard",
    standardCounts: [10, 20],
    minPbAttempts: 10,
  },
  five_spot: {
    variants: ["standard"],
    defaultVariant: "standard",
    standardCounts: [25, 50],
    minPbAttempts: 25,
  },
  mid_range: {
    variants: ["standard", "off_dribble"],
    defaultVariant: "standard",
    standardCounts: [10, 20],
    minPbAttempts: 10,
  },
  three_point: {
    variants: ["standard"],
    defaultVariant: "standard",
    standardCounts: [10, 25],
    minPbAttempts: 10,
  },
  layup: {
    variants: ["both_hands", "right_hand", "left_hand", "mikan_60s"],
    defaultVariant: "both_hands",
    standardCounts: [20],
    minPbAttempts: 10,
  },
};

const VALID_PHASES = new Set<ShotPhase>([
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

function round1(val: number): number {
  return Math.round(val * 10) / 10;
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
      .select("class_id, classes:class_id (id, term_id, class_code, title)")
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
      if (!termId) termId = clsObj?.term_id || null;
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

function sanitizeSpotBreakdown(raw: unknown): SpotBreakdown | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  const out = {} as SpotBreakdown;
  let totalAttempt = 0;

  for (const key of SPOT_KEYS) {
    const entry = src[key];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return null;
    }
    const obj = entry as Record<string, unknown>;
    const made = Number(obj.made);
    const attempt = Number(obj.attempt);
    if (
      !Number.isInteger(made) ||
      !Number.isInteger(attempt) ||
      made < 0 ||
      attempt < 0 ||
      attempt > 100 ||
      made > attempt
    ) {
      return null;
    }
    out[key] = { made, attempt };
    totalAttempt += attempt;
  }

  if (totalAttempt <= 0 || totalAttempt > 500) return null;
  return out;
}

interface ShootingLogRow {
  id: string;
  athlete_id: string;
  term_id: string | null;
  class_id: string | null;
  shot_type: ShotType;
  variant: string;
  made_count: number;
  attempt_count: number;
  accuracy_pct: number;
  is_standard_protocol: boolean;
  spot_breakdown: SpotBreakdown | null;
  phase: ShotPhase;
  is_official: boolean;
  record_date: string;
  record_date_jalali: string | null;
  note: string | null;
  recorded_by: string | null;
  created_at: string;
  updated_at: string;
}

function validateAndNormalizePayload(
  rawShotType: unknown,
  rawVariant: unknown,
  rawMade: unknown,
  rawAttempt: unknown,
  rawSpotBreakdown: unknown,
  rawPhase: unknown,
  rawIsOfficial: unknown,
  rawDate: unknown,
  canRecordOfficial: boolean
):
  | {
      ok: true;
      shotType: ShotType;
      variant: string;
      madeCount: number;
      attemptCount: number;
      isStandardProtocol: boolean;
      spotBreakdown: SpotBreakdown | null;
      phase: ShotPhase;
      isOfficial: boolean;
      recordDate: string;
      recordDateJalali: string;
    }
  | { ok: false; error: string } {
  const shotType = String(rawShotType ?? "").trim() as ShotType;
  const spec = SHOT_SPECS[shotType];
  if (!spec) {
    return { ok: false, error: "نوع شوت انتخاب‌شده معتبر نیست." };
  }

  const candidateVariant = String(rawVariant ?? spec.defaultVariant).trim();
  const variant = spec.variants.includes(candidateVariant)
    ? candidateVariant
    : "";
  if (!variant) {
    return {
      ok: false,
      error: "حالت (variant) انتخاب‌شده برای این نوع شوت معتبر نیست.",
    };
  }

  let spotBreakdown: SpotBreakdown | null = null;
  if (shotType === "five_spot" && rawSpotBreakdown !== undefined && rawSpotBreakdown !== null) {
    spotBreakdown = sanitizeSpotBreakdown(rawSpotBreakdown);
    if (!spotBreakdown) {
      return {
        ok: false,
        error: "اطلاعات تفکیک ۵ نقطه نامعتبر است (گل نباید بیشتر از اقدام باشد).",
      };
    }
  }

  let madeCount: number;
  let attemptCount: number;

  if (spotBreakdown) {
    madeCount = SPOT_KEYS.reduce((s, k) => s + spotBreakdown![k].made, 0);
    attemptCount = SPOT_KEYS.reduce((s, k) => s + spotBreakdown![k].attempt, 0);
  } else {
    if (
      rawMade === "" ||
      rawMade === null ||
      rawMade === undefined ||
      rawAttempt === "" ||
      rawAttempt === null ||
      rawAttempt === undefined
    ) {
      return {
        ok: false,
        error: "تعداد گل و تعداد کل شوت (اقدام) الزامی است.",
      };
    }
    const parsedMade = Number(rawMade);
    const parsedAttempt = Number(rawAttempt);

    if (!Number.isInteger(parsedMade) || parsedMade < 0) {
      return {
        ok: false,
        error: "تعداد گل باید عدد صحیح صفر یا مثبت باشد.",
      };
    }
    if (
      !Number.isInteger(parsedAttempt) ||
      parsedAttempt < 1 ||
      parsedAttempt > 500
    ) {
      return {
        ok: false,
        error: "تعداد اقدام باید عدد صحیح بین ۱ تا ۵۰۰ باشد.",
      };
    }
    if (parsedMade > parsedAttempt) {
      return {
        ok: false,
        error: "تعداد گل نمی‌تواند از تعداد کل شوت‌ها بیشتر باشد.",
      };
    }
    madeCount = parsedMade;
    attemptCount = parsedAttempt;
  }

  const isStandardProtocol =
    shotType === "layup" && variant === "mikan_60s"
      ? true
      : spec.standardCounts.includes(attemptCount);

  const requestedPhase = String(rawPhase ?? "").trim() as ShotPhase;
  const requestedOfficial = Boolean(rawIsOfficial);

  let isOfficial = false;
  let phase: ShotPhase = "practice";

  if (canRecordOfficial && requestedOfficial) {
    if (!VALID_PHASES.has(requestedPhase) || requestedPhase === "practice") {
      return {
        ok: false,
        error:
          "برای ثبت رکورد رسمی باید مرحله (پیش‌آزمون، میان‌ترم یا پس‌آزمون) مشخص شود.",
      };
    }
    isOfficial = true;
    phase = requestedPhase;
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
    shotType,
    variant,
    madeCount,
    attemptCount,
    isStandardProtocol,
    spotBreakdown,
    phase,
    isOfficial,
    recordDate,
    recordDateJalali: formatJalaliFull(recordDate),
  };
}

function pickBestRecord(
  rows: ShootingLogRow[],
  shotType: ShotType,
  variant: string
): { row: ShootingLogRow; isStandard: boolean } | null {
  if (rows.length === 0) return null;
  const isMikanTimed = shotType === "layup" && variant === "mikan_60s";
  if (isMikanTimed) {
    const best = rows.reduce((b, cur) => {
      if (cur.made_count !== b.made_count) {
        return cur.made_count > b.made_count ? cur : b;
      }
      if (cur.accuracy_pct !== b.accuracy_pct) {
        return cur.accuracy_pct > b.accuracy_pct ? cur : b;
      }
      return cur.record_date >= b.record_date ? cur : b;
    });
    return { row: best, isStandard: true };
  }

  const minAttempts = SHOT_SPECS[shotType].minPbAttempts;
  const eligible = rows.filter(
    (r) => r.is_standard_protocol || r.attempt_count >= minAttempts
  );
  const pool = eligible.length > 0 ? eligible : rows;
  const best = pool.reduce((b, cur) => {
    if (cur.accuracy_pct !== b.accuracy_pct) {
      return cur.accuracy_pct > b.accuracy_pct ? cur : b;
    }
    if (cur.attempt_count !== b.attempt_count) {
      return cur.attempt_count > b.attempt_count ? cur : b;
    }
    return cur.record_date >= b.record_date ? cur : b;
  });

  return { row: best, isStandard: eligible.length > 0 };
}

function buildSummaries(logs: ShootingLogRow[]) {
  const byKey = new Map<string, ShootingLogRow[]>();
  for (const row of logs) {
    const key = `${row.shot_type}::${row.variant}`;
    const arr = byKey.get(key) ?? [];
    arr.push(row);
    byKey.set(key, arr);
  }

  const formatPoint = (r: ShootingLogRow) => ({
    made_count: r.made_count,
    attempt_count: r.attempt_count,
    accuracy_pct: round1(r.accuracy_pct),
    record_date: r.record_date,
    record_date_jalali: r.record_date_jalali || formatJalaliFull(r.record_date),
    phase: r.phase,
    is_standard_protocol: r.is_standard_protocol,
  });

  const summaries: Array<{
    key: string;
    shot_type: ShotType;
    variant: string;
    official_count: number;
    practice_count: number;
    total_made: number;
    total_attempts: number;
    overall_accuracy_pct: number;
    recent_3_pct: number | null;
    recent_3_made_avg: number | null;
    official_baseline: ReturnType<typeof formatPoint> | null;
    official_midterm: ReturnType<typeof formatPoint> | null;
    official_final: ReturnType<typeof formatPoint> | null;
    official_latest: ReturnType<typeof formatPoint> | null;
    official_best: (ReturnType<typeof formatPoint> & { is_standard: boolean }) | null;
    practice_best: (ReturnType<typeof formatPoint> & { is_standard: boolean }) | null;
    growth_pp: number | null;
    growth_made: number | null;
    five_spot_zones: Array<{
      key: SpotKey;
      made: number;
      attempt: number;
      pct: number;
    }> | null;
    five_spot_zones_source: "official" | "all" | null;
  }> = [];

  for (const [key, rows] of byKey.entries()) {
    const shotType = rows[0].shot_type;
    const variant = rows[0].variant;
    const sortedAsc = [...rows].sort(
      (a, b) =>
        a.record_date.localeCompare(b.record_date) ||
        a.created_at.localeCompare(b.created_at)
    );
    const sortedDesc = [...sortedAsc].reverse();

    const officialAsc = sortedAsc.filter((r) => r.is_official);
    const officialDesc = sortedDesc.filter((r) => r.is_official);
    const practiceRows = sortedDesc.filter((r) => !r.is_official);

    const totalMade = rows.reduce((s, r) => s + r.made_count, 0);
    const totalAttempts = rows.reduce((s, r) => s + r.attempt_count, 0);
    const overallPct =
      totalAttempts > 0 ? round1((totalMade / totalAttempts) * 100) : 0;

    // میانگین وزنی ۳ ثبت اخیر (برای ثبات واقعی شوت)
    const recentPool = (officialDesc.length > 0 ? officialDesc : sortedDesc).slice(0, 3);
    const rMade = recentPool.reduce((s, r) => s + r.made_count, 0);
    const rAttempt = recentPool.reduce((s, r) => s + r.attempt_count, 0);
    const recent3Pct = rAttempt > 0 ? round1((rMade / rAttempt) * 100) : null;
    const recent3MadeAvg =
      recentPool.length > 0 ? round1(rMade / recentPool.length) : null;

    const pickPhaseLatest = (phase: ShotPhase) => {
      const found = officialDesc.find((r) => r.phase === phase);
      return found ? formatPoint(found) : null;
    };

    const baselineCandidate =
      officialAsc.find((r) => r.phase === "baseline") || officialAsc[0] || null;
    const latestOfficial = officialDesc[0] || null;

    const bestOff = pickBestRecord(officialDesc, shotType, variant);
    const bestPrac = pickBestRecord(practiceRows, shotType, variant);

    let growthPp: number | null = null;
    let growthMade: number | null = null;
    if (officialAsc.length >= 2 && baselineCandidate && latestOfficial) {
      growthPp = round1(
        latestOfficial.accuracy_pct - baselineCandidate.accuracy_pct
      );
      growthMade = latestOfficial.made_count - baselineCandidate.made_count;
    }

    // تجمیع دقت ۵ منطقه برای ۵ نقطه (اولویت با تست‌های رسمی)
    let fiveSpotZones: Array<{
      key: SpotKey;
      made: number;
      attempt: number;
      pct: number;
    }> | null = null;
    let fiveSpotSource: "official" | "all" | null = null;

    if (shotType === "five_spot") {
      const offWithSpots = officialDesc.filter((r) => r.spot_breakdown !== null);
      const spotPool =
        offWithSpots.length > 0
          ? offWithSpots
          : sortedDesc.filter((r) => r.spot_breakdown !== null);
      if (spotPool.length > 0) {
        fiveSpotSource = offWithSpots.length > 0 ? "official" : "all";
        fiveSpotZones = SPOT_KEYS.map((spotKey) => {
          const made = spotPool.reduce(
            (s, r) => s + Number(r.spot_breakdown?.[spotKey]?.made ?? 0),
            0
          );
          const attempt = spotPool.reduce(
            (s, r) => s + Number(r.spot_breakdown?.[spotKey]?.attempt ?? 0),
            0
          );
          return {
            key: spotKey,
            made,
            attempt,
            pct: attempt > 0 ? round1((made / attempt) * 100) : 0,
          };
        });
      }
    }

    summaries.push({
      key,
      shot_type: shotType,
      variant,
      official_count: officialAsc.length,
      practice_count: practiceRows.length,
      total_made: totalMade,
      total_attempts: totalAttempts,
      overall_accuracy_pct: overallPct,
      recent_3_pct: recent3Pct,
      recent_3_made_avg: recent3MadeAvg,
      official_baseline: baselineCandidate
        ? formatPoint(baselineCandidate)
        : null,
      official_midterm: pickPhaseLatest("midterm"),
      official_final: pickPhaseLatest("final"),
      official_latest: latestOfficial ? formatPoint(latestOfficial) : null,
      official_best: bestOff
        ? { ...formatPoint(bestOff.row), is_standard: bestOff.isStandard }
        : null,
      practice_best: bestPrac
        ? { ...formatPoint(bestPrac.row), is_standard: bestPrac.isStandard }
        : null,
      growth_pp: growthPp,
      growth_made: growthMade,
      five_spot_zones: fiveSpotZones,
      five_spot_zones_source: fiveSpotSource,
    });
  }

  return summaries;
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
    const shotTypeFilter = String(sp.get("shotType") ?? "").trim();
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
      .from("athlete_shooting_logs")
      .select(
        "id, athlete_id, term_id, class_id, shot_type, variant, made_count, attempt_count, accuracy_pct, is_standard_protocol, spot_breakdown, phase, is_official, record_date, record_date_jalali, note, recorded_by, created_at, updated_at"
      )
      .eq("athlete_id", athleteId)
      .order("record_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500);

    if (UUID_REGEX.test(termIdFilter)) {
      query = query.eq("term_id", termIdFilter);
    }
    if (shotTypeFilter && shotTypeFilter in SHOT_SPECS) {
      query = query.eq("shot_type", shotTypeFilter);
    }
    if (variantFilter) {
      query = query.eq("variant", variantFilter);
    }

    const [logsRes, activeContext] = await Promise.all([
      query,
      resolveActiveContext(supabaseAdmin, athleteId, termIdFilter),
    ]);

    if (logsRes.error) {
      return NextResponse.json(
        {
          error: `خطا در دریافت رکوردهای شوت (از اجرای اسکریپت SQL مطمئن شوید): ${logsRes.error.message}`,
        },
        { status: 500 }
      );
    }

    const logs: ShootingLogRow[] = (
      (logsRes.data ?? []) as Array<Record<string, unknown>>
    ).map((r) => ({
      id: String(r.id),
      athlete_id: String(r.athlete_id),
      term_id: r.term_id ? String(r.term_id) : null,
      class_id: r.class_id ? String(r.class_id) : null,
      shot_type: String(r.shot_type) as ShotType,
      variant: String(r.variant || "standard"),
      made_count: Number(r.made_count || 0),
      attempt_count: Number(r.attempt_count || 1),
      accuracy_pct: Number(r.accuracy_pct || 0),
      is_standard_protocol: Boolean(r.is_standard_protocol),
      spot_breakdown: r.spot_breakdown
        ? sanitizeSpotBreakdown(r.spot_breakdown)
        : null,
      phase: String(r.phase || "practice") as ShotPhase,
      is_official: Boolean(r.is_official),
      record_date: String(r.record_date),
      record_date_jalali: r.record_date_jalali
        ? String(r.record_date_jalali)
        : formatJalaliFull(String(r.record_date)),
      note: r.note ? String(r.note) : null,
      recorded_by: r.recorded_by ? String(r.recorded_by) : null,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    }));

    const recorderIds = Array.from(
      new Set(
        logs.map((l) => l.recorded_by).filter((id): id is string => Boolean(id))
      )
    );
    const recorderNames: Record<string, string> = {};
    if (recorderIds.length > 0) {
      const { data: profs } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name")
        .in("id", recorderIds);
      for (const p of (profs ?? []) as Array<{
        id: string;
        full_name: string | null;
      }>) {
        recorderNames[p.id] = p.full_name || "کاربر";
      }
    }

    const totalVolumeAllTypes = {
      made: logs.reduce((s, l) => s + l.made_count, 0),
      attempts: logs.reduce((s, l) => s + l.attempt_count, 0),
      sessions: logs.length,
    };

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
        logs,
        summaries: buildSummaries(logs),
        totalVolumeAllTypes,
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

    // ۱. ثبت رکورد جدید شوت
    if (action === "create") {
      const validated = validateAndNormalizePayload(
        body.shot_type,
        body.variant,
        body.made_count,
        body.attempt_count,
        body.spot_breakdown,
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
        .from("athlete_shooting_logs")
        .insert({
          athlete_id: athleteId,
          term_id: activeContext.termId,
          class_id: activeContext.classId,
          shot_type: validated.shotType,
          variant: validated.variant,
          made_count: validated.madeCount,
          attempt_count: validated.attemptCount,
          is_standard_protocol: validated.isStandardProtocol,
          spot_breakdown: validated.spotBreakdown,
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
        { ok: true, log: inserted },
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
        .from("athlete_shooting_logs")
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
        body.shot_type ?? existing.shot_type,
        body.variant ?? existing.variant,
        body.made_count ?? existing.made_count,
        body.attempt_count ?? existing.attempt_count,
        body.spot_breakdown !== undefined
          ? body.spot_breakdown
          : existing.spot_breakdown,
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
        .from("athlete_shooting_logs")
        .update({
          shot_type: validated.shotType,
          variant: validated.variant,
          made_count: validated.madeCount,
          attempt_count: validated.attemptCount,
          is_standard_protocol: validated.isStandardProtocol,
          spot_breakdown: validated.spotBreakdown,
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
        { ok: true, log: updated },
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
        .from("athlete_shooting_logs")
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
        .from("athlete_shooting_logs")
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
