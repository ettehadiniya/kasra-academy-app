import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FALLBACK_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const STAFF_ROLES = ["admin", "manager", "coach", "instructor"] as const;
type StaffRole = (typeof STAFF_ROLES)[number];

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

async function authorizeStaff(
  supabaseAdmin: ServiceClient,
  actorProfileId: string
): Promise<{ ok: true; role: StaffRole } | { ok: false; response: NextResponse }> {
  if (!UUID_REGEX.test(actorProfileId)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "شناسه کاربر نامعتبر است." },
        { status: 401 }
      ),
    };
  }

  const { data: profile, error } = await supabaseAdmin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();

  if (error || !profile) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "پروفایل کاربری یافت نشد." },
        { status: 401 }
      ),
    };
  }

  const role = String(profile.role);
  if (profile.is_active === false || !STAFF_ROLES.includes(role as StaffRole)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "دسترسی این بخش فقط برای مدیر و مربی فعال است." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, role: role as StaffRole };
}

async function resolveTermId(
  supabaseAdmin: ServiceClient,
  requested: string
): Promise<string> {
  if (UUID_REGEX.test(requested)) return requested;
  const { data } = await supabaseAdmin
    .from("terms")
    .select("id")
    .eq("status", "active")
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.id && UUID_REGEX.test(data.id) ? data.id : FALLBACK_TERM_ID;
}

async function checkClassAccess(
  supabaseAdmin: ServiceClient,
  classId: string,
  actorProfileId: string,
  role: StaffRole
): Promise<NextResponse | null> {
  const { data: cls, error } = await supabaseAdmin
    .from("classes")
    .select("id, coach_id, assistant_coach_id")
    .eq("id", classId)
    .maybeSingle();

  if (error || !cls) {
    return NextResponse.json({ error: "کلاس یافت نشد." }, { status: 404 });
  }

  if (
    (role === "coach" || role === "instructor") &&
    cls.coach_id !== actorProfileId &&
    cls.assistant_coach_id !== actorProfileId
  ) {
    return NextResponse.json(
      { error: "شما مربی این کلاس نیستید." },
      { status: 403 }
    );
  }
  return null;
}

function normalizeDueDate(raw: unknown): string | null {
  const value = String(raw ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

export async function GET(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور (Liara) کامل نیست." },
        { status: 500 }
      );
    }

    const sp = req.nextUrl.searchParams;
    const actorProfileId = String(sp.get("actorProfileId") ?? "").trim();
    const auth = await authorizeStaff(supabaseAdmin, actorProfileId);
    if (!auth.ok) return auth.response;

    const termId = await resolveTermId(
      supabaseAdmin,
      String(sp.get("term_id") ?? "").trim()
    );

    let clsQuery = supabaseAdmin
      .from("classes")
      .select("id, class_code, title")
      .eq("term_id", termId)
      .order("class_code", { ascending: true });

    if (auth.role === "coach" || auth.role === "instructor") {
      clsQuery = clsQuery.or(
        `coach_id.eq.${actorProfileId},assistant_coach_id.eq.${actorProfileId}`
      );
    }

    const [clsRes, drillRes, asgRes, subRes] = await Promise.all([
      clsQuery,
      supabaseAdmin
        .from("home_drills")
        .select("id, title, instructions, video_url, xp_reward, day_of_week, is_active")
        .eq("is_active", true)
        .order("title", { ascending: true }),
      supabaseAdmin
        .from("home_drill_assignments")
        .select("id, class_id, drill_id, coach_id, target_reps, due_date, is_active")
        .eq("term_id", termId)
        .order("created_at", { ascending: false }),
      supabaseAdmin
        .from("athlete_drill_submissions")
        .select("id, athlete_id, drill_id, status, athlete_note, completed_at")
        .order("completed_at", { ascending: false })
        .limit(100),
    ]);

    const firstErr = clsRes.error || drillRes.error || asgRes.error || subRes.error;
    if (firstErr) {
      return NextResponse.json({ error: firstErr.message }, { status: 500 });
    }

    const classes = clsRes.data ?? [];
    const allowedClassIds = new Set(classes.map((c: { id: string }) => c.id));
    const assignments =
      auth.role === "admin" || auth.role === "manager"
        ? asgRes.data ?? []
        : (asgRes.data ?? []).filter((a: { class_id: string }) =>
            allowedClassIds.has(a.class_id)
          );

    const allSubs = subRes.data ?? [];
    let pendingSubs = allSubs.filter(
      (s: { status: string }) => s.status === "completed_by_athlete"
    );

    if (
      (auth.role === "coach" || auth.role === "instructor") &&
      allowedClassIds.size > 0
    ) {
      const { data: roster } = await supabaseAdmin
        .from("enrollments")
        .select("athlete_id")
        .in("class_id", Array.from(allowedClassIds))
        .eq("enrollment_status", "active");
      const allowedAthletes = new Set(
        (roster ?? []).map((r: { athlete_id: string }) => r.athlete_id)
      );
      pendingSubs = pendingSubs.filter((s: { athlete_id: string }) =>
        allowedAthletes.has(s.athlete_id)
      );
    }

    const athleteIds = Array.from(
      new Set(pendingSubs.map((s: { athlete_id: string }) => s.athlete_id))
    ).filter(Boolean);

    const athleteNames: Record<string, string> = {};
    if (athleteIds.length > 0) {
      const { data: profs } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name")
        .in("id", athleteIds);
      for (const p of (profs ?? []) as { id: string; full_name: string }[]) {
        athleteNames[p.id] = p.full_name;
      }
    }

    const counts = { assigned: 0, completed: 0, approved: 0 };
    for (const s of allSubs as { status: string }[]) {
      if (s.status === "approved_by_coach") counts.approved += 1;
      else if (s.status === "completed_by_athlete") counts.completed += 1;
      else counts.assigned += 1;
    }

    return NextResponse.json(
      {
        ok: true,
        term_id: termId,
        classes,
        drills: drillRes.data ?? [],
        assignments,
        pendingSubmissions: pendingSubs,
        athleteNames,
        counts,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطای غیرمنتظره در دریافت تکالیف";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور (Liara) کامل نیست." },
        { status: 500 }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ error: "بدنه درخواست نامعتبر است." }, { status: 400 });
    }

    const actorProfileId = String(body.actorProfileId ?? "").trim();
    const action = String(body.action ?? "").trim();
    const auth = await authorizeStaff(supabaseAdmin, actorProfileId);
    if (!auth.ok) return auth.response;

    if (action === "create_drill") {
      const title = String(body.title ?? "").trim();
      const instructions = String(body.instructions ?? "").trim() || null;
      const videoUrl = String(body.video_url ?? "").trim() || null;
      const dayOfWeek = String(body.day_of_week ?? "").trim() || null;
      const xpReward = Math.max(5, Math.min(500, Number(body.xp_reward) || 20));
      const classId = String(body.class_id ?? "").trim();
      const targetReps = Math.max(1, Math.min(1000, Number(body.target_reps) || 25));
      const dueDate = normalizeDueDate(body.due_date);

      if (!title) {
        return NextResponse.json(
          { error: "عنوان تمرین الزامی است." },
          { status: 400 }
        );
      }

      if (classId) {
        if (!UUID_REGEX.test(classId)) {
          return NextResponse.json(
            { error: "شناسه کلاس نامعتبر است." },
            { status: 400 }
          );
        }
        const accessErr = await checkClassAccess(
          supabaseAdmin,
          classId,
          actorProfileId,
          auth.role
        );
        if (accessErr) return accessErr;
      }

      const { data: createdDrill, error: drillErr } = await supabaseAdmin
        .from("home_drills")
        .insert({
          title,
          instructions,
          video_url: videoUrl,
          xp_reward: xpReward,
          day_of_week: dayOfWeek,
          is_active: true,
        })
        .select("id, title, xp_reward, day_of_week")
        .single();

      if (drillErr || !createdDrill) {
        return NextResponse.json(
          { error: drillErr?.message || "خطا در ثبت تمرین جدید." },
          { status: 500 }
        );
      }

      let assigned = false;
      if (classId) {
        const termId = await resolveTermId(
          supabaseAdmin,
          String(body.term_id ?? "").trim()
        );
        const { error: asgErr } = await supabaseAdmin
          .from("home_drill_assignments")
          .upsert(
            {
              term_id: termId,
              class_id: classId,
              drill_id: createdDrill.id,
              coach_id: actorProfileId,
              target_reps: targetReps,
              due_date: dueDate,
              is_active: true,
            },
            { onConflict: "term_id,class_id,drill_id" }
          );

        if (asgErr) {
          return NextResponse.json(
            {
              error: `تمرین ساخته شد اما تخصیص به کلاس خطا داد: ${asgErr.message}`,
              drill: createdDrill,
            },
            { status: 500 }
          );
        }
        assigned = true;
      }

      return NextResponse.json({
        ok: true,
        drill: createdDrill,
        assigned,
      });
    }

    if (action === "assign") {
      const termId = await resolveTermId(
        supabaseAdmin,
        String(body.term_id ?? "").trim()
      );
      const classId = String(body.class_id ?? "").trim();
      const drillId = String(body.drill_id ?? "").trim();
      const targetReps = Math.max(1, Math.min(1000, Number(body.target_reps) || 25));
      const dueDate = normalizeDueDate(body.due_date);

      if (!UUID_REGEX.test(classId) || !UUID_REGEX.test(drillId)) {
        return NextResponse.json(
          { error: "شناسه کلاس یا تمرین نامعتبر است." },
          { status: 400 }
        );
      }

      const accessErr = await checkClassAccess(
        supabaseAdmin,
        classId,
        actorProfileId,
        auth.role
      );
      if (accessErr) return accessErr;

      const { error } = await supabaseAdmin
        .from("home_drill_assignments")
        .upsert(
          {
            term_id: termId,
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

    if (action === "toggle") {
      const id = String(body.id ?? "").trim();
      const isActive = Boolean(body.is_active);
      if (!UUID_REGEX.test(id)) {
        return NextResponse.json({ error: "شناسه تخصیص نامعتبر است." }, { status: 400 });
      }

      const { data: existing } = await supabaseAdmin
        .from("home_drill_assignments")
        .select("class_id")
        .eq("id", id)
        .maybeSingle();
      if (!existing) {
        return NextResponse.json({ error: "تخصیص یافت نشد." }, { status: 404 });
      }

      const accessErr = await checkClassAccess(
        supabaseAdmin,
        existing.class_id,
        actorProfileId,
        auth.role
      );
      if (accessErr) return accessErr;

      const { error } = await supabaseAdmin
        .from("home_drill_assignments")
        .update({ is_active: isActive })
        .eq("id", id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "delete_assignment") {
      const id = String(body.id ?? "").trim();
      if (!UUID_REGEX.test(id)) {
        return NextResponse.json(
          { error: "شناسه تخصیص نامعتبر است." },
          { status: 400 }
        );
      }

      const { data: existing } = await supabaseAdmin
        .from("home_drill_assignments")
        .select("class_id")
        .eq("id", id)
        .maybeSingle();

      if (!existing) {
        return NextResponse.json(
          { error: "تخصیص موردنظر یافت نشد." },
          { status: 404 }
        );
      }

      const accessErr = await checkClassAccess(
        supabaseAdmin,
        existing.class_id,
        actorProfileId,
        auth.role
      );
      if (accessErr) return accessErr;

      const { error } = await supabaseAdmin
        .from("home_drill_assignments")
        .delete()
        .eq("id", id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "delete_drill") {
      const drillId = String(body.drill_id ?? "").trim();
      if (!UUID_REGEX.test(drillId)) {
        return NextResponse.json(
          { error: "شناسه تمرین نامعتبر است." },
          { status: 400 }
        );
      }

      await supabaseAdmin
        .from("home_drill_assignments")
        .delete()
        .eq("drill_id", drillId);

      const { error: delErr } = await supabaseAdmin
        .from("home_drills")
        .delete()
        .eq("id", drillId);

      if (delErr) {
        const { error: softErr } = await supabaseAdmin
          .from("home_drills")
          .update({ is_active: false })
          .eq("id", drillId);

        if (softErr) {
          return NextResponse.json({ error: softErr.message }, { status: 500 });
        }
        return NextResponse.json({ ok: true, softDeleted: true });
      }

      return NextResponse.json({ ok: true });
    }

    if (action === "review") {
      const id = String(body.id ?? "").trim();
      const status = String(body.status ?? "").trim();
      if (
        !UUID_REGEX.test(id) ||
        (status !== "approved_by_coach" && status !== "assigned")
      ) {
        return NextResponse.json(
          { error: "شناسه ارسال یا وضعیت نامعتبر است." },
          { status: 400 }
        );
      }

      if (auth.role === "coach" || auth.role === "instructor") {
        const { data: sub } = await supabaseAdmin
          .from("athlete_drill_submissions")
          .select("athlete_id")
          .eq("id", id)
          .maybeSingle();
        if (!sub) {
          return NextResponse.json({ error: "ارسال یافت نشد." }, { status: 404 });
        }
        const { data: coachClasses } = await supabaseAdmin
          .from("classes")
          .select("id")
          .or(`coach_id.eq.${actorProfileId},assistant_coach_id.eq.${actorProfileId}`);
        const classIds = (coachClasses ?? []).map((c: { id: string }) => c.id);
        const { data: enr } = classIds.length
          ? await supabaseAdmin
              .from("enrollments")
              .select("id")
              .eq("athlete_id", sub.athlete_id)
              .in("class_id", classIds)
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

      const { error } = await supabaseAdmin
        .from("athlete_drill_submissions")
        .update({
          status,
          approved_at:
            status === "approved_by_coach" ? new Date().toISOString() : null,
        })
        .eq("id", id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "عملیات نامعتبر است." }, { status: 400 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطای غیرمنتظره در ثبت تکلیف";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
