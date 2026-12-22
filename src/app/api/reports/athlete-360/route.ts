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
  if (role === "admin" || role === "manager") {
    return { ok: true };
  }

  if (role === "athlete" && actor.id === athleteId) {
    return { ok: true };
  }

  if (role === "parent") {
    const { data: child } = await supabaseAdmin
      .from("profiles")
      .select("id, parent_id")
      .eq("id", athleteId)
      .maybeSingle();
    if (child?.parent_id === actor.id) {
      return { ok: true };
    }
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

      if (enrollment) {
        return { ok: true };
      }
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
      profileRes,
      attendanceRes,
      assessmentsRes,
      fitnessRes,
      behaviorRes,
      examScoresRes,
    ] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("id, full_name, username, role")
        .eq("id", athleteId)
        .maybeSingle(),
      supabaseAdmin
        .from("attendance")
        .select(
          "id, session_number, session_date, session_date_jalali, status, note, created_at"
        )
        .eq("athlete_id", athleteId)
        .order("session_date", { ascending: false }),
      supabaseAdmin
        .from("athlete_curriculum_assessments")
        .select(
          "id, eval_period, mastery_score, eval_date, note, created_at, curriculum_items(title, category)"
        )
        .eq("athlete_id", athleteId)
        .order("eval_date", { ascending: false }),
      supabaseAdmin
        .from("athlete_fitness_results")
        .select(
          "id, eval_period, result_value, test_date, note, created_at, fitness_test_definitions(title, unit)"
        )
        .eq("athlete_id", athleteId)
        .order("test_date", { ascending: false }),
      supabaseAdmin
        .from("athlete_behavior_logs")
        .select("id, log_type, tag, note, log_date, created_at")
        .eq("athlete_id", athleteId)
        .order("log_date", { ascending: false }),
      supabaseAdmin
        .from("athlete_exam_scores")
        .select("*")
        .eq("athlete_id", athleteId),
    ]);

    const assessments = (assessmentsRes.data ?? []).map((row: any) => {
      const item = Array.isArray(row.curriculum_items)
        ? row.curriculum_items[0]
        : row.curriculum_items;
      return {
        id: row.id,
        skill_title: item?.title || "سرفصل فنی",
        category: item?.category || null,
        stage: row.eval_period,
        eval_period: row.eval_period,
        score: row.mastery_score,
        mastery_score: row.mastery_score,
        note: row.note,
        eval_date: row.eval_date,
        assessed_at: row.eval_date || row.created_at,
        created_at: row.created_at,
      };
    });

    const fitness = (fitnessRes.data ?? []).map((row: any) => {
      const def = Array.isArray(row.fitness_test_definitions)
        ? row.fitness_test_definitions[0]
        : row.fitness_test_definitions;
      return {
        id: row.id,
        test_title: def?.title || "آزمون جسمانی",
        test_name: def?.title || "آزمون جسمانی",
        unit: def?.unit || "",
        eval_period: row.eval_period,
        result_value: row.result_value,
        note: row.note,
        test_date: row.test_date,
        recorded_at: row.test_date || row.created_at,
        created_at: row.created_at,
      };
    });

    // دریافت ایمن مشخصات آیتم‌های آزمون (level_number, skill_title, max_score, exam_type)
    const rawExamScores =
      !examScoresRes.error && Array.isArray(examScoresRes.data)
        ? (examScoresRes.data as Record<string, any>[])
        : [];

    const examItemIds = Array.from(
      new Set(
        rawExamScores
          .map((r) => String(r.exam_item_id || "").trim())
          .filter(Boolean)
      )
    );

    const examItemMap = new Map<string, Record<string, any>>();
    if (examItemIds.length > 0) {
      const { data: examItemsData } = await supabaseAdmin
        .from("level_exam_items")
        .select("*")
        .in("id", examItemIds);

      for (const item of (examItemsData ?? []) as Record<string, any>[]) {
        examItemMap.set(String(item.id), item);
      }
    }

    const exams = rawExamScores.map((row) => {
      const meta = examItemMap.get(String(row.exam_item_id || ""));
      const rawType = String(meta?.exam_type ?? "midterm")
        .trim()
        .toLowerCase();
      return {
        id: String(row.id ?? row.exam_item_id),
        exam_item_id: String(row.exam_item_id ?? ""),
        skill_title: String(meta?.skill_title ?? meta?.title ?? "آیتم آزمون"),
        level_number: Number(meta?.level_number ?? meta?.level_id ?? 1),
        exam_type: rawType === "final" ? "final" : "midterm",
        score: Number(row.score ?? 0),
        max_score: Number(meta?.max_score ?? 5) || 5,
        notes: typeof row.notes === "string" ? row.notes : null,
        updated_at: row.updated_at || row.created_at || null,
      };
    });

    return NextResponse.json(
      {
        profile: profileRes.data ?? null,
        attendance: attendanceRes.data ?? [],
        assessments,
        fitness,
        behaviors: behaviorRes.data ?? [],
        exams,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "خطا در دریافت گزارش ۳۶۰ درجه",
      },
      { status: 500 }
    );
  }
}
