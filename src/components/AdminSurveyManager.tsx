"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ClipboardList,
  Plus,
  Trash2,
  BarChart3,
  Download,
  Power,
  Loader2,
  Star,
  Sparkles,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

interface SurveyQuestionDraft {
  question_text: string;
  question_type: "rating_5" | "multiple_choice" | "text";
  optionsText?: string;
  is_required: boolean;
}

interface AdminSurvey {
  id: string;
  title: string;
  description: string | null;
  category: string;
  target_audience: string;
  is_active: boolean;
  is_anonymous: boolean;
  created_at: string;
  survey_questions: { id: string; question_text: string }[];
}

interface SurveyReportData {
  survey: {
    id: string;
    title: string;
    total_responses: number;
  };
  question_stats: {
    question_id: string;
    question_text: string;
    question_type: string;
    avg_rating: number | null;
    rating_count: number;
    choice_counts: Record<string, number>;
    text_comments: {
      text: string;
      respondent: string;
      coach: string;
      class_code: string;
      date: string;
    }[];
  }[];
  by_coach: {
    coach_id: string;
    coach_name: string;
    respondents: number;
    avg_score: number | null;
  }[];
}

const TEMPLATES: Record<
  "coach_eval" | "curriculum",
  {
    title: string;
    description: string;
    category: "coach_eval" | "curriculum";
    questions: SurveyQuestionDraft[];
  }
> = {
  coach_eval: {
    title: "نظرسنجی ارزیابی عملکرد مربیان",
    description:
      "دیدگاه شما برای ارتقای کیفیت مربیگری آکادمی بسیار ارزشمند است.",
    category: "coach_eval",
    questions: [
      {
        question_text: "نظم، وقت‌شناسی و مدیریت زمان کلاس توسط مربی",
        question_type: "rating_5",
        is_required: true,
      },
      {
        question_text: "کیفیت آموزش تکنیک‌ها و انتقال مفاهیم بسکتبال",
        question_type: "rating_5",
        is_required: true,
      },
      {
        question_text: "نحوه برخورد، ایجاد انگیزه و ارتباط تربیتی با ورزشکاران",
        question_type: "rating_5",
        is_required: true,
      },
      {
        question_text: "پیشنهاد یا انتقاد شما درباره عملکرد مربی چیست؟",
        question_type: "text",
        is_required: false,
      },
    ],
  },
  curriculum: {
    title: "نظرسنجی کیفیت آموزش، سرفصل‌ها و امکانات سالن",
    description:
      "لطفاً میزان رضایت خود از محتوای آموزشی و فضای تمرینی را ثبت کنید.",
    category: "curriculum",
    questions: [
      {
        question_text: "تناسب سرفصل‌های آموزشی با سن و سطح مهارت ورزشکار",
        question_type: "rating_5",
        is_required: true,
      },
      {
        question_text: "تأثیر تمرینات خانگی و ارزیابی‌های دوره‌ای در پیشرفت بازیکن",
        question_type: "rating_5",
        is_required: true,
      },
      {
        question_text: "رضایت از کیفیت سالن، تجهیزات و نظم اجرایی آکادمی",
        question_type: "rating_5",
        is_required: true,
      },
      {
        question_text: "چه موضوع یا مهارتی را پیشنهاد می‌کنید بیشتر تمرین شود؟",
        question_type: "text",
        is_required: false,
      },
    ],
  },
};

export default function AdminSurveyManager({
  actorProfileId,
}: {
  actorProfileId: string;
}) {
  const [surveys, setSurveys] = useState<AdminSurvey[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [showBuilder, setShowBuilder] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>("coach_eval");
  const [targetAudience, setTargetAudience] = useState<string>("both");
  const [isAnonymous, setIsAnonymous] = useState<boolean>(false);
  const [questions, setQuestions] = useState<SurveyQuestionDraft[]>([
    { question_text: "", question_type: "rating_5", is_required: true },
  ]);

  const [report, setReport] = useState<SurveyReportData | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const loadSurveys = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/surveys?actorProfileId=${encodeURIComponent(actorProfileId)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data?.error || "خطا در دریافت لیست نظرسنجی‌ها.",
        });
        return;
      }
      if (Array.isArray(data.surveys)) {
        setSurveys(data.surveys as AdminSurvey[]);
      }
    } catch {
      setFeedback({ type: "err", text: "خطا در ارتباط با سرور نظرسنجی‌ها." });
    } finally {
      setLoading(false);
    }
  }, [actorProfileId]);

  useEffect(() => {
    void loadSurveys();
  }, [loadSurveys]);

  function applyTemplate(key: "coach_eval" | "curriculum") {
    const tpl = TEMPLATES[key];
    setTitle(tpl.title);
    setDescription(tpl.description);
    setCategory(tpl.category);
    setQuestions(tpl.questions.map((q) => ({ ...q })));
    setShowBuilder(true);
    setFeedback(null);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const validQuestions = questions
      .filter((q) => q.question_text.trim().length > 0)
      .map((q) => ({
        question_text: q.question_text.trim(),
        question_type: q.question_type,
        options:
          q.question_type === "multiple_choice"
            ? (q.optionsText || "")
                .split(/[,،]/)
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
        is_required: q.is_required,
      }));

    if (!title.trim() || validQuestions.length === 0) {
      setFeedback({
        type: "err",
        text: "عنوان و حداقل یک سوال معتبر وارد کنید.",
      });
      return;
    }

    setCreating(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/surveys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          title: title.trim(),
          description: description.trim() || null,
          category,
          target_audience: targetAudience,
          is_active: true,
          is_anonymous: isAnonymous,
          questions: validQuestions,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ساخت نظرسنجی.");

      setTitle("");
      setDescription("");
      setQuestions([
        { question_text: "", question_type: "rating_5", is_required: true },
      ]);
      setShowBuilder(false);
      setFeedback({
        type: "ok",
        text: "نظرسنجی با موفقیت ایجاد و در پنل مخاطبان فعال شد.",
      });
      await loadSurveys();
    } catch (err: unknown) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در ایجاد نظرسنجی.",
      });
    } finally {
      setCreating(false);
    }
  }

  async function handleToggle(survey: AdminSurvey) {
    setFeedback(null);
    try {
      const res = await fetch("/api/surveys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "toggle",
          survey_id: survey.id,
          is_active: !survey.is_active,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data?.error || "خطا در تغییر وضعیت نظرسنجی.",
        });
        return;
      }
      setSurveys((prev) =>
        prev.map((s) =>
          s.id === survey.id ? { ...s, is_active: !s.is_active } : s
        )
      );
    } catch {
      setFeedback({ type: "err", text: "خطا در تغییر وضعیت نظرسنجی." });
    }
  }

  async function handleDelete(surveyId: string) {
    if (
      !window.confirm("آیا از حذف کامل این نظرسنجی و پاسخ‌های آن مطمئن هستید؟")
    ) {
      return;
    }
    setFeedback(null);
    try {
      const res = await fetch("/api/surveys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "delete",
          survey_id: surveyId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data?.error || "خطا در حذف نظرسنجی.",
        });
        return;
      }
      setSurveys((prev) => prev.filter((s) => s.id !== surveyId));
      if (report?.survey.id === surveyId) setReport(null);
    } catch {
      setFeedback({ type: "err", text: "خطا در حذف نظرسنجی." });
    }
  }

  async function loadReport(surveyId: string) {
    setReportLoading(true);
    setReport(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/surveys/report?actorProfileId=${encodeURIComponent(
          actorProfileId
        )}&survey_id=${encodeURIComponent(surveyId)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        setFeedback({
          type: "err",
          text: data?.error || "خطا در استخراج گزارش تفصیلی.",
        });
        return;
      }
      setReport(data as SurveyReportData);
    } catch {
      setFeedback({ type: "err", text: "خطا در ارتباط با سرور گزارش." });
    } finally {
      setReportLoading(false);
    }
  }

  function exportReportCsv() {
    if (!report) return;
    const rows: string[][] = [
      ["گزارش تفصیلی نظرسنجی", report.survey.title],
      ["تعداد کل شرکت‌کنندگان", String(report.survey.total_responses)],
      [],
      ["سوال", "میانگین امتیاز (از ۵)", "تعداد پاسخ"],
      ...report.question_stats.map((q) => [
        q.question_text,
        q.avg_rating !== null ? String(q.avg_rating) : "—",
        String(
          q.question_type === "rating_5"
            ? q.rating_count
            : q.question_type === "multiple_choice"
            ? Object.values(q.choice_counts).reduce((a, b) => a + b, 0)
            : q.text_comments.length
        ),
      ]),
    ];

    const choiceQuestions = report.question_stats.filter(
      (q) => Object.keys(q.choice_counts).length > 0
    );
    if (choiceQuestions.length > 0) {
      rows.push([], ["توزیع پاسخ‌های چندگزینه‌ای", "گزینه", "تعداد"]);
      for (const q of choiceQuestions) {
        for (const [opt, count] of Object.entries(q.choice_counts)) {
          rows.push([q.question_text, opt, String(count)]);
        }
      }
    }

    if (report.by_coach.length > 0) {
      rows.push(
        [],
        ["عملکرد به تفکیک مربی", "تعداد پاسخ‌دهنده", "میانگین امتیاز"]
      );
      for (const c of report.by_coach) {
        rows.push([
          c.coach_name,
          String(c.respondents),
          c.avg_score !== null ? String(c.avg_score) : "—",
        ]);
      }
    }

    const commentQuestions = report.question_stats.filter(
      (q) => q.text_comments.length > 0
    );
    if (commentQuestions.length > 0) {
      rows.push([], ["نظرات تشریحی", "پاسخ‌دهنده", "مربی", "کد کلاس", "تاریخ", "متن"]);
      for (const q of commentQuestions) {
        for (const cm of q.text_comments) {
          rows.push([
            q.question_text,
            cm.respondent,
            cm.coach,
            cm.class_code,
            cm.date,
            cm.text,
          ]);
        }
      }
    }

    const csvContent =
      "\uFEFF" +
      rows
        .map((r) =>
          r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
        )
        .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `survey-report-${report.survey.id.slice(0, 8)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div
      dir="rtl"
      className="space-y-4 rounded-2xl bg-white border border-slate-200 p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-rose-800 shrink-0" />
          <div>
            <h2 className="text-base font-black text-slate-900">
              مدیریت نظرسنجی‌ها و ارزیابی کیفیت
            </h2>
            <p className="text-[11px] text-slate-500">
              انتشار در پنل والدین و ورزشکاران • گزارش تفصیلی مربیان و خروجی اکسل
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => applyTemplate("coach_eval")}
            className="inline-flex items-center gap-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 px-3 py-2 text-xs font-black transition"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>قالب ارزیابی مربیان</span>
          </button>
          <button
            type="button"
            onClick={() => applyTemplate("curriculum")}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-2 text-xs font-black transition"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>قالب کیفیت آموزش</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBuilder((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3.5 py-2 text-xs font-black transition"
          >
            <Plus className="h-4 w-4" />
            <span>{showBuilder ? "بستن فرم" : "نظرسنجی جدید"}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-bold ${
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

      {/* فرم ساخت نظرسنجی */}
      {showBuilder && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="عنوان نظرسنجی *"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-rose-800"
            />
            <input
              type="text"
              placeholder="توضیح کوتاه برای والدین/ورزشکاران (اختیاری)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-rose-800"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
            >
              <option value="coach_eval">عملکرد مربیان</option>
              <option value="curriculum">کیفیت آموزش و سرفصل‌ها</option>
              <option value="facilities">امکانات و سالن</option>
              <option value="general">عمومی</option>
            </select>

            <select
              value={targetAudience}
              onChange={(e) => setTargetAudience(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
            >
              <option value="both">والدین و ورزشکاران</option>
              <option value="parent">فقط والدین</option>
              <option value="athlete">فقط ورزشکاران</option>
            </select>

            <label className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
              />
              <span>ثبت پاسخ‌ها به‌صورت ناشناس</span>
            </label>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-black text-slate-700">
              سوالات نظرسنجی:
            </div>
            {questions.map((q, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-white border border-slate-200 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    required
                    placeholder={`متن سوال ${(idx + 1).toLocaleString("fa-IR")}...`}
                    value={q.question_text}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, question_text: e.target.value }
                            : item
                        )
                      )
                    }
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold outline-none focus:border-rose-800"
                  />
                  <select
                    value={q.question_type}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                question_type: e.target.value as
                                  | "rating_5"
                                  | "multiple_choice"
                                  | "text",
                              }
                            : item
                        )
                      )
                    }
                    className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold"
                  >
                    <option value="rating_5">امتیاز ۱ تا ۵ ستاره</option>
                    <option value="multiple_choice">چندگزینه‌ای</option>
                    <option value="text">تشریحی (متنی)</option>
                  </select>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setQuestions((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="rounded-lg bg-rose-50 text-rose-700 p-1.5 hover:bg-rose-100"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {q.question_type === "multiple_choice" && (
                  <input
                    type="text"
                    placeholder="گزینه‌ها را با ویرگول جدا کنید (مثلاً: عالی، خوب، متوسط، ضعیف)"
                    value={q.optionsText || ""}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, optionsText: e.target.value }
                            : item
                        )
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs outline-none focus:border-rose-800"
                  />
                )}
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setQuestions((prev) => [
                  ...prev,
                  {
                    question_text: "",
                    question_type: "rating_5",
                    is_required: true,
                  },
                ])
              }
              className="text-xs font-black text-rose-800 hover:underline"
            >
              + افزودن سوال جدید
            </button>
          </div>

          <button
            type="submit"
            disabled={creating}
            className="w-full rounded-xl bg-slate-900 hover:bg-rose-900 text-white py-2.5 text-xs font-black transition disabled:opacity-60"
          >
            {creating ? "در حال ذخیره..." : "انتشار و فعال‌سازی نظرسنجی"}
          </button>
        </form>
      )}

      {/* لیست نظرسنجی‌ها */}
      {loading ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بارگذاری...</span>
        </div>
      ) : surveys.length === 0 ? (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-6 text-center text-xs text-slate-500">
          هنوز نظرسنجی ثبت نشده است. از دکمه‌های بالای صفحه یکی از قالب‌های آماده را انتخاب کنید.
        </div>
      ) : (
        <div className="space-y-2.5">
          {surveys.map((s) => (
            <div
              key={s.id}
              className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs sm:text-sm font-black text-slate-900">
                    {s.title}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                      s.is_active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {s.is_active ? "فعال در پنل‌ها" : "غیرفعال"}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  مخاطب:{" "}
                  {s.target_audience === "both"
                    ? "والدین و ورزشکاران"
                    : s.target_audience === "parent"
                    ? "فقط والدین"
                    : "فقط ورزشکاران"}{" "}
                  •{" "}
                  {(Array.isArray(s.survey_questions)
                    ? s.survey_questions.length
                    : 0
                  ).toLocaleString("fa-IR")}{" "}
                  سوال
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void loadReport(s.id)}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 px-3 py-1.5 text-xs font-black transition"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>گزارش تفصیلی</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggle(s)}
                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black border transition ${
                    s.is_active
                      ? "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100"
                      : "bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100"
                  }`}
                >
                  <Power className="h-3.5 w-3.5" />
                  <span>{s.is_active ? "غیرفعال کن" : "فعال کن"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(s.id)}
                  className="rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 p-2 transition"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* نمایش گزارش تفصیلی */}
      {reportLoading && (
        <div className="py-6 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال استخراج گزارش تفصیلی...</span>
        </div>
      )}

      {report && (
        <div className="rounded-2xl border-2 border-slate-900 bg-slate-50 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                گزارش تفصیلی: {report.survey.title}
              </h3>
              <p className="text-[11px] font-bold text-slate-600">
                تعداد کل مشارکت‌کنندگان:{" "}
                {report.survey.total_responses.toLocaleString("fa-IR")} نفر
              </p>
            </div>
            <button
              type="button"
              onClick={exportReportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 text-xs font-black transition"
            >
              <Download className="h-4 w-4" />
              <span>دانلود اکسل (CSV)</span>
            </button>
          </div>

          {report.by_coach.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-black text-slate-800">
                میانگین امتیاز به تفکیک مربی:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {report.by_coach.map((c) => (
                  <div
                    key={c.coach_id}
                    className="rounded-xl bg-white border border-slate-200 p-3 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-xs font-black text-slate-900">
                        {c.coach_name}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {c.respondents.toLocaleString("fa-IR")} نظر ثبت‌شده
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 text-amber-900 px-2.5 py-1 text-xs font-black">
                      <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                      {c.avg_score !== null ? c.avg_score : "—"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            {report.question_stats.map((q) => {
              const choiceEntries = Object.entries(q.choice_counts || {});
              const choiceTotal = choiceEntries.reduce(
                (sum, [, cnt]) => sum + cnt,
                0
              );
              return (
                <div
                  key={q.question_id}
                  className="rounded-xl bg-white border border-slate-200 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900">
                      {q.question_text}
                    </span>
                    {q.avg_rating !== null && (
                      <span className="shrink-0 rounded-lg bg-slate-900 text-amber-300 px-2.5 py-1 text-xs font-black">
                        میانگین: {q.avg_rating} از ۵ ({q.rating_count} رای)
                      </span>
                    )}
                  </div>

                  {choiceEntries.length > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-slate-100">
                      {choiceEntries.map(([opt, cnt]) => {
                        const pct =
                          choiceTotal > 0
                            ? Math.round((cnt / choiceTotal) * 100)
                            : 0;
                        return (
                          <div key={opt} className="space-y-1 text-[11px]">
                            <div className="flex items-center justify-between font-bold text-slate-700">
                              <span>{opt}</span>
                              <span>
                                {cnt.toLocaleString("fa-IR")} رای (
                                {pct.toLocaleString("fa-IR")}٪)
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-rose-800"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {q.text_comments.length > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-slate-100">
                      {q.text_comments.map((cm, i) => (
                        <div
                          key={i}
                          className="rounded-lg bg-slate-50 p-2 text-[11px] text-slate-700"
                        >
                          <div className="font-bold text-slate-900">
                            {cm.text}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {cm.respondent} • مربی: {cm.coach} • کد کلاس:{" "}
                            {cm.class_code} ({cm.date})
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
