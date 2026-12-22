"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Loader2,
  PlayCircle,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

interface AthleteCurriculumViewProps {
  athleteId?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
}

interface CurriculumItem {
  id: string;
  level_id: number;
  title: string;
  category?: string | null;
  description?: string | null;
  video_url?: string | null;
  sort_order?: number | null;
}

interface ExamItemRow {
  id: string;
  exam_type: "midterm" | "final";
  title: string;
  max_score: number;
  description?: string | null;
  sort_order?: number;
}

interface ExamScoreRow {
  exam_item_id: string;
  score: number;
  notes?: string | null;
}

const LEVEL_TITLES: Record<number, string> = {
  1: "سطح ۱: مقدماتی",
  2: "سطح ۲: مبتدی (بنیادی)",
  3: "سطح ۳: نیمه‌پیشرفته",
  4: "سطح ۴: پیشرفته",
  5: "سطح ۵: حرفه‌ای (نخبگان)",
};

function sanitizeExternalUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

export default function AthleteCurriculumView({
  athleteId,
  collapsible = false,
  defaultOpen = false,
}: AthleteCurriculumViewProps) {
  const requestIdRef = useRef(0);

  const [isOpen, setIsOpen] = useState<boolean>(collapsible ? defaultOpen : true);
  const [activeTab, setActiveTab] = useState<"skills" | "library" | "exams">(
    "skills"
  );
  const [levelId, setLevelId] = useState<number>(1);
  const [items, setItems] = useState<CurriculumItem[]>([]);
  const [examItems, setExamItems] = useState<ExamItemRow[]>([]);
  const [examScores, setExamScores] = useState<ExamScoreRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const resolvedAthleteId = useMemo(() => {
    if (athleteId) return athleteId.trim();
    if (typeof window === "undefined") return "";
    try {
      const raw = localStorage.getItem("kasra_user");
      const parsed = raw ? JSON.parse(raw) : null;
      return typeof parsed?.id === "string" ? parsed.id.trim() : "";
    } catch {
      return "";
    }
  }, [athleteId]);

  const loadCurriculum = useCallback(async () => {
    const reqId = ++requestIdRef.current;

    if (!resolvedAthleteId) {
      setItems([]);
      setExamItems([]);
      setExamScores([]);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [enrRes, athRes] = await Promise.all([
        supabase
          .from("enrollments")
          .select("term_id, class_id, classes(level_id)")
          .eq("athlete_id", resolvedAthleteId)
          .eq("enrollment_status", "active")
          .order("enrolled_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("athlete_profiles")
          .select("current_level_id")
          .eq("athlete_id", resolvedAthleteId)
          .maybeSingle(),
      ]);

      if (reqId !== requestIdRef.current) return;

      const enrClass = enrRes.data?.classes as
        | { level_id?: number | null }
        | { level_id?: number | null }[]
        | null
        | undefined;
      const classLevel = Array.isArray(enrClass)
        ? enrClass[0]?.level_id
        : enrClass?.level_id;

      const rawLevel = Number(athRes.data?.current_level_id || classLevel || 1);
      const resolvedLevel =
        Number.isFinite(rawLevel) && rawLevel > 0 ? Math.round(rawLevel) : 1;
      const resolvedTerm = String(enrRes.data?.term_id || "");

      setLevelId(resolvedLevel);

      // کوئری ایمن برای curriculum_items
      const currRes = await supabase
        .from("curriculum_items")
        .select("*")
        .eq("level_id", resolvedLevel)
        .order("sort_order", { ascending: true });

      if (reqId !== requestIdRef.current) return;

      if (currRes.error) {
        throw new Error(currRes.error.message);
      }

      const normalizedItems: CurriculumItem[] = (
        (currRes.data ?? []) as Record<string, unknown>[]
      ).map((row, idx) => ({
        id: String(row.id ?? idx),
        level_id: Number(row.level_id ?? resolvedLevel),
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

      setItems(normalizedItems);

      // دریافت ایمن آیتم‌های آزمون با ستون‌های واقعی level_number و skill_title
      try {
        const examItemRes = await supabase
          .from("level_exam_items")
          .select("*")
          .eq("level_number", resolvedLevel);

        if (reqId !== requestIdRef.current) return;

        if (!examItemRes.error && Array.isArray(examItemRes.data)) {
          const normalizedExams: ExamItemRow[] = (
            examItemRes.data as Record<string, unknown>[]
          )
            .map((row, idx) => {
              const rawType = String(row.exam_type ?? "midterm")
                .trim()
                .toLowerCase();
              const parsedMax = Number(row.max_score ?? 5);
              return {
                id: String(row.id ?? idx),
                exam_type: (rawType === "final" ? "final" : "midterm") as
                  | "midterm"
                  | "final",
                title: String(row.skill_title ?? row.title ?? "آیتم آزمون"),
                max_score:
                  Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 5,
                description:
                  typeof row.description === "string" ? row.description : null,
                sort_order:
                  typeof row.sort_order === "number" ? row.sort_order : idx,
              };
            })
            .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

          setExamItems(normalizedExams);
        } else {
          setExamItems([]);
        }
      } catch {
        if (reqId === requestIdRef.current) setExamItems([]);
      }

      // دریافت ایمن نمرات آزمون ورزشکار
      try {
        let scoreQuery = supabase
          .from("athlete_exam_scores")
          .select("*")
          .eq("athlete_id", resolvedAthleteId);

        if (resolvedTerm) {
          scoreQuery = scoreQuery.eq("term_id", resolvedTerm);
        }

        const scoreRes = await scoreQuery;
        if (reqId !== requestIdRef.current) return;

        if (!scoreRes.error && Array.isArray(scoreRes.data)) {
          const normalizedScores: ExamScoreRow[] = (
            scoreRes.data as Record<string, unknown>[]
          ).map((row) => ({
            exam_item_id: String(row.exam_item_id ?? ""),
            score: Number(row.score ?? 0),
            notes: typeof row.notes === "string" ? row.notes : null,
          }));
          setExamScores(normalizedScores);
        } else {
          setExamScores([]);
        }
      } catch {
        if (reqId === requestIdRef.current) setExamScores([]);
      }
    } catch (err: unknown) {
      if (reqId === requestIdRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : "خطا در بارگذاری سرفصل‌های آموزشی."
        );
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [resolvedAthleteId]);

  useEffect(() => {
    void loadCurriculum();
  }, [loadCurriculum]);

  const libraryItems = useMemo(
    () => items.filter((i) => Boolean(sanitizeExternalUrl(i.video_url))),
    [items]
  );

  const scoreMap = useMemo(
    () => new Map(examScores.map((s) => [s.exam_item_id, s])),
    [examScores]
  );

  const midtermExams = useMemo(
    () => examItems.filter((e) => e.exam_type === "midterm"),
    [examItems]
  );
  const finalExams = useMemo(
    () => examItems.filter((e) => e.exam_type === "final"),
    [examItems]
  );

  const scoredExamCount = useMemo(
    () => examItems.filter((e) => scoreMap.has(e.id)).length,
    [examItems, scoreMap]
  );

  return (
    <div
      dir="rtl"
      className="space-y-4 rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-block rounded-full bg-rose-100 px-3 py-0.5 text-[11px] font-black text-rose-900">
              {LEVEL_TITLES[levelId] || `سطح ${levelId}`}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
              {items.length.toLocaleString("fa-IR")} سرفصل
            </span>
            {examItems.length > 0 && (
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                نمره آزمون: {scoredExamCount.toLocaleString("fa-IR")}/
                {examItems.length.toLocaleString("fa-IR")}
              </span>
            )}
          </div>
          <h2 className="mt-1.5 text-base font-black text-slate-900">
            سرفصل‌های آموزشی و آزمون‌های ترم
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {collapsible && (
            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              aria-expanded={isOpen}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-2 text-xs font-black text-slate-800 transition"
            >
              <span>{isOpen ? "بستن" : "باز کردن"}</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${
                  isOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {isOpen && (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "skills", label: "سرفصل‌های کلی سطح", icon: BookOpen },
              { id: "library", label: "منابع ویدیویی", icon: PlayCircle },
              { id: "exams", label: "آزمون میان‌ترم و پایان‌ترم", icon: Award },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() =>
                    setActiveTab(tab.id as "skills" | "library" | "exams")
                  }
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${
                    active
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs font-bold text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>در حال بارگذاری سرفصل‌ها...</span>
            </div>
          ) : activeTab === "skills" ? (
            items.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 text-center text-xs font-bold text-slate-500">
                هنوز سرفصل کلی برای این سطح ثبت نشده است.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-black text-slate-900">
                        {idx + 1}. {item.title}
                      </div>
                      {item.category && (
                        <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                          {item.category}
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )
          ) : activeTab === "library" ? (
            libraryItems.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 text-center text-xs font-bold text-slate-500">
                هنوز ویدیوی آموزشی برای این سطح بارگذاری نشده است.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {libraryItems.map((item) => {
                  const safeUrl = sanitizeExternalUrl(item.video_url);
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black text-slate-900 truncate">
                          {item.title}
                        </div>
                        {item.description && (
                          <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                            {item.description}
                          </div>
                        )}
                      </div>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3 py-1.5 text-xs font-bold shrink-0"
                        >
                          <PlayCircle className="h-3.5 w-3.5" />
                          <span>مشاهده</span>
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-4">
              {[
                { title: "آزمون میان‌ترم", list: midtermExams },
                { title: "آزمون پایان‌ترم", list: finalExams },
              ].map((group) => (
                <div key={group.title} className="space-y-2">
                  <h3 className="text-xs font-black text-slate-800">
                    {group.title}
                  </h3>
                  {group.list.length === 0 ? (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-500">
                      آیتمی برای {group.title} تعریف نشده است.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {group.list.map((ex) => {
                        const sc = scoreMap.get(ex.id);
                        return (
                          <div
                            key={ex.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs"
                          >
                            <div>
                              <div className="font-black text-slate-900">
                                {ex.title}
                              </div>
                              {ex.description && (
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {ex.description}
                                </div>
                              )}
                              {sc?.notes && (
                                <div className="text-[11px] text-emerald-700 mt-0.5">
                                  یادداشت مربی: {sc.notes}
                                </div>
                              )}
                            </div>
                            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1 font-black text-slate-900">
                              {sc ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                  <span>
                                    {sc.score} از {ex.max_score}
                                  </span>
                                </>
                              ) : (
                                <span className="text-slate-500">
                                  ثبت نشده (سقف {ex.max_score})
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
