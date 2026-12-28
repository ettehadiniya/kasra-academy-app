import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RawQuestion = {
  id: string;
  question_text: string;
  question_type: string;
  options: unknown;
  sort_order: number;
  is_required: boolean;
};

type RawSurvey = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  target_audience: string;
  is_active: boolean;
  is_anonymous: boolean;
  created_at: string;
  survey_questions?: RawQuestion[] | null;
};

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// دریافت نظرسنجی‌ها (همه برای مدیر، فقط فعال‌ها برای والدین و ورزشکاران)
export async function GET(req: NextRequest) {
  try {
    const supabase = getServiceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات سرور ناقص است." },
        { status: 500 }
      );
    }

    const sp = req.nextUrl.searchParams;
    const actorProfileId = String(sp.get("actorProfileId") ?? "").trim();
    if (!actorProfileId) {
      return NextResponse.json(
        { error: "شناسه کاربری الزامی است." },
        { status: 401 }
      );
    }

    const { data: actor } = await supabase
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    if (!actor || actor.is_active === false) {
      return NextResponse.json(
        { error: "دسترسی غیرمجاز است." },
        { status: 403 }
      );
    }

    const role = String(actor.role || "").toLowerCase();
    const isAdmin = role === "admin" || role === "manager";

    if (!isAdmin && role !== "parent" && role !== "athlete") {
      return NextResponse.json(
        { ok: true, surveys: [] },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    let query = supabase
      .from("surveys")
      .select(
        `
        id, title, description, category, target_audience, is_active, is_anonymous, created_at,
        survey_questions (id, question_text, question_type, options, sort_order, is_required)
      `
      )
      .order("created_at", { ascending: false });

    if (!isAdmin) {
      query = query
        .eq("is_active", true)
        .in("target_audience", [role, "both"]);
    }

    const { data: surveys, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // بررسی اینکه کاربر فعلی به کدام نظرسنجی‌ها قبلاً پاسخ داده است
    const { data: myResponses } = await supabase
      .from("survey_responses")
      .select("survey_id")
      .eq("respondent_id", actorProfileId);

    const answeredSet = new Set(
      ((myResponses ?? []) as { survey_id: string }[]).map((r) => r.survey_id)
    );

    const normalized = ((surveys ?? []) as RawSurvey[]).map((s) => ({
      ...s,
      already_answered: answeredSet.has(s.id),
      survey_questions: Array.isArray(s.survey_questions)
        ? [...s.survey_questions].sort(
            (a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0)
          )
        : [],
    }));

    return NextResponse.json(
      { ok: true, surveys: normalized },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای سرور" },
      { status: 500 }
    );
  }
}

// ایجاد نظرسنجی جدید، تغییر وضعیت فعال/غیرفعال یا حذف (فقط مدیر)
export async function POST(req: NextRequest) {
  try {
    const supabase = getServiceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات سرور ناقص است." },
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
    const { data: actor } = await supabase
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    const role = String(actor?.role || "").toLowerCase();
    if (!actor || actor.is_active === false || (role !== "admin" && role !== "manager")) {
      return NextResponse.json({ error: "فقط مدیر مجاز است." }, { status: 403 });
    }

    // تغییر وضعیت فعال/غیرفعال
    if (body.action === "toggle" && body.survey_id) {
      const { error } = await supabase
        .from("surveys")
        .update({ is_active: Boolean(body.is_active) })
        .eq("id", String(body.survey_id));

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    // حذف نظرسنجی
    if (body.action === "delete" && body.survey_id) {
      const { error } = await supabase
        .from("surveys")
        .delete()
        .eq("id", String(body.survey_id));

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    // ساخت نظرسنجی جدید
    const title = String(body.title ?? "").trim();
    const rawQuestions = Array.isArray(body.questions) ? body.questions : [];
    const validQuestions = (
      rawQuestions as {
        question_text?: unknown;
        question_type?: unknown;
        options?: unknown;
        is_required?: unknown;
      }[]
    ).filter((q) => String(q.question_text ?? "").trim().length > 0);

    if (!title || validQuestions.length === 0) {
      return NextResponse.json(
        { error: "عنوان نظرسنجی و حداقل یک سوال الزامی است." },
        { status: 400 }
      );
    }

    const { data: created, error: createErr } = await supabase
      .from("surveys")
      .insert({
        title,
        description: body.description ? String(body.description).trim() : null,
        category: String(body.category || "general"),
        target_audience: String(body.target_audience || "both"),
        is_active: Boolean(body.is_active ?? true),
        is_anonymous: Boolean(body.is_anonymous ?? false),
        created_by: actorProfileId,
      })
      .select("id")
      .single();

    if (createErr || !created) {
      return NextResponse.json(
        { error: createErr?.message || "خطا در ایجاد نظرسنجی." },
        { status: 500 }
      );
    }

    const qRows = validQuestions.map((q, idx) => ({
      survey_id: created.id,
      question_text: String(q.question_text ?? "").trim(),
      question_type: String(q.question_type || "rating_5"),
      options: Array.isArray(q.options) ? q.options : [],
      sort_order: idx + 1,
      is_required: q.is_required !== false,
    }));

    const { error: qErr } = await supabase
      .from("survey_questions")
      .insert(qRows);

    if (qErr) {
      // جلوگیری از باقی‌ماندن نظرسنجی بدون سوال
      await supabase.from("surveys").delete().eq("id", created.id);
      return NextResponse.json({ error: qErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, survey_id: created.id });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای سرور" },
      { status: 500 }
    );
  }
}

// ثبت پاسخ توسط والدین یا ورزشکار
export async function PUT(req: NextRequest) {
  try {
    const supabase = getServiceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات سرور ناقص است." },
        { status: 500 }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    const actorProfileId = String(body?.actorProfileId ?? "").trim();
    const surveyId = String(body?.survey_id ?? "").trim();
    const answers = Array.isArray(body?.answers) ? body.answers : [];

    if (!actorProfileId || !surveyId || answers.length === 0) {
      return NextResponse.json(
        { error: "اطلاعات پاسخ ناقص است." },
        { status: 400 }
      );
    }

    const { data: actor } = await supabase
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    if (!actor || actor.is_active === false) {
      return NextResponse.json({ error: "کاربر یافت نشد." }, { status: 401 });
    }

    // پیدا کردن خودکار کلاس و مربی مرتبط با ورزشکار (یا فرزند ولی) برای گزارش تفصیلی
    let targetAthleteId: string | null =
      actor.role === "athlete" ? actor.id : null;
    if (actor.role === "parent") {
      const { data: child } = await supabase
        .from("profiles")
        .select("id")
        .eq("parent_id", actor.id)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();
      targetAthleteId = child?.id ?? null;
    }

    let classId: string | null = null;
    let coachId: string | null = null;
    if (targetAthleteId) {
      const { data: enr } = await supabase
        .from("enrollments")
        .select("class_id, classes:class_id (coach_id)")
        .eq("athlete_id", targetAthleteId)
        .eq("enrollment_status", "active")
        .limit(1)
        .maybeSingle();

      if (enr) {
        classId = (enr as { class_id?: string | null }).class_id ?? null;
        const rawClasses = (
          enr as {
            classes?:
              | { coach_id?: string | null }
              | { coach_id?: string | null }[]
              | null;
          }
        ).classes;
        const cls = Array.isArray(rawClasses) ? rawClasses[0] : rawClasses;
        coachId = cls?.coach_id ?? null;
      }
    }

    const { data: resp, error: respErr } = await supabase
      .from("survey_responses")
      .insert({
        survey_id: surveyId,
        respondent_id: actorProfileId,
        respondent_role: actor.role,
        class_id: classId,
        coach_id: coachId,
      })
      .select("id")
      .single();

    if (respErr || !resp) {
      if (respErr?.code === "23505") {
        return NextResponse.json(
          { error: "شما قبلاً در این نظرسنجی شرکت کرده‌اید." },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: respErr?.message || "خطا در ثبت پاسخ." },
        { status: 500 }
      );
    }

    const answerRows = (
      answers as {
        question_id: string;
        rating_value?: number | null;
        choice_value?: string | null;
        text_value?: string | null;
      }[]
    ).map((a) => {
      const validRating =
        typeof a.rating_value === "number" &&
        Number.isInteger(a.rating_value) &&
        a.rating_value >= 1 &&
        a.rating_value <= 5
          ? a.rating_value
          : null;

      return {
        response_id: resp.id,
        question_id: a.question_id,
        rating_value: validRating,
        choice_value: a.choice_value ? String(a.choice_value) : null,
        text_value: a.text_value ? String(a.text_value).trim() || null : null,
      };
    });

    const { error: ansErr } = await supabase
      .from("survey_answers")
      .insert(answerRows);

    if (ansErr) {
      // جلوگیری از ثبت مشارکت ناقص و قفل شدن امکان ارسال مجدد
      await supabase.from("survey_responses").delete().eq("id", resp.id);
      return NextResponse.json({ error: ansErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای سرور" },
      { status: 500 }
    );
  }
}
