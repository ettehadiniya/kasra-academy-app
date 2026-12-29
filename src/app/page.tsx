import type { Metadata } from "next";
import { createClient } from "@supabase/supabase-js";
import HomePageClient, {
  type BannerSlide,
  type ClassItem,
  type CoachItem,
  type HomeInitialData,
  type HomeProduct,
  type PromoBannerCard,
  type PublicPodcast,
  type PublicResource,
  type SiteSettings,
  type TopXpAthlete,
} from "@/components/HomePageClient";
import HomeShowcaseExtras, {
  type HomeGalleryItem,
  type HomePartnerItem,
  type HomeReelItem,
  type HomeSponsorItem,
} from "@/components/HomeShowcaseExtras";

export const dynamic = "force-dynamic";

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://kasrasport.ir"
).replace(/\/+$/, "");

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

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

interface PublicActiveClassRow {
  class_code: string;
  class_title: string;
  schedule_days: string | null;
  schedule_time: string | null;
  location: string | null;
  capacity: number | null;
  term_title: string | null;
  enrolled_count: number | null;
  remaining_capacity: number | null;
}

interface RawBannerRow {
  id: string;
  title: string;
  subtitle?: string | null;
  image_url?: string | null;
  link_url?: string | null;
  placement?: string | null;
  badge_text?: string | null;
  cta_text?: string | null;
  alt_text?: string | null;
  sponsor_name?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
}

interface LoadedHomeBundle {
  initialData: HomeInitialData;
  reels: HomeReelItem[];
  gallery: HomeGalleryItem[];
  sponsors: HomeSponsorItem[];
  partners: HomePartnerItem[];
}

function safeInitial(value?: string | null, fallback = "ک"): string {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed.charAt(0) : fallback;
}

function numericCodeValue(code: string): number {
  const normalized = code
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
  const num = parseInt(normalized.replace(/\D/g, ""), 10);
  return Number.isNaN(num) ? Number.MAX_SAFE_INTEGER : num;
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

function parseVariants(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item ?? "").trim())
    .filter((v) => v.length > 0);
}

async function fetchCategorizedBanners(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any
): Promise<{
  promoCards: PromoBannerCard[];
  gallery: HomeGalleryItem[];
  sponsors: HomeSponsorItem[];
  partners: HomePartnerItem[];
}> {
  const fullRes = await supabase
    .from("banners")
    .select(
      "id, title, subtitle, image_url, link_url, placement, badge_text, cta_text, alt_text, sponsor_name, starts_at, ends_at"
    )
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false })
    .limit(80);

  if (!fullRes.error && Array.isArray(fullRes.data)) {
    const activeRows = (fullRes.data as RawBannerRow[]).filter((row) =>
      isWithinSchedule(row.starts_at, row.ends_at)
    );

    const gallery: HomeGalleryItem[] = [];
    const sponsors: HomeSponsorItem[] = [];
    const partners: HomePartnerItem[] = [];
    const promoCards: PromoBannerCard[] = [];

    for (const row of activeRows) {
      const place = String(row.placement || "").trim().toLowerCase();
      if (place === "home_gallery") {
        if (row.image_url) {
          gallery.push({
            id: row.id,
            title: row.title,
            subtitle: row.subtitle ?? null,
            image_url: row.image_url,
          });
        }
      } else if (place === "partner_exchange") {
        partners.push({
          id: row.id,
          title: row.title,
          subtitle: row.subtitle ?? null,
          image_url: row.image_url ?? null,
          link_url: row.link_url ?? null,
        });
      } else if (
        place === "sponsor_mid" ||
        place === "sponsor_top" ||
        Boolean(row.sponsor_name?.trim())
      ) {
        sponsors.push({
          id: row.id,
          title: row.title,
          subtitle: row.subtitle ?? null,
          sponsor_name: row.sponsor_name ?? null,
          badge_text: row.badge_text ?? null,
          cta_text: row.cta_text ?? null,
          image_url: row.image_url ?? null,
          link_url: row.link_url ?? null,
        });
      } else {
        promoCards.push({
          id: row.id,
          title: row.title,
          subtitle: row.subtitle ?? null,
          image_url: row.image_url || "",
          link_url: row.link_url ?? null,
          placement: row.placement ?? null,
          badge: row.badge_text ?? null,
          cta_text: row.cta_text ?? null,
          alt_text: row.alt_text ?? null,
          sponsor_name: row.sponsor_name ?? null,
          starts_at: row.starts_at ?? null,
          ends_at: row.ends_at ?? null,
        } as PromoBannerCard);
      }
    }

    return {
      promoCards: promoCards.slice(0, 10),
      gallery: gallery.slice(0, 24),
      sponsors: sponsors.slice(0, 12),
      partners: partners.slice(0, 20),
    };
  }

  return { promoCards: [], gallery: [], sponsors: [], partners: [] };
}

async function loadInitialHomeData(): Promise<LoadedHomeBundle> {
  const fallback: LoadedHomeBundle = {
    initialData: {
      hydratedFromServer: false,
      banners: DEFAULT_BANNERS,
      promoCards: [],
      classes: [],
      classesError: false,
      activeTermTitle: "ترم جاری",
      coaches: DEFAULT_COACHES,
      topXp: [],
      podcasts: [],
      resources: [],
      products: [],
      settings: DEFAULT_SETTINGS,
    },
    reels: [],
    gallery: [],
    sponsors: [],
    partners: [],
  };

  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    "";

  if (!url || !anonKey) {
    return fallback;
  }

  try {
    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const [
      bRes,
      cRes,
      coRes,
      acadRes,
      siteRes,
      xpRes,
      podRes,
      resRes,
      prodRes,
      reelRes,
      bannerBundle,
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
        .select("id, title, category, description, audio_url, duration_label")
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
      supabase
        .from("media_library")
        .select("id, title, description, media_url, cover_url")
        .eq("is_active", true)
        .eq("media_type", "video")
        .eq("category", "home_reel")
        .order("created_at", { ascending: false })
        .limit(12),
      fetchCategorizedBanners(supabase),
    ]);

    const banners: BannerSlide[] =
      !bRes.error && Array.isArray(bRes.data) && bRes.data.length > 0
        ? bRes.data.map((row, idx) => ({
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
        : DEFAULT_BANNERS;

    let classes: ClassItem[] = [];
    let classesError = false;
    let activeTermTitle = "ترم جاری";

    if (!cRes.error && Array.isArray(cRes.data)) {
      classes = (cRes.data as PublicActiveClassRow[])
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

      const detected = classes.find((c) => c.termTitle)?.termTitle;
      if (detected) activeTermTitle = detected;
    } else {
      classesError = true;
    }

    const coaches: CoachItem[] =
      !coRes.error && Array.isArray(coRes.data) && coRes.data.length > 0
        ? coRes.data
            .filter((row) => Boolean(row?.full_name))
            .map((row) => ({
              name: String(row.full_name),
              role: String(row?.role_title ?? ""),
              specialty: String(row?.specialty ?? ""),
              initials: safeInitial(row.full_name, "ک"),
              avatarUrl: row?.avatar_url || null,
            }))
        : DEFAULT_COACHES;

    const topXp: TopXpAthlete[] =
      !xpRes.error && Array.isArray(xpRes.data)
        ? (xpRes.data as TopXpAthlete[])
        : [];
    const podcasts: PublicPodcast[] =
      !podRes.error && Array.isArray(podRes.data)
        ? (podRes.data as PublicPodcast[])
        : [];
    const resources: PublicResource[] =
      !resRes.error && Array.isArray(resRes.data)
        ? (resRes.data as PublicResource[])
        : [];

    const products: HomeProduct[] =
      !prodRes.error && Array.isArray(prodRes.data)
        ? prodRes.data.map((p) => ({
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
        : [];

    const reels: HomeReelItem[] =
      !reelRes.error && Array.isArray(reelRes.data)
        ? (reelRes.data as HomeReelItem[]).filter((r) => Boolean(r.media_url))
        : [];

    const acad = !acadRes.error ? acadRes.data : null;
    const site = !siteRes.error ? siteRes.data : null;

    const settings: SiteSettings = {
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
    };

    return {
      initialData: {
        hydratedFromServer: true,
        banners,
        promoCards: bannerBundle.promoCards,
        classes,
        classesError,
        activeTermTitle,
        coaches: coaches.length > 0 ? coaches : DEFAULT_COACHES,
        topXp,
        podcasts,
        resources,
        products,
        settings,
      },
      reels,
      gallery: bannerBundle.gallery,
      sponsors: bannerBundle.sponsors,
      partners: bannerBundle.partners,
    };
  } catch {
    return fallback;
  }
}

export default async function HomePage() {
  const { initialData, reels, gallery, sponsors, partners } =
    await loadInitialHomeData();

  const productsJsonLd =
    initialData.products.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "فروشگاه تجهیزات آکادمی بسکتبال کسری",
          itemListElement: initialData.products.slice(0, 12).map((p, i) => ({
            "@type": "ListItem",
            position: i + 1,
            item: {
              "@type": "Product",
              name: p.title,
              category: p.category,
              description: p.summary || p.description || p.title,
              url: `${SITE_URL}/#shop`,
              ...(p.price > 0
                ? {
                    offers: {
                      "@type": "Offer",
                      priceCurrency: "IRR",
                      price: p.price * 10,
                      availability:
                        p.stock_qty > 0
                          ? "https://schema.org/InStock"
                          : "https://schema.org/OutOfStock",
                    },
                  }
                : {}),
            },
          })),
        }
      : null;

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: "شرایط ثبت‌نام و رده‌های سنی کلاس بسکتبال در آکادمی کسری چیست؟",
        acceptedAnswer: {
          "@type": "Answer",
          text: "آکادمی بسکتبال کسری نیشابور از رده‌های سنی پایه و نونهالان تا نوجوانان و جوانان، هنرجو می‌پذیرد. پیش از قرار گرفتن در کلاس، یک جلسه تعیین سطح برگزار می‌شود تا ورزشکار بر اساس سن، آمادگی جسمانی و سطح مهارت در گروه مناسب قرار بگیرد.",
        },
      },
      {
        "@type": "Question",
        name: "محل برگزاری کلاس‌های آموزش بسکتبال آکادمی کسری کجاست؟",
        acceptedAnswer: {
          "@type": "Answer",
          text: "تمرین‌های رسمی و کمپ‌های مهارت‌آموزی فردی آکادمی بسکتبال کسری در نیشابور، سالن ورزشی وکیلی ۹۹ زیر نظر کادر فنی مجرب برگزار می‌شود.",
        },
      },
      {
        "@type": "Question",
        name: "تفاوت آکادمی بسکتبال کسری با سایر کلاس‌های بسکتبال نیشابور چیست؟",
        acceptedAnswer: {
          "@type": "Answer",
          text: "علاوه بر آموزش اصولی و استاندارد بسکتبال در ۵ سطح مهارتی، تمام ورزشکاران و والدین از طریق سامانه هوشمند kasrasport.ir به حضور و غیاب لحظه‌ای، کارنامه مهارتی ۳۶۰ درجه، پایش رشد جسمانی و تمرینات خانگی دسترسی دارند.",
        },
      },
      {
        "@type": "Question",
        name: "چگونه از زمان‌بندی، ظرفیت و شهریه ترم جدید مطلع شوم؟",
        acceptedAnswer: {
          "@type": "Answer",
          text: "از بخش کلاس‌ها و ظرفیت در صفحه اصلی می‌توانید برنامه روزها، ساعات و ظرفیت باقی‌مانده هر کد کلاسی را مشاهده کنید یا از طریق دکمه ثبت‌نام ترم و شماره ۰۹۱۵۰۱۰۰۹۳۵ مشاوره بگیرید.",
        },
      },
      {
        "@type": "Question",
        name: "آیا برای ثبت‌نام نیاز به داشتن تجهیزات یا توپ شخصی است؟",
        acceptedAnswer: {
          "@type": "Answer",
          text: "برای شروع و جلسه تعیین سطح، لباس ورزشی راحت و کفش سالنی مناسب کافی است. پس از ثبت‌نام، در صورت نیاز به توپ استاندارد، لباس تمرینی یا تجهیزات کمکی می‌توانید از بخش فروشگاه تجهیزات در همین صفحه استعلام و سفارش دهید.",
        },
      },
    ],
  };

  return (
    <>
      {productsJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(productsJsonLd).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <HomePageClient initialData={initialData} />
      <HomeShowcaseExtras
        reels={reels}
        gallery={gallery}
        sponsors={sponsors}
        partners={partners}
      />
    </>
  );
}
