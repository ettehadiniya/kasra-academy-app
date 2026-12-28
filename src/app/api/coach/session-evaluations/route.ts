import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// ضریب XP به ازای هر امتیاز یادگیری (مثلاً نمره ۵ = ۲۵ XP)
const XP_PER_SCORE_POINT = 5;

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

function getTehranTodayIso(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

async function assertCanAccessClass(
  supabase: ServiceClient,
  actorProfileId: string,
  classId: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!UUID_REGEX.test(actorProfileId) || !UUID_REGEX.test(classId)) {
    return { ok: false, status: 400, error: "شناسه کاربر یا کلاس نامعتبر است." };
  }

  const [actorRes, classRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle(),
    supabase
      .from("classes")
      .select("id, coach_id, assistant_coach_id")
      .eq("id", classId)
      .maybeSingle(),
  ]);

  const actor = actorRes.data;
  if (!actor || actor.is_active === false) {
    return { ok: false, status: 403, error: "دسترسی غیرمجاز است." };
  }

  const role = String(actor.role || "").toLowerCase();
  if (role === "admin" || role === "manager") {
    return { ok: true };
  }

  if (role === "coach" || role === "instructor") {
    const cls = classRes.data;
    if (
      cls &&
      (cls.coach_id === actorProfileId ||
        cls.assistant_coach_id === actorProfileId)
    ) {
      return { ok: true };
    }
    return { ok: false, status: 403, error: "شما مربی این کلاس نیستید." };
  }

  return { ok: false, status: 403, error: "دسترسی فقط برای مربی یا مدیر مجاز است." };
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
    const actorProfileId = String(sp.get("actorProfileId") ?? "").trim();
    const classId = String(sp.get("classId") ?? "").trim();
    const sessionNumber = Number(sp.get("sessionNumber"));

    if (!Number.isInteger(sessionNumber) || sessionNumber < 1 || sessionNumber > 24) {
      return NextResponse.json(
        { error: "شماره جلسه باید بین ۱ تا ۲۴ باشد." },
        { status: 400 }
      );
    }

    const auth = await assertCanAccessClass(supabase, actorProfileId, classId);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { data, error } = await supabase
      .from("session_evaluations")
      .select(
        "id, athlete_id, class_id, session_number, eval_date, learning_score, xp_awarded, note, feedback_preset_id, updated_at"
      )
      .eq("class_id", classId)
      .eq("session_number", sessionNumber);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { ok: true, evaluations: data ?? [] },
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

    const actorProfileId = String(body.actorProfileId ?? "").trim();
    const classId = String(body.classId ?? "").trim();
    const athleteId = String(body.athleteId ?? "").trim();
    const sessionNumber = Number(body.sessionNumber);

    if (!UUID_REGEX.test(athleteId)) {
      return NextResponse.json(
        { error: "شناسه ورزشکار نامعتبر است." },
        { status: 400 }
      );
    }
    if (!Number.isInteger(sessionNumber) || sessionNumber < 1 || sessionNumber > 24) {
      return NextResponse.json(
        { error: "شماره جلسه باید بین ۱ تا ۲۴ باشد." },
        { status: 400 }
      );
    }

    const auth = await assertCanAccessClass(supabase, actorProfileId, classId);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const hasScore = Object.prototype.hasOwnProperty.call(body, "score");
    const hasNote = Object.prototype.hasOwnProperty.call(body, "note");
    const hasPreset = Object.prototype.hasOwnProperty.call(
      body,
      "feedbackPresetId"
    );

    if (!hasScore && !hasNote && !hasPreset) {
      return NextResponse.json(
        { error: "حداقل یکی از موارد نمره یا بازخورد باید ارسال شود." },
        { status: 400 }
      );
    }

    let parsedScore: number | null = null;
    if (hasScore && body.score !== null && body.score !== undefined && body.score !== "") {
      const s = Number(body.score);
      if (!Number.isInteger(s) || s < 1 || s > 5) {
        return NextResponse.json(
          { error: "نمره یادگیری باید عدد صحیح بین ۱ تا ۵ باشد." },
          { status: 400 }
        );
      }
      parsedScore = s;
    }

    let validPresetId: string | null = null;
    if (hasPreset && body.feedbackPresetId) {
      const candidate = String(body.feedbackPresetId).trim();
      if (UUID_REGEX.test(candidate)) {
        const { data: presetRow } = await supabase
          .from("athlete_engagement_contents")
          .select("id")
          .eq("id", candidate)
          .eq("content_type", "coach_feedback_preset")
          .maybeSingle();
        validPresetId = presetRow?.id ?? null;
      }
    }

    const rawDate = String(body.evalDate ?? "").trim().slice(0, 10);
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : getTehranTodayIso();

    const { data: existing } = await supabase
      .from("session_evaluations")
      .select(
        "id, learning_score, xp_awarded, note, feedback_preset_id, eval_date"
      )
      .eq("class_id", classId)
      .eq("athlete_id", athleteId)
      .eq("session_number", sessionNumber)
      .maybeSingle();

    const nextScore = hasScore
      ? parsedScore
      : existing?.learning_score ?? null;
    const nextXp = hasScore
      ? parsedScore !== null
        ? parsedScore * XP_PER_SCORE_POINT
        : 0
      : Number(existing?.xp_awarded ?? 0);
    const nextNote = hasNote
      ? body.note
        ? String(body.note).trim() || null
        : null
      : existing?.note ?? null;
    const nextPresetId = hasPreset
      ? validPresetId
      : existing?.feedback_preset_id ?? null;

    const { data: saved, error: saveErr } = await supabase
      .from("session_evaluations")
      .upsert(
        {
          class_id: classId,
          athlete_id: athleteId,
          session_number: sessionNumber,
          eval_date: validDate || existing?.eval_date || getTehranTodayIso(),
          learning_score: nextScore,
          xp_awarded: nextXp,
          note: nextNote,
          feedback_preset_id: nextPresetId,
          recorded_by: actorProfileId,
        },
        { onConflict: "class_id,athlete_id,session_number" }
      )
      .select(
        "id, athlete_id, class_id, session_number, eval_date, learning_score, xp_awarded, note, feedback_preset_id, updated_at"
      )
      .single();

    if (saveErr || !saved) {
      return NextResponse.json(
        { error: saveErr?.message || "خطا در ذخیره ارزیابی جلسه." },
        { status: 500 }
      );
    }

    // همگام‌سازی XP جلسه در xp_ledger بدون ثبت ردیف تکراری
    let xpLedgerWarning: string | null = null;
    if (hasScore) {
      const { data: existingLedger } = await supabase
        .from("xp_ledger")
        .select("id")
        .eq("athlete_id", athleteId)
        .eq("source_type", "session_evaluation")
        .eq("reference_id", saved.id)
        .maybeSingle();

      if (nextXp > 0) {
        const desc = `امتیاز یادگیری جلسه ${sessionNumber} (${nextScore} از ۵)`;
        if (existingLedger?.id) {
          const { error: ledErr } = await supabase
            .from("xp_ledger")
            .update({ points: nextXp, description: desc })
            .eq("id", existingLedger.id);
          if (ledErr) xpLedgerWarning = ledErr.message;
        } else {
          const { error: ledErr } = await supabase.from("xp_ledger").insert({
            athlete_id: athleteId,
            points: nextXp,
            source_type: "session_evaluation",
            reference_id: saved.id,
            description: desc,
          });
          if (ledErr) {
            xpLedgerWarning =
              ledErr.code === "23514"
                ? "نمره ذخیره شد، اما محدودیت CHECK روی source_type در xp_ledger مانع ثبت XP شد."
                : ledErr.message;
          }
        }
      } else if (existingLedger?.id) {
        await supabase.from("xp_ledger").delete().eq("id", existingLedger.id);
      }
    }

    return NextResponse.json({
      ok: true,
      evaluation: saved,
      xpAwarded: saved.xp_awarded,
      xpLedgerWarning,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای سرور" },
      { status: 500 }
    );
  }
}
