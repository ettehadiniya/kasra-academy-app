"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";

const FALLBACK_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const QUICK_SCORES = [1, 2, 3, 4, 5] as const;

function mapQuickScoreToMax(scaleValue: number, maxScore: number): number {
  if (maxScore <= 5) return Math.min(maxScore, scaleValue);
  return Math.round((scaleValue / 5) * maxScore);
}

interface ExamItem {
  id: string;
  level_id: number;
  exam_type: "midterm" | "final";
  title: string;
  max_score: number;
  sort_order: number;
}

interface AthleteOption {
  id: string;
  full_name: string;
  phone?: string | null;
}

interface ExamScoreRow {
  id: string;
  term_id: string;
  athlete_id: string;
  exam_item_id: string;
  score: number;
  notes?: string | null;
}

interface ScoreDraft {
  score: string;
  notes: string;
}

export default function AcademyCurriculumExamHub() {
  const [termId, setTermId] = useState<string>(FALLBACK_TERM_ID);
  const [levelId, setLevelId] = useState<number>(1);
  const [examType, setExamType] = useState<"midterm" | "final">("midterm");

  const [items, setItems] = useState<ExamItem[]>([]);
  const [athletes, setAthletes] = useState<AthleteOption[]>([]);
  const [scores, setScores] = useState<ExamScoreRow[]>([]);
  const [selectedAthleteId, setSelectedAthleteId] = useState<string>("");
  const [draftScores, setDraftScores] = useState<Record<string, ScoreDraft>>({});

  const [newTitle, setNewTitle] = useState<string>("");
  const [newMaxScore, setNewMaxScore] = useState<number>(5);

  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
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
        text: "شناسه کاربری یافت نشد. لطفاً مجدداً وارد شوید.",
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
        throw new Error(data?.error || "خطا در دریافت اطلاعات آزمون.");
      }

      if (data.term_id) setTermId(String(data.term_id));

      const fetchedItems = (data.items ?? []) as ExamItem[];
      const fetchedAthletes = (data.athletes ?? []) as AthleteOption[];
      const fetchedScores = (data.scores ?? []) as ExamScoreRow[];

      setItems(fetchedItems);
      setAthletes(fetchedAthletes);
      setScores(fetchedScores);

      setSelectedAthleteId((prev) =>
        prev && fetchedAthletes.some((a) => a.id === prev)
          ? prev
          : fetchedAthletes[0]?.id || ""
      );
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در بارگذاری آزمون‌ها.",
        type: "err",
      });
    } finally {
      setLoading(false);
    }
  }, [actorProfileId, termId, levelId, examType]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const existingScoreByItemId = useMemo(() => {
    const map = new Map<string, ExamScoreRow>();
    if (!selectedAthleteId) return map;
    for (const s of scores) {
      if (s.athlete_id === selectedAthleteId) {
        map.set(s.exam_item_id, s);
      }
    }
    return map;
  }, [scores, selectedAthleteId]);

  useEffect(() => {
    const nextDrafts: Record<string, ScoreDraft> = {};
    for (const item of items) {
      const existing = existingScoreByItemId.get(item.id);
      nextDrafts[item.id] = {
        score: existing != null ? String(existing.score) : "",
        notes: existing?.notes ? String(existing.notes) : "",
      };
    }
    setDraftScores(nextDrafts);
  }, [items, existingScoreByItemId]);

  async function handleCreateItem(e: React.FormEvent) {
    e.preventDefault();
    if (!actorProfileId || !newTitle.trim()) return;

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "create_item",
          level_id: levelId,
          exam_type: examType,
          title: newTitle.trim(),
          max_score: Math.max(1, Number(newMaxScore) || 5),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در افزودن آیتم آزمون.");

      setNewTitle("");
      setFeedback({ text: "آیتم آزمون جدید اضافه شد.", type: "ok" });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در افزودن آیتم آزمون.",
        type: "err",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteItem(itemId: string, title: string) {
    if (!actorProfileId) return;
    if (!window.confirm(`آیتم آزمون «${title}» حذف شود؟`)) return;

    setBusyItemId(`cat_${itemId}`);
    setFeedback(null);
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "delete_item",
          id: itemId,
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
      setBusyItemId(null);
    }
  }

  async function persistScores(
    entries: {
      exam_item_id: string;
      score: number;
      notes: string | null;
    }[]
  ) {
    if (!actorProfileId || !selectedAthleteId || entries.length === 0) return;

    const res = await fetch("/api/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actorProfileId,
        action: "save_scores_bulk",
        term_id: termId,
        athlete_id: selectedAthleteId,
        scores: entries,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || "خطا در ذخیره نمرات.");
  }

  async function handleSaveSingleItemScore(item: ExamItem) {
    if (!actorProfileId || !selectedAthleteId) return;
    const draft = draftScores[item.id];
    if (!draft || draft.score.trim() === "") {
      setFeedback({
        text: `ابتدا نمرهٔ «${item.title}» را انتخاب کنید.`,
        type: "err",
      });
      return;
    }

    const numeric = Number(draft.score);
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > item.max_score) {
      setFeedback({
        text: `نمرهٔ «${item.title}» باید بین ۰ تا ${item.max_score} باشد.`,
        type: "err",
      });
      return;
    }

    setBusyItemId(`save_${item.id}`);
    setFeedback(null);
    try {
      await persistScores([
        {
          exam_item_id: item.id,
          score: numeric,
          notes: draft.notes.trim() || null,
        },
      ]);
      setFeedback({
        text: `نمرهٔ «${item.title}» ذخیره / ویرایش شد.`,
        type: "ok",
      });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در ویرایش نمره.",
        type: "err",
      });
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleSaveAllScores() {
    if (!actorProfileId || !selectedAthleteId) return;

    const payload: {
      exam_item_id: string;
      score: number;
      notes: string | null;
    }[] = [];

    for (const item of items) {
      const draft = draftScores[item.id];
      if (!draft || draft.score.trim() === "") continue;
      const numeric = Number(draft.score);
      if (!Number.isFinite(numeric) || numeric < 0 || numeric > item.max_score) {
        setFeedback({
          text: `نمرهٔ «${item.title}» باید بین ۰ تا ${item.max_score} باشد.`,
          type: "err",
        });
        return;
      }
      payload.push({
        exam_item_id: item.id,
        score: numeric,
        notes: draft.notes.trim() || null,
      });
    }

    if (payload.length === 0) {
      setFeedback({
        text: "حداقل برای یک آیتم نمره انتخاب کنید.",
        type: "err",
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await persistScores(payload);
      setFeedback({
        text: "نمرات این ورزشکار با موفقیت ذخیره / ویرایش شدند.",
        type: "ok",
      });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در ذخیره نمرات.",
        type: "err",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAthleteItemScore(item: ExamItem) {
    if (!actorProfileId || !selectedAthleteId) return;
    const existing = existingScoreByItemId.get(item.id);
    if (!existing) {
      setDraftScores((prev) => ({
        ...prev,
        [item.id]: { score: "", notes: "" },
      }));
      return;
    }

    if (!window.confirm(`نمرهٔ ثبت‌شده برای «${item.title}» حذف شود؟`)) {
      return;
    }

    setBusyItemId(`del_${item.id}`);
    setFeedback(null);
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "delete_score",
          id: existing.id,
          term_id: termId,
          athlete_id: selectedAthleteId,
          exam_item_id: item.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در حذف نمره.");

      setFeedback({
        text: `نمرهٔ «${item.title}» حذف شد.`,
        type: "ok",
      });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در حذف نمره.",
        type: "err",
      });
    } finally {
      setBusyItemId(null);
    }
  }

  async function handleClearAthleteExam() {
    if (!actorProfileId || !selectedAthleteId) return;
    const athleteName =
      athletes.find((a) => a.id === selectedAthleteId)?.full_name || "ورزشکار";
    const label = examType === "midterm" ? "میان‌ترم" : "پایان‌ترم";

    if (
      !window.confirm(
        `همهٔ نمرات ${label} «${athleteName}» در این ترم حذف شوند؟`
      )
    ) {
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
          action: "clear_athlete_scores",
          term_id: termId,
          athlete_id: selectedAthleteId,
          exam_type: examType,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در حذف نمرات آزمون.");

      setFeedback({
        text: `تمام نمرات ${label} «${athleteName}» پاک شد.`,
        type: "ok",
      });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در حذف نمرات.",
        type: "err",
      });
    } finally {
      setSaving(false);
    }
  }

  const hasAnySavedScoreForAthlete = existingScoreByItemId.size > 0;

  return (
    <div
      dir="rtl"
      className="space-y-5 rounded-2xl bg-white border border-slate-200 p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-rose-800" />
          <div>
            <h2 className="text-base font-black text-slate-900">
              آزمون‌های میان‌ترم و پایان‌ترم سطوح
            </h2>
            <p className="text-[11px] text-slate-500">
              تعریف آیتم‌ها، ثبت و ویرایش نمرهٔ هر ورزشکار با انتخاب سریع ۱ تا ۵، حذف تکی یا پاک‌سازی کل آزمون
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={levelId}
            onChange={(e) => setLevelId(Number(e.target.value))}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold"
          >
            <option value={1}>سطح ۱</option>
            <option value={2}>سطح ۲</option>
            <option value={3}>سطح ۳</option>
            <option value={4}>سطح ۴</option>
            <option value={5}>سطح ۵</option>
          </select>

          <select
            value={examType}
            onChange={(e) =>
              setExamType(e.target.value as "midterm" | "final")
            }
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold"
          >
            <option value="midterm">آزمون میان‌ترم</option>
            <option value="final">آزمون پایان‌ترم</option>
          </select>
        </div>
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

      {/* فرم افزودن آیتم آزمون جدید */}
      <form
        onSubmit={handleCreateItem}
        className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-2.5"
      >
        <input
          type="text"
          required
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="عنوان آیتم آزمون جدید..."
          className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        />
        <input
          type="number"
          min={1}
          max={1000}
          value={newMaxScore}
          onChange={(e) => setNewMaxScore(Number(e.target.value))}
          placeholder="سقف نمره"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-2 text-xs font-black transition disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>افزودن آیتم</span>
        </button>
      </form>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs font-bold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بارگذاری آزمون‌ها...</span>
        </div>
      ) : (
        <div className="space-y-4">
          {/* انتخاب ورزشکار */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50/70 border border-amber-200 p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black text-slate-800">
                ورزشکار:
              </span>
              <select
                value={selectedAthleteId}
                onChange={(e) => setSelectedAthleteId(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold min-w-[200px]"
              >
                {athletes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name}
                  </option>
                ))}
              </select>
              {hasAnySavedScoreForAthlete && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[11px] font-bold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {existingScoreByItemId.size.toLocaleString("fa-IR")} نمره ثبت‌شده
                  </span>
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={saving || !selectedAthleteId || !hasAnySavedScoreForAthlete}
              onClick={handleClearAthleteExam}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 px-3.5 py-2 text-xs font-black transition disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>پاک کردن کل آزمون ورزشکار</span>
            </button>
          </div>

          {/* جدول آیتم‌ها، دکمه‌های ۱ تا ۵، ویرایش و حذف تکی */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="p-3">آیتم آزمون</th>
                  <th className="p-3">سقف</th>
                  <th className="p-3">نمره ورزشکار (۱ تا ۵)</th>
                  <th className="p-3">یادداشت / توضیح</th>
                  <th className="p-3 text-center">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-5 text-center text-slate-500">
                      آیتمی برای این سطح و نوع آزمون ثبت نشده است.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const draft = draftScores[item.id] || {
                      score: "",
                      notes: "",
                    };
                    const existing = existingScoreByItemId.get(item.id);
                    const isSavingRow = busyItemId === `save_${item.id}`;
                    const isDeletingRow = busyItemId === `del_${item.id}`;
                    const isDeletingCat = busyItemId === `cat_${item.id}`;

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="p-3">
                          <div className="font-black text-slate-900">
                            {item.title}
                          </div>
                          {existing && (
                            <span className="mt-0.5 inline-block rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                              ثبت‌شده: {existing.score}
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-bold text-slate-600">
                          {item.max_score}
                        </td>
                        <td className="p-3">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1" dir="ltr">
                              {QUICK_SCORES.map((val) => {
                                const mappedScore = mapQuickScoreToMax(
                                  val,
                                  item.max_score
                                );
                                const isSelected =
                                  draft.score !== "" &&
                                  Number(draft.score) === mappedScore;

                                return (
                                  <button
                                    key={val}
                                    type="button"
                                    disabled={saving || !selectedAthleteId}
                                    onClick={() =>
                                      setDraftScores((prev) => ({
                                        ...prev,
                                        [item.id]: {
                                          ...draft,
                                          score: String(mappedScore),
                                        },
                                      }))
                                    }
                                    title={
                                      item.max_score > 5
                                        ? `سطح ${val} از ۵ (معادل ${mappedScore} از ${item.max_score})`
                                        : `${val} از ${item.max_score}`
                                    }
                                    className={`h-9 w-9 rounded-lg text-xs font-black border transition active:scale-95 disabled:opacity-40 ${
                                      isSelected
                                        ? "bg-rose-900 text-white border-rose-900 shadow-sm"
                                        : "bg-slate-50 text-slate-800 border-slate-300 hover:border-rose-400"
                                    }`}
                                  >
                                    {val}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-slate-500">
                              <span>
                                انتخاب‌شده:{" "}
                                <strong className="text-slate-800">
                                  {draft.score || "—"}
                                </strong>{" "}
                                / {item.max_score}
                              </span>
                              {item.max_score > 5 && <span>مقیاس ۱ تا ۵</span>}
                            </div>
                          </div>
                        </td>
                        <td className="p-3">
                          <input
                            type="text"
                            value={draft.notes}
                            onChange={(e) =>
                              setDraftScores((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...draft,
                                  notes: e.target.value,
                                },
                              }))
                            }
                            placeholder="یادداشت مربی (اختیاری)"
                            className="w-48 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap items-center justify-center gap-1.5">
                            <button
                              type="button"
                              disabled={saving || isSavingRow || !selectedAthleteId}
                              onClick={() => handleSaveSingleItemScore(item)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-50"
                            >
                              {isSavingRow ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Save className="h-3 w-3" />
                              )}
                              <span>{existing ? "ویرایش" : "ثبت"}</span>
                            </button>

                            <button
                              type="button"
                              disabled={saving || isDeletingRow || !selectedAthleteId}
                              onClick={() => handleDeleteAthleteItemScore(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-50"
                            >
                              {isDeletingRow ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Trash2 className="h-3 w-3" />
                              )}
                              <span>حذف نمره</span>
                            </button>

                            <button
                              type="button"
                              disabled={saving || isDeletingCat}
                              onClick={() => handleDeleteItem(item.id, item.title)}
                              title="حذف آیتم از کاتالوگ آزمون"
                              className="rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 px-2 py-1.5 text-[11px] font-bold transition disabled:opacity-50"
                            >
                              ×
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {items.length > 0 && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={saving || !selectedAthleteId}
                onClick={handleSaveAllScores}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-5 py-2.5 text-xs font-black transition disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>ثبت / ویرایش همهٔ نمرات این ورزشکار</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
