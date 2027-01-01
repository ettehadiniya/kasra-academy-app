"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import AdminOperationsAccordions from "@/components/AdminOperationsAccordions";
import AdminDiscountCodesManager from "@/components/AdminDiscountCodesManager";
import AdminInstallmentManager from "@/components/AdminInstallmentManager";
import AdminFinancialLedger from "@/components/AdminFinancialLedger";
import AdminReferralManager from "@/components/AdminReferralManager";
import TargetedDrillAssigner from "@/components/TargetedDrillAssigner";
import AdminHomeDrillManager from "@/components/AdminHomeDrillManager";
import CoachBulkAssessmentForm from "@/components/CoachBulkAssessmentForm";
import AdminAttendanceMatrix from "@/components/AdminAttendanceMatrix";
import WalletTopupManager from "@/components/WalletTopupManager";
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
  Gift,
  Dumbbell,
  BookOpen,
  BarChart3,
  FileText,
  Sparkles,
  Sliders,
  Receipt,
  ShoppingBag,
  Brain,
  X,
  ArrowUpLeft,
  Headphones,
  MessageSquare,
} from "lucide-react";

type ActiveModuleKey =
  | "finance_hub"
  | "referral_hub"
  | "education_hub"
  | "health_report_hub"
  | "system_hub"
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
  unreadSupportMessages: number;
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
  unreadSupportMessages: 0,
};

function AdminChatControlBox({ actorProfileId }: { actorProfileId: string }) {
  const [botEnabled, setBotEnabled] = useState(true);
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase
        .from("site_settings")
        .select("chat_bot_enabled, live_chat_enabled")
        .eq("id", 1)
        .maybeSingle();
      if (data) {
        const row = data as {
          chat_bot_enabled?: boolean | null;
          live_chat_enabled?: boolean | null;
        };
        setBotEnabled(row.chat_bot_enabled ?? true);
        setLiveEnabled(row.live_chat_enabled ?? true);
      }
    })();
  }, []);

  async function saveFlags(nextBot: boolean, nextLive: boolean) {
    setSaving(true);
    setMsg(null);
    const { error } = await supabase
      .from("site_settings")
      .update({
        chat_bot_enabled: nextBot,
        live_chat_enabled: nextLive,
        updated_by: actorProfileId,
      })
      .eq("id", 1);

    if (error) {
      setMsg("خطا در ذخیره تنظیمات چت (ستون‌های site_settings را بررسی کنید).");
    } else {
      setBotEnabled(nextBot);
      setLiveEnabled(nextLive);
      setMsg("تنظیمات چت‌بات و ارتباط آنلاین ذخیره شد.");
    }
    setSaving(false);
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-xs">
      <div className="flex items-center gap-2 font-black text-slate-900">
        <MessageSquare className="h-4 w-4 text-rose-800" />
        <span>کنترل فعال یا غیرفعال بودن چت‌بات و ارتباط آنلاین در پنل‌ها</span>
      </div>
      <p className="text-[11px] text-slate-600 leading-5">
        تغییرات بلافاصله روی پنل ورزشکاران، والدین و مربیان اعمال می‌شود.
      </p>
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          disabled={saving}
          onClick={() => void saveFlags(!botEnabled, liveEnabled)}
          className={`rounded-xl px-4 py-2.5 font-black transition ${
            botEnabled
              ? "bg-emerald-700 hover:bg-emerald-800 text-white"
              : "bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300"
          }`}
        >
          چت‌بات هوشمند: {botEnabled ? "فعال" : "غیرفعال"}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void saveFlags(botEnabled, !liveEnabled)}
          className={`rounded-xl px-4 py-2.5 font-black transition ${
            liveEnabled
              ? "bg-emerald-700 hover:bg-emerald-800 text-white"
              : "bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300"
          }`}
        >
          ارتباط آنلاین با مربی و مدیر: {liveEnabled ? "فعال" : "غیرفعال"}
        </button>
      </div>
      {msg && <div className="font-bold text-slate-700">{msg}</div>}
    </div>
  );
}

export default function AdminCommandCenter({
  actorProfileId,
  actorRole,
}: AdminCommandCenterProps) {
  const [stats, setStats] = useState<CommandStats>(INITIAL_STATS);
  const [loadingStats, setLoadingStats] = useState(true);
  const [activeModule, setActiveModule] = useState<ActiveModuleKey>(null);
  const [subTab, setSubTab] = useState<string>("");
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
          chatRes,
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
          supabase.from("classes").select("id", { count: "exact", head: true }),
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
          supabase
            .from("support_messages")
            .select("id", { count: "exact", head: true })
            .eq("recipient_role", "admin")
            .eq("is_read", false),
        ]);

        if (!mounted) return;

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
          activeSurveys: 0,
          engagementItems: 0,
          unreadSupportMessages: chatRes.count ?? 0,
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

  function openHub(key: ActiveModuleKey, defaultSubTab: string) {
    if (activeModule === key && subTab === defaultSubTab) {
      setActiveModule(null);
      return;
    }
    setActiveModule(key);
    setSubTab(defaultSubTab);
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
    defaultSubTab?: string;
  }> = [
    {
      id: "finance_hub",
      title: "مرکز مالی و حسابداری",
      subtitle: "رسیدها، ترازنامه سود و حق‌الزحمه مربیان",
      kpiLabel: "رسید در انتظار",
      kpiValue: fmt(stats.pendingReceipts),
      badgeAlert: stats.pendingReceipts > 0,
      icon: <Wallet className="h-5 w-5" />,
      accent: "from-rose-950 to-rose-800 text-white",
      moduleKey: "finance_hub",
      defaultSubTab: "receipts",
    },
    {
      id: "referral_hub",
      title: "طرح مشارکت، تخفیف و اقساط",
      subtitle: "پورسانت معرفی، کد تخفیف و خرید با کیف پول",
      kpiLabel: "طرح مشارکت",
      kpiValue: "اتوماتیک",
      icon: <Gift className="h-5 w-5" />,
      accent: "from-amber-600 to-rose-900 text-white",
      moduleKey: "referral_hub",
      defaultSubTab: "referrals",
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
      id: "shop",
      title: "فروشگاه تجهیزات",
      subtitle: "محصولات، سفارش‌ها و تسویه با کیف پول",
      kpiLabel: "پنل مستقل",
      kpiValue: "مدیریت",
      icon: <ShoppingBag className="h-5 w-5" />,
      accent: "from-amber-700 to-rose-950 text-white",
      href: "/admin/shop",
    },
    {
      id: "intelligence",
      title: "هوشمندی کلاس‌ها و پروفایل ۳۶۰",
      subtitle: "تحلیل ریسک ریزش، بازخورد و پرونده یکپارچه",
      kpiLabel: "تصمیم‌یار هوشمند",
      kpiValue: "زنده",
      icon: <Brain className="h-5 w-5" />,
      accent: "from-indigo-950 to-rose-950 text-white",
      href: "/dashboard/intelligence",
    },
    {
      id: "analytics",
      title: "مرکز تحلیل و آمار",
      subtitle: "نقاط ضعف و تحلیل مالی",
      kpiLabel: "داشبورد تحلیلی",
      kpiValue: "گزارش",
      icon: <BarChart3 className="h-5 w-5" />,
      accent: "from-emerald-950 to-slate-900 text-white",
      href: "/dashboard/analytics",
    },
    {
      id: "curriculum",
      title: "متد آموزشی و سرفصل",
      subtitle: "سطوح ۵گانه، آزمون و ارزیابی",
      kpiLabel: "مدیریت متد",
      kpiValue: "۵ سطح",
      icon: <BookOpen className="h-5 w-5" />,
      accent: "from-emerald-900 to-slate-900 text-white",
      href: "/dashboard/curriculum",
    },
    {
      id: "education_hub",
      title: "آموزش، انگیزش و نظرسنجی",
      subtitle: "تمرین خانگی، ثبت گروهی، انگیزشی و نظرسنجی",
      kpiLabel: "تمرین فعال",
      kpiValue: fmt(stats.activeDrills),
      icon: <Dumbbell className="h-5 w-5" />,
      accent: "from-teal-950 to-slate-900 text-white",
      moduleKey: "education_hub",
      defaultSubTab: "drills",
    },
    {
      id: "health_report_hub",
      title: "گزارش ۳۶۰، حضور و بیمه",
      subtitle: "ماتریس حضورغیاب، پرونده فنی و وضعیت بیمه",
      kpiLabel: "پرونده فعال",
      kpiValue: fmt(stats.activeAthletes),
      icon: <FileText className="h-5 w-5" />,
      accent: "from-slate-800 to-slate-950 text-white",
      moduleKey: "health_report_hub",
      defaultSubTab: "report360",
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
      id: "system_hub",
      title: "تنظیمات، ترم‌ها و چت‌باکس‌ها",
      subtitle: "ترم‌ها، نوتیفیکیشن، کنترل چت و ماژول‌ها",
      kpiLabel: "پیام جدید",
      kpiValue: fmt(stats.unreadSupportMessages),
      badgeAlert: stats.unreadSupportMessages > 0,
      icon: <Sliders className="h-5 w-5" />,
      accent: "from-slate-900 to-indigo-950 text-white",
      moduleKey: "system_hub",
      defaultSubTab: "chat_control",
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
            تمام ابزارهای مدیریتی در ۱۲ کاشی یکپارچه سازماندهی شده‌اند
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {stats.unreadSupportMessages > 0 && (
            <button
              type="button"
              onClick={() => openHub("system_hub", "chat_control")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 px-3 py-1.5 text-xs font-black transition"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>
                {stats.unreadSupportMessages.toLocaleString("fa-IR")} پیام
                پشتیبانی جدید
              </span>
            </button>
          )}
          {stats.pendingReceipts > 0 && (
            <button
              type="button"
              onClick={() => openHub("finance_hub", "receipts")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 border border-rose-300 px-3 py-1.5 text-xs font-black transition"
            >
              <Receipt className="h-3.5 w-3.5" />
              <span>
                {stats.pendingReceipts.toLocaleString("fa-IR")} رسید در انتظار
                بررسی
              </span>
            </button>
          )}
        </div>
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
              onClick={() =>
                openHub(tile.moduleKey ?? null, tile.defaultSubTab || "")
              }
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

          {activeModule === "finance_hub" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: "receipts", label: "رسیدها و بدهی" },
                  { id: "ledger", label: "ترازنامه و سود خالص" },
                  { id: "payroll", label: "حق‌الزحمه و پورسانت مربیان" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-black ${
                      subTab === t.id
                        ? "bg-slate-900 text-amber-300"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {subTab === "receipts" && (
                <AdminOperationsAccordions actorProfileId={actorProfileId} />
              )}
              {subTab === "ledger" && (
                <AdminFinancialLedger actorProfileId={actorProfileId} />
              )}
              {subTab === "payroll" && (
                <CoachPayrollPanel
                  actorProfileId={actorProfileId}
                  role={actorRole}
                />
              )}
            </div>
          )}

          {activeModule === "referral_hub" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: "referrals", label: "طرح مشارکت و پورسانت" },
                  { id: "discounts", label: "کدهای تخفیف" },
                  { id: "installments", label: "پرداخت دو مرحله‌ای" },
                  { id: "shop_wallet", label: "کیف پول در فروشگاه" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-black ${
                      subTab === t.id
                        ? "bg-slate-900 text-amber-300"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {subTab === "referrals" && (
                <AdminReferralManager actorProfileId={actorProfileId} />
              )}
              {subTab === "discounts" && (
                <AdminDiscountCodesManager actorProfileId={actorProfileId} />
              )}
              {subTab === "installments" && (
                <AdminInstallmentManager actorProfileId={actorProfileId} />
              )}
              {subTab === "shop_wallet" && (
                <div className="space-y-4">
                  <WalletTopupManager
                    actorProfileId={actorProfileId}
                    mode="admin"
                  />
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-2 text-xs text-slate-800">
                    <div className="font-black text-slate-900">
                      اتصال کیف پول امتیاز (تبدیل‌شده) به فروشگاه
                    </div>
                    <p className="leading-6">
                      شارژ کارت‌به‌کارت کیف پول در سود و زیان ترم ثبت نمی‌شود و
                      پس از تأیید، برای خرید از فروشگاه یا تسویه ترم قابل
                      استفاده است.
                    </p>
                    <div className="pt-1">
                      <Link
                        href="/admin/shop"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-amber-300 px-3.5 py-2 font-black"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>ورود به پنل فروشگاه</span>
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeModule === "education_hub" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: "drills", label: "تکالیف و تمرین خانگی" },
                  { id: "bulk_assessment", label: "ثبت گروهی بدنسازی و شوت" },
                  { id: "engagement", label: "محتوای انگیزشی و بازخورد" },
                  { id: "surveys", label: "نظرسنجی و ارزیابی" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-black ${
                      subTab === t.id
                        ? "bg-slate-900 text-amber-300"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
                <Link
                  href="/dashboard/podcasts"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-950 text-amber-300 px-3.5 py-2 text-xs font-black mr-auto"
                >
                  <Headphones className="h-3.5 w-3.5" />
                  <span>مدیریت پادکست‌ها</span>
                </Link>
              </div>
              {subTab === "drills" && (
                <div className="space-y-4">
                  <TargetedDrillAssigner
                    actorProfileId={actorProfileId}
                    role={actorRole}
                  />
                  <AdminHomeDrillManager />
                </div>
              )}
              {subTab === "bulk_assessment" && (
                <CoachBulkAssessmentForm actorProfileId={actorProfileId} />
              )}
              {subTab === "engagement" && (
                <AdminEngagementContentManager actorProfileId={actorProfileId} />
              )}
              {subTab === "surveys" && (
                <AdminSurveyManager actorProfileId={actorProfileId} />
              )}
            </div>
          )}

          {activeModule === "health_report_hub" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: "report360", label: "گزارش ۳۶۰ درجه ورزشکاران" },
                  { id: "attendance", label: "ماتریس حضور و غیاب" },
                  { id: "insurance", label: "پایش بیمه ورزشی" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-black ${
                      subTab === t.id
                        ? "bg-slate-900 text-amber-300"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {subTab === "report360" && (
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
              {subTab === "attendance" && (
                <AdminAttendanceMatrix actorProfileId={actorProfileId} />
              )}
              {subTab === "insurance" && <AdminInsuranceAlert />}
            </div>
          )}

          {activeModule === "system_hub" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: "chat_control", label: "کنترل چت‌باکس‌ها" },
                  { id: "terms", label: "مدیریت ترم‌ها" },
                  { id: "push", label: "نوتیفیکیشن گوشی" },
                  { id: "assets", label: "تصاویر و تنظیمات سایت" },
                  { id: "modules", label: "ماژول‌های پروفایل" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-black ${
                      subTab === t.id
                        ? "bg-slate-900 text-amber-300"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {subTab === "chat_control" && (
                <AdminChatControlBox actorProfileId={actorProfileId} />
              )}
              {subTab === "terms" && <AdminTermsManager />}
              {subTab === "push" && (
                <div className="space-y-4">
                  <PushNotificationToggle profileId={actorProfileId} />
                  <AdminPushBroadcast
                    senderProfileId={actorProfileId}
                    senderRole="admin"
                  />
                </div>
              )}
              {subTab === "assets" && <AdminSiteAssetsManager />}
              {subTab === "modules" && <AdminProfileModulesControl />}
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
