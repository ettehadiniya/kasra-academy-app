"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Dumbbell,
  CalendarDays,
  CheckCircle2,
  Clock,
  Sparkles,
  ExternalLink,
  Loader2,
} from "lucide-react";

interface WeeklyHomeDrillsBoxProps {
  athleteId: string;
  actorProfileId: string;
  canSubmit?: boolean;
}

interface DrillItem {
  key: string;
  drill_id: string;
  title: string;
  instructions: string | null;
  video_url: string | null;
  xp_reward: number;
  target_reps: number | null;
  due_date: string | null;
  due_date_jalali: string | null;
  day_of_week: string | null;
  source: "assignment" | "general";
  submission_status:
    | "assigned"
    | "completed_by_athlete"
    | "approved_by_coach"
    | string;
}

function toJalaliLabel(dateStr: string): string {
  try {
    const d = new Date(`${dateStr}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) return dateStr;
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      weekday: "long",
      month: "long",
      day: "numeric",
    }).format(d);
  } catch {
    return dateStr;
  }
}

function getIranWeekRangeLabel(dateStr: string): string {
  try {
    const d = new Date(`${dateStr}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) return "برنامه هفتگی";
    const satOffset = (d.getUTCDay() + 1) % 7;
    const start = new Date(d.getTime() - satOffset * 86400000);
    const end = new Date(start.getTime() + 6 * 86400000);
    const fmt = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      month: "long",
      day: "numeric",
    });
    return `هفته ${fmt.format(start)} تا ${fmt.format(end)}`;
  } catch {
    return "برنامه هفتگی";
  }
}

export default function WeeklyHomeDrillsBox({
  athleteId,
  actorProfileId,
  canSubmit = true,
}: WeeklyHomeDrillsBoxProps) {
  const [items, setItems] = useState<DrillItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDrills = useCallback(async () => {
    if (!athleteId || !actorProfileId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/drills/athlete?actorProfileId=${encodeURIComponent(
          actorProfileId
        )}&athleteId=${encodeURIComponent(athleteId)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در دریافت تمرین‌های خانه.");
      setItems((data.items ?? []) as DrillItem[]);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در دریافت تمرین‌های خانه."
      );
    } finally {
      setLoading(false);
    }
  }, [athleteId, actorProfileId]);

  useEffect(() => {
    void loadDrills();
  }, [loadDrills]);

  async function handleComplete(drillId: string) {
    setBusyId(drillId);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/drills/athlete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          athleteId,
          drillId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ثبت انجام تمرین.");
      setItems((prev) =>
        prev.map((item) =>
          item.drill_id === drillId
            ? {
                ...item,
                submission_status: data.status || "completed_by_athlete",
              }
            : item
        )
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ثبت انجام تمرین."
      );
    } finally {
      setBusyId(null);
    }
  }

  const approvedCount = useMemo(
    () => items.filter((i) => i.submission_status === "approved_by_coach").length,
    [items]
  );

  const completedCount = useMemo(
    () =>
      items.filter((i) => i.submission_status === "completed_by_athlete").length,
    [items]
  );

  const progressPct =
    items.length > 0 ? Math.round((approvedCount / items.length) * 100) : 0;

  const visibleItems = useMemo(
    () => items.filter((i) => i.submission_status !== "approved_by_coach"),
    [items]
  );

  const groupedByWeek = useMemo(() => {
    const map = new Map<string, DrillItem[]>();
    for (const item of visibleItems) {
      const groupTitle = item.due_date
        ? getIranWeekRangeLabel(item.due_date)
        : "تمرین‌های فعال این هفته";
      if (!map.has(groupTitle)) map.set(groupTitle, []);
      map.get(groupTitle)!.push(item);
    }
    return Array.from(map.entries());
  }, [visibleItems]);

  return (
    <section
      dir="rtl"
      className="rounded-2xl overflow-hidden border border-amber-200/80 bg-white shadow-sm"
    >
      <div className="bg-gradient-to-l from-slate-950 via-rose-950 to-slate-900 px-4 sm:px-5 py-3.5 text-white space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center text-amber-300 shrink-0">
              <Dumbbell className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-black">
                برنامه هفتگی تکالیف و تمرین در خانه
              </h3>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {canSubmit
                  ? "پس از انجام هر تمرین، دکمه «انجام دادم» را بزنید تا مربی تأیید و XP ثبت کند."
                  : "گزارش وضعیت انجام و تأیید تمرینات خانگی فرزندتان در این هفته (نمایش مخصوص والدین)"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 px-2.5 py-1">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                تأییدشده مربی: {approvedCount.toLocaleString("fa-IR")} از{" "}
                {items.length.toLocaleString("fa-IR")}
              </span>
            </span>
            {completedCount > 0 && (
              <span className="rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-200 px-2.5 py-1">
                در انتظار بررسی: {completedCount.toLocaleString("fa-IR")}
              </span>
            )}
          </div>
        </div>

        {items.length > 0 && (
          <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>

      <div className="p-4 space-y-4">
        {errorMsg && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs font-bold text-rose-800">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>در حال بارگذاری تمرین‌های هفتگی...</span>
          </div>
        ) : visibleItems.length === 0 ? (
          approvedCount > 0 ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center text-xs font-bold text-emerald-800 flex flex-col items-center gap-1.5">
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              <span>
                {canSubmit
                  ? `آفرین! تمام تمرین‌های خانگی این هفته انجام و توسط مربی تأیید شده‌اند (${approvedCount.toLocaleString("fa-IR")} تمرین).`
                  : `عالی! تمام تمرین‌های خانگی این هفته (${approvedCount.toLocaleString("fa-IR")} تمرین) انجام و توسط مربی تأیید شده‌اند.`}
              </span>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
              هنوز تمرین خانگی فعالی برای این هفته ثبت نشده است.
            </div>
          )
        ) : (
          groupedByWeek.map(([weekLabel, groupItems]) => (
            <div key={weekLabel} className="space-y-2.5">
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-black text-amber-950">
                <CalendarDays className="h-3.5 w-3.5 text-amber-700" />
                <span>{weekLabel}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {groupItems.map((item) => {
                  const isWaiting =
                    item.submission_status === "completed_by_athlete";
                  const dateLabel = item.due_date
                    ? toJalaliLabel(item.due_date)
                    : item.due_date_jalali || item.day_of_week || null;

                  return (
                    <div
                      key={item.key}
                      className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-3 transition ${
                        isWaiting
                          ? "bg-amber-50/40 border-amber-200"
                          : "bg-slate-50/70 border-slate-200 hover:border-rose-300"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-black text-slate-900">
                            {item.title}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-black">
                            <Sparkles className="h-3 w-3" />+{item.xp_reward} XP
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-600">
                          {dateLabel && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-white border border-slate-200 px-2 py-0.5">
                              <Clock className="h-3 w-3 text-rose-800" />
                              {dateLabel}
                            </span>
                          )}
                          {item.target_reps && (
                            <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5">
                              تکرار هدف:{" "}
                              {item.target_reps.toLocaleString("fa-IR")}
                            </span>
                          )}
                        </div>

                        {item.instructions && (
                          <p className="text-[11px] leading-5 text-slate-600">
                            {item.instructions}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                        {item.video_url ? (
                          <a
                            href={item.video_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-800 hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>ویدیوی آموزش</span>
                          </a>
                        ) : (
                          <span />
                        )}

                        {isWaiting ? (
                          <span className="inline-flex items-center gap-1 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1.5 text-[11px] font-black">
                            <Clock className="h-3.5 w-3.5" />
                            <span>در انتظار تأیید مربی</span>
                          </span>
                        ) : canSubmit ? (
                          <button
                            type="button"
                            disabled={busyId === item.drill_id}
                            onClick={() => handleComplete(item.drill_id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3.5 py-1.5 text-xs font-black transition disabled:opacity-50"
                          >
                            {busyId === item.drill_id && (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            <span>انجام دادم</span>
                          </button>
                        ) : (
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-500">
                            هنوز انجام نشده
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
