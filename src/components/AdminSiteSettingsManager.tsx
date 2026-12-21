"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Image as ImageIcon,
  CalendarDays,
  Users,
  Settings,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
} from "lucide-react";

interface BannerRow {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  cta_text: string;
  cta_action: string;
  is_active: boolean;
}

interface ClassRow {
  id: string;
  code: string;
  level_title: string;
  schedule_text: string;
  capacity_text: string;
}

interface CoachRow {
  id: string;
  full_name: string;
  role_title: string;
  specialty: string;
  avatar_url: string | null;
}

export default function AdminSiteSettingsManager() {
  const [tab, setTab] = useState<"banners" | "classes" | "coaches" | "general">("banners");
  const [banners, setBanners] = useState<BannerRow[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [coaches, setCoaches] = useState<CoachRow[]>([]);
  const [settings, setSettings] = useState({
    academy_title: "آکادمی بسکتبال کسری",
    established_year: "۱۳۹۳",
    hall_address: "نیشابور، سالن اختصاصی وکیلی ۹۹",
    instagram_handle: "@kasra_basketball",
    telegram_bot: "@kasraclub1_bot",
    contact_phone: "",
    mid_banner_title: "",
    mid_banner_subtitle: "",
  });
  const [msg, setMsg] = useState<string | null>(null);

  const [newBanner, setNewBanner] = useState({
    badge: "",
    title: "",
    subtitle: "",
    cta_text: "ثبت‌نام آنلاین",
    cta_action: "register",
  });

  const [newClass, setNewClass] = useState({
    code: "",
    level_title: "",
    schedule_text: "",
    capacity_text: "ظرفیت محدود",
  });

  const [newCoach, setNewCoach] = useState({
    full_name: "",
    role_title: "",
    specialty: "",
    avatar_url: "",
  });

  async function loadAll() {
    const [bRes, cRes, coRes, sRes] = await Promise.all([
      supabase.from("home_banners").select("*").order("sort_order", { ascending: true }),
      supabase.from("academy_classes").select("*").order("code", { ascending: true }),
      supabase.from("academy_coaches").select("*").order("sort_order", { ascending: true }),
      supabase.from("academy_settings").select("*").eq("id", 1).maybeSingle(),
    ]);

    if (bRes.data) setBanners(bRes.data as BannerRow[]);
    if (cRes.data) setClasses(cRes.data as ClassRow[]);
    if (coRes.data) setCoaches(coRes.data as CoachRow[]);
    if (sRes.data) {
      setSettings({
        academy_title: sRes.data.academy_title || "",
        established_year: sRes.data.established_year || "",
        hall_address: sRes.data.hall_address || "",
        instagram_handle: sRes.data.instagram_handle || "",
        telegram_bot: sRes.data.telegram_bot || "",
        contact_phone: sRes.data.contact_phone || "",
        mid_banner_title: sRes.data.mid_banner_title || "",
        mid_banner_subtitle: sRes.data.mid_banner_subtitle || "",
      });
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  function notify(text: string) {
    setMsg(text);
    setTimeout(() => setMsg(null), 2500);
  }

  async function addBanner(e: React.FormEvent) {
    e.preventDefault();
    if (!newBanner.title.trim()) return;
    const { error } = await supabase.from("home_banners").insert({
      badge: newBanner.badge.trim() || "اطلاعیه آکادمی",
      title: newBanner.title.trim(),
      subtitle: newBanner.subtitle.trim(),
      cta_text: newBanner.cta_text.trim() || "مشاهده",
      cta_action: newBanner.cta_action,
      sort_order: banners.length + 1,
    });
    if (error) {
      notify("خطا در ثبت بنر: " + error.message);
      return;
    }
    setNewBanner({
      badge: "",
      title: "",
      subtitle: "",
      cta_text: "ثبت‌نام آنلاین",
      cta_action: "register",
    });
    notify("بنر جدید اضافه شد.");
    await loadAll();
  }

  async function deleteBanner(id: string) {
    const { error } = await supabase.from("home_banners").delete().eq("id", id);
    if (error) {
      notify("خطا در حذف بنر: " + error.message);
      return;
    }
    notify("بنر حذف شد.");
    await loadAll();
  }

  async function addClass(e: React.FormEvent) {
    e.preventDefault();
    if (!newClass.code.trim() || !newClass.level_title.trim()) return;
    const { error } = await supabase.from("academy_classes").insert({
      code: newClass.code.trim(),
      level_title: newClass.level_title.trim(),
      schedule_text: newClass.schedule_text.trim(),
      capacity_text: newClass.capacity_text.trim(),
      sort_order: classes.length + 1,
    });
    if (error) {
      notify("خطا در ثبت کلاس: " + error.message);
      return;
    }
    setNewClass({
      code: "",
      level_title: "",
      schedule_text: "",
      capacity_text: "ظرفیت محدود",
    });
    notify("کلاس جدید ثبت شد.");
    await loadAll();
  }

  async function updateClassCapacity(id: string, capacity_text: string) {
    const { error } = await supabase
      .from("academy_classes")
      .update({ capacity_text })
      .eq("id", id);
    if (error) {
      notify("خطا در بروزرسانی ظرفیت: " + error.message);
      return;
    }
    notify("ظرفیت کلاس به‌روزرسانی شد.");
    await loadAll();
  }

  async function deleteClass(id: string) {
    const { error } = await supabase.from("academy_classes").delete().eq("id", id);
    if (error) {
      notify("خطا در حذف کلاس: " + error.message);
      return;
    }
    notify("کلاس حذف شد.");
    await loadAll();
  }

  async function addCoach(e: React.FormEvent) {
    e.preventDefault();
    if (!newCoach.full_name.trim()) return;
    const { error } = await supabase.from("academy_coaches").insert({
      full_name: newCoach.full_name.trim(),
      role_title: newCoach.role_title.trim(),
      specialty: newCoach.specialty.trim(),
      avatar_url: newCoach.avatar_url.trim() || null,
      sort_order: coaches.length + 1,
    });
    if (error) {
      notify("خطا در ثبت مربی: " + error.message);
      return;
    }
    setNewCoach({ full_name: "", role_title: "", specialty: "", avatar_url: "" });
    notify("عضو کادر فنی اضافه شد.");
    await loadAll();
  }

  async function deleteCoach(id: string) {
    const { error } = await supabase.from("academy_coaches").delete().eq("id", id);
    if (error) {
      notify("خطا در حذف مربی: " + error.message);
      return;
    }
    notify("عضو کادر فنی حذف شد.");
    await loadAll();
  }

  async function saveGeneralSettings(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase
      .from("academy_settings")
      .upsert({ id: 1, ...settings }, { onConflict: "id" });
    if (error) {
      notify("خطا در ذخیره تنظیمات: " + error.message);
      return;
    }
    notify("تنظیمات عمومی آکادمی ذخیره شد.");
  }

  return (
    <section
      dir="rtl"
      className="rounded-3xl bg-white p-5 border border-slate-200 shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <h2 className="text-sm sm:text-base font-black text-[#262B30]">
          تنظیمات پویا صفحه اول، کلاس‌ها و کادر فنی
        </h2>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "banners", label: "بنرهای صفحه اول", icon: ImageIcon },
            { id: "classes", label: "کلاس‌ها و ظرفیت", icon: CalendarDays },
            { id: "coaches", label: "کادر فنی", icon: Users },
            { id: "general", label: "اطلاعات پایه و تماس", icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                  tab === item.id
                    ? "bg-[#262B30] text-amber-300"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {msg && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{msg}</span>
        </div>
      )}

      {tab === "banners" && (
        <div className="space-y-4">
          <form
            onSubmit={addBanner}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-slate-50 p-3.5 rounded-2xl border border-slate-200"
          >
            <input
              type="text"
              placeholder="برچسب بالای بنر (مثلاً ترم زمستان)"
              value={newBanner.badge}
              onChange={(e) => setNewBanner((b) => ({ ...b, badge: e.target.value }))}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              placeholder="تیتر اصلی بنر *"
              value={newBanner.title}
              onChange={(e) => setNewBanner((b) => ({ ...b, title: e.target.value }))}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="توضیح کوتاه زیر تیتر"
              value={newBanner.subtitle}
              onChange={(e) => setNewBanner((b) => ({ ...b, subtitle: e.target.value }))}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <select
              value={newBanner.cta_action}
              onChange={(e) =>
                setNewBanner((b) => ({ ...b, cta_action: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              <option value="register">باز کردن فرم ثبت‌نام</option>
              <option value="classes">باز کردن جدول کلاس‌ها</option>
              <option value="stars">باز کردن تالار ستارگان</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#E12626] text-white py-2 text-xs font-black"
            >
              <Plus className="h-4 w-4" />
              <span>افزودن بنر</span>
            </button>
          </form>

          <div className="space-y-2">
            {banners.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 bg-slate-50/60"
              >
                <div>
                  <span className="text-[10px] font-black text-[#E12626]">{b.badge}</span>
                  <div className="text-xs font-black text-[#262B30]">{b.title}</div>
                  <div className="text-[11px] text-slate-500">{b.subtitle}</div>
                </div>
                <button
                  type="button"
                  onClick={() => deleteBanner(b.id)}
                  className="rounded-lg bg-rose-100 p-1.5 text-rose-800 hover:bg-rose-200"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "classes" && (
        <div className="space-y-4">
          <form
            onSubmit={addClass}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-slate-50 p-3.5 rounded-2xl border border-slate-200"
          >
            <input
              type="text"
              required
              placeholder="کد کلاس (مثلاً ۵۴۱) *"
              value={newClass.code}
              onChange={(e) => setNewClass((c) => ({ ...c, code: e.target.value }))}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              placeholder="عنوان سطح *"
              value={newClass.level_title}
              onChange={(e) =>
                setNewClass((c) => ({ ...c, level_title: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="روز و ساعت (مثلاً زوج ۱۶ تا ۱۷:۳۰)"
              value={newClass.schedule_text}
              onChange={(e) =>
                setNewClass((c) => ({ ...c, schedule_text: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="وضعیت ظرفیت"
              value={newClass.capacity_text}
              onChange={(e) =>
                setNewClass((c) => ({ ...c, capacity_text: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#262B30] text-white py-2 text-xs font-black"
            >
              <Plus className="h-4 w-4" />
              <span>افزودن کلاس</span>
            </button>
          </form>

          <div className="space-y-2">
            {classes.map((cls) => (
              <div
                key={cls.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 bg-slate-50/60"
              >
                <div>
                  <div className="text-xs font-black text-[#262B30]">
                    کد {cls.code} • {cls.level_title}
                  </div>
                  <div className="text-[11px] text-slate-500">{cls.schedule_text}</div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    defaultValue={cls.capacity_text}
                    onBlur={(e) => updateClassCapacity(cls.id, e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold w-36"
                  />
                  <button
                    type="button"
                    onClick={() => deleteClass(cls.id)}
                    className="rounded-lg bg-rose-100 p-1.5 text-rose-800 hover:bg-rose-200"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "coaches" && (
        <div className="space-y-4">
          <form
            onSubmit={addCoach}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-slate-50 p-3.5 rounded-2xl border border-slate-200"
          >
            <input
              type="text"
              required
              placeholder="نام مربی *"
              value={newCoach.full_name}
              onChange={(e) =>
                setNewCoach((c) => ({ ...c, full_name: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="سمت / مدرک مربیگری"
              value={newCoach.role_title}
              onChange={(e) =>
                setNewCoach((c) => ({ ...c, role_title: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="حوزه تخصص"
              value={newCoach.specialty}
              onChange={(e) =>
                setNewCoach((c) => ({ ...c, specialty: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="لینک عکس آواتار (اختیاری)"
              value={newCoach.avatar_url}
              onChange={(e) =>
                setNewCoach((c) => ({ ...c, avatar_url: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#262B30] text-white py-2 text-xs font-black"
            >
              <Plus className="h-4 w-4" />
              <span>افزودن مربی</span>
            </button>
          </form>

          <div className="space-y-2">
            {coaches.map((co) => (
              <div
                key={co.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 bg-slate-50/60"
              >
                <div>
                  <div className="text-xs font-black text-[#262B30]">{co.full_name}</div>
                  <div className="text-[11px] text-[#E12626] font-bold">
                    {co.role_title}
                  </div>
                  <div className="text-[11px] text-slate-500">{co.specialty}</div>
                </div>
                <button
                  type="button"
                  onClick={() => deleteCoach(co.id)}
                  className="rounded-lg bg-rose-100 p-1.5 text-rose-800 hover:bg-rose-200"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "general" && (
        <form
          onSubmit={saveGeneralSettings}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200"
        >
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              عنوان آکادمی
            </label>
            <input
              type="text"
              value={settings.academy_title}
              onChange={(e) =>
                setSettings((s) => ({ ...s, academy_title: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              آدرس سالن تمرین
            </label>
            <input
              type="text"
              value={settings.hall_address}
              onChange={(e) =>
                setSettings((s) => ({ ...s, hall_address: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              آی‌دی اینستاگرام
            </label>
            <input
              type="text"
              value={settings.instagram_handle}
              onChange={(e) =>
                setSettings((s) => ({ ...s, instagram_handle: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              ربات تلگرام
            </label>
            <input
              type="text"
              value={settings.telegram_bot}
              onChange={(e) =>
                setSettings((s) => ({ ...s, telegram_bot: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              تیتر بنر میانی صفحه اول
            </label>
            <input
              type="text"
              value={settings.mid_banner_title}
              onChange={(e) =>
                setSettings((s) => ({ ...s, mid_banner_title: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E12626] hover:bg-red-700 text-white py-2.5 text-xs font-black"
          >
            <Save className="h-4 w-4" />
            <span>ذخیره تنظیمات عمومی آکادمی</span>
          </button>
        </form>
      )}
    </section>
  );
}
```[cite: 2]
