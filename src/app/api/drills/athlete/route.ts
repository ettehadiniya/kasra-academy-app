import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

interface AccessResult {
  allowed: boolean;
  role: string;
  canVerify: boolean;
}

async function getActorAccess(
  supabaseAdmin: ServiceClient,
  actorProfileId: string,
  athleteId: string
): Promise<AccessResult> {
  if (!UUID_REGEX.test(actorProfileId) || !UUID_REGEX.test(athleteId)) {
    return { allowed: false, role: "", canVerify: false };
  }

  const [actorRes, athleteRes] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle(),
    supabaseAdmin
      .from("profiles")
      .select("id, parent_id")
      .eq("id", athleteId)
      .maybeSingle(),
  ]);

  if (!actorRes.data || actorRes.data.is_active === false) {
    return { allowed: false, role: "", canVerify: false };
  }

  const role = String(actorRes.data.role || "").toLowerCase();
  const isStaff =
    role === "admin" ||
    role === "manager" ||
    role === "coach" ||
    role === "instructor";
  const isOwnerParent =
    role === "parent" && athleteRes.data?.parent_id === actorProfileId;

  if (isStaff || isOwnerParent) {
    return { allowed: true, role, canVerify: true };
  }
  if (actorProfileId === athleteId) {
    return { allowed: true, role: role || "athlete", canVerify: false };
  }
  return { allowed: false, role: "", canVerify: false };
}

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

// شنبه=0، یکشنبه=1، دوشنبه=2، سه‌شنبه=3، چهارشنبه=4، پنج‌شنبه=5، جمعه=6
function getIranDayIndex(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return (dt.getUTCDay() + 1) % 7;
}

function getIranWeekStart(ymd: string): string {
  return shiftDateString(ymd, -getIranDayIndex(ymd));
}

function formatJalaliShort(ymd: string): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(`${ymd}T12:00:00Z`));
  } catch {
    return ymd.slice(5);
  }
}

interface HomeDrillRow {
  id: string;
  class_id: string | null;
  title: string;
  instructions: string | null;
  video_url: string | null;
  xp_reward: number;
  day_of_week: string | null;
  due_date_jalali: string | null;
  is_active: boolean | null;
  category: string | null;
  difficulty_level: number | null;
  target_prescription: string | null;
  target_days_per_week: number | null;
  scheduled_days: number[] | null;
  is_template: boolean | null;
  deleted_at: string | null;
  created_at: string | null;
}

interface SubmissionRow {
  id: string;
  drill_id: string;
  status: string;
  athlete_note: string | null;
  completed_at: string | null;
  approved_at: string | null;
}

interface DailyLogRow {
  drill_id: string;
  week_start_date: string;
  log_date: string;
  day_index: number;
  completed: boolean;
  parent_verified: boolean;
  parent_verified_at: string | null;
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

    const access = await getActorAccess(
      supabaseAdmin,
      actorProfileId,
      athleteId
    );
    if (!access.allowed) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const todayDate = getTehranDateString();
    const yesterdayDate = shiftDateString(todayDate, -1);
    const currentWeekStart = getIranWeekStart(todayDate);
    const weekStarts = [
      shiftDateString(currentWeekStart, -21),
      shiftDateString(currentWeekStart, -14),
      shiftDateString(currentWeekStart, -7),
      currentWeekStart,
    ];
    const oldestWeekStart = weekStarts[0];

    // ایران فاقد تغییر ساعت تابستانی است (UTC+03:30 ثابت)
    const currentWeekStartIso = `${currentWeekStart}T00:00:00+03:30`;
    const currentWeekEndIso = `${shiftDateString(currentWeekStart, 7)}T00:00:00+03:30`;

    const [
      enrRes,
      drillsRes,
      subRes,
      athleteAsgRes,
      dailyLogsRes,
      xpLedgerRes,
      xpSettingsRes,
    ] = await Promise.all([
      supabaseAdmin
        .from("enrollments")
        .select("class_id")
        .eq("athlete_id", athleteId)
        .eq("enrollment_status", "active"),
      supabaseAdmin
        .from("home_drills")
        .select(
          "id, class_id, title, instructions, video_url, xp_reward, day_of_week, due_date_jalali, is_active, category, difficulty_level, target_prescription, target_days_per_week, scheduled_days, is_template, deleted_at, created_at"
        )
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("athlete_drill_submissions")
        .select("id, drill_id, status, athlete_note, completed_at, approved_at")
        .eq("athlete_id", athleteId),
      supabaseAdmin
        .from("home_drill_athlete_assignments")
        .select("id, drill_id, target_reps, due_date, is_active")
        .eq("athlete_id", athleteId)
        .eq("is_active", true)
        .order("due_date", { ascending: true }),
      supabaseAdmin
        .from("home_drill_daily_logs")
        .select(
          "drill_id, week_start_date, log_date, day_index, completed, parent_verified, parent_verified_at"
        )
        .eq("athlete_id", athleteId)
        .eq("completed", true)
        .gte("week_start_date", oldestWeekStart),
      supabaseAdmin
        .from("xp_ledger")
        .select("points")
        .eq("athlete_id", athleteId)
        .eq("source_type", "homework")
        .gte("created_at", currentWeekStartIso)
        .lt("created_at", currentWeekEndIso),
      supabaseAdmin
        .from("homework_xp_settings")
        .select("weekly_xp_cap")
        .eq("id", 1)
        .maybeSingle(),
    ]);

    if (drillsRes.error) {
      return NextResponse.json(
        {
          error: `خطا در خواندن تمرینات خانگی (مطمئن شوید اسکریپت SQL ارتقا اجرا شده است): ${drillsRes.error.message}`,
        },
        { status: 500 }
      );
    }

    const classIds = Array.from(
      new Set(
        ((enrRes.data ?? []) as Array<{ class_id: string | null }>)
          .map((e) => e.class_id)
          .filter((id): id is string => Boolean(id))
      )
    );
    const classIdSet = new Set(classIds);

    // دریافت هم تمرینات فعال و هم غیرفعال کلاس تا تمرین‌های حذف‌شده از کلاس دوباره نمایش داده نشوند
    const classAsgRes =
      classIds.length > 0
        ? await supabaseAdmin
            .from("home_drill_assignments")
            .select("id, class_id, drill_id, target_reps, due_date, is_active")
            .in("class_id", classIds)
            .order("due_date", { ascending: true })
        : {
            data: [] as Array<{
              id: string;
              class_id: string;
              drill_id: string;
              target_reps: number | null;
              due_date: string | null;
              is_active: boolean;
            }>,
            error: null,
          };

    const drills = (drillsRes.data ?? []) as HomeDrillRow[];
    const drillById = new Map<string, HomeDrillRow>(
      drills.map((d) => [d.id, d])
    );

    const subByDrillId = new Map<string, SubmissionRow>();
    const allSubmissions = (subRes.data ?? []) as SubmissionRow[];
    for (const s of allSubmissions) {
      const existing = subByDrillId.get(s.drill_id);
      if (!existing || s.status === "approved_by_coach") {
        subByDrillId.set(s.drill_id, s);
      }
    }

    const dailyLogs = (
      !dailyLogsRes.error && Array.isArray(dailyLogsRes.data)
        ? dailyLogsRes.data
        : []
    ) as DailyLogRow[];

    const currentWeekLogsByDrill = new Map<string, DailyLogRow[]>();
    for (const log of dailyLogs) {
      if (log.week_start_date !== currentWeekStart) continue;
      const arr = currentWeekLogsByDrill.get(log.drill_id) ?? [];
      arr.push(log);
      currentWeekLogsByDrill.set(log.drill_id, arr);
    }

    type MergedAsg = {
      key: string;
      drill_id: string;
      target_reps: number | null;
      due_date: string | null;
      source: "individual" | "assignment" | "class_direct" | "general";
    };

    const mergedByDrillId = new Map<string, MergedAsg>();

    // ۱. تمرین‌های اختصاصی فردی (بالاترین اولویت)
    for (const a of (athleteAsgRes.data ?? []) as Array<{
      id: string;
      drill_id: string;
      target_reps: number | null;
      due_date: string | null;
    }>) {
      if (!drillById.has(a.drill_id)) continue;
      mergedByDrillId.set(a.drill_id, {
        key: `ath-${a.id}`,
        drill_id: a.drill_id,
        target_reps: a.target_reps,
        due_date: a.due_date,
        source: "individual",
      });
    }

    // ۲. تمرین‌های تخصیص‌یافته به کلاس‌های فعال ورزشکار
    const activeClassDrillIds = new Set<string>();
    const inactiveClassDrillIds = new Set<string>();
    for (const a of classAsgRes.data ?? []) {
      if (a.is_active) {
        activeClassDrillIds.add(a.drill_id);
        if (!drillById.has(a.drill_id) || mergedByDrillId.has(a.drill_id)) {
          continue;
        }
        mergedByDrillId.set(a.drill_id, {
          key: a.id,
          drill_id: a.drill_id,
          target_reps: a.target_reps,
          due_date: a.due_date,
          source: "assignment",
        });
      } else {
        inactiveClassDrillIds.add(a.drill_id);
      }
    }

    // ۳. تمرین‌های ساخته‌شده مستقیم برای همان کلاس (بدون نشت بین کلاس‌ها)
    for (const d of drills) {
      if (d.is_template) continue;
      if (!d.class_id || !classIdSet.has(d.class_id)) continue;
      if (mergedByDrillId.has(d.id)) continue;
      if (
        inactiveClassDrillIds.has(d.id) &&
        !activeClassDrillIds.has(d.id)
      ) {
        continue;
      }
      mergedByDrillId.set(d.id, {
        key: `cls-${d.id}`,
        drill_id: d.id,
        target_reps: null,
        due_date: null,
        source: "class_direct",
      });
    }

    // ۴. فقط اگر هیچ تمرین فردی یا کلاسی وجود نداشت، تمرین‌های عمومی (بدون class_id و غیرقالب) را نشان بده
    if (mergedByDrillId.size === 0) {
      for (const d of drills) {
        if (d.is_template || d.class_id !== null) continue;
        mergedByDrillId.set(d.id, {
          key: d.id,
          drill_id: d.id,
          target_reps: null,
          due_date: null,
          source: "general",
        });
      }
    }

    const activeMerged = Array.from(mergedByDrillId.values());

    const enrichedAll = activeMerged
      .map((a) => {
        const d = drillById.get(a.drill_id)!;
        const sub = subByDrillId.get(d.id);
        const drillLogs = (currentWeekLogsByDrill.get(d.id) ?? []).sort(
          (x, y) => x.day_index - y.day_index
        );
        const targetDays = Math.min(
          7,
          Math.max(1, Number(d.target_days_per_week || 3))
        );
        const scheduledDays =
          Array.isArray(d.scheduled_days) && d.scheduled_days.length > 0
            ? d.scheduled_days
                .map(Number)
                .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
            : [0, 2, 4];

        return {
          key: a.key,
          drill_id: d.id,
          title: d.title,
          instructions: d.instructions,
          video_url: d.video_url,
          xp_reward: Number(d.xp_reward ?? 20),
          category: d.category || "general",
          difficulty_level: Number(d.difficulty_level || 1),
          target_prescription: d.target_prescription || null,
          target_days_per_week: targetDays,
          scheduled_days: scheduledDays,
          target_reps: a.target_reps,
          due_date: a.due_date,
          due_date_jalali: d.due_date_jalali,
          day_of_week: d.day_of_week,
          source: a.source,
          week_start_date: currentWeekStart,
          daily_logs: drillLogs.map((l) => ({
            log_date: l.log_date,
            day_index: l.day_index,
            parent_verified: Boolean(l.parent_verified),
          })),
          completed_days_count: drillLogs.length,
          parent_verified_days_count: drillLogs.filter((l) => l.parent_verified)
            .length,
          submission_status: sub?.status ?? "assigned",
          athlete_note: sub?.athlete_note ?? null,
          completed_at: sub?.completed_at ?? null,
          approved_at: sub?.approved_at ?? null,
          created_at: d.created_at,
        };
      })
      .sort((a, b) => {
        if (a.due_date && b.due_date) {
          return a.due_date.localeCompare(b.due_date);
        }
        if (a.due_date) return -1;
        if (b.due_date) return 1;
        return a.title.localeCompare(b.title, "fa");
      });

    // تمرین‌های تأییدشده توسط مربی از لیست فعال محو می‌شوند تا پنل ورزشکار و والدین شلوغ نشود
    const items = enrichedAll.filter(
      (item) => item.submission_status !== "approved_by_coach"
    );
    const archivedItems = enrichedAll
      .filter((item) => item.submission_status === "approved_by_coach")
      .sort((a, b) => {
        const ta = a.approved_at ? Date.parse(a.approved_at) : 0;
        const tb = b.approved_at ? Date.parse(b.approved_at) : 0;
        return tb - ta;
      });

    const total = enrichedAll.length;
    const approved = archivedItems.length;
    const waiting = items.filter(
      (i) => i.submission_status === "completed_by_athlete"
    ).length;
    const pending = Math.max(0, total - approved - waiting);
    const pct = total > 0 ? Math.round((approved / total) * 100) : 0;

    const dailyTargetCount = enrichedAll.reduce(
      (sum, item) => sum + item.target_days_per_week,
      0
    );
    const dailyCompletedCount = enrichedAll.reduce(
      (sum, item) =>
        sum + Math.min(item.target_days_per_week, item.completed_days_count),
      0
    );
    const rawLoggedDaysThisWeek = dailyLogs.filter(
      (l) => l.week_start_date === currentWeekStart
    ).length;
    const compliancePct =
      dailyTargetCount > 0
        ? Math.min(100, Math.round((dailyCompletedCount / dailyTargetCount) * 100))
        : approved > 0
        ? 100
        : 0;

    // محاسبه نمودار پایبندی ۴ هفته اخیر (شنبه تا جمعه به وقت تهران)
    const weeklyChart = weekStarts.map((ws) => {
      const wsEnd = shiftDateString(ws, 7);
      const weekLogs = dailyLogs.filter((l) => l.week_start_date === ws);
      const loggedDays = weekLogs.length;

      const approvedCount = allSubmissions.filter((s) => {
        if (s.status !== "approved_by_coach" || !s.approved_at) return false;
        const d = getTehranDateString(new Date(s.approved_at));
        return d >= ws && d < wsEnd;
      }).length;

      // تمرین‌هایی که پس از پایان آن هفته ساخته شده‌اند در مخرج آن هفته محاسبه نمی‌شوند
      const targetDays = enrichedAll.reduce((sum, item) => {
        if (item.created_at) {
          const createdTehran = getTehranDateString(new Date(item.created_at));
          if (createdTehran >= wsEnd) return sum;
        }
        return sum + item.target_days_per_week;
      }, 0);

      const weekPct =
        targetDays > 0
          ? Math.min(100, Math.round((loggedDays / targetDays) * 100))
          : approvedCount > 0
          ? 100
          : 0;

      return {
        weekStart: ws,
        label: formatJalaliShort(ws),
        loggedDays,
        targetDays,
        approvedCount,
        pct: weekPct,
      };
    });

    const weeklyXpEarned =
      !xpLedgerRes.error && Array.isArray(xpLedgerRes.data)
        ? Math.max(
            0,
            (xpLedgerRes.data as Array<{ points: number | null }>).reduce(
              (sum, row) => sum + Number(row.points || 0),
              0
            )
          )
        : 0;

    const weeklyXpCap =
      !xpSettingsRes.error &&
      typeof xpSettingsRes.data?.weekly_xp_cap === "number"
        ? Math.max(0, Number(xpSettingsRes.data.weekly_xp_cap))
        : 150;

    return NextResponse.json(
      {
        ok: true,
        today: {
          tehranDate: todayDate,
          yesterdayDate,
          dayIndex: getIranDayIndex(todayDate),
          weekStartDate: currentWeekStart,
        },
        canVerify: access.canVerify,
        items,
        archivedItems,
        summary: {
          total,
          approved,
          waiting,
          pending,
          pct,
          dailyCompletedCount,
          dailyTargetCount,
          rawLoggedDaysThisWeek,
          compliancePct,
          weeklyXpEarned,
          weeklyXpCap,
        },
        weeklyChart,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطا در دریافت تمرین‌های خانگی";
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

    const action = String(body.action ?? "submit_drill").trim();
    const actorProfileId = String(body.actorProfileId ?? "").trim();
    const athleteId = String(body.athleteId ?? "").trim();
    const drillId = String(body.drillId ?? "").trim();

    if (!UUID_REGEX.test(drillId)) {
      return NextResponse.json(
        { error: "شناسه تمرین نامعتبر است." },
        { status: 400 }
      );
    }

    const access = await getActorAccess(
      supabaseAdmin,
      actorProfileId,
      athleteId
    );
    if (!access.allowed) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    // بررسی فعال بودن تمرین (عدم حذف نرم)
    const { data: drillRow } = await supabaseAdmin
      .from("home_drills")
      .select("id, is_active, deleted_at, target_days_per_week")
      .eq("id", drillId)
      .maybeSingle();

    if (!drillRow || !drillRow.is_active || drillRow.deleted_at) {
      return NextResponse.json(
        { error: "این تمرین دیگر فعال نیست." },
        { status: 404 }
      );
    }

    // ۱. ثبت یا برداشتن تیک روزانه (ضدتقلب: فقط امروز و دیروز به وقت تهران)
    if (action === "toggle_day") {
      const todayDate = getTehranDateString();
      const yesterdayDate = shiftDateString(todayDate, -1);
      const logDate = String(body.logDate ?? todayDate).trim();
      const completed = Boolean(body.completed);

      if (!DATE_REGEX.test(logDate)) {
        return NextResponse.json(
          { error: "فرمت تاریخ نامعتبر است." },
          { status: 400 }
        );
      }

      if (logDate !== todayDate && logDate !== yesterdayDate) {
        return NextResponse.json(
          {
            error:
              "برای حفظ نظم واقعی تمرین، فقط امکان ثبت یا تغییر تیک امروز و دیروز وجود دارد.",
          },
          { status: 403 }
        );
      }

      const { data: subRow } = await supabaseAdmin
        .from("athlete_drill_submissions")
        .select("id, status")
        .eq("athlete_id", athleteId)
        .eq("drill_id", drillId)
        .maybeSingle();

      if (subRow?.status === "approved_by_coach") {
        return NextResponse.json(
          { error: "این تمرین قبلاً توسط مربی تأیید و آرشیو شده است." },
          { status: 409 }
        );
      }

      const weekStartDate = getIranWeekStart(logDate);
      const dayIndex = getIranDayIndex(logDate);

      if (!completed) {
        const { error: delErr } = await supabaseAdmin
          .from("home_drill_daily_logs")
          .delete()
          .eq("drill_id", drillId)
          .eq("athlete_id", athleteId)
          .eq("log_date", logDate);

        if (delErr) {
          return NextResponse.json({ error: delErr.message }, { status: 500 });
        }
      } else {
        const { data: existingLog } = await supabaseAdmin
          .from("home_drill_daily_logs")
          .select("id")
          .eq("drill_id", drillId)
          .eq("athlete_id", athleteId)
          .eq("log_date", logDate)
          .maybeSingle();

        if (existingLog?.id) {
          const { error: updErr } = await supabaseAdmin
            .from("home_drill_daily_logs")
            .update({ completed: true })
            .eq("id", existingLog.id);
          if (updErr) {
            return NextResponse.json({ error: updErr.message }, { status: 500 });
          }
        } else {
          const { error: insErr } = await supabaseAdmin
            .from("home_drill_daily_logs")
            .insert({
              drill_id: drillId,
              athlete_id: athleteId,
              week_start_date: weekStartDate,
              log_date: logDate,
              day_index: dayIndex,
              completed: true,
            });
          if (insErr) {
            return NextResponse.json({ error: insErr.message }, { status: 500 });
          }
        }
      }

      const { count } = await supabaseAdmin
        .from("home_drill_daily_logs")
        .select("id", { count: "exact", head: true })
        .eq("drill_id", drillId)
        .eq("athlete_id", athleteId)
        .eq("week_start_date", weekStartDate)
        .eq("completed", true);

      return NextResponse.json(
        {
          ok: true,
          logDate,
          dayIndex,
          weekStartDate,
          completed,
          completedDaysCount: count ?? 0,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // ۲. تأیید روزانه توسط والد یا مربی/مدیر
    if (action === "verify_day") {
      if (!access.canVerify) {
        return NextResponse.json(
          { error: "تأیید تمرین فقط توسط والدین یا مربی مجاز است." },
          { status: 403 }
        );
      }

      const logDate = String(body.logDate ?? "").trim();
      const verified = Boolean(body.verified);
      if (!DATE_REGEX.test(logDate)) {
        return NextResponse.json(
          { error: "فرمت تاریخ نامعتبر است." },
          { status: 400 }
        );
      }

      const { data: existingLog } = await supabaseAdmin
        .from("home_drill_daily_logs")
        .select("id")
        .eq("drill_id", drillId)
        .eq("athlete_id", athleteId)
        .eq("log_date", logDate)
        .maybeSingle();

      if (!existingLog?.id) {
        return NextResponse.json(
          { error: "تیکی برای این تاریخ ثبت نشده است." },
          { status: 404 }
        );
      }

      const { error: verErr } = await supabaseAdmin
        .from("home_drill_daily_logs")
        .update({
          parent_verified: verified,
          parent_verified_at: verified ? new Date().toISOString() : null,
        })
        .eq("id", existingLog.id);

      if (verErr) {
        return NextResponse.json({ error: verErr.message }, { status: 500 });
      }

      return NextResponse.json(
        { ok: true, logDate, parentVerified: verified },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // ۳. ارسال تمرین برای تأیید مربی (سازگار با دکمه ارسال فعلی)
    const athleteNote = String(body.athleteNote ?? "").trim() || null;

    const { data: existing } = await supabaseAdmin
      .from("athlete_drill_submissions")
      .select("id, status")
      .eq("athlete_id", athleteId)
      .eq("drill_id", drillId)
      .limit(1)
      .maybeSingle();

    if (existing?.status === "approved_by_coach") {
      return NextResponse.json({ ok: true, status: "approved_by_coach" });
    }

    if (existing?.id) {
      const { error } = await supabaseAdmin
        .from("athlete_drill_submissions")
        .update({
          status: "completed_by_athlete",
          athlete_note: athleteNote,
          completed_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    } else {
      const { error } = await supabaseAdmin
        .from("athlete_drill_submissions")
        .insert({
          athlete_id: athleteId,
          drill_id: drillId,
          status: "completed_by_athlete",
          athlete_note: athleteNote,
          completed_at: new Date().toISOString(),
        });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    }

    return NextResponse.json(
      { ok: true, status: "completed_by_athlete" },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطا در ثبت انجام تمرین";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
