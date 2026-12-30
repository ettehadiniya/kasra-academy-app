import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getCanonicalXpMap(supabase: any, athleteIds: string[]) {
  const map = new Map<string, number>();
  if (athleteIds.length === 0) return map;

  const { data: ledgerRows, error: ledgerErr } = await supabase
    .from("xp_ledger")
    .select("athlete_id, points")
    .in("athlete_id", athleteIds);

  if (!ledgerErr && Array.isArray(ledgerRows)) {
    for (const row of ledgerRows as {
      athlete_id: string;
      points: number | null;
    }[]) {
      map.set(
        row.athlete_id,
        (map.get(row.athlete_id) ?? 0) + Number(row.points || 0)
      );
    }
    return map;
  }

  const { data: viewRows } = await supabase
    .from("athlete_xp_leaderboard_view")
    .select("athlete_id, total_xp")
    .in("athlete_id", athleteIds);

  for (const row of (viewRows ?? []) as {
    athlete_id: string;
    total_xp: number | null;
  }[]) {
    map.set(row.athlete_id, Number(row.total_xp || 0));
  }
  return map;
}

export async function GET(req: NextRequest) {
  try {
    const supabase = getServiceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات سرور ناقص است." },
        { status: 500 }
      );
    }

    const athleteId = String(
      req.nextUrl.searchParams.get("athleteId") ?? ""
    ).trim();
    if (!athleteId) {
      return NextResponse.json(
        { error: "شناسه ورزشکار الزامی است." },
        { status: 400 }
      );
    }

    // ۱. پیدا کردن کلاس فعال ورزشکار
    const { data: enr } = await supabase
      .from("enrollments")
      .select("class_id, classes:class_id (id, class_code, title)")
      .eq("athlete_id", athleteId)
      .eq("enrollment_status", "active")
      .order("enrolled_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const cls = enr
      ? Array.isArray(enr.classes)
        ? enr.classes[0]
        : enr.classes
      : null;
    const classId = enr?.class_id ?? null;

    // ۲. دریافت هم‌زمان حضورغیاب، ارزیابی جلسات، تگ‌های رفتاری و XP دفترکل
    const [attRes, evalRes, behaviorRes, selfXpMap] = await Promise.all([
      supabase
        .from("attendance")
        .select("session_number, session_date, status")
        .eq("athlete_id", athleteId)
        .order("session_date", { ascending: false })
        .limit(24),
      supabase
        .from("session_evaluations")
        .select("session_number, eval_date, learning_score, xp_awarded, note")
        .eq("athlete_id", athleteId)
        .order("session_number", { ascending: false })
        .limit(24),
      supabase
        .from("athlete_behavior_logs")
        .select("log_type, tag, created_at")
        .eq("athlete_id", athleteId)
        .order("created_at", { ascending: false })
        .limit(8),
      getCanonicalXpMap(supabase, [athleteId]),
    ]);

    const totalXp = Math.max(0, selfXpMap.get(athleteId) ?? 0);

    // محاسبه زنجیره حضور متوالی (Streak)
    const attRows = (!attRes.error && attRes.data ? attRes.data : []) as {
      session_number: number | null;
      session_date: string | null;
      status: string;
    }[];

    let streak = 0;
    let presentTotal = 0;
    for (const r of attRows) {
      if (r.status === "present" || r.status === "late") {
        presentTotal += 1;
      }
    }
    for (const r of attRows) {
      if (r.status === "present" || r.status === "late") {
        streak += 1;
      } else {
        break;
      }
    }

    // ۳. محاسبه رتبه در کلاس و فاصله تا نفر بعدی بر اساس منبع واحد XP
    let classRank: number | null = null;
    let classTotalAthletes = 0;
    let xpToNextRank: number | null = null;

    if (classId) {
      const { data: classEnrRes } = await supabase
        .from("enrollments")
        .select("athlete_id")
        .eq("class_id", classId)
        .eq("enrollment_status", "active");

      const classAthleteIds = Array.from(
        new Set(
          (classEnrRes ?? []).map(
            (r: { athlete_id: string }) => r.athlete_id
          )
        )
      );
      classTotalAthletes = classAthleteIds.length;

      const classXpMap = await getCanonicalXpMap(supabase, classAthleteIds);
      if (!classXpMap.has(athleteId)) {
        classXpMap.set(athleteId, totalXp);
      }

      const ranked = classAthleteIds
        .map((id) => ({ id, xp: classXpMap.get(id) ?? 0 }))
        .sort((a, b) => b.xp - a.xp);

      const myIdx = ranked.findIndex((x) => x.id === athleteId);
      if (myIdx >= 0) {
        classRank = myIdx + 1;
        if (myIdx > 0) {
          xpToNextRank = Math.max(1, ranked[myIdx - 1].xp - ranked[myIdx].xp);
        } else {
          xpToNextRank = 0;
        }
      }
    }

    const evaluations = (
      !evalRes.error && Array.isArray(evalRes.data) ? evalRes.data : []
    ) as {
      session_number: number;
      eval_date: string | null;
      learning_score: number | null;
      xp_awarded: number | null;
      note?: string | null;
    }[];

    const behaviors = (
      !behaviorRes.error && Array.isArray(behaviorRes.data)
        ? behaviorRes.data
        : []
    ) as {
      log_type: string;
      tag: string;
      created_at: string;
    }[];

    return NextResponse.json(
      {
        ok: true,
        class_code: cls?.class_code ?? null,
        total_xp: totalXp,
        streak,
        present_total: presentTotal,
        class_rank: classRank,
        class_total: classTotalAthletes,
        xp_to_next_rank: xpToNextRank,
        evaluations,
        behaviors,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای سرور" },
      { status: 500 }
    );
  }
}
