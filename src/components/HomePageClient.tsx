"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { resolveMediaUrl } from "@/lib/media";
import HallOfStarsBoard from "@/components/HallOfStarsBoard";
import AboutAndFaqSection from "@/components/AboutAndFaqSection";
import QuickOrderBox from "@/components/QuickOrderBox";
import HomeShowcaseExtras, {
  type HomeGalleryItem,
  type HomePartnerItem,
  type HomeReelItem,
  type HomeSponsorItem,
} from "@/components/HomeShowcaseExtras";
import {
  type HomeLayoutItem,
  normalizeHomeLayout,
} from "@/components/AdminHomeLayoutManager";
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
  Megaphone,
  Lock,
  ExternalLink,
  BookOpen,
  ShoppingBag,
  Tag,
  Package,
  Gift,
} from "lucide-react";

export interface BannerSlide {
  id: string | number;
  badge: string;
  title: string;
  subtitle: string;
  ctaText: string;
  ctaAction: "register" | "classes" | "stars";
  gradient: string;
}

export interface PromoBannerCard {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string;
  link_url: string | null;
  placement?: string | null;
  badge?: string | null;
  cta_text?: string | null;
  alt_text?: string | null;
  sponsor_name?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
}

export interface ClassItem {
  code: string;
  level: string;
  days: string;
  capacity: string;
  remaining: number;
  enrolled: number;
  totalCapacity: number;
  termTitle?: string;
}

export interface CoachItem {
  name: string;
  role: string;
  specialty: string;
  initials: string;
  avatarUrl?: string | null;
}

export interface TopXpAthlete {
  athlete_id: string;
  full_name: string;
  avatar_url: string | null;
  total_xp: number;
}

export interface PublicPodcast {
  id: string;
  title: string;
  category: string;
  description: string | null;
  audio_url: string;
  duration_label: string | null;
}

export interface PublicResource {
  id: string;
  title: string;
  category: string;
  summary: string | null;
  content_url: string | null;
}

export interface HomeProduct {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string | null;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  image_url: string | null;
  variants: string[];
  stock_qty: number;
  is_featured: boolean;
}

export interface SiteSettings {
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

export interface HomeInitialData {
  hydratedFromServer: boolean;
  banners: BannerSlide[];
  promoCards: PromoBannerCard[];
  classes: ClassItem[];
  classesError: boolean;
  activeTermTitle: string;
  coaches: CoachItem[];
  topXp: TopXpAthlete[];
  podcasts: PublicPodcast[];
  resources: PublicResource[];
  products: HomeProduct[];
  settings: SiteSettings;
  reels?: HomeReelItem[];
  gallery?: HomeGalleryItem[];
  sponsors?: HomeSponsorItem[];
  partners?: HomePartnerItem[];
  homeLayout?: HomeLayoutItem[];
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

interface ReferralValidationInfo {
  valid: boolean;
  partnerName?: string;
  newMemberDiscount?: {
    type: "percent" | "fixed";
    value: number;
  } | null;
}

type ModalType =
  | null
  | "register"
  | "classes"
  | "podcast"
  | "contact"
  | "verify";

const FALLBACK_GRADIENT = "from-[#1E2226] via-[#262B30] to-[#7F1D1D]";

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

function isSafeHref(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    (trimmed.startsWith("/") && !trimmed.startsWith("//")) ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://")
  );
}

function isWithinSchedule(
  startsAt?: string | null,
  endsAt?: string | null
): boolean {
  const nowMs = Date.now();
  if (startsAt) {
    const start = Date.parse(startsAt);
    if (!Number.isNaN(start) && nowMs < start) return false;
  }
  if (endsAt) {
    const end = Date.parse(endsAt);
    if (!Number.isNaN(end) && nowMs > end) return false;
  }
  return true;
}

function formatToman(amount: number): string {
  return `${Math.max(0, Math.round(amount)).toLocaleString("fa-IR")} تومان`;
}

function calcDiscountPercent(
  price: number,
  compareAt?: number | null
): number {
  if (!compareAt || compareAt <= price || price <= 0) return 0;
  return Math.round(((compareAt - price) / compareAt) * 100);
}

function parseVariants(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item ?? "").trim())
    .filter((v) => v.length > 0);
}

function BannerLinkWrapper({
  href,
  children,
  className = "",
}: {
  href?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  if (!isSafeHref(href)) {
    return <div className={className}>{children}</div>;
  }
  const cleanHref = href!.trim();
  if (cleanHref.startsWith("/")) {
    return (
      <Link href={cleanHref} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a
      href={cleanHref}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {children}
    </a>
  );
}

export default function HomePageClient({
  initialData,
}: {
  initialData: HomeInitialData;
}) {
  const [banners, setBanners] = useState<BannerSlide[]>(initialData.banners);
  const [promoCards, setPromoCards] = useState<PromoBannerCard[]>(
    initialData.promoCards
  );
  const [classes, setClasses] = useState<ClassItem[]>(initialData.classes);
  const [classesLoading, setClassesLoading] = useState(
    !initialData.hydratedFromServer
  );
  const [classesError, setClassesError] = useState(initialData.classesError);
  const [activeTermTitle, setActiveTermTitle] = useState<string>(
    initialData.activeTermTitle
  );
  const [coaches, setCoaches] = useState<CoachItem[]>(initialData.coaches);
  const [podcasts, setPodcasts] = useState<PublicPodcast[]>(
    initialData.podcasts
  );
  const [resources, setResources] = useState<PublicResource[]>(
    initialData.resources
  );
  const [products, setProducts] = useState<HomeProduct[]>(initialData.products);
  const [settings, setSettings] = useState<SiteSettings>(initialData.settings);

  const [selectedProductCategory, setSelectedProductCategory] =
    useState<string>("همه");
  const [selectedProduct, setSelectedProduct] = useState<HomeProduct | null>(
    null
  );
  const [selectedVariant, setSelectedVariant] = useState<string>("");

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
    preferred_code: initialData.classes[0]?.code || "",
    referral_code: "",
  });
  const [referralInfo, setReferralInfo] =
    useState<ReferralValidationInfo | null>(null);
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regDone, setRegDone] = useState(false);

  const orderedLayout = useMemo(
    () => normalizeHomeLayout(initialData.homeLayout),
    [initialData.homeLayout]
  );

  // خواندن خودکار کد معرف از لینک دعوت (?ref=CODE)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref && ref.trim()) {
      const cleaned = ref.trim().toUpperCase();
      setRegForm((f) => ({ ...f, referral_code: cleaned }));
    }
  }, []);

  // استعلام زنده اعتبار کد معرف در مودال ثبت‌نام
  useEffect(() => {
    const code = regForm.referral_code.trim().toUpperCase();
    if (!code || code.length < 3) {
      setReferralInfo(null);
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/referrals?action=validate&code=${encodeURIComponent(code)}`,
          { cache: "no-store" }
        );
        if (!active) return;
        if (res.ok) {
          const json = (await res.json()) as ReferralValidationInfo;
          setReferralInfo(json);
        } else {
          setReferralInfo({ valid: false });
        }
      } catch {
        if (active) setReferralInfo(null);
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [regForm.referral_code]);

  // فقط اگر SSR به هر دلیل موفق نشده باشد، از سمت کلاینت داده را بارگذاری می‌کند
  useEffect(() => {
    if (initialData.hydratedFromServer) return;
    let mounted = true;

    async function loadFallbackClientData() {
      try {
        const [
          bRes,
          cRes,
          coRes,
          acadRes,
          siteRes,
          podRes,
          resRes,
          prodRes,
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
            .from("products")
            .select(
              "id, slug, title, category, summary, description, price, compare_at_price, image_url, variants, stock_qty, is_featured"
            )
            .eq("is_active", true)
            .order("is_featured", { ascending: false })
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: false })
            .limit(12),
        ]);

        let promoRows: PromoBannerCard[] = [];
        const fullPromo = await supabase
          .from("banners")
          .select(
            "id, title, subtitle, image_url, link_url, placement, badge_text, cta_text, alt_text, sponsor_name, starts_at, ends_at"
          )
          .eq("is_active", true)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: false })
          .limit(10);

        if (!fullPromo.error && Array.isArray(fullPromo.data)) {
          promoRows = (fullPromo.data as PromoBannerCard[]).filter((row) =>
            isWithinSchedule(row.starts_at, row.ends_at)
          );
        } else {
          const legacyPromo = await supabase
            .from("banners")
            .select("id, title, subtitle, image_url, link_url")
            .eq("is_active", true)
            .order("sort_order", { ascending: true })
            .order("created_at", { ascending: false })
            .limit(6);
          if (!legacyPromo.error && Array.isArray(legacyPromo.data)) {
            promoRows = legacyPromo.data as PromoBannerCard[];
          }
        }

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
              gradient: row?.gradient || FALLBACK_GRADIENT,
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
          if (detectedTerm) setActiveTermTitle(detectedTerm);
          if (liveClasses.length > 0) {
            setRegForm((f) => ({
              ...f,
              preferred_code: liveClasses.some(
                (c) => c.code === f.preferred_code
              )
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

        if (!podRes.error && Array.isArray(podRes.data)) {
          setPodcasts(podRes.data as PublicPodcast[]);
        }
        if (!resRes.error && Array.isArray(resRes.data)) {
          setResources(resRes.data as PublicResource[]);
        }
        if (promoRows.length > 0) {
          setPromoCards(promoRows);
        }
        if (!prodRes.error && Array.isArray(prodRes.data)) {
          setProducts(
            prodRes.data.map((p) => ({
              id: String(p.id),
              slug: String(p.slug || p.id),
              title: String(p.title || ""),
              category: String(p.category || "تجهیزات ورزشی"),
              summary: p.summary ? String(p.summary) : null,
              description: p.description ? String(p.description) : null,
              price: Number(p.price || 0),
              compare_at_price:
                p.compare_at_price !== null && p.compare_at_price !== undefined
                  ? Number(p.compare_at_price)
                  : null,
              image_url: p.image_url ? String(p.image_url) : null,
              variants: parseVariants(p.variants),
              stock_qty: Number(p.stock_qty || 0),
              is_featured: Boolean(p.is_featured),
            }))
          );
        }

        const acad = !acadRes.error ? acadRes.data : null;
        const site = !siteRes.error ? siteRes.data : null;

        if (acad || site) {
          setSettings((prev) => ({
            ...prev,
            academy_title:
              site?.hero_title || acad?.academy_title || prev.academy_title,
            established_year: acad?.established_year || prev.established_year,
            hall_address:
              site?.gym_address || acad?.hall_address || prev.hall_address,
            instagram_handle: acad?.instagram_handle || prev.instagram_handle,
            telegram_bot: acad?.telegram_bot || prev.telegram_bot,
            contact_phone:
              (site?.contact_phone && String(site.contact_phone).trim()) ||
              prev.contact_phone,
            telegram_url: site?.telegram_url || prev.telegram_url,
            instagram_url: site?.instagram_url || prev.instagram_url,
            mid_banner_title: acad?.mid_banner_title || prev.mid_banner_title,
            mid_banner_subtitle:
              acad?.mid_banner_subtitle || prev.mid_banner_subtitle,
            logo_url: site?.logo_url || prev.logo_url,
            hero_bg_url: site?.hero_bg_url || prev.hero_bg_url,
            promo_banner_url: site?.promo_banner_url || prev.promo_banner_url,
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
          }));
        }
      } catch {
        if (mounted) {
          setClassesError(true);
          setClassesLoading(false);
        }
      }
    }

    void loadFallbackClientData();
    return () => {
      mounted = false;
    };
  }, [initialData.hydratedFromServer]);

  const activeBanners = banners.length > 0 ? banners : initialData.banners;

  useEffect(() => {
    if (isPaused || activeBanners.length <= 1) return;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % activeBanners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [isPaused, activeBanners.length]);

  const { featuredPromos, gridPromos } = useMemo(() => {
    const featured: PromoBannerCard[] = [];
    const grid: PromoBannerCard[] = [];
    for (const card of promoCards) {
      const place = String(card.placement || "featured").toLowerCase();
      if (place === "grid" || place === "sponsor" || place === "mid") {
        grid.push(card);
      } else {
        featured.push(card);
      }
    }
    return { featuredPromos: featured, gridPromos: grid };
  }, [promoCards]);

  const productCategories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category.trim()) set.add(p.category.trim());
    }
    return ["همه", ...Array.from(set)];
  }, [products]);

  const visibleProducts = useMemo(() => {
    if (selectedProductCategory === "همه") return products;
    return products.filter(
      (p) => p.category.trim() === selectedProductCategory
    );
  }, [products, selectedProductCategory]);

  function openProductModal(product: HomeProduct) {
    setSelectedProduct(product);
    setSelectedVariant(product.variants[0] || "");
  }

  function scrollToStars() {
    const el = document.getElementById("stars");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function handleCtaTrigger(action: "register" | "classes" | "stars") {
    if (action === "stars") {
      scrollToStars();
      return;
    }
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
    const cleanRefCode = normalizeDigits(regForm.referral_code)
      .replace(/\s+/g, "")
      .toUpperCase();
    const parsedYear = Number(cleanBirthYear);
    const estimatedAge =
      Number.isInteger(parsedYear) && parsedYear >= 1370 && parsedYear <= 1402
        ? Math.max(4, Math.min(40, 1405 - parsedYear))
        : null;

    const chosenClass = regForm.preferred_code || "تعیین سطح";
    const summaryParts = [
      `ترم: ${activeTermTitle}`,
      `سال تولد: ${cleanBirthYear || "ثبت نشده"}`,
      `کد کلاس درخواستی: ${chosenClass}`,
      cleanRefCode ? `کد معرف: ${cleanRefCode}` : null,
    ].filter(Boolean);

    const { error } = await supabase.from("placement_requests").insert({
      applicant_name: regForm.full_name.trim(),
      parent_phone: cleanPhone,
      age: estimatedAge,
      experience_summary: summaryParts.join(" | "),
      referred_by_code: cleanRefCode || null,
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
      referral_code: "",
    });
    setReferralInfo(null);
  }

  const safeSlideIndex = activeSlide % activeBanners.length;
  const currentBanner = activeBanners[safeSlideIndex] ?? activeBanners[0];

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
  const phoneDigits = normalizeDigits(settings.contact_phone).replace(
    /[^\d+]/g,
    ""
  );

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
          <div className="flex items-center gap-3 min-w-0">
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
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-black tracking-tight truncate">
                {settings.academy_title}
              </div>
              <div className="text-[11px] text-amber-300 font-bold truncate">
                KASRA BASKETBALL ACADEMY • تأسیس {settings.established_year}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="#shop"
              className="hidden md:inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-amber-300 px-3 py-2 text-xs font-black transition border border-white/15"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>فروشگاه</span>
            </a>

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
        {/* اسلایدر اصلی */}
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

            {safeSlideIndex === 0 ? (
              <h1 className="text-xl sm:text-3xl font-black leading-snug">
                {displayTitle}
              </h1>
            ) : (
              <h2 className="text-xl sm:text-3xl font-black leading-snug">
                {displayTitle}
              </h2>
            )}

            <p className="text-xs sm:text-sm text-slate-200 leading-6">
              {displaySubtitle}
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              {safeSlideIndex === 0 &&
              settings.hero_cta_link &&
              settings.hero_cta_link !== "/register" &&
              settings.registration_open &&
              isSafeHref(settings.hero_cta_link) ? (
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

              <a
                href="#shop"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-amber-300 border border-white/20 px-4 py-2.5 text-xs sm:text-sm font-black transition"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>فروشگاه تجهیزات</span>
              </a>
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

        {/* دسترسی سریع */}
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
              onClick={scrollToStars}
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

        {/* رندر داینامیک بخش‌های صفحه اول مطابق ترتیب پنل مدیر (همگی بالای فوتر) */}
        {orderedLayout
          .filter((item) => item.visible)
          .map((item) => {
            if (item.key === "stars") {
              return (
                <section key="stars" id="stars" className="scroll-mt-20">
                  <HallOfStarsBoard />
                </section>
              );
            }

            if (item.key === "reels") {
              return (
                <HomeShowcaseExtras
                  key="reels"
                  only="reels"
                  reels={initialData.reels ?? []}
                  gallery={[]}
                  sponsors={[]}
                  partners={[]}
                />
              );
            }

            if (item.key === "gallery") {
              return (
                <HomeShowcaseExtras
                  key="gallery"
                  only="gallery"
                  reels={[]}
                  gallery={initialData.gallery ?? []}
                  sponsors={[]}
                  partners={[]}
                />
              );
            }

            if (item.key === "sponsors") {
              return (
                <React.Fragment key="sponsors">
                  <HomeShowcaseExtras
                    only="sponsors"
                    reels={[]}
                    gallery={[]}
                    sponsors={initialData.sponsors ?? []}
                    partners={[]}
                  />
                  {gridPromos.length > 0 && (
                    <section className="space-y-2.5">
                      <h2 className="text-sm font-black text-[#262B30] px-1">
                        حامیان و تبلیغات
                      </h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {gridPromos.map((card) => {
                          const cardImg = resolveMediaUrl(card.image_url);
                          return (
                            <BannerLinkWrapper
                              key={card.id}
                              href={card.link_url}
                              className="group block overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-md transition"
                            >
                              <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                                {cardImg && (
                                  <img
                                    src={cardImg}
                                    alt={card.alt_text || card.title}
                                    loading="lazy"
                                    decoding="async"
                                    onError={(e) => {
                                      e.currentTarget.style.display = "none";
                                    }}
                                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                                  />
                                )}
                                {card.sponsor_name && (
                                  <span className="absolute top-2.5 right-2.5 rounded-full bg-slate-950/75 text-amber-300 px-2.5 py-0.5 text-[10px] font-bold">
                                    حامی: {card.sponsor_name}
                                  </span>
                                )}
                              </div>
                              <div className="p-3.5 space-y-1">
                                <div className="text-xs font-black text-[#262B30]">
                                  {card.title}
                                </div>
                                {card.subtitle && (
                                  <p className="text-[11px] text-slate-600 leading-5 line-clamp-2">
                                    {card.subtitle}
                                  </p>
                                )}
                              </div>
                            </BannerLinkWrapper>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </React.Fragment>
              );
            }

            if (item.key === "partners") {
              return (
                <HomeShowcaseExtras
                  key="partners"
                  only="partners"
                  reels={[]}
                  gallery={[]}
                  sponsors={[]}
                  partners={initialData.partners ?? []}
                />
              );
            }

            if (item.key === "promo_banners") {
              return (
                <React.Fragment key="promo_banners">
                  {featuredPromos.length > 0 && (
                    <section id="banners" className="space-y-2.5">
                      <div className="flex items-center justify-between px-1">
                        <h2 className="text-sm font-black text-[#262B30]">
                          پیشنهادها و اطلاعیه‌های ویژه
                        </h2>
                      </div>
                      <div
                        className={`grid grid-cols-1 gap-3.5 ${
                          featuredPromos.length > 1 ? "md:grid-cols-2" : ""
                        }`}
                      >
                        {featuredPromos.map((card) => {
                          const cardImg = resolveMediaUrl(card.image_url);
                          return (
                            <BannerLinkWrapper
                              key={card.id}
                              href={card.link_url}
                              className="group block overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-md hover:border-[#E12626]/50 transition"
                            >
                              <div className="relative aspect-[16/9] md:aspect-[2/1] w-full bg-slate-900 overflow-hidden">
                                {cardImg && (
                                  <img
                                    src={cardImg}
                                    alt={card.alt_text || card.title}
                                    loading="lazy"
                                    decoding="async"
                                    onError={(e) => {
                                      e.currentTarget.style.display = "none";
                                    }}
                                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                                  />
                                )}
                                {(card.badge || card.sponsor_name) && (
                                  <div className="absolute top-3 right-3 flex flex-wrap items-center gap-1.5">
                                    {card.badge && (
                                      <span className="rounded-full bg-[#E12626] text-white px-2.5 py-0.5 text-[10px] font-black shadow">
                                        {card.badge}
                                      </span>
                                    )}
                                    {card.sponsor_name && (
                                      <span className="rounded-full bg-slate-950/75 text-amber-300 border border-amber-400/30 px-2.5 py-0.5 text-[10px] font-bold backdrop-blur-sm">
                                        حامی: {card.sponsor_name}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                              <div className="p-4 flex items-center justify-between gap-3">
                                <div className="space-y-1 min-w-0">
                                  <h3 className="text-xs sm:text-sm font-black text-[#262B30] truncate">
                                    {card.title}
                                  </h3>
                                  {card.subtitle && (
                                    <p className="text-[11px] text-slate-600 leading-5 line-clamp-2">
                                      {card.subtitle}
                                    </p>
                                  )}
                                </div>
                                {isSafeHref(card.link_url) && (
                                  <span className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-slate-900 group-hover:bg-[#E12626] text-white px-3 py-1.5 text-[11px] font-black transition">
                                    <span>{card.cta_text || "مشاهده"}</span>
                                    <ChevronLeft className="h-3.5 w-3.5" />
                                  </span>
                                )}
                              </div>
                            </BannerLinkWrapper>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {settings.show_promo_banner && (
                    <section className="relative overflow-hidden rounded-3xl bg-[#262B30] text-white p-5 sm:p-6 border-r-4 border-[#E12626] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                      {promoBgSrc && (
                        <>
                          <img
                            src={promoBgSrc}
                            alt={settings.mid_banner_title}
                            loading="lazy"
                            decoding="async"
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
                          پلتفرم هوشمند {settings.academy_title} •{" "}
                          {settings.hall_address}
                        </span>
                        <h2 className="text-base sm:text-lg font-black">
                          {settings.mid_banner_title}
                        </h2>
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
                </React.Fragment>
              );
            }

            if (item.key === "shop") {
              return (
                <section
                  key="shop"
                  id="shop"
                  className="scroll-mt-20 space-y-3.5"
                >
                  <div className="flex flex-wrap items-end justify-between gap-3 px-1">
                    <div className="space-y-0.5">
                      <h2 className="flex items-center gap-2 text-sm sm:text-base font-black text-[#262B30]">
                        <ShoppingBag className="h-4 w-4 text-[#E12626]" />
                        <span>فروشگاه تجهیزات {settings.academy_title}</span>
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        توپ، پوشاک و لوازم تمرینی استاندارد با امکان تحویل حضوری
                        در سالن وکیلی ۹۹
                      </p>
                    </div>

                    {productCategories.length > 2 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {productCategories.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setSelectedProductCategory(cat)}
                            className={`rounded-full px-3 py-1 text-[11px] font-bold transition border ${
                              selectedProductCategory === cat
                                ? "bg-[#262B30] text-amber-300 border-[#262B30]"
                                : "bg-white text-slate-700 border-slate-200 hover:border-[#E12626]"
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {visibleProducts.length === 0 ? (
                    <div className="rounded-3xl bg-gradient-to-l from-slate-900 to-rose-950 text-white p-5 sm:p-6 border border-white/10 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="h-11 w-11 rounded-2xl bg-white/10 text-amber-300 flex items-center justify-center shrink-0">
                          <Package className="h-5 w-5" />
                        </div>
                        <div className="space-y-1">
                          <div className="text-sm font-black">
                            ویترین محصولات تخصصی در حال تکمیل است
                          </div>
                          <p className="text-xs text-slate-300 leading-5">
                            به‌زودی توپ‌های رسمی، لباس‌های تمرینی، کفش و تجهیزات
                            کمکی بسکتبال در این بخش برای سفارش آنلاین قرار
                            می‌گیرند.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveModal("contact")}
                        className="shrink-0 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-4 py-2.5 text-xs font-black transition"
                      >
                        استعلام موجودی تجهیزات
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                      {visibleProducts.map((product) => {
                        const prodImg = resolveMediaUrl(product.image_url);
                        const discountPct = calcDiscountPercent(
                          product.price,
                          product.compare_at_price
                        );
                        const outOfStock = product.stock_qty <= 0;

                        return (
                          <article
                            key={product.id}
                            className="group rounded-2xl bg-white border border-slate-200 hover:border-[#E12626]/60 shadow-sm hover:shadow-md overflow-hidden flex flex-col transition"
                          >
                            <div className="relative aspect-[4/3] w-full bg-[#eceeef] overflow-hidden flex items-center justify-center">
                              {prodImg ? (
                                <img
                                  src={prodImg}
                                  alt={product.title}
                                  loading="lazy"
                                  decoding="async"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                  }}
                                  className="h-full w-full object-contain p-1.5 transition duration-500 group-hover:scale-105"
                                />
                              ) : (
                                <div className="h-full w-full flex items-center justify-center bg-slate-100 text-slate-400">
                                  <ShoppingBag className="h-9 w-9" />
                                </div>
                              )}

                              {discountPct > 0 && !outOfStock && (
                                <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-0.5 rounded-full bg-[#E12626] text-white px-2 py-0.5 text-[10px] font-black shadow">
                                  <Tag className="h-2.5 w-2.5" />
                                  <span>
                                    {discountPct.toLocaleString("fa-IR")}٪
                                  </span>
                                </span>
                              )}

                              {outOfStock && (
                                <div className="absolute inset-0 bg-slate-950/55 flex items-center justify-center">
                                  <span className="rounded-xl bg-white text-slate-900 px-3 py-1 text-[11px] font-black">
                                    ناموجود
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="p-3 sm:p-3.5 flex flex-col flex-1 justify-between gap-3">
                              <div className="space-y-1">
                                <div className="text-[10px] font-bold text-[#E12626]">
                                  {product.category}
                                </div>
                                <h3 className="text-xs sm:text-sm font-black text-[#262B30] line-clamp-2 leading-snug">
                                  {product.title}
                                </h3>
                                {product.summary && (
                                  <p className="text-[11px] text-slate-500 line-clamp-1">
                                    {product.summary}
                                  </p>
                                )}
                              </div>

                              <div className="space-y-2.5 pt-1 border-t border-slate-100">
                                <div className="flex flex-col items-start">
                                  {product.compare_at_price &&
                                  product.compare_at_price > product.price ? (
                                    <span className="text-[10px] text-slate-400 line-through">
                                      {formatToman(product.compare_at_price)}
                                    </span>
                                  ) : null}
                                  <span className="text-xs sm:text-sm font-black text-slate-900">
                                    {product.price > 0
                                      ? formatToman(product.price)
                                      : "تماس بگیرید"}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => openProductModal(product)}
                                  className={`w-full rounded-xl py-2 text-[11px] font-black transition ${
                                    outOfStock
                                      ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                      : "bg-[#262B30] hover:bg-[#E12626] text-white"
                                  }`}
                                >
                                  {outOfStock
                                    ? "مشاهده جزئیات"
                                    : "مشاهده و سفارش"}
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            }

            if (item.key === "coaches") {
              return (
                <section key="coaches" id="coaches" className="space-y-3">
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
                              loading="lazy"
                              decoding="async"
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
              );
            }

            if (item.key === "faq") {
              return (
                <AboutAndFaqSection
                  key="faq"
                  academyTitle={settings.academy_title}
                  hallAddress={settings.hall_address}
                  establishedYear={settings.established_year}
                />
              );
            }

            return null;
          })}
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

      {/* مودال جزئیات و سفارش سریع محصول */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-[#262B30] truncate pl-2">
                {selectedProduct.title}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="rounded-xl bg-slate-100 hover:bg-slate-200 p-1.5 text-slate-700 shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {resolveMediaUrl(selectedProduct.image_url) && (
              <div className="aspect-square max-h-80 w-full rounded-2xl overflow-hidden bg-[#eceeef] border border-slate-200 flex items-center justify-center">
                <img
                  src={resolveMediaUrl(selectedProduct.image_url) || ""}
                  alt={selectedProduct.title}
                  className="h-full w-full object-contain p-2"
                />
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-red-50 text-[#E12626] px-2.5 py-0.5 text-[11px] font-bold">
                  {selectedProduct.category}
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    selectedProduct.stock_qty > 0
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {selectedProduct.stock_qty > 0
                    ? `موجود (${selectedProduct.stock_qty.toLocaleString("fa-IR")} عدد)`
                    : "ناموجود"}
                </span>
              </div>

              {(selectedProduct.description || selectedProduct.summary) && (
                <p className="text-xs text-slate-600 leading-6 whitespace-pre-line">
                  {selectedProduct.description || selectedProduct.summary}
                </p>
              )}

              {selectedProduct.variants.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-bold text-slate-500">
                    انتخاب سایز / مدل:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedProduct.variants.map((variant) => (
                      <button
                        key={variant}
                        type="button"
                        onClick={() => setSelectedVariant(variant)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                          selectedVariant === variant
                            ? "bg-[#262B30] text-amber-300 border-[#262B30]"
                            : "bg-white text-slate-700 border-slate-300 hover:border-[#E12626]"
                        }`}
                      >
                        {variant}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">قیمت:</span>
                <div className="text-left">
                  {selectedProduct.compare_at_price &&
                    selectedProduct.compare_at_price > selectedProduct.price && (
                      <div className="text-[10px] text-slate-400 line-through">
                        {formatToman(selectedProduct.compare_at_price)}
                      </div>
                    )}
                  <div className="text-sm font-black text-slate-900">
                    {selectedProduct.price > 0
                      ? formatToman(selectedProduct.price)
                      : "تماس بگیرید"}
                  </div>
                </div>
              </div>
            </div>

            {selectedProduct.stock_qty > 0 && (
              <QuickOrderBox
                productId={selectedProduct.id}
                variant={selectedVariant}
                maxStock={selectedProduct.stock_qty}
                onOrderSuccess={(newStock) => {
                  setSelectedProduct((prev) =>
                    prev ? { ...prev, stock_qty: newStock } : null
                  );
                  setProducts((prev) =>
                    prev.map((item) =>
                      item.id === selectedProduct.id
                        ? { ...item, stock_qty: newStock }
                        : item
                    )
                  );
                }}
              />
            )}

            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-950 leading-5">
              برای ثبت سفارش و هماهنگی، نام محصول
              {selectedVariant ? ` (${selectedVariant})` : ""} را از یکی از
              راه‌های زیر ارسال کنید:
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {phoneDigits && (
                <a
                  href={`tel:${phoneDigits}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E12626] hover:bg-red-700 text-white py-2.5 text-xs font-black transition"
                >
                  <Phone className="h-4 w-4" />
                  <span>تماس جهت سفارش</span>
                </a>
              )}
              {isSafeHref(settings.telegram_url) ? (
                <a
                  href={settings.telegram_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#262B30] hover:bg-slate-800 text-amber-300 py-2.5 text-xs font-black transition"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>سفارش در تلگرام</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProduct(null);
                    setActiveModal("contact");
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#262B30] hover:bg-slate-800 text-amber-300 py-2.5 text-xs font-black transition"
                >
                  <MessageSquare className="h-4 w-4" />
                  <span>اطلاعات پیام به مدیریت</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* مودال‌های دسترسی سریع */}
      {activeModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-[#262B30]">
                {activeModal === "register" &&
                  `ثبت‌نام ${activeTermTitle} و تعیین سطح`}
                {activeModal === "classes" &&
                  `برنامه کلاس‌ها و ظرفیت ${activeTermTitle}`}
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

                  <div className="space-y-1.5">
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="کد معرف (اختیاری — جهت تخفیف عضو جدید)"
                      value={regForm.referral_code}
                      onChange={(e) =>
                        setRegForm((f) => ({
                          ...f,
                          referral_code: e.target.value.toUpperCase(),
                        }))
                      }
                      className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-2.5 text-xs font-mono uppercase text-left"
                    />

                    {referralInfo?.valid && (
                      <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-bold text-emerald-900">
                        <Gift className="h-4 w-4 text-emerald-700 shrink-0" />
                        <span>
                          معرف معتبر: {referralInfo.partnerName}
                          {referralInfo.newMemberDiscount &&
                          referralInfo.newMemberDiscount.value > 0
                            ? ` • شامل ${
                                referralInfo.newMemberDiscount.type === "fixed"
                                  ? formatToman(
                                      referralInfo.newMemberDiscount.value
                                    )
                                  : `${referralInfo.newMemberDiscount.value.toLocaleString("fa-IR")}٪`
                              } تخفیف اولین ثبت‌نام`
                            : ""}
                        </span>
                      </div>
                    )}

                    {referralInfo && !referralInfo.valid && (
                      <p className="text-[11px] font-bold text-rose-700 px-1">
                        کد معرف واردشده معتبر یا فعال نیست.
                      </p>
                    )}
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
                    خطا در دریافت لیست کلاس‌ها. لطفاً ویوی
                    public_active_classes_view را بررسی کنید.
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
                      href={`tel:${phoneDigits}`}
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
