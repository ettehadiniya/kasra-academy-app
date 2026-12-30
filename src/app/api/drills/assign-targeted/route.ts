import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STAFF_ROLES = new Set(["admin", "manager", "coach", "instructor"]);
const VALID_SCOPES = new Set(["all", "classes", "athletes", "mixed"]);

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

function normalizeDueDate(raw: unknown): string | null {
  const val = String(raw ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : null;
}

function parseUuidArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .map((item) => String(item ?? "").trim())
        .filter((id) => UUID_REGEX.test(id))
    )
  );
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
    const drillId = String(body.drillId ?? body.drill_id ?? "").trim();
    const scope = String(body.scope ?? "classes").trim().toLowerCase();
    const targetReps = Math.max(
      1,
      Math.min(1000, Math.round(Number(body.target_reps ?? 25) || 25))
    );
    const dueDate = normalizeDueDate(body.due_date);

    if (!UUID_REGEX.test(actorProfileId)) {
      return NextResponse.json(
        { error: "شناسه کاربر نامعتبر است." },
        { status: 401 }
      );
    }

    if (!UUID_REGEX.test(drillId)) {
      return NextResponse.json(
        { error: "شناسه تمرین (drill_id) نامعتبر است." },
        { status: 400 }
      );
    }

    if (!VALID_SCOPES.has(scope)) {
      return NextResponse.json(
        { error: "نوع تخصیص (scope) نامعتبر است (all / classes / athletes / mixed)." },
        { status: 400 }
      );
    }

    // ۱. احراز هویت و نقش
    const { data: actor, error: actorErr } = await supabaseAdmin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    if (actorErr || !actor || actor.is_active === false) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const role = String(actor.role || "").toLowerCase();
    if (!STAFF_ROLES.has(role)) {
      return NextResponse.json(
        { error: "فقط مدیر و مربی مجاز به تخصیص تمرین خانگی هستند." },
        { status: 403 }
      );
    }

    const isAdmin = role === "admin" || role === "manager";

    // ۲. یافتن ترم فعال
    const termId = await resolveTermId(
      supabaseAdmin,
      String(body.term_id ?? "").trim()
    );
    if (!termId) {
      return NextResponse.json(
        { error: "ترم فعال یافت نشد." },
        { status: 400 }
      );
    }

    // ۳. تعیین کلاس‌های مجاز برای کاربر
    let allowedClassesQuery = supabaseAdmin
      .from("classes")
      .select("id")
      .eq("term_id", termId);

    if (!isAdmin) {
      allowedClassesQuery = allowedClassesQuery.or(
        `coach_id.eq.${actorProfileId},assistant_coach_id.eq.${actorProfileId}`
      );
    }

    const { data: allowedClassRows, error: clsErr } = await allowedClassesQuery;
    if (clsErr) {
      return NextResponse.json({ error: clsErr.message }, { status: 500 });
    }

    const allowedClassIds = new Set(
      (allowedClassRows ?? []).map((c: { id: string }) => c.id)
    );

    let targetClassIds: string[] = [];
    let targetAthleteIds: string[] = [];

    if (scope === "all") {
      targetClassIds = Array.from(allowedClassIds);
    } else {
      if (scope === "classes" || scope === "mixed") {
        const requestedClasses = parseUuidArray(body.class_ids);
        targetClassIds = isAdmin
          ? requestedClasses
          : requestedClasses.filter((id) => allowedClassIds.has(id));
      }

      if (scope === "athletes" || scope === "mixed") {
        const requestedAthletes = parseUuidArray(body.athlete_ids);
        if (isAdmin) {
          targetAthleteIds = requestedAthletes;
        } else if (requestedAthletes.length > 0 && allowedClassIds.size > 0) {
          // مربی فقط به ورزشکاران کلاس‌های خودش می‌تواند تمرین اختصاصی بدهد
          const { data: roster } = await supabaseAdmin
            .from("enrollments")
            .select("athlete_id")
            .in("class_id", Array.from(allowedClassIds))
            .eq("enrollment_status", "active");
          const allowedAthletes = new Set(
            (roster ?? []).map((r: { athlete_id: string }) => r.athlete_id)
          );
          targetAthleteIds = requestedAthletes.filter((id) =>
            allowedAthletes.has(id)
          );
        }
      }
    }

    if (targetClassIds.length === 0 && targetAthleteIds.length === 0) {
      return NextResponse.json(
        { error: "هیچ کلاس یا ورزشکار مجازی برای تخصیص انتخاب نشده است." },
        { status: 400 }
      );
    }

    // بررسی فعال بودن تمرین قبل از تخصیص گروهی
    const { data: drillRow, error: drillErr } = await supabaseAdmin
      .from("home_drills")
      .select("id, is_active, deleted_at")
      .eq("id", drillId)
      .maybeSingle();

    if (drillErr) {
      return NextResponse.json({ error: drillErr.message }, { status: 500 });
    }

    if (!drillRow || !drillRow.is_active || drillRow.deleted_at) {
      return NextResponse.json(
        { error: "این تمرین دیگر فعال نیست یا حذف شده است." },
        { status: 404 }
      );
    }

    let assignedClassesCount = 0;
    let assignedAthletesCount = 0;

    // ۴. ثبت/به‌روزرسانی تخصیص‌های کلاسی بدون تکرار
    if (targetClassIds.length > 0) {
      const { data: existingClsAsg } = await supabaseAdmin
        .from("home_drill_assignments")
        .select("id, class_id")
        .eq("term_id", termId)
        .eq("drill_id", drillId)
        .in("class_id", targetClassIds);

      const existingMap = new Map(
        (existingClsAsg ?? []).map((r: { id: string; class_id: string }) => [
          r.class_id,
          r.id,
        ])
      );

      const toInsert: Array<Record<string, unknown>> = [];
      const toUpdateIds: string[] = [];

      for (const cid of targetClassIds) {
        const existingId = existingMap.get(cid);
        if (existingId) {
          toUpdateIds.push(existingId);
        } else {
          toInsert.push({
            term_id: termId,
            class_id: cid,
            drill_id: drillId,
            coach_id: actorProfileId,
            target_reps: targetReps,
            due_date: dueDate,
            is_active: true,
          });
        }
      }

      if (toUpdateIds.length > 0) {
        const { error: updErr } = await supabaseAdmin
          .from("home_drill_assignments")
          .update({
            target_reps: targetReps,
            due_date: dueDate,
            is_active: true,
            coach_id: actorProfileId,
          })
          .in("id", toUpdateIds);
        if (updErr) {
          return NextResponse.json({ error: updErr.message }, { status: 500 });
        }
      }

      if (toInsert.length > 0) {
        const { error: insErr } = await supabaseAdmin
          .from("home_drill_assignments")
          .insert(toInsert);
        if (insErr) {
          return NextResponse.json({ error: insErr.message }, { status: 500 });
        }
      }

      assignedClassesCount = targetClassIds.length;
    }

    // ۵. ثبت/به‌روزرسانی تخصیص‌های فردی با upsert یکتا
    if (targetAthleteIds.length > 0) {
      const athleteRows = targetAthleteIds.map((athleteId) => ({
        term_id: termId,
        drill_id: drillId,
        athlete_id: athleteId,
        coach_id: actorProfileId,
        target_reps: targetReps,
        due_date: dueDate,
        is_active: true,
      }));

      const { error: athErr } = await supabaseAdmin
        .from("home_drill_athlete_assignments")
        .upsert(athleteRows, { onConflict: "term_id,drill_id,athlete_id" });

      if (athErr) {
        return NextResponse.json({ error: athErr.message }, { status: 500 });
      }

      assignedAthletesCount = targetAthleteIds.length;
    }

    return NextResponse.json(
      {
        ok: true,
        scope,
        term_id: termId,
        assignedClassesCount,
        assignedAthletesCount,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
