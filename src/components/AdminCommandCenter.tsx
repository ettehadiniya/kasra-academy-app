"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import AdminOperationsAccordions from "@/components/AdminOperationsAccordions";
import AdminDiscountCodesManager from "@/components/AdminDiscountCodesManager";
import AdminInstallmentManager from "@/components/AdminInstallmentManager";
import AdminFinancialLedger from "@/components/AdminFinancialLedger";
import TargetedDrillAssigner from "@/components/TargetedDrillAssigner";
import AdminHomeDrillManager from "@/components/AdminHomeDrillManager";
import CoachPayrollPanel from "@/components/CoachPayrollPanel";
import AdminTermsManager from "@/components/AdminTermsManager";
import AdminSiteAssetsManager from "@/components/AdminSiteAssetsManager";
import AdminProfileModulesControl from "@/components/AdminProfileModulesControl";
import AdminInsuranceAlert from "@/components/AdminInsuranceAlert";
import AdminSurveyManager from "@/components/AdminSurveyManager";
import AdminEngagementContentManager from "@/components/AdminEngagementContentManager";
import AthleteAdvancedProfile from "@/components/AthleteAdvancedProfile";
import AthleteReport360 from "@/components/AthleteReport360";
import PushNotificationToggle from "@/components/PushNotificationToggle";
import AdminPushBroadcast from "@/components/AdminPushBroadcast";
import {
  Users,
  Layers,
  Wallet,
  Tag,
  SplitSquareHorizontal,
  Dumbbell,
  BookOpen,
  BarChart3,
  FileText,
  CalendarDays,
  Headphones,
  Sparkles,
  Image as ImageIcon,
  Sliders,
  ShieldAlert,
  Receipt,
  Scale,
  BellRing,
  ShoppingBag,
  Brain,
  ClipboardList,
  Lightbulb,
  X,
  ArrowUpLeft,
} from "lucide-react";

type ActiveModuleKey =
  | "operations"
  | "finance"
  | "discounts"
  | "installments"
  | "drills"
  | "payroll"
  | "report360"
  | "terms"
  | "assets"
  | "modules"
  | "insurance"
  | "surveys"
  | "engagement"
  | "push"
  | null;

interface AdminCommandCenterProps {
  actorProfileId: string;
  actorRole: "admin" | "manager";
}

interface CommandStats {
  activeAthletes: number;
  restrictedMembers: number;
  activeClasses: number;
  pendingReceipts: number;
  activeDiscounts: number;
  installmentMembers: number;
  activeDrills: number;
  activeCoaches: number;
  activeTerms: number;
  activeSurveys: number;
  engagementItems: number;
}

const INITIAL_STATS: CommandStats = {
  activeAthletes: 0,
  restrictedMembers: 0,
  activeClasses: 0,
  pendingReceipts: 0,
  activeDiscounts: 0,
  installmentMembers: 0,
  activeDrills: 0,
  activeCoaches: 0,
  activeTerms: 0,
  activeSurveys: 0,
  engagementItems: 0,
};

export default function AdminCommandCenter({
  actorProfileId,
  actorRole,
}: AdminCommandCenterProps) {
  const [stats, setStats] = useState<CommandStats>(INITIAL_STATS);
  const [loadingStats, setLoadingStats] = useState(true);
  const [activeModule, setActiveModule] = useState<ActiveModuleKey>(null);
  const workspaceRef = useRef<HTMLElement | null>(null);

  const [athletes, setAthletes] = useState<{ id: string; full_name: string }[]>(
    []
  );
  const [selectedAthleteId, setSelectedAthleteId] = useState<string>("");
  const [reportAthlete, setReportAthlete] = useState<{
    id: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    let mounted = true;

    async function loadCommandStats() {
      setLoadingStats(true);
      try {
        const [
          athRes,
          restRes,
          clsRes,
          recRes,
          discRes,
          instRes,
          drillRes,
          coachRes,
          termRes,
          athListRes,
          surveyRes,
          engagementRes,
        ] = await Promise.all([
          supabase
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .eq("role", "athlete")
            .eq("is_active", true),
          supabase
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .eq("panel_access_restricted", true),
          supabase
            .from("classes")
            .select("id", { count: "exact", head: true }),
          supabase
            .from("tuition_payments")
            .select("id", { count: "exact", head: true })
            .eq("status", "pending"),
          supabase
            .from("discount_codes")
            .select("id", { count: "exact", head: true })
            .eq("is_active", true),
          supabase
            .from("tuition_installment_eligibilities")
            .select("id", { count: "exact", head: true })
            .eq("is_enabled", true),
          supabase
            .from("home_drills")
            .select("id", { count: "exact", head: true })
            .eq("is_active", true),
          supabase
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .in("role", ["coach", "instructor"])
            .eq("is_active", true),
          supabase
            .from("terms")
            .select("id", { count: "exact", head: true })
            .eq("is_active", true),
          supabase
            .from("profiles")
            .select("id, full_name")
            .eq("role", "athlete")
            .order("full_name", { ascending: true }),
          actorProfileId
            ? fetch(
                `/api/surveys?actorProfileId=${encodeURIComponent(
                  actorProfileId
                )}`,
                { cache: "no-store" }
              )
                .then((r) =>
                  r.ok
                    ? (r.json() as Promise<{
                        surveys?: { is_active?: boolean }[];
                      }>)
                    : null
                )
                .catch(() => null)
            : Promise.resolve(null),
          actorProfileId
            ? fetch(
                `/api/athlete/engagement-content?mode=admin&actorProfileId=${encodeURIComponent(
                  actorProfileId
                )}`,
                { cache: "no-store" }
              )
                .then((r) =>
                  r.ok
                    ? (r.json() as Promise<{
                        contents?: { is_active?: boolean }[];
                      }>)
                    : null
                )
                .catch(() => null)
            : Promise.resolve(null),
        ]);

        if (!mounted) return;

        const activeSurveysCount = Array.isArray(surveyRes?.surveys)
          ? surveyRes.surveys.filter((s) => Boolean(s.is_active)).length
          : 0;
        const activeEngagementCount = Array.isArray(engagementRes?.contents)
          ? engagementRes.contents.filter((c) => Boolean(c.is_active)).length
          : 0;

        setStats({
          activeAthletes: athRes.count ?? 0,
          restrictedMembers: restRes.count ?? 0,
          activeClasses: clsRes.count ?? 0,
          pendingReceipts: recRes.count ?? 0,
          activeDiscounts: discRes.count ?? 0,
          installmentMembers: instRes.count ?? 0,
          activeDrills: drillRes.count ?? 0,
          activeCoaches: coachRes.count ?? 0,
          activeTerms: termRes.count ?? 0,
          activeSurveys: activeSurveysCount,
          engagementItems: activeEngagementCount,
        });

        if (!athListRes.error && athListRes.data) {
          const list = (
            athListRes.data as { id: string; full_name: string | null }[]
          ).map((a) => ({
            id: a.id,
            full_name: a.full_name || "ورزشکار",
          }));
          setAthletes(list);
          if (list.length > 0) {
            setSelectedAthleteId((prev) => prev || list[0].id);
          }
        }
      } finally {
        if (mounted) setLoadingStats(false);
      }
    }

    void loadCommandStats();
    return () => {
      mounted = false;
    };
  }, [actorProfileId]);

  useEffect(() => {
    if (activeModule && workspaceRef.current) {
      workspaceRef.current.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [activeModule]);

  const fmt = (n: number) => (loadingStats ? "..." : n.toLocaleString("fa-IR"));

  function toggleModule(key: ActiveModuleKey) {
    setActiveModule((prev) => (prev === key ? null : key));
  }

  const tiles: Array<{
    id: string;
    title: string;
    subtitle: string;
    kpiLabel: string;
    kpiValue: string;
    badgeAlert?: boolean;
    icon: React.ReactNode;
    accent: string;
    href?: string;
    moduleKey?: ActiveModuleKey;
  }> = [
    {
      id: "operations",
      title: "رسیدها و عملیات مالی",
      subtitle: "تأیید واریزی‌ها و پیگیری بدهی",
      kpiLabel: "در انتظار بررسی",
      kpiValue: fmt(stats.pendingReceipts),
      badgeAlert: stats.pendingReceipts > 0,
      icon: <Receipt className="h-5 w-5" />,
      accent: "from-rose-950 to-rose-800 text-white",
      moduleKey: "operations",
    },
    {
      id: "intelligence",
      title: "هوشمندی کلاس‌ها و پروفایل ۳۶۰",
      subtitle: "تحلیل ریسک ریزش، بازخورد و پرونده یکپارچه",
      kpiLabel: "تصمیم‌یار هوشمند",
      kpiValue: "جدید",
      icon: <Brain className="h-5 w-5" />,
      accent: "from-indigo-950 to-rose-950 text-white",
      href: "/dashboard/intelligence",
    },
    {
      id: "shop",
      title: "فروشگاه تجهیزات",
      subtitle: "محصولات، سفارش‌ها و تنظیمات فروش",
      kpiLabel: "پنل مستقل",
      kpiValue: "مدیریت",
      icon: <ShoppingBag className="h-5 w-5" />,
      accent: "from-amber-700 to-rose-950 text-white",
      href: "/admin/shop",
    },
    {
      id: "finance",
      title: "ترازنامه و سود خالص",
      subtitle: "اجاره سالن، مربیان، تجهیزات و سود ترم",
      kpiLabel: "گزارش مالی",
      kpiValue: "تراز ترم",
      icon: <Scale className="h-5 w-5" />,
      accent: "from-emerald-950 to-amber-900 text-white",
      moduleKey: "finance",
    },
    {
      id: "members",
      title: "اعضا و دسترسی‌ها",
      subtitle: "ثبت عضو، رمز عبور، قفل پنل",
      kpiLabel: "ورزشکار فعال",
      kpiValue: fmt(stats.activeAthletes),
      badgeAlert: stats.restrictedMembers > 0,
      icon: <Users className="h-5 w-5" />,
      accent: "from-slate-900 to-slate-800 text-white",
      href: "/dashboard/members",
    },
    {
      id: "classes",
      title: "کلاس‌بندی و شهریه",
      subtitle: "ظرفیت، جابه‌جایی و مربیان",
      kpiLabel: "کلاس ثبت‌شده",
      kpiValue: fmt(stats.activeClasses),
      icon: <Layers className="h-5 w-5" />,
      accent: "from-slate-900 to-rose-950 text-white",
      href: "/dashboard/classes",
    },
    {
      id: "discounts",
      title: "تخفیف‌ها (مستقیم و کد)",
      subtitle: "درصد مدیریت و کد اختصاصی",
      kpiLabel: "کد فعال",
      kpiValue: fmt(stats.activeDiscounts),
      icon: <Tag className="h-5 w-5" />,
      accent: "from-amber-600 to-rose-900 text-white",
      moduleKey: "discounts",
    },
    {
      id: "installments",
      title: "پرداخت دو مرحله‌ای",
      subtitle: "مجوز قسطی اعضای منتخب",
      kpiLabel: "عضو مجاز",
      kpiValue: fmt(stats.installmentMembers),
      icon: <SplitSquareHorizontal className="h-5 w-5" />,
      accent: "from-slate-900 to-amber-900 text-white",
      moduleKey: "installments",
    },
    {
      id: "report360",
      title: "گزارش ۳۶۰ درجه",
      subtitle: "پرونده فنی، رشد و کارنامه",
      kpiLabel: "پرونده فعال",
      kpiValue: fmt(stats.activeAthletes),
      icon: <FileText className="h-5 w-5" />,
      accent: "from-slate-800 to-slate-950 text-white",
      moduleKey: "report360",
    },
    {
      id: "payroll",
      title: "حق‌الزحمه مربیان",
      subtitle: "محاسبه بر اساس جلسات",
      kpiLabel: "مربی فعال",
      kpiValue: fmt(stats.activeCoaches),
      icon: <Wallet className="h-5 w-5" />,
      accent: "from-emerald-950 to-slate-900 text-white",
      moduleKey: "payroll",
    },
    {
      id: "drills",
      title: "تکالیف و تمرین خانگی",
      subtitle: "تخصیص فردی و کلاسی",
      kpiLabel: "تمرین فعال",
      kpiValue: fmt(stats.activeDrills),
      icon: <Dumbbell className="h-5 w-5" />,
      accent: "from-rose-900 to-slate-900 text-white",
      moduleKey: "drills",
    },
    {
      id: "curriculum",
      title: "متد آموزشی و سرفصل",
      subtitle: "سطوح، آزمون و ارزیابی",
      kpiLabel: "مدیریت متد",
      kpiValue: "۵ سطح",
      icon: <BookOpen className="h-5 w-5" />,
      accent: "from-emerald-900 to-slate-900 text-white",
      href: "/dashboard/curriculum",
    },
    {
      id: "analytics",
      title: "مرکز تحلیل و آمار",
      subtitle: "نقاط ضعف و تحلیل مالی",
      kpiLabel: "داشبورد تحلیلی",
      kpiValue: "زنده",
      icon: <BarChart3 className="h-5 w-5" />,
      accent: "from-amber-700 to-slate-900 text-white",
      href: "/dashboard/analytics",
    },
    {
      id: "surveys",
      title: "نظرسنجی و ارزیابی",
      subtitle: "عملکرد مربیان، آموزش و خروجی اکسل",
      kpiLabel: "نظرسنجی فعال",
      kpiValue: fmt(stats.activeSurveys),
      icon: <ClipboardList className="h-5 w-5" />,
      accent: "from-teal-950 to-slate-900 text-white",
      moduleKey: "surveys",
    },
    {
      id: "engagement",
      title: "محتوای انگیزشی و بازخورد",
      subtitle: "پیام مربی، اصطلاحات، تغذیه و مدال‌ها",
      kpiLabel: "محتوای فعال",
      kpiValue: fmt(stats.engagementItems),
      icon: <Lightbulb className="h-5 w-5" />,
      accent: "from-amber-700 to-slate-900 text-white",
      moduleKey: "engagement",
    },
    {
      id: "terms",
      title: "مدیریت ترم‌ها",
      subtitle: "فعال‌سازی و زمان‌بندی ترم",
      kpiLabel: "ترم فعال",
      kpiValue: fmt(stats.activeTerms),
      icon: <CalendarDays className="h-5 w-5" />,
      accent: "from-slate-900 to-indigo-950 text-white",
      moduleKey: "terms",
    },
    {
      id: "insurance",
      title: "پایش بیمه ورزشی",
      subtitle: "هشدار انقضا و نقص مدارک",
      kpiLabel: "وضعیت ایمنی",
      kpiValue: "بررسی",
      icon: <ShieldAlert className="h-5 w-5" />,
      accent: "from-rose-950 to-amber-900 text-white",
      moduleKey: "insurance",
    },
    {
      id: "content",
      title: "بنر، آلبوم، ویدیو و چیدمان",
      subtitle: "اسپانسرها، همکاران، اعلان و مسابقات",
      kpiLabel: "محتوای سایت",
      kpiValue: "مدیریت",
      icon: <Sparkles className="h-5 w-5" />,
      accent: "from-rose-900 to-amber-700 text-white",
      href: "/dashboard/content",
    },
    {
      id: "push",
      title: "نوتیفیکیشن گوشی",
      subtitle: "فعال‌سازی و ارسال اعلان فوری",
      kpiLabel: "اعلان وب",
      kpiValue: "ارسال",
      icon: <BellRing className="h-5 w-5" />,
      accent: "from-rose-900 to-indigo-950 text-white",
      moduleKey: "push",
    },
    {
      id: "podcasts",
      title: "پادکست‌های آموزشی",
      subtitle: "آپلود صوت و لینک پادکست",
      kpiLabel: "رسانه صوتی",
      kpiValue: "پخش",
      icon: <Headphones className="h-5 w-5" />,
      accent: "from-indigo-950 to-slate-900 text-white",
      href: "/dashboard/podcasts",
    },
    {
      id: "assets",
      title: "تصاویر و تنظیمات سایت",
      subtitle: "لوگو، کارت شهریه و بنر",
      kpiLabel: "تنظیمات پایه",
      kpiValue: "ویرایش",
      icon: <ImageIcon className="h-5 w-5" />,
      accent: "from-slate-800 to-slate-900 text-white",
      moduleKey: "assets",
    },
    {
      id: "modules",
      title: "ماژول‌های پروفایل",
      subtitle: "دسترسی ورزشکار و والدین",
      kpiLabel: "کنترل نمایش",
      kpiValue: "تنظیم",
      icon: <Sliders className="h-5 w-5" />,
      accent: "from-slate-900 to-slate-700 text-white",
      moduleKey: "modules",
    },
  ];

  return (
    <div dir="rtl" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white border border-slate-200 px-4 py-3 shadow-sm">
        <div>
          <h2 className="text-sm sm:text-base font-black text-slate-900">
            مرکز مدیریت آکادمی کسری
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            برای اجرای هر عملیات، روی کاشی مربوطه کلیک کنید
          </p>
        </div>
        {stats.pendingReceipts > 0 && (
          <button
            type="button"
            onClick={() => setActiveModule("operations")}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300 px-3 py-1.5 text-xs font-black transition"
          >
            <Receipt className="h-3.5 w-3.5" />
            <span>
              {stats.pendingReceipts.toLocaleString("fa-IR")} رسید در انتظار بررسی
            </span>
          </button>
        )}
      </div>

      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {tiles.map((tile) => {
          const isSelected = Boolean(
            tile.moduleKey && activeModule === tile.moduleKey
          );

          const cardClass = `group relative aspect-square sm:aspect-[5/4] rounded-2xl bg-gradient-to-br ${tile.accent} p-3.5 sm:p-4 flex flex-col justify-between text-right shadow-sm transition hover:shadow-md hover:-translate-y-0.5 active:scale-[0.98] ${
            isSelected
              ? "ring-4 ring-amber-400/90 shadow-lg"
              : "border border-white/10"
          }`;

          const content = (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="rounded-xl bg-white/15 p-2 text-amber-300 shrink-0">
                  {tile.icon}
                </div>
                {tile.href ? (
                  <ArrowUpLeft className="h-4 w-4 text-white/60 group-hover:text-amber-300 transition shrink-0" />
                ) : (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                      isSelected
                        ? "bg-amber-400 text-slate-950"
                        : tile.badgeAlert
                        ? "bg-rose-500 text-white animate-pulse"
                        : "bg-white/15 text-amber-200"
                    }`}
                  >
                    {isSelected ? "باز" : tile.badgeAlert ? "فوری" : "ماژول"}
                  </span>
                )}
              </div>

              <div className="space-y-0.5 my-1">
                <div className="text-xs sm:text-sm font-black leading-snug line-clamp-2">
                  {tile.title}
                </div>
                <div className="text-[10px] sm:text-[11px] text-white/75 line-clamp-1">
                  {tile.subtitle}
                </div>
              </div>

              <div className="flex items-center justify-between gap-1 rounded-xl bg-black/25 px-2.5 py-1.5 border border-white/10">
                <span className="text-[10px] text-white/75 truncate">
                  {tile.kpiLabel}
                </span>
                <span className="text-xs sm:text-sm font-black text-amber-300 shrink-0">
                  {tile.kpiValue}
                </span>
              </div>
            </>
          );

          if (tile.href) {
            return (
              <Link key={tile.id} href={tile.href} className={cardClass}>
                {content}
              </Link>
            );
          }

          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => toggleModule(tile.moduleKey ?? null)}
              className={cardClass}
            >
              {content}
            </button>
          );
        })}
      </section>

      {activeModule && (
        <section
          ref={workspaceRef}
          className="scroll-mt-4 rounded-2xl bg-white p-4 sm:p-5 shadow-md border-2 border-slate-900/15 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <span className="text-sm font-black text-slate-900">
              {tiles.find((t) => t.moduleKey === activeModule)?.title}
            </span>
            <button
              type="button"
              onClick={() => setActiveModule(null)}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-rose-100 hover:text-rose-800 px-3 py-1.5 text-xs font-bold text-slate-700 transition"
            >
              <X className="h-4 w-4" />
              <span>بستن</span>
            </button>
          </div>

          {activeModule === "operations" && (
            <AdminOperationsAccordions actorProfileId={actorProfileId} />
          )}

          {activeModule === "finance" && (
            <AdminFinancialLedger actorProfileId={actorProfileId} />
          )}

          {activeModule === "discounts" && (
            <AdminDiscountCodesManager actorProfileId={actorProfileId} />
          )}

          {activeModule === "installments" && (
            <AdminInstallmentManager actorProfileId={actorProfileId} />
          )}

          {activeModule === "drills" && (
            <div className="space-y-4">
              <TargetedDrillAssigner
                actorProfileId={actorProfileId}
                role={actorRole}
              />
              <AdminHomeDrillManager />
            </div>
          )}

          {activeModule === "payroll" && (
            <CoachPayrollPanel
              actorProfileId={actorProfileId}
              role={actorRole}
            />
          )}

          {activeModule === "surveys" && (
            <AdminSurveyManager actorProfileId={actorProfileId} />
          )}

          {activeModule === "engagement" && (
            <AdminEngagementContentManager actorProfileId={actorProfileId} />
          )}

          {activeModule === "terms" && <AdminTermsManager />}

          {activeModule === "assets" && <AdminSiteAssetsManager />}

          {activeModule === "modules" && <AdminProfileModulesControl />}

          {activeModule === "insurance" && <AdminInsuranceAlert />}

          {activeModule === "push" && (
            <div className="space-y-4">
              <PushNotificationToggle profileId={actorProfileId} />
              <AdminPushBroadcast
                senderProfileId={actorProfileId}
                senderRole="admin"
              />
            </div>
          )}

          {activeModule === "report360" && (
            <div className="space-y-3">
              {athletes.length === 0 ? (
                <p className="text-xs text-slate-500">
                  هنوز ورزشکاری در سامانه ثبت نشده است.
                </p>
              ) : (
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <select
                    value={selectedAthleteId}
                    onChange={(e) => setSelectedAthleteId(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                  >
                    {athletes.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.full_name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const found = athletes.find(
                        (a) => a.id === selectedAthleteId
                      );
                      if (found) {
                        setReportAthlete({
                          id: found.id,
                          name: found.full_name,
                        });
                      }
                    }}
                    className="rounded-xl bg-slate-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold transition shrink-0"
                  >
                    مشاهده گزارش ۳۶۰ درجه
                  </button>
                  {selectedAthleteId && (
                    <Link
                      href={`/dashboard/athletes/${selectedAthleteId}`}
                      className="inline-flex items-center justify-center rounded-xl bg-indigo-900 hover:bg-indigo-800 text-amber-300 px-4 py-2 text-xs font-black transition shrink-0"
                    >
                      پرونده یکپارچه
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {reportAthlete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm print:static print:bg-white print:p-0 print:block">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-slate-50 p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4 print:max-h-none print:overflow-visible print:border-0 print:shadow-none print:bg-white print:p-0">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                پرونده و گزارش ۳۶۰ درجه: {reportAthlete.name}
              </h3>
              <button
                type="button"
                onClick={() => setReportAthlete(null)}
                className="rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 px-3 py-1.5 text-xs font-bold transition"
              >
                بستن ✕
              </button>
            </div>

            <AthleteAdvancedProfile
              athleteId={reportAthlete.id}
              viewerRole="admin"
              actorProfileId={actorProfileId}
            />

            <AthleteReport360
              athleteId={reportAthlete.id}
              athleteName={reportAthlete.name}
            />
          </div>
        </div>
      )}
    </div>
  );
}
