import { NextRequest, NextResponse } from "next/server";
import { createClient, SupabaseClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const FALLBACK_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_ROLES = new Set(["admin", "manager", "coach", "instructor"]);

function getSupabaseAdmin(): SupabaseClient | null {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function resolveTermId(
  supabaseAdmin: SupabaseClient,
  rawTermId?: string | null
): Promise<string> {
  const candidate = String(rawTermId ?? "").trim();
  if (candidate && UUID_REGEX.test(candidate)) {
    return candidate;
  }

  const { data: activeTerm } = await supabaseAdmin
    .from("terms")
    .select("id")
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (activeTerm?.id && UUID_REGEX.test(String(activeTerm.id))) {
    return String(activeTerm.id);
  }

  const { data: anyTerm } = await supabaseAdmin
    .from("terms")
    .select("id")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return anyTerm?.id ? String(anyTerm.id) : FALLBACK_TERM_ID;
}

async function verifyActor(
  supabaseAdmin: SupabaseClient,
  actorProfileId: string
): Promise<{ ok: boolean; role?: string; error?: string }> {
  if (!actorProfileId || !UUID_REGEX.test(actorProfileId)) {
    return { ok: false, error: "شناسه کاربر نامعتبر است." };
  }

  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: "حساب کاربری یافت نشد." };
  }

  if (data.is_active === false) {
    return { ok: false, error: "حساب کاربری غیرفعال است." };
  }

  const role = String(data.role ?? "").toLowerCase();
  if (!ALLOWED_ROLES.has(role)) {
    return { ok: false, error: "شما دسترسی لازم برای مدیریت آزمون‌ها را ندارید." };
  }

  return { ok: true, role };
}

export async function GET(req: NextRequest) {
  try {
    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات اتصال به Supabase ناقص است." },
        { status: 500 }
      );
    }

    const { searchParams } = new URL(req.url);
    const actorProfileId = String(
      searchParams.get("actorProfileId") ?? ""
    ).trim();
    const auth = await verifyActor(supabaseAdmin, actorProfileId);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: 403 });
    }

    const levelId = Math.min(
      5,
      Math.max(1, Number(searchParams.get("level_id") ?? 1) || 1)
    );
    const rawExamType = String(searchParams.get("exam_type") ?? "midterm");
    const examType: "midterm" | "final" =
      rawExamType === "final" ? "final" : "midterm";
    const termId = await resolveTermId(
      supabaseAdmin,
      searchParams.get("term_id")
    );

    const [itemsRes, athletesRes] = await Promise.all([
      supabaseAdmin
        .from("level_exam_items")
        .select("id, level_id, exam_type, title, max_score, sort_order")
        .eq("level_id", levelId)
        .eq("exam_type", examType)
        .order("sort_order", { ascending: true })
        .order("title", { ascending: true }),
      supabaseAdmin
        .from("profiles")
        .select("id, full_name, phone")
        .eq("role", "athlete")
        .eq("is_active", true)
        .order("full_name", { ascending: true }),
    ]);

    if (itemsRes.error) {
      return NextResponse.json(
        { error: itemsRes.error.message },
        { status: 500 }
      );
    }

    if (athletesRes.error) {
      return NextResponse.json(
        { error: athletesRes.error.message },
        { status: 500 }
      );
    }

    const items = itemsRes.data ?? [];
    const itemIds = items.map((i: { id: string }) => i.id);

    let scores: unknown[] = [];
    if (itemIds.length > 0) {
      const scoresRes = await supabaseAdmin
        .from("athlete_exam_scores")
        .select("id, term_id, athlete_id, exam_item_id, score, notes")
        .eq("term_id", termId)
        .in("exam_item_id", itemIds);

      if (scoresRes.error) {
        return NextResponse.json(
          { error: scoresRes.error.message },
          { status: 500 }
        );
      }
      scores = scoresRes.data ?? [];
    }

    return NextResponse.json({
      term_id: termId,
      level_id: levelId,
      exam_type: examType,
      items,
      athletes: athletesRes.data ?? [],
      scores,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "خطای غیرمنتظره در دریافت آزمون‌ها.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabaseAdmin = getSupabaseAdmin();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات اتصال به Supabase ناقص است." },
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
    const auth = await verifyActor(supabaseAdmin, actorProfileId);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: 403 });
    }

    const action = String(body.action ?? "").trim();

    if (action === "create_item") {
      const title = String(body.title ?? "").trim();
      const levelId = Math.min(
        5,
        Math.max(1, Number(body.level_id ?? 1) || 1)
      );
      const examType = body.exam_type === "final" ? "final" : "midterm";
      const maxScore = Math.min(
        1000,
        Math.max(1, Number(body.max_score ?? 20) || 20)
      );

      if (!title) {
        return NextResponse.json(
          { error: "عنوان آیتم آزمون الزامی است." },
          { status: 400 }
        );
      }

      const { data, error } = await supabaseAdmin
        .from("level_exam_items")
        .insert({
          level_id: levelId,
          exam_type: examType,
          title,
          max_score: maxScore,
          sort_order: 0,
        })
        .select("id, level_id, exam_type, title, max_score, sort_order")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, item: data });
    }

    if (action === "delete_item") {
      const itemId = String(body.id ?? "").trim();
      if (!UUID_REGEX.test(itemId)) {
        return NextResponse.json(
          { error: "شناسه آیتم آزمون نامعتبر است." },
          { status: 400 }
        );
      }

      const { error } = await supabaseAdmin
        .from("level_exam_items")
        .delete()
        .eq("id", itemId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "save_scores_bulk") {
      const termId = await resolveTermId(
        supabaseAdmin,
        String(body.term_id ?? "")
      );
      const athleteId = String(body.athlete_id ?? "").trim();
      const rawScores = Array.isArray(body.scores) ? body.scores : [];

      if (!UUID_REGEX.test(athleteId)) {
        return NextResponse.json(
          { error: "شناسه ورزشکار نامعتبر است." },
          { status: 400 }
        );
      }

      const validEntries = rawScores
        .map((row) => {
          const r = (row ?? {}) as Record<string, unknown>;
          const examItemId = String(r.exam_item_id ?? "").trim();
          const score = Number(r.score);
          const notes =
            typeof r.notes === "string" && r.notes.trim()
              ? r.notes.trim()
              : null;

          if (!UUID_REGEX.test(examItemId) || !Number.isFinite(score) || score < 0) {
            return null;
          }
          return {
            term_id: termId,
            athlete_id: athleteId,
            exam_item_id: examItemId,
            score,
            notes,
            graded_by: actorProfileId,
          };
        })
        .filter(Boolean) as {
        term_id: string;
        athlete_id: string;
        exam_item_id: string;
        score: number;
        notes: string | null;
        graded_by: string;
      }[];

      if (validEntries.length === 0) {
        return NextResponse.json(
          { error: "هیچ نمره معتبری برای ثبت ارسال نشده است." },
          { status: 400 }
        );
      }

      const { error } = await supabaseAdmin
        .from("athlete_exam_scores")
        .upsert(validEntries, {
          onConflict: "term_id,athlete_id,exam_item_id",
        });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, count: validEntries.length });
    }

    if (action === "delete_score") {
      const scoreId = String(body.id ?? "").trim();
      const termId = await resolveTermId(
        supabaseAdmin,
        String(body.term_id ?? "")
      );
      const athleteId = String(body.athlete_id ?? "").trim();
      const examItemId = String(body.exam_item_id ?? "").trim();

      if (scoreId && UUID_REGEX.test(scoreId)) {
        const { error } = await supabaseAdmin
          .from("athlete_exam_scores")
          .delete()
          .eq("id", scoreId);

        if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
        }
        return NextResponse.json({ ok: true });
      }

      if (!UUID_REGEX.test(athleteId) || !UUID_REGEX.test(examItemId)) {
        return NextResponse.json(
          { error: "شناسه نمره یا ورزشکار/آیتم نامعتبر است." },
          { status: 400 }
        );
      }

      const { error } = await supabaseAdmin
        .from("athlete_exam_scores")
        .delete()
        .eq("term_id", termId)
        .eq("athlete_id", athleteId)
        .eq("exam_item_id", examItemId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "clear_athlete_scores") {
      const termId = await resolveTermId(
        supabaseAdmin,
        String(body.term_id ?? "")
      );
      const athleteId = String(body.athlete_id ?? "").trim();
      const examType = String(body.exam_type ?? "").trim();

      if (!UUID_REGEX.test(athleteId)) {
        return NextResponse.json(
          { error: "شناسه ورزشکار نامعتبر است." },
          { status: 400 }
        );
      }

      if (examType === "midterm" || examType === "final") {
        const { data: items, error: itemErr } = await supabaseAdmin
          .from("level_exam_items")
          .select("id")
          .eq("exam_type", examType);

        if (itemErr) {
          return NextResponse.json({ error: itemErr.message }, { status: 500 });
        }

        const itemIds = (items ?? []).map((x: { id: string }) => x.id);
        if (itemIds.length > 0) {
          const { error } = await supabaseAdmin
            .from("athlete_exam_scores")
            .delete()
            .eq("term_id", termId)
            .eq("athlete_id", athleteId)
            .in("exam_item_id", itemIds);

          if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
          }
        }
        return NextResponse.json({ ok: true });
      }

      const { error } = await supabaseAdmin
        .from("athlete_exam_scores")
        .delete()
        .eq("term_id", termId)
        .eq("athlete_id", athleteId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(
      { error: "اکشن درخواستی پشتیبانی نمی‌شود." },
      { status: 400 }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "خطای غیرمنتظره در ثبت آزمون.",
      },
      { status: 500 }
    );
  }
}
