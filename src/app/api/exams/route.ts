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
        { error: "دسترسی بخش آزمون فقط برای مدیر و مربی فعال است." },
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
    const levelIdParam = Number(sp.get("level_id") || 0);
    const examTypeParam = String(sp.get("exam_type") ?? "").trim();

    let clsQuery = supabaseAdmin
      .from("classes")
      .select("id, class_code, title, level_id")
      .eq("term_id", termId)
      .order("class_code", { ascending: true });

    if (auth.role === "coach" || auth.role === "instructor") {
      clsQuery = clsQuery.or(
        `coach_id.eq.${actorProfileId},assistant_coach_id.eq.${actorProfileId}`
      );
    }

    let itemsQuery = supabaseAdmin
      .from("level_exam_items")
      .select("id, level_id, exam_type, title, max_score, description, sort_order")
      .order("sort_order", { ascending: true })
      .order("title", { ascending: true });

    if (levelIdParam > 0) {
      itemsQuery = itemsQuery.eq("level_id", levelIdParam);
    }
    if (examTypeParam === "midterm" || examTypeParam === "final") {
      itemsQuery = itemsQuery.eq("exam_type", examTypeParam);
    }

    const [clsRes, itemsRes] = await Promise.all([clsQuery, itemsQuery]);
    if (clsRes.error) {
      return NextResponse.json({ error: clsRes.error.message }, { status: 500 });
    }
    if (itemsRes.error) {
      return NextResponse.json({ error: itemsRes.error.message }, { status: 500 });
    }

    const classes = clsRes.data ?? [];
    const allowedClassIds = classes.map((c: { id: string }) => c.id);

    let athletes: {
      id: string;
      full_name: string;
      class_id: string;
      class_code: string;
      level_id: number;
    }[] = [];

    if (allowedClassIds.length > 0) {
      const { data: enrollments, error: enrErr } = await supabaseAdmin
        .from("enrollments")
        .select("athlete_id, class_id")
        .in("class_id", allowedClassIds)
        .eq("enrollment_status", "active");

      if (enrErr) {
        return NextResponse.json({ error: enrErr.message }, { status: 500 });
      }

      const athleteIds = Array.from(
        new Set((enrollments ?? []).map((e: { athlete_id: string }) => e.athlete_id))
      ).filter(Boolean);

      if (athleteIds.length > 0) {
        const [profRes, athProfRes] = await Promise.all([
          supabaseAdmin
            .from("profiles")
            .select("id, full_name, is_active")
            .in("id", athleteIds)
            .eq("is_active", true),
          supabaseAdmin
            .from("athlete_profiles")
            .select("athlete_id, current_level_id")
            .in("athlete_id", athleteIds),
        ]);

        const profMap = new Map(
          ((profRes.data ?? []) as { id: string; full_name: string }[]).map((p) => [
            p.id,
            p.full_name,
          ])
        );
        const levelMap = new Map(
          (
            (athProfRes.data ?? []) as {
              athlete_id: string;
              current_level_id: number | null;
            }[]
          ).map((a) => [a.athlete_id, Number(a.current_level_id || 1)])
        );
        const classCodeMap = new Map(
          classes.map((c: { id: string; class_code: string; level_id?: number | null }) => [
            c.id,
            { code: c.class_code, level_id: Number(c.level_id || 1) },
          ])
        );

        const seen = new Set<string>();
        for (const enr of (enrollments ?? []) as {
          athlete_id: string;
          class_id: string;
        }[]) {
          const name = profMap.get(enr.athlete_id);
          if (!name || seen.has(enr.athlete_id)) continue;
          seen.add(enr.athlete_id);
          const clsInfo = classCodeMap.get(enr.class_id);
          athletes.push({
            id: enr.athlete_id,
            full_name: name,
            class_id: enr.class_id,
            class_code: clsInfo?.code || "—",
            level_id: levelMap.get(enr.athlete_id) ?? clsInfo?.level_id ?? 1,
          });
        }
        athletes.sort((a, b) => a.full_name.localeCompare(b.full_name, "fa"));
      }
    }

    const athleteIdsForScores = athletes.map((a) => a.id);
    let scores: {
      id: string;
      athlete_id: string;
      exam_item_id: string;
      score: number;
      notes: string | null;
      evaluated_at: string | null;
    }[] = [];

    if (athleteIdsForScores.length > 0) {
      const { data: scoreRows, error: scoreErr } = await supabaseAdmin
        .from("athlete_exam_scores")
        .select("id, athlete_id, exam_item_id, score, notes, evaluated_at")
        .eq("term_id", termId)
        .in("athlete_id", athleteIdsForScores);

      if (scoreErr) {
        return NextResponse.json({ error: scoreErr.message }, { status: 500 });
      }
      scores = (scoreRows ?? []) as typeof scores;
    }

    return NextResponse.json(
      {
        ok: true,
        term_id: termId,
        role: auth.role,
        classes,
        examItems: itemsRes.data ?? [],
        athletes,
        scores,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در دریافت آزمون‌ها" },
      { status: 500 }
    );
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

    if (action === "save_item") {
      const id = String(body.id ?? "").trim();
      const levelId = Math.max(1, Math.min(5, Number(body.level_id) || 1));
      const examType = String(body.exam_type ?? "").trim();
      const title = String(body.title ?? "").trim();
      const maxScore = Math.max(1, Math.min(100, Number(body.max_score) || 20));
      const description = String(body.description ?? "").trim() || null;
      const sortOrder = Math.max(0, Number(body.sort_order) || 0);

      if (!title) {
        return NextResponse.json({ error: "عنوان آیتم آزمون الزامی است." }, { status: 400 });
      }
      if (examType !== "midterm" && examType !== "final") {
        return NextResponse.json(
          { error: "نوع آزمون باید میان‌ترم (midterm) یا پایان‌ترم (final) باشد." },
          { status: 400 }
        );
      }

      if (id && UUID_REGEX.test(id)) {
        const { data, error } = await supabaseAdmin
          .from("level_exam_items")
          .update({
            level_id: levelId,
            exam_type: examType,
            title,
            max_score: maxScore,
            description,
            sort_order: sortOrder,
          })
          .eq("id", id)
          .select("*")
          .single();

        if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
        }
        return NextResponse.json({ ok: true, item: data });
      }

      const { data, error } = await supabaseAdmin
        .from("level_exam_items")
        .insert({
          level_id: levelId,
          exam_type: examType,
          title,
          max_score: maxScore,
          description,
          sort_order: sortOrder,
        })
        .select("*")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, item: data });
    }

    if (action === "delete_item") {
      const id = String(body.id ?? "").trim();
      if (!UUID_REGEX.test(id)) {
        return NextResponse.json({ error: "شناسه آیتم آزمون نامعتبر است." }, { status: 400 });
      }

      await supabaseAdmin
        .from("athlete_exam_scores")
        .delete()
        .eq("exam_item_id", id);

      const { error } = await supabaseAdmin
        .from("level_exam_items")
        .delete()
        .eq("id", id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "save_scores_bulk") {
      const termId = await resolveTermId(
        supabaseAdmin,
        String(body.term_id ?? "").trim()
      );
      const entries = Array.isArray(body.entries)
        ? (body.entries as Record<string, unknown>[])
        : [];

      if (entries.length === 0) {
        return NextResponse.json(
          { error: "هیچ نمره‌ای برای ثبت ارسال نشده است." },
          { status: 400 }
        );
      }

      const nowIso = new Date().toISOString();
      let savedCount = 0;

      for (const entry of entries) {
        const athleteId = String(entry.athlete_id ?? "").trim();
        const examItemId = String(entry.exam_item_id ?? "").trim();
        const rawScore = Number(entry.score);
        const notes = String(entry.notes ?? "").trim() || null;

        if (!UUID_REGEX.test(athleteId) || !UUID_REGEX.test(examItemId)) continue;
        if (Number.isNaN(rawScore) || rawScore < 0) continue;

        const { data: existing } = await supabaseAdmin
          .from("athlete_exam_scores")
          .select("id")
          .eq("term_id", termId)
          .eq("athlete_id", athleteId)
          .eq("exam_item_id", examItemId)
          .maybeSingle();

        if (existing?.id) {
          const { error: updErr } = await supabaseAdmin
            .from("athlete_exam_scores")
            .update({
              score: rawScore,
              notes,
              evaluated_by: actorProfileId,
              evaluated_at: nowIso,
            })
            .eq("id", existing.id);

          if (updErr) {
            return NextResponse.json({ error: updErr.message }, { status: 500 });
          }
        } else {
          const { error: insErr } = await supabaseAdmin
            .from("athlete_exam_scores")
            .insert({
              term_id: termId,
              athlete_id: athleteId,
              exam_item_id: examItemId,
              score: rawScore,
              notes,
              evaluated_by: actorProfileId,
              evaluated_at: nowIso,
            });

          if (insErr) {
            return NextResponse.json({ error: insErr.message }, { status: 500 });
          }
        }
        savedCount += 1;
      }

      return NextResponse.json({ ok: true, savedCount });
    }

    return NextResponse.json({ error: "عملیات نامعتبر است." }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در ثبت آزمون" },
      { status: 500 }
    );
  }
}
