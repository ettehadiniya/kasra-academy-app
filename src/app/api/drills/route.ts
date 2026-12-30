import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STAFF_ROLES = new Set(["admin", "manager", "coach", "instructor"]);
const VALID_CATEGORIES = new Set([
  "core",
  "lower_body",
  "upper_body",
  "balance_agility",
  "general",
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

function shiftDateString(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

// شنبه=0 ... جمعه=6
function getIranDayIndex(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return (dt.getUTCDay() + 1) % 7;
}

function getIranWeekStart(ymd: string): string {
  return shiftDateString(ymd, -getIranDayIndex(ymd));
}

function normalizeDueDate(raw: unknown): string | null {
  const val = String(raw ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : null;
}

function sanitizeVideoUrl(raw: unknown): string | null {
  const val = String(raw ?? "").trim();
  if (!val) return null;
  if (/^https?:\/\//i.test(val)) return val;
  return null;
}

function parseScheduledDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [0, 2, 4];
  const valid = Array.from(
    new Set(
      raw
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
    )
  ).sort((a, b) => a - b);
  return valid.length > 0 ? valid : [0, 2, 4];
}

async function resolveTermId(
  supabaseAdmin: ServiceClient,
  requested: string
): Promise<string | null> {
  if (UUID_REGEX.test(requested)) return requested;
  const { data } = await supabaseAdmin
    .from("terms")
    .select("id")
    .eq("status", "active")
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.id && UUID_REGEX.test(data.id) ? data.id : null;
}

interface StaffContext {
  allowed: boolean;
  isAdmin: boolean;
  role: string;
  termId: string | null;
  classes: Array<{
    id: string;
    class_code: string;
    title: string;
    level_id: number | null;
  }>;
  allowedClassIds: Set<string>;
}

async function getStaffContext(
  supabaseAdmin: ServiceClient,
  actorProfileId: string,
  requestedTermId = ""
): Promise<StaffContext> {
  if (!UUID_REGEX.test(actorProfileId)) {
    return {
      allowed: false,
      isAdmin: false,
      role: "",
      termId: null,
      classes: [],
      allowedClassIds: new Set(),
    };
  }

  const { data: actor, error: actorErr } = await supabaseAdmin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();

  if (actorErr || !actor || actor.is_active === false) {
    return {
      allowed: false,
      isAdmin: false,
      role: "",
      termId: null,
      classes: [],
      allowedClassIds: new Set(),
    };
  }

  const role = String(actor.role || "").toLowerCase();
  if (!STAFF_ROLES.has(role)) {
    return {
      allowed: false,
      isAdmin: false,
      role,
      termId: null,
      classes: [],
      allowedClassIds: new Set(),
    };
  }

  const isAdmin = role === "admin" || role === "manager";
  const termId = await resolveTermId(supabaseAdmin, requestedTermId);

  let clsQuery = supabaseAdmin
    .from("classes")
    .select("id, class_code, title, level_id");

  if (termId) {
    clsQuery = clsQuery.eq("term_id", termId);
  }
  if (!isAdmin) {
    clsQuery = clsQuery.or(
      `coach_id.eq.${actorProfileId},assistant_coach_id.eq.${actorProfileId}`
    );
  }

  const { data: classRows } = await clsQuery;
  const classes = (
    (classRows ?? []) as Array<{
      id: string;
      class_code: string;
      title: string;
      level_id: number | null;
    }>
  ).sort((a, b) =>
    String(a.class_code || "").localeCompare(String(b.class_code || ""), "fa", {
      numeric: true,
    })
  );

  return {
    allowed: true,
    isAdmin,
    role,
    termId,
    classes,
    allowedClassIds: new Set(classes.map((c) => c.id)),
  };
}

interface HomeDrillRow {
  id: string;
  class_id: string | null;
  coach_id: string | null;
  title: string;
  instructions: string | null;
  video_url: string | null;
  xp_reward: number;
  category: string | null;
  difficulty_level: number | null;
  target_prescription: string | null;
  target_days_per_week: number | null;
  scheduled_days: number[] | null;
  is_template: boolean | null;
  created_at: string | null;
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
    const requestedTermId = String(sp.get("termId") ?? "").trim();

    const ctx = await getStaffContext(
      supabaseAdmin,
      actorProfileId,
      requestedTermId
    );
    if (!ctx.allowed) {
      return NextResponse.json(
        { error: "دسترسی غیرمجاز برای مدیریت تمرینات خانگی." },
        { status: 403 }
      );
    }

    const todayDate = getTehranDateString();
    const currentWeekStart = getIranWeekStart(todayDate);
    const currentWeekStartIso = `${currentWeekStart}T00:00:00+03:30`;
    const allowedClassIdList = Array.from(ctx.allowedClassIds);

    const [drillsRes, xpSettingsRes, asgRes, enrRes] = await Promise.all([
      supabaseAdmin
        .from("home_drills")
        .select(
          "id, class_id, coach_id, title, instructions, video_url, xp_reward, category, difficulty_level, target_prescription, target_days_per_week, scheduled_days, is_template, created_at"
        )
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("is_template", { ascending: false })
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("homework_xp_settings")
        .select("weekly_xp_cap")
        .eq("id", 1)
        .maybeSingle(),
      allowedClassIdList.length > 0
        ? supabaseAdmin
            .from("home_drill_assignments")
            .select("id, class_id, drill_id, target_reps, due_date, is_active")
            .in("class_id", allowedClassIdList)
        : Promise.resolve({
            data: [] as Array<{
              id: string;
              class_id: string;
              drill_id: string;
              target_reps: number | null;
              due_date: string | null;
              is_active: boolean;
            }>,
            error: null,
          }),
      allowedClassIdList.length > 0
        ? supabaseAdmin
            .from("enrollments")
            .select("athlete_id, class_id")
            .in("class_id", allowedClassIdList)
            .eq("enrollment_status", "active")
        : Promise.resolve({
            data: [] as Array<{ athlete_id: string; class_id: string }>,
            error: null,
          }),
    ]);

    if (drillsRes.error) {
      return NextResponse.json(
        {
          error: `خطا در دریافت تمرین‌ها (از اجرای اسکریپت SQL ارتقا مطمئن شوید): ${drillsRes.error.message}`,
        },
        { status: 500 }
      );
    }

    const drills = (drillsRes.data ?? []) as HomeDrillRow[];
    const activeDrillById = new Map(drills.map((d) => [d.id, d]));

    const allAssignments = (asgRes.data ?? []) as Array<{
      id: string;
      class_id: string;
      drill_id: string;
      target_reps: number | null;
      due_date: string | null;
      is_active: boolean;
    }>;

    // ساخت لیست مؤثر تمرین‌های فعال هر کلاس (هماهنگ با athlete/route.ts)
    const activeDrillIdsByClass = new Map<string, Set<string>>();
    const inactiveDrillIdsByClass = new Map<string, Set<string>>();
    const classAssignments: Array<{
      id: string;
      class_id: string;
      drill_id: string;
      target_reps: number | null;
      due_date: string | null;
      source: "assignment" | "class_direct";
    }> = [];

    for (const a of allAssignments) {
      if (a.is_active) {
        if (!activeDrillById.has(a.drill_id)) continue;
        if (!activeDrillIdsByClass.has(a.class_id)) {
          activeDrillIdsByClass.set(a.class_id, new Set());
        }
        activeDrillIdsByClass.get(a.class_id)!.add(a.drill_id);
        classAssignments.push({
          id: a.id,
          class_id: a.class_id,
          drill_id: a.drill_id,
          target_reps: a.target_reps,
          due_date: a.due_date,
          source: "assignment",
        });
      } else {
        if (!inactiveDrillIdsByClass.has(a.class_id)) {
          inactiveDrillIdsByClass.set(a.class_id, new Set());
        }
        inactiveDrillIdsByClass.get(a.class_id)!.add(a.drill_id);
      }
    }

    for (const d of drills) {
      if (d.is_template || !d.class_id || !ctx.allowedClassIds.has(d.class_id)) {
        continue;
      }
      const activeSet = activeDrillIdsByClass.get(d.class_id);
      const inactiveSet = inactiveDrillIdsByClass.get(d.class_id);
      if (activeSet?.has(d.id) || inactiveSet?.has(d.id)) continue;

      if (!activeDrillIdsByClass.has(d.class_id)) {
        activeDrillIdsByClass.set(d.class_id, new Set());
      }
      activeDrillIdsByClass.get(d.class_id)!.add(d.id);
      classAssignments.push({
        id: `cls-${d.id}`,
        class_id: d.class_id,
        drill_id: d.id,
        target_reps: null,
        due_date: null,
        source: "class_direct",
      });
    }

    // نگاشت ورزشکاران فعال کلاس‌ها
    const enrollments = (enrRes.data ?? []) as Array<{
      athlete_id: string;
      class_id: string;
    }>;
    const athletesByClass = new Map<string, Set<string>>();
    const classCodesByAthlete = new Map<string, Set<string>>();
    const classCodeById = new Map(ctx.classes.map((c) => [c.id, c.class_code]));
    const allowedAthleteIds = new Set<string>();

    for (const e of enrollments) {
      if (!e.athlete_id || !e.class_id) continue;
      allowedAthleteIds.add(e.athlete_id);
      if (!athletesByClass.has(e.class_id)) {
        athletesByClass.set(e.class_id, new Set());
      }
      athletesByClass.get(e.class_id)!.add(e.athlete_id);

      const code = classCodeById.get(e.class_id);
      if (code) {
        if (!classCodesByAthlete.has(e.athlete_id)) {
          classCodesByAthlete.set(e.athlete_id, new Set());
        }
        classCodesByAthlete.get(e.athlete_id)!.add(code);
      }
    }

    const athleteIdList = Array.from(allowedAthleteIds);

    let pendingQuery = supabaseAdmin
      .from("athlete_drill_submissions")
      .select("id, athlete_id, drill_id, status, athlete_note, completed_at")
      .eq("status", "completed_by_athlete")
      .order("completed_at", { ascending: true })
      .limit(200);

    if (!ctx.isAdmin) {
      if (athleteIdList.length === 0) {
        pendingQuery = pendingQuery.eq("id", "00000000-0000-0000-0000-000000000000");
      } else {
        pendingQuery = pendingQuery.in("athlete_id", athleteIdList);
      }
    }

    const [pendingRes, dailyLogsRes, approvedWeekRes] = await Promise.all([
      pendingQuery,
      athleteIdList.length > 0
        ? supabaseAdmin
            .from("home_drill_daily_logs")
            .select("drill_id, athlete_id, parent_verified")
            .in("athlete_id", athleteIdList)
            .eq("week_start_date", currentWeekStart)
            .eq("completed", true)
        : Promise.resolve({
            data: [] as Array<{
              drill_id: string;
              athlete_id: string;
              parent_verified: boolean;
            }>,
            error: null,
          }),
      athleteIdList.length > 0
        ? supabaseAdmin
            .from("athlete_drill_submissions")
            .select("athlete_id, drill_id, approved_at")
            .in("athlete_id", athleteIdList)
            .eq("status", "approved_by_coach")
            .gte("approved_at", currentWeekStartIso)
        : Promise.resolve({
            data: [] as Array<{
              athlete_id: string;
              drill_id: string;
              approved_at: string | null;
            }>,
            error: null,
          }),
    ]);

    const pendingRaw = (pendingRes.data ?? []) as Array<{
      id: string;
      athlete_id: string;
      drill_id: string;
      status: string;
      athlete_note: string | null;
      completed_at: string | null;
    }>;

    // گردآوری نام همه ورزشکاران
    const allProfileIds = Array.from(
      new Set([...athleteIdList, ...pendingRaw.map((p) => p.athlete_id)])
    );
    const athleteNames: Record<string, string> = {};
    if (allProfileIds.length > 0) {
      const { data: profs } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name")
        .in("id", allProfileIds);
      for (const p of (profs ?? []) as Array<{
        id: string;
        full_name: string | null;
      }>) {
        athleteNames[p.id] = p.full_name || "ورزشکار";
      }
    }

    // نگاشت تیک‌های روزانه هفته جاری
    const logsByAthleteDrill = new Map<
      string,
      { count: number; verified: number }
    >();
    const logsData = (
      !dailyLogsRes.error && Array.isArray(dailyLogsRes.data)
        ? dailyLogsRes.data
        : []
    ) as Array<{
      drill_id: string;
      athlete_id: string;
      parent_verified: boolean;
    }>;

    for (const l of logsData) {
      const key = `${l.athlete_id}:${l.drill_id}`;
      const cur = logsByAthleteDrill.get(key) ?? { count: 0, verified: 0 };
      cur.count += 1;
      if (l.parent_verified) cur.verified += 1;
      logsByAthleteDrill.set(key, cur);
    }

    const approvedWeekByAthlete = new Map<string, number>();
    for (const row of (approvedWeekRes.data ?? []) as Array<{
      athlete_id: string;
    }>) {
      approvedWeekByAthlete.set(
        row.athlete_id,
        (approvedWeekByAthlete.get(row.athlete_id) ?? 0) + 1
      );
    }

    // غنی‌سازی ارسال‌های در انتظار بررسی
    const pendingSubmissions = pendingRaw.map((sub) => {
      const d = activeDrillById.get(sub.drill_id);
      const logInfo = logsByAthleteDrill.get(
        `${sub.athlete_id}:${sub.drill_id}`
      ) ?? { count: 0, verified: 0 };
      return {
        ...sub,
        athlete_name: athleteNames[sub.athlete_id] || "ورزشکار",
        class_codes: Array.from(classCodesByAthlete.get(sub.athlete_id) ?? []),
        logged_days_this_week: logInfo.count,
        parent_verified_days: logInfo.verified,
        target_days_per_week: Math.min(
          7,
          Math.max(1, Number(d?.target_days_per_week || 3))
        ),
      };
    });

    // گزارش نموداری پایبندی تمرینات خانگی به تفکیک کلاس
    const classCompliance: Record<
      string,
      {
        class_id: string;
        class_code: string;
        active_athletes: number;
        active_participants: number;
        target_days_per_athlete: number;
        avg_pct: number;
        athletes: Array<{
          athlete_id: string;
          full_name: string;
          logged_days: number;
          target_days: number;
          approved_this_week: number;
          pct: number;
        }>;
      }
    > = {};

    for (const cls of ctx.classes) {
      const activeDrillIds = Array.from(
        activeDrillIdsByClass.get(cls.id) ?? []
      );
      const classDrills = activeDrillIds
        .map((id) => activeDrillById.get(id))
        .filter((d): d is HomeDrillRow => Boolean(d));
      const targetPerAthlete = classDrills.reduce(
        (sum, d) => sum + Math.min(7, Math.max(1, Number(d.target_days_per_week || 3))),
        0
      );

      const athleteIds = Array.from(athletesByClass.get(cls.id) ?? []);
      const athleteRows = athleteIds
        .map((aid) => {
          let logged = 0;
          for (const d of classDrills) {
            const targetD = Math.min(
              7,
              Math.max(1, Number(d.target_days_per_week || 3))
            );
            const rawCount =
              logsByAthleteDrill.get(`${aid}:${d.id}`)?.count ?? 0;
            logged += Math.min(targetD, rawCount);
          }
          const approvedThisWeek = approvedWeekByAthlete.get(aid) ?? 0;
          const pct =
            targetPerAthlete > 0
              ? Math.min(100, Math.round((logged / targetPerAthlete) * 100))
              : approvedThisWeek > 0
              ? 100
              : 0;
          return {
            athlete_id: aid,
            full_name: athleteNames[aid] || "ورزشکار",
            logged_days: logged,
            target_days: targetPerAthlete,
            approved_this_week: approvedThisWeek,
            pct,
          };
        })
        .sort(
          (a, b) =>
            b.pct - a.pct ||
            b.logged_days - a.logged_days ||
            a.full_name.localeCompare(b.full_name, "fa")
        );

      const activeParticipants = athleteRows.filter(
        (a) => a.logged_days > 0 || a.approved_this_week > 0
      ).length;
      const avgPct =
        athleteRows.length > 0
          ? Math.round(
              athleteRows.reduce((s, a) => s + a.pct, 0) / athleteRows.length
            )
          : 0;

      classCompliance[cls.class_code] = {
        class_id: cls.id,
        class_code: cls.class_code,
        active_athletes: athleteRows.length,
        active_participants: activeParticipants,
        target_days_per_athlete: targetPerAthlete,
        avg_pct: avgPct,
        athletes: athleteRows,
      };
    }

    const weeklyXpCap =
      !xpSettingsRes.error &&
      typeof xpSettingsRes.data?.weekly_xp_cap === "number"
        ? Math.max(0, Number(xpSettingsRes.data.weekly_xp_cap))
        : 200;

    return NextResponse.json(
      {
        ok: true,
        term_id: ctx.termId,
        weekly_xp_cap: weeklyXpCap,
        today: {
          tehranDate: todayDate,
          dayIndex: getIranDayIndex(todayDate),
          weekStartDate: currentWeekStart,
        },
        classes: ctx.classes,
        drills,
        classAssignments,
        pendingSubmissions,
        athleteNames,
        classCompliance,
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
    const action = String(body.action ?? "").trim();
    const requestedTermId = String(body.term_id ?? "").trim();

    const ctx = await getStaffContext(
      supabaseAdmin,
      actorProfileId,
      requestedTermId
    );
    if (!ctx.allowed) {
      return NextResponse.json(
        { error: "فقط مدیر و مربی مجاز به انجام این عملیات هستند." },
        { status: 403 }
      );
    }

    // ۱. ایجاد تمرین جدید (با ویژگی‌های آمادگی جسمانی بدون وزنه) و تخصیص اختیاری به کلاس
    if (action === "create_drill") {
      const title = String(body.title ?? "").trim();
      if (!title) {
        return NextResponse.json(
          { error: "عنوان تمرین الزامی است." },
          { status: 400 }
        );
      }

      const rawXp = Math.round(Number(body.xp_reward ?? 25));
      const xpReward = Number.isFinite(rawXp)
        ? Math.min(50, Math.max(0, rawXp))
        : 25;
      const rawCat = String(body.category ?? "general").trim();
      const category = VALID_CATEGORIES.has(rawCat) ? rawCat : "general";
      const diff = Math.min(
        3,
        Math.max(1, Math.round(Number(body.difficulty_level ?? 1) || 1))
      );
      const scheduledDays = parseScheduledDays(body.scheduled_days);
      const targetDays = Math.min(
        7,
        Math.max(
          1,
          Math.round(
            Number(body.target_days_per_week ?? scheduledDays.length) || 3
          )
        )
      );
      const classIdRaw = String(body.class_id ?? "").trim();
      const validClassId =
        UUID_REGEX.test(classIdRaw) && ctx.allowedClassIds.has(classIdRaw)
          ? classIdRaw
          : null;
      const dueDate = normalizeDueDate(body.due_date);
      const isTemplate = Boolean(body.is_template) && !validClassId;

      const { data: insertedDrill, error: insErr } = await supabaseAdmin
        .from("home_drills")
        .insert({
          class_id: validClassId,
          coach_id: actorProfileId,
          title,
          instructions: String(body.instructions ?? "").trim() || null,
          video_url: sanitizeVideoUrl(body.video_url),
          xp_reward: xpReward,
          category,
          difficulty_level: diff,
          target_prescription:
            String(body.target_prescription ?? "").trim() || null,
          target_days_per_week: targetDays,
          scheduled_days: scheduledDays,
          due_date: dueDate,
          is_template: isTemplate,
          is_active: true,
        })
        .select("*")
        .single();

      if (insErr) {
        if (insErr.code === "23514" && xpReward > 30) {
          return NextResponse.json(
            {
              error:
                "سقف فعلی امتیاز هر تمرین در دیتابیس ۳۰ XP است. برای ثبت تمرین بالای ۳۰ XP، ابتدا کوئری افزایش قید chk_home_drills_xp_reward_range به ۵۰ را اجرا کنید یا عدد XP را حداکثر ۳۰ وارد نمایید.",
            },
            { status: 400 }
          );
        }
        return NextResponse.json({ error: insErr.message }, { status: 500 });
      }

      let assigned = false;
      if (validClassId && ctx.termId && insertedDrill?.id) {
        const targetReps = Math.max(
          1,
          Math.min(1000, Math.round(Number(body.target_reps ?? 25) || 25))
        );
        const { error: asgErr } = await supabaseAdmin
          .from("home_drill_assignments")
          .upsert(
            {
              term_id: ctx.termId,
              class_id: validClassId,
              drill_id: insertedDrill.id,
              coach_id: actorProfileId,
              target_reps: targetReps,
              due_date: dueDate,
              is_active: true,
            },
            { onConflict: "term_id,class_id,drill_id" }
          );
        if (!asgErr) assigned = true;
      }

      return NextResponse.json(
        { ok: true, drill: insertedDrill, assigned },
        { status: 201, headers: { "Cache-Control": "no-store" } }
      );
    }

    // ۲. تخصیص تمرین از بانک به یک کلاس
    if (action === "assign") {
      const classId = String(body.class_id ?? "").trim();
      const drillId = String(body.drill_id ?? "").trim();
      if (!UUID_REGEX.test(classId) || !UUID_REGEX.test(drillId)) {
        return NextResponse.json(
          { error: "شناسه کلاس یا تمرین نامعتبر است." },
          { status: 400 }
        );
      }
      if (!ctx.allowedClassIds.has(classId)) {
        return NextResponse.json(
          { error: "شما مجاز به تخصیص تمرین به این کلاس نیستید." },
          { status: 403 }
        );
      }
      if (!ctx.termId) {
        return NextResponse.json(
          { error: "ترم فعال یافت نشد." },
          { status: 400 }
        );
      }

      const { data: drill } = await supabaseAdmin
        .from("home_drills")
        .select("id, is_active, deleted_at")
        .eq("id", drillId)
        .maybeSingle();

      if (!drill || !drill.is_active || drill.deleted_at) {
        return NextResponse.json(
          { error: "این تمرین فعال نیست یا حذف شده است." },
          { status: 404 }
        );
      }

      const targetReps = Math.max(
        1,
        Math.min(1000, Math.round(Number(body.target_reps ?? 25) || 25))
      );
      const dueDate = normalizeDueDate(body.due_date);

      const { error } = await supabaseAdmin
        .from("home_drill_assignments")
        .upsert(
          {
            term_id: ctx.termId,
            class_id: classId,
            drill_id: drillId,
            coach_id: actorProfileId,
            target_reps: targetReps,
            due_date: dueDate,
            is_active: true,
          },
          { onConflict: "term_id,class_id,drill_id" }
        );

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    // ۳. حذف / غیرفعال‌سازی تمرین فقط از یک کلاس (بدون پاک شدن تاریخچه و XP قبلی)
    if (action === "unassign_class_drill") {
      const classId = String(body.class_id ?? "").trim();
      const drillId = String(body.drill_id ?? "").trim();
      if (!UUID_REGEX.test(classId) || !UUID_REGEX.test(drillId)) {
        return NextResponse.json(
          { error: "شناسه کلاس یا تمرین نامعتبر است." },
          { status: 400 }
        );
      }
      if (!ctx.allowedClassIds.has(classId)) {
        return NextResponse.json(
          { error: "شما مجاز به ویرایش تمرین‌های این کلاس نیستید." },
          { status: 403 }
        );
      }

      // غیرفعال‌سازی همه رکوردهای تخصیص این کلاس/تمرین (یا ثبت رکورد غیرفعال برای تمرینات قدیمی class_direct)
      const { data: existingRows } = await supabaseAdmin
        .from("home_drill_assignments")
        .select("id")
        .eq("class_id", classId)
        .eq("drill_id", drillId);

      if (existingRows && existingRows.length > 0) {
        const { error } = await supabaseAdmin
          .from("home_drill_assignments")
          .update({ is_active: false })
          .eq("class_id", classId)
          .eq("drill_id", drillId);
        if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
        }
      } else if (ctx.termId) {
        const { error } = await supabaseAdmin
          .from("home_drill_assignments")
          .upsert(
            {
              term_id: ctx.termId,
              class_id: classId,
              drill_id: drillId,
              coach_id: actorProfileId,
              is_active: false,
            },
            { onConflict: "term_id,class_id,drill_id" }
          );
        if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
        }
      }

      return NextResponse.json({ ok: true });
    }

    // ۴. حذف نرم تمرین از کل لیست (تاریخچه و XP قبلی حفظ می‌شود)
    if (action === "delete_drill") {
      const drillId = String(body.drill_id ?? "").trim();
      if (!UUID_REGEX.test(drillId)) {
        return NextResponse.json(
          { error: "شناسه تمرین نامعتبر است." },
          { status: 400 }
        );
      }

      const { data: drill } = await supabaseAdmin
        .from("home_drills")
        .select("id, class_id, coach_id, is_template")
        .eq("id", drillId)
        .maybeSingle();

      if (!drill) {
        return NextResponse.json(
          { error: "تمرین مورد نظر یافت نشد." },
          { status: 404 }
        );
      }

      const coachOwnsDrill =
        drill.coach_id === actorProfileId ||
        (drill.class_id && ctx.allowedClassIds.has(drill.class_id));
      if (!ctx.isAdmin && (drill.is_template || !coachOwnsDrill)) {
        return NextResponse.json(
          { error: "فقط سازنده تمرین یا مدیر مجاز به حذف آن از بانک است." },
          { status: 403 }
        );
      }

      const nowIso = new Date().toISOString();
      const [drillUpd, clsAsgUpd, athAsgUpd] = await Promise.all([
        supabaseAdmin
          .from("home_drills")
          .update({ is_active: false, deleted_at: nowIso })
          .eq("id", drillId),
        supabaseAdmin
          .from("home_drill_assignments")
          .update({ is_active: false })
          .eq("drill_id", drillId),
        supabaseAdmin
          .from("home_drill_athlete_assignments")
          .update({ is_active: false })
          .eq("drill_id", drillId),
      ]);

      const err = drillUpd.error || clsAsgUpd.error || athAsgUpd.error;
      if (err) {
        return NextResponse.json({ error: err.message }, { status: 500 });
      }

      return NextResponse.json({ ok: true });
    }

    // ۵. بررسی و تأیید/برگشت تکی ارسال ورزشکار
    if (action === "review") {
      const id = String(body.id ?? "").trim();
      const status =
        body.status === "approved_by_coach" ? "approved_by_coach" : "assigned";
      if (!UUID_REGEX.test(id)) {
        return NextResponse.json(
          { error: "شناسه ارسال نامعتبر است." },
          { status: 400 }
        );
      }

      const { data: sub } = await supabaseAdmin
        .from("athlete_drill_submissions")
        .select("id, athlete_id")
        .eq("id", id)
        .maybeSingle();

      if (!sub) {
        return NextResponse.json(
          { error: "رکورد ارسال یافت نشد." },
          { status: 404 }
        );
      }

      if (!ctx.isAdmin) {
        const allowedClasses = Array.from(ctx.allowedClassIds);
        const { data: enr } =
          allowedClasses.length > 0
            ? await supabaseAdmin
                .from("enrollments")
                .select("athlete_id")
                .eq("athlete_id", sub.athlete_id)
                .in("class_id", allowedClasses)
                .eq("enrollment_status", "active")
                .limit(1)
                .maybeSingle()
            : { data: null };
        if (!enr) {
          return NextResponse.json(
            { error: "این ورزشکار در کلاس‌های شما نیست." },
            { status: 403 }
          );
        }
      }

      const { error: updErr } = await supabaseAdmin
        .from("athlete_drill_submissions")
        .update({
          status,
          approved_at:
            status === "approved_by_coach" ? new Date().toISOString() : null,
        })
        .eq("id", id);

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }

      let awardedXp = 0;
      if (status === "approved_by_coach") {
        const { data: ledgerRow } = await supabaseAdmin
          .from("xp_ledger")
          .select("points")
          .eq("source_type", "homework")
          .eq("reference_id", id)
          .maybeSingle();
        awardedXp = Math.max(0, Number(ledgerRow?.points || 0));
      }

      return NextResponse.json({ ok: true, status, awarded_xp: awardedXp });
    }

    // ۶. تأیید گروهی ارسال‌های یک کلاس (به‌صورت ترتیبی برای رعایت دقیق سقف ۲۰۰ XP هفتگی)
    if (action === "bulk_review") {
      const rawIds = Array.isArray(body.ids) ? body.ids : [];
      const ids = Array.from(
        new Set(rawIds.map((x) => String(x ?? "").trim()).filter((x) => UUID_REGEX.test(x)))
      ).slice(0, 100);

      if (ids.length === 0) {
        return NextResponse.json(
          { error: "ارسالی برای تأیید گروهی انتخاب نشده است." },
          { status: 400 }
        );
      }

      const allowedAthleteIds = new Set<string>();
      if (!ctx.isAdmin && ctx.allowedClassIds.size > 0) {
        const { data: roster } = await supabaseAdmin
          .from("enrollments")
          .select("athlete_id")
          .in("class_id", Array.from(ctx.allowedClassIds))
          .eq("enrollment_status", "active");
        for (const r of (roster ?? []) as Array<{ athlete_id: string }>) {
          allowedAthleteIds.add(r.athlete_id);
        }
      }

      const { data: targetSubs } = await supabaseAdmin
        .from("athlete_drill_submissions")
        .select("id, athlete_id")
        .in("id", ids)
        .eq("status", "completed_by_athlete");

      const nowIso = new Date().toISOString();
      const approvedIds: string[] = [];
      let totalAwardedXp = 0;

      for (const sub of (targetSubs ?? []) as Array<{
        id: string;
        athlete_id: string;
      }>) {
        if (!ctx.isAdmin && !allowedAthleteIds.has(sub.athlete_id)) continue;

        const { error: updErr } = await supabaseAdmin
          .from("athlete_drill_submissions")
          .update({ status: "approved_by_coach", approved_at: nowIso })
          .eq("id", sub.id);

        if (!updErr) {
          approvedIds.push(sub.id);
          const { data: ledgerRow } = await supabaseAdmin
            .from("xp_ledger")
            .select("points")
            .eq("source_type", "homework")
            .eq("reference_id", sub.id)
            .maybeSingle();
          totalAwardedXp += Math.max(0, Number(ledgerRow?.points || 0));
        }
      }

      return NextResponse.json({
        ok: true,
        approved_ids: approvedIds,
        approved_count: approvedIds.length,
        total_awarded_xp: totalAwardedXp,
      });
    }

    return NextResponse.json({ error: "عملیات نامعتبر است." }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
