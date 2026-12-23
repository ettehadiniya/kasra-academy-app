import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const XP_BY_SCORE: Record<number, number> = {
  1: 10,
  2: 20,
  3: 35,
  4: 50,
  5: 75,
};

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

async function verifyStaffForClass(
  supabaseAdmin: ServiceClient,
  actorProfileId: string,
  classId: string
): Promise<{ error: NextResponse | null }> {
  if (!UUID_REGEX.test(actorProfileId)) {
    return {
      error: NextResponse.json(
        { error: "شناسه کاربر نامعتبر است." },
        { status: 401 }
      ),
    };
  }

  if (!UUID_REGEX.test(classId)) {
    return {
      error: NextResponse.json(
        { error: "شناسه کلاس نامعتبر است." },
        { status: 400 }
      ),
    };
  }

  const { data: actor, error: actorErr } = await supabaseAdmin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();

  if (actorErr || !actor || actor.is_active === false) {
    return {
      error: NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 }),
    };
  }

  const role = String(actor.role || "").toLowerCase();
  if (role === "admin" || role === "manager") {
    return { error: null };
  }

  if (role === "coach" || role === "instructor") {
    const { data: cls, error: clsErr } = await supabaseAdmin
      .from("classes")
      .select("id, coach_id, assistant_coach_id")
      .eq("id", classId)
      .maybeSingle();

    if (clsErr || !cls) {
      return {
        error: NextResponse.json(
          { error: "کلاس مورد نظر یافت نشد." },
          { status: 404 }
        ),
      };
    }

    if (
      cls.coach_id === actorProfileId ||
      cls.assistant_coach_id === actorProfileId
    ) {
      return { error: null };
    }
  }

  return {
    error: NextResponse.json(
      { error: "شما مجاز به مدیریت ارزیابی این کلاس نیستید." },
      { status: 403 }
    ),
  };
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

    const actorProfileId = String(
      req.nextUrl.searchParams.get("actorProfileId") ?? ""
    ).trim();
    const classId = String(
      req.nextUrl.searchParams.get("classId") ??
        req.nextUrl.searchParams.get("class_id") ??
        ""
    ).trim();
    const sessionNumber = Number(
      req.nextUrl.searchParams.get("sessionNumber") ??
        req.nextUrl.searchParams.get("session_number") ??
        ""
    );

    const auth = await verifyStaffForClass(
      supabaseAdmin,
      actorProfileId,
      classId
    );
    if (auth.error) return auth.error;

    if (
      !Number.isInteger(sessionNumber) ||
      sessionNumber < 1 ||
      sessionNumber > 60
    ) {
      return NextResponse.json(
        { error: "شماره جلسه نامعتبر است." },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("athlete_curriculum_assessments")
      .select("athlete_id, learning_score, xp_awarded, notes, eval_date")
      .eq("class_id", classId)
      .eq("session_number", sessionNumber);

    if (error) {
      return NextResponse.json(
        { error: `خطا در دریافت ارزیابی‌های جلسه: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { ok: true, evaluations: data ?? [] },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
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
    const classId = String(body.classId ?? body.class_id ?? "").trim();
    const athleteId = String(body.athleteId ?? body.athlete_id ?? "").trim();
    const sessionNumber = Number(body.sessionNumber ?? body.session_number);
    const evalDate =
      String(body.evalDate ?? body.eval_date ?? "").trim() ||
      new Date().toISOString().slice(0, 10);
    const score = Number(body.score);
    const note = String(body.note ?? "").trim() || null;

    if (!UUID_REGEX.test(athleteId)) {
      return NextResponse.json(
        { error: "شناسه ورزشکار نامعتبر است." },
        { status: 400 }
      );
    }

    const auth = await verifyStaffForClass(
      supabaseAdmin,
      actorProfileId,
      classId
    );
    if (auth.error) return auth.error;

    if (
      !Number.isInteger(sessionNumber) ||
      sessionNumber < 1 ||
      sessionNumber > 60
    ) {
      return NextResponse.json(
        { error: "شماره جلسه نامعتبر است." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(score) || score < 1 || score > 5) {
      return NextResponse.json(
        { error: "نمره یادگیری باید عدد صحیح بین ۱ تا ۵ باشد." },
        { status: 400 }
      );
    }

    // جلوگیری از تغییر ارزیابی پس از قفل شدن پرونده جلسه
    const { data: closure } = await supabaseAdmin
      .from("class_session_closures")
      .select("is_locked")
      .eq("class_id", classId)
      .eq("session_number", sessionNumber)
      .maybeSingle();

    if (closure?.is_locked) {
      return NextResponse.json(
        {
          error:
            "پرونده این جلسه قفل شده است؛ برای ویرایش نیاز به بازگشایی مدیر است.",
        },
        { status: 409 }
      );
    }

    const xpAwarded = XP_BY_SCORE[score] ?? 20;

    // بررسی رکورد قبلی برای جلوگیری از دوباره‌شماری XP و عدم نیاز به ON CONFLICT روی ایندکس شرطی
    const { data: prevEval } = await supabaseAdmin
      .from("athlete_curriculum_assessments")
      .select("id, xp_awarded")
      .eq("class_id", classId)
      .eq("athlete_id", athleteId)
      .eq("session_number", sessionNumber)
      .maybeSingle();

    const previousXp = Number(prevEval?.xp_awarded ?? 0);
    const deltaXp = xpAwarded - previousXp;
    const nowIso = new Date().toISOString();

    const payload = {
      class_id: classId,
      athlete_id: athleteId,
      coach_id: actorProfileId,
      evaluated_by: actorProfileId,
      session_number: sessionNumber,
      eval_period: "midterm",
      eval_date: evalDate,
      learning_score: score,
      xp_awarded: xpAwarded,
      notes: note,
      updated_at: nowIso,
    };

    const { data: savedEval, error: evalErr } = prevEval?.id
      ? await supabaseAdmin
          .from("athlete_curriculum_assessments")
          .update(payload)
          .eq("id", prevEval.id)
          .select("id, athlete_id, session_number, learning_score, xp_awarded")
          .single()
      : await supabaseAdmin
          .from("athlete_curriculum_assessments")
          .insert(payload)
          .select("id, athlete_id, session_number, learning_score, xp_awarded")
          .single();

    if (evalErr) {
      return NextResponse.json(
        { error: `خطا در ثبت ارزیابی جلسه: ${evalErr.message}` },
        { status: 500 }
      );
    }

    // اعمال اختلاف XP به athlete_profiles در صورت وجود ستون xp_points
    if (deltaXp !== 0) {
      const { data: athProf } = await supabaseAdmin
        .from("athlete_profiles")
        .select("athlete_id, xp_points")
        .eq("athlete_id", athleteId)
        .maybeSingle();

      if (
        athProf &&
        typeof (athProf as { xp_points?: unknown }).xp_points === "number"
      ) {
        const nextXp = Math.max(
          0,
          Number((athProf as { xp_points: number }).xp_points) + deltaXp
        );
        await supabaseAdmin
          .from("athlete_profiles")
          .update({ xp_points: nextXp })
          .eq("athlete_id", athleteId);
      }
    }

    return NextResponse.json(
      {
        ok: true,
        evaluation: savedEval,
        xpAwarded,
        deltaXp,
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
