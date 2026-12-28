import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ReportQuestion = {
  id: string;
  question_text: string;
  question_type: string;
  options: unknown;
  sort_order: number;
};

type ReportAnswer = {
  question_id: string;
  rating_value: number | null;
  choice_value: string | null;
  text_value: string | null;
};

type ReportResponseRow = {
  id: string;
  respondent_role: string;
  submitted_at: string;
  coach_id: string | null;
  class_id: string | null;
  respondent?: { full_name?: string | null } | { full_name?: string | null }[] | null;
  coach?: { full_name?: string | null } | { full_name?: string | null }[] | null;
  cls?:
    | { class_code?: string | null; title?: string | null }
    | { class_code?: string | null; title?: string | null }[]
    | null;
  survey_answers?: ReportAnswer[] | null;
};

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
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

    const sp = req.nextUrl.searchParams;
    const actorProfileId = String(sp.get("actorProfileId") ?? "").trim();
    const surveyId = String(sp.get("survey_id") ?? "").trim();

    if (!actorProfileId || !surveyId) {
      return NextResponse.json(
        { error: "actorProfileId و survey_id الزامی است." },
        { status: 400 }
      );
    }

    const { data: actor } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    const role = String(actor?.role || "").toLowerCase();
    if (!actor || actor.is_active === false || (role !== "admin" && role !== "manager")) {
      return NextResponse.json({ error: "فقط مدیر مجاز است." }, { status: 403 });
    }

    const [surveyRes, responsesRes] = await Promise.all([
      supabase
        .from("surveys")
        .select(
          `
          id, title, description, category, target_audience, is_anonymous, created_at,
          survey_questions (id, question_text, question_type, options, sort_order)
        `
        )
        .eq("id", surveyId)
        .single(),
      supabase
        .from("survey_responses")
        .select(
          `
          id, respondent_role, submitted_at, coach_id, class_id,
          respondent:respondent_id (full_name),
          coach:coach_id (full_name),
          cls:class_id (class_code, title),
          survey_answers (question_id, rating_value, choice_value, text_value)
        `
        )
        .eq("survey_id", surveyId)
        .order("submitted_at", { ascending: false }),
    ]);

    if (surveyRes.error || !surveyRes.data) {
      return NextResponse.json({ error: "نظرسنجی یافت نشد." }, { status: 404 });
    }
    if (responsesRes.error) {
      return NextResponse.json(
        { error: responsesRes.error.message },
        { status: 500 }
      );
    }

    const survey = surveyRes.data as {
      id: string;
      title: string;
      category: string;
      target_audience: string;
      is_anonymous: boolean;
      survey_questions?: ReportQuestion[] | null;
    };

    const responses = (responsesRes.data ?? []) as ReportResponseRow[];
    const questions = Array.isArray(survey.survey_questions)
      ? [...survey.survey_questions].sort(
          (a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0)
        )
      : [];

    // تجمیع آمار هر سوال
    const questionStats = questions.map((q) => {
      let ratingSum = 0;
      let ratingCount = 0;
      const choiceCounts: Record<string, number> = {};
      const textComments: {
        text: string;
        respondent: string;
        coach: string;
        class_code: string;
        date: string;
      }[] = [];

      for (const r of responses) {
        const answers = Array.isArray(r.survey_answers) ? r.survey_answers : [];
        const ans = answers.find((a) => a.question_id === q.id);
        if (!ans) continue;

        if (typeof ans.rating_value === "number") {
          ratingSum += ans.rating_value;
          ratingCount += 1;
        }
        if (ans.choice_value) {
          choiceCounts[ans.choice_value] =
            (choiceCounts[ans.choice_value] || 0) + 1;
        }
        if (ans.text_value) {
          const respObj = Array.isArray(r.respondent)
            ? r.respondent[0]
            : r.respondent;
          const coachObj = Array.isArray(r.coach) ? r.coach[0] : r.coach;
          const clsObj = Array.isArray(r.cls) ? r.cls[0] : r.cls;
          textComments.push({
            text: ans.text_value,
            respondent: survey.is_anonymous
              ? "ناشناس"
              : respObj?.full_name || "کاربر",
            coach: coachObj?.full_name || "—",
            class_code: clsObj?.class_code || "—",
            date: String(r.submitted_at || "").slice(0, 10),
          });
        }
      }

      return {
        question_id: q.id,
        question_text: q.question_text,
        question_type: q.question_type,
        avg_rating:
          ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(2)) : null,
        rating_count: ratingCount,
        choice_counts: choiceCounts,
        text_comments: textComments,
      };
    });

    // میانگین امتیاز کل به تفکیک هر مربی
    const coachMap = new Map<
      string,
      { coach_name: string; sum: number; count: number; respondents: number }
    >();
    for (const r of responses) {
      if (!r.coach_id) continue;
      const coachObj = Array.isArray(r.coach) ? r.coach[0] : r.coach;
      const name = coachObj?.full_name || "مربی";
      const entry = coachMap.get(r.coach_id) || {
        coach_name: name,
        sum: 0,
        count: 0,
        respondents: 0,
      };
      entry.respondents += 1;
      const answers = Array.isArray(r.survey_answers) ? r.survey_answers : [];
      for (const a of answers) {
        if (typeof a.rating_value === "number") {
          entry.sum += a.rating_value;
          entry.count += 1;
        }
      }
      coachMap.set(r.coach_id, entry);
    }

    const byCoach = Array.from(coachMap.entries()).map(([coach_id, v]) => ({
      coach_id,
      coach_name: v.coach_name,
      respondents: v.respondents,
      avg_score: v.count > 0 ? Number((v.sum / v.count).toFixed(2)) : null,
    }));

    return NextResponse.json(
      {
        ok: true,
        survey: {
          id: survey.id,
          title: survey.title,
          category: survey.category,
          target_audience: survey.target_audience,
          total_responses: responses.length,
        },
        question_stats: questionStats,
        by_coach: byCoach,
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
