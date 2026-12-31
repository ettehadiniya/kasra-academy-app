"use client";

import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { resolveMediaUrl } from "@/lib/media";
import ConditioningTestsTracker from "@/components/ConditioningTestsTracker";
import AthleteShootingTracker from "@/components/AthleteShootingTracker";
import WalletTopupManager from "@/components/WalletTopupManager";
import WalletTuitionSettlementBox from "@/components/WalletTuitionSettlementBox";
import WalletXpConverterBox from "@/components/WalletXpConverterBox";
import {
  Flame,
  Trophy,
  Medal,
  TrendingUp,
  CalendarCheck2,
  Dumbbell,
  MessageSquareHeart,
  Sparkles,
  Wallet,
  Star,
  BarChart3,
  CheckCircle2,
  Activity,
  Target,
  ChevronDown,
} from "lucide-react";

export interface ParentChildSummary {
  athlete_id: string;
  athlete_name: string;
  current_level_id: number | null;
  level_title: string | null;
  class_code: string | null;
  class_title: string | null;
  remaining_tuition: number | null;
  payment_status: string | null;
  last_attendance_status: string | null;
  total_xp: number | null;
  tuition_amount?: number | null;
  discount_amount?: number | null;
  admin_discount_percent?: number | null;
  paid_amount?: number | null;
}

interface ParentChildVisualDashboardProps {
  child: ParentChildSummary;
  avatarUrl?: string | null;
  actorProfileId: string;
  isDemo?: boolean;
}

interface EvaluationItem {
  session_number: number;
  eval_date: string | null;
  learning_score: number | null;
  xp_awarded: number | null;
  note?: string | null;
}

interface BehaviorItem {
  log_type: string;
  tag: string;
  note?: string | null;
  created_at: string;
}

interface BadgeItem {
  id: string;
  title: string;
  desc: string;
  current: number;
  target: number;
  unlocked: boolean;
}

interface SessionFeedbackPayload {
  ok?: boolean;
  coach_name?: string | null;
  streak?: number;
  present_total?: number;
  total_xp?: number;
  class_rank?: number | null;
  class_total?: number;
  xp_to_next_rank?: number | null;
  badges?: BadgeItem[];
  evaluations?: EvaluationItem[];
  behaviors?: BehaviorItem[];
}

interface AttendanceRaw {
  class_id?: string | null;
  status?: string | null;
  session_number?: number | null;
}

interface DrillRaw {
  submission_status?: string | null;
}

interface DrillSummary {
  total: number;
  approved: number;
  waiting: number;
  pending: number;
  pct: number;
  dailyCompletedCount: number;
  dailyTargetCount: number;
  rawLoggedDaysThisWeek?: number;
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

interface DrillApiResponse {
  ok?: boolean;
  items?: DrillRaw[];
  summary?: DrillSummary;
  weeklyChart?: WeeklyChartPoint[];
}

function normalizeStatus(raw?: string | null): "present" | "late" | "absent" {
  const s = String(raw || "").trim().toLowerCase();
  if (["present", "حاضر", "on_time"].includes(s)) return "present";
  if (["late", "تأخیر", "تاخیر"].includes(s)) return "late";
  return "absent";
}

function formatPaymentStatusLabel(
  status: string | null,
  tuitionAmount?: number | null
): string {
  if (
    tuitionAmount !== undefined &&
    tuitionAmount !== null &&
    Number(tuitionAmount) <= 0 &&
    status !== "exempt" &&
    status !== "refunded"
  ) {
    return "شهریه ثبت نشده";
  }
  switch (status) {
    case "paid":
      return "تسویه کامل";
    case "partial":
      return "پرداخت ناقص";
    case "pending":
      return "در انتظار پرداخت";
    case "exempt":
      return "معاف";
    case "refunded":
      return "عودت داده‌شده";
    default:
      return "ثبت نشده";
  }
}

function formatJalaliDate(input?: string | null): string {
  if (!input) return "";
  try {
    const normalized =
      input.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(input)
        ? `${input}T12:00:00Z`
        : input;
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return input.slice(0, 10);
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return input.slice(0, 10);
  }
}

export default function ParentChildVisualDashboard({
  child,
  avatarUrl,
  actorProfileId,
  isDemo = false,
}: ParentChildVisualDashboardProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [feedback, setFeedback] = useState<SessionFeedbackPayload | null>(null);
  const [attendanceRows, setAttendanceRows] = useState<AttendanceRaw[]>([]);
  const [drills, setDrills] = useState<DrillRaw[]>([]);
  const [drillSummary, setDrillSummary] = useState<DrillSummary | null>(null);
  const [weeklyDrillChart, setWeeklyDrillChart] = useState<WeeklyChartPoint[]>(
    []
  );
  const [showConditioning, setShowConditioning] = useState(false);
  const [showShooting, setShowShooting] = useState(false);
  const [showWalletHub, setShowWalletHub] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const resolvedAvatar = resolveMediaUrl(avatarUrl);

  useEffect(() => {
    setAvatarFailed(false);
  }, [resolvedAvatar]);

  useEffect(() => {
    if (!child.athlete_id) return;
    let cancelled = false;

    async function loadVisualStats() {
      try {
        const [fbRes, attRes, enrRes, drillRes] = await Promise.all([
          !isDemo
            ? fetch(
                `/api/athlete/session-feedback?athleteId=${encodeURIComponent(
                  child.athlete_id
                )}`,
                { cache: "no-store" }
              )
                .then((r) =>
                  r.ok ? (r.json() as Promise<SessionFeedbackPayload>) : null
                )
                .catch(() => null)
            : Promise.resolve(null),
          supabase
            .from("attendance")
            .select("class_id, status, session_number")
            .eq("athlete_id", child.athlete_id),
          supabase
            .from("enrollments")
            .select("class_id")
            .eq("athlete_id", child.athlete_id)
            .eq("enrollment_status", "active")
            .order("enrolled_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          actorProfileId && !isDemo
            ? fetch(
                `/api/drills/athlete?actorProfileId=${encodeURIComponent(
                  actorProfileId
                )}&athleteId=${encodeURIComponent(child.athlete_id)}`,
                { cache: "no-store" }
              )
                .then((r) =>
                  r.ok ? (r.json() as Promise<DrillApiResponse>) : null
                )
                .catch(() => null)
            : Promise.resolve(null),
        ]);

        if (cancelled) return;

        if (fbRes?.ok) {
          setFeedback(fbRes);
        } else {
          setFeedback(null);
        }

        const activeClassId =
          !enrRes.error && enrRes.data
            ? (enrRes.data as { class_id?: string | null }).class_id || null
            : null;

        if (!attRes.error && Array.isArray(attRes.data)) {
          const all = attRes.data as AttendanceRaw[];
          const filtered = activeClassId
            ? all.filter((a) => !a.class_id || a.class_id === activeClassId)
            : all;
          setAttendanceRows(filtered.length > 0 ? filtered : all);
        } else {
          setAttendanceRows([]);
        }

        if (drillRes) {
          setDrills(Array.isArray(drillRes.items) ? drillRes.items : []);
          setDrillSummary(drillRes.summary ?? null);
          setWeeklyDrillChart(
            Array.isArray(drillRes.weeklyChart) ? drillRes.weeklyChart : []
          );
        } else {
          setDrills([]);
          setDrillSummary(null);
          setWeeklyDrillChart([]);
        }
      } catch {
        // در صورت خطای شبکه، کارت با داده‌های پایه نمایش داده می‌شود
      }
    }

    void loadVisualStats();
    return () => {
      cancelled = true;
    };
  }, [child.athlete_id, actorProfileId, isDemo, refreshTick]);

  const attStats = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    for (const row of attendanceRows) {
      const st = normalizeStatus(row.status);
      if (st === "present") present += 1;
      else if (st === "late") late += 1;
      else absent += 1;
    }
    const total = present + late + absent;
    const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
    return { present, late, absent, total, rate };
  }, [attendanceRows]);

  const scoreSeries = useMemo(() => {
    const raw = Array.isArray(feedback?.evaluations) ? feedback.evaluations : [];
    const scored = raw
      .filter(
        (ev) => typeof ev.learning_score === "number" && ev.learning_score > 0
      )
      .sort((a, b) => a.session_number - b.session_number)
      .slice(-8);

    const avg =
      scored.length > 0
        ? Number(
            (
              scored.reduce((s, e) => s + Number(e.learning_score || 0), 0) /
              scored.length
            ).toFixed(1)
          )
        : null;

    let trendLabel: string | null = null;
    if (scored.length >= 2) {
      const first = Number(scored[0].learning_score || 0);
      const last = Number(scored[scored.length - 1].learning_score || 0);
      if (last > first) trendLabel = "روند صعودی";
      else if (last === first && last >= 4) trendLabel = "پایدار و عالی";
      else if (last < first) trendLabel = "نیازمند تمرکز بیشتر";
      else trendLabel = "روند متعادل";
    }

    return { scored, avg, trendLabel };
  }, [feedback?.evaluations]);

  const drillStats = useMemo(() => {
    if (drillSummary) {
      return drillSummary;
    }
    const total = drills.length;
    const approved = drills.filter(
      (d) => d.submission_status === "approved_by_coach"
    ).length;
    const waiting = drills.filter(
      (d) => d.submission_status === "completed_by_athlete"
    ).length;
    const pending = Math.max(0, total - approved - waiting);
    const pct = total > 0 ? Math.round((approved / total) * 100) : 0;
    return {
      total,
      approved,
      waiting,
      pending,
      pct,
      dailyCompletedCount: 0,
      dailyTargetCount: 0,
      compliancePct: pct,
      weeklyXpEarned: 0,
      weeklyXpCap: 150,
    };
  }, [drillSummary, drills]);

  const hasDrillChartData = useMemo(
    () =>
      weeklyDrillChart.some(
        (w) => w.loggedDays > 0 || w.approvedCount > 0 || w.targetDays > 0
      ),
    [weeklyDrillChart]
  );

  const latestNote = useMemo(() => {
    const raw = Array.isArray(feedback?.evaluations) ? feedback.evaluations : [];
    const withNote = raw
      .filter((e) => Boolean(e.note?.trim()))
      .sort((a, b) => b.session_number - a.session_number)[0];
    return withNote || null;
  }, [feedback?.evaluations]);

  const behaviors = useMemo(
    () => (Array.isArray(feedback?.behaviors) ? feedback.behaviors.slice(0, 4) : []),
    [feedback?.behaviors]
  );

  const badges = useMemo(
    () => (Array.isArray(feedback?.badges) ? feedback.badges : []),
    [feedback?.badges]
  );

  const unifiedXp =
    typeof feedback?.total_xp === "number"
      ? feedback.total_xp
      : Number(child.total_xp ?? 0);

  const tuitionAmount = Number(child.tuition_amount || 0);
  const discountAmount = Number(child.discount_amount || 0);
  const paidAmount = Number(child.paid_amount || 0);
  const netTuition = Math.max(0, tuitionAmount - discountAmount);
  const remainingTuition =
    child.remaining_tuition !== null && child.remaining_tuition !== undefined
      ? Number(child.remaining_tuition)
      : Math.max(0, netTuition - paidAmount);
  const adminDiscountPct = Number(child.admin_discount_percent || 0);
  const paidPercent =
    child.payment_status === "paid" || child.payment_status === "exempt"
      ? 100
      : netTuition > 0
      ? Math.min(100, Math.round((paidAmount / netTuition) * 100))
      : 0;

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const presentArc =
    attStats.total > 0 ? (attStats.present / attStats.total) * circumference : 0;
  const lateArc =
    attStats.total > 0 ? (attStats.late / attStats.total) * circumference : 0;
  const absentArc =
    attStats.total > 0 ? (attStats.absent / attStats.total) * circumference : 0;

  return (
    <section dir="rtl" className="space-y-3">
      {/* هدر یکپارچه فرزند + شاخص‌های سریع انگیزشی و شهریه */}
      <div className="rounded-2xl bg-gradient-to-bl from-slate-950 via-slate-900 to-rose-950 p-4 sm:p-5 text-white shadow-md border border-amber-400/20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {resolvedAvatar && !avatarFailed ? (
              <img
                src={resolvedAvatar}
                alt={child.athlete_name}
                onError={() => setAvatarFailed(true)}
                className="h-14 w-14 shrink-0 rounded-2xl object-cover border-2 border-amber-300/80 bg-slate-900 shadow"
              />
            ) : (
              <div className="h-14 w-14 shrink-0 rounded-2xl bg-white/10 border-2 border-amber-300/70 text-amber-300 text-xl font-black flex items-center justify-center">
                {child.athlete_name.trim().charAt(0) || "ک"}
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <div className="text-base sm:text-lg font-black truncate">
                {child.athlete_name}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-200">
                <span className="rounded-md bg-white/10 px-2 py-0.5 font-bold">
                  {child.level_title ||
                    (child.current_level_id
                      ? `سطح ${child.current_level_id.toLocaleString("fa-IR")}`
                      : "در انتظار سطح‌بندی")}
                </span>
                <span className="rounded-md bg-white/10 px-2 py-0.5 truncate max-w-[200px]">
                  {child.class_title || "هنوز کلاس‌بندی نشده"}
                </span>
                {feedback?.coach_name && (
                  <span className="rounded-md bg-amber-400/15 text-amber-200 px-2 py-0.5 font-bold">
                    مربی: {feedback.coach_name}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="rounded-xl bg-amber-400/15 border border-amber-300/30 px-3 py-1.5 text-center">
              <div className="text-[10px] text-amber-200 font-bold">
                امتیاز کل
              </div>
              <div className="text-sm sm:text-base font-black text-amber-300">
                {unifiedXp.toLocaleString("fa-IR")}{" "}
                <span className="text-[10px]">XP</span>
              </div>
            </div>

            {feedback?.class_rank && (
              <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-1.5 text-center">
                <div className="text-[10px] text-slate-300 font-bold flex items-center justify-center gap-1">
                  <Trophy className="h-3 w-3 text-amber-300" />
                  <span>رتبه کلاس</span>
                </div>
                <div className="text-sm sm:text-base font-black text-white">
                  {feedback.class_rank.toLocaleString("fa-IR")}
                  {feedback.class_total
                    ? ` از ${feedback.class_total.toLocaleString("fa-IR")}`
                    : ""}
                </div>
              </div>
            )}

            <div className="rounded-xl bg-white/10 border border-white/15 px-3 py-1.5 text-center">
              <div className="text-[10px] text-slate-300 font-bold flex items-center justify-center gap-1">
                <Flame className="h-3 w-3 text-amber-400" />
                <span>حضور متوالی</span>
              </div>
              <div className="text-sm sm:text-base font-black text-white">
                {(feedback?.streak ?? 0).toLocaleString("fa-IR")} جلسه
              </div>
            </div>
          </div>
        </div>

        {/* نوار وضعیت مالی شهریه در یک نگاه */}
        <div className="rounded-xl bg-white/10 border border-white/10 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-slate-100">
              <Wallet className="h-3.5 w-3.5 text-amber-300 shrink-0" />
              <span>
                وضعیت شهریه:{" "}
                <strong className="text-amber-200">
                  {formatPaymentStatusLabel(
                    child.payment_status,
                    child.tuition_amount
                  )}
                </strong>
              </span>
              {adminDiscountPct > 0 && (
                <span className="rounded-full bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 px-2 py-0.5 text-[10px] font-black">
                  {adminDiscountPct.toLocaleString("fa-IR")}٪ تخفیف مدیریت
                </span>
              )}
            </div>

            <div className="text-[11px] font-black">
              {tuitionAmount <= 0 ? (
                <span className="text-slate-300">مبلغ شهریه ثبت نشده</span>
              ) : remainingTuition <= 0 ? (
                <span className="text-emerald-300">تسویه کامل ✓</span>
              ) : (
                <span className="text-rose-200">
                  مانده: {remainingTuition.toLocaleString("fa-IR")} تومان
                </span>
              )}
            </div>
          </div>

          {tuitionAmount > 0 && (
            <div className="space-y-1">
              <div className="h-2 w-full rounded-full bg-black/30 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    paidPercent >= 100
                      ? "bg-emerald-400"
                      : paidPercent > 0
                      ? "bg-amber-400"
                      : "bg-rose-500"
                  }`}
                  style={{ width: `${Math.max(4, paidPercent)}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-slate-300">
                <span>
                  پرداخت‌شده: {paidAmount.toLocaleString("fa-IR")} تومان (
                  {paidPercent.toLocaleString("fa-IR")}٪)
                </span>
                <span>
                  مبلغ خالص ترم: {netTuition.toLocaleString("fa-IR")} تومان
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ردیف نمودارهای گرافیکی عملکرد فرزند */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-slate-900">
              <CalendarCheck2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>نمودار نظم و حضور در کلاس</span>
            </h3>
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
              {attStats.total.toLocaleString("fa-IR")} جلسه ثبت‌شده
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative h-24 w-24 shrink-0">
              <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90">
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="10"
                />
                {attStats.total > 0 && presentArc > 0 && (
                  <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="10"
                    strokeDasharray={`${presentArc} ${circumference}`}
                    strokeDashoffset={0}
                  />
                )}
                {attStats.total > 0 && lateArc > 0 && (
                  <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="10"
                    strokeDasharray={`${lateArc} ${circumference}`}
                    strokeDashoffset={-presentArc}
                  />
                )}
                {attStats.total > 0 && absentArc > 0 && (
                  <circle
                    cx="48"
                    cy="48"
                    r={radius}
                    fill="none"
                    stroke="#e11d48"
                    strokeWidth="10"
                    strokeDasharray={`${absentArc} ${circumference}`}
                    strokeDashoffset={-(presentArc + lateArc)}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-base font-black text-slate-900">
                  {attStats.total > 0
                    ? `${attStats.rate.toLocaleString("fa-IR")}٪`
                    : "—"}
                </span>
                <span className="text-[9px] font-bold text-slate-500">
                  نرخ حضور
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-bold text-slate-700">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  حاضر
                </span>
                <span className="font-black text-emerald-700">
                  {attStats.present.toLocaleString("fa-IR")} جلسه
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-bold text-slate-700">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  تأخیر
                </span>
                <span className="font-black text-amber-700">
                  {attStats.late.toLocaleString("fa-IR")} جلسه
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-bold text-slate-700">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
                  غایب
                </span>
                <span className="font-black text-rose-700">
                  {attStats.absent.toLocaleString("fa-IR")} جلسه
                </span>
              </div>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-100 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1 font-bold text-slate-700">
                <Dumbbell className="h-3.5 w-3.5 text-amber-600" />
                پیشرفت تمرینات خانگی
              </span>
              <span className="font-black text-slate-900">
                {drillStats.total > 0
                  ? `${drillStats.approved.toLocaleString("fa-IR")} از ${drillStats.total.toLocaleString("fa-IR")} تأییدشده`
                  : "تمرین فعالی ثبت نشده"}
              </span>
            </div>
            {drillStats.total > 0 && (
              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden flex">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${drillStats.pct}%` }}
                />
                {drillStats.waiting > 0 && (
                  <div
                    className="h-full bg-amber-400 transition-all"
                    style={{
                      width: `${Math.round(
                        (drillStats.waiting / drillStats.total) * 100
                      )}%`,
                    }}
                  />
                )}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-slate-900">
              <BarChart3 className="h-4 w-4 text-rose-800 shrink-0" />
              <span>روند یادگیری در جلسات اخیر</span>
            </h3>
            <div className="flex items-center gap-1.5">
              {scoreSeries.trendLabel && (
                <span className="inline-flex items-center gap-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 text-[10px] font-black">
                  <TrendingUp className="h-3 w-3" />
                  {scoreSeries.trendLabel}
                </span>
              )}
              {scoreSeries.avg !== null && (
                <span className="inline-flex items-center gap-0.5 rounded-lg bg-amber-100 text-amber-950 px-2 py-0.5 text-[10px] font-black">
                  <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                  میانگین {scoreSeries.avg.toLocaleString("fa-IR")} از ۵
                </span>
              )}
            </div>
          </div>

          {scoreSeries.scored.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center rounded-xl bg-slate-50 border border-dashed border-slate-200 py-6 px-4 text-center">
              <BarChart3 className="h-7 w-7 text-slate-300 mb-1.5" />
              <p className="text-xs font-bold text-slate-500">
                هنوز نمرهٔ یادگیری جلسه‌ای توسط مربی ثبت نشده است.
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">
                پس از ثبت ارزیابی هر جلسه توسط مربی، نمودار روند پیشرفت اینجا رسم می‌شود.
              </p>
            </div>
          ) : (
            <div className="pt-2">
              <div className="h-28 flex items-end justify-around gap-2 px-1 border-b border-slate-200 pb-1">
                {scoreSeries.scored.map((ev) => {
                  const score = Number(ev.learning_score || 0);
                  const heightPct = Math.max(18, Math.round((score / 5) * 100));
                  const barCls =
                    score >= 4
                      ? "bg-gradient-to-t from-emerald-600 to-emerald-400"
                      : score === 3
                      ? "bg-gradient-to-t from-amber-500 to-amber-300"
                      : "bg-gradient-to-t from-rose-600 to-rose-400";

                  return (
                    <div
                      key={ev.session_number}
                      className="flex-1 max-w-[40px] h-full flex flex-col items-center justify-end gap-1"
                      title={`جلسه ${ev.session_number}: نمره ${score} از ۵${
                        ev.note ? ` — ${ev.note}` : ""
                      }`}
                    >
                      <span className="text-[10px] font-black text-slate-700">
                        {score.toLocaleString("fa-IR")}
                      </span>
                      <div
                        className={`w-full rounded-t-lg transition-all duration-500 ${barCls}`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-around gap-2 px-1 pt-1.5">
                {scoreSeries.scored.map((ev) => (
                  <span
                    key={ev.session_number}
                    className="flex-1 max-w-[40px] text-center text-[10px] font-bold text-slate-500"
                  >
                    ج{ev.session_number.toLocaleString("fa-IR")}
                  </span>
                ))}
              </div>
            </div>
          )}

          {badges.length > 0 && (
            <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
              {badges.map((b) => (
                <span
                  key={b.id}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black border ${
                    b.unlocked
                      ? "bg-amber-50 text-amber-950 border-amber-300"
                      : "bg-slate-50 text-slate-400 border-slate-200"
                  }`}
                >
                  <Medal
                    className={`h-3 w-3 ${
                      b.unlocked ? "text-amber-600" : "text-slate-300"
                    }`}
                  />
                  <span>{b.title}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* نمودار ۳: گزارش پایبندی تمرینات بدنسازی خانگی در ۴ هفته اخیر */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-slate-900">
            <Dumbbell className="h-4 w-4 text-amber-600 shrink-0" />
            <span>گزارش پایبندی تمرینات بدنسازی خانگی (۴ هفته اخیر)</span>
          </h3>
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black">
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5">
              <Sparkles className="h-3 w-3 text-amber-600" />
              سهم XP این هفته:{" "}
              {drillStats.weeklyXpEarned.toLocaleString("fa-IR")} از{" "}
              {drillStats.weeklyXpCap.toLocaleString("fa-IR")}
            </span>
            {drillStats.dailyTargetCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5">
                <CheckCircle2 className="h-3 w-3" />
                نظم این هفته: {drillStats.compliancePct.toLocaleString("fa-IR")}٪
              </span>
            )}
          </div>
        </div>

        {!hasDrillChartData ? (
          <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 py-5 px-4 text-center">
            <p className="text-xs font-bold text-slate-500">
              هنوز تیک روزانه یا تمرین تأییدشده‌ای در ۴ هفته اخیر ثبت نشده است.
            </p>
            <p className="text-[10px] text-slate-400 mt-0.5">
              پس از تیک زدن روزانه تمرینات در منزل، نمودار هفتگی پایبندی اینجا نمایش داده می‌شود.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
            <div className="md:col-span-2 pt-1">
              <div className="h-24 flex items-end justify-around gap-3 px-2 border-b border-slate-200 pb-1">
                {weeklyDrillChart.map((w) => {
                  const barHeight = w.pct > 0 ? Math.max(14, w.pct) : 6;
                  const barCls =
                    w.pct >= 80
                      ? "bg-gradient-to-t from-emerald-600 to-emerald-400"
                      : w.pct >= 40
                      ? "bg-gradient-to-t from-amber-500 to-amber-300"
                      : w.pct > 0
                      ? "bg-gradient-to-t from-rose-600 to-rose-400"
                      : "bg-slate-200";

                  return (
                    <div
                      key={w.weekStart}
                      className="flex-1 max-w-[68px] h-full flex flex-col items-center justify-end gap-1"
                      title={`هفته ${w.label}: ${w.loggedDays} از ${w.targetDays} روز (${w.pct}٪) • ${w.approvedCount} تمرین تأییدشده`}
                    >
                      <span className="text-[10px] font-black text-slate-700">
                        {w.pct.toLocaleString("fa-IR")}٪
                      </span>
                      <div
                        className={`w-full rounded-t-lg transition-all duration-500 ${barCls}`}
                        style={{ height: `${barHeight}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-around gap-3 px-2 pt-1.5">
                {weeklyDrillChart.map((w) => (
                  <div
                    key={w.weekStart}
                    className="flex-1 max-w-[68px] text-center leading-tight"
                  >
                    <div className="text-[10px] font-bold text-slate-600">
                      هفته {w.label}
                    </div>
                    <div className="text-[9px] text-slate-400">
                      {w.loggedDays.toLocaleString("fa-IR")}/
                      {w.targetDays.toLocaleString("fa-IR")} روز
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-600">
                  تأییدشده (آرشیوشده)
                </span>
                <span className="font-black text-emerald-700">
                  {drillStats.approved.toLocaleString("fa-IR")} تمرین
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-600">
                  در انتظار تأیید مربی
                </span>
                <span className="font-black text-amber-700">
                  {drillStats.waiting.toLocaleString("fa-IR")} تمرین
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-600">
                  باقی‌مانده در لیست فعال
                </span>
                <span className="font-black text-slate-800">
                  {drillStats.pending.toLocaleString("fa-IR")} تمرین
                </span>
              </div>
              <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between">
                <span className="font-bold text-slate-600">
                  تیک‌های ثبت‌شده این هفته
                </span>
                <span className="font-black text-slate-900">
                  {drillStats.dailyCompletedCount.toLocaleString("fa-IR")} از{" "}
                  {drillStats.dailyTargetCount.toLocaleString("fa-IR")} روز
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* کارت خلاصه آخرین بازخورد مربی و تگ‌های رفتاری */}
      {(latestNote || behaviors.length > 0) && (
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-sm space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-black text-slate-900">
            <MessageSquareHeart className="h-4 w-4 text-rose-800 shrink-0" />
            <span>آخرین بازخورد و دیدگاه مربی</span>
          </div>

          {latestNote && (
            <div className="rounded-xl bg-rose-50/70 border border-rose-100 px-3 py-2 text-xs text-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-black text-rose-900">
                  جلسه {latestNote.session_number.toLocaleString("fa-IR")}:{" "}
                </span>
                <span className="font-bold">{latestNote.note}</span>
              </div>
              {latestNote.eval_date && (
                <span className="text-[10px] font-bold text-slate-500">
                  {formatJalaliDate(latestNote.eval_date)}
                </span>
              )}
            </div>
          )}

          {behaviors.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {behaviors.map((b, i) => (
                <span
                  key={i}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    b.log_type === "positive"
                      ? "bg-emerald-100 text-emerald-900"
                      : b.log_type === "attention"
                      ? "bg-amber-100 text-amber-900"
                      : "bg-sky-100 text-sky-900"
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  {b.tag}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* بخش جمع‌شونده تبدیل XP، شارژ کارت‌به‌کارت و تسویه شهریه از کیف پول */}
      {!isDemo && actorProfileId && child.athlete_id && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowWalletHub((v) => !v)}
            className="w-full flex items-center justify-between gap-2 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 px-4 py-3 text-xs sm:text-sm font-black text-slate-900 shadow-sm transition"
          >
            <span className="inline-flex items-center gap-2">
              <Wallet className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>تبدیل XP، شارژ کارت‌به‌کارت و تسویه شهریه ترم</span>
            </span>
            <ChevronDown
              className={`h-4 w-4 text-slate-500 transition-transform ${
                showWalletHub ? "rotate-180" : ""
              }`}
            />
          </button>

          {showWalletHub && (
            <div className="space-y-3">
              <WalletXpConverterBox
                actorProfileId={actorProfileId}
                athleteId={child.athlete_id}
                athleteName={child.athlete_name}
                onConverted={() => setRefreshTick((t) => t + 1)}
              />
              <WalletTopupManager
                actorProfileId={actorProfileId}
                athleteId={child.athlete_id}
                mode="submit"
              />
              <WalletTuitionSettlementBox
                actorProfileId={actorProfileId}
                athleteId={child.athlete_id}
                athleteName={child.athlete_name}
                onSettled={() => setRefreshTick((t) => t + 1)}
              />
            </div>
          )}
        </div>
      )}

      {/* بخش جمع‌شونده ارزیابی ۵ تست استاندارد بدنسازی */}
      {!isDemo && actorProfileId && child.athlete_id && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowConditioning((v) => !v)}
            className="w-full flex items-center justify-between gap-2 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 px-4 py-3 text-xs sm:text-sm font-black text-slate-900 shadow-sm transition"
          >
            <span className="inline-flex items-center gap-2">
              <Activity className="h-4 w-4 text-rose-800 shrink-0" />
              <span>ارزیابی ۵ تست استاندارد بدنسازی و نمودار پیشرفت</span>
            </span>
            <ChevronDown
              className={`h-4 w-4 text-slate-500 transition-transform ${
                showConditioning ? "rotate-180" : ""
              }`}
            />
          </button>

          {showConditioning && (
            <ConditioningTestsTracker
              athleteId={child.athlete_id}
              actorProfileId={actorProfileId}
              athleteName={child.athlete_name}
            />
          )}
        </div>
      )}

      {/* بخش جمع‌شونده ثبت رکورد انواع شوت و نمودار پیشرفت */}
      {!isDemo && actorProfileId && child.athlete_id && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowShooting((v) => !v)}
            className="w-full flex items-center justify-between gap-2 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 px-4 py-3 text-xs sm:text-sm font-black text-slate-900 shadow-sm transition"
          >
            <span className="inline-flex items-center gap-2">
              <Target className="h-4 w-4 text-rose-800 shrink-0" />
              <span>ثبت رکوردهای شوت و نمودار پیشرفت</span>
            </span>
            <ChevronDown
              className={`h-4 w-4 text-slate-500 transition-transform ${
                showShooting ? "rotate-180" : ""
              }`}
            />
          </button>

          {showShooting && (
            <AthleteShootingTracker
              athleteId={child.athlete_id}
              actorProfileId={actorProfileId}
              athleteName={child.athlete_name}
            />
          )}
        </div>
      )}
    </section>
  );
}
