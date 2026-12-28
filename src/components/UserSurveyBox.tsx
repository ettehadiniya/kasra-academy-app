"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ClipboardCheck,
  Star,
  Send,
  CheckCircle2,
  Loader2,
  ChevronDown,
  AlertCircle,
} from "lucide-react";

interface SurveyQuestion {
  id: string;
  question_text: string;
  question_type: "rating_5" | "multiple_choice" | "text";
  options: string[];
  sort_order: number;
  is_required: boolean;
}

interface SurveyItem {
  id: string;
  title: string;
  description: string | null;
  category: string;
  target_audience: string;
  is_anonymous: boolean;
  already_answered: boolean;
  survey_questions: SurveyQuestion[];
}

type AnswerDraft = {
  rating_value?: number | null;
  choice_value?: string | null;
  text_value?: string | null;
};

export default function UserSurveyBox({
  actorProfileId,
}: {
  actorProfileId: string;
}) {
  const [surveys, setSurveys] = useState<SurveyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [openSurveyId, setOpenSurveyId] = useState<string | null>(null);
  const [answersMap, setAnswersMap] = useState<
    Record<string, Record<string, AnswerDraft>>
  >({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const loadSurveys = useCallback(async () => {
    if (!actorProfileId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/surveys?actorProfileId=${encodeURIComponent(actorProfileId)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data?.surveys)) {
        const list = data.surveys as SurveyItem[];
        setSurveys(list);
        const firstUnanswered = list.find((s) => !s.already_answered);
        if (firstUnanswered) {
          setOpenSurveyId(firstUnanswered.id);
        }
      }
    } catch {
      // اگر API هنوز راه‌اندازی نشده باشد، باکس مخفی می‌ماند تا خطای ظاهری ایجاد نشود
    } finally {
      setLoading(false);
    }
  }, [actorProfileId]);

  useEffect(() => {
    void loadSurveys();
  }, [loadSurveys]);

  function updateAnswer(
    surveyId: string,
    questionId: string,
    patch: AnswerDraft
  ) {
    setAnswersMap((prev) => ({
      ...prev,
      [surveyId]: {
        ...(prev[surveyId] || {}),
        [questionId]: {
          ...(prev[surveyId]?.[questionId] || {}),
          ...patch,
        },
      },
    }));
  }

  async function handleSubmit(survey: SurveyItem) {
    setFeedback(null);
    const currentAnswers = answersMap[survey.id] || {};
    const questions = Array.isArray(survey.survey_questions)
      ? survey.survey_questions
      : [];

    for (const q of questions) {
      if (!q.is_required) continue;
      const ans = currentAnswers[q.id];
      const hasVal =
        (q.question_type === "rating_5" &&
          typeof ans?.rating_value === "number" &&
          ans.rating_value >= 1) ||
        (q.question_type === "multiple_choice" && Boolean(ans?.choice_value)) ||
        (q.question_type === "text" && Boolean(ans?.text_value?.trim()));

      if (!hasVal) {
        setFeedback({
          type: "err",
          text: `لطفاً به سوال «${q.question_text}» پاسخ دهید.`,
        });
        return;
      }
    }

    const payloadAnswers = questions.map((q) => {
      const ans = currentAnswers[q.id] || {};
      return {
        question_id: q.id,
        rating_value: ans.rating_value ?? null,
        choice_value: ans.choice_value ?? null,
        text_value: ans.text_value ?? null,
      };
    });

    setSubmittingId(survey.id);
    try {
      const res = await fetch("/api/surveys", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          survey_id: survey.id,
          answers: payloadAnswers,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "خطا در ثبت نظرسنجی.");
      }

      setSurveys((prev) =>
        prev.map((s) =>
          s.id === survey.id ? { ...s, already_answered: true } : s
        )
      );
      setOpenSurveyId(null);
      setFeedback({
        type: "ok",
        text: "پاسخ شما با موفقیت ثبت شد. سپاس از همراهی شما!",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در ارسال پاسخ.",
      });
    } finally {
      setSubmittingId(null);
    }
  }

  if (loading || surveys.length === 0) return null;

  const unansweredCount = surveys.filter((s) => !s.already_answered).length;

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-white border border-amber-200 shadow-sm p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="h-9 w-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-black text-slate-900">
              نظرسنجی و ارزیابی آکادمی
            </h2>
            <p className="text-[11px] text-slate-500">
              {unansweredCount > 0
                ? `${unansweredCount.toLocaleString("fa-IR")} نظرسنجی فعال در انتظار نظر ارزشمند شما`
                : "به همهٔ نظرسنجی‌های فعال پاسخ داده‌اید"}
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl p-3 text-xs font-bold border ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="space-y-2.5">
        {surveys.map((survey) => {
          const isOpen = openSurveyId === survey.id;
          const questions = Array.isArray(survey.survey_questions)
            ? survey.survey_questions
            : [];
          return (
            <div
              key={survey.id}
              className="rounded-2xl border border-slate-200 bg-slate-50/70 overflow-hidden"
            >
              <button
                type="button"
                onClick={() =>
                  !survey.already_answered &&
                  setOpenSurveyId(isOpen ? null : survey.id)
                }
                className="w-full flex items-center justify-between gap-3 p-3.5 text-right"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs sm:text-sm font-black text-slate-900">
                      {survey.title}
                    </span>
                    {survey.is_anonymous && (
                      <span className="rounded-full bg-slate-200 text-slate-700 px-2 py-0.5 text-[10px] font-bold">
                        ناشناس
                      </span>
                    )}
                  </div>
                  {survey.description && (
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {survey.description}
                    </p>
                  )}
                </div>

                {survey.already_answered ? (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-emerald-100 text-emerald-800 px-2.5 py-1 text-[11px] font-black">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>ثبت شد</span>
                  </span>
                ) : (
                  <ChevronDown
                    className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                )}
              </button>

              {isOpen && !survey.already_answered && (
                <div className="border-t border-slate-200 bg-white p-4 space-y-4">
                  {questions.map((q, idx) => {
                    const ans = answersMap[survey.id]?.[q.id] || {};
                    const options = Array.isArray(q.options) ? q.options : [];
                    return (
                      <div key={q.id} className="space-y-2">
                        <div className="text-xs font-black text-slate-800">
                          {(idx + 1).toLocaleString("fa-IR")}. {q.question_text}
                          {q.is_required && (
                            <span className="text-rose-600 mr-1">*</span>
                          )}
                        </div>

                        {q.question_type === "rating_5" && (
                          <div className="flex items-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((star) => {
                              const active = (ans.rating_value || 0) >= star;
                              return (
                                <button
                                  key={star}
                                  type="button"
                                  onClick={() =>
                                    updateAnswer(survey.id, q.id, {
                                      rating_value: star,
                                    })
                                  }
                                  className={`h-10 w-10 rounded-xl border flex items-center justify-center transition ${
                                    active
                                      ? "bg-amber-400 border-amber-500 text-slate-950 shadow-sm"
                                      : "bg-slate-50 border-slate-200 text-slate-400 hover:border-amber-300"
                                  }`}
                                  title={`${star} از ۵`}
                                >
                                  <Star
                                    className={`h-5 w-5 ${
                                      active ? "fill-slate-950" : ""
                                    }`}
                                  />
                                </button>
                              );
                            })}
                            {typeof ans.rating_value === "number" &&
                              ans.rating_value > 0 && (
                                <span className="text-[11px] font-black text-amber-700 mr-2">
                                  {ans.rating_value.toLocaleString("fa-IR")} از ۵
                                </span>
                              )}
                          </div>
                        )}

                        {q.question_type === "multiple_choice" && (
                          <div className="flex flex-wrap gap-2">
                            {options.map((opt) => {
                              const active = ans.choice_value === opt;
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() =>
                                    updateAnswer(survey.id, q.id, {
                                      choice_value: opt,
                                    })
                                  }
                                  className={`rounded-xl px-3 py-2 text-xs font-bold border transition ${
                                    active
                                      ? "bg-slate-900 text-amber-300 border-slate-900"
                                      : "bg-slate-50 text-slate-700 border-slate-200 hover:border-rose-300"
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {q.question_type === "text" && (
                          <textarea
                            rows={2}
                            placeholder="پیشنهاد یا دیدگاه خود را بنویسید..."
                            value={ans.text_value || ""}
                            onChange={(e) =>
                              updateAnswer(survey.id, q.id, {
                                text_value: e.target.value,
                              })
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
                          />
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    disabled={submittingId === survey.id}
                    onClick={() => void handleSubmit(survey)}
                    className="w-full min-h-[44px] rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-xs font-black inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
                  >
                    {submittingId === survey.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span>
                      {submittingId === survey.id
                        ? "در حال ارسال..."
                        : "ثبت نهایی نظرسنجی"}
                    </span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
