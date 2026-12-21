"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { resolveMediaUrl } from "@/lib/media";
import {
  UserPlus,
  CalendarDays,
  Trophy,
  Headphones,
  MessageSquare,
  IdCard,
  ChevronLeft,
  ChevronRight,
  LogIn,
  MapPin,
  Phone,
  Sparkles,
  CheckCircle2,
  X,
  Award,
  Megaphone,
  Lock,
  ExternalLink,
  BookOpen,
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

interface PromoBannerCard {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string;
  link_url: string | null;
}

interface PublicActiveClassRow {
  class_id: string;
  class_code: string;
  class_title: string;
  level_id: number | null;
  schedule_days: string | null;
  schedule_time: string | null;
  location: string | null;
  capacity: number | null;
  term_title: string | null;
  enrolled_count: number | null;
  remaining_capacity: number | null;
}

interface ClassItem {
  code: string;
  level: string;
  days: string;
  capacity: string;
  remaining: number;
  enrolled: number;
  totalCapacity: number;
  termTitle?: string;
}

interface CoachItem {
  name: string;
  role: string;
  specialty: string;
  initials: string;
  avatarUrl?: string | null;
}

interface TopXpAthlete {
  athlete_id: string;
  full_name: string;
  avatar_url: string | null;
  total_xp: number;
}

interface PublicPodcast {
  id: string;
  title: string;
  category: string;
  description: string | null;
  audio_url: string;
  duration_label: string | null;
}

interface PublicResource {
  id: string;
  title: string;
  category: string;
  summary: string | null;
  content_url: string | null;
}

interface SiteSettings {
  academy_title: string;
  established_year: string;
  hall_address: string;
  instagram_handle: string;
  telegram_bot: string;
  contact_phone: string;
  telegram_url: string;
  instagram_url: string;
  mid_banner_title: string;
  mid_banner_subtitle: string;
  logo_url: string | null;
  hero_bg_url: string | null;
  promo_banner_url: string | null;
  announcement_enabled: boolean;
  announcement_text: string;
  hero_badge: string;
  hero_title: string;
  hero_subtitle: string;
  hero_cta_text: string;
  hero_cta_link: string;
  show_promo_banner: boolean;
  registration_open: boolean;
}

const DEFAULT_BANNERS: BannerSlide[] = [
  {
    id: 1,
    badge: "ترم زمستان ۱۴۰۵ • شروع ۱ دی تا ۲۷ اسفند",
    title: "ثبت‌نام ترم زمستان و استعدادیابی نیشابور",
    subtitle:
      "۲۴ جلسه آموزش استاندارد در ۴ سطح مهارتی زیر نظر کادر فنی رسمی آکادمی بسکتبال کسری",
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
      "پاداش حضور منظم، انجام تمرین‌های خانگی و قبولی در آزمون‌های استاندارد",
    ctaText: "مشاهده تالار ستارگان XP",
    ctaAction: "stars",
    gradient: "from-[#1B1F23] via-[#262B30] to-[#B91C1C]",
  },
];

const DEFAULT_COACHES: CoachItem[] = [
  {
    name: "مجتبی اتحادی‌نیا",
    role: "سرمربی و مدیر فنی آکادمی (مربی درجه ۱ فدراسیون)",
    specialty: "طراحی تمرینات مهارت فردی",
    initials: "ا",
  },
  {
    name: "علی اسداللهی",
    role: "مدیر اجرایی و مسئول پایش رشد و آزمون‌های استاندارد",
    specialty: "ارزیابی ۵ سطح مهارتی، بدنسازی پایه",
    initials: "ا",
  },
  {
    name: "سید مهدی حسینی",
    role: "تمرین دهنده سطوح پایه",
    specialty: "آموزش اصولی دریبل، پاس، شوت فرم",
    initials: "ح",
  },
];

const DEFAULT_SETTINGS: SiteSettings = {
  academy_title: "آکادمی بسکتبال کسری",
  established_year: "۱۳۹۳",
  hall_address: "نیشابور، سالن وکیلی ۹۹",
  instagram_handle: "@kasra_basketball",
  telegram_bot: "@kasraclub1_bot",
  contact_phone: "09150100935",
  telegram_url: "",
  instagram_url: "",
  mid_banner_title:
    "کارت عضویت دیجیتال، کارنامه ۳۶۰ درجه و تمرینات اختصاصی هر بازیکن",
  mid_banner_subtitle:
    "وضعیت جلسات، تمرین‌های خانگی و آزمون‌ها در کارنامه هوشمند هر ورزشکار ثبت و پایش می‌شود.",
  logo_url: null,
  hero_bg_url: null,
  promo_banner_url: null,
  announcement_enabled: false,
  announcement_text: "",
  hero_badge: "",
  hero_title: "",
  hero_subtitle: "",
  hero_cta_text: "",
  hero_cta_link: "/register",
  show_promo_banner: true,
  registration_open: true,
};

type ModalType =
  | null
  | "register"
  | "classes"
  | "stars"
  | "podcast"
  | "contact"
  | "verify";

function safeInitial(value?: string | null, fallback = "ک"): string {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed.charAt(0) : fallback;
}

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .trim();
}

function numericCodeValue(code: string): number {
  const num = parseInt(normalizeDigits(code).replace(/\D/g, ""), 10);
  return Number.isNaN(num) ? Number.MAX_SAFE_INTEGER : num;
}

function isDirectAudioUrl(url: string): boolean {
  return (
    /\.(mp3|m4a|wav|ogg|aac)(\?.*)?$/i.test(url) ||
    url.includes("/storage/v1/object/public/podcasts/")
  );
}

export default function HomePage() {
  const [banners, setBanners] = useState<BannerSlide[]>(DEFAULT_BANNERS);
  const [promoCards, setPromoCards] = useState<PromoBannerCard[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [classesError, setClassesError] = useState(false);
  const [activeTermTitle, setActiveTermTitle] = useState<string>("ترم جاری");
  const [coaches, setCoaches] = useState<CoachItem[]>(DEFAULT_COACHES);
  const [topXp, setTopXp] = useState<TopXpAthlete[]>([]);
  const [podcasts, setPodcasts] = useState<PublicPodcast[]>([]);
  const [resources, setResources] = useState<PublicResource[]>([]);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);

  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [activeModal, setActiveModal] = useState<ModalType>(null);

  const [cardCodeInput, setCardCodeInput] = useState("");
  const [verifyResult, setVerifyResult] = useState<{
    found: boolean;
    name?: string;
    code?: string;
    active?: boolean;
  } | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [regForm, setRegForm] = useState({
    full_name: "",
    phone: "",
    birth_year: "",
    preferred_code: "",
  });
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regDone, setRegDone] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function loadDynamicSiteData() {
      try {
        const [
          bRes,
          cRes,
          coRes,
          acadRes,
          siteRes,
          xpRes,
          podRes,
          resRes,
          promoRes,
        ] = await Promise.all([
          supabase
            .from("home_banners")
            .select(
              "id, badge, title, subtitle, cta_text, cta_action, gradient, is_active"
            )
            .eq("is_active", true)
            .order("sort_order", { ascending: true }),
          supabase
            .from("public_active_classes_view")
            .select(
              "class_id, class_code, class_title, level_id, schedule_days, schedule_time, location, capacity, term_title, enrolled_count, remaining_capacity"
            ),
          supabase
            .from("academy_coaches")
            .select("full_name, role_title, specialty, avatar_url, is_active")
            .eq("is_active", true)
            .order("sort_order", { ascending: true }),
          supabase.from("academy_settings").select("*").eq("id", 1).maybeSingle(),
          supabase.from("site_settings").select("*").eq("id", 1).maybeSingle(),
          supabase
            .from("top_xp_athletes_view")
            .select("athlete_id, full_name, avatar_url, total_xp")
            .limit(10),
          supabase
            .from("educational_podcasts")
            .select(
              "id, title, category, description, audio_url, duration_label"
            )
            .eq("is_active", true)
            .order("created_at", { ascending: false })
            .limit(12),
          supabase
            .from("resources")
            .select("id, title, category, summary, content_url")
            .eq("is_active", true)
            .order("created_at", { ascending: false })
            .limit(12),
          supabase
            .from("banners")
            .select("id, title, subtitle, image_url, link_url")
            .eq("is_active", true)
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: false })
            .limit(4),
        ]);

        if (!mounted) return;

        if (!bRes.error && Array.isArray(bRes.data) && bRes.data.length > 0) {
          setBanners(
            bRes.data.map((row, idx) => ({
              id: row?.id ?? idx,
              badge: row?.badge || "اطلاعیه آکادمی",
              title: row?.title || "آکادمی بسکتبال کسری",
              subtitle: row?.subtitle || "",
              ctaText: row?.cta_text || "مشاهده جزئیات",
              ctaAction:
                row?.cta_action === "classes" || row?.cta_action === "stars"
                  ? row.cta_action
                  : "register",
              gradient:
                row?.gradient || "from-[#1E2226] via-[#262B30] to-[#7F1D1D]",
            }))
          );
        }

        if (!cRes.error && Array.isArray(cRes.data)) {
          const liveClasses: ClassItem[] = (cRes.data as PublicActiveClassRow[])
            .filter((row) => row?.class_code || row?.class_title)
            .map((row) => {
              const enrolled = Number(row.enrolled_count ?? 0);
              const totalCap = Number(row.capacity ?? 0);
              const remaining = Math.max(
                0,
                Number(row.remaining_capacity ?? totalCap - enrolled)
              );
              const scheduleParts = [row.schedule_days, row.schedule_time]
                .map((v) => (v ?? "").trim())
                .filter(Boolean);
              const locationPart = (row.location ?? "").trim();
              const daysText =
                scheduleParts.length > 0
                  ? scheduleParts.join(" • ") +
                    (locationPart ? ` • ${locationPart}` : "")
                  : locationPart || "زمان‌بندی به‌زودی";

              const capacityText =
                totalCap > 0
                  ? remaining > 0
                    ? `${remaining.toLocaleString("fa-IR")} نفر باقی‌مانده از ${totalCap.toLocaleString("fa-IR")}`
                    : "تکمیل ظرفیت (رزرو)"
                  : "در انتظار اعلام ظرفیت";

              return {
                code: String(row.class_code ?? ""),
                level: String(row.class_title ?? ""),
                days: daysText,
                capacity: capacityText,
                remaining,
                enrolled,
                totalCapacity: totalCap,
                termTitle: row.term_title || undefined,
              };
            })
            .sort((a, b) => numericCodeValue(a.code) - numericCodeValue(b.code));

          setClasses(liveClasses);
          setClassesError(false);

          const detectedTerm = liveClasses.find((c) => c.termTitle)?.termTitle;
          if (detectedTerm) {
            setActiveTermTitle(detectedTerm);
          }

          if (liveClasses.length > 0) {
            setRegForm((f) => ({
              ...f,
              preferred_code: liveClasses.some((c) => c.code === f.preferred_code)
                ? f.preferred_code
                : liveClasses[0].code,
            }));
          }
        } else {
          setClassesError(true);
        }
        setClassesLoading(false);

        if (!coRes.error && Array.isArray(coRes.data) && coRes.data.length > 0) {
          const validCoaches = coRes.data.filter((row) =>
            Boolean(row?.full_name)
          );
          if (validCoaches.length > 0) {
            setCoaches(
              validCoaches.map((row) => ({
                name: String(row.full_name),
                role: String(row?.role_title ?? ""),
                specialty: String(row?.specialty ?? ""),
                initials: safeInitial(row.full_name, "ک"),
                avatarUrl: row?.avatar_url || null,
              }))
            );
          }
        }

        if (!xpRes.error && Array.isArray(xpRes.data)) {
          setTopXp(xpRes.data as TopXpAthlete[]);
        }
        if (!podRes.error && Array.isArray(podRes.data)) {
          setPodcasts(podRes.data as PublicPodcast[]);
        }
        if (!resRes.error && Array.isArray(resRes.data)) {
          setResources(resRes.data as PublicResource[]);
        }
        if (!promoRes.error && Array.isArray(promoRes.data)) {
          setPromoCards(promoRes.data as PromoBannerCard[]);
        }

        const acad = !acadRes.error ? acadRes.data : null;
        const site = !siteRes.error ? siteRes.data : null;

        if (acad || site) {
          setSettings({
            academy_title:
              site?.hero_title ||
              acad?.academy_title ||
              DEFAULT_SETTINGS.academy_title,
            established_year:
              acad?.established_year || DEFAULT_SETTINGS.established_year,
            hall_address:
              site?.gym_address ||
              acad?.hall_address ||
              DEFAULT_SETTINGS.hall_address,
            instagram_handle:
              acad?.instagram_handle || DEFAULT_SETTINGS.instagram_handle,
            telegram_bot: acad?.telegram_bot || DEFAULT_SETTINGS.telegram_bot,
            contact_phone:
              (site?.contact_phone && String(site.contact_phone).trim()) ||
              DEFAULT_SETTINGS.contact_phone,
            telegram_url: site?.telegram_url || "",
            instagram_url: site?.instagram_url || "",
            mid_banner_title:
              acad?.mid_banner_title || DEFAULT_SETTINGS.mid_banner_title,
            mid_banner_subtitle:
              acad?.mid_banner_subtitle || DEFAULT_SETTINGS.mid_banner_subtitle,
            logo_url: site?.logo_url || null,
            hero_bg_url: site?.hero_bg_url || null,
            promo_banner_url: site?.promo_banner_url || null,
            announcement_enabled: Boolean(site?.announcement_enabled),
            announcement_text: site?.announcement_text || "",
            hero_badge: site?.hero_badge || "",
            hero_title: site?.hero_title || "",
            hero_subtitle: site?.hero_subtitle || "",
            hero_cta_text: site?.hero_cta_text || "",
            hero_cta_link: site?.hero_cta_link || "/register",
            show_promo_banner:
              site?.show_promo_banner !== undefined
                ? Boolean(site.show_promo_banner)
                : true,
            registration_open:
              site?.registration_open !== undefined
                ? Boolean(site.registration_open)
                : true,
          });
        }
      } catch {
        if (mounted) {
          setClassesError(true);
          setClassesLoading(false);
        }
      }
    }

    loadDynamicSiteData();
    return () => {
      mounted = false;
    };
  }, []);

  const activeBanners = banners.length > 0 ? banners : DEFAULT_BANNERS;

  useEffect(() => {
    if (isPaused || activeBanners.length <= 1) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % activeBanners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [isPaused, activeBanners.length]);

  function handleCtaTrigger(action: "register" | "classes" | "stars") {
    if (action === "register") {
      if (!settings.registration_open) {
        setActiveModal("contact");
        return;
      }
      setRegDone(false);
      setRegError(null);
    }
    setActiveModal(action);
  }

  async function handleVerifyCard(e: React.FormEvent) {
    e.preventDefault();
    if (!cardCodeInput.trim()) return;
    setVerifying(true);
    setVerifyResult(null);
    const cleaned = normalizeDigits(cardCodeInput).toUpperCase();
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
    setRegSubmitting(true);
    setRegError(null);

    const cleanPhone = normalizeDigits(regForm.phone).replace(/\s+/g, "");
    const cleanBirthYear = normalizeDigits(regForm.birth_year);
    const parsedYear = Number(cleanBirthYear);
    const estimatedAge =
      Number.isInteger(parsedYear) && parsedYear >= 1370 && parsedYear <= 1402
        ? Math.max(4, Math.min(40, 1405 - parsedYear))
        : null;

    const chosenClass = regForm.preferred_code || "تعیین سطح";

    const { error } = await supabase.from("placement_requests").insert({
      applicant_name: regForm.full_name.trim(),
      parent_phone: cleanPhone,
      age: estimatedAge,
      experience_summary: `ترم: ${activeTermTitle} | سال تولد: ${
        cleanBirthYear || "ثبت نشده"
      } | کد کلاس درخواستی: ${chosenClass}`,
      status: "new",
    });

    setRegSubmitting(false);

    if (error) {
      setRegError("خطا در ثبت درخواست. لطفاً مجدداً تلاش کنید.");
      return;
    }

    setRegDone(true);
    setRegForm({
      full_name: "",
      phone: "",
      birth_year: "",
      preferred_code: classes[0]?.code || "",
    });
  }

  const safeSlideIndex = activeSlide % activeBanners.length;
  const currentBanner = activeBanners[safeSlideIndex] ?? DEFAULT_BANNERS[0];

  const displayBadge =
    safeSlideIndex === 0 && settings.hero_badge
      ? settings.hero_badge
      : currentBanner.badge;
  const displayTitle =
    safeSlideIndex === 0 && settings.hero_title
      ? settings.hero_title
      : currentBanner.title;
  const displaySubtitle =
    safeSlideIndex === 0 && settings.hero_subtitle
      ? settings.hero_subtitle
      : currentBanner.subtitle;
  const displayCtaText =
    !settings.registration_open && currentBanner.ctaAction === "register"
      ? "ثبت‌نام موقتاً بسته است • تماس با مدیریت"
      : safeSlideIndex === 0 && settings.hero_cta_text
      ? settings.hero_cta_text
      : currentBanner.ctaText;

  const classesSubtitle =
    classes.length > 0
      ? `کد ${classes[0].code} تا ${classes[classes.length - 1].code}`
      : classesLoading
      ? "در حال دریافت..."
      : "برنامه و ظرفیت زنده";

  const logoSrc = resolveMediaUrl(settings.logo_url);
  const heroBgSrc = resolveMediaUrl(settings.hero_bg_url);
  const promoBgSrc = resolveMediaUrl(settings.promo_banner_url);

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#F3F4F6] text-[#1F2429] flex flex-col"
    >
      {settings.announcement_enabled && settings.announcement_text.trim() && (
        <div className="bg-amber-400 text-slate-950 px-4 py-2 text-center text-xs font-black flex items-center justify-center gap-2 shadow-sm">
          <Megaphone className="h-4 w-4 shrink-0 text-rose-900" />
          <span>{settings.announcement_text}</span>
        </div>
      )}

      <header className="sticky top-0 z-40 bg-[#262B30] text-white border-b-2 border-[#E12626] shadow-md">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {logoSrc ? (
              <img
                src={logoSrc}
                alt={settings.academy_title}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
                className="h-11 w-11 rounded-2xl object-contain bg-white/10 p-1 border border-white/20 shadow-inner shrink-0"
              />
            ) : (
              <div className="h-11 w-11 rounded-2xl bg-[#E12626] flex items-center justify-center font-black text-lg text-white shadow-inner border border-white/20 shrink-0">
                ۱۰
              </div>
            )}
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
            {settings.registration_open ? (
              <button
                type="button"
                onClick={() => handleCtaTrigger("register")}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#E12626] hover:bg-red-700 text-white px-3.5 py-2 text-xs font-black transition shadow-sm"
              >
                <UserPlus className="h-4 w-4" />
                <span>ثبت‌نام آنلاین</span>
              </button>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-white/10 text-amber-200 px-3 py-2 text-xs font-bold border border-white/15">
                <Lock className="h-3.5 w-3.5" />
                <span>ثبت‌نام بسته</span>
              </span>
            )}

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
        <section
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className={`relative overflow-hidden rounded-3xl bg-gradient-to-l ${currentBanner.gradient} text-white p-6 sm:p-9 shadow-lg border border-white/10 transition-all duration-500`}
        >
          {heroBgSrc && (
            <>
              <img
                src={heroBgSrc}
                alt={displayTitle}
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
                className="absolute inset-0 h-full w-full object-cover z-0"
              />
              <div className="absolute inset-0 bg-gradient-to-l from-slate-950/85 via-slate-950/65 to-rose-950/55 z-0" />
            </>
          )}

          <div className="relative z-10 max-w-2xl space-y-3.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E12626] px-3.5 py-1 text-[11px] font-black text-white shadow">
              <Sparkles className="h-3.5 w-3.5 text-amber-200" />
              <span>{displayBadge}</span>
            </span>

            <h1 className="text-xl sm:text-3xl font-black leading-snug">
              {displayTitle}
            </h1>

            <p className="text-xs sm:text-sm text-slate-200 leading-6">
              {displaySubtitle}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              {safeSlideIndex === 0 &&
              settings.hero_cta_link &&
              settings.hero_cta_link !== "/register" &&
              settings.registration_open ? (
                <a
                  href={settings.hero_cta_link}
                  target={
                    settings.hero_cta_link.startsWith("http")
                      ? "_blank"
                      : undefined
                  }
                  rel={
                    settings.hero_cta_link.startsWith("http")
                      ? "noopener noreferrer"
                      : undefined
                  }
                  className="rounded-xl bg-[#E12626] hover:bg-red-700 text-white px-5 py-2.5 text-xs sm:text-sm font-black shadow-md transition inline-block"
                >
                  {displayCtaText}
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => handleCtaTrigger(currentBanner.ctaAction)}
                  className="rounded-xl bg-[#E12626] hover:bg-red-700 text-white px-5 py-2.5 text-xs sm:text-sm font-black shadow-md transition"
                >
                  {displayCtaText}
                </button>
              )}
            </div>
          </div>

          <div className="relative z-10 mt-6 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {activeBanners.map((slide, idx) => (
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

            {activeBanners.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="بنر قبلی"
                  onClick={() =>
                    setActiveSlide(
                      (prev) =>
                        (prev - 1 + activeBanners.length) % activeBanners.length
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
                    setActiveSlide((prev) => (prev + 1) % activeBanners.length)
                  }
                  className="rounded-xl bg-white/10 hover:bg-white/20 p-2 text-white transition"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="space-y-2.5">
          <h2 className="text-sm font-black text-[#262B30] px-1">
            دسترسی سریع عمومی
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <button
              type="button"
              onClick={() => handleCtaTrigger("register")}
              className="group rounded-2xl bg-white p-4 text-right border border-slate-200 hover:border-[#E12626] shadow-sm hover:shadow transition space-y-2"
            >
              <div className="h-10 w-10 rounded-xl bg-red-50 text-[#E12626] group-hover:bg-[#E12626] group-hover:text-white flex items-center justify-center transition">
                <UserPlus className="h-5 w-5" />
              </div>
              <div className="text-xs font-black text-[#262B30]">
                {settings.registration_open ? "ثبت‌نام ترم" : "ثبت‌نام بسته"}
              </div>
              <div className="text-[11px] text-slate-500">
                {settings.registration_open
                  ? "تعیین سطح رایگان"
                  : "تماس با مدیریت"}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal("classes")}
              className="group rounded-2xl bg-white p-4 text-right border border-slate-200 hover:border-[#E12626] shadow-sm hover:shadow transition space-y-2"
            >
              <div className="h-10 w-10 rounded-xl bg-slate-100 text-[#262B30] group-hover:bg-[#262B30] group-hover:text-amber-300 flex items-center justify-center transition">
                <CalendarDays className="h-5 w-5" />
              </div>
              <div className="text-xs font-black text-[#262B30]">
                کلاس‌ها و ظرفیت
              </div>
              <div className="text-[11px] text-slate-500">{classesSubtitle}</div>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal("stars")}
              className="group rounded-2xl bg-white p-4 text-right border border-slate-200 hover:border-amber-500 shadow-sm hover:shadow transition space-y-2"
            >
              <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-600 group-hover:bg-amber-500 group-hover:text-white flex items-center justify-center transition">
                <Trophy className="h-5 w-5" />
              </div>
              <div className="text-xs font-black text-[#262B30]">
                تالار ستارگان
              </div>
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
              <div className="text-xs font-black text-[#262B30]">
                پادکست و منابع
              </div>
              <div className="text-[11px] text-slate-500">
                {podcasts.length + resources.length > 0
                  ? `${podcasts.length + resources.length} محتوای فعال`
                  : "آموزش عمومی"}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal("contact")}
              className="group rounded-2xl bg-white p-4 text-right border border-slate-200 hover:border-[#262B30] shadow-sm hover:shadow transition space-y-2"
            >
              <div className="h-10 w-10 rounded-xl bg-slate-100 text-[#262B30] group-hover:bg-[#262B30] group-hover:text-white flex items-center justify-center transition">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div className="text-xs font-black text-[#262B30]">
                ارتباط با آکادمی
              </div>
              <div className="text-[11px] text-slate-500">پشتیبانی و مشاوره</div>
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
              <div className="text-xs font-black text-[#262B30]">
                استعلام کارت
              </div>
              <div className="text-[11px] text-slate-500">
                بررسی اعتبار عضویت
              </div>
            </button>
          </div>
        </section>

        {promoCards.length > 0 && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {promoCards.map((card) => {
              const cardImg = resolveMediaUrl(card.image_url);
              const inner = (
                <div className="overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow transition flex flex-col">
                  {cardImg && (
                    <img
                      src={cardImg}
                      alt={card.title}
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                      className="h-44 w-full object-cover"
                    />
                  )}
                  <div className="p-3.5 space-y-1">
                    <div className="text-xs font-black text-[#262B30]">
                      {card.title}
                    </div>
                    {card.subtitle && (
                      <p className="text-[11px] text-slate-600 leading-5">
                        {card.subtitle}
                      </p>
                    )}
                  </div>
                </div>
              );

              return card.link_url ? (
                <a
                  key={card.id}
                  href={card.link_url}
                  target={
                    card.link_url.startsWith("http") ? "_blank" : undefined
                  }
                  rel={
                    card.link_url.startsWith("http")
                      ? "noopener noreferrer"
                      : undefined
                  }
                >
                  {inner}
                </a>
              ) : (
                <div key={card.id}>{inner}</div>
              );
            })}
          </section>
        )}

        {settings.show_promo_banner && (
          <section className="relative overflow-hidden rounded-3xl bg-[#262B30] text-white p-5 sm:p-6 border-r-4 border-[#E12626] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            {promoBgSrc && (
              <>
                <img
                  src={promoBgSrc}
                  alt={settings.mid_banner_title}
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                  className="absolute inset-0 h-full w-full object-cover z-0"
                />
                <div className="absolute inset-0 bg-slate-950/75 z-0" />
              </>
            )}

            <div className="relative z-10 space-y-1">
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
            <button
              type="button"
              onClick={() => handleCtaTrigger("register")}
              className="relative z-10 shrink-0 rounded-xl bg-[#E12626] hover:bg-red-700 text-white px-5 py-2.5 text-xs font-black text-center transition"
            >
              {settings.registration_open
                ? "رزرو جلسه تعیین سطح"
                : "تماس با آکادمی"}
            </button>
          </section>
        )}

        <section id="coaches" className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-black text-[#262B30]">
              کادر فنی و مربیان {settings.academy_title}
            </h2>
            <span className="text-[11px] font-bold text-slate-500">
              {settings.hall_address}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {coaches.map((c) => {
              const coachAvatar = resolveMediaUrl(c.avatarUrl);
              return (
                <div
                  key={c.name}
                  className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm flex items-start gap-3.5"
                >
                  {coachAvatar ? (
                    <img
                      src={coachAvatar}
                      alt={c.name}
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                      className="h-12 w-12 rounded-2xl object-cover shrink-0 shadow border border-slate-200"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#262B30] to-[#E12626] text-white flex items-center justify-center text-lg font-black shrink-0 shadow">
                      {c.initials}
                    </div>
                  )}
                  <div className="space-y-1">
                    <div className="text-xs font-black text-[#262B30]">
                      {c.name}
                    </div>
                    <div className="text-[11px] font-bold text-[#E12626]">
                      {c.role}
                    </div>
                    <p className="text-[11px] text-slate-600 leading-5">
                      {c.specialty}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="bg-[#262B30] text-slate-200 border-t-4 border-[#E12626] mt-8">
        <div className="mx-auto max-w-6xl px-4 py-7 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setActiveModal("contact")}
              className="rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 p-3.5 text-right flex items-center gap-3 transition"
            >
              <MessageSquare className="h-5 w-5 text-[#E12626] shrink-0" />
              <div>
                <div className="text-xs font-black text-white">
                  ارسال پیام به مدیریت
                </div>
                <div className="text-[11px] text-slate-400">
                  انتقادات، پیشنهادات و هماهنگی
                  {settings.contact_phone ? (
                    <>
                      {" • "}
                      <span dir="ltr">{settings.contact_phone}</span>
                    </>
                  ) : (
                    ""
                  )}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleCtaTrigger("register")}
              className="rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 p-3.5 text-right flex items-center gap-3 transition"
            >
              <Phone className="h-5 w-5 text-emerald-400 shrink-0" />
              <div>
                <div className="text-xs font-black text-white">
                  درخواست مشاوره رایگان
                </div>
                <div className="text-[11px] text-slate-400">
                  راهنمایی انتخاب رده سنی و کلاس
                </div>
              </div>
            </button>
          </div>

          <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#E12626]" />
              <span>
                {settings.hall_address} • {settings.academy_title}
              </span>
            </div>
            <div>
              {settings.instagram_url ? (
                <a
                  href={settings.instagram_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white underline-offset-4 hover:underline"
                >
                  اینستاگرام: {settings.instagram_handle}
                </a>
              ) : (
                <span>اینستاگرام: {settings.instagram_handle}</span>
              )}
              {" • "}
              {settings.telegram_url ? (
                <a
                  href={settings.telegram_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-white underline-offset-4 hover:underline"
                >
                  تلگرام: {settings.telegram_bot}
                </a>
              ) : (
                <span>تلگرام: {settings.telegram_bot}</span>
              )}
            </div>
          </div>
        </div>
      </footer>

      {activeModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-[#262B30]">
                {activeModal === "register" &&
                  `ثبت‌نام ${activeTermTitle} و تعیین سطح`}
                {activeModal === "classes" &&
                  `برنامه کلاس‌ها و ظرفیت ${activeTermTitle}`}
                {activeModal === "stars" && "تالار ستارگان و برترین‌های XP"}
                {activeModal === "podcast" && "پادکست‌ها و منابع آموزشی عمومی"}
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
                    درخواست تعیین سطح شما با موفقیت ثبت شد
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    درخواست شما مستقیماً به داشبورد مدیریت ارسال شد و جهت
                    هماهنگی جلسه تعیین سطح با شما تماس می‌گیریم.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleQuickRegister} className="space-y-3">
                  {regError && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs font-bold text-rose-800">
                      {regError}
                    </div>
                  )}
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
                        setRegForm((f) => ({
                          ...f,
                          birth_year: e.target.value,
                        }))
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
                      {classes.length > 0 ? (
                        classes.map((cls) => (
                          <option key={cls.code} value={cls.code}>
                            کد {cls.code} – {cls.level}
                          </option>
                        ))
                      ) : (
                        <option value="تعیین سطح">تعیین سطح توسط مربی</option>
                      )}
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={regSubmitting}
                    className="w-full rounded-xl bg-[#E12626] hover:bg-red-700 text-white py-2.5 text-xs font-black disabled:opacity-60"
                  >
                    {regSubmitting
                      ? "در حال ثبت..."
                      : "ثبت درخواست و رزرو تعیین سطح"}
                  </button>
                </form>
              ))}

            {activeModal === "classes" && (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {classesLoading ? (
                  <p className="text-center text-xs text-slate-500 py-6">
                    در حال دریافت ظرفیت زنده کلاس‌ها...
                  </p>
                ) : classesError ? (
                  <p className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-center text-xs font-bold text-rose-800">
                    خطا در دریافت لیست کلاس‌ها. لطفاً ویوی public_active_classes_view را بررسی کنید.
                  </p>
                ) : classes.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center text-xs text-slate-600">
                    در حال حاضر کلاسی برای نمایش عمومی در ترم فعال ثبت نشده است.
                  </p>
                ) : (
                  classes.map((cls) => {
                    const isFull = cls.totalCapacity > 0 && cls.remaining === 0;
                    return (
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
                        <span
                          className={`rounded-lg px-2.5 py-1 text-[10px] font-bold shrink-0 ${
                            isFull
                              ? "bg-rose-100 text-rose-800"
                              : "bg-emerald-100 text-emerald-900"
                          }`}
                        >
                          {cls.capacity}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {activeModal === "stars" && (
              <div className="space-y-3 text-xs text-slate-700">
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-center gap-2 font-bold text-amber-950">
                  <Award className="h-5 w-5 text-amber-600 shrink-0" />
                  <span>
                    رتبه‌بندی زنده بر اساس حضور منظم و تمرین‌های خانگی تأییدشده
                  </span>
                </div>

                {topXp.length === 0 ? (
                  <p className="text-center text-[11px] text-slate-500 py-4">
                    با ثبت اولین حضورغیاب و تمرین خانگی، جدول برترین‌های XP
                    اینجا به‌روز می‌شود.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {topXp.map((ath, index) => {
                      const xpAvatar = resolveMediaUrl(ath.avatar_url);
                      return (
                        <div
                          key={ath.athlete_id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-black ${
                                index === 0
                                  ? "bg-amber-400 text-slate-950"
                                  : index === 1
                                  ? "bg-slate-300 text-slate-900"
                                  : index === 2
                                  ? "bg-amber-700 text-white"
                                  : "bg-slate-200 text-slate-700"
                              }`}
                            >
                              {index + 1}
                            </span>
                            {xpAvatar ? (
                              <img
                                src={xpAvatar}
                                alt={ath.full_name}
                                onError={(e) => {
                                  e.currentTarget.style.display = "none";
                                }}
                                className="h-8 w-8 rounded-full object-cover border border-slate-200"
                              />
                            ) : null}
                            <span className="font-black text-slate-900">
                              {ath.full_name}
                            </span>
                          </div>
                          <span className="rounded-lg bg-slate-900 text-amber-300 px-2.5 py-1 text-[11px] font-black">
                            {Number(ath.total_xp || 0).toLocaleString("fa-IR")} XP
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeModal === "podcast" && (
              <div className="space-y-4 text-xs">
                <div className="space-y-2.5">
                  <div className="font-black text-[#262B30] flex items-center gap-1.5">
                    <Headphones className="h-4 w-4 text-[#D95F26]" />
                    <span>پادکست‌های آموزشی</span>
                  </div>
                  {podcasts.length === 0 ? (
                    <p className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-500">
                      هنوز پادکستی منتشر نشده است. به محض انتشار از پنل مدیریت
                      اینجا قابل پخش خواهد بود.
                    </p>
                  ) : (
                    podcasts.map((pod) => {
                      const audioSrc =
                        resolveMediaUrl(pod.audio_url) || pod.audio_url;
                      return (
                        <div
                          key={pod.id}
                          className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-black text-[#262B30]">
                              {pod.title}
                            </span>
                            <span className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-bold shrink-0">
                              {pod.duration_label || pod.category}
                            </span>
                          </div>
                          {pod.description && (
                            <p className="text-[11px] text-slate-600">
                              {pod.description}
                            </p>
                          )}
                          {isDirectAudioUrl(pod.audio_url) ? (
                            <audio
                              controls
                              preload="none"
                              src={audioSrc}
                              className="w-full h-9"
                            />
                          ) : (
                            <a
                              href={pod.audio_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E12626] hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>شنیدن پادکست</span>
                            </a>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {resources.length > 0 && (
                  <div className="space-y-2.5 border-t border-slate-100 pt-3">
                    <div className="font-black text-[#262B30] flex items-center gap-1.5">
                      <BookOpen className="h-4 w-4 text-[#E12626]" />
                      <span>منابع و مقالات آموزشی</span>
                    </div>
                    {resources.map((res) => (
                      <div
                        key={res.id}
                        className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5"
                      >
                        <div className="font-black text-[#262B30]">
                          {res.title}
                        </div>
                        {res.summary && (
                          <p className="text-[11px] text-slate-600 leading-5">
                            {res.summary}
                          </p>
                        )}
                        {res.content_url && (
                          <a
                            href={res.content_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E12626] hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>مشاهده منبع</span>
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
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
                      verifyResult.found && verifyResult.active !== false
                        ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                        : verifyResult.found
                        ? "bg-amber-50 text-amber-900 border-amber-200"
                        : "bg-rose-50 text-rose-900 border-rose-200"
                    }`}
                  >
                    {verifyResult.found
                      ? `کارت شناسایی شد • ورزشکار: ${verifyResult.name} (${verifyResult.code}) — وضعیت: ${
                          verifyResult.active === false ? "غیرفعال" : "عضو فعال"
                        }`
                      : "کارت با این شماره عضویت در سیستم یافت نشد."}
                  </div>
                )}
              </form>
            )}

            {activeModal === "contact" && (
              <div className="space-y-2 text-xs text-slate-700 leading-6">
                <p>
                  برای ارتباط مستقیم با مدیریت آکادمی بسکتبال کسری می‌توانید از
                  طریق ربات تلگرام{" "}
                  <strong className="text-[#E12626]">
                    {settings.telegram_bot}
                  </strong>{" "}
                  یا اینستاگرام{" "}
                  <strong className="text-[#262B30]">
                    {settings.instagram_handle}
                  </strong>{" "}
                  پیام ارسال کنید.
                </p>
                {settings.contact_phone && (
                  <p className="text-xs font-bold text-slate-800">
                    شماره تماس:{" "}
                    <a
                      href={`tel:${normalizeDigits(settings.contact_phone).replace(/[^\d+]/g, "")}`}
                      dir="ltr"
                      className="text-[#E12626] hover:underline inline-block"
                    >
                      {settings.contact_phone}
                    </a>
                  </p>
                )}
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
