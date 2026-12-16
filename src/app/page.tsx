"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  UserPlus,
  CalendarDays,
  Trophy,
  Headphones,
  Users,
  IdCard,
  ChevronLeft,
  ChevronRight,
  LogIn,
  MapPin,
  Phone,
  Sparkles,
  CheckCircle2,
  X,
  MessageSquare,
  ShieldCheck,
  Award,
} from "lucide-react";

interface BannerSlide {
  id: string | number;
  badge: string;
  title: string;
  subtitle: string;
  ctaText: string;
  ctaAction: "register" | "classes" | "stars";
  gradient: string;
}

interface ClassItem {
  code: string;
  level: string;
  days: string;
  capacity: string;
}

interface CoachItem {
  name: string;
  role: string;
  specialty: string;
  initials: string;
  avatarUrl?: string | null;
}

interface SiteSettings {
  academy_title: string;
  established_year: string;
  hall_address: string;
  instagram_handle: string;
  telegram_bot: string;
  mid_banner_title: string;
  mid_banner_subtitle: string;
}

const DEFAULT_BANNERS: BannerSlide[] = [
  {
    id: 1,
    badge: "ترم زمستان ۱۴۰۵ • شروع ۱ دی تا ۲۷ اسفند",
    title: "ثبت‌نام ترم زمستان و استعدادیابی نیشابور",
    subtitle:
      "۲۴ جلسه آموزش استاندارد در ۴ سطح مهارتی (کدهای ۵۳۱ تا ۵۳۶) زیر نظر کادر فنی رسمی آکادمی بسکتبال کسری",
    ctaText: "ثبت‌نام آنلاین و رزرو تعیین سطح",
    ctaAction: "register",
    gradient: "from-[#1E2226] via-[#262B30] to-[#7F1D1D]",
  },
  {
    id: 2,
    badge: "گزارش‌دهی هوشمند ۳۶۰ درجه",
    title: "پایش رشد جسمانی، کارنامه مهارتی و کتابخانه اختصاصی",
    subtitle:
      "مشاهده لحظه‌ای حضور و غیاب، نمودار رشد قد و BMI، ویدیوهای تمرینی و کارنامه آزمون‌های میان‌ترم و پایان‌ترم توسط والدین",
    ctaText: "مشاهده جدول کلاس‌ها و ظرفیت‌ها",
    ctaAction: "classes",
    gradient: "from-[#262B30] via-[#311818] to-[#9A3412]",
  },
  {
    id: 3,
    badge: "لیگ امتیازات و تالار ستارگان",
    title: "کسب امتیاز XP در هر جلسه و ارتقا به سطوح بالاتر",
    subtitle:
      "پاداش حضور منظم، انجام تمرین‌های خانگی و قبولی در آزمون‌های استاندارد جلسات ۲۴ و ۴۸",
    ctaText: "مشاهده تالار ستارگان XP",
    ctaAction: "stars",
    gradient: "from-[#1B1F23] via-[#262B30] to-[#B91C1C]",
  },
];

const DEFAULT_CLASSES: ClassItem[] = [
  { code: "۵۳۱", level: "سطح ۱ – مقدماتی (نونهالان)", days: "زوج • ۱۶:۰۰ تا ۱۷:۳۰", capacity: "۴ نفر باقی‌مانده" },
  { code: "۵۳۲", level: "سطح ۱ – مقدماتی (نوجوانان)", days: "زوج • ۱۷:۳۰ تا ۱۹:۰۰", capacity: "۳ نفر باقی‌مانده" },
  { code: "۵۳۳", level: "سطح ۲ – بنیادی", days: "فرد • ۱۶:۰۰ تا ۱۷:۳۰", capacity: "۵ نفر باقی‌مانده" },
  { code: "۵۳۴", level: "سطح ۲ – بنیادی (منتخب)", days: "فرد • ۱۷:۳۰ تا ۱۹:۰۰", capacity: "۲ نفر باقی‌مانده" },
  { code: "۵۳۵", level: "سطح ۳ – متوسط", days: "زوج • ۱۹:۰۰ تا ۲۰:۳۰", capacity: "تکمیل ظرفیت (رزرو)" },
  { code: "۵۳۶", level: "سطح ۴ و ۵ – پیشرفته و حرفه‌ای", days: "فرد • ۱۹:۰۰ تا ۲۰:۳۰", capacity: "۳ نفر باقی‌مانده" },
];

const DEFAULT_COACHES: CoachItem[] = [
  {
    name: "استاد اتحادی‌نیا",
    role: "سرمربی و مدیر فنی آکادمی (مربی درجه ۱ فدراسیون)",
    specialty: "طراحی تمرینات مهارت فردی، پای‌کار و تاکتیک تیمی",
    initials: "ا",
  },
  {
    name: "مجتبی اتحادی‌نیا",
    role: "مدیر اجرایی و مسئول پایش رشد و آزمون‌های استاندارد",
    specialty: "ارزیابی ۵ سطح مهارتی، بدنسازی پایه و سیستم هوشمند کسری",
    initials: "م",
  },
  {
    name: "کادر مربیان پایه و مینی‌بسکتبال",
    role: "مربیان رسمی آکادمی بسکتبال کسری (تأسیس ۱۳۹۳)",
    specialty: "آموزش اصولی دریبل، پاس، شوت فرم BEEF و بازی‌سازی",
    initials: "ک",
  },
];

const DEFAULT_SETTINGS: SiteSettings = {
  academy_title: "آکادمی بسکتبال کسری",
  established_year: "۱۳۹۳",
  hall_address: "نیشابور، سالن اختصاصی وکیلی ۹۹",
  instagram_handle: "@kasra_basketball",
  telegram_bot: "@kasraclub1_bot",
  mid_banner_title:
    "کارت عضویت دیجیتال، کارنامه ۳۶۰ درجه و تمرینات اختصاصی هر بازیکن",
  mid_banner_subtitle:
    "والدین و ورزشکاران می‌توانند از بخش ورود به پنل، وضعیت جلسات و آزمون‌ها را لحظه‌ای دنبال کنند.",
};

type ModalType =
  | null
  | "register"
  | "classes"
  | "stars"
  | "podcast"
  | "coaches"
  | "verify"
  | "contact";

export default function HomePage() {
  const [banners, setBanners] = useState<BannerSlide[]>(DEFAULT_BANNERS);
  const [classes, setClasses] = useState<ClassItem[]>(DEFAULT_CLASSES);
  const [coaches, setCoaches] = useState<CoachItem[]>(DEFAULT_COACHES);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);

  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [activeModal, setActiveModal] = useState<ModalType>(null);

  // استعلام کارت عضویت
  const [cardCodeInput, setCardCodeInput] = useState("");
  const [verifyResult, setVerifyResult] = useState<{
    found: boolean;
    name?: string;
    code?: string;
    active?: boolean;
  } | null>(null);
  const [verifying, setVerifying] = useState(false);

  // فرم ثبت‌نام سریع
  const [regForm, setRegForm] = useState({
    full_name: "",
    phone: "",
    birth_year: "",
    preferred_code: "۵۳۱",
  });
  const [regDone, setRegDone] = useState(false);

  // بارگذاری تنظیمات و داده‌های پویا از سوپابیس
  useEffect(() => {
    let mounted = true;

    async function loadDynamicSiteData() {
      const [bRes, cRes, coRes, sRes] = await Promise.all([
        supabase
          .from("home_banners")
          .select("id, badge, title, subtitle, cta_text, cta_action, gradient, is_active")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("academy_classes")
          .select("code, level_title, schedule_text, capacity_text, is_active")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("academy_coaches")
          .select("full_name, role_title, specialty, avatar_url, is_active")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        supabase.from("academy_settings").select("*").eq("id", 1).maybeSingle(),
      ]);

      if (!mounted) return;

      if (!bRes.error && bRes.data && bRes.data.length > 0) {
        setBanners(
          bRes.data.map((row, idx) => ({
            id: row.id ?? idx,
            badge: row.badge || "اطلاعیه آکادمی",
            title: row.title || "",
            subtitle: row.subtitle || "",
            ctaText: row.cta_text || "مشاهده جزئیات",
            ctaAction:
              row.cta_action === "classes" || row.cta_action === "stars"
                ? row.cta_action
                : "register",
            gradient:
              row.gradient || "from-[#1E2226] via-[#262B30] to-[#7F1D1D]",
          }))
        );
      }

      if (!cRes.error && cRes.data && cRes.data.length > 0) {
        setClasses(
          cRes.data.map((row) => ({
            code: row.code,
            level: row.level_title,
            days: row.schedule_text || "",
            capacity: row.capacity_text || "",
          }))
        );
      }

      if (!coRes.error && coRes.data && coRes.data.length > 0) {
        setCoaches(
          coRes.data.map((row) => ({
            name: row.full_name,
            role: row.role_title || "",
            specialty: row.specialty || "",
            initials: (row.full_name || "ک").trim().charAt(0),
            avatarUrl: row.avatar_url || null,
          }))
        );
      }

      if (!sRes.error && sRes.data) {
        setSettings({
          academy_title: sRes.data.academy_title || DEFAULT_SETTINGS.academy_title,
          established_year:
            sRes.data.established_year || DEFAULT_SETTINGS.established_year,
          hall_address: sRes.data.hall_address || DEFAULT_SETTINGS.hall_address,
          instagram_handle:
            sRes.data.instagram_handle || DEFAULT_SETTINGS.instagram_handle,
          telegram_bot: sRes.data.telegram_bot || DEFAULT_SETTINGS.telegram_bot,
          mid_banner_title:
            sRes.data.mid_banner_title || DEFAULT_SETTINGS.mid_banner_title,
          mid_banner_subtitle:
            sRes.data.mid_banner_subtitle || DEFAULT_SETTINGS.mid_banner_subtitle,
        });
      }
    }

    loadDynamicSiteData();
    return () => {
      mounted = false;
    };
  }, []);

  // حرکت خودکار اسلایدر بنرها
  useEffect(() => {
    if (isPaused || banners.length <= 1) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % banners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [isPaused, banners.length]);

  async function handleVerifyCard(e: React.FormEvent) {
    e.preventDefault();
    if (!cardCodeInput.trim()) return;
    setVerifying(true);
    setVerifyResult(null);
    const cleaned = cardCodeInput.trim().toUpperCase();
    const { data } = await supabase
      .from("profiles")
      .select("full_name, member_code, is_active")
      .ilike("member_code", cleaned)
      .maybeSingle();

    if (data) {
      setVerifyResult({
        found: true,
        name: data.full_name,
        code: data.member_code,
        active: data.is_active,
      });
    } else {
      setVerifyResult({ found: false });
    }
    setVerifying(false);
  }

  async function handleQuickRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!regForm.full_name.trim() || !regForm.phone.trim()) return;
    await supabase.from("registrations").insert({
      full_name: regForm.full_name.trim(),
      phone: regForm.phone.trim(),
      notes: `سال تولد: ${regForm.birth_year} | کد کلاس: ${regForm.preferred_code}`,
      status: "pending",
    });
    setRegDone(true);
  }

  const safeSlideIndex = activeSlide % banners.length;
  const currentBanner = banners[safeSlideIndex];

  return (
    <div dir="rtl" className="min-h-screen bg-[#F3F4F6] text-[#1F2429] flex flex-col">
      {/* هدر چسبان منطبق با پیراهن آکادمی */}
      <header className="sticky top-0 z-40 bg-[#262B30] text-white border-b-2 border-[#E12626] shadow-md">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-[#E12626] flex items-center justify-center font-black text-lg text-white shadow-inner border border-white/20">
              ۱۰
            </div>
            <div>
              <div className="text-sm sm:text-base font-black tracking-tight">
                {settings.academy_title}
              </div>
              <div className="text-[11px] text-amber-300 font-bold">
                KASRA BASKETBALL ACADEMY • تأسیس {settings.established_year}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRegDone(false);
                setActiveModal("register");
              }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#E12626] hover:bg-red-700 text-white px-3.5 py-2 text-xs font-black transition shadow-sm"
            >
              <UserPlus className="h-4 w-4" />
              <span>ثبت‌نام آنلاین</span>
            </button>

            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#262B30] hover:bg-amber-300 px-3.5 py-2 text-xs font-black transition shadow-sm"
            >
              <LogIn className="h-4 w-4 text-[#E12626]" />
              <span>ورود به پنل</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-5 space-y-6 flex-1">
        {/* اسلایدر بنرهای تبلیغاتی متحرک */}
        <section
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className={`relative overflow-hidden rounded-3xl bg-gradient-to-l ${currentBanner.gradient} text-white p-6 sm:p-9 shadow-lg border border-white/10 transition-all duration-500`}
        >
          <div className="relative z-10 max-w-2xl space-y-3.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E12626] px-3.5 py-1 text-[11px] font-black text-white shadow">
              <Sparkles className="h-3.5 w-3.5 text-amber-200" />
              <span>{currentBanner.badge}</span>
            </span>

            <h1 className="text-xl sm:text-3xl font-black leading-snug">
              {currentBanner.title}
            </h1>

            <p className="text-xs sm:text-sm text-slate-200 leading-6">
              {currentBanner.subtitle}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setRegDone(false);
                  setActiveModal(currentBanner.ctaAction);
                }}
                className="rounded-xl bg-[#E12626] hover:bg-red-700 text-white px-5 py-2.5 text-xs sm:text-sm font-black shadow-md transition"
              >
                {currentBanner.ctaText}
              </button>

              <button
                type="button"
                onClick={() => {
                  setVerifyResult(null);
                  setActiveModal("verify");
                }}
                className="rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white px-4 py-2.5 text-xs font-bold transition"
              >
                استعلام کارت عضویت
              </button>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {banners.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  aria-label={`اسلاید ${idx + 1}`}
                  onClick={() => setActiveSlide(idx)}
                  className={`h-2.5 rounded-full transition-all ${
                    safeSlideIndex === idx
                      ? "w-8 bg-amber-400"
                      : "w-2.5 bg-white/35 hover:bg-white/60"
                  }`}
                />
              ))}
            </div>

            {banners.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="بنر قبلی"
                  onClick={() =>
                    setActiveSlide(
                      (prev) => (prev - 1 + banners.length) % banners.length
                    )
                  }
                  className="rounded-xl bg-white/10 hover:bg-white/20 p-2 text-white transition"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="بنر بعدی"
                  onClick={() =>
                    setActiveSlide((prev) => (prev + 1) % banners.length)
                  }
                  className="rounded-xl bg-white/10 hover:bg-white/20 p-2 text-white transition"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* ردیف ۶ کلید دسترسی عمومی */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-black text-[#262B30] px-1">
            دسترسی سریع عمومی
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <button
              type="button"
              onClick={() => {
                setRegDone(false);
                setActiveModal("register");
              }}
              className="group rounded-2xl bg-white p-4 text-right border border-slate-200 hover:border-[#E12626] shadow-sm hover:shadow transition space-y-2"
            >
              <div className="h-10 w-10 rounded-xl bg-red-50 text-[#E12626] group-hover:bg-[#E12626] group-hover:text-white flex items-center justify-center transition">
                <UserPlus className="h-5 w-5" />
              </div>
              <div className="text-xs font-black text-[#262B30]">ثبت‌نام ترم</div>
              <div className="text-[11px] text-slate-500">تعیین سطح رایگان</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal("classes")}
              className="group rounded-2xl bg-white p-4 text-right border border-slate-200 hover:border-[#E12626] shadow-sm hover:shadow transition space-y-2"
            >
              <div className="h-10 w-10 rounded-xl bg-slate-100 text-[#262B30] group-hover:bg-[#262B30] group-hover:text-amber-300 flex items-center justify-center transition">
                <CalendarDays className="h-5 w-5" />
              </div>
              <div className="text-xs font-black text-[#262B30]">کلاس‌ها و ظرفیت</div>
              <div className="text-[11px] text-slate-500">کد ۵۳۱ تا ۵۳۶</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal("stars")}
              className="group rounded-2xl bg-white p-4 text-right border border-slate-200 hover:border-amber-500 shadow-sm hover:shadow transition space-y-2"
            >
              <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-600 group-hover:bg-amber-500 group-hover:text-white flex items-center justify-center transition">
                <Trophy className="h-5 w-5" />
              </div>
              <div className="text-xs font-black text-[#262B30]">تالار ستارگان</div>
              <div className="text-[11px] text-slate-500">برترین‌های XP</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal("podcast")}
              className="group rounded-2xl bg-white p-4 text-right border border-slate-200 hover:border-[#D95F26] shadow-sm hover:shadow transition space-y-2"
            >
              <div className="h-10 w-10 rounded-xl bg-orange-50 text-[#D95F26] group-hover:bg-[#D95F26] group-hover:text-white flex items-center justify-center transition">
                <Headphones className="h-5 w-5" />
              </div>
              <div className="text-xs font-black text-[#262B30]">پادکست و منابع</div>
              <div className="text-[11px] text-slate-500">آموزش عمومی</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal("coaches")}
              className="group rounded-2xl bg-white p-4 text-right border border-slate-200 hover:border-[#262B30] shadow-sm hover:shadow transition space-y-2"
            >
              <div className="h-10 w-10 rounded-xl bg-slate-100 text-[#262B30] group-hover:bg-[#262B30] group-hover:text-white flex items-center justify-center transition">
                <Users className="h-5 w-5" />
              </div>
              <div className="text-xs font-black text-[#262B30]">کادر فنی و سالن</div>
              <div className="text-[11px] text-slate-500">معرفی مربیان</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setVerifyResult(null);
                setActiveModal("verify");
              }}
              className="group rounded-2xl bg-white p-4 text-right border border-slate-200 hover:border-emerald-600 shadow-sm hover:shadow transition space-y-2"
            >
              <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white flex items-center justify-center transition">
                <IdCard className="h-5 w-5" />
              </div>
              <div className="text-xs font-black text-[#262B30]">استعلام کارت</div>
              <div className="text-[11px] text-slate-500">بررسی اعتبار عضویت</div>
            </button>
          </div>
        </section>

        {/* بنر تبلیغاتی میانی سامانه */}
        <section className="rounded-3xl bg-[#262B30] text-white p-5 sm:p-6 border-r-4 border-[#E12626] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="space-y-1">
            <span className="text-[11px] font-black text-amber-300">
              پلتفرم هوشمند {settings.academy_title} • {settings.hall_address}
            </span>
            <h3 className="text-base sm:text-lg font-black">
              {settings.mid_banner_title}
            </h3>
            <p className="text-xs text-slate-300">
              {settings.mid_banner_subtitle}
            </p>
          </div>
          <Link
            href="/login"
            className="shrink-0 rounded-xl bg-[#E12626] hover:bg-red-700 text-white px-5 py-2.5 text-xs font-black text-center transition"
          >
            ورود به پروفایل ورزشکار / والدین
          </Link>
        </section>

        {/* بخش کادر فنی با آواتار */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-black text-[#262B30]">
              کادر فنی و مربیان {settings.academy_title}
            </h2>
            <span className="text-[11px] font-bold text-slate-500">
              {settings.hall_address}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {coaches.map((c) => (
              <div
                key={c.name}
                className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm flex items-start gap-3.5"
              >
                {c.avatarUrl ? (
                  <img
                    src={c.avatarUrl}
                    alt={c.name}
                    className="h-12 w-12 rounded-2xl object-cover shrink-0 shadow border border-slate-200"
                  />
                ) : (
                  <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#262B30] to-[#E12626] text-white flex items-center justify-center text-lg font-black shrink-0 shadow">
                    {c.initials}
                  </div>
                )}
                <div className="space-y-1">
                  <div className="text-xs font-black text-[#262B30]">{c.name}</div>
                  <div className="text-[11px] font-bold text-[#E12626]">{c.role}</div>
                  <p className="text-[11px] text-slate-600 leading-5">{c.specialty}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* فوتر زیبا با کلیدهای کاربردی */}
      <footer className="bg-[#262B30] text-slate-200 border-t-4 border-[#E12626] mt-8">
        <div className="mx-auto max-w-6xl px-4 py-7 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => {
                setVerifyResult(null);
                setActiveModal("verify");
              }}
              className="rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 p-3.5 text-right flex items-center gap-3 transition"
            >
              <ShieldCheck className="h-5 w-5 text-amber-300 shrink-0" />
              <div>
                <div className="text-xs font-black text-white">استعلام سریع اعتبار کارت</div>
                <div className="text-[11px] text-slate-400">بررسی عضویت فعال بازیکنان</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal("contact")}
              className="rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 p-3.5 text-right flex items-center gap-3 transition"
            >
              <MessageSquare className="h-5 w-5 text-[#E12626] shrink-0" />
              <div>
                <div className="text-xs font-black text-white">ارسال پیام به مدیریت</div>
                <div className="text-[11px] text-slate-400">انتقادات، پیشنهادات و هماهنگی</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setRegDone(false);
                setActiveModal("register");
              }}
              className="rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 p-3.5 text-right flex items-center gap-3 transition"
            >
              <Phone className="h-5 w-5 text-emerald-400 shrink-0" />
              <div>
                <div className="text-xs font-black text-white">درخواست مشاوره رایگان</div>
                <div className="text-[11px] text-slate-400">راهنمایی انتخاب رده سنی و کلاس</div>
              </div>
            </button>
          </div>

          <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#E12626]" />
              <span>{settings.hall_address} • {settings.academy_title}</span>
            </div>
            <div>
              اینستاگرام: {settings.instagram_handle} • تلگرام: {settings.telegram_bot}
            </div>
          </div>
        </div>
      </footer>

      {/* پنجره بازشونده اختصاصی برای هر کلید دسترسی عمومی */}
      {activeModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-[#262B30]">
                {activeModal === "register" && "ثبت‌نام ترم زمستان و تعیین سطح"}
                {activeModal === "classes" && "برنامه کلاس‌ها و ظرفیت ترم زمستان"}
                {activeModal === "stars" && "تالار ستارگان و برترین‌های XP"}
                {activeModal === "podcast" && "پادکست‌ها و منابع آموزشی عمومی"}
                {activeModal === "coaches" && "معرفی کادر فنی و سالن تمرین"}
                {activeModal === "verify" && "استعلام اعتبار کارت عضویت دیجیتال"}
                {activeModal === "contact" && "ارتباط مستقیم با مدیریت آکادمی"}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="rounded-xl bg-slate-100 hover:bg-slate-200 p-1.5 text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activeModal === "register" &&
              (regDone ? (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-center space-y-2">
                  <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
                  <div className="text-xs font-black text-emerald-900">
                    درخواست ثبت‌نام شما ثبت شد
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    همکاران آکادمی کسری جهت هماهنگی جلسه تعیین سطح با شما تماس خواهند گرفت.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleQuickRegister} className="space-y-3">
                  <input
                    type="text"
                    required
                    placeholder="نام و نام خانوادگی ورزشکار *"
                    value={regForm.full_name}
                    onChange={(e) =>
                      setRegForm((f) => ({ ...f, full_name: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="شماره تماس والدین یا ورزشکار *"
                    value={regForm.phone}
                    onChange={(e) =>
                      setRegForm((f) => ({ ...f, phone: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      placeholder="سال تولد (مثلاً ۱۳۸۹)"
                      value={regForm.birth_year}
                      onChange={(e) =>
                        setRegForm((f) => ({ ...f, birth_year: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs"
                    />
                    <select
                      value={regForm.preferred_code}
                      onChange={(e) =>
                        setRegForm((f) => ({
                          ...f,
                          preferred_code: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold"
                    >
                      {classes.map((cls) => (
                        <option key={cls.code} value={cls.code}>
                          کد {cls.code} – {cls.level}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#E12626] hover:bg-red-700 text-white py-2.5 text-xs font-black"
                  >
                    ثبت درخواست و رزرو تعیین سطح
                  </button>
                </form>
              ))}

            {activeModal === "classes" && (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {classes.map((cls) => (
                  <div
                    key={cls.code}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-black text-[#262B30]">
                        کد {cls.code} • {cls.level}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {cls.days}
                      </div>
                    </div>
                    <span className="rounded-lg bg-amber-100 text-amber-900 px-2.5 py-1 text-[10px] font-bold">
                      {cls.capacity}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {activeModal === "stars" && (
              <div className="space-y-2 text-xs text-slate-700">
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-center gap-2 font-bold text-amber-950">
                  <Award className="h-5 w-5 text-amber-600 shrink-0" />
                  <span>
                    رتبه‌بندی بر اساس حضور منظم، تمرین خانگی و نمرات آزمون استاندارد به‌روزرسانی می‌شود.
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-5">
                  ورزشکاران با رسیدن به امتیازهای ۱۲۰، ۳۰۰ و ۶۰۰ XP نشان‌های ارتقای سطح دریافت می‌کنند.
                </p>
              </div>
            )}

            {activeModal === "podcast" && (
              <div className="space-y-2.5 text-xs">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="font-black text-[#262B30]">
                    اپیزود ۱: تغذیه و ریکاوری قبل و بعد از تمرین
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    نکات کاربردی برای بازیکنان رده‌های پایه و نوجوانان
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div className="font-black text-[#262B30]">
                    اپیزود ۲: اصول فرم شوت BEEF و تمرکز ذهنی
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1">
                    راهنمای مرور نکات کلیدی سطح ۱ و ۲
                  </p>
                </div>
              </div>
            )}

            {activeModal === "coaches" && (
              <div className="space-y-2.5">
                {coaches.map((c) => (
                  <div
                    key={c.name}
                    className="rounded-xl bg-slate-50 border border-slate-200 p-3"
                  >
                    <div className="text-xs font-black text-[#262B30]">{c.name}</div>
                    <div className="text-[11px] font-bold text-[#E12626]">
                      {c.role}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-1">
                      {c.specialty}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeModal === "verify" && (
              <form onSubmit={handleVerifyCard} className="space-y-3">
                <input
                  type="text"
                  required
                  placeholder="کد عضویت روی کارت (مثلاً KSR-1024)"
                  value={cardCodeInput}
                  onChange={(e) => setCardCodeInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs uppercase"
                />
                <button
                  type="submit"
                  disabled={verifying}
                  className="w-full rounded-xl bg-[#262B30] hover:bg-[#E12626] text-white py-2.5 text-xs font-black transition"
                >
                  {verifying ? "در حال بررسی..." : "استعلام وضعیت عضویت"}
                </button>
                {verifyResult && (
                  <div
                    className={`rounded-xl p-3 text-xs font-bold border ${
                      verifyResult.found
                        ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                        : "bg-rose-50 text-rose-900 border-rose-200"
                    }`}
                  >
                    {verifyResult.found
                      ? `کارت معتبر است • ورزشکار: ${verifyResult.name} (${verifyResult.code})`
                      : "کارت با این شماره عضویت در سیستم یافت نشد."}
                  </div>
                )}
              </form>
            )}

            {activeModal === "contact" && (
              <div className="space-y-2 text-xs text-slate-700 leading-6">
                <p>
                  برای ارتباط مستقیم با مدیریت آکادمی بسکتبال کسری می‌توانید از طریق ربات تلگرام{" "}
                  <strong className="text-[#E12626]">{settings.telegram_bot}</strong> یا اینستاگرام{" "}
                  <strong className="text-[#262B30]">{settings.instagram_handle}</strong> پیام ارسال کنید.
                </p>
                <p className="text-[11px] text-slate-500">
                  آدرس سالن: {settings.hall_address}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
