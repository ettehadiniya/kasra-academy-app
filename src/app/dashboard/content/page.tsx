"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  ChevronRight,
  Image as ImageIcon,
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
} from "lucide-react";

type TabKey = "banners" | "notifications" | "events" | "resources";

interface BannerRow {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string;
  link_url: string | null;
  sort_order: number;
  is_active: boolean;
}

interface NotificationRow {
  id: string;
  title: string;
  message: string;
  category: string;
  target_scope: string;
  target_class_id: string | null;
  target_user_id: string | null;
  created_at: string;
}

interface EventRow {
  id: string;
  title: string;
  event_type: string;
  event_date_jalali: string | null;
  location: string | null;
  description: string | null;
  is_active: boolean;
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

export default function ContentManagementPage() {
  const [tab, setTab] = useState<TabKey>("banners");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [banners, setBanners] = useState<BannerRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [classes, setClasses] = useState<SimpleClass[]>([]);
  const [profiles, setProfiles] = useState<SimpleProfile[]>([]);

  // فرم بنر
  const [bannerTitle, setBannerTitle] = useState("");
  const [bannerSubtitle, setBannerSubtitle] = useState("");
  const [bannerLink, setBannerLink] = useState("");
  const [bannerImageUrl, setBannerImageUrl] = useState("");
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [savingBanner, setSavingBanner] = useState(false);

  // فرم نوتیفیکیشن
  const [notifTitle, setNotifTitle] = useState("");
  const [notifMsg, setNotifMsg] = useState("");
  const [notifCategory, setNotifCategory] = useState("general");
  const [notifScope, setNotifScope] = useState("all");
  const [notifClassId, setNotifClassId] = useState("");
  const [notifUserId, setNotifUserId] = useState("");

  // فرم مسابقات و رویدادها
  const [eventTitle, setEventTitle] = useState("");
  const [eventType, setEventType] = useState("match");
  const [eventDate, setEventDate] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [eventDesc, setEventDesc] = useState("");

  // فرم منابع آموزشی
  const [resTitle, setResTitle] = useState("");
  const [resCategory, setResCategory] = useState("skill");
  const [resSummary, setResSummary] = useState("");
  const [resUrl, setResUrl] = useState("");

  async function loadAll() {
    const [bRes, nRes, eRes, rRes, cRes, pRes] = await Promise.all([
      supabase.from("banners").select("*").order("sort_order").order("created_at", { ascending: false }),
      supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(40),
      supabase.from("events").select("*").order("created_at", { ascending: false }),
      supabase.from("resources").select("*").order("created_at", { ascending: false }),
      supabase.from("classes").select("id, class_code, title").order("class_code"),
      supabase.from("profiles").select("id, full_name, phone, role").order("full_name"),
    ]);

    if (bRes.data) setBanners(bRes.data as BannerRow[]);
    if (nRes.data) setNotifications(nRes.data as NotificationRow[]);
    if (eRes.data) setEvents(eRes.data as EventRow[]);
    if (rRes.data) setResources(rRes.data as ResourceRow[]);
    if (cRes.data) setClasses(cRes.data as SimpleClass[]);
    if (pRes.data) setProfiles(pRes.data as SimpleProfile[]);
  }

  useEffect(() => {
    loadAll();
  }, []);

  // --- ذخیره بنر ---
  async function handleSaveBanner(e: React.FormEvent) {
    e.preventDefault();
    setSavingBanner(true);
    setStatusMsg(null);

    try {
      let finalUrl = bannerImageUrl.trim();
      if (bannerFile) {
        const ext = bannerFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const filePath = `banner_${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("banners")
          .upload(filePath, bannerFile, { upsert: true });
        if (upErr) throw new Error(upErr.message);
        const { data: pub } = supabase.storage.from("banners").getPublicUrl(filePath);
        finalUrl = pub.publicUrl;
      }

      if (!finalUrl) {
        throw new Error("لطفاً تصویر بنر را آپلود کنید یا لینک تصویر را وارد نمایید.");
      }

      const { error } = await supabase.from("banners").insert({
        title: bannerTitle.trim(),
        subtitle: bannerSubtitle.trim() || null,
        image_url: finalUrl,
        link_url: bannerLink.trim() || null,
        is_active: true,
      });

      if (error) throw new Error(error.message);

      setBannerTitle("");
      setBannerSubtitle("");
      setBannerLink("");
      setBannerImageUrl("");
      setBannerFile(null);
      setStatusMsg("بنر با موفقیت در صفحه اصلی منتشر شد.");
      await loadAll();
    } catch (err) {
      setStatusMsg("خطا: " + (err instanceof Error ? err.message : "نامشخص"));
    } finally {
      setSavingBanner(false);
    }
  }

  // --- ارسال نوتیفیکیشن ---
  async function handleSendNotification(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);

    const { error } = await supabase.from("notifications").insert({
      title: notifTitle.trim(),
      message: notifMsg.trim(),
      category: notifCategory,
      target_scope: notifScope,
      target_class_id: notifScope === "class" && notifClassId ? notifClassId : null,
      target_user_id: notifScope === "user" && notifUserId ? notifUserId : null,
      is_active: true,
    });

    if (error) {
      setStatusMsg("خطا در ارسال اعلان: " + error.message);
      return;
    }

    setNotifTitle("");
    setNotifMsg("");
    setStatusMsg("اعلان با موفقیت ارسال شد.");
    await loadAll();
  }

  // دکمه سریع پر کردن متن هشدار شهریه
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
    setStatusMsg(null);
    const { error } = await supabase.from("events").insert({
      title: eventTitle.trim(),
      event_type: eventType,
      event_date_jalali: eventDate.trim() || null,
      location: eventLocation.trim() || null,
      description: eventDesc.trim() || null,
      is_active: true,
    });
    if (error) {
      setStatusMsg("خطا در ثبت رویداد: " + error.message);
      return;
    }
    setEventTitle("");
    setEventDate("");
    setEventLocation("");
    setEventDesc("");
    setStatusMsg("مسابقه / رویداد با موفقیت ثبت شد.");
    await loadAll();
  }

  // --- ذخیره منبع آموزشی ---
  async function handleSaveResource(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    const { error } = await supabase.from("resources").insert({
      title: resTitle.trim(),
      category: resCategory,
      summary: resSummary.trim() || null,
      content_url: resUrl.trim() || null,
      is_active: true,
    });
    if (error) {
      setStatusMsg("خطا در ثبت منبع آموزشی: " + error.message);
      return;
    }
    setResTitle("");
    setResSummary("");
    setResUrl("");
    setStatusMsg("منبع آموزشی با موفقیت منتشر شد.");
    await loadAll();
  }

  async function handleDelete(table: "banners" | "notifications" | "events" | "resources", id: string) {
    await supabase.from(table).delete().eq("id", id);
    await loadAll();
  }

  const selectedUserObj = profiles.find((p) => p.id === notifUserId);
  const waPhone = selectedUserObj?.phone?.replace(/^0/, "98") || "";
  const waHref = waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(`${notifTitle}\n${notifMsg}`)}`
    : null;

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 pb-14">
      <header className="bg-slate-950 text-white p-4 border-b border-rose-900/40">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard"
              className="rounded-xl bg-white/10 hover:bg-white/20 p-2 transition"
            >
              <ChevronRight className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-sm font-black">مرکز مدیریت بنرها، اعلان‌ها، مسابقات و منابع</h1>
              <p className="text-[11px] text-slate-300">کنترل کامل محتوای صفحه اصلی و اطلاع‌رسانی</p>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto p-4 space-y-4">
        {statusMsg && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* تب‌ها */}
        <nav className="flex flex-wrap gap-2 rounded-2xl bg-white p-2 border border-slate-200 shadow-sm">
          <button
            type="button"
            onClick={() => setTab("banners")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black ${
              tab === "banners" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <ImageIcon className="h-4 w-4" />
            بنرها ({banners.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("notifications")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black ${
              tab === "notifications" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Bell className="h-4 w-4" />
            اعلان و هشدار شهریه ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("events")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black ${
              tab === "events" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Trophy className="h-4 w-4" />
            مسابقات و رویدادها ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("resources")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black ${
              tab === "resources" ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            منابع آموزشی ({resources.length})
          </button>
        </nav>

        {/* ۱. تب بنرها */}
        {tab === "banners" && (
          <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
            <form onSubmit={handleSaveBanner} className="space-y-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200">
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
                <label className="cursor-pointer flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-400 bg-white px-3 py-2 text-xs font-bold text-slate-700">
                  <Upload className="h-4 w-4 text-rose-800" />
                  <span className="truncate">{bannerFile ? bannerFile.name : "آپلود تصویر بنر"}</span>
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold"
              >
                <Plus className="h-4 w-4" />
                {savingBanner ? "در حال آپلود..." : "انتشار بنر در صفحه اصلی"}
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {banners.map((b) => (
                <div key={b.id} className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                  <img src={b.image_url} alt={b.title} className="h-32 w-full object-cover" />
                  <div className="p-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-black text-slate-900">{b.title}</div>
                      {b.subtitle && <div className="text-[11px] text-slate-500">{b.subtitle}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete("banners", b.id)}
                      className="rounded-lg bg-rose-100 p-1.5 text-rose-800 hover:bg-rose-200"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ۲. تب اعلان‌ها و هشدار شهریه */}
        {tab === "notifications" && (
          <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-black text-slate-900">ارسال اعلان هدفمند</h2>
              <button
                type="button"
                onClick={fillTuitionWarningTemplate}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 px-3 py-1.5 text-xs font-bold"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                قالب آماده هشدار تسویه شهریه
              </button>
            </div>

            <form onSubmit={handleSendNotification} className="space-y-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200">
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
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold"
                >
                  <Send className="h-3.5 w-3.5" />
                  ارسال اعلان در سامانه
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
                <div key={n.id} className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-slate-900">{n.title}</span>
                      <span className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                        {n.target_scope === "home"
                          ? "صفحه اصلی"
                          : n.target_scope === "class"
                          ? "کلاسی"
                          : n.target_scope === "user"
                          ? "خصوصی"
                          : "عمومی"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">{n.message}</p>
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

        {/* ۳. تب مسابقات و رویدادها */}
        {tab === "events" && (
          <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
            <form onSubmit={handleSaveEvent} className="space-y-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200">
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
                  <option value="match">مسابقه دوستانه / رسمی</option>
                  <option value="tournament">جشنواره / تورنمنت</option>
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold"
              >
                <Plus className="h-4 w-4" />
                ثبت رویداد
              </button>
            </form>

            <div className="space-y-2">
              {events.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div>
                    <div className="text-xs font-black text-slate-900">{ev.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {ev.event_date_jalali || "تاریخ متعاقباً اعلام می‌شود"} | {ev.location || "سالن آکادمی"}
                    </div>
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

        {/* ۴. تب منابع آموزشی */}
        {tab === "resources" && (
          <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
            <form onSubmit={handleSaveResource} className="space-y-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200">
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold"
              >
                <Plus className="h-4 w-4" />
                ثبت منبع آموزشی
              </button>
            </form>

            <div className="space-y-2">
              {resources.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
                  <div>
                    <div className="text-xs font-black text-slate-900">{r.title}</div>
                    {r.summary && <div className="text-[11px] text-slate-500 mt-0.5">{r.summary}</div>}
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
