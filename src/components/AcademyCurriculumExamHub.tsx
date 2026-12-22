"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Pencil,
  PlayCircle,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

const FALLBACK_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const QUICK_SCORES = [1, 2, 3, 4, 5] as const;

const LEVELS = [
  { id: 1, label: "سطح ۱: مقدماتی" },
  { id: 2, label: "سطح ۲: مبتدی (بنیادی)" },
  { id: 3, label: "سطح ۳: نیمه‌پیشرفته" },
  { id: 4, label: "سطح ۴: پیشرفته" },
  { id: 5, label: "سطح ۵: حرفه‌ای (نخبگان)" },
];

function mapQuickScoreToMax(scaleValue: number, maxScore: number): number {
  if (maxScore <= 5) return Math.min(maxScore, scaleValue);
  return Math.round((scaleValue / 5) * maxScore);
}

interface CurriculumItem {
  id: string;
  level_id: number;
  title: string;
  category: string | null;
  description: string | null;
  video_url: string | null;
  sort_order: number;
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

type HubTab = "curriculum" | "library" | "exams";

export default function AcademyCurriculumExamHub() {
  const [activeTab, setActiveTab] = useState<HubTab>("curriculum");
  const [levelId, setLevelId] = useState<number>(1);

  // --- وضعیت سرفصل‌ها و کتابخانه (curriculum_items) ---
  const [curriculumItems, setCurriculumItems] = useState<CurriculumItem[]>([]);
  const [curriculumLoading, setCurriculumLoading] = useState<boolean>(true);
  const [curriculumSaving, setCurriculumSaving] = useState<boolean>(false);
  const [detectedCols, setDetectedCols] = useState<{
    descCol: "description" | "summary" | null;
    videoCol: "video_url" | "media_url" | null;
    hasCategory: boolean;
  }>({
    descCol: "description",
    videoCol: "video_url",
    hasCategory: true,
  });

  // فرم افزودن / ویرایش سرفصل
  const [editingCurrId, setEditingCurrId] = useState<string | null>(null);
  const [currTitle, setCurrTitle] = useState<string>("");
  const [currCategory, setCurrCategory] = useState<string>("");
  const [currDescription, setCurrDescription] = useState<string>("");
  const [currVideoUrl, setCurrVideoUrl] = useState<string>("");

  // فرم افزودن سریع ویدیو به کتابخانه
  const [libTitle, setLibTitle] = useState<string>("");
  const [libVideoUrl, setLibVideoUrl] = useState<string>("");
  const [libDescription, setLibDescription] = useState<string>("");
  const [attachItemId, setAttachItemId] = useState<string>("");
  const [attachVideoUrl, setAttachVideoUrl] = useState<string>("");

  // --- وضعیت آزمون‌های استاندارد (/api/exams) ---
  const [termId, setTermId] = useState<string>(FALLBACK_TERM_ID);
  const [examType, setExamType] = useState<"midterm" | "final">("midterm");
  const [examItems, setExamItems] = useState<ExamItem[]>([]);
  const [athletes, setAthletes] = useState<AthleteOption[]>([]);
  const [scores, setScores] = useState<ExamScoreRow[]>([]);
  const [selectedAthleteId, setSelectedAthleteId] = useState<string>("");
  const [draftScores, setDraftScores] = useState<Record<string, ScoreDraft>>({});
  const [newExamTitle, setNewExamTitle] = useState<string>("");
  const [newExamMaxScore, setNewExamMaxScore] = useState<number>(5);
  const [examsLoading, setExamsLoading] = useState<boolean>(false);
  const [examsSaving, setExamsSaving] = useState<boolean>(false);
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

  // --- بارگذاری سرفصل‌ها و کتابخانه ---
  const loadCurriculum = useCallback(async () => {
    setCurriculumLoading(true);
    try {
      const { data, error } = await supabase
        .from("curriculum_items")
        .select("*")
        .eq("level_id", levelId)
        .order("sort_order", { ascending: true });

      if (error) throw new Error(error.message);

      const rows = (data ?? []) as Record<string, unknown>[];
      if (rows.length > 0) {
        const sample = rows[0];
        setDetectedCols({
          descCol:
            "description" in sample
              ? "description"
              : "summary" in sample
              ? "summary"
              : null,
          videoCol:
            "video_url" in sample
              ? "video_url"
              : "media_url" in sample
              ? "media_url"
              : null,
          hasCategory: "category" in sample,
        });
      }

      const normalized: CurriculumItem[] = rows.map((row, idx) => ({
        id: String(row.id ?? idx),
        level_id: Number(row.level_id ?? levelId),
        title: String(row.title ?? "سرفصل آموزشی"),
        category: typeof row.category === "string" ? row.category : null,
        description:
          typeof row.description === "string"
            ? row.description
            : typeof row.summary === "string"
            ? row.summary
            : null,
        video_url:
          typeof row.video_url === "string"
            ? row.video_url
            : typeof row.media_url === "string"
            ? row.media_url
            : null,
        sort_order: typeof row.sort_order === "number" ? row.sort_order : idx,
      }));

      setCurriculumItems(normalized);
    } catch (err: unknown) {
      setFeedback({
        text:
          err instanceof Error
            ? err.message
            : "خطا در بارگذاری سرفصل‌های آموزشی.",
        type: "err",
      });
    } finally {
      setCurriculumLoading(false);
    }
  }, [levelId]);

  useEffect(() => {
    void loadCurriculum();
  }, [loadCurriculum]);

  // ذخیره ایمن در curriculum_items (در صورت نبود ستون اختیاری، با حداقل ستون‌ها تکرار می‌کند)
  async function writeCurriculumRow(
    mode: "insert" | "update",
    payload: {
      title?: string;
      category?: string | null;
      description?: string | null;
      video_url?: string | null;
      sort_order?: number;
    },
    id?: string
  ) {
    const buildBody = (includeOptional: boolean) => {
      const body: Record<string, unknown> = {};
      if (mode === "insert") {
        body.level_id = levelId;
        body.sort_order = payload.sort_order ?? curriculumItems.length + 1;
      }
      if (payload.title !== undefined) body.title = payload.title;

      if (includeOptional) {
        if (detectedCols.hasCategory && payload.category !== undefined) {
          body.category = payload.category;
        }
        if (detectedCols.descCol && payload.description !== undefined) {
          body[detectedCols.descCol] = payload.description;
        }
        if (detectedCols.videoCol && payload.video_url !== undefined) {
          body[detectedCols.videoCol] = payload.video_url;
        }
      } else {
        if (payload.video_url !== undefined && detectedCols.videoCol) {
          body[detectedCols.videoCol] = payload.video_url;
        }
      }
      return body;
    };

    const run = async (body: Record<string, unknown>) => {
      if (mode === "insert") {
        return supabase.from("curriculum_items").insert(body);
      }
      return supabase.from("curriculum_items").update(body).eq("id", id!);
    };

    const first = await run(buildBody(true));
    if (!first.error) return;

    const msg = first.error.message || "";
    if (msg.includes("column") || msg.includes("schema cache")) {
      const retry = await run(buildBody(false));
      if (!retry.error) return;
      throw new Error(retry.error.message);
    }
    throw new Error(msg);
  }

  function resetCurrForm() {
    setEditingCurrId(null);
    setCurrTitle("");
    setCurrCategory("");
    setCurrDescription("");
    setCurrVideoUrl("");
  }

  function startEditCurriculum(item: CurriculumItem) {
    setEditingCurrId(item.id);
    setCurrTitle(item.title);
    setCurrCategory(item.category || "");
    setCurrDescription(item.description || "");
    setCurrVideoUrl(item.video_url || "");
    setFeedback(null);
  }

  async function handleSaveCurriculum(e: React.FormEvent) {
    e.preventDefault();
    if (!currTitle.trim()) return;

    setCurriculumSaving(true);
    setFeedback(null);
    try {
      await writeCurriculumRow(
        editingCurrId ? "update" : "insert",
        {
          title: currTitle.trim(),
          category: currCategory.trim() || null,
          description: currDescription.trim() || null,
          video_url: currVideoUrl.trim() || null,
        },
        editingCurrId || undefined
      );

      setFeedback({
        text: editingCurrId
          ? "سرفصل آموزشی با موفقیت ویرایش شد."
          : "سرفصل آموزشی جدید ثبت شد.",
        type: "ok",
      });
      resetCurrForm();
      await loadCurriculum();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در ذخیره سرفصل.",
        type: "err",
      });
    } finally {
      setCurriculumSaving(false);
    }
  }

  async function handleDeleteCurriculum(item: CurriculumItem) {
    if (!window.confirm(`سرفصل «${item.title}» حذف شود؟`)) return;
    setCurriculumSaving(true);
    setFeedback(null);
    try {
      const { error } = await supabase
        .from("curriculum_items")
        .delete()
        .eq("id", item.id);
      if (error) throw new Error(error.message);

      if (editingCurrId === item.id) resetCurrForm();
      setFeedback({ text: "سرفصل آموزشی حذف شد.", type: "ok" });
      await loadCurriculum();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در حذف سرفصل.",
        type: "err",
      });
    } finally {
      setCurriculumSaving(false);
    }
  }

  async function handleAddLibraryVideo(e: React.FormEvent) {
    e.preventDefault();
    if (!libTitle.trim() || !libVideoUrl.trim()) return;

    setCurriculumSaving(true);
    setFeedback(null);
    try {
      await writeCurriculumRow("insert", {
        title: libTitle.trim(),
        category: "ویدیو آموزشی",
        description: libDescription.trim() || null,
        video_url: libVideoUrl.trim(),
      });
      setLibTitle("");
      setLibVideoUrl("");
      setLibDescription("");
      setFeedback({ text: "منبع ویدیویی جدید به کتابخانه اضافه شد.", type: "ok" });
      await loadCurriculum();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در ثبت ویدیو.",
        type: "err",
      });
    } finally {
      setCurriculumSaving(false);
    }
  }

  async function handleAttachVideoToExisting(e: React.FormEvent) {
    e.preventDefault();
    if (!attachItemId || !attachVideoUrl.trim()) return;

    setCurriculumSaving(true);
    setFeedback(null);
    try {
      await writeCurriculumRow(
        "update",
        { video_url: attachVideoUrl.trim() },
        attachItemId
      );
      setAttachItemId("");
      setAttachVideoUrl("");
      setFeedback({ text: "لینک ویدیو به سرفصل انتخاب‌شده متصل شد.", type: "ok" });
      await loadCurriculum();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در اتصال لینک ویدیو.",
        type: "err",
      });
    } finally {
      setCurriculumSaving(false);
    }
  }

  async function handleRemoveVideoFromLibrary(item: CurriculumItem) {
    if (
      !window.confirm(
        `لینک ویدیوی «${item.title}» از کتابخانه حذف شود؟ (خود سرفصل باقی می‌ماند)`
      )
    ) {
      return;
    }
    setCurriculumSaving(true);
    setFeedback(null);
    try {
      await writeCurriculumRow("update", { video_url: null }, item.id);
      setFeedback({ text: "لینک ویدیو از کتابخانه حذف شد.", type: "ok" });
      await loadCurriculum();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در حذف لینک ویدیو.",
        type: "err",
      });
    } finally {
      setCurriculumSaving(false);
    }
  }

  const libraryItems = useMemo(
    () => curriculumItems.filter((i) => Boolean(i.video_url)),
    [curriculumItems]
  );

  const itemsWithoutVideo = useMemo(
    () => curriculumItems.filter((i) => !i.video_url),
    [curriculumItems]
  );

  // --- بارگذاری آزمون‌ها ---
  const loadExamsData = useCallback(async () => {
    if (!actorProfileId) {
      setExamsLoading(false);
      setFeedback({
        text: "شناسه کاربری یافت نشد. لطفاً مجدداً وارد شوید.",
        type: "err",
      });
      return;
    }

    setExamsLoading(true);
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

      const fetchedItems = (data.items ?? data.examItems ?? []) as ExamItem[];
      const fetchedAthletes = (data.athletes ?? []) as AthleteOption[];
      const fetchedScores = (data.scores ?? []) as ExamScoreRow[];

      setExamItems(fetchedItems);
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
      setExamsLoading(false);
    }
  }, [actorProfileId, termId, levelId, examType]);

  useEffect(() => {
    if (activeTab === "exams") {
      void loadExamsData();
    }
  }, [activeTab, loadExamsData]);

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
    for (const item of examItems) {
      const existing = existingScoreByItemId.get(item.id);
      nextDrafts[item.id] = {
        score: existing != null ? String(existing.score) : "",
        notes: existing?.notes ? String(existing.notes) : "",
      };
    }
    setDraftScores(nextDrafts);
  }, [examItems, existingScoreByItemId]);

  async function handleCreateExamItem(e: React.FormEvent) {
    e.preventDefault();
    if (!actorProfileId || !newExamTitle.trim()) return;

    setExamsSaving(true);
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
          title: newExamTitle.trim(),
          max_score: Math.max(1, Number(newExamMaxScore) || 5),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در افزودن آیتم آزمون.");

      setNewExamTitle("");
      setFeedback({ text: "آیتم آزمون جدید اضافه شد.", type: "ok" });
      await loadExamsData();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در افزودن آیتم آزمون.",
        type: "err",
      });
    } finally {
      setExamsSaving(false);
    }
  }

  async function handleDeleteExamItem(itemId: string, title: string) {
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
      await loadExamsData();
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
      await loadExamsData();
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

    for (const item of examItems) {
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

    setExamsSaving(true);
    setFeedback(null);
    try {
      await persistScores(payload);
      setFeedback({
        text: "نمرات این ورزشکار با موفقیت ذخیره / ویرایش شدند.",
        type: "ok",
      });
      await loadExamsData();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در ذخیره نمرات.",
        type: "err",
      });
    } finally {
      setExamsSaving(false);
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
      await loadExamsData();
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

    setExamsSaving(true);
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
      await loadExamsData();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در حذف نمرات.",
        type: "err",
      });
    } finally {
      setExamsSaving(false);
    }
  }

  const hasAnySavedScoreForAthlete = existingScoreByItemId.size > 0;

  function renderQuickScoreButtons(item: ExamItem, draft: ScoreDraft) {
    return (
      <div className="space-y-1.5 w-full">
        <div className="grid grid-cols-5 gap-1.5 w-full" dir="ltr">
          {QUICK_SCORES.map((val) => {
            const mappedScore = mapQuickScoreToMax(val, item.max_score);
            const isSelected =
              draft.score !== "" && Number(draft.score) === mappedScore;

            return (
              <button
                key={val}
                type="button"
                disabled={examsSaving || !selectedAthleteId}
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
                className={`h-10 md:h-9 w-full min-w-0 rounded-lg text-xs font-black border transition active:scale-95 disabled:opacity-40 ${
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
            <strong className="text-slate-800">{draft.score || "—"}</strong> /{" "}
            {item.max_score}
          </span>
          {item.max_score > 5 && <span>مقیاس ۱ تا ۵</span>}
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-5">
      {/* نوار انتخاب تب‌های اصلی و سطح مهارتی */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3.5 sm:p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="grid grid-cols-3 sm:flex items-center gap-1.5">
          {[
            {
              id: "curriculum" as const,
              label: "سرفصل‌های آموزشی",
              count: curriculumItems.length,
              icon: BookOpen,
            },
            {
              id: "library" as const,
              label: "کتابخانه ویدیویی",
              count: libraryItems.length,
              icon: PlayCircle,
            },
            {
              id: "exams" as const,
              label: "آزمون‌های استاندارد",
              count: examItems.length,
              icon: Award,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setFeedback(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 sm:px-4 py-2 text-[11px] sm:text-xs font-black transition ${
                  active
                    ? "bg-slate-900 text-white shadow-sm"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-600 shrink-0">
            انتخاب سطح:
          </span>
          <select
            value={levelId}
            onChange={(e) => {
              setLevelId(Number(e.target.value));
              resetCurrForm();
              setFeedback(null);
            }}
            className="flex-1 md:flex-none rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold"
          >
            {LEVELS.map((lv) => (
              <option key={lv.id} value={lv.id}>
                {lv.label}
              </option>
            ))}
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

      {/* ==================== تب ۱: سرفصل‌های آموزشی ==================== */}
      {activeTab === "curriculum" && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-emerald-700" />
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900">
                  سرفصل‌های آموزشی —{" "}
                  {LEVELS.find((l) => l.id === levelId)?.label}
                </h2>
                <p className="text-[11px] text-slate-500">
                  افزودن، ویرایش و مدیریت مهارت‌ها و طرح‌درس هر سطح
                </p>
              </div>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
              {curriculumItems.length.toLocaleString("fa-IR")} سرفصل
            </span>
          </div>

          <form
            onSubmit={handleSaveCurriculum}
            className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-800">
                {editingCurrId ? "ویرایش سرفصل آموزشی" : "افزودن سرفصل جدید"}
              </span>
              {editingCurrId && (
                <button
                  type="button"
                  onClick={resetCurrForm}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 hover:underline"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>انصراف از ویرایش</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={currTitle}
                onChange={(e) => setCurrTitle(e.target.value)}
                placeholder="عنوان سرفصل یا مهارت *"
                className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={currCategory}
                onChange={(e) => setCurrCategory(e.target.value)}
                placeholder="دسته‌بندی (مثلاً دریبل، شوت، دفاع)"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={currDescription}
                onChange={(e) => setCurrDescription(e.target.value)}
                placeholder="توضیحات یا نکات کلیدی مربی (اختیاری)"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="url"
                dir="ltr"
                value={currVideoUrl}
                onChange={(e) => setCurrVideoUrl(e.target.value)}
                placeholder="لینک ویدیوی آموزشی (اختیاری - https://...)"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-left"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={curriculumSaving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-black transition disabled:opacity-50"
              >
                {curriculumSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : editingCurrId ? (
                  <Save className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>{editingCurrId ? "ذخیره تغییرات" : "افزودن سرفصل"}</span>
              </button>
            </div>
          </form>

          {curriculumLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs font-bold text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>در حال بارگذاری سرفصل‌ها...</span>
            </div>
          ) : curriculumItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-xs font-bold text-slate-500">
              هنوز سرفصلی برای این سطح ثبت نشده است.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {curriculumItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-black text-slate-900">
                        {idx + 1}. {item.title}
                      </div>
                      {item.category && (
                        <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 shrink-0">
                          {item.category}
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                    {item.video_url && (
                      <a
                        href={item.video_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-800 hover:underline pt-1"
                      >
                        <PlayCircle className="h-3.5 w-3.5" />
                        <span>دارای ویدیوی آموزشی</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-1.5 border-t border-slate-200/70 pt-2.5">
                    <button
                      type="button"
                      disabled={curriculumSaving}
                      onClick={() => startEditCurriculum(item)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-800"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>ویرایش</span>
                    </button>
                    <button
                      type="button"
                      disabled={curriculumSaving}
                      onClick={() => handleDeleteCurriculum(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1.5 text-[11px] font-bold text-rose-700"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== تب ۲: کتابخانه ویدیویی و منابع ==================== */}
      {activeTab === "library" && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <PlayCircle className="h-5 w-5 text-rose-800" />
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900">
                  کتابخانه منابع و ویدیوهای آموزشی —{" "}
                  {LEVELS.find((l) => l.id === levelId)?.label}
                </h2>
                <p className="text-[11px] text-slate-500">
                  این ویدیوها در پنل ورزشکاران برای تمرین در منزل نمایش داده می‌شوند
                </p>
              </div>
            </div>
            <span className="rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-bold text-rose-800">
              {libraryItems.length.toLocaleString("fa-IR")} ویدیو
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* افزودن ویدیوی جدید */}
            <form
              onSubmit={handleAddLibraryVideo}
              className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5"
            >
              <div className="text-xs font-black text-slate-800">
                افزودن ویدیوی جدید به کتابخانه
              </div>
              <input
                type="text"
                required
                value={libTitle}
                onChange={(e) => setLibTitle(e.target.value)}
                placeholder="عنوان ویدیو (مثلاً آموزش لی‌آپ دست چپ) *"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="url"
                required
                dir="ltr"
                value={libVideoUrl}
                onChange={(e) => setLibVideoUrl(e.target.value)}
                placeholder="https://aparat.com/... یا لینک مستقیم ویدیو *"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-left"
              />
              <input
                type="text"
                value={libDescription}
                onChange={(e) => setLibDescription(e.target.value)}
                placeholder="توضیح کوتاه (اختیاری)"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={curriculumSaving}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-black transition disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>ثبت ویدیو در کتابخانه</span>
              </button>
            </form>

            {/* اتصال لینک ویدیو به سرفصل‌های موجود */}
            <form
              onSubmit={handleAttachVideoToExisting}
              className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5"
            >
              <div className="text-xs font-black text-slate-800">
                اتصال ویدیو به یکی از سرفصل‌های موجود
              </div>
              <select
                required
                value={attachItemId}
                onChange={(e) => setAttachItemId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="">انتخاب سرفصل بدون ویدیو...</option>
                {itemsWithoutVideo.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
              <input
                type="url"
                required
                dir="ltr"
                value={attachVideoUrl}
                onChange={(e) => setAttachVideoUrl(e.target.value)}
                placeholder="https://... لینک ویدیوی آموزشی *"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-left"
              />
              <button
                type="submit"
                disabled={curriculumSaving || itemsWithoutVideo.length === 0}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-black transition disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>اتصال لینک به سرفصل</span>
              </button>
            </form>
          </div>

          {curriculumLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs font-bold text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>در حال بارگذاری کتابخانه...</span>
            </div>
          ) : libraryItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-xs font-bold text-slate-500">
              هنوز ویدیویی در کتابخانه این سطح ثبت نشده است.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {libraryItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-black text-slate-900">
                      {item.title}
                    </div>
                    {item.description && (
                      <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    {item.video_url && (
                      <a
                        href={item.video_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3 py-1.5 text-xs font-bold"
                      >
                        <PlayCircle className="h-3.5 w-3.5" />
                        <span>مشاهده ویدیو</span>
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={curriculumSaving}
                      onClick={() => handleRemoveVideoFromLibrary(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1.5 text-[11px] font-bold text-rose-700"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>حذف لینک</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== تب ۳: آزمون‌های استاندارد (ریسپانسیو موبایل با دکمه‌های ۱ تا ۵) ==================== */}
      {activeTab === "exams" && (
        <div className="space-y-4 rounded-2xl bg-white border border-slate-200 p-3.5 sm:p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-rose-800 shrink-0" />
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900">
                  آزمون‌های میان‌ترم و پایان‌ترم سطوح
                </h2>
                <p className="text-[11px] text-slate-500">
                  ثبت و ویرایش سریع نمره با دکمه‌های ۱ تا ۵ (سازگار با موبایل)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setExamType("midterm")}
                className={`rounded-xl px-3.5 py-2 text-xs font-black transition ${
                  examType === "midterm"
                    ? "bg-rose-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                آزمون میان‌ترم
              </button>
              <button
                type="button"
                onClick={() => setExamType("final")}
                className={`rounded-xl px-3.5 py-2 text-xs font-black transition ${
                  examType === "final"
                    ? "bg-rose-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                آزمون پایان‌ترم
              </button>
            </div>
          </div>

          {/* فرم افزودن آیتم آزمون جدید */}
          <form
            onSubmit={handleCreateExamItem}
            className="rounded-2xl bg-slate-50 border border-slate-200 p-3 grid grid-cols-1 sm:grid-cols-4 gap-2"
          >
            <input
              type="text"
              required
              value={newExamTitle}
              onChange={(e) => setNewExamTitle(e.target.value)}
              placeholder="عنوان آیتم آزمون جدید..."
              className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="number"
              min={1}
              max={1000}
              value={newExamMaxScore}
              onChange={(e) => setNewExamMaxScore(Number(e.target.value))}
              placeholder="سقف نمره"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={examsSaving}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-2 text-xs font-black transition disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>افزودن آیتم</span>
            </button>
          </form>

          {examsLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs font-bold text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>در حال بارگذاری آزمون‌ها...</span>
            </div>
          ) : (
            <div className="space-y-4">
              {/* انتخاب ورزشکار */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl bg-amber-50/70 border border-amber-200 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black text-slate-800">
                    ورزشکار:
                  </span>
                  <select
                    value={selectedAthleteId}
                    onChange={(e) => setSelectedAthleteId(e.target.value)}
                    className="flex-1 sm:flex-none rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold min-w-[180px]"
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
                        {existingScoreByItemId.size.toLocaleString("fa-IR")} نمره
                        ثبت‌شده
                      </span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={
                    examsSaving ||
                    !selectedAthleteId ||
                    !hasAnySavedScoreForAthlete
                  }
                  onClick={handleClearAthleteExam}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 px-3.5 py-2 text-xs font-black transition disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>پاک کردن کل آزمون ورزشکار</span>
                </button>
              </div>

              {examItems.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 p-5 text-center text-xs text-slate-500">
                  آیتمی برای این سطح و نوع آزمون ثبت نشده است.
                </div>
              ) : (
                <>
                  {/* نمای موبایل: کارت عمودی تمام‌عرض (هر ۵ دکمه کامل دیده می‌شوند) */}
                  <div className="space-y-3 md:hidden">
                    {examItems.map((item) => {
                      const draft = draftScores[item.id] || {
                        score: "",
                        notes: "",
                      };
                      const existing = existingScoreByItemId.get(item.id);
                      const isSavingRow = busyItemId === `save_${item.id}`;
                      const isDeletingRow = busyItemId === `del_${item.id}`;
                      const isDeletingCat = busyItemId === `cat_${item.id}`;

                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3 shadow-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-xs font-black text-slate-900">
                                {item.title}
                              </div>
                              <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-500">
                                <span>سقف نمره: {item.max_score}</span>
                                {existing && (
                                  <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 font-bold text-emerald-700">
                                    ثبت‌شده: {existing.score}
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={examsSaving || isDeletingCat}
                              onClick={() =>
                                handleDeleteExamItem(item.id, item.title)
                              }
                              title="حذف آیتم از کاتالوگ آزمون"
                              className="rounded-lg border border-slate-200 bg-slate-50 text-slate-500 px-2 py-1 text-xs font-bold"
                            >
                              ×
                            </button>
                          </div>

                          {renderQuickScoreButtons(item, draft)}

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
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              disabled={
                                examsSaving || isSavingRow || !selectedAthleteId
                              }
                              onClick={() => handleSaveSingleItemScore(item)}
                              className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-2 text-xs font-bold transition disabled:opacity-50"
                            >
                              {isSavingRow ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Save className="h-3.5 w-3.5" />
                              )}
                              <span>
                                {existing ? "ویرایش نمره" : "ثبت نمره"}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={
                                examsSaving ||
                                isDeletingRow ||
                                !selectedAthleteId
                              }
                              onClick={() => handleDeleteAthleteItemScore(item)}
                              className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-3 py-2 text-xs font-bold transition disabled:opacity-50"
                            >
                              {isDeletingRow ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              <span>حذف نمره</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* نمای دسکتاپ: جدول */}
                  <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-slate-100 text-slate-700">
                        <tr>
                          <th className="p-3">آیتم آزمون</th>
                          <th className="p-3">سقف</th>
                          <th className="p-3 min-w-[230px]">
                            نمره ورزشکار (۱ تا ۵)
                          </th>
                          <th className="p-3">یادداشت / توضیح</th>
                          <th className="p-3 text-center">عملیات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {examItems.map((item) => {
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
                                {renderQuickScoreButtons(item, draft)}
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
                                  className="w-44 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                />
                              </td>
                              <td className="p-3">
                                <div className="flex flex-wrap items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={
                                      examsSaving ||
                                      isSavingRow ||
                                      !selectedAthleteId
                                    }
                                    onClick={() =>
                                      handleSaveSingleItemScore(item)
                                    }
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
                                    disabled={
                                      examsSaving ||
                                      isDeletingRow ||
                                      !selectedAthleteId
                                    }
                                    onClick={() =>
                                      handleDeleteAthleteItemScore(item)
                                    }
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
                                    disabled={examsSaving || isDeletingCat}
                                    onClick={() =>
                                      handleDeleteExamItem(item.id, item.title)
                                    }
                                    title="حذف آیتم از کاتالوگ آزمون"
                                    className="rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-500 px-2 py-1.5 text-[11px] font-bold transition disabled:opacity-50"
                                  >
                                    ×
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      disabled={examsSaving || !selectedAthleteId}
                      onClick={handleSaveAllScores}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-5 py-2.5 text-xs font-black transition disabled:opacity-50"
                    >
                      {examsSaving ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      <span>ثبت / ویرایش همهٔ نمرات این ورزشکار</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
