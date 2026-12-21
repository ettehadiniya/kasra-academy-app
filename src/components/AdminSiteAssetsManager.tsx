"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { resolveMediaUrl } from "@/lib/media";
import {
  Image as ImageIcon,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Save,
  Megaphone,
  Type,
  Phone,
  SlidersHorizontal,
} from "lucide-react";

type AssetKey =
  | "logo_url"
  | "hero_bg_url"
  | "promo_banner_url"
  | "member_card_bg_url";

interface SiteSettingsState {
  logo_url: string | null;
  hero_bg_url: string | null;
  promo_banner_url: string | null;
  member_card_bg_url: string | null;
  announcement_enabled: boolean;
  announcement_text: string;
  hero_badge: string;
  hero_title: string;
  hero_subtitle: string;
  hero_cta_text: string;
  hero_cta_link: string;
  show_promo_banner: boolean;
  registration_open: boolean;
  contact_phone: string;
  telegram_url: string;
  instagram_url: string;
  gym_address: string;
}

const DEFAULT_SETTINGS: SiteSettingsState = {
  logo_url: null,
  hero_bg_url: null,
  promo_banner_url: null,
  member_card_bg_url: null,
  announcement_enabled: false,
  announcement_text: "",
  hero_badge: "ثبت‌نام ترم جدید آغاز شد",
  hero_title: "آکادمی بسکتبال کسری",
  hero_subtitle: "آموزش اصولی و حرفه‌ای بسکتبال پایه در نیشابور",
  hero_cta_text: "ثبت‌نام آنلاین",
  hero_cta_link: "/register",
  show_promo_banner: true,
  registration_open: true,
  contact_phone: "",
  telegram_url: "",
  instagram_url: "",
  gym_address: "",
};

interface AssetConfig {
  key: AssetKey;
  title: string;
  description: string;
  dimensions: string;
  aspectClass: string;
}

const ASSET_SLOTS: AssetConfig[] = [
  {
    key: "hero_bg_url",
    title: "تصویر پس‌زمینه هدر اصلی (Hero)",
    description: "نمایش در بخش ابتدایی صفحه اصلی زیر عنوان و دکمه ثبت‌نام",
    dimensions: "سایز پیشنهادی: 1920×700 پیکسل (WebP یا JPG)",
    aspectClass: "h-36",
  },
  {
    key: "promo_banner_url",
    title: "بنر تبلیغاتی / اطلاع‌رسانی میانی",
    description: "نمایش در بخش بنرهای ویژه و کمپین‌های ثبت‌نام ترم",
    dimensions: "سایز پیشنهادی: 1200×400 پیکسل (WebP یا JPG)",
    aspectClass: "h-32",
  },
  {
    key: "member_card_bg_url",
    title: "بک‌گراند کارت عضویت دیجیتال",
    description: "پس‌زمینه کارت شناسایی و QR کد در کارنامه ۳۶۰ درجه",
    dimensions: "سایز پیشنهادی: 1000×450 پیکسل (تم تیره پیشنهادی)",
    aspectClass: "h-32",
  },
  {
    key: "logo_url",
    title: "لوگوی رسمی آکادمی",
    description: "نمایش در نوار بالای سایت، فوتر و کارت عضویت",
    dimensions: "سایز پیشنهادی: 512×512 پیکسل (PNG بدون پس‌زمینه)",
    aspectClass: "h-32",
  },
];

function getActorId(): string {
  if (typeof window === "undefined") return "";
  try {
    const raw = localStorage.getItem("kasra_user");
    const parsed = raw ? JSON.parse(raw) : null;
    return typeof parsed?.id === "string" ? parsed.id.trim() : "";
  } catch {
    return "";
  }
}

export default function AdminSiteAssetsManager() {
  const [settings, setSettings] = useState<SiteSettingsState>(DEFAULT_SETTINGS);
  const [activeTab, setActiveTab] = useState<"assets" | "content" | "contact">(
    "assets"
  );
  const [loading, setLoading] = useState(true);
  const [savingText, setSavingText] = useState(false);
  const [busyAsset, setBusyAsset] = useState<AssetKey | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function loadSettings() {
    setLoading(true);
    const { data, error } = await supabase
      .from("site_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (!error && data) {
      setSettings({
        logo_url: data.logo_url ?? null,
        hero_bg_url: data.hero_bg_url ?? null,
        promo_banner_url: data.promo_banner_url ?? null,
        member_card_bg_url: data.member_card_bg_url ?? null,
        announcement_enabled: Boolean(data.announcement_enabled),
        announcement_text: data.announcement_text ?? "",
        hero_badge: data.hero_badge ?? DEFAULT_SETTINGS.hero_badge,
        hero_title: data.hero_title ?? DEFAULT_SETTINGS.hero_title,
        hero_subtitle: data.hero_subtitle ?? DEFAULT_SETTINGS.hero_subtitle,
        hero_cta_text: data.hero_cta_text ?? DEFAULT_SETTINGS.hero_cta_text,
        hero_cta_link: data.hero_cta_link ?? DEFAULT_SETTINGS.hero_cta_link,
        show_promo_banner:
          data.show_promo_banner !== undefined
            ? Boolean(data.show_promo_banner)
            : true,
        registration_open:
          data.registration_open !== undefined
            ? Boolean(data.registration_open)
            : true,
        contact_phone: data.contact_phone ?? "",
        telegram_url: data.telegram_url ?? "",
        instagram_url: data.instagram_url ?? "",
        gym_address: data.gym_address ?? "",
      });
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadSettings();
  }, []);

  async function handleFileUpload(
    key: AssetKey,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const actorProfileId = getActorId();
    if (!actorProfileId) {
      setFeedback({
        type: "error",
        text: "شناسه مدیر یافت نشد. لطفاً مجدداً وارد شوید.",
      });
      return;
    }

    if (!file.type.startsWith("image/")) {
      setFeedback({
        type: "error",
        text: "لطفاً فقط فایل تصویری (JPG، PNG یا WebP) انتخاب کنید.",
      });
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setFeedback({
        type: "error",
        text: "حجم فایل نباید بیشتر از ۲ مگابایت باشد.",
      });
      return;
    }

    setBusyAsset(key);
    setFeedback(null);

    try {
      const formData = new FormData();
      formData.append("actorProfileId", actorProfileId);
      formData.append("assetKey", key);
      formData.append("file", file);

      const res = await fetch("/api/admin/site-settings", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || "خطا در آپلود تصویر.");
      }

      setSettings((prev) => ({ ...prev, [key]: String(data.url) }));
      setFeedback({
        type: "success",
        text: "تصویر با موفقیت آپلود و روی سایت فعال شد.",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "خطای غیرمنتظره هنگام آپلود تصویر.",
      });
    } finally {
      setBusyAsset(null);
    }
  }

  async function handleRemoveAsset(key: AssetKey) {
    const actorProfileId = getActorId();
    if (!actorProfileId) {
      setFeedback({
        type: "error",
        text: "شناسه مدیر یافت نشد. لطفاً مجدداً وارد شوید.",
      });
      return;
    }

    setBusyAsset(key);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/site-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          updates: { [key]: null },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "خطا در حذف تصویر.");
      }

      setSettings((prev) => ({ ...prev, [key]: null }));
      setFeedback({
        type: "success",
        text: "تصویر حذف شد و به حالت پیش‌فرض آکادمی بازگشت.",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "خطا در حذف تصویر.",
      });
    } finally {
      setBusyAsset(null);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    const actorProfileId = getActorId();
    if (!actorProfileId) {
      setFeedback({
        type: "error",
        text: "شناسه مدیر یافت نشد. لطفاً مجدداً وارد شوید.",
      });
      return;
    }

    setSavingText(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/site-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          updates: {
            announcement_enabled: settings.announcement_enabled,
            announcement_text: settings.announcement_text.trim(),
            hero_badge: settings.hero_badge.trim(),
            hero_title: settings.hero_title.trim(),
            hero_subtitle: settings.hero_subtitle.trim(),
            hero_cta_text: settings.hero_cta_text.trim(),
            hero_cta_link: settings.hero_cta_link.trim() || "/register",
            show_promo_banner: settings.show_promo_banner,
            registration_open: settings.registration_open,
            contact_phone: settings.contact_phone.trim(),
            telegram_url: settings.telegram_url.trim(),
            instagram_url: settings.instagram_url.trim(),
            gym_address: settings.gym_address.trim(),
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "خطا در ذخیره تنظیمات.");
      }

      setFeedback({
        type: "success",
        text: "تمام تنظیمات صفحه اصلی با موفقیت ذخیره و منتشر شد.",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "خطا در ذخیره تنظیمات.",
      });
    } finally {
      setSavingText(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-6 border border-slate-200 text-xs font-bold text-slate-500 text-center">
        در حال بارگذاری مرکز کنترل صفحه اصلی سایت...
      </div>
    );
  }

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="flex items-center gap-2 text-base font-black text-slate-900">
            <SlidersHorizontal className="h-5 w-5 text-rose-800" />
            مرکز کنترل ظاهر و محتوای صفحه اصلی سایت
          </h3>
          <p className="text-[11px] text-slate-500 mt-1">
            مدیریت کامل تصاویر، بنرها، اطلاعیه فوری، متون هدر و اطلاعات تماس از مسیر امن سروری
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-bold text-amber-900">
          <Sparkles className="h-3.5 w-3.5 text-amber-600" />
          تغییرات زنده (Live)
        </span>
      </div>

      <div className="inline-flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setActiveTab("assets")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition ${
            activeTab === "assets"
              ? "bg-slate-900 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <ImageIcon className="h-3.5 w-3.5" />
          <span>تصاویر، بنرها و لوگو</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("content")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition ${
            activeTab === "content"
              ? "bg-rose-900 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Type className="h-3.5 w-3.5" />
          <span>متون هدر و اطلاعیه فوری</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("contact")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-extrabold transition ${
            activeTab === "contact"
              ? "bg-slate-900 text-white shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Phone className="h-3.5 w-3.5" />
          <span>تماس، آدرس و وضعیت ثبت‌نام</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold border ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {activeTab === "assets" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ASSET_SLOTS.map((slot) => {
            const rawUrl = settings[slot.key];
            const previewUrl = resolveMediaUrl(rawUrl);
            const isBusy = busyAsset === slot.key;

            return (
              <div
                key={slot.key}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div>
                    <h4 className="text-xs font-black text-slate-900">
                      {slot.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-5">
                      {slot.description}
                    </p>
                  </div>

                  <div
                    className={`relative w-full ${slot.aspectClass} rounded-xl overflow-hidden border border-slate-200 bg-gradient-to-bl from-slate-950 via-rose-950 to-slate-900 flex items-center justify-center`}
                  >
                    {previewUrl ? (
                      <>
                        <img
                          src={previewUrl}
                          alt={slot.title}
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                          className={`h-full w-full ${
                            slot.key === "logo_url"
                              ? "object-contain p-3"
                              : "object-cover"
                          }`}
                        />
                        {slot.key !== "logo_url" && (
                          <div className="absolute inset-0 bg-slate-950/35" />
                        )}
                        <span className="absolute bottom-2 right-2 rounded-md bg-emerald-500/90 text-white px-2 py-0.5 text-[10px] font-bold">
                          فعال
                        </span>
                      </>
                    ) : (
                      <span className="text-[11px] font-bold text-slate-300 text-center px-3">
                        حالت پیش‌فرض (عکسی ثبت نشده)
                      </span>
                    )}
                  </div>

                  <div className="text-[10px] font-bold text-slate-500">
                    {slot.dimensions}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <label
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-white transition cursor-pointer ${
                      isBusy
                        ? "bg-slate-400 pointer-events-none"
                        : "bg-slate-900 hover:bg-rose-900"
                    }`}
                  >
                    {isBusy ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>در حال آپلود...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-3.5 w-3.5" />
                        <span>{rawUrl ? "تعویض عکس" : "آپلود عکس"}</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isBusy}
                      onChange={(e) => handleFileUpload(slot.key, e)}
                      className="hidden"
                    />
                  </label>

                  {rawUrl && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRemoveAsset(slot.key)}
                      title="بازگشت به حالت پیش‌فرض"
                      className="inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 p-2 transition disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === "content" && (
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-black text-amber-950">
                <Megaphone className="h-4 w-4 text-amber-600" />
                <span>نوار اطلاع‌رسانی فوری بالای سایت</span>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={settings.announcement_enabled}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      announcement_enabled: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-rose-800 rounded"
                />
                <span>نمایش در سایت</span>
              </label>
            </div>
            <input
              type="text"
              placeholder="مثلاً: ثبت‌نام ترم جدید با ظرفیت محدود آغاز شد | تخفیف ویژه تا جمعه"
              value={settings.announcement_text}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  announcement_text: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs outline-none focus:border-rose-800"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                تگ بالای تیتر (Badge)
              </label>
              <input
                type="text"
                value={settings.hero_badge}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, hero_badge: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                تیتر اصلی صفحه اول
              </label>
              <input
                type="text"
                value={settings.hero_title}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, hero_title: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                زیرتیتر و شعار آکادمی
              </label>
              <textarea
                rows={2}
                value={settings.hero_subtitle}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, hero_subtitle: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                متن دکمه اصلی (CTA)
              </label>
              <input
                type="text"
                value={settings.hero_cta_text}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, hero_cta_text: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                لینک دکمه اصلی (مثلاً /register یا لینک تلگرام)
              </label>
              <input
                type="text"
                dir="ltr"
                value={settings.hero_cta_link}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, hero_cta_link: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800 text-left"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingText}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-5 py-2.5 text-xs font-bold transition disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{savingText ? "در حال ذخیره..." : "ذخیره متون و اطلاعیه"}</span>
          </button>
        </form>
      )}

      {activeTab === "contact" && (
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 cursor-pointer">
              <div>
                <div className="text-xs font-black text-slate-900">
                  وضعیت ثبت‌نام ترم جدید
                </div>
                <div className="text-[11px] text-slate-500">
                  در صورت غیرفعال کردن، دکمه ثبت‌نام بسته نمایش داده می‌شود
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.registration_open}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    registration_open: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-emerald-600"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 cursor-pointer">
              <div>
                <div className="text-xs font-black text-slate-900">
                  نمایش بنر تبلیغاتی میانی
                </div>
                <div className="text-[11px] text-slate-500">
                  روشن یا خاموش کردن باکس بنر ویژه در صفحه اول
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.show_promo_banner}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    show_promo_banner: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-rose-800"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                شماره تماس / واتساپ
              </label>
              <input
                type="text"
                dir="ltr"
                placeholder="0915..."
                value={settings.contact_phone}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, contact_phone: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800 text-left"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                لینک تلگرام (کانال یا ربات)
              </label>
              <input
                type="text"
                dir="ltr"
                placeholder="https://t.me/..."
                value={settings.telegram_url}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, telegram_url: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800 text-left"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                لینک اینستاگرام
              </label>
              <input
                type="text"
                dir="ltr"
                placeholder="https://instagram.com/..."
                value={settings.instagram_url}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, instagram_url: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800 text-left"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                آدرس سالن تمرین
              </label>
              <input
                type="text"
                placeholder="نیشابور، بلوار جانبازان، انتهای بلوار قدس غربی، سالن وکیلی ۹۹"
                value={settings.gym_address}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, gym_address: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingText}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 text-xs font-bold transition disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>
              {savingText ? "در حال ذخیره..." : "ذخیره اطلاعات تماس و وضعیت‌ها"}
            </span>
          </button>
        </form>
      )}
    </section>
  );
}
