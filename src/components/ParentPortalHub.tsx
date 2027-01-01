"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Dumbbell,
  Activity,
  CreditCard,
  IdCard,
  FileText,
  ShoppingBag,
  ArrowRight,
  BellRing,
  Flame,
  Wallet,
} from "lucide-react";

export type ParentSectionId =
  | "home_drills"
  | "motion_reports"
  | "tuition"
  | "report_card"
  | "report_360"
  | "wallet_shop";

interface ParentPortalHubProps {
  parentId: string;
  athleteId: string;
  athleteName: string;
  classCode?: string | null;
  levelTitle?: string | null;
  remainingTuition?: number | null;
  isRestricted?: boolean;
  isDemo?: boolean;
  sections: Partial<Record<ParentSectionId, React.ReactNode>>;
}

interface TileConfig {
  id: ParentSectionId;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  gradient: string;
  border: string;
  iconBg: string;
  alertCount: number;
  alertText?: string;
}

const MOTION_REPORTS_TABLE = "motion_analysis_reports";

export default function ParentPortalHub({
  parentId,
  athleteId,
  athleteName,
  classCode,
  levelTitle,
  remainingTuition = null,
  isRestricted = false,
  isDemo = false,
  sections,
}: ParentPortalHubProps) {
  const [activeSection, setActiveSection] = useState<ParentSectionId | null>(
    null
  );
  const [unverifiedDrillDays, setUnverifiedDrillDays] = useState(0);
  const [unreadMotionReports, setUnreadMotionReports] = useState(0);

  const loadParentAlerts = useCallback(async () => {
    if (!parentId || !athleteId || isDemo) {
      setUnverifiedDrillDays(0);
      setUnreadMotionReports(0);
      return;
    }

    const drillsPromise = fetch(
      `/api/drills/athlete?actorProfileId=${encodeURIComponent(
        parentId
      )}&athleteId=${encodeURIComponent(athleteId)}`,
      { cache: "no-store" }
    )
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null);

    const motionPromise = supabase
      .from(MOTION_REPORTS_TABLE)
      .select("id, created_at")
      .eq("athlete_id", athleteId)
      .order("created_at", { ascending: false })
      .limit(20);

    const [drillsData, motionRes] = await Promise.all([
      drillsPromise,
      motionPromise,
    ]);

    // ۱. شمارش روزهای انجام‌شده‌ای که هنوز تأیید والد ندارند
    if (drillsData) {
      const items: Array<{
        daily_logs?: Array<{ parent_verified?: boolean }>;
      }> = Array.isArray(drillsData?.items) ? drillsData.items : [];

      let pendingVerify = 0;
      for (const item of items) {
        for (const log of item.daily_logs ?? []) {
          if (!log.parent_verified) pendingVerify += 1;
        }
      }
      setUnverifiedDrillDays(pendingVerify);
    }

    // ۲. شمارش گزارش‌های جدید آنالیز حرکتی فرزند
    if (!motionRes.error && Array.isArray(motionRes.data)) {
      const storageKey = `kasra_parent_motion_seen_${parentId}_${athleteId}`;
      let lastSeenMs = 0;
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) lastSeenMs = Date.parse(raw) || 0;
      } catch {
        lastSeenMs = 0;
      }

      const cutoffMs =
        lastSeenMs > 0 ? lastSeenMs : Date.now() - 14 * 24 * 60 * 60 * 1000;

      const unreadCount = (
        motionRes.data as Array<{ id: string; created_at: string | null }>
      ).filter((r) => {
        if (!r.created_at) return false;
        const createdMs = Date.parse(r.created_at);
        return !Number.isNaN(createdMs) && createdMs > cutoffMs;
      }).length;

      setUnreadMotionReports(unreadCount);
    }
  }, [parentId, athleteId, isDemo]);

  useEffect(() => {
    setActiveSection(null);
    void loadParentAlerts();
  }, [loadParentAlerts]);

  function handleOpenSection(sectionId: ParentSectionId) {
    if (sectionId === "motion_reports") {
      try {
        localStorage.setItem(
          `kasra_parent_motion_seen_${parentId}_${athleteId}`,
          new Date().toISOString()
        );
      } catch {
        // نادیده گرفتن خطای حافظه مرورگر
      }
      setUnreadMotionReports(0);
    }
    setActiveSection(sectionId);
  }

  function handleBackToHome() {
    setActiveSection(null);
    void loadParentAlerts();
  }

  const tuitionAlertCount =
    isRestricted || (remainingTuition !== null && remainingTuition > 0) ? 1 : 0;

  const tiles: TileConfig[] = [
    {
      id: "tuition",
      title: "شهریه و تسویه حساب",
      subtitle: "پرداخت، تخفیف و وضعیت پرونده",
      icon: CreditCard,
      gradient: "from-rose-600 to-rose-800",
      border: "border-rose-400/50",
      iconBg: "bg-white/20 text-white",
      alertCount: tuitionAlertCount,
      alertText: isRestricted ? "محدودیت" : "مانده حساب",
    },
    {
      id: "home_drills",
      title: "تمرینات خانگی و تأیید",
      subtitle: "جدول ۷ روزه و تأیید والد",
      icon: Dumbbell,
      gradient: "from-amber-500 to-orange-600",
      border: "border-amber-300/60",
      iconBg: "bg-white/20 text-white",
      alertCount: unverifiedDrillDays,
      alertText: "نیاز به تأیید",
    },
    {
      id: "motion_reports",
      title: "آنالیز حرکتی فرزند",
      subtitle: "گزارش بیومکانیک و مربی",
      icon: Activity,
      gradient: "from-sky-600 to-blue-800",
      border: "border-sky-400/50",
      iconBg: "bg-white/20 text-white",
      alertCount: unreadMotionReports,
      alertText: "گزارش جدید",
    },
    {
      id: "report_card",
      title: "کارت عضویت و بیمه",
      subtitle: "حضور ۲۴ جلسه و رشد فیزیکی",
      icon: IdCard,
      gradient: "from-indigo-600 to-slate-800",
      border: "border-indigo-400/50",
      iconBg: "bg-white/20 text-white",
      alertCount: 0,
    },
    {
      id: "report_360",
      title: "کارنامه ۳۶۰ و چاپ PDF",
      subtitle: "ارزیابی فنی و خروجی رسمی",
      icon: FileText,
      gradient: "from-emerald-600 to-teal-800",
      border: "border-emerald-400/50",
      iconBg: "bg-white/20 text-white",
      alertCount: 0,
    },
    {
      id: "wallet_shop",
      title: "کیف پول و فروشگاه",
      subtitle: "پاداش XP و خرید تجهیزات",
      icon: ShoppingBag,
      gradient: "from-slate-700 to-slate-900",
      border: "border-amber-400/50",
      iconBg: "bg-amber-400/20 text-amber-300",
      alertCount: 0,
    },
  ];

  const visibleTiles = tiles.filter((t) => Boolean(sections[t.id]));
  const totalAlerts = visibleTiles.reduce((sum, t) => sum + t.alertCount, 0);
  const currentTile = visibleTiles.find((t) => t.id === activeSection) ?? null;

  return (
    <div dir="rtl" className="space-y-4">
      {/* نوار وضعیت فرزند انتخاب‌شده */}
      <div className="rounded-2xl bg-gradient-to-l from-slate-950 via-rose-950 to-slate-900 border border-amber-400/40 p-4 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-amber-300">
              {levelTitle && <span>{levelTitle}</span>}
              {levelTitle && classCode && <span>•</span>}
              {classCode && <span>کلاس {classCode}</span>}
              {!levelTitle && !classCode && <span>پرونده فرزند در آکادمی کسری</span>}
            </div>
            <h2 className="text-base sm:text-lg font-black mt-0.5">
              مدیریت پرونده {athleteName}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {totalAlerts > 0 && (
              <button
                type="button"
                onClick={() =>
                  handleOpenSection(
                    tuitionAlertCount > 0
                      ? "tuition"
                      : unverifiedDrillDays > 0
                      ? "home_drills"
                      : "motion_reports"
                  )
                }
                className="relative inline-flex items-center gap-1.5 rounded-xl bg-rose-500/30 hover:bg-rose-500/40 border border-amber-300/70 px-3 py-1.5 text-xs font-black text-amber-100 transition"
              >
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-90" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" />
                </span>
                <span>
                  {totalAlerts.toLocaleString("fa-IR")} مورد نیازمند اقدام
                </span>
              </button>
            )}

            {remainingTuition !== null && (
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/20 px-3 py-1.5 text-xs font-bold text-slate-100">
                <Wallet className="h-3.5 w-3.5 text-amber-300" />
                <span>
                  مانده: {Number(remainingTuition).toLocaleString("fa-IR")} تومان
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* نمای اصلی: کلیدهای بزرگ و رنگی */}
      {!activeSection ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {visibleTiles.map((tile) => {
            const Icon = tile.icon;
            const hasAlert = tile.alertCount > 0;

            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => handleOpenSection(tile.id)}
                className={`group relative overflow-hidden rounded-3xl bg-gradient-to-br ${tile.gradient} border-2 ${
                  hasAlert
                    ? "border-amber-300 ring-2 ring-amber-400/40"
                    : tile.border
                } p-4 sm:p-5 text-right text-white shadow-md hover:shadow-xl active:scale-[0.98] transition-all flex flex-col justify-between min-h-[146px] sm:min-h-[162px]`}
              >
                {hasAlert && (
                  <div className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-amber-400 text-slate-950 px-2.5 py-1 text-[10px] font-black shadow-lg">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-600 opacity-90" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-600" />
                    </span>
                    <BellRing className="h-3 w-3 animate-bounce" />
                    <span>
                      {tile.alertCount.toLocaleString("fa-IR")}{" "}
                      {tile.alertText || "جدید"}
                    </span>
                  </div>
                )}

                <div
                  className={`h-12 w-12 sm:h-14 sm:w-14 rounded-2xl ${tile.iconBg} flex items-center justify-center shadow-inner group-hover:scale-105 transition-transform`}
                >
                  <Icon className="h-7 w-7 sm:h-8 sm:w-8" />
                </div>

                <div className="mt-4">
                  <div className="text-sm sm:text-base font-black leading-snug">
                    {tile.title}
                  </div>
                  <div className="text-[11px] text-white/85 font-medium mt-0.5 line-clamp-1">
                    {tile.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        /* نمای داخلی بخش انتخاب‌شده */
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-white print:hidden">
            <button
              type="button"
              onClick={handleBackToHome}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3.5 py-2 text-xs font-black transition"
            >
              <ArrowRight className="h-4 w-4" />
              <span>بازگشت به منوی فرزند</span>
            </button>

            {currentTile && (
              <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-black text-amber-300">
                <Flame className="h-4 w-4" />
                <span>{currentTile.title}</span>
              </div>
            )}
          </div>

          <div>{sections[activeSection]}</div>
        </div>
      )}
    </div>
  );
}
