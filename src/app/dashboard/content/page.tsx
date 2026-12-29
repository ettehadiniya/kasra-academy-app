"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import AdminHomeLayoutManager from "@/components/AdminHomeLayoutManager";
import {
  ChevronRight,
  Image as ImageIcon,
  Images,
  Bell,
  Trophy,
  BookOpen,
  Plus,
  Trash2,
  Upload,
  Send,
  AlertTriangle,
  MessageCircle,
  CheckCircle2,
  AlertCircle,
  Megaphone,
  Sparkles,
  Film,
  Handshake,
  Power,
  LayoutList,
} from "lucide-react";

type TabKey =
  | "banners"
  | "sponsors"
  | "reels"
  | "gallery"
  | "partners"
  | "layout"
  | "notifications"
  | "events"
  | "resources";

interface BannerRow {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string;
  link_url: string | null;
  sort_order: number;
  is_active: boolean;
  placement?: string | null;
  badge_text?: string | null;
  cta_text?: string | null;
  sponsor_name?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
}

interface ReelRow {
  id: string;
  title: string;
  description: string | null;
  media_url: string;
  cover_url: string | null;
  is_active: boolean;
}

interface NotificationRow {
  id: string;
  title: string;
  message: string;
  category: string;
  target_scope: string;
  target_type?: string;
  target_class_id: string | null;
  target_user_id: string | null;
  created_at: string;
}

interface EventRow {
  id: string;
  title: string;
  event_type: string;
  event_date?: string | null;
  event_date_jalali?: string | null;
  location: string | null;
  description: string | null;
  is_active?: boolean;
  status?: string;
}

interface ResourceRow {
  id: string;
  title: string;
  category: string;
  summary: string | null;
  content_url: string | null;
  is_active: boolean;
}

interface SimpleClass {
  id: string;
  class_code: string | null;
  title: string;
}

interface SimpleProfile {
  id: string;
  full_name: string;
  phone: string | null;
  role: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function ContentManagementPage() {
  const [tab, setTab] = useState<TabKey>("banners");
  const [adminId, setAdminId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [banners, setBanners] = useState<BannerRow[]>([]);
  const [reels, setReels] = useState<ReelRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [classes, setClasses] = useState<SimpleClass[]>([]);
  const [profiles, setProfiles] = useState<SimpleProfile[]>([]);

  // فرم بنر عادی
  const [bannerTitle, setBannerTitle] = useState("");
  const [bannerSubtitle, setBannerSubtitle] = useState("");
  const [bannerLink, setBannerLink] = useState("");
  const [bannerImageUrl, setBannerImageUrl] = useState("");
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [savingBanner, setSavingBanner] = useState(false);

  // فرم اسپانسر
  const [spTitle, setSpTitle] = useState("");
  const [spName, setSpName] = useState("");
  const [spSubtitle, setSpSubtitle] = useState("");
  const [spBadge, setSpBadge] = useState("حامی مالی");
  const [spCta, setSpCta] = useState("مشاهده پیشنهاد");
  const [spLink, setSpLink] = useState("");
  const [spImageUrl, setSpImageUrl] = useState("");
  const [spFile, setSpFile] = useState<File | null>(null);
  const [spEndsAt, setSpEndsAt] = useState("");
  const [savingSponsor, setSavingSponsor] = useState(false);

  // فرم ویدیوهای صفحه اول (آپلود مستقیم MP4 یا لینک)
  const [reelTitle, setReelTitle] = useState("");
  const [reelDesc, setReelDesc] = useState("");
  const [reelMediaUrl, setReelMediaUrl] = useState("");
  const [reelVideoFile, setReelVideoFile] = useState<File | null>(null);
  const [reelCoverUrl, setReelCoverUrl] = useState("");
  const [reelCoverFile, setReelCoverFile] = useState<File | null>(null);
  const [savingReel, setSavingReel] = useState(false);

  // فرم آلبوم تصاویر صفحه اول
  const [galleryTitle, setGalleryTitle] = useState("");
  const [gallerySubtitle, setGallerySubtitle] = useState("");
  const [galleryImageUrl, setGalleryImageUrl] = useState("");
  const [galleryFile, setGalleryFile] = useState<File | null>(null);
  const [savingGallery, setSavingGallery] = useState(false);

  // فرم سایت‌های همکار (تبادل لینک)
  const [partnerTitle, setPartnerTitle] = useState("");
  const [partnerSubtitle, setPartnerSubtitle] = useState("");
  const [partnerLink, setPartnerLink] = useState("");
  const [partnerLogoUrl, setPartnerLogoUrl] = useState("");
  const [partnerLogoFile, setPartnerLogoFile] = useState<File | null>(null);
  const [savingPartner, setSavingPartner] = useState(false);

  // فرم نوتیفیکیشن
  const [notifTitle, setNotifTitle] = useState("");
  const [notifMsg, setNotifMsg] = useState("");
  const [notifCategory, setNotifCategory] = useState("general");
  const [notifScope, setNotifScope] = useState("all");
  const [notifClassId, setNotifClassId] = useState("");
  const [notifUserId, setNotifUserId] = useState("");
  const [savingNotif, setSavingNotif] = useState(false);

  // فرم مسابقات و رویدادها
  const [eventTitle, setEventTitle] = useState("");
  const [eventType, setEventType] = useState("friendly_match");
  const [eventDate, setEventDate] = useState("");
  const [eventLocation, setEventLocation] = useState("سالن وکیلی ۹۹");
  const [eventDesc, setEventDesc] = useState("");
  const [savingEvent, setSavingEvent] = useState(false);

  // فرم منابع آموزشی
  const [resTitle, setResTitle] = useState("");
  const [resCategory, setResCategory] = useState("skill");
  const [resSummary, setResSummary] = useState("");
  const [resUrl, setResUrl] = useState("");
  const [savingRes, setSavingRes] = useState(false);

  function showNotice(type: "success" | "error", text: string) {
    setStatusMsg({ type, text });
  }

  async function uploadToBannersBucket(file: File, prefix: string) {
    const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const filePath = `${prefix}_${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("banners")
      .upload(filePath, file, { upsert: true });
    if (upErr) throw new Error(upErr.message);
    const { data: pub } = supabase.storage
      .from("banners")
      .getPublicUrl(filePath);
    return pub.publicUrl;
  }

  async function loadAll() {
    const [bRes, reelRes, nRes, eRes, rRes, cRes, pRes] = await Promise.all([
      supabase
        .from("banners")
        .select("*")
        .order("sort_order")
        .order("created_at", { ascending: false }),
      supabase
        .from("media_library")
        .select("id, title, description, media_url, cover_url, is_active")
        .eq("media_type", "video")
        .eq("category", "home_reel")
        .order("created_at", { ascending: false }),
      supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(40),
      supabase
        .from("events")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("resources")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("classes")
        .select("id, class_code, title")
        .order("class_code"),
      supabase
        .from("profiles")
        .select("id, full_name, phone, role")
        .eq("is_active", true)
        .order("full_name"),
    ]);

    if (bRes.data) setBanners(bRes.data as BannerRow[]);
    if (reelRes.data) setReels(reelRes.data as ReelRow[]);
    if (nRes.data) setNotifications(nRes.data as NotificationRow[]);
    if (eRes.data) setEvents(eRes.data as EventRow[]);
    if (rRes.data) setResources(rRes.data as ResourceRow[]);
    if (cRes.data) setClasses(cRes.data as SimpleClass[]);
    if (pRes.data) setProfiles(pRes.data as SimpleProfile[]);
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem("kasra_user");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.id && UUID_REGEX.test(String(parsed.id))) {
          setAdminId(String(parsed.id));
        }
      }
    } catch {}
    void loadAll();
  }, []);

  const regularBanners = useMemo(
    () =>
      banners.filter(
        (b) =>
          b.placement !== "home_gallery" &&
          b.placement !== "partner_exchange" &&
          b.placement !== "sponsor_mid" &&
          b.placement !== "sponsor_top" &&
          !b.sponsor_name
      ),
    [banners]
  );

  const sponsorBanners = useMemo(
    () =>
      banners.filter(
        (b) =>
          b.placement === "sponsor_mid" ||
          b.placement === "sponsor_top" ||
          Boolean(b.sponsor_name)
      ),
    [banners]
  );

  const galleryBanners = useMemo(
    () => banners.filter((b) => b.placement === "home_gallery"),
    [banners]
  );

  const partnerBanners = useMemo(
    () => banners.filter((b) => b.placement === "partner_exchange"),
    [banners]
  );

  // --- ذخیره بنر عادی ---
  async function handleSaveBanner(e: React.FormEvent) {
    e.preventDefault();
    setSavingBanner(true);
    setStatusMsg(null);
    try {
      let finalUrl = bannerImageUrl.trim();
      if (bannerFile) {
        finalUrl = await uploadToBannersBucket(bannerFile, "banner");
      }
      if (!finalUrl) {
        throw new Error(
          "لطفاً تصویر بنر را آپلود کنید یا لینک تصویر را وارد نمایید."
        );
      }

      const { error } = await supabase.from("banners").insert({
        title: bannerTitle.trim(),
        subtitle: bannerSubtitle.trim() || null,
        image_url: finalUrl,
        link_url: bannerLink.trim() || null,
        placement: "home_promo",
        is_active: true,
      });
      if (error) throw new Error(error.message);

      setBannerTitle("");
      setBannerSubtitle("");
      setBannerLink("");
      setBannerImageUrl("");
      setBannerFile(null);
      showNotice("success", "بنر با موفقیت در صفحه اصلی منتشر شد.");
      await loadAll();
    } catch (err) {
      showNotice(
        "error",
        "خطا در ثبت بنر: " + (err instanceof Error ? err.message : "نامشخص")
      );
    } finally {
      setSavingBanner(false);
    }
  }

  // --- ذخیره بنر اسپانسر ---
  async function handleSaveSponsor(e: React.FormEvent) {
    e.preventDefault();
    setSavingSponsor(true);
    setStatusMsg(null);
    try {
      let finalUrl = spImageUrl.trim();
      if (spFile) {
        finalUrl = await uploadToBannersBucket(spFile, "sponsor");
      }

      const { error } = await supabase.from("banners").insert({
        title: spTitle.trim(),
        sponsor_name: spName.trim() || spTitle.trim(),
        subtitle: spSubtitle.trim() || null,
        badge_text: spBadge.trim() || "حامی مالی",
        cta_text: spCta.trim() || "مشاهده پیشنهاد",
        image_url: finalUrl || "",
        link_url: spLink.trim() || null,
        placement: "sponsor_mid",
        ends_at: spEndsAt ? new Date(`${spEndsAt}T23:59:59Z`).toISOString() : null,
        is_active: true,
      });
      if (error) throw new Error(error.message);

      setSpTitle("");
      setSpName("");
      setSpSubtitle("");
      setSpLink("");
      setSpImageUrl("");
      setSpFile(null);
      setSpEndsAt("");
      showNotice("success", "بنر اسپانسر با موفقیت در صفحه اصلی فعال شد.");
      await loadAll();
    } catch (err) {
      showNotice(
        "error",
        "خطا در ثبت اسپانسر: " + (err instanceof Error ? err.message : "نامشخص")
      );
    } finally {
      setSavingSponsor(false);
    }
  }

  // --- ذخیره ویدیو معرفی بازیکن / صحنه جذاب (آپلود مستقیم MP4 یا لینک) ---
  async function handleSaveReel(e: React.FormEvent) {
    e.preventDefault();
    if (!reelTitle.trim()) return;
    setSavingReel(true);
    setStatusMsg(null);

    try {
      let finalMediaUrl = reelMediaUrl.trim();

      if (reelVideoFile) {
        const maxMb = 45;
        if (reelVideoFile.size > maxMb * 1024 * 1024) {
          throw new Error(`حجم فایل ویدیو نباید بیشتر از ${maxMb} مگابایت باشد.`);
        }
        const ext =
          reelVideoFile.name.split(".").pop()?.toLowerCase() || "mp4";
        const filePath = `reel_${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("reels")
          .upload(filePath, reelVideoFile, {
            upsert: true,
            contentType: reelVideoFile.type || "video/mp4",
          });
        if (upErr) throw new Error(upErr.message);

        const { data: pub } = supabase.storage
          .from("reels")
          .getPublicUrl(filePath);
        finalMediaUrl = pub.publicUrl;
      }

      if (!finalMediaUrl) {
        throw new Error(
          "لطفاً یک فایل ویدیویی MP4 آپلود کنید یا لینک ویدیو را وارد نمایید."
        );
      }

      let finalCover = reelCoverUrl.trim();
      if (reelCoverFile) {
        finalCover = await uploadToBannersBucket(reelCoverFile, "reel_cover");
      }

      const { error } = await supabase.from("media_library").insert({
        title: reelTitle.trim(),
        description: reelDesc.trim() || null,
        media_type: "video",
        category: "home_reel",
        media_url: finalMediaUrl,
        cover_url: finalCover || null,
        is_active: true,
      });
      if (error) throw new Error(error.message);

      setReelTitle("");
      setReelDesc("");
      setReelMediaUrl("");
      setReelVideoFile(null);
      setReelCoverUrl("");
      setReelCoverFile(null);
      showNotice("success", "ویدیو با موفقیت در ویترین صفحه اصلی منتشر شد.");
      await loadAll();
    } catch (err) {
      showNotice(
        "error",
        "خطا در ثبت ویدیو: " + (err instanceof Error ? err.message : "نامشخص")
      );
    } finally {
      setSavingReel(false);
    }
  }

  // --- ذخیره تصویر آلبوم صفحه اول ---
  async function handleSaveGallery(e: React.FormEvent) {
    e.preventDefault();
    setSavingGallery(true);
    setStatusMsg(null);
    try {
      let finalUrl = galleryImageUrl.trim();
      if (galleryFile) {
        finalUrl = await uploadToBannersBucket(galleryFile, "gallery");
      }
      if (!finalUrl) {
        throw new Error(
          "لطفاً تصویر را آپلود کنید یا لینک مستقیم تصویر را وارد نمایید."
        );
      }

      const { error } = await supabase.from("banners").insert({
        title: galleryTitle.trim() || "تصویر آکادمی کسری",
        subtitle: gallerySubtitle.trim() || null,
        image_url: finalUrl,
        placement: "home_gallery",
        is_active: true,
      });
      if (error) throw new Error(error.message);

      setGalleryTitle("");
      setGallerySubtitle("");
      setGalleryImageUrl("");
      setGalleryFile(null);
      showNotice("success", "تصویر با موفقیت به آلبوم صفحه اصلی اضافه شد.");
      await loadAll();
    } catch (err) {
      showNotice(
        "error",
        "خطا در ثبت تصویر آلبوم: " +
          (err instanceof Error ? err.message : "نامشخص")
      );
    } finally {
      setSavingGallery(false);
    }
  }

  // --- ذخیره سایت همکار (تبادل لینک) ---
  async function handleSavePartner(e: React.FormEvent) {
    e.preventDefault();
    if (!partnerTitle.trim() || !partnerLink.trim()) return;
    setSavingPartner(true);
    setStatusMsg(null);
    try {
      let finalLogo = partnerLogoUrl.trim();
      if (partnerLogoFile) {
        finalLogo = await uploadToBannersBucket(partnerLogoFile, "partner");
      }

      const { error } = await supabase.from("banners").insert({
        title: partnerTitle.trim(),
        subtitle: partnerSubtitle.trim() || null,
        image_url: finalLogo || "",
        link_url: partnerLink.trim(),
        placement: "partner_exchange",
        is_active: true,
      });
      if (error) throw new Error(error.message);

      setPartnerTitle("");
      setPartnerSubtitle("");
      setPartnerLink("");
      setPartnerLogoUrl("");
      setPartnerLogoFile(null);
      showNotice("success", "سایت همکار با موفقیت به بخش تبادل لینک اضافه شد.");
      await loadAll();
    } catch (err) {
      showNotice(
        "error",
        "خطا در ثبت سایت همکار: " +
          (err instanceof Error ? err.message : "نامشخص")
      );
    } finally {
      setSavingPartner(false);
    }
  }

  async function handleToggleActive(
    table: "banners" | "media_library",
    id: string,
    current: boolean
  ) {
    const { error } = await supabase
      .from(table)
      .update({ is_active: !current })
      .eq("id", id);
    if (error) {
      showNotice("error", "خطا در تغییر وضعیت: " + error.message);
      return;
    }
    await loadAll();
  }

  // --- ارسال نوتیفیکیشن ---
  async function handleSendNotification(e: React.FormEvent) {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMsg.trim()) return;
    setSavingNotif(true);
    setStatusMsg(null);

    const mappedTargetType =
      notifScope === "class"
        ? "class"
        : notifScope === "user"
        ? "individual"
        : "all";

    const { error } = await supabase.from("notifications").insert({
      title: notifTitle.trim(),
      message: notifMsg.trim(),
      category: notifCategory,
      target_type: mappedTargetType,
      target_scope: notifScope,
      target_class_id:
        notifScope === "class" && notifClassId ? notifClassId : null,
      target_user_id: notifScope === "user" && notifUserId ? notifUserId : null,
      sender_id: adminId,
      is_active: true,
    });

    setSavingNotif(false);

    if (error) {
      showNotice("error", "خطا در ارسال اعلان: " + error.message);
      return;
    }

    setNotifTitle("");
    setNotifMsg("");
    showNotice("success", "اعلان با موفقیت ارسال شد.");
    await loadAll();
  }

  function fillTuitionWarningTemplate() {
    setNotifCategory("tuition_warning");
    setNotifTitle("یادآوری تسویه شهریه ترم");
    setNotifMsg(
      "ولی محترم، لطفاً نسبت به تسویه مانده شهریه ترم جاری و ارسال تصویر رسید از بخش داشبورد اقدام فرمایید. با تشکر — آکادمی بسکتبال کسری"
    );
  }

  // --- ذخیره رویداد / مسابقه ---
  async function handleSaveEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!eventTitle.trim()) return;
    setSavingEvent(true);
    setStatusMsg(null);

    const todayIso = new Date().toISOString().slice(0, 10);
    const cleanLocation = eventLocation.trim() || "سالن وکیلی ۹۹";
    const cleanJalali = eventDate.trim() || null;
    const cleanDesc = eventDesc.trim() || null;

    const fullPayload = {
      title: eventTitle.trim(),
      event_type: eventType,
      event_date: todayIso,
      event_date_jalali: cleanJalali,
      location: cleanLocation,
      description: cleanDesc,
      is_public: true,
      is_active: true,
      status: "open",
      created_by: adminId,
    };

    let { error } = await supabase.from("events").insert(fullPayload);

    if (error && /column|schema cache/i.test(error.message)) {
      const descWithDate = [
        cleanJalali ? `تاریخ: ${cleanJalali}` : null,
        cleanDesc,
      ]
        .filter(Boolean)
        .join(" — ");

      const fallbackRes = await supabase.from("events").insert({
        title: eventTitle.trim(),
        event_type: eventType,
        event_date: todayIso,
        location: cleanLocation,
        description: descWithDate || null,
        is_public: true,
        status: "open",
        created_by: adminId,
      });
      error = fallbackRes.error;
    }

    setSavingEvent(false);

    if (error) {
      showNotice("error", "خطا در ثبت رویداد: " + error.message);
      return;
    }

    setEventTitle("");
    setEventDate("");
    setEventLocation("سالن وکیلی ۹۹");
    setEventDesc("");
    showNotice("success", "مسابقه / رویداد با موفقیت ثبت شد.");
    await loadAll();
  }

  // --- ذخیره منبع آموزشی ---
  async function handleSaveResource(e: React.FormEvent) {
    e.preventDefault();
    if (!resTitle.trim()) return;
    setSavingRes(true);
    setStatusMsg(null);

    const { error } = await supabase.from("resources").insert({
      title: resTitle.trim(),
      category: resCategory,
      summary: resSummary.trim() || null,
      content_url: resUrl.trim() || null,
      is_active: true,
    });

    setSavingRes(false);

    if (error) {
      showNotice("error", "خطا در ثبت منبع آموزشی: " + error.message);
      return;
    }

    setResTitle("");
    setResSummary("");
    setResUrl("");
    showNotice("success", "منبع آموزشی با موفقیت منتشر شد.");
    await loadAll();
  }

  async function handleDelete(
    table:
      | "banners"
      | "media_library"
      | "notifications"
      | "events"
      | "resources",
    id: string
  ) {
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) {
      showNotice("error", "خطا در حذف مورد: " + error.message);
      return;
    }
    showNotice("success", "مورد انتخاب‌شده با موفقیت حذف شد.");
    await loadAll();
  }

  const selectedUserObj = profiles.find((p) => p.id === notifUserId);
  const waPhone = selectedUserObj?.phone?.replace(/^0/, "98") || "";
  const waHref = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(
        `${notifTitle}\n${notifMsg}`
      )}`
    : null;

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 pb-14">
      <header className="bg-slate-950 text-white p-4 border-b border-rose-900/40">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard"
              className="rounded-xl bg-white/10 hover:bg-white/20 p-2 transition"
            >
              <ChevronRight className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-sm font-black">
                مرکز مدیریت بنرها، آلبوم، اسپانسرها، ویدیوها و چیدمان صفحه اول
              </h1>
              <p className="text-[11px] text-slate-300">
                کنترل کامل محتوای صفحه اصلی و اطلاع‌رسانی
              </p>
            </div>
          </div>

          <Link
            href="/dashboard/communications"
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/30 px-3 py-1.5 text-xs font-bold text-amber-200 transition"
          >
            <Megaphone className="h-3.5 w-3.5" />
            <span>جشنواره‌ها و ثبت‌نامی‌ها</span>
          </Link>
        </div>
      </header>

      <div className="max-w-5xl mx-auto p-4 space-y-4">
        {statusMsg && (
          <div
            className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-bold ${
              statusMsg.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            {statusMsg.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* تب‌ها */}
        <nav className="flex flex-wrap gap-2 rounded-2xl bg-white p-2 border border-slate-200 shadow-sm">
          <button
            type="button"
            onClick={() => setTab("banners")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black ${
              tab === "banners"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <ImageIcon className="h-4 w-4" />
            بنرها ({regularBanners.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("gallery")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black ${
              tab === "gallery"
                ? "bg-slate-900 text-amber-300"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Images className="h-4 w-4" />
            آلبوم تصاویر ({galleryBanners.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("reels")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black ${
              tab === "reels"
                ? "bg-slate-900 text-amber-300"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Film className="h-4 w-4" />
            ویدیوهای صفحه اول ({reels.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("sponsors")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black ${
              tab === "sponsors"
                ? "bg-slate-900 text-amber-300"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Sparkles className="h-4 w-4" />
            اسپانسرها ({sponsorBanners.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("partners")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black ${
              tab === "partners"
                ? "bg-slate-900 text-amber-300"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Handshake className="h-4 w-4" />
            سایت‌های همکار ({partnerBanners.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("layout")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black ${
              tab === "layout"
                ? "bg-rose-900 text-amber-300"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            <LayoutList className="h-4 w-4" />
            چیدمان صفحه اول
          </button>
          <button
            type="button"
            onClick={() => setTab("notifications")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black ${
              tab === "notifications"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Bell className="h-4 w-4" />
            اعلان‌ها ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("events")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black ${
              tab === "events"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Trophy className="h-4 w-4" />
            مسابقات ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("resources")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black ${
              tab === "resources"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            منابع ({resources.length})
          </button>
        </nav>

        {/* ۱. تب بنرهای عادی */}
        {tab === "banners" && (
          <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
            <form
              onSubmit={handleSaveBanner}
              className="space-y-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="عنوان بنر (مثلاً ثبت‌نام ترم زمستان)"
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="زیرعنوان کوتاه (اختیاری)"
                  value={bannerSubtitle}
                  onChange={(e) => setBannerSubtitle(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="لینک کلیک روی بنر (اختیاری)"
                  value={bannerLink}
                  onChange={(e) => setBannerLink(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="url"
                  placeholder="یا لینک مستقیم تصویر بنر (اختیاری)"
                  value={bannerImageUrl}
                  onChange={(e) => setBannerImageUrl(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <label className="sm:col-span-2 cursor-pointer flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-400 bg-white px-3 py-2.5 text-xs font-bold text-slate-700">
                  <Upload className="h-4 w-4 text-rose-800" />
                  <span className="truncate">
                    {bannerFile ? bannerFile.name : "آپلود مستقیم تصویر بنر"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setBannerFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={savingBanner}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {savingBanner ? "در حال آپلود..." : "انتشار بنر در صفحه اصلی"}
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {regularBanners.map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50"
                >
                  {b.image_url && (
                    <img
                      src={b.image_url}
                      alt={b.title}
                      className="h-32 w-full object-cover"
                    />
                  )}
                  <div className="p-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-black text-slate-900">
                        {b.title}
                      </div>
                      {b.subtitle && (
                        <div className="text-[11px] text-slate-500">
                          {b.subtitle}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleActive("banners", b.id, b.is_active)
                        }
                        className={`rounded-lg p-1.5 ${
                          b.is_active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                        title={b.is_active ? "فعال" : "غیرفعال"}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete("banners", b.id)}
                        className="rounded-lg bg-rose-100 p-1.5 text-rose-800 hover:bg-rose-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ۲. تب آلبوم تصاویر */}
        {tab === "gallery" && (
          <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
            <form
              onSubmit={handleSaveGallery}
              className="space-y-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="عنوان یا توضیح تصویر (مثلاً تمرین تیم نونهالان)"
                  value={galleryTitle}
                  onChange={(e) => setGalleryTitle(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="زیرعنوان یا تاریخ (مثلاً زمستان ۱۴۰۵ — اختیاری)"
                  value={gallerySubtitle}
                  onChange={(e) => setGallerySubtitle(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <label className="cursor-pointer flex items-center justify-center gap-2 rounded-xl border border-dashed border-rose-400 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-rose-50/40 transition">
                  <Upload className="h-4 w-4 text-rose-800 shrink-0" />
                  <span className="truncate">
                    {galleryFile
                      ? galleryFile.name
                      : "آپلود مستقیم عکس برای آلبوم"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      setGalleryFile(e.target.files?.[0] || null)
                    }
                    className="hidden"
                  />
                </label>
                <input
                  type="url"
                  placeholder="یا لینک مستقیم تصویر (اختیاری)"
                  value={galleryImageUrl}
                  onChange={(e) => setGalleryImageUrl(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={savingGallery}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {savingGallery
                  ? "در حال آپلود..."
                  : "افزودن به آلبوم صفحه اول"}
              </button>
            </form>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {galleryBanners.map((g) => (
                <div
                  key={g.id}
                  className={`rounded-xl border overflow-hidden bg-slate-50 ${
                    g.is_active ? "border-slate-200" : "border-slate-200 opacity-60"
                  }`}
                >
                  {g.image_url && (
                    <img
                      src={g.image_url}
                      alt={g.title}
                      className="h-28 w-full object-cover"
                    />
                  )}
                  <div className="p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 truncate">
                        {g.title}
                      </div>
                      {g.subtitle && (
                        <div className="text-[10px] text-slate-500 truncate">
                          {g.subtitle}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleActive("banners", g.id, g.is_active)
                        }
                        className={`rounded-lg p-1.5 ${
                          g.is_active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete("banners", g.id)}
                        className="rounded-lg bg-rose-100 p-1.5 text-rose-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ۳. تب اسپانسرها */}
        {tab === "sponsors" && (
          <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
            <form
              onSubmit={handleSaveSponsor}
              className="space-y-3 rounded-xl bg-amber-50/50 p-3.5 border border-amber-200"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="عنوان بنر تبلیغاتی (مثلاً تخفیف ۲۰٪ لوازم ورزشی)"
                  value={spTitle}
                  onChange={(e) => setSpTitle(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="نام اسپانسر / برند"
                  value={spName}
                  onChange={(e) => setSpName(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="توضیح کوتاه (اختیاری)"
                  value={spSubtitle}
                  onChange={(e) => setSpSubtitle(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="url"
                  placeholder="لینک سایت یا اینستاگرام اسپانسر"
                  value={spLink}
                  onChange={(e) => setSpLink(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="برچسب (مثلاً حامی مالی)"
                  value={spBadge}
                  onChange={(e) => setSpBadge(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="متن دکمه (مثلاً مشاهده پیشنهاد)"
                  value={spCta}
                  onChange={(e) => setSpCta(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="url"
                  placeholder="لینک تصویر بنر اسپانسر (اختیاری)"
                  value={spImageUrl}
                  onChange={(e) => setSpImageUrl(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="date"
                  value={spEndsAt}
                  onChange={(e) => setSpEndsAt(e.target.value)}
                  title="تاریخ انقضای خودکار (اختیاری)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <label className="sm:col-span-2 cursor-pointer flex items-center justify-center gap-2 rounded-xl border border-dashed border-amber-400 bg-white px-3 py-2.5 text-xs font-bold text-slate-700">
                  <Upload className="h-4 w-4 text-amber-700" />
                  <span className="truncate">
                    {spFile ? spFile.name : "آپلود مستقیم تصویر بنر اسپانسر"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setSpFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={savingSponsor}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-rose-900 text-amber-300 px-4 py-2 text-xs font-black disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {savingSponsor ? "در حال ذخیره..." : "فعال‌سازی بنر اسپانسر"}
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {sponsorBanners.map((b) => (
                <div
                  key={b.id}
                  className={`rounded-xl border overflow-hidden bg-slate-50 ${
                    b.is_active ? "border-amber-200" : "border-slate-200 opacity-60"
                  }`}
                >
                  {b.image_url && (
                    <img
                      src={b.image_url}
                      alt={b.title}
                      className="h-28 w-full object-cover"
                    />
                  )}
                  <div className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 truncate">
                        {b.title}
                      </div>
                      <div className="text-[11px] font-bold text-rose-800 truncate">
                        {b.sponsor_name}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleActive("banners", b.id, b.is_active)
                        }
                        className={`rounded-lg p-1.5 ${
                          b.is_active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete("banners", b.id)}
                        className="rounded-lg bg-rose-100 p-1.5 text-rose-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ۴. تب ویدیوهای صفحه اول (آپلود مستقیم MP4 یا لینک) */}
        {tab === "reels" && (
          <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
            <form
              onSubmit={handleSaveReel}
              className="space-y-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="عنوان ویدیو (مثلاً معرفی فرهان درودی یا صحنه برتر هفته)"
                  value={reelTitle}
                  onChange={(e) => setReelTitle(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="توضیح کوتاه زیر ویدیو (اختیاری)"
                  value={reelDesc}
                  onChange={(e) => setReelDesc(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />

                <label className="cursor-pointer flex items-center justify-center gap-2 rounded-xl border border-dashed border-rose-400 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-rose-50/40 transition">
                  <Upload className="h-4 w-4 text-rose-800 shrink-0" />
                  <span className="truncate">
                    {reelVideoFile
                      ? `${reelVideoFile.name} (${(
                          reelVideoFile.size /
                          (1024 * 1024)
                        ).toFixed(1)} MB)`
                      : "آپلود مستقیم فایل ویدیو (MP4 / WebM)"}
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={(e) =>
                      setReelVideoFile(e.target.files?.[0] || null)
                    }
                    className="hidden"
                  />
                </label>

                <input
                  type="url"
                  placeholder="یا لینک ویدیو (آپارات، یوتیوب یا MP4 — اختیاری)"
                  value={reelMediaUrl}
                  onChange={(e) => setReelMediaUrl(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />

                <label className="cursor-pointer flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-400 bg-white px-3 py-2.5 text-xs font-bold text-slate-700">
                  <Upload className="h-4 w-4 text-slate-700 shrink-0" />
                  <span className="truncate">
                    {reelCoverFile
                      ? reelCoverFile.name
                      : "آپلود تصویر کاور ویدیو (پیشنهادی)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      setReelCoverFile(e.target.files?.[0] || null)
                    }
                    className="hidden"
                  />
                </label>

                <input
                  type="url"
                  placeholder="یا لینک تصویر کاور ویدیو (اختیاری)"
                  value={reelCoverUrl}
                  onChange={(e) => setReelCoverUrl(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>

              <p className="text-[10px] text-slate-500">
                برای سرعت بارگذاری بالا در موبایل، پیشنهاد می‌شود حجم ویدیوهای MP4 زیر ۱۵ تا ۲۰ مگابایت باشد.
              </p>

              <button
                type="submit"
                disabled={savingReel}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {savingReel
                  ? "در حال آپلود و ثبت ویدیو..."
                  : "انتشار ویدیو در صفحه اول"}
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {reels.map((r) => (
                <div
                  key={r.id}
                  className={`rounded-xl border overflow-hidden bg-slate-50 ${
                    r.is_active ? "border-slate-200" : "border-slate-200 opacity-60"
                  }`}
                >
                  {r.cover_url && (
                    <img
                      src={r.cover_url}
                      alt={r.title}
                      className="h-28 w-full object-cover"
                    />
                  )}
                  <div className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 truncate">
                        {r.title}
                      </div>
                      {r.description && (
                        <div className="text-[11px] text-slate-500 truncate">
                          {r.description}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleToggleActive("media_library", r.id, r.is_active)
                        }
                        className={`rounded-lg p-1.5 ${
                          r.is_active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete("media_library", r.id)}
                        className="rounded-lg bg-rose-100 p-1.5 text-rose-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ۵. تب سایت‌های همکار (تبادل لینک) */}
        {tab === "partners" && (
          <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
            <form
              onSubmit={handleSavePartner}
              className="space-y-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="نام سایت یا مجموعه همکار"
                  value={partnerTitle}
                  onChange={(e) => setPartnerTitle(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="url"
                  required
                  placeholder="آدرس کامل سایت همکار (https://...)"
                  value={partnerLink}
                  onChange={(e) => setPartnerLink(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="زمینه فعالیت کوتاه (اختیاری)"
                  value={partnerSubtitle}
                  onChange={(e) => setPartnerSubtitle(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="url"
                  placeholder="لینک لوگوی همکار (اختیاری)"
                  value={partnerLogoUrl}
                  onChange={(e) => setPartnerLogoUrl(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <label className="sm:col-span-2 cursor-pointer flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-400 bg-white px-3 py-2.5 text-xs font-bold text-slate-700">
                  <Upload className="h-4 w-4 text-rose-800" />
                  <span className="truncate">
                    {partnerLogoFile
                      ? partnerLogoFile.name
                      : "آپلود مستقیم لوگوی همکار (اختیاری)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      setPartnerLogoFile(e.target.files?.[0] || null)
                    }
                    className="hidden"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={savingPartner}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-rose-900 text-white px-4 py-2 text-xs font-bold disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {savingPartner ? "در حال ثبت..." : "افزودن سایت همکار"}
              </button>
            </form>

            <div className="space-y-2">
              {partnerBanners.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {p.image_url && (
                      <img
                        src={p.image_url}
                        alt={p.title}
                        className="h-8 w-8 rounded object-contain bg-white border p-0.5 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 truncate">
                        {p.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {p.link_url}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleActive("banners", p.id, p.is_active)
                      }
                      className={`rounded-lg p-1.5 ${
                        p.is_active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete("banners", p.id)}
                      className="rounded-lg bg-rose-100 p-1.5 text-rose-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ۶. تب چیدمان صفحه اول */}
        {tab === "layout" && (
          <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm">
            <AdminHomeLayoutManager />
          </section>
        )}

        {/* ۷. تب اعلان‌ها */}
        {tab === "notifications" && (
          <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-black text-slate-900">
                ارسال اعلان هدفمند
              </h2>
              <button
                type="button"
                onClick={fillTuitionWarningTemplate}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 px-3 py-1.5 text-xs font-bold"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                قالب آماده هشدار تسویه شهریه
              </button>
            </div>

            <form
              onSubmit={handleSendNotification}
              className="space-y-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={notifScope}
                  onChange={(e) => setNotifScope(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="all">عمومی (همه کاربران داخل اپ)</option>
                  <option value="home">صفحه اصلی سایت (عمومی)</option>
                  <option value="class">اختصاصی یک کلاس</option>
                  <option value="user">خصوصی برای یک کاربر</option>
                </select>

                <select
                  value={notifCategory}
                  onChange={(e) => setNotifCategory(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="general">اطلاعیه عادی</option>
                  <option value="tuition_warning">هشدار تسویه شهریه</option>
                  <option value="event">رویداد / مسابقه</option>
                  <option value="urgent">فوری / لغو جلسه</option>
                </select>

                {notifScope === "class" && (
                  <select
                    required
                    value={notifClassId}
                    onChange={(e) => setNotifClassId(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">انتخاب کلاس...</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                )}

                {notifScope === "user" && (
                  <select
                    required
                    value={notifUserId}
                    onChange={(e) => setNotifUserId(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">انتخاب کاربر / ولی...</option>
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} ({p.phone || p.role})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <input
                type="text"
                required
                placeholder="عنوان اعلان"
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <textarea
                required
                rows={3}
                placeholder="متن پیام..."
                value={notifMsg}
                onChange={(e) => setNotifMsg(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={savingNotif}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {savingNotif ? "در حال ارسال..." : "ارسال اعلان در سامانه"}
                </button>
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    ارسال هم‌زمان در واتساپ
                  </a>
                )}
              </div>
            </form>

            <div className="space-y-2">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-slate-900">
                        {n.title}
                      </span>
                      <span className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                        {n.target_scope === "home"
                          ? "صفحه اصلی"
                          : n.target_scope === "class" ||
                            n.target_type === "class"
                          ? "کلاسی"
                          : n.target_scope === "user" ||
                            n.target_type === "individual"
                          ? "خصوصی"
                          : "عمومی"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">
                      {n.message}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete("notifications", n.id)}
                    className="rounded-lg bg-rose-100 p-1.5 text-rose-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ۸. تب مسابقات و رویدادها */}
        {tab === "events" && (
          <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
            <form
              onSubmit={handleSaveEvent}
              className="space-y-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="عنوان مسابقه یا رویداد"
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="friendly_match">مسابقه دوستانه / رسمی</option>
                  <option value="tournament">تورنمنت / جام</option>
                  <option value="festival">جشنواره مهارت</option>
                  <option value="shooting_contest">مسابقه شوت کسری</option>
                  <option value="camp">کمپ تخصصی</option>
                </select>
                <input
                  type="text"
                  placeholder="تاریخ شمسی (مثلاً 1405/10/15)"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="مکان برگزاری (مثلاً سالن وکیلی ۹۹)"
                  value={eventLocation}
                  onChange={(e) => setEventLocation(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
              <textarea
                rows={2}
                placeholder="توضیحات تکمیلی..."
                value={eventDesc}
                onChange={(e) => setEventDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={savingEvent}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {savingEvent ? "در حال ثبت..." : "ثبت رویداد"}
              </button>
            </form>

            <div className="space-y-2">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3"
                >
                  <div>
                    <div className="text-xs font-black text-slate-900">
                      {ev.title}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {ev.event_date_jalali ||
                        ev.event_date ||
                        "تاریخ متعاقباً اعلام می‌شود"}{" "}
                      | {ev.location || "سالن وکیلی ۹۹"}
                    </div>
                    {ev.description && (
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {ev.description}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete("events", ev.id)}
                    className="rounded-lg bg-rose-100 p-1.5 text-rose-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ۹. تب منابع آموزشی */}
        {tab === "resources" && (
          <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
            <form
              onSubmit={handleSaveResource}
              className="space-y-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="عنوان آموزش یا منبع"
                  value={resTitle}
                  onChange={(e) => setResTitle(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <select
                  value={resCategory}
                  onChange={(e) => setResCategory(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="skill">مهارت‌های فردی</option>
                  <option value="nutrition">تغذیه و ریکاوری</option>
                  <option value="mindset">روانشناسی ورزشی</option>
                  <option value="rules">قوانین بسکتبال</option>
                  <option value="video">ویدیو آموزشی</option>
                </select>
              </div>
              <input
                type="text"
                placeholder="لینک ویدیو / فایل / مقاله (اختیاری)"
                value={resUrl}
                onChange={(e) => setResUrl(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                placeholder="خلاصه یا متن آموزشی..."
                value={resSummary}
                onChange={(e) => setResSummary(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={savingRes}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {savingRes ? "در حال انتشار..." : "ثبت منبع آموزشی"}
              </button>
            </form>

            <div className="space-y-2">
              {resources.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3"
                >
                  <div>
                    <div className="text-xs font-black text-slate-900">
                      {r.title}
                    </div>
                    {r.summary && (
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {r.summary}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete("resources", r.id)}
                    className="rounded-lg bg-rose-100 p-1.5 text-rose-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
