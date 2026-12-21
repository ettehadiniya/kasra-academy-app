import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

async function canAccessAthlete(
  supabaseAdmin: ServiceClient,
  actorProfileId: string,
  athleteId: string
): Promise<boolean> {
  if (!UUID_REGEX.test(actorProfileId) || !UUID_REGEX.test(athleteId)) {
    return false;
  }
  if (actorProfileId === athleteId) return true;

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

  if (!actorRes.data || actorRes.data.is_active === false) return false;
  const role = String(actorRes.data.role);
  if (role === "admin" || role === "manager" || role === "coach") return true;
  if (role === "parent" && athleteRes.data?.parent_id === actorProfileId) {
    return true;
  }
  return false;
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

    const allowed = await canAccessAthlete(
      supabaseAdmin,
      actorProfileId,
      athleteId
    );
    if (!allowed) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const [enrRes, drillsRes, subRes] = await Promise.all([
      supabaseAdmin
        .from("enrollments")
        .select("class_id")
        .eq("athlete_id", athleteId)
        .eq("enrollment_status", "active"),
      supabaseAdmin
        .from("home_drills")
        .select(
          "id, title, instructions, video_url, xp_reward, day_of_week, due_date_jalali, is_active"
        )
        .eq("is_active", true)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("athlete_drill_submissions")
        .select("id, drill_id, status, completed_at, approved_at")
        .eq("athlete_id", athleteId),
    ]);

    const classIds = Array.from(
      new Set(
        ((enrRes.data ?? []) as Array<{ class_id: string | null }>)
          .map((e) => e.class_id)
          .filter((id): id is string => Boolean(id))
      )
    );

    const assignmentsRes =
      classIds.length > 0
        ? await supabaseAdmin
            .from("home_drill_assignments")
            .select("id, class_id, drill_id, target_reps, due_date, is_active")
            .in("class_id", classIds)
            .eq("is_active", true)
            .order("due_date", { ascending: true })
        : { data: [] as Array<Record<string, unknown>>, error: null };

    const drillById = new Map(
      ((drillsRes.data ?? []) as Array<{
        id: string;
        title: string;
        instructions: string | null;
        video_url: string | null;
        xp_reward: number;
        day_of_week: string | null;
        due_date_jalali: string | null;
      }>).map((d) => [d.id, d])
    );

    const subByDrillId = new Map<
      string,
      {
        status: string;
        completed_at: string | null;
        approved_at: string | null;
      }
    >();
    for (const s of (subRes.data ?? []) as Array<{
      drill_id: string;
      status: string;
      completed_at: string | null;
      approved_at: string | null;
    }>) {
      const existing = subByDrillId.get(s.drill_id);
      if (!existing || s.status === "approved_by_coach") {
        subByDrillId.set(s.drill_id, {
          status: s.status,
          completed_at: s.completed_at,
          approved_at: s.approved_at,
        });
      }
    }

    const activeAssignments = (assignmentsRes.data ?? []) as Array<{
      id: string;
      drill_id: string;
      target_reps: number | null;
      due_date: string | null;
    }>;

    const items =
      activeAssignments.length > 0
        ? activeAssignments
            .map((a) => {
              const d = drillById.get(a.drill_id);
              if (!d) return null;
              const sub = subByDrillId.get(d.id);
              return {
                key: a.id,
                drill_id: d.id,
                title: d.title,
                instructions: d.instructions,
                video_url: d.video_url,
                xp_reward: d.xp_reward ?? 20,
                target_reps: a.target_reps,
                due_date: a.due_date,
                due_date_jalali: d.due_date_jalali,
                day_of_week: d.day_of_week,
                source: "assignment" as const,
                submission_status: sub?.status ?? "assigned",
              };
            })
            .filter(Boolean)
        : Array.from(drillById.values()).map((d) => {
            const sub = subByDrillId.get(d.id);
            return {
              key: d.id,
              drill_id: d.id,
              title: d.title,
              instructions: d.instructions,
              video_url: d.video_url,
              xp_reward: d.xp_reward ?? 20,
              target_reps: null,
              due_date: null,
              due_date_jalali: d.due_date_jalali,
              day_of_week: d.day_of_week,
              source: "general" as const,
              submission_status: sub?.status ?? "assigned",
            };
          });

    return NextResponse.json(
      { ok: true, items },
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

    const actorProfileId = String(body.actorProfileId ?? "").trim();
    const athleteId = String(body.athleteId ?? "").trim();
    const drillId = String(body.drillId ?? "").trim();
    const athleteNote = String(body.athleteNote ?? "").trim() || null;

    if (!UUID_REGEX.test(drillId)) {
      return NextResponse.json(
        { error: "شناسه تمرین نامعتبر است." },
        { status: 400 }
      );
    }

    const allowed = await canAccessAthlete(
      supabaseAdmin,
      actorProfileId,
      athleteId
    );
    if (!allowed) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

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

    return NextResponse.json({ ok: true, status: "completed_by_athlete" });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطا در ثبت انجام تمرین";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
