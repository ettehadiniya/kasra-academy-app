import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getAdminClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function authorizeReportAccess(
  supabaseAdmin: NonNullable<ReturnType<typeof getAdminClient>>,
  actorProfileId: string,
  athleteId: string
): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  if (!UUID_REGEX.test(actorProfileId)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "شناسه کاربر درخواست‌کننده نامعتبر است." },
        { status: 401 }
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
      ok: false,
      response: NextResponse.json(
        { error: "حساب کاربری یافت نشد یا غیرفعال است." },
        { status: 403 }
      ),
    };
  }

  const role = String(actor.role);
  if (role === "admin" || role === "manager") return { ok: true };
  if (role === "athlete" && actor.id === athleteId) return { ok: true };

  if (role === "parent") {
    const { data: child } = await supabaseAdmin
      .from("profiles")
      .select("id, parent_id")
      .eq("id", athleteId)
      .maybeSingle();
    if (child?.parent_id === actor.id) return { ok: true };
  }

  if (role === "coach" || role === "instructor") {
    const { data: coachClasses } = await supabaseAdmin
      .from("classes")
      .select("id")
      .or(`coach_id.eq.${actor.id},assistant_coach_id.eq.${actor.id}`);

    const classIds = (coachClasses ?? []).map((c: { id: string }) => c.id);
    if (classIds.length > 0) {
      const { data: enrollment } = await supabaseAdmin
        .from("enrollments")
        .select("id")
        .eq("athlete_id", athleteId)
        .in("class_id", classIds)
        .in("enrollment_status", ["active", "transferred", "completed"])
        .limit(1)
        .maybeSingle();

      if (enrollment) return { ok: true };
    }
  }

  return {
    ok: false,
    response: NextResponse.json(
      { error: "شما مجاز به مشاهده گزارش این ورزشکار نیستید." },
      { status: 403 }
    ),
  };
}

function fmtToman(n: number | null | undefined): string {
  return `${Math.max(0, Math.round(Number(n || 0))).toLocaleString("fa-IR")} تومان`;
}

export async function GET(req: NextRequest) {
  try {
    const supabaseAdmin = getAdminClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
      );
    }

    const sp = req.nextUrl.searchParams;
    const athleteId = String(sp.get("athleteId") ?? "").trim();
    const actorProfileId = String(
      sp.get("actorProfileId") ?? req.headers.get("x-actor-id") ?? ""
    ).trim();

    if (!UUID_REGEX.test(athleteId)) {
      return NextResponse.json(
        { error: "شناسه ورزشکار (athleteId) نامعتبر است." },
        { status: 400 }
      );
    }

    const auth = await authorizeReportAccess(
      supabaseAdmin,
      actorProfileId,
      athleteId
    );
    if (!auth.ok) return auth.response;

    const [
      intelRes,
      evalRes,
      examRes,
      drillRes,
      behaviorRes,
      idpRes,
      wellnessRes,
      injuryRes,
      payRes,
      orderRes,
    ] = await Promise.all([
      supabaseAdmin
        .from("admin_athlete_intelligence_view")
        .select("*")
        .eq("athlete_id", athleteId)
        .maybeSingle(),
      supabaseAdmin
        .from("athlete_curriculum_assessments")
        .select(
          "id, session_number, learning_score, mastery_score, xp_awarded, eval_date, note, notes, created_at, curriculum_items(title, category)"
        )
        .eq("athlete_id", athleteId)
        .order("session_number", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(30),
      supabaseAdmin
        .from("athlete_exam_scores")
        .select("*")
        .eq("athlete_id", athleteId),
      supabaseAdmin
        .from("athlete_drill_submissions")
        .select("id, status, created_at")
        .eq("athlete_id", athleteId),
      supabaseAdmin
        .from("athlete_behavior_logs")
        .select("id, log_type, tag, note, log_date, created_at")
        .eq("athlete_id", athleteId)
        .order("log_date", { ascending: false })
        .limit(15),
      supabaseAdmin
        .from("athlete_idp")
        .select("*")
        .eq("athlete_id", athleteId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabaseAdmin
        .from("athlete_wellness_logs")
        .select(
          "id, sleep_score, fatigue_score, soreness_score, stress_score, session_rpe, log_date_jalali, created_at"
        )
        .eq("athlete_id", athleteId)
        .order("created_at", { ascending: false })
        .limit(5),
      supabaseAdmin
        .from("athlete_injury_logs")
        .select("id, body_part, injury_type, status, expected_return_jalali")
        .eq("athlete_id", athleteId)
        .neq("status", "cleared"),
      supabaseAdmin
        .from("tuition_payments")
        .select(
          "id, amount, status, payment_method, payment_date_jalali, receipt_date_jalali, tracking_code, created_at"
        )
        .eq("athlete_id", athleteId)
        .order("created_at", { ascending: false })
        .limit(10),
      supabaseAdmin
        .from("shop_orders")
        .select(
          "id, order_code, total_amount, order_status, payment_status, created_at"
        )
        .eq("profile_id", athleteId)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    if (intelRes.error || !intelRes.data) {
      return NextResponse.json(
        { error: "پروفایل ورزشکار یافت نشد." },
        { status: 404 }
      );
    }

    const intel = intelRes.data;

    // ۱. پردازش ارزیابی ۵ نمره‌ای جلسات و روند رشد/افت
    const sessionEvals = (evalRes.data ?? []).map((row: any) => {
      const item = Array.isArray(row.curriculum_items)
        ? row.curriculum_items[0]
        : row.curriculum_items;
      const score = Number(row.learning_score ?? row.mastery_score ?? 0);
      return {
        id: row.id,
        session_number: row.session_number,
        skill_title: item?.title || null,
        learning_score: row.learning_score,
        mastery_score: row.mastery_score,
        effective_score: Number.isFinite(score) && score > 0 ? score : null,
        xp_awarded: Number(row.xp_awarded || 0),
        eval_date: row.eval_date,
        note: row.note || row.notes || null,
        created_at: row.created_at,
      };
    });

    const validScores = sessionEvals
      .map((e) => e.effective_score)
      .filter((n): n is number => n !== null);
    const avgEval5 =
      validScores.length > 0
        ? Number(
            (
              validScores.reduce((a, b) => a + b, 0) / validScores.length
            ).toFixed(1)
          )
        : null;
    const totalEvalXp = sessionEvals.reduce((a, b) => a + b.xp_awarded, 0);

    // مقایسه ۳ جلسه اخیر با جلسات قبل‌تر
    let evalTrend: "improving" | "stable" | "declining" | "insufficient" =
      "insufficient";
    if (validScores.length >= 4) {
      const recent3 = validScores.slice(0, 3);
      const older = validScores.slice(3, 8);
      const recentAvg = recent3.reduce((a, b) => a + b, 0) / recent3.length;
      const olderAvg = older.reduce((a, b) => a + b, 0) / older.length;
      if (recentAvg - olderAvg >= 0.4) evalTrend = "improving";
      else if (olderAvg - recentAvg >= 0.4) evalTrend = "declining";
      else evalTrend = "stable";
    }

    // ۲. پردازش آزمون‌ها
    const rawExams = (examRes.data ?? []) as Record<string, any>[];
    const examItemIds = Array.from(
      new Set(
        rawExams.map((r) => String(r.exam_item_id || "")).filter(Boolean)
      )
    );
    const examMetaMap = new Map<string, Record<string, any>>();
    if (examItemIds.length > 0) {
      const { data: itemsData } = await supabaseAdmin
        .from("level_exam_items")
        .select("*")
        .in("id", examItemIds);
      for (const it of (itemsData ?? []) as Record<string, any>[]) {
        examMetaMap.set(String(it.id), it);
      }
    }
    const examPcts: number[] = [];
    const examSkills: Array<{ title: string; pct: number }> = [];
    for (const ex of rawExams) {
      const meta = examMetaMap.get(String(ex.exam_item_id || ""));
      const maxS = Number(meta?.max_score ?? 5) || 5;
      const sc = Number(ex.score ?? 0);
      const pct = Math.min(100, Math.max(0, Math.round((sc / maxS) * 100)));
      examPcts.push(pct);
      if (meta?.skill_title || meta?.title) {
        examSkills.push({
          title: String(meta.skill_title || meta.title),
          pct,
        });
      }
    }
    const avgExamPct =
      examPcts.length > 0
        ? Math.round(examPcts.reduce((a, b) => a + b, 0) / examPcts.length)
        : null;

    // ۳. تمرین‌های خانگی
    const drills = drillRes.data ?? [];
    const approvedDrills = drills.filter(
      (d: any) => d.status === "approved_by_coach"
    ).length;
    const completedDrills = drills.filter((d: any) =>
      ["approved_by_coach", "completed_by_athlete"].includes(String(d.status))
    ).length;
    const drillScorePct =
      drills.length > 0
        ? Math.round((completedDrills / drills.length) * 100)
        : null;

    // ۴. محاسبه شاخص کل عملکرد (۰ تا ۱۰۰) با وزن‌دهی پویا
    const components: Array<{ weight: number; value: number }> = [];
    if (intel.attendance_rate_pct !== null) {
      components.push({ weight: 30, value: Number(intel.attendance_rate_pct) });
    }
    if (avgEval5 !== null) {
      components.push({
        weight: 35,
        value: Math.min(100, Math.round((avgEval5 / 5) * 100)),
      });
    }
    if (drillScorePct !== null) {
      components.push({ weight: 20, value: drillScorePct });
    }
    if (avgExamPct !== null) {
      components.push({ weight: 15, value: avgExamPct });
    }
    const totalWeight = components.reduce((acc, c) => acc + c.weight, 0);
    const performanceIndex =
      totalWeight > 0
        ? Math.round(
            components.reduce((acc, c) => acc + c.weight * c.value, 0) /
              totalWeight
          )
        : null;

    // ۵. استخراج خودکار نقاط قوت و اولویت‌های بهبود
    const idp = idpRes.data;
    const strengths: string[] = [];
    const priorities: string[] = [];

    if (idp?.superpower_1) strengths.push(idp.superpower_1);
    if (idp?.superpower_2) strengths.push(idp.superpower_2);
    if (idp?.priority_1) priorities.push(idp.priority_1);
    if (idp?.priority_2) priorities.push(idp.priority_2);

    const sortedExams = [...examSkills].sort((a, b) => b.pct - a.pct);
    for (const s of sortedExams) {
      if (s.pct >= 80 && strengths.length < 3 && !strengths.includes(s.title)) {
        strengths.push(`${s.title} (${s.pct}٪)`);
      }
      if (s.pct < 60 && priorities.length < 3 && !priorities.includes(s.title)) {
        priorities.push(`${s.title} (${s.pct}٪)`);
      }
    }

    // ۶. هشدارهای ترکیبی هوشمند
    const alerts: Array<{
      level: "high" | "medium" | "ok";
      title: string;
      detail: string;
    }> = [];

    const activeInjuries = injuryRes.data ?? [];
    if (activeInjuries.length > 0) {
      const parts = activeInjuries.map((i: any) => i.body_part).join("، ");
      alerts.push({
        level: "high",
        title: "هشدار ایمنی: مصدومیت فعال",
        detail: `آسیب‌دیدگی ثبت‌شده در ناحیه (${parts}). مربی باید فشار تمرین را کنترل کند.`,
      });
    }

    const latestWellness = (wellnessRes.data ?? [])[0] as any;
    if (
      latestWellness &&
      Number(latestWellness.session_rpe || 0) >= 8 &&
      Number(latestWellness.sleep_score || 5) <= 2
    ) {
      alerts.push({
        level: "medium",
        title: "هشدار خستگی و فشار تمرین بالا",
        detail: `در آخرین چک‌این، فشار تمرین (RPE=${latestWellness.session_rpe}) بالا و کیفیت خواب پایین (${latestWellness.sleep_score}/5) ثبت شده است.`,
      });
    }

    if (
      intel.total_sessions >= 3 &&
      intel.attendance_rate_pct !== null &&
      intel.attendance_rate_pct < 65
    ) {
      alerts.push({
        level: "high",
        title: "هشدار افت حضور و ریسک ریزش",
        detail: `نرخ حضور ${intel.attendance_rate_pct.toLocaleString("fa-IR")}٪ (${intel.absent_count.toLocaleString("fa-IR")} غیبت از ${intel.total_sessions.toLocaleString("fa-IR")} جلسه).`,
      });
    }

    if (evalTrend === "declining") {
      const reasonHint =
        intel.attendance_rate_pct !== null && intel.attendance_rate_pct < 75
          ? "این افت هم‌زمان با کاهش حضور در جلسات بوده است."
          : "با وجود حضور مناسب، نمرات ۳ جلسه اخیر افت داشته است؛ بررسی فنی مربی توصیه می‌شود.";
      alerts.push({
        level: "medium",
        title: "روند کاهشی در ارزیابی ۵ نمره‌ای",
        detail: `میانگین ۳ جلسه اخیر نسبت به قبل کاهش یافته است. ${reasonHint}`,
      });
    }

    const ins = String(intel.insurance_status || "").toLowerCase();
    if (ins === "expired" || ins === "none") {
      alerts.push({
        level: "high",
        title: "نقص یا انقضای بیمه ورزشی",
        detail:
          ins === "expired"
            ? `بیمه ورزشی منقضی شده است (${intel.insurance_expiry_jalali || "تاریخ نامشخص"}).`
            : "هنوز بیمه ورزشی معتبر ثبت نشده است.",
      });
    }

    if (intel.remaining_tuition > 0) {
      alerts.push({
        level: "medium",
        title: "مانده شهریه ترم",
        detail: `مبلغ ${fmtToman(intel.remaining_tuition)} از شهریه ترم تسویه نشده است.`,
      });
    }

    if (alerts.length === 0) {
      alerts.push({
        level: "ok",
        title: "وضعیت پایدار و رو به رشد",
        detail:
          "تمامی شاخص‌های حضور، ارزیابی جلسات، ایمنی و مالی در وضعیت مطلوب هستند.",
      });
    }

    // ۷. تولید ۳ متن بازخورد هوشمند
    const name = intel.full_name || "ورزشکار عزیز";
    const cls = intel.class_title || intel.class_code || "کلاس جاری";
    const attText =
      intel.attendance_rate_pct !== null
        ? `${intel.attendance_rate_pct.toLocaleString("fa-IR")}٪`
        : "در حال تکمیل";
    const evalText = avgEval5 !== null ? `${avgEval5} از ۵` : "در حال ثبت";
    const trendFa =
      evalTrend === "improving"
        ? "رو به رشد ↗️"
        : evalTrend === "declining"
        ? "نیازمند توجه ↘️"
        : evalTrend === "stable"
        ? "پایدار ➡️"
        : "در حال جمع‌بندی";

    const feedback = {
      parent: [
        `با سلام و احترام خدمت ولی گرامی ${name} 🏀`,
        `گزارش یکپارچه عملکرد در ${cls} (آکادمی بسکتبال کسری):`,
        performanceIndex !== null
          ? `• شاخص کل عملکرد: ${performanceIndex.toLocaleString("fa-IR")} از ۱۰۰`
          : "",
        `• نرخ حضور: ${attText} | میانگین ارزیابی جلسات: ${evalText} (${trendFa})`,
        strengths.length > 0 ? `• نقاط قوت برتر: ${strengths.join("، ")}` : "",
        priorities.length > 0
          ? `• اولویت تمرین برای پیشرفت سریع‌تر: ${priorities.join("، ")}`
          : "",
        intel.remaining_tuition > 0
          ? `• یادآوری مالی: مانده شهریه ${fmtToman(intel.remaining_tuition)}`
          : "",
        `با سپاس از همراهی شما — مدیریت آکادمی بسکتبال کسری`,
      ]
        .filter(Boolean)
        .join("\n"),

      coach: [
        `تحلیل مدیریتی برای مربی درباره ${name} (${cls}):`,
        `• شاخص کل: ${performanceIndex ?? "—"} | حضور: ${attText} | ارزیابی جلسات: ${evalText} (${trendFa})`,
        `• تمرین خانگی تأییدشده: ${approvedDrills.toLocaleString("fa-IR")} از ${drills.length.toLocaleString("fa-IR")}`,
        activeInjuries.length > 0
          ? `⚠️ هشدار مصدومیت فعال: ${activeInjuries.map((i: any) => i.body_part).join("، ")}`
          : "",
        priorities.length > 0
          ? `• تمرکز پیشنهادی جلسه آینده: ${priorities.join("، ")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n"),

      athlete: [
        `سلام ${name} قهرمان! 🏀🔥`,
        performanceIndex !== null
          ? `امتیاز کل عملکردت تا اینجا ${performanceIndex.toLocaleString("fa-IR")} از ۱۰۰ شده!`
          : `آفرین به تلاشت در ${cls}!`,
        avgEval5 !== null
          ? `میانگین نمره جلساتت ${avgEval5} از ۵ هست (${trendFa}).`
          : "",
        strengths.length > 0 ? `نقطه قوتت: ${strengths[0]} 💪` : "",
        priorities.length > 0
          ? `چالش بعدی برای بهتر شدن: تمرین بیشتر روی «${priorities[0]}»`
          : `همین نظم و تمرین‌های خانگی رو ادامه بده تا به سطح بعدی برسی!`,
        `آکادمی بسکتبال کسری`,
      ]
        .filter(Boolean)
        .join("\n"),
    };

    return NextResponse.json(
      {
        intel,
        synthesis: {
          performance_index: performanceIndex,
          avg_eval_5: avgEval5,
          eval_count: validScores.length,
          total_eval_xp: totalEvalXp,
          eval_trend: evalTrend,
          avg_exam_pct: avgExamPct,
          drills_total: drills.length,
          drills_approved: approvedDrills,
          active_injuries_count: activeInjuries.length,
          behaviors_count: (behaviorRes.data ?? []).length,
          strengths,
          priorities,
          alerts,
          feedback,
        },
        session_evals: sessionEvals,
        payments: payRes.data ?? [],
        orders: orderRes.data ?? [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "خطا در محاسبه گزارش هوشمند یکپارچه",
      },
      { status: 500 }
    );
  }
}
