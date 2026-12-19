import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: NextRequest) {
  try {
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
        .select("*")
        .eq("athlete_id", athleteId)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("athlete_curriculum_assessments")
        .select("*")
        .eq("athlete_id", athleteId)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("athlete_fitness_results")
        .select("*")
        .eq("athlete_id", athleteId)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("athlete_behavior_logs")
        .select("*")
        .eq("athlete_id", athleteId)
        .order("created_at", { ascending: false }),
    ]);

    return NextResponse.json({
      profile: profileRes.data ?? null,
      attendance: attendanceRes.data ?? [],
      assessments: assessmentsRes.data ?? [],
      fitness: fitnessRes.data ?? [],
      behaviors: behaviorRes.data ?? [],
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "خطا در دریافت گزارش ۳۶۰ درجه" },
      { status: 500 }
    );
  }
}
