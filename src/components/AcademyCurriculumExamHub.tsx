"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Award, CheckCircle2, Loader2, Plus, Save, Trash2 } from "lucide-react";

const FALLBACK_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const LEVELS = [
  { id: 1, label: "سطح ۱: مقدماتی" },
  { id: 2, label: "سطح ۲: مبتدی" },
  { id: 3, label: "سطح ۳: نیمه‌پیشرفته" },
  { id: 4, label: "سطح ۴: پیشرفته" },
  { id: 5, label: "سطح ۵: حرفه‌ای" },
];

type ExamType = "midterm" | "final";

interface ClassOption {
  id: string;
  class_code: string;
  title: string;
  level_id?: number | null;
}

interface ExamItem {
  id: string;
  level_id: number;
  exam_type: ExamType;
  title: string;
  max_score: number;
  description?: string | null;
  sort_order?: number | null;
}

interface AthleteOption {
  id: string;
  full_name: string;
  class_id: string;
  class_code: string;
  level_id: number;
}

interface ExamScoreRow {
  id: string;
  athlete_id: string;
  exam_item_id: string;
  score: number;
  notes?: string | null;
}

export default function AcademyCurriculumExamHub() {
  const [termId, setTermId] = useState<string>(FALLBACK_TERM_ID);
  const [levelId, setLevelId] = useState<number>(1);
  const [examType, setExamType] = useState<ExamType>("midterm");
  const [activeTab, setActiveTab] = useState<"scoring" | "items">("scoring");

  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("all");
  const [examItems, setExamItems] = useState<ExamItem[]>([]);
  const [athletes, setAthletes] = useState<AthleteOption[]>([]);
  const [scores, setScores] = useState<ExamScoreRow[]>([]);

  const [selectedAthleteId, setSelectedAthleteId] = useState<string>("");
  const [draftScores, setDraftScores] = useState<
    Record<string, { score: string; notes: string }>
  >({});

  // فرم افزودن آیتم آزمون جدید
  const [newTitle, setNewTitle] = useState<string>("");
  const [newMaxScore, setNewMaxScore] = useState<number>(20);
  const [newDescription, setNewDescription] = useState<string>("");

  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    text: string;
    type: "ok" | "err";
  } | null>(null);

  const actorProfileId = useMemo(() => {
    if (typeof window === "undefined") return "";
    try {
      const raw = localStorage.getItem("kasra_user");
      const parsed = raw ? JSON.parse(raw) : null;
      return typeof parsed?.id === "string" && UUID_REGEX.test(parsed.id)
        ? parsed.id
        : "";
    } catch {
      return "";
    }
  }, []);

  const loadData = useCallback(async () => {
    if (!actorProfileId) {
      setLoading(false);
      setFeedback({
        text: "شناسه کاربر یافت نشد. لطفاً مجدداً وارد شوید.",
        type: "err",
      });
      return;
    }

    setLoading(true);
    try {
      const qs = new URLSearchParams({
        actorProfileId,
        term_id: termId,
        level_id: String(levelId),
        exam_type: examType,
      });

      const res = await fetch(`/api/exams?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "خطا در دریافت اطلاعات آزمون");
      }

      if (data.term_id) setTermId(String(data.term_id));
      setClasses((data.classes ?? []) as ClassOption[]);
      setExamItems((data.examItems ?? []) as ExamItem[]);
      setAthletes((data.athletes ?? []) as AthleteOption[]);
      setScores((data.scores ?? []) as ExamScoreRow[]);
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در بارگذاری بخش آزمون.",
        type: "err",
      });
    } finally {
      setLoading(false);
    }
  }, [actorProfileId, termId, levelId, examType]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredAthletes = useMemo(() => {
    return athletes.filter((a) => {
      if (selectedClassId !== "all" && a.class_id !== selectedClassId) {
        return false;
      }
      return true;
    });
  }, [athletes, selectedClassId]);

  useEffect(() => {
    if (
      filteredAthletes.length > 0 &&
      !filteredAthletes.some((a) => a.id === selectedAthleteId)
    ) {
      setSelectedAthleteId(filteredAthletes[0].id);
    } else if (filteredAthletes.length === 0) {
      setSelectedAthleteId("");
    }
  }, [filteredAthletes, selectedAthleteId]);

  useEffect(() => {
    if (!selectedAthleteId) {
      setDraftScores({});
      return;
    }
    const nextDraft: Record<string, { score: string; notes: string }> = {};
    for (const item of examItems) {
      const existing = scores.find(
        (s) => s.athlete_id === selectedAthleteId && s.exam_item_id === item.id
      );
      nextDraft[item.id] = {
        score: existing ? String(existing.score) : "",
        notes: existing?.notes || "",
      };
    }
    setDraftScores(nextDraft);
  }, [selectedAthleteId, examItems, scores]);

  const scoreSummary = useMemo(() => {
    let earned = 0;
    let totalMax = 0;
    for (const item of examItems) {
      totalMax += Number(item.max_score || 0);
      const val = Number(draftScores[item.id]?.score);
      if (!Number.isNaN(val) && val > 0) earned += val;
    }
    const pct = totalMax > 0 ? Math.round((earned / totalMax) * 100) : 0;
    return { earned, totalMax, pct };
  }, [examItems, draftScores]);

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    if (!actorProfileId || !newTitle.trim()) {
      setFeedback({ text: "عنوان آیتم آزمون الزامی است.", type: "err" });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "save_item",
          level_id: levelId,
          exam_type: examType,
          title: newTitle.trim(),
          max_score: Math.max(1, Number(newMaxScore) || 20),
          description: newDescription.trim() || null,
          sort_order: examItems.length + 1,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ثبت آیتم آزمون.");

      setNewTitle("");
      setNewDescription("");
      setNewMaxScore(20);
      setFeedback({ text: "آیتم آزمون با موفقیت اضافه شد.", type: "ok" });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در ثبت آیتم آزمون.",
        type: "err",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteItem(item: ExamItem) {
    if (!actorProfileId) return;
    if (!window.confirm(`آیا آیتم «${item.title}» حذف شود؟`)) return;

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "delete_item",
          id: item.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در حذف آیتم آزمون.");

      setFeedback({ text: "آیتم آزمون حذف شد.", type: "ok" });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در حذف آیتم آزمون.",
        type: "err",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAthleteScores(e: React.FormEvent) {
    e.preventDefault();
    if (!actorProfileId || !selectedAthleteId) return;

    const entries = examItems
      .map((item) => {
        const draft = draftScores[item.id];
        if (!draft || draft.score.trim() === "") return null;
        const numeric = Number(draft.score);
        if (Number.isNaN(numeric) || numeric < 0) return null;
        return {
          athlete_id: selectedAthleteId,
          exam_item_id: item.id,
          score: Math.min(item.max_score, numeric),
          notes: draft.notes.trim() || null,
        };
      })
      .filter(Boolean);

    if (entries.length === 0) {
      setFeedback({ text: "حداقل یک نمره معتبر وارد کنید.", type: "err" });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "save_scores_bulk",
          term_id: termId,
          entries,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ذخیره نمرات آزمون.");

      setFeedback({
        text: `نمرات آزمون (${data?.savedCount ?? entries.length} مورد) با موفقیت ثبت شد.`,
        type: "ok",
      });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در ثبت نمرات.",
        type: "err",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div dir="rtl" className="space-y-5 rounded-2xl bg-white border border-slate-200 p-5 shadow-sm">
      {/* هدر و فیلترهای اصلی */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-rose-800" />
          <h2 className="text-base font-black text-slate-900">
            مدیریت و ثبت آزمون‌های میان‌ترم و پایان‌ترم
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("scoring")}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-black transition ${
              activeTab === "scoring"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            ثبت نمرات ورزشکاران
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("items")}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-black transition ${
              activeTab === "items"
                ? "bg-rose-900 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            تعریف آیتم‌های آزمون ({examItems.length.toLocaleString("fa-IR")})
          </button>
        </div>
      </div>

      {/* انتخاب سطح و نوع آزمون */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select
          value={levelId}
          onChange={(e) => setLevelId(Number(e.target.value))}
          className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold"
        >
          {LEVELS.map((lv) => (
            <option key={lv.id} value={lv.id}>
              {lv.label}
            </option>
          ))}
        </select>

        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setExamType("midterm")}
            className={`rounded-lg py-1.5 text-xs font-black transition ${
              examType === "midterm"
                ? "bg-white text-rose-900 shadow-sm"
                : "text-slate-600"
            }`}
          >
            آزمون میان‌ترم
          </button>
          <button
            type="button"
            onClick={() => setExamType("final")}
            className={`rounded-lg py-1.5 text-xs font-black transition ${
              examType === "final"
                ? "bg-white text-rose-900 shadow-sm"
                : "text-slate-600"
            }`}
          >
            آزمون پایان‌ترم
          </button>
        </div>

        <select
          value={selectedClassId}
          onChange={(e) => setSelectedClassId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold"
        >
          <option value="all">همه کلاس‌های مجاز</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              کد {c.class_code} — {c.title}
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border p-3 text-xs font-bold ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs font-bold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بارگذاری اطلاعات آزمون...</span>
        </div>
      ) : activeTab === "items" ? (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveItem}
            className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3"
          >
            <div className="text-xs font-black text-slate-800">
              افزودن آیتم جدید برای {examType === "midterm" ? "میان‌ترم" : "پایان‌ترم"} (سطح {levelId})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="عنوان مهارت یا ایستگاه آزمون *"
                className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="number"
                min={1}
                max={100}
                value={newMaxScore}
                onChange={(e) => setNewMaxScore(Number(e.target.value))}
                placeholder="حداکثر نمره"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="شرح معیار نمره‌دهی (اختیاری)"
                className="flex-1 min-w-[200px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-black transition disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{saving ? "در حال ثبت..." : "افزودن آیتم"}</span>
              </button>
            </div>
          </form>

          {examItems.length === 0 ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs font-bold text-amber-900">
              هنوز آیتمی برای این سطح و نوع آزمون تعریف نشده است. از فرم بالا اضافه کنید.
            </div>
          ) : (
            <div className="space-y-2">
              {examItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <div className="font-black text-slate-900">
                      {item.title}{" "}
                      <span className="mr-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                        سقف نمره: {item.max_score}
                      </span>
                    </div>
                    {item.description && (
                      <div className="text-slate-500 mt-0.5">{item.description}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleDeleteItem(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>حذف</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSaveAthleteScores} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
            <div className="flex-1 min-w-[220px]">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                انتخاب ورزشکار:
              </label>
              <select
                value={selectedAthleteId}
                onChange={(e) => setSelectedAthleteId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                {filteredAthletes.length === 0 ? (
                  <option value="">ورزشکار فعالی در این کلاس یافت نشد</option>
                ) : (
                  filteredAthletes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.full_name} (کد {a.class_code})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 px-4 py-2 text-center">
              <div className="text-[11px] text-slate-500 font-bold">جمع نمره فعلی</div>
              <div className="text-base font-black text-rose-900">
                {scoreSummary.earned} از {scoreSummary.totalMax} ({scoreSummary.pct}%)
              </div>
            </div>
          </div>

          {examItems.length === 0 ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs font-bold text-amber-900">
              ابتدا از تب «تعریف آیتم‌های آزمون» حداقل یک ایستگاه/مهارت برای این آزمون ثبت کنید.
            </div>
          ) : (
            <div className="space-y-2.5">
              {examItems.map((item) => {
                const draft = draftScores[item.id] || { score: "", notes: "" };
                return (
                  <div
                    key={item.id}
                    className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center rounded-xl border border-slate-200 p-3"
                  >
                    <div className="md:col-span-5">
                      <div className="text-xs font-black text-slate-900">{item.title}</div>
                      {item.description && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {item.description}
                        </div>
                      )}
                    </div>
                    <div className="md:col-span-3">
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={item.max_score}
                        value={draft.score}
                        onChange={(e) =>
                          setDraftScores((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, score: e.target.value },
                          }))
                        }
                        placeholder={`نمره از ${item.max_score}`}
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold"
                      />
                    </div>
                    <div className="md:col-span-4">
                      <input
                        type="text"
                        value={draft.notes}
                        onChange={(e) =>
                          setDraftScores((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, notes: e.target.value },
                          }))
                        }
                        placeholder="یادداشت مربی (اختیاری)"
                        className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                );
              })}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving || !selectedAthleteId}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-2.5 text-xs font-black transition disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>{saving ? "در حال ذخیره..." : "ثبت نمرات این ورزشکار"}</span>
                </button>
              </div>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
