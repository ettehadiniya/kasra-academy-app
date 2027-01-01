"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import BasketballTileBackdrop, {
  BasketballBackdropVariant,
} from "@/components/BasketballTileBackdrop";
import {
  LayoutDashboard,
  Dumbbell,
  Activity,
  CreditCard,
  IdCard,
  FileText,
  ShoppingBag,
  ClipboardCheck,
  MessageCircle,
  ArrowRight,
  BellRing,
  Flame,
  Wallet,
  AlertTriangle,
} from "lucide-react";

export type ParentSectionId =
  | "overview"
  | "tuition"
  | "home_drills"
  | "motion_reports"
  | "surveys"
  | "report_card"
  | "report_360"
  | "wallet_shop"
  | "chat";

interface ParentPortalHubProps {
  parentId: string;
  athleteId: string;
  athleteName: string;
  classCode?: string | null;
  levelTitle?: string | null;
  remainingTuition?: number | null;
  isRestricted?: boolean;
  restrictionLabel?: string | null;
  isDemo?: boolean;
  darkMode?: boolean;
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
  backdrop: BasketballBackdropVariant;
  alertCount: number;
  alertText?: string;
  priority: number;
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
  restrictionLabel,
  isDemo = false,
  darkMode = false,
  sections,
}: ParentPortalHubProps) {
  const [activeSection, setActiveSection] = useState<ParentSectionId | null>(
    null
  );
  const [unverifiedDrillDays, setUnverifiedDrillDays] = useState(0);
  const [unreadMotionReports, setUnreadMotionReports] = useState(0);
  const [openSurveysCount, setOpenSurveysCount] = useState(0);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  const loadParentAlerts = useCallback(async () => {
    if (!parentId || !athleteId || isDemo) {
      setUnverifiedDrillDays(0);
      setUnreadMotionReports(0);
      setOpenSurveysCount(0);
      setUnreadChatCount(0);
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

    const surveysPromise = sections.surveys
      ? supabase.from("surveys").select("id").eq("is_active", true).limit(20)
      : Promise.resolve({ data: null, error: null });

    const chatPromise = supabase
      .from("support_messages")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", parentId)
      .eq("is_read", false);

    const [drillsData, motionRes, surveysRes, chatRes] = await Promise.all([
      drillsPromise,
      motionPromise,
      surveysPromise,
      chatPromise,
    ]);

    if (drillsData) {
      const items: Array<{ daily_logs?: Array<{ parent_verified?: boolean }> }> =
        Array.isArray(drillsData?.items) ? drillsData.items : [];
      let pendingVerify = 0;
      for (const item of items) {
        for (const log of item.daily_logs ?? []) {
          if (!log.parent_verified) pendingVerify += 1;
        }
      }
      setUnverifiedDrillDays(pendingVerify);
    }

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

    if (!surveysRes.error && Array.isArray(surveysRes.data)) {
      const surveyIds = (surveysRes.data as Array<{ id: string }>).map(
        (s) => s.id
      );
      if (surveyIds.length === 0) {
        setOpenSurveysCount(0);
      } else {
        const { data: responses } = await supabase
          .from("survey_responses")
          .select("survey_id")
          .eq("respondent_id", parentId)
          .in("survey_id", surveyIds);
        const answered = new Set(
          ((responses ?? []) as Array<{ survey_id: string }>).map(
            (r) => r.survey_id
          )
        );
        setOpenSurveysCount(surveyIds.filter((id) => !answered.has(id)).length);
      }
    }

    if (!chatRes.error && typeof chatRes.count === "number") {
      setUnreadChatCount(chatRes.count);
    }
  }, [parentId, athleteId, isDemo, sections.surveys]);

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
        // نادیده گرفتن خطای حافظه
      }
      setUnreadMotionReports(0);
    }
    if (sectionId === "chat") {
      setUnreadChatCount(0);
      void supabase
        .from("support_messages")
        .update({ is_read: true })
        .eq("recipient_id", parentId)
        .eq("is_read", false);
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
      subtitle: "پرداخت، تخفیف و وضعیت مالی",
      icon: CreditCard,
      gradient: darkMode
        ? "from-rose-900 to-rose-950"
        : "from-rose-600 to-rose-800",
      border: "border-rose-400/50",
      iconBg: "bg-white/20 text-white",
      backdrop: "arc",
      alertCount: tuitionAlertCount,
      alertText: isRestricted ? "محدودیت" : "مانده حساب",
      priority: 1,
    },
    {
      id: "home_drills",
      title: "تمرینات خانگی و تأیید",
      subtitle: "جدول ۷ روزه و تأیید والد",
      icon: Dumbbell,
      gradient: darkMode
        ? "from-amber-700 to-orange-950"
        : "from-amber-500 to-orange-600",
      border: "border-amber-300/60",
      iconBg: "bg-white/20 text-white",
      backdrop: "ball",
      alertCount: unverifiedDrillDays,
      alertText: "نیاز به تأیید",
      priority: 2,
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
      priority: 3,
    },
    {
      id: "surveys",
      title: "نظرسنجی‌های فعال",
      subtitle: "ثبت نظر والدین درباره ترم",
      icon: ClipboardCheck,
      gradient: darkMode
        ? "from-violet-900 to-purple-950"
        : "from-violet-600 to-purple-800",
      border: "border-violet-400/50",
      iconBg: "bg-white/20 text-white",
      backdrop: "arc",
      alertCount: openSurveysCount,
      alertText: "پاسخ‌نشده",
      priority: 4,
    },
    {
      id: "motion_reports",
      title: "آنالیز حرکتی فرزند",
      subtitle: "گزارش بیومکانیک و مربی",
      icon: Activity,
      gradient: darkMode
        ? "from-sky-900 to-slate-950"
        : "from-sky-600 to-blue-800",
      border: "border-sky-400/50",
      iconBg: "bg-white/20 text-white",
      backdrop: "hoop",
      alertCount: unreadMotionReports,
      alertText: "گزارش جدید",
      priority: 5,
    },
    {
      id: "overview",
      title: "خلاصه و وضعیت فرزند",
      subtitle: "شاخص‌ها، حضور و نمودار سریع",
      icon: LayoutDashboard,
      gradient: "from-slate-800 to-slate-950",
      border: "border-amber-400/50",
      iconBg: "bg-amber-400/20 text-amber-300",
      backdrop: "court",
      alertCount: 0,
      priority: 6,
    },
    {
      id: "report_card",
      title: "کارت عضویت و بیمه",
      subtitle: "حضور ۲۴ جلسه و رشد فیزیکی",
      icon: IdCard,
      gradient: darkMode
        ? "from-indigo-900 to-slate-950"
        : "from-indigo-600 to-slate-800",
      border: "border-indigo-400/50",
      iconBg: "bg-white/20 text-white",
      backdrop: "court",
      alertCount: 0,
      priority: 7,
    },
    {
      id: "report_360",
      title: "کارنامه ۳۶۰ و چاپ PDF",
      subtitle: "ارزیابی فنی و خروجی رسمی",
      icon: FileText,
      gradient: darkMode
        ? "from-emerald-900 to-teal-950"
        : "from-emerald-600 to-teal-800",
      border: "border-emerald-400/50",
      iconBg: "bg-white/20 text-white",
      backdrop: "arc",
      alertCount: 0,
      priority: 8,
    },
    {
      id: "wallet_shop",
      title: "کیف پول و فروشگاه",
      subtitle: "پاداش XP و خرید تجهیزات",
      icon: ShoppingBag,
      gradient: darkMode
        ? "from-teal-900 to-slate-950"
        : "from-teal-700 to-slate-900",
      border: "border-emerald-400/40",
      iconBg: "bg-emerald-400/20 text-emerald-200",
      backdrop: "court",
      alertCount: 0,
      priority: 9,
    },
  ];

  const visibleTiles = tiles.filter((t) => Boolean(sections[t.id]));
  const urgentTile = [...visibleTiles]
    .filter((t) => t.alertCount > 0)
    .sort((a, b) => a.priority - b.priority)[0];
  const totalAlerts = visibleTiles.reduce((sum, t) => sum + t.alertCount, 0);
  const currentTile = visibleTiles.find((t) => t.id === activeSection) ?? null;

  return (
    <div dir="rtl" className="space-y-4">
      <div className="rounded-3xl bg-gradient-to-l from-slate-950 via-rose-950 to-slate-900 border border-amber-400/40 p-4 sm:p-5 text-white shadow-md space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-amber-300">
              {levelTitle && <span>{levelTitle}</span>}
              {levelTitle && classCode && <span>•</span>}
              {classCode && <span>کلاس {classCode}</span>}
              {!levelTitle && !classCode && <span>پرونده فرزند در آکادمی کسری</span>}
            </div>
            <h2 className="text-base sm:text-xl font-black mt-0.5">
              میز مدیریت والد — {athleteName}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {urgentTile && (
              <button
                type="button"
                onClick={() => handleOpenSection(urgentTile.id)}
                className="relative inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3.5 py-2 text-xs font-black shadow-lg transition"
              >
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-600 opacity-90" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-600" />
                </span>
                <span>
                  اقدام فوری: {totalAlerts.toLocaleString("fa-IR")} مورد (
                  {urgentTile.title})
                </span>
              </button>
            )}
            {remainingTuition !== null && (
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs font-bold text-slate-100">
                <Wallet className="h-3.5 w-3.5 text-amber-300" />
                <span>
                  مانده: {Number(remainingTuition).toLocaleString("fa-IR")} تومان
                </span>
              </div>
            )}
          </div>
        </div>

        {isRestricted && (
          <div className="flex items-center gap-2 rounded-2xl bg-rose-500/20 border border-rose-300/50 px-3.5 py-2.5 text-xs font-bold text-rose-100">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
            <span>
              دسترسی بخش‌های آموزشی و گزارش‌ها محدود شده است (
              {restrictionLabel || "محدودیت دسترسی"}). از کلید «شهریه و تسویه
              حساب» اقدام کنید.
            </span>
          </div>
        )}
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
                    ? "border-amber-300 ring-2 ring-amber-400/50"
                    : tile.border
                } p-4 sm:p-5 text-right text-white shadow-md hover:shadow-xl active:scale-[0.98] transition-all flex flex-col justify-between min-h-[144px] sm:min-h-[162px]`}
              >
                <BasketballTileBackdrop variant={tile.backdrop} />
                {hasAlert && (
                  <div className="relative z-10 self-start flex items-center gap-1 rounded-full bg-amber-400 text-slate-950 px-2.5 py-1 text-[10px] font-black shadow-lg">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-600 opacity-90" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-600" />
                    </span>
                    <BellRing className="h-3 w-3 animate-bounce" />
                    <span>
                      {tile.alertCount.toLocaleString("fa-IR")}{" "}
                      {tile.alertText || "جدید"}
                    </span>
                  </div>
                )}
                <div
                  className={`relative z-10 h-12 w-12 rounded-2xl ${tile.iconBg} flex items-center justify-center shadow-inner group-hover:scale-105 transition-transform`}
                >
                  <Icon className="h-6 w-6 sm:h-7 sm:w-7" />
                </div>
                <div className="relative z-10 mt-4 drop-shadow-sm">
                  <div className="text-sm font-black leading-snug">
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
              <span>بازگشت به میز مدیریت والد</span>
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
