"use client";

import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Headphones,
  Video,
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  Sparkles,
  PlayCircle,
  Volume2,
  Award,
} from "lucide-react";

interface MediaItem {
  id: string;
  title: string;
  description: string | null;
  media_type: "audio" | "video";
  category: string;
  media_url: string;
  cover_url: string | null;
}

interface AssignmentRow {
  id: string;
  media_id: string;
  coach_note: string | null;
  is_completed: boolean;
  media_library: MediaItem | MediaItem[] | null;
}

interface AthleteMediaLibraryProps {
  athleteId: string;
}

export default function AthleteMediaLibrary({
  athleteId,
}: AthleteMediaLibraryProps) {
  const [items, setItems] = useState<
    Array<{
      assignmentId: string;
      coachNote: string | null;
      isCompleted: boolean;
      media: MediaItem;
    }>
  >([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("همه");
  const [selectedType, setSelectedType] = useState<"all" | "audio" | "video">(
    "all"
  );
  const [loading, setLoading] = useState(true);

  async function loadAssignedMedia() {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("athlete_media_assignments")
        .select(
          `
          id,
          media_id,
          coach_note,
          is_completed,
          media_library (
            id,
            title,
            description,
            media_type,
            category,
            media_url,
            cover_url
          )
        `
        )
        .eq("athlete_id", athleteId)
        .order("assigned_at", { ascending: false });

      if (!error && data) {
        const parsed: Array<{
          assignmentId: string;
          coachNote: string | null;
          isCompleted: boolean;
          media: MediaItem;
        }> = [];

        for (const row of data as AssignmentRow[]) {
          const mediaObj = Array.isArray(row.media_library)
            ? row.media_library[0]
            : row.media_library;
          if (mediaObj) {
            parsed.push({
              assignmentId: row.id,
              coachNote: row.coach_note,
              isCompleted: row.is_completed,
              media: mediaObj,
            });
          }
        }
        setItems(parsed);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (athleteId) loadAssignedMedia();
  }, [athleteId]);

  const categories = useMemo(() => {
    const set = new Set<string>(["همه"]);
    for (const item of items) {
      if (item.media.category) set.add(item.media.category);
    }
    return Array.from(set);
  }, [items]);

  const completedCount = useMemo(
    () => items.filter((i) => i.isCompleted).length,
    [items]
  );

  const completionPercent = useMemo(() => {
    if (items.length === 0) return 0;
    return Math.round((completedCount / items.length) * 100);
  }, [items, completedCount]);

  const filteredItems = useMemo(() => {
    return items.filter((i) => {
      const matchCat =
        selectedCategory === "همه" || i.media.category === selectedCategory;
      const matchType =
        selectedType === "all" || i.media.media_type === selectedType;
      return matchCat && matchType;
    });
  }, [items, selectedCategory, selectedType]);

  async function toggleCompleted(assignmentId: string, current: boolean) {
    const { error } = await supabase
      .from("athlete_media_assignments")
      .update({ is_completed: !current })
      .eq("id", assignmentId);

    if (!error) {
      setItems((prev) =>
        prev.map((x) =>
          x.assignmentId === assignmentId ? { ...x, isCompleted: !current } : x
        )
      );
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-5 text-xs font-bold text-slate-400 border border-slate-200 text-center">
        در حال آماده‌سازی کتابخانه اختصاصی...
      </div>
    );
  }

  if (items.length === 0) return null;

  return (
    <section className="rounded-3xl bg-white p-5 shadow-md border border-slate-200/90 space-y-5">
      {/* هدر گرافیکی کتابخانه */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 p-4 sm:p-5 text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/40 px-3 py-0.5 text-[11px] font-bold text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              <span>محتوای منتخب مربی</span>
            </div>
            <h4 className="flex items-center gap-2 text-base sm:text-lg font-black">
              <FolderKanban className="h-5 w-5 text-amber-300" />
              کتابخانه صوتی و تصویری اختصاصی
            </h4>
            <p className="text-[11px] text-slate-300">
              فایل‌های آموزشی، آنالیز حرکت و پادکست‌های فعال‌شده برای پروفایل
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-2.5 text-center shrink-0">
            <div className="flex items-center justify-center gap-1 text-[11px] font-bold text-amber-200">
              <Award className="h-3.5 w-3.5 text-amber-300" />
              <span>پیشرفت مطالعه</span>
            </div>
            <div className="mt-0.5 text-xl font-black text-amber-300">
              {completionPercent}%
            </div>
            <div className="text-[10px] text-slate-300">
              {completedCount} از {items.length} مورد تکمیل‌شده
            </div>
          </div>
        </div>

        {/* نوار پیشرفت */}
        <div className="mt-4 h-2 w-full rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-l from-amber-400 to-rose-500 transition-all duration-500"
            style={{ width: `${completionPercent}%` }}
          />
        </div>
      </div>

      {/* فیلتر نوع رسانه و دسته‌بندی موضوعی */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div className="inline-flex rounded-xl bg-slate-100 p-1 w-fit">
          <button
            type="button"
            onClick={() => setSelectedType("all")}
            className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
              selectedType === "all"
                ? "bg-slate-900 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            همه رسانه‌ها
          </button>
          <button
            type="button"
            onClick={() => setSelectedType("video")}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
              selectedType === "video"
                ? "bg-rose-900 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Video className="h-3.5 w-3.5" />
            <span>تصویری</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedType("audio")}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
              selectedType === "audio"
                ? "bg-amber-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Headphones className="h-3.5 w-3.5" />
            <span>صوتی</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-3 py-1 text-[11px] font-bold border transition ${
                selectedCategory === cat
                  ? "bg-rose-950 text-amber-200 border-rose-950 shadow-sm"
                  : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* کارت‌های گرافیکی آیتم‌ها */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredItems.map(({ assignmentId, coachNote, isCompleted, media }) => {
          const isVideo = media.media_type === "video";
          return (
            <article
              key={assignmentId}
              className="group overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-b from-white to-slate-50/80 shadow-sm hover:shadow-md hover:border-rose-300/70 transition flex flex-col justify-between"
            >
              <div>
                {/* بنر بالای کارت */}
                <div className="relative h-32 w-full overflow-hidden bg-slate-900">
                  {media.cover_url ? (
                    <img
                      src={media.cover_url}
                      alt={media.title}
                      className="h-full w-full object-cover opacity-80 group-hover:scale-105 transition duration-500"
                    />
                  ) : (
                    <div
                      className={`h-full w-full flex items-center justify-center ${
                        isVideo
                          ? "bg-gradient-to-bl from-rose-950 via-slate-900 to-slate-950"
                          : "bg-gradient-to-bl from-amber-900 via-slate-900 to-slate-950"
                      }`}
                    >
                      {isVideo ? (
                        <PlayCircle className="h-12 w-12 text-amber-300/80" />
                      ) : (
                        <Volume2 className="h-12 w-12 text-amber-300/80" />
                      )}
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />

                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-black text-white shadow ${
                        isVideo ? "bg-rose-800" : "bg-amber-600"
                      }`}
                    >
                      {isVideo ? (
                        <>
                          <Video className="h-3 w-3" />
                          <span>ویدیو آموزشی</span>
                        </>
                      ) : (
                        <>
                          <Headphones className="h-3 w-3" />
                          <span>فایل صوتی</span>
                        </>
                      )}
                    </span>
                    <span className="rounded-lg bg-white/90 text-slate-900 px-2.5 py-1 text-[10px] font-extrabold shadow">
                      {media.category}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleCompleted(assignmentId, isCompleted)}
                    className={`absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[10px] font-black shadow transition ${
                      isCompleted
                        ? "bg-emerald-500 text-white"
                        : "bg-white/95 text-slate-800 hover:bg-emerald-50"
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{isCompleted ? "دیده شد" : "ثبت مشاهده"}</span>
                  </button>
                </div>

                {/* محتوای متنی کارت */}
                <div className="p-4 space-y-2">
                  <h5 className="text-sm font-black text-slate-900 leading-6">
                    {media.title}
                  </h5>

                  {media.description && (
                    <p className="text-[11px] text-slate-600 leading-5">
                      {media.description}
                    </p>
                  )}

                  {coachNote && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200/90 px-3 py-2 text-[11px] font-bold text-amber-950 leading-5">
                      یادداشت مربی: {coachNote}
                    </div>
                  )}
                </div>
              </div>

              {/* بخش پخش‌کننده یا لینک مشاهده */}
              <div className="px-4 pb-4 pt-1">
                {isVideo ? (
                  <a
                    href={media.media_url}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-rose-900 text-white px-3.5 py-2.5 text-xs font-extrabold transition shadow-sm"
                  >
                    <PlayCircle className="h-4 w-4 text-amber-300" />
                    <span>پخش / مشاهده ویدیو</span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                  </a>
                ) : (
                  <div className="rounded-xl bg-slate-100 p-2 border border-slate-200/80">
                    <audio
                      controls
                      src={media.media_url}
                      className="w-full h-9"
                    />
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
