import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_TYPES = new Set([
  "weekly_term",
  "nutrition_tip",
  "motivational_quote",
  "coach_feedback_preset",
]);

const VALID_TONES = new Set(["positive", "attention", "health", "neutral"]);

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

async function getActiveActor(
  supabase: ServiceClient,
  actorProfileId: string
): Promise<{ id: string; role: string } | null> {
  if (!UUID_REGEX.test(actorProfileId)) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();

  if (!data || data.is_active === false) return null;
  return { id: data.id, role: String(data.role || "").toLowerCase() };
}

function parseLevelId(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "" || raw === "all") {
    return null;
  }
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}

export async function GET(req: NextRequest) {
  try {
    const supabase = getServiceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور کامل نیست." },
        { status: 500 }
      );
    }

    const sp = req.nextUrl.searchParams;
    const mode = String(sp.get("mode") ?? "admin").trim();
    const actorProfileId = String(sp.get("actorProfileId") ?? "").trim();
    const actor = await getActiveActor(supabase, actorProfileId);

    if (!actor) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 401 });
    }

    const isAdmin = actor.role === "admin" || actor.role === "manager";
    const isCoach = actor.role === "coach" || actor.role === "instructor";

    if (mode === "presets") {
      if (!isAdmin && !isCoach) {
        return NextResponse.json(
          { error: "فقط مربی یا مدیر مجاز است." },
          { status: 403 }
        );
      }

      const levelId = parseLevelId(sp.get("level_id"));
      const { data, error } = await supabase
        .from("athlete_engagement_contents")
        .select("id, title, body, tone, target_level_id, sort_order")
        .eq("content_type", "coach_feedback_preset")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      const presets = (
        (data ?? []) as {
          id: string;
          title: string;
          body: string;
          tone: string;
          target_level_id: number | null;
          sort_order: number;
        }[]
      ).filter(
        (p) =>
          p.target_level_id === null ||
          levelId === null ||
          p.target_level_id === levelId
      );

      return NextResponse.json(
        { ok: true, presets },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!isAdmin) {
      return NextResponse.json({ error: "فقط مدیر مجاز است." }, { status: 403 });
    }

    const [contentsRes, settingsRes, usageRes, awardsRes] = await Promise.all([
      supabase
        .from("athlete_engagement_contents")
        .select(
          "id, content_type, title, subtitle, body, tone, target_level_id, sort_order, is_active, created_at, updated_at"
        )
        .order("content_type", { ascending: true })
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("athlete_engagement_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle(),
      supabase
        .from("session_evaluations")
        .select("feedback_preset_id")
        .not("feedback_preset_id", "is", null),
      supabase
        .from("athlete_badge_awards")
        .select("id", { count: "exact", head: true }),
    ]);

    if (contentsRes.error) {
      return NextResponse.json(
        { error: contentsRes.error.message },
        { status: 500 }
      );
    }

    const usageMap = new Map<string, number>();
    if (!usageRes.error && Array.isArray(usageRes.data)) {
      for (const row of usageRes.data as { feedback_preset_id: string | null }[]) {
        if (!row.feedback_preset_id) continue;
        usageMap.set(
          row.feedback_preset_id,
          (usageMap.get(row.feedback_preset_id) ?? 0) + 1
        );
      }
    }

    const contents = (
      (contentsRes.data ?? []) as {
        id: string;
        content_type: string;
        title: string;
        subtitle: string | null;
        body: string;
        tone: string;
        target_level_id: number | null;
        sort_order: number;
        is_active: boolean;
        created_at: string;
        updated_at: string;
      }[]
    ).map((c) => ({
      ...c,
      usage_count: usageMap.get(c.id) ?? 0,
    }));

    return NextResponse.json(
      {
        ok: true,
        contents,
        settings: settingsRes.data ?? {
          id: 1,
          show_streak: true,
          show_rank: true,
          show_badges: true,
          show_feedback: true,
          show_weekly_term: true,
          show_nutrition_tips: true,
          show_daily_quote: true,
          badge_streak_target: 3,
          badge_high_score_min: 4,
          badge_high_score_count: 2,
          badge_attendance_target: 5,
          badge_bonus_xp: 25,
        },
        total_awarded_badges: awardsRes.count ?? 0,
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

export async function POST(req: NextRequest) {
  try {
    const supabase = getServiceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور کامل نیست." },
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

    const actor = await getActiveActor(
      supabase,
      String(body.actorProfileId ?? "").trim()
    );
    if (!actor || (actor.role !== "admin" && actor.role !== "manager")) {
      return NextResponse.json({ error: "فقط مدیر مجاز است." }, { status: 403 });
    }

    const action = String(body.action ?? "").trim();

    if (action === "sync_badges") {
      const { data, error } = await supabase.rpc(
        "sync_all_active_athlete_badges"
      );
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, newly_awarded: Number(data ?? 0) });
    }

    if (action === "update_settings") {
      const s = (body.settings ?? {}) as Record<string, unknown>;
      const payload = {
        id: 1,
        show_streak: Boolean(s.show_streak ?? true),
        show_rank: Boolean(s.show_rank ?? true),
        show_badges: Boolean(s.show_badges ?? true),
        show_feedback: Boolean(s.show_feedback ?? true),
        show_weekly_term: Boolean(s.show_weekly_term ?? true),
        show_nutrition_tips: Boolean(s.show_nutrition_tips ?? true),
        show_daily_quote: Boolean(s.show_daily_quote ?? true),
        badge_streak_target: Math.max(
          1,
          Math.round(Number(s.badge_streak_target) || 3)
        ),
        badge_high_score_min: Math.max(
          1,
          Math.min(5, Math.round(Number(s.badge_high_score_min) || 4))
        ),
        badge_high_score_count: Math.max(
          1,
          Math.round(Number(s.badge_high_score_count) || 2)
        ),
        badge_attendance_target: Math.max(
          1,
          Math.round(Number(s.badge_attendance_target) || 5)
        ),
        badge_bonus_xp: Math.max(0, Math.round(Number(s.badge_bonus_xp) || 0)),
        updated_by: actor.id,
      };

      const { error } = await supabase
        .from("athlete_engagement_settings")
        .upsert(payload, { onConflict: "id" });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      const syncRes = await supabase.rpc("sync_all_active_athlete_badges");
      return NextResponse.json({
        ok: true,
        newly_awarded: !syncRes.error ? Number(syncRes.data ?? 0) : 0,
      });
    }

    if (action === "create_content") {
      const contentType = String(body.content_type ?? "").trim();
      const title = String(body.title ?? "").trim();
      const contentBody = String(body.body ?? "").trim();
      const toneRaw = String(body.tone ?? "neutral").trim();

      if (!VALID_TYPES.has(contentType)) {
        return NextResponse.json(
          { error: "نوع محتوا نامعتبر است." },
          { status: 400 }
        );
      }
      if (!title || !contentBody) {
        return NextResponse.json(
          { error: "عنوان و متن اصلی الزامی هستند." },
          { status: 400 }
        );
      }

      const { data, error } = await supabase
        .from("athlete_engagement_contents")
        .insert({
          content_type: contentType,
          title,
          subtitle: body.subtitle ? String(body.subtitle).trim() || null : null,
          body: contentBody,
          tone: VALID_TONES.has(toneRaw) ? toneRaw : "neutral",
          target_level_id: parseLevelId(body.target_level_id),
          sort_order: Math.max(0, Math.round(Number(body.sort_order) || 0)),
          is_active: body.is_active !== false,
          created_by: actor.id,
        })
        .select("id")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, id: data?.id });
    }

    if (action === "update_content") {
      const id = String(body.id ?? "").trim();
      if (!UUID_REGEX.test(id)) {
        return NextResponse.json(
          { error: "شناسه محتوا نامعتبر است." },
          { status: 400 }
        );
      }

      const patch: Record<string, unknown> = {};
      if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
      if (typeof body.title === "string" && body.title.trim()) {
        patch.title = body.title.trim();
      }
      if (body.subtitle !== undefined) {
        patch.subtitle = body.subtitle
          ? String(body.subtitle).trim() || null
          : null;
      }
      if (typeof body.body === "string" && body.body.trim()) {
        patch.body = body.body.trim();
      }
      if (typeof body.tone === "string" && VALID_TONES.has(body.tone)) {
        patch.tone = body.tone;
      }
      if (body.target_level_id !== undefined) {
        patch.target_level_id = parseLevelId(body.target_level_id);
      }
      if (body.sort_order !== undefined) {
        patch.sort_order = Math.max(0, Math.round(Number(body.sort_order) || 0));
      }

      const { error } = await supabase
        .from("athlete_engagement_contents")
        .update(patch)
        .eq("id", id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "delete_content") {
      const id = String(body.id ?? "").trim();
      if (!UUID_REGEX.test(id)) {
        return NextResponse.json(
          { error: "شناسه محتوا نامعتبر است." },
          { status: 400 }
        );
      }

      const { error } = await supabase
        .from("athlete_engagement_contents")
        .delete()
        .eq("id", id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "عملیات نامعتبر است." }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای سرور" },
      { status: 500 }
    );
  }
}
