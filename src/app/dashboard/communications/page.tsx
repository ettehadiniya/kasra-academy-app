"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  ArrowRight,
  Megaphone,
  Bell,
  Users,
  Upload,
  Trash2,
  Power,
  CheckCircle2,
  AlertCircle,
  Send,
  Trophy,
} from "lucide-react";

type BannerRow = {
  id: string;
  title: string;
  subtitle: string | null;
  banner_type: "announcement" | "festival" | "promo";
  image_url: string | null;
  cta_text: string | null;
  cta_link: string | null;
  allow_registration: boolean;
  is_active: boolean;
};

type RegistrationRow = {
  id: string;
  applicant_name: string;
  phone: string;
  age: number | null;
  notes: string | null;
  status: string;
  created_at: string;
  academy_banners?: { title: string } | null;
};

type NotificationRow = {
  id: string;
  title: string;
  message: string;
  target_type: "all" | "role" | "class" | "individual";
  target_role: string | null;
  target_class_id: string | null;
  target_user_id: string | null;
  created_at: string;
};

type ClassItem = { id: string; class_code: string; title: string };
type ProfileItem = { id: string; full_name: string; role: string };

export default function AdminCommunicationsPage() {
  const [activeTab, setActiveTab] = useState<"banners" | "registrations" | "notifications">("banners");
  const [adminId, setAdminId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // داده‌ها
  const [banners, setBanners] = useState<BannerRow[]>([]);
  const [registrations, setRegistrations] = useState<RegistrationRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [profiles, setProfiles] = useState<ProfileItem[]>([]);

  // فرم بنر
  const [bTitle, setBTitle] = useState("");
  const [bSubtitle, setBSubtitle] = useState("");
  const [bType, setBType] = useState<"announcement" | "festival" | "promo">("festival");
  const [bCtaText, setBCtaText] = useState("ثبت‌نام در جشنواره");
  const [bCtaLink, setBCtaLink] = useState("");
  const [bAllowReg, setBAllowReg] = useState(true);
  const [bFile, setBFile] = useState<File | null>(null);
  const [savingBanner, setSavingBanner] = useState(false);

  // فرم نوتیفیکیشن
  const [nTitle, setNTitle] = useState("");
  const [nMessage, setNMessage] = useState("");
  const [nTargetType, setNTargetType] = useState<"all" | "role" | "class" | "individual">("class");
  const [nTargetRole, setNTargetRole] = useState<"coach" | "athlete" | "parent">("parent");
  const [nTargetClassId, setNTargetClassId] = useState("");
  const [nTargetUserId, setNTargetUserId] = useState("");
  const [savingNotif, setSavingNotif] = useState(false);

  function showToast(type: "success" | "error", text: string) {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }

  async function loadAll() {
    const [bRes, rRes, nRes, cRes, pRes] = await Promise.all([
      supabase.from("academy_banners").select("*").order("created_at", { ascending: false }),
      supabase
        .from("festival_registrations")
        .select("*, academy_banners:banner_id(title)")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(30),
      supabase.from("classes").select("id, class_code, title").order("class_code"),
      supabase
        .from("profiles")
        .select("id, full_name, role")
        .in("role", ["coach", "athlete", "parent"])
        .eq("is_active", true)
        .order("full_name"),
    ]);

    if (bRes.data) setBanners(bRes.data as BannerRow[]);
    if (rRes.data) setRegistrations(rRes.data as any);
    if (nRes.data) setNotifications(nRes.data as NotificationRow[]);
    if (cRes.data && cRes.data.length > 0) {
      setClasses(cRes.data as ClassItem[]);
      if (!nTargetClassId) setNTargetClassId(cRes.data[0].id);
    }
    if (pRes.data && pRes.data.length > 0) {
      setProfiles(pRes.data as ProfileItem[]);
      if (!nTargetUserId) setNTargetUserId(pRes.data[0].id);
    }
  }

  useEffect(() => {
    const raw = localStorage.getItem("kasra_user");
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.id) setAdminId(parsed.id);
      } catch {}
    }
    loadAll();
  }, []);

  // ثبت بنر جدید
  async function handleAddBanner(e: React.FormEvent) {
    e.preventDefault();
    if (!bTitle.trim()) return;
    setSavingBanner(true);

    let imageUrl: string | null = null;
    if (bFile) {
      const ext = bFile.name.split(".").pop() || "jpg";
      const fileName = `banner-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("banners").upload(fileName, bFile);
      if (upErr) {
        setSavingBanner(false);
        return showToast("error", "خطا در آپلود تصویر بنر: " + upErr.message);
      }
      const { data: pub } = supabase.storage.from("banners").getPublicUrl(fileName);
      imageUrl = pub.publicUrl;
    }

    const { error } = await supabase.from("academy_banners").insert({
      title: bTitle.trim(),
      subtitle: bSubtitle.trim() || null,
      banner_type: bType,
      image_url: imageUrl,
      cta_text: bCtaText.trim() || "مشاهده",
      cta_link: bCtaLink.trim() || null,
      allow_registration: bAllowReg,
    });

    setSavingBanner(false);
    if (error) return showToast("error", "خطا در ثبت بنر: " + error.message);

    setBTitle("");
    setBSubtitle("");
    setBCtaLink("");
    setBFile(null);
    showToast("success", "بنر با موفقیت در صفحه اصلی منتشر شد.");
    loadAll();
  }

  async function toggleBanner(id: string, current: boolean) {
    await supabase.from("academy_banners").update({ is_active: !current }).eq("id", id);
    loadAll();
  }

  async function deleteBanner(id: string, title: string) {
    if (!window.confirm(`آیا از حذف بنر «${title}» مطمئن هستید؟`)) return;
    await supabase.from("academy_banners").delete().eq("id", id);
    showToast("success", "بنر حذف شد.");
    loadAll();
  }

  async function confirmRegistration(id: string) {
    await supabase.from("festival_registrations").update({ status: "confirmed" }).eq("id", id);
    showToast("success", "ثبت‌نام تأیید شد.");
    loadAll();
  }

  async function deleteRegistration(id: string) {
    if (!window.confirm("آیا از حذف این ثبت‌نام مطمئن هستید؟")) return;
    await supabase.from("festival_registrations").delete().eq("id", id);
    loadAll();
  }

  // ارسال نوتیفیکیشن اختصاصی
  async function handleSendNotification(e: React.FormEvent) {
    e.preventDefault();
    if (!nTitle.trim() || !nMessage.trim()) return;
    setSavingNotif(true);

    const payload = {
  title: nTitle.trim(),
  message: nMessage.trim(),
  category: "general",
  target_type: nTargetType,
  target_scope:
    nTargetType === "individual"
      ? "user"
      : nTargetType === "class"
      ? "class"
      : nTargetType === "role"
      ? "role"
      : "all",
  target_role: nTargetType === "role" ? nTargetRole : null,
  target_class_id: nTargetType === "class" ? nTargetClassId : null,
  target_user_id: nTargetType === "individual" ? nTargetUserId : null,
  sender_id: adminId,
  is_active: true,
};

    const { error } = await supabase.from("notifications").insert(payload);
    setSavingNotif(false);
    if (error) return showToast("error", "خطا در ارسال نوتیفیکیشن: " + error.message);

    setNTitle("");
    setNMessage("");
    showToast("success", "نوتیفیکیشن با موفقیت برای مخاطبین انتخاب‌شده ارسال شد.");
    loadAll();
  }

  async function deleteNotification(id: string) {
    await supabase.from("notifications").delete().eq("id", id);
    showToast("success", "نوتیفیکیشن حذف شد.");
    loadAll();
  }

  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 text-white px-4 py-5 shadow-md">
        <div className="mx-auto max-w-5xl flex items-center justify-between">
          <div>
            <h1 className="text-lg sm:text-xl font-black flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-amber-300" />
              بنرها، جشنواره‌ها و ارسال نوتیفیکیشن
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              مدیریت بنرهای صفحه اصلی، ثبت‌نام جشنواره‌ها و ارسال پیام اختصاصی به کلاس یا فرد
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold transition"
          >
            <ArrowRight className="h-4 w-4" />
            <span>داشبورد</span>
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 mt-5 space-y-5">
        {toast && (
          <div
            className={`flex items-center gap-2 rounded-2xl p-3.5 text-xs font-bold border ${
              toast.type === "success"
                ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                : "bg-rose-50 text-rose-900 border-rose-200"
            }`}
          >
            {toast.type === "success" ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
            <span>{toast.text}</span>
          </div>
        )}

        {/* تب‌ها */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1.5 shadow-sm border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab("banners")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              activeTab === "banners" ? "bg-rose-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Megaphone className="h-4 w-4" />
            <span>بنرها و جشنواره‌ها</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("registrations")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              activeTab === "registrations" ? "bg-rose-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Trophy className="h-4 w-4" />
            <span>ثبت‌نامی‌ها ({registrations.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("notifications")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              activeTab === "notifications" ? "bg-rose-900 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Bell className="h-4 w-4" />
            <span>ارسال نوتیفیکیشن</span>
          </button>
        </div>

        {/* ================= تب ۱: بنرها و جشنواره‌ها ================= */}
        {activeTab === "banners" && (
          <div className="space-y-4">
            <form
              onSubmit={handleAddBanner}
              className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200 space-y-3"
            >
              <h2 className="text-sm font-black text-slate-900">افزودن بنر جدید در صفحه اصلی</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="عنوان بنر (مثلاً: جشنواره مهارت‌های فردی زمستان)"
                  value={bTitle}
                  onChange={(e) => setBTitle(e.target.value)}
                  className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
                />
                <select
                  value={bType}
                  onChange={(e) => setBType(e.target.value as any)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="festival">جشنواره / مسابقه</option>
                  <option value="announcement">اطلاع‌رسانی</option>
                  <option value="promo">تبلیغاتی / تخفیف</option>
                </select>
              </div>

              <input
                type="text"
                placeholder="توضیح کوتاه زیر عنوان (تاریخ، مکان، شرایط...)"
                value={bSubtitle}
                onChange={(e) => setBSubtitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="متن دکمه (مثلاً: ثبت‌نام در جشنواره)"
                  value={bCtaText}
                  onChange={(e) => setBCtaText(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
                />
                <input
                  type="url"
                  placeholder="لینک خارجی (اختیاری - اگر فرم ثبت‌نام خاموش باشد)"
                  value={bCtaLink}
                  onChange={(e) => setBCtaLink(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 cursor-pointer rounded-xl border-2 border-dashed border-slate-300 hover:border-rose-800 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700">
                  <Upload className="h-4 w-4 text-rose-800" />
                  <span>{bFile ? bFile.name : "آپلود تصویر بنر (افقی پیشنهادی)"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setBFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>

                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bAllowReg}
                    onChange={(e) => setBAllowReg(e.target.checked)}
                    className="h-4 w-4 accent-rose-800"
                  />
                  <span>فعال‌سازی فرم ثبت‌نام مستقیم روی این بنر</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={savingBanner}
                className="rounded-xl bg-rose-900 hover:bg-rose-800 px-6 py-2.5 text-xs font-bold text-white transition disabled:opacity-60"
              >
                {savingBanner ? "در حال انتشار..." : "انتشار بنر در صفحه اصلی"}
              </button>
            </form>

            <div className="space-y-2.5">
              {banners.map((b) => (
                <div
                  key={b.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                    b.is_active ? "bg-white border-slate-200" : "bg-slate-100 opacity-60 border-slate-200"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {b.image_url && (
                      <img src={b.image_url} alt={b.title} className="h-12 w-20 rounded-lg object-cover border" />
                    )}
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">{b.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {b.allow_registration ? "دارای فرم ثبت‌نام" : "اطلاع‌رسانی"} |{" "}
                        {b.is_active ? "فعال در صفحه اصلی" : "پنهان"}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleBanner(b.id, b.is_active)}
                      className="rounded-xl bg-slate-100 hover:bg-amber-100 p-2 text-slate-700"
                    >
                      <Power className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteBanner(b.id, b.title)}
                      className="rounded-xl bg-rose-50 hover:bg-rose-100 p-2 text-rose-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= تب ۲: ثبت‌نامی‌های جشنواره ================= */}
        {activeTab === "registrations" && (
          <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
            <h2 className="text-sm font-black text-slate-900">لیست ثبت‌نام‌کنندگان جشنواره‌ها</h2>
            {registrations.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">هنوز ثبت‌نامی انجام نشده است.</p>
            ) : (
              <div className="space-y-2">
                {registrations.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs"
                  >
                    <div>
                      <div className="font-extrabold text-slate-900">
                        {r.applicant_name} {r.age ? `(${r.age} ساله)` : ""}
                        <span className="mx-2 rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px]">
                          {r.academy_banners?.title || "جشنواره"}
                        </span>
                      </div>
                      <div className="text-slate-600 mt-1">
                        تماس: <a href={`tel:${r.phone}`} className="font-bold text-rose-800">{r.phone}</a>
                        {r.notes && <span className="mr-2 text-slate-500">| {r.notes}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {r.status !== "confirmed" ? (
                        <button
                          type="button"
                          onClick={() => confirmRegistration(r.id)}
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 font-bold text-white"
                        >
                          تأیید ثبت‌نام
                        </button>
                      ) : (
                        <span className="rounded-lg bg-emerald-100 text-emerald-800 px-2.5 py-1 font-bold">
                          تأیید شده
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteRegistration(r.id)}
                        className="rounded-lg bg-rose-100 hover:bg-rose-200 p-1.5 text-rose-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ================= تب ۳: ارسال نوتیفیکیشن اختصاصی ================= */}
        {activeTab === "notifications" && (
          <div className="space-y-4">
            <form
              onSubmit={handleSendNotification}
              className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200 space-y-3.5"
            >
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <Send className="h-4 w-4 text-rose-800" />
                ارسال نوتیفیکیشن اختصاصی
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">نوع مخاطب:</label>
                  <select
                    value={nTargetType}
                    onChange={(e) => setNTargetType(e.target.value as any)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white font-bold"
                  >
                    <option value="all">همه کاربران آکادمی (مربی، بازیکن، والدین)</option>
                    <option value="role">بر اساس نقش (فقط مربیان / بازیکنان / والدین)</option>
                    <option value="class">یک کلاس خاص (مربی و بازیکنان و والدین آن کلاس)</option>
                    <option value="individual">فردی (ارسال اختصاصی به یک نفر)</option>
                  </select>
                </div>

                {nTargetType === "role" && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">انتخاب نقش:</label>
                    <select
                      value={nTargetRole}
                      onChange={(e) => setNTargetRole(e.target.value as any)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                    >
                      <option value="coach">همه مربیان</option>
                      <option value="athlete">همه ورزشکاران</option>
                      <option value="parent">همه والدین</option>
                    </select>
                  </div>
                )}

                {nTargetType === "class" && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">انتخاب کلاس:</label>
                    <select
                      value={nTargetClassId}
                      onChange={(e) => setNTargetClassId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          کد {c.class_code} — {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {nTargetType === "individual" && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">انتخاب فرد:</label>
                    <select
                      value={nTargetUserId}
                      onChange={(e) => setNTargetUserId(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                    >
                      {profiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.full_name} ({p.role === "coach" ? "مربی" : p.role === "parent" ? "ولی" : "ورزشکار"})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <input
                type="text"
                required
                placeholder="عنوان اعلان (مثلاً: تغییر ساعت تمرین سه‌شنبه)"
                value={nTitle}
                onChange={(e) => setNTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
              />

              <textarea
                rows={3}
                required
                placeholder="متن کامل پیام..."
                value={nMessage}
                onChange={(e) => setNMessage(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
              />

              <button
                type="submit"
                disabled={savingNotif}
                className="rounded-xl bg-slate-900 hover:bg-slate-800 px-6 py-2.5 text-xs font-bold text-white transition disabled:opacity-60"
              >
                {savingNotif ? "در حال ارسال..." : "ارسال نوتیفیکیشن"}
              </button>
            </form>

            {/* تاریخچه نوتیفیکیشن‌های ارسال‌شده */}
            <div className="space-y-2">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-white border border-slate-200 p-3.5 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold">
                        {n.target_type === "all"
                          ? "همگانی"
                          : n.target_type === "role"
                          ? `نقش: ${n.target_role}`
                          : n.target_type === "class"
                          ? "کلاسی"
                          : "فردی"}
                      </span>
                      <span className="font-extrabold text-slate-900">{n.title}</span>
                    </div>
                    <p className="text-slate-600 mt-1">{n.message}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteNotification(n.id)}
                    className="rounded-xl bg-rose-50 hover:bg-rose-100 p-2 text-rose-700 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
