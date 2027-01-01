"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import BasketballTileBackdrop, {
  BasketballBackdropVariant,
} from "@/components/BasketballTileBackdrop";
import {
  Dumbbell,
  Activity,
  Wallet,
  Gift,
  MessageCircle,
  ArrowRight,
  BellRing,
  Flame,
  LayoutGrid,
} from "lucide-react";

export type CoachSectionId =
  | "court"
  | "home_drills"
  | "motion_analysis"
  | "payroll"
  | "wallet"
  | "chat";

interface CoachPortalHubProps {
  coachId: string;
  coachName: string;
  classesCount: number;
  athletesCount: number;
  isDemo?: boolean;
  darkMode?: boolean;
  sections: Partial<Record<CoachSectionId, React.ReactNode>>;
}

interface TileConfig {
  id: CoachSectionId;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  gradient: string;
  border: string;
  iconBg: string;
  backdrop: BasketballBackdropVariant;
  alertCount: number;
  alertText?: string;
}

export default function CoachPortalHub({
  coachId,
  coachName,
  classesCount,
  athletesCount,
  isDemo = false,
  darkMode = false,
  sections,
}: CoachPortalHubProps) {
  const [activeSection, setActiveSection] = useState<CoachSectionId | null>(
    null
  );
  const [pendingDrillApprovals, setPendingDrillApprovals] = useState(0);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  const loadCoachAlerts = useCallback(async () => {
    if (!coachId || isDemo) {
      setPendingDrillApprovals(0);
      setUnreadChatCount(0);
      return;
    }

    try {
      const { data: myClasses, error: clsErr } = await supabase
        .from("classes")
        .select("id")
        .or(`coach_id.eq.${coachId},assistant_coach_id.eq.${coachId}`);

      if (!clsErr) {
        const classIds = Array.from(
          new Set(
            ((myClasses ?? []) as Array<{ id: string | null }>)
              .map((c) => c.id)
              .filter((id): id is string => Boolean(id))
          )
        );
        if (classIds.length > 0) {
          const { data: enrollments } = await supabase
            .from("enrollments")
            .select("athlete_id")
            .in("class_id", classIds)
            .eq("enrollment_status", "active");
          const athleteIds = Array.from(
            new Set(
              ((enrollments ?? []) as Array<{ athlete_id: string | null }>)
                .map((e) => e.athlete_id)
                .filter((id): id is string => Boolean(id))
            )
          );
          if (athleteIds.length > 0) {
            const { count } = await supabase
              .from("athlete_drill_submissions")
              .select("id", { count: "exact", head: true })
              .in("athlete_id", athleteIds)
              .eq("status", "completed_by_athlete");
            setPendingDrillApprovals(typeof count === "number" ? count : 0);
          }
        }
      }

      const { count: msgCount } = await supabase
        .from("support_messages")
        .select("id", { count: "exact", head: true })
        .eq("recipient_role", "coach")
        .eq("is_read", false);
      setUnreadChatCount(typeof msgCount === "number" ? msgCount : 0);
    } catch {
      // خطای شبکه پنل را متوقف نکند
    }
  }, [coachId, isDemo]);

  useEffect(() => {
    void loadCoachAlerts();
  }, [loadCoachAlerts]);

  function handleBackToHome() {
    setActiveSection(null);
    void loadCoachAlerts();
  }

  const tiles: TileConfig[] = [
    {
      id: "court",
      title: "میز کار سالن و حضورغیاب",
      subtitle: "لیست شاگردان، ارزیابی و پرونده",
      icon: LayoutGrid,
      gradient: "from-slate-800 to-slate-950",
      border: "border-amber-400/50",
      iconBg: "bg-amber-400/20 text-amber-300",
      backdrop: "court",
      alertCount: 0,
    },
    {
      id: "home_drills",
      title: "تکالیف خانگی و تأیید",
      subtitle: "تخصیص هفتگی و بررسی ارسال‌ها",
      icon: Dumbbell,
      gradient: darkMode
        ? "from-rose-900 to-rose-950"
        : "from-rose-600 to-rose-800",
      border: "border-rose-400/50",
      iconBg: "bg-white/20 text-white",
      backdrop: "ball",
      alertCount: pendingDrillApprovals,
      alertText: "در انتظار تأیید",
    },
    {
      id: "chat",
      title: "پیام‌های شاگردان و والدین",
      subtitle: "گفت‌وگوی آنلاین و چت‌بات",
      icon: MessageCircle,
      gradient: darkMode
        ? "from-fuchsia-900 to-purple-950"
        : "from-fuchsia-600 to-purple-800",
      border: "border-fuchsia-400/50",
      iconBg: "bg-white/20 text-white",
      backdrop: "arc",
      alertCount: unreadChatCount,
      alertText: "پیام جدید",
    },
    {
      id: "motion_analysis",
      title: "آنالیز حرکتی و بیومکانیک",
      subtitle: "Canvas، زوایا و گزارش دوگانه",
      icon: Activity,
      gradient: darkMode
        ? "from-sky-900 to-slate-950"
        : "from-sky-600 to-blue-800",
      border: "border-sky-400/50",
      iconBg: "bg-white/20 text-white",
      backdrop: "hoop",
      alertCount: 0,
    },
    {
      id: "payroll",
      title: "جلسات و حق‌الزحمه من",
      subtitle: "گزارش جلسات و تسویه مربی",
      icon: Wallet,
      gradient: darkMode
        ? "from-emerald-900 to-teal-950"
        : "from-emerald-600 to-teal-800",
      border: "border-emerald-400/50",
      iconBg: "bg-white/20 text-white",
      backdrop: "arc",
      alertCount: 0,
    },
    {
      id: "wallet",
      title: "کیف پول و معرفی دوستان",
      subtitle: "پاداش XP و دعوت شاگردان",
      icon: Gift,
      gradient: darkMode
        ? "from-amber-700 to-orange-950"
        : "from-amber-500 to-orange-600",
      border: "border-amber-300/60",
      iconBg: "bg-white/20 text-white",
      backdrop: "arc",
      alertCount: 0,
    },
  ];

  const visibleTiles = tiles.filter((t) => Boolean(sections[t.id]));
  const totalAlerts = visibleTiles.reduce((sum, t) => sum + t.alertCount, 0);
  const currentTile = visibleTiles.find((t) => t.id === activeSection) ?? null;

  return (
    <div dir="rtl" className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-l from-slate-950 via-rose-950 to-slate-900 border border-amber-400/40 p-4 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-amber-300">
              {classesCount.toLocaleString("fa-IR")} کلاس فعال •{" "}
              {athletesCount.toLocaleString("fa-IR")} ورزشکار تحت پوشش
            </div>
            <h2 className="text-base sm:text-lg font-black mt-0.5">
              میز فرمان مربی — {coachName}
            </h2>
          </div>
          {totalAlerts > 0 && (
            <button
              type="button"
              onClick={() =>
                setActiveSection(
                  pendingDrillApprovals > 0 ? "home_drills" : "chat"
                )
              }
              className="relative inline-flex items-center gap-1.5 rounded-xl bg-rose-500/30 hover:bg-rose-500/40 border border-amber-300/70 px-3 py-1.5 text-xs font-black text-amber-100 transition"
            >
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-90" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" />
              </span>
              <span>
                {totalAlerts.toLocaleString("fa-IR")} مورد جدید در انتظار بررسی
              </span>
            </button>
          )}
        </div>
      </div>

      {!activeSection ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {visibleTiles.map((tile) => {
            const Icon = tile.icon;
            const hasAlert = tile.alertCount > 0;
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => setActiveSection(tile.id)}
                className={`group relative overflow-hidden rounded-3xl bg-gradient-to-br ${tile.gradient} border-2 ${
                  hasAlert
                    ? "border-amber-300 ring-2 ring-amber-400/40"
                    : tile.border
                } p-4 sm:p-5 text-right text-white shadow-md hover:shadow-xl active:scale-[0.98] transition-all flex flex-col justify-between min-h-[144px] sm:min-h-[158px]`}
              >
                <BasketballTileBackdrop variant={tile.backdrop} />
                {hasAlert && (
                  <div className="relative z-10 self-start flex items-center gap-1.5 rounded-full bg-amber-400 text-slate-950 px-2.5 py-1 text-[10px] font-black shadow-lg">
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
                  className={`relative z-10 h-12 w-12 sm:h-14 sm:w-14 rounded-2xl ${tile.iconBg} flex items-center justify-center shadow-inner group-hover:scale-105 transition-transform`}
                >
                  <Icon className="h-7 w-7 sm:h-8 sm:w-8" />
                </div>
                <div className="relative z-10 mt-4 drop-shadow-sm">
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
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-white print:hidden">
            <button
              type="button"
              onClick={handleBackToHome}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3.5 py-2 text-xs font-black transition"
            >
              <ArrowRight className="h-4 w-4" />
              <span>بازگشت به میز فرمان مربی</span>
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
