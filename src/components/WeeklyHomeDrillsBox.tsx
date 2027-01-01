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
  ShieldCheck,
  Archive,
  ChevronDown,
  Lock,
  BarChart3,
} from "lucide-react";

interface WeeklyHomeDrillsBoxProps {
  athleteId: string;
  actorProfileId: string;
  canSubmit?: boolean;
}

interface DailyLogItem {
  log_date: string;
  day_index: number;
  parent_verified: boolean;
}

interface DrillItem {
  key: string;
  drill_id: string;
  title: string;
  instructions: string | null;
  video_url: string | null;
  xp_reward: number;
  category?: string;
  difficulty_level?: number;
  target_prescription?: string | null;
  target_days_per_week?: number;
  scheduled_days?: number[];
  target_reps: number | null;
  due_date: string | null;
  due_date_jalali: string | null;
  day_of_week: string | null;
  source: "individual" | "assignment" | "class_direct" | "general";
  week_start_date?: string;
  daily_logs?: DailyLogItem[];
  completed_days_count?: number;
  parent_verified_days_count?: number;
  submission_status:
    | "assigned"
    | "completed_by_athlete"
    | "approved_by_coach"
    | string;
  approved_at?: string | null;
}

interface DrillSummary {
  total: number;
  approved: number;
  waiting: number;
  pending: number;
  pct: number;
  dailyCompletedCount: number;
  dailyTargetCount: number;
  compliancePct: number;
  weeklyXpEarned: number;
  weeklyXpCap: number;
}

interface WeeklyChartPoint {
  weekStart: string;
  label: string;
  loggedDays: number;
  targetDays: number;
  approvedCount: number;
  pct: number;
}

interface TodayInfo {
  tehranDate: string;
  yesterdayDate: string;
  dayIndex: number;
  weekStartDate: string;
}

const CATEGORY_LABELS: Record<string, string> = {
  core: "ثبات مرکزی",
  lower_body: "پایین‌تنه",
  upper_body: "بالاتنه",
  balance_agility: "تعادل و پاکار",
  general: "بدنسازی پایه",
};

const IRAN_DAYS = [
  { index: 0, short: "ش", full: "شنبه" },
  { index: 1, short: "ی", full: "یکشنبه" },
  { index: 2, short: "د", full: "دوشنبه" },
  { index: 3, short: "س", full: "سه‌شنبه" },
  { index: 4, short: "چ", full: "چهارشنبه" },
  { index: 5, short: "پ", full: "پنج‌شنبه" },
  { index: 6, short: "ج", full: "جمعه" },
];

function shiftDateString(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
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
  const [archivedItems, setArchivedItems] = useState<DrillItem[]>([]);
  const [summary, setSummary] = useState<DrillSummary | null>(null);
  const [weeklyChart, setWeeklyChart] = useState<WeeklyChartPoint[]>([]);
  const [todayInfo, setTodayInfo] = useState<TodayInfo | null>(null);
  const [canVerify, setCanVerify] = useState<boolean>(false);
  const [showArchive, setShowArchive] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDrills = useCallback(
    async (silent = false) => {
      if (!athleteId || !actorProfileId) return;
      if (!silent) setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(
          `/api/drills/athlete?actorProfileId=${encodeURIComponent(
            actorProfileId
          )}&athleteId=${encodeURIComponent(athleteId)}`,
          { cache: "no-store" }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || "خطا در دریافت تمرین‌های خانه.");
        }
        setItems((data.items ?? []) as DrillItem[]);
        setArchivedItems((data.archivedItems ?? []) as DrillItem[]);
        setSummary((data.summary ?? null) as DrillSummary | null);
        setWeeklyChart((data.weeklyChart ?? []) as WeeklyChartPoint[]);
        setTodayInfo((data.today ?? null) as TodayInfo | null);
        setCanVerify(Boolean(data.canVerify));
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error ? err.message : "خطا در دریافت تمرین‌های خانه."
        );
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [athleteId, actorProfileId]
  );

  useEffect(() => {
    void loadDrills();
  }, [loadDrills]);

  async function handleToggleDay(
    drillId: string,
    logDate: string,
    completed: boolean
  ) {
    // قفل سمت کلاینت: فقط تاریخ امروز به وقت تهران مجاز است
    if (!todayInfo || logDate !== todayInfo.tehranDate) {
      setErrorMsg("فقط تمرین امروز قابل ثبت است؛ سایر روزها قفل هستند.");
      return;
    }

    const key = `day-${drillId}-${logDate}`;
    setBusyKey(key);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/drills/athlete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_day",
          actorProfileId,
          athleteId,
          drillId,
          logDate,
          completed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ثبت تیک روزانه.");
      await loadDrills(true);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ثبت تیک روزانه."
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleVerifyDay(
    drillId: string,
    logDate: string,
    verified: boolean
  ) {
    const key = `verify-${drillId}-${logDate}`;
    setBusyKey(key);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/drills/athlete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_day",
          actorProfileId,
          athleteId,
          drillId,
          logDate,
          verified,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در تأیید والدین.");
      await loadDrills(true);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در تأیید والدین."
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleComplete(drillId: string) {
    setBusyKey(`submit-${drillId}`);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/drills/athlete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_drill",
          actorProfileId,
          athleteId,
          drillId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ثبت ارسال تمرین.");
      await loadDrills(true);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ثبت ارسال تمرین."
      );
    } finally {
      setBusyKey(null);
    }
  }

  const totalCount =
    summary?.total ?? items.length + archivedItems.length;
  const approvedCount = summary?.approved ?? archivedItems.length;
  const waitingCount =
    summary?.waiting ??
    items.filter((i) => i.submission_status === "completed_by_athlete").length;
  const progressPct =
    summary?.pct ??
    (totalCount > 0 ? Math.round((approvedCount / totalCount) * 100) : 0);

  const weeklyXpEarned = summary?.weeklyXpEarned ?? 0;
  const weeklyXpCap = summary?.weeklyXpCap ?? 150;

  const groupedByWeek = useMemo(() => {
    const map = new Map<string, DrillItem[]>();
    for (const item of items) {
      const groupTitle = item.due_date
        ? getIranWeekRangeLabel(item.due_date)
        : "تمرین‌های فعال این هفته";
      if (!map.has(groupTitle)) map.set(groupTitle, []);
      map.get(groupTitle)!.push(item);
    }
    return Array.from(map.entries());
  }, [items]);

  const hasChartData = useMemo(
    () =>
      weeklyChart.some(
        (w) => w.loggedDays > 0 || w.approvedCount > 0 || w.targetDays > 0
      ),
    [weeklyChart]
  );

  return (
    <section
      dir="rtl"
      className="rounded-2xl overflow-hidden border border-amber-200/80 bg-white shadow-sm"
    >
      {/* هدر */}
      <div className="bg-gradient-to-l from-slate-950 via-rose-950 to-slate-900 px-4 sm:px-5 py-3.5 text-white space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center text-amber-300 shrink-0">
              <Dumbbell className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-black">
                تمرینات بدنسازی خانگی (بدون وسیله)
              </h3>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {canSubmit
                  ? "فقط تمرین امروز قابل ثبت است؛ در صورت عدم اجرا، آن روز قفل می‌شود. پس از تکمیل هفته برای مربی ارسال کنید."
                  : "تیک روزانه تمرینات فرزندتان را ببینید و روی روزهای انجام‌شده دکمه تأیید والد را بزنید."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-200 px-2.5 py-1">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {weeklyXpEarned.toLocaleString("fa-IR")} از{" "}
                {weeklyXpCap.toLocaleString("fa-IR")} XP هفته
              </span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 px-2.5 py-1">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>
                تأییدشده: {approvedCount.toLocaleString("fa-IR")} از{" "}
                {totalCount.toLocaleString("fa-IR")}
              </span>
            </span>
            {waitingCount > 0 && (
              <span className="rounded-xl bg-sky-500/20 border border-sky-300/40 text-sky-200 px-2.5 py-1">
                در انتظار مربی: {waitingCount.toLocaleString("fa-IR")}
              </span>
            )}
          </div>
        </div>

        {totalCount > 0 && (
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
        ) : items.length === 0 ? (
          approvedCount > 0 ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center text-xs font-bold text-emerald-800 flex flex-col items-center gap-1.5">
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              <span>
                {canSubmit
                  ? `آفرین! همه تمرین‌های فعال این هفته انجام، تأیید و آرشیو شده‌اند (${approvedCount.toLocaleString("fa-IR")} تمرین).`
                  : `عالی! تمام تمرین‌های این هفته (${approvedCount.toLocaleString("fa-IR")} تمرین) تأیید و آرشیو شده‌اند.`}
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
                  const weekStart =
                    item.week_start_date || todayInfo?.weekStartDate || "";
                  const scheduled = new Set(item.scheduled_days ?? [0, 2, 4]);
                  const logByDate = new Map(
                    (item.daily_logs ?? []).map((l) => [l.log_date, l])
                  );
                  const targetDays = item.target_days_per_week ?? 3;
                  const doneDays = item.completed_days_count ?? 0;

                  return (
                    <div
                      key={item.key}
                      className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-3 transition ${
                        isWaiting
                          ? "bg-amber-50/40 border-amber-200"
                          : "bg-slate-50/70 border-slate-200 hover:border-rose-300"
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-black text-slate-900">
                            {item.title}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-black">
                            <Sparkles className="h-3 w-3" />+{item.xp_reward} XP
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-slate-600">
                          {item.category && (
                            <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5">
                              {CATEGORY_LABELS[item.category] || "بدنسازی پایه"}
                            </span>
                          )}
                          {item.target_prescription && (
                            <span className="rounded-md bg-amber-50 border border-amber-200 text-amber-900 px-2 py-0.5">
                              هدف: {item.target_prescription}
                            </span>
                          )}
                          {dateLabel && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-white border border-slate-200 px-2 py-0.5">
                              <Clock className="h-3 w-3 text-rose-800" />
                              {dateLabel}
                            </span>
                          )}
                        </div>

                        {item.instructions && (
                          <p className="text-[11px] leading-5 text-slate-600">
                            {item.instructions}
                          </p>
                        )}

                        {/* نوار ۷ روزه — قفل سختگیرانه: فقط امروز */}
                        {weekStart && (
                          <div className="rounded-xl bg-white border border-slate-200 p-2.5 space-y-2">
                            <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                              <span>
                                پیشرفت روزانه:{" "}
                                <strong className="text-slate-900">
                                  {doneDays.toLocaleString("fa-IR")} از{" "}
                                  {targetDays.toLocaleString("fa-IR")} روز
                                </strong>
                              </span>
                              <span className="inline-flex items-center gap-1 text-rose-700">
                                <Lock className="h-3 w-3" />
                                <span>قابل ثبت: فقط امروز</span>
                              </span>
                            </div>

                            <div className="grid grid-cols-7 gap-1">
                              {IRAN_DAYS.map((day) => {
                                const dayDate = shiftDateString(
                                  weekStart,
                                  day.index
                                );
                                const log = logByDate.get(dayDate);
                                const isDone = Boolean(log);
                                const isVerified = Boolean(log?.parent_verified);
                                const tehranToday = todayInfo?.tehranDate ?? "";
                                const isToday = tehranToday === dayDate;
                                const isPast = Boolean(
                                  tehranToday && dayDate < tehranToday
                                );
                                const isFuture = Boolean(
                                  tehranToday && dayDate > tehranToday
                                );
                                const isPastMissed = isPast && !isDone;
                                const canToggle = canSubmit && isToday;
                                const canToggleVerify = canVerify && isDone;
                                const isScheduledDay = scheduled.has(day.index);
                                const isBusy =
                                  busyKey === `day-${item.drill_id}-${dayDate}` ||
                                  busyKey === `verify-${item.drill_id}-${dayDate}`;

                                return (
                                  <div
                                    key={day.index}
                                    className="flex flex-col items-center gap-1"
                                  >
                                    <button
                                      type="button"
                                      disabled={
                                        isBusy ||
                                        (!canToggle && !canToggleVerify)
                                      }
                                      onClick={() => {
                                        if (canToggle) {
                                          void handleToggleDay(
                                            item.drill_id,
                                            dayDate,
                                            !isDone
                                          );
                                        } else if (canToggleVerify) {
                                          void handleVerifyDay(
                                            item.drill_id,
                                            dayDate,
                                            !isVerified
                                          );
                                        }
                                      }}
                                      title={
                                        canToggle
                                          ? `${day.full} (امروز) — ${
                                              isDone
                                                ? "برداشتن تیک"
                                                : "ثبت انجام تمرین"
                                            }`
                                          : canToggleVerify
                                          ? `${day.full} — ${
                                              isVerified
                                                ? "لغو تأیید والد"
                                                : "تأیید انجام توسط والد"
                                            }`
                                          : isPastMissed
                                          ? `${day.full} — قفل‌شده (فرصت اجرا گذشته)`
                                          : isFuture
                                          ? `${day.full} — قفل‌شده (هنوز نرسیده)`
                                          : `${day.full} (قفل زمانی)`
                                      }
                                      className={`relative h-10 w-full rounded-lg border text-[11px] font-black flex flex-col items-center justify-center transition ${
                                        isDone
                                          ? isVerified
                                            ? "bg-emerald-600 text-white border-emerald-700"
                                            : "bg-emerald-100 text-emerald-900 border-emerald-400"
                                          : isToday
                                          ? "bg-rose-50 text-rose-900 border-rose-400 ring-1 ring-rose-300"
                                          : isPastMissed
                                          ? "bg-slate-100 text-slate-400 border-slate-200"
                                          : isScheduledDay
                                          ? "bg-amber-50/60 text-slate-500 border-amber-200 border-dashed"
                                          : "bg-slate-50 text-slate-400 border-slate-200"
                                      } ${
                                        canToggle || canToggleVerify
                                          ? "cursor-pointer hover:opacity-90"
                                          : "opacity-75 cursor-not-allowed"
                                      }`}
                                    >
                                      {isBusy ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <>
                                          <span>{day.short}</span>
                                          {isDone ? (
                                            <span className="text-[9px] leading-none">
                                              ✓
                                            </span>
                                          ) : isPastMissed || isFuture ? (
                                            <Lock className="h-2.5 w-2.5 opacity-60 mt-0.5" />
                                          ) : null}
                                        </>
                                      )}
                                    </button>

                                    {canVerify && isDone && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void handleVerifyDay(
                                            item.drill_id,
                                            dayDate,
                                            !isVerified
                                          )
                                        }
                                        className={`inline-flex items-center justify-center rounded px-1 py-0.5 text-[9px] font-black transition ${
                                          isVerified
                                            ? "bg-emerald-600 text-white"
                                            : "bg-slate-200 text-slate-700 hover:bg-emerald-100"
                                        }`}
                                        title={
                                          isVerified
                                            ? "تأیید‌شده توسط والد"
                                            : "ثبت تأیید والد"
                                        }
                                      >
                                        <ShieldCheck className="h-2.5 w-2.5" />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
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
                            disabled={busyKey === `submit-${item.drill_id}`}
                            onClick={() => void handleComplete(item.drill_id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3.5 py-1.5 text-xs font-black transition disabled:opacity-50"
                          >
                            {busyKey === `submit-${item.drill_id}` && (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            )}
                            <span>ارسال برای تأیید مربی</span>
                          </button>
                        ) : (
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-500">
                            هنوز ارسال نشده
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

        {/* نمودار کوچک پایبندی ۴ هفته اخیر */}
        {hasChartData && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-black text-slate-800">
                <BarChart3 className="h-4 w-4 text-rose-800" />
                <span>نمودار پایبندی ۴ هفته اخیر</span>
              </span>
              {summary && (
                <span className="text-[11px] font-bold text-slate-600">
                  این هفته: {summary.compliancePct.toLocaleString("fa-IR")}٪
                </span>
              )}
            </div>
            <div className="h-20 flex items-end justify-around gap-3 border-b border-slate-200 pb-1">
              {weeklyChart.map((w) => {
                const heightPct = w.pct > 0 ? Math.max(14, w.pct) : 6;
                const barCls =
                  w.pct >= 80
                    ? "bg-emerald-500"
                    : w.pct >= 40
                    ? "bg-amber-400"
                    : w.pct > 0
                    ? "bg-rose-500"
                    : "bg-slate-300";
                return (
                  <div
                    key={w.weekStart}
                    className="flex-1 max-w-[60px] h-full flex flex-col items-center justify-end gap-1"
                  >
                    <span className="text-[10px] font-black text-slate-700">
                      {w.pct.toLocaleString("fa-IR")}٪
                    </span>
                    <div
                      className={`w-full rounded-t-md transition-all duration-500 ${barCls}`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-around gap-3">
              {weeklyChart.map((w) => (
                <span
                  key={w.weekStart}
                  className="flex-1 max-w-[60px] text-center text-[10px] font-bold text-slate-500"
                >
                  {w.label}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* آرشیو جمع‌شونده تمرینات تأییدشده */}
        {archivedItems.length > 0 && (
          <div className="border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setShowArchive((v) => !v)}
              className="w-full flex items-center justify-between gap-2 rounded-xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-black text-emerald-900 transition"
            >
              <span className="inline-flex items-center gap-1.5">
                <Archive className="h-3.5 w-3.5 text-emerald-700" />
                <span>
                  آرشیو تمرینات تأییدشده (
                  {archivedItems.length.toLocaleString("fa-IR")} تمرین)
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${
                  showArchive ? "rotate-180" : ""
                }`}
              />
            </button>

            {showArchive && (
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {archivedItems.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-xl bg-white border border-emerald-200/80 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-black text-slate-800 truncate">
                        {item.title}
                      </div>
                      {item.approved_at && (
                        <div className="text-[10px] text-slate-400">
                          تأییدشده در{" "}
                          {toJalaliLabel(item.approved_at.slice(0, 10))}
                        </div>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-black shrink-0">
                      <CheckCircle2 className="h-3 w-3" />+{item.xp_reward} XP
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
