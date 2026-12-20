import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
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

    const athleteId = req.nextUrl.searchParams.get("athleteId");
    if (!athleteId) {
      return NextResponse.json(
        { error: "شناسه ورزشکار (athleteId) ارسال نشده است." },
        { status: 400 }
      );
    }

    const [
      profileRes,
      attendanceRes,
      assessmentsRes,
      fitnessRes,
      behaviorRes,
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

    return NextResponse.json({
      profile: profileRes.data ?? null,
      attendance: attendanceRes.data ?? [],
      assessments,
      fitness,
      behaviors: behaviorRes.data ?? [],
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "خطا در دریافت گزارش ۳۶۰ درجه" },
      { status: 500 }
    );
  }
}
