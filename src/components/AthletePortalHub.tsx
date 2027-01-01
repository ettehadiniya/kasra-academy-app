"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import BasketballTileBackdrop, {
  BasketballBackdropVariant,
} from "@/components/BasketballTileBackdrop";
import {
  Dumbbell,
  Activity,
  Trophy,
  IdCard,
  BookOpen,
  ShoppingBag,
  MessageCircle,
  ArrowRight,
  BellRing,
  Sparkles,
  Flame,
} from "lucide-react";

export type AthleteSectionId =
  | "home_drills"
  | "motion_reports"
  | "engagement"
  | "report_card"
  | "curriculum"
  | "wallet_shop"
  | "chat";

interface AthletePortalHubProps {
  athleteId: string;
  athleteName: string;
  classCode?: string | null;
  levelTitle?: string | null;
  isDemo?: boolean;
  darkMode?: boolean;
  pushAlertActive?: boolean;
  sections: Partial<Record<AthleteSectionId, React.ReactNode>>;
}

interface TileConfig {
  id: AthleteSectionId;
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

const MOTION_REPORTS_TABLE = "motion_analysis_reports";

function formatAthleteGreetingName(fullName: string): string {
  const cleaned = String(fullName || "")
    .replace(/\(.*?\)/g, " ")
    .replace(/\b(آقای|خانم|ورزشکار|بازیکن)\b/g, " ")
    .trim();
  return cleaned.split(/\s+/)[0] || "ورزشکار";
}

export default function AthletePortalHub({
  athleteId,
  athleteName,
  classCode,
  levelTitle,
  isDemo = false,
  darkMode = false,
  pushAlertActive = false,
  sections,
}: AthletePortalHubProps) {
  const [activeSection, setActiveSection] = useState<AthleteSectionId | null>(
    null
  );
  const [todayPendingDrills, setTodayPendingDrills] = useState(0);
  const [unreadMotionReports, setUnreadMotionReports] = useState(0);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [weeklyXp, setWeeklyXp] = useState(0);

  const loadLiveAlerts = useCallback(async () => {
    if (!athleteId || isDemo) return;

    const drillsPromise = fetch(
      `/api/drills/athlete?actorProfileId=${encodeURIComponent(
        athleteId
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

    const chatPromise = supabase
      .from("support_messages")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", athleteId)
      .eq("is_read", false);

    const [drillsData, motionRes, chatRes] = await Promise.all([
      drillsPromise,
      motionPromise,
      chatPromise,
    ]);

    if (drillsData) {
      const todayDate: string = drillsData?.today?.tehranDate ?? "";
      const items: Array<{ daily_logs?: Array<{ log_date: string }> }> =
        Array.isArray(drillsData?.items) ? drillsData.items : [];
      if (todayDate) {
        setTodayPendingDrills(
          items.filter(
            (item) =>
              !(item.daily_logs ?? []).some((l) => l.log_date === todayDate)
          ).length
        );
      }
      setWeeklyXp(Number(drillsData?.summary?.weeklyXpEarned ?? 0));
    }

    if (!motionRes.error && Array.isArray(motionRes.data)) {
      const storageKey = `kasra_motion_seen_${athleteId}`;
      let lastSeenMs = 0;
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) lastSeenMs = Date.parse(raw) || 0;
      } catch {
        lastSeenMs = 0;
      }
      const cutoffMs =
        lastSeenMs > 0 ? lastSeenMs : Date.now() - 14 * 24 * 60 * 60 * 1000;
      setUnreadMotionReports(
        (
          motionRes.data as Array<{ id: string; created_at: string | null }>
        ).filter((r) => {
          if (!r.created_at) return false;
          const t = Date.parse(r.created_at);
          return !Number.isNaN(t) && t > cutoffMs;
        }).length
      );
    }

    if (!chatRes.error && typeof chatRes.count === "number") {
      setUnreadChatCount(chatRes.count);
    }
  }, [athleteId, isDemo]);

  useEffect(() => {
    void loadLiveAlerts();
  }, [loadLiveAlerts]);

  function handleOpenSection(sectionId: AthleteSectionId) {
    if (sectionId === "motion_reports" && athleteId) {
      try {
        localStorage.setItem(
          `kasra_motion_seen_${athleteId}`,
          new Date().toISOString()
        );
      } catch {
        // نادیده گرفتن خطای حافظه
      }
      setUnreadMotionReports(0);
    }
    if (sectionId === "chat" && athleteId) {
      setUnreadChatCount(0);
      void supabase
        .from("support_messages")
        .update({ is_read: true })
        .eq("recipient_id", athleteId)
        .eq("is_read", false);
    }
    setActiveSection(sectionId);
  }

  function handleBackToHome() {
    setActiveSection(null);
    void loadLiveAlerts();
  }

  const tiles: TileConfig[] = [
    {
      id: "home_drills",
      title: "تمرین امروز در خانه",
      subtitle: "ثبت تیک روزانه و امتیاز",
      icon: Dumbbell,
      gradient: darkMode
        ? "from-rose-900 to-rose-950"
        : "from-rose-600 to-rose-800",
      border: "border-rose-400/50",
      iconBg: "bg-white/20 text-white",
      backdrop: "ball",
      alertCount: todayPendingDrills,
      alertText: "تمرین امروز",
    },
    {
      id: "motion_reports",
      title: "آنالیز شوت من",
      subtitle: "گزارش مربی و اصلاح فرم",
      icon: Activity,
      gradient: darkMode
        ? "from-sky-900 to-slate-950"
        : "from-sky-600 to-blue-800",
      border: "border-sky-400/50",
      iconBg: "bg-white/20 text-white",
      backdrop: "hoop",
      alertCount: unreadMotionReports,
      alertText: "گزارش جدید",
    },
    {
      id: "chat",
      title: "چت با مربی و مدیر",
      subtitle: "پشتیبانی هوشمند و پیام زنده",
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
      id: "engagement",
      title: "امتیاز و چالش‌ها",
      subtitle: "رتبه، نشان‌ها و نظرسنجی",
      icon: Trophy,
      gradient: darkMode
        ? "from-amber-700 to-orange-950"
        : "from-amber-500 to-orange-600",
      border: "border-amber-300/60",
      iconBg: "bg-white/20 text-white",
      backdrop: "arc",
      alertCount: 0,
    },
    {
      id: "report_card",
      title: "کارت عضویت و بیمه",
      subtitle: "حضورغیاب و رشد فیزیکی",
      icon: IdCard,
      gradient: darkMode
        ? "from-indigo-900 to-slate-950"
        : "from-indigo-600 to-slate-800",
      border: "border-indigo-400/50",
      iconBg: "bg-white/20 text-white",
      backdrop: "court",
      alertCount: 0,
    },
    {
      id: "curriculum",
      title: "سرفصل‌ها و آزمون",
      subtitle: "آموزش‌های ترم و تست‌ها",
      icon: BookOpen,
      gradient: darkMode
        ? "from-emerald-900 to-teal-950"
        : "from-emerald-600 to-teal-800",
      border: "border-emerald-400/50",
      iconBg: "bg-white/20 text-white",
      backdrop: "arc",
      alertCount: 0,
    },
    {
      id: "wallet_shop",
      title: "کیف پول و فروشگاه",
      subtitle: "پاداش XP و خرید تجهیزات",
      icon: ShoppingBag,
      gradient: darkMode
        ? "from-slate-800 to-slate-950"
        : "from-slate-700 to-slate-900",
      border: "border-amber-400/50",
      iconBg: "bg-amber-400/20 text-amber-300",
      backdrop: "court",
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
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-amber-300">
              {levelTitle && <span>{levelTitle}</span>}
              {levelTitle && classCode && <span>•</span>}
              {classCode && <span>کلاس {classCode}</span>}
              {!levelTitle && !classCode && <span>آکادمی بسکتبال کسری</span>}
            </div>
            <h2 className="text-base sm:text-lg font-black mt-0.5">
              سلام {formatAthleteGreetingName(athleteName)} عزیز 👋
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {pushAlertActive && (
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300/60 px-3 py-1.5 text-xs font-black text-amber-200">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-90" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
                </span>
                <span>اعلان گوشی خاموش</span>
              </div>
            )}

            {totalAlerts > 0 && (
              <button
                type="button"
                onClick={() =>
                  handleOpenSection(
                    todayPendingDrills > 0 ? "home_drills" : "motion_reports"
                  )
                }
                className="relative inline-flex items-center gap-1.5 rounded-xl bg-rose-500/30 hover:bg-rose-500/40 border border-amber-300/70 px-3 py-1.5 text-xs font-black text-amber-100 transition"
              >
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-90" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" />
                </span>
                <span>
                  {totalAlerts.toLocaleString("fa-IR")} کار جدید منتظر توئه!
                </span>
              </button>
            )}

            <div className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 border border-amber-300/40 px-3 py-1.5 text-xs font-black text-amber-200">
              <Sparkles className="h-4 w-4 text-amber-300" />
              <span>{weeklyXp.toLocaleString("fa-IR")} XP هفته</span>
            </div>
          </div>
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
                onClick={() => handleOpenSection(tile.id)}
                className={`group relative overflow-hidden rounded-3xl bg-gradient-to-br ${tile.gradient} border-2 ${
                  hasAlert
                    ? "border-amber-300 ring-2 ring-amber-400/40"
                    : tile.border
                } p-4 sm:p-5 text-right text-white shadow-md hover:shadow-xl active:scale-[0.98] transition-all flex flex-col justify-between min-h-[148px] sm:min-h-[164px]`}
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
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-900 border border-slate-700 px-3.5 py-2.5 text-white">
            <button
              type="button"
              onClick={handleBackToHome}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3.5 py-2 text-xs font-black transition"
            >
              <ArrowRight className="h-4 w-4" />
              <span>بازگشت به صفحه اصلی</span>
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
