"use client";

import HomeShowcase from "@/components/HomeShowcase";
import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import BannersSection from "@/components/BannersSection";
import PodcastSection from "@/components/PodcastSection";
import {
  Trophy,
  Calendar,
  BookOpen,
  LogIn,
  MapPin,
  CheckCircle2,
  Sparkles,
  Users,
  X,
  ChevronLeft,
  Clock,
} from "lucide-react";

type PublicClass = {
  id: string;
  class_code: string;
  title: string;
  capacity: number;
  schedule_days: string | null;
  schedule_time: string | null;
};

type PublicEvent = {
  id: string;
  title: string;
  event_type: string;
  event_date: string;
  location: string;
  fee_amount: number;
};

type PublicResource = {
  id: string;
  title: string;
  summary: string | null;
  category: string;
  resource_type: string;
};

export default function PublicLandingPage() {
  const [classes, setClasses] = useState<PublicClass[]>([]);
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [resources, setResources] = useState<PublicResource[]>([]);
  const [loading, setLoading] = useState(true);

  // وضعیت باز/بسته بودن پنجره برنامه کلاس‌ها
  const [showClassesModal, setShowClassesModal] = useState(false);

  // فرم درخواست تعیین سطح
  const [applicantName, setApplicantName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [age, setAge] = useState("");
  const [experience, setExperience] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    async function loadPublicData() {
      const [clsRes, evtRes, libRes] = await Promise.all([
        supabase
          .from("classes")
          .select("id, class_code, title, capacity, schedule_days, schedule_time")
          .eq("is_public", true)
          .order("class_code"),
        supabase
          .from("events")
          .select("id, title, event_type, event_date, location, fee_amount")
          .eq("is_public", true)
          .eq("status", "open")
          .order("event_date"),
        supabase
          .from("library_resources")
          .select("id, title, summary, category, resource_type")
          .eq("is_public", true)
          .limit(4),
      ]);

      if (clsRes.data) setClasses(clsRes.data);
      if (evtRes.data) setEvents(evtRes.data);
      if (libRes.data) setResources(libRes.data);
      setLoading(false);
    }

    loadPublicData();
  }, []);

  async function handlePlacementSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!applicantName.trim() || !parentPhone.trim()) return;
    setSubmitting(true);
    setSubmitMessage(null);

    const { error } = await supabase.from("placement_requests").insert({
      applicant_name: applicantName.trim(),
      parent_phone: parentPhone.trim(),
      age: age ? Number(age) : null,
      experience_summary: experience.trim() || null,
      status: "new",
    });

    setSubmitting(false);
    if (error) {
      setSubmitMessage({
        type: "error",
        text: "خطا در ثبت درخواست. لطفاً دوباره تلاش کنید.",
      });
    } else {
      setSubmitMessage({
        type: "success",
        text: "درخواست تعیین سطح شما با موفقیت ثبت شد! به‌زودی با شما تماس می‌گیریم.",
      });
      setApplicantName("");
      setParentPhone("");
      setAge("");
      setExperience("");
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      {/* بخش گرافیکی بالای صفحه (Hero) */}
      <header className="relative overflow-hidden bg-gradient-to-bl from-slate-950 via-slate-900 to-rose-950 text-white shadow-xl rounded-b-[2.25rem]">
        {/* افکت‌های نوری پس‌زمینه */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-rose-700/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -right-16 h-60 w-60 rounded-full bg-orange-500/15 blur-3xl" />

        <div className="relative mx-auto max-w-4xl px-5 pt-6 pb-8">
          {/* نوار بالا */}
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-[11px] font-bold text-amber-300 backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5" />
              تأسیس ۱۳۹۳ | نیشابور
            </span>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-800 hover:bg-rose-700 px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-rose-950/50 transition"
            >
              <LogIn className="h-4 w-4" />
              <span>ورود اعضا</span>
            </Link>
          </div>

          {/* مرکز هدر: لوگو و معرفی */}
          <div className="mt-6 flex flex-col items-center text-center sm:flex-row sm:text-right sm:gap-6">
            <div className="relative shrink-0">
              <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-3xl overflow-hidden bg-slate-950 p-1.5 ring-2 ring-amber-400/50 shadow-2xl">
                <img
                  src="/kasra-logo.jpg"
                  alt="لوگوی آکادمی بسکتبال کسری"
                  className="h-full w-full rounded-2xl object-contain"
                />
              </div>
            </div>

            <div className="mt-4 sm:mt-0 flex-1">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                آکادمی بسکتبال کسری
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-300 leading-6">
                آموزش تخصصی و علمی بسکتبال پایه (۷ تا ۱۶ سال) با سیستم ارزیابی
                مهارتی و کارنامه آنلاین
              </p>
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-amber-200/90">
                <MapPin className="h-3.5 w-3.5 text-orange-400 shrink-0" />
                سالن وکیلی ۹۹ (بلوار جانبازان، انتهای بلوار قدس غربی)
              </p>
            </div>
          </div>

          {/* آمار کوتاه */}
          <div className="mt-6 grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-2xl bg-white/10 border border-white/10 p-3 backdrop-blur-sm">
              <div className="text-lg font-black text-amber-300">۴ سطح</div>
              <div className="text-[11px] text-slate-300">آموزش استاندارد</div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/10 p-3 backdrop-blur-sm">
              <div className="text-lg font-black text-white">
                {classes.length || 6} کلاس
              </div>
              <div className="text-[11px] text-slate-300">ترم فعال</div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/10 p-3 backdrop-blur-sm">
              <div className="text-lg font-black text-emerald-300">LTAD</div>
              <div className="text-[11px] text-slate-300">ارزیابی علمی</div>
            </div>
          </div>
        </div>
      </header>

      {/* محتوای اصلی */}
      <div className="mx-auto max-w-4xl space-y-5 px-4 -mt-4 relative z-10">
        {/* دکمه کلیکی برنامه کلاس‌ها (به‌جای اشغال کل صفحه) */}
        <button
          type="button"
          onClick={() => setShowClassesModal(true)}
          className="w-full flex items-center justify-between rounded-2xl bg-white p-4 shadow-md border border-slate-200 hover:border-rose-400 hover:shadow-lg transition text-right group"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-900 to-slate-900 text-amber-300 shadow-sm">
              <Calendar className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-slate-900">
                  مشاهده برنامه و ساعت کلاس‌های فعال
                </h2>
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-900">
                  {loading ? "..." : `${classes.length} کلاس`}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                برای دیدن روزها، ساعت برگزاری و ظرفیت کلاس‌ها کلیک کنید
              </p>
            </div>
          </div>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 group-hover:bg-rose-900 group-hover:text-white transition">
            <ChevronLeft className="h-5 w-5" />
          </div>
        </button>

        {/* بنرهای تبلیغاتی، اطلاع‌رسانی و ثبت‌نام جشنواره‌ها */}
        <BannersSection />

        {/* بخش مسابقات و منابع در دو ستون در دسکتاپ */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* مسابقات و رویدادها */}
          <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200/80">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-black text-slate-900">
              <Trophy className="h-5 w-5 text-amber-500" />
              مسابقات و رویدادهای پیش‌رو
            </h2>

            {loading ? (
              <div className="py-4 text-center text-xs text-slate-400">
                در حال بارگذاری رویدادها...
              </div>
            ) : events.length === 0 ? (
              <div className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                در حال حاضر رویداد باز جدیدی ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-2.5">
                {events.map((evt) => (
                  <div
                    key={evt.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/80 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-800">
                        {evt.title}
                      </span>
                      <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        {evt.event_type}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      📅 {evt.event_date} | 📍 {evt.location}
                    </p>
                    {evt.fee_amount > 0 && (
                      <p className="mt-1 text-xs font-bold text-rose-800">
                        ورودی: {evt.fee_amount.toLocaleString("fa-IR")} تومان
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* کتابخانه و منابع آموزشی */}
          <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200/80">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-black text-slate-900">
              <BookOpen className="h-5 w-5 text-emerald-600" />
              منابع و آموزش‌های بسکتبال
            </h2>

            {loading ? (
              <div className="py-4 text-center text-xs text-slate-400">
                در حال بارگذاری منابع...
              </div>
            ) : resources.length === 0 ? (
              <div className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                منبع آموزشی عمومی ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-2.5">
                {resources.map((res) => (
                  <div
                    key={res.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/80 p-3"
                  >
                    <span className="text-[11px] font-bold text-emerald-700">
                      {res.category}
                    </span>
                    <h3 className="mt-0.5 text-sm font-bold text-slate-800">
                      {res.title}
                    </h3>
                    {res.summary && (
                      <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                        {res.summary}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* بخش پادکست‌های آموزشی */}
        <PodcastSection />

        {/* فرم درخواست تعیین سطح */}
        <section className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200/80">
          <div className="mb-4 border-b border-slate-100 pb-3">
            <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
              <CheckCircle2 className="h-5 w-5 text-rose-800" />
              درخواست جلسه تعیین سطح (بازیکنان جدید)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              اگر هنوز سطح خود را نمی‌دانید، فرم زیر را پر کنید تا مربیان آکادمی
              با شما هماهنگ کنند.
            </p>
          </div>

          <form onSubmit={handlePlacementSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="نام و نام خانوادگی بازیکن *"
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm outline-none focus:border-rose-800 focus:bg-white transition"
              />
              <input
                type="tel"
                required
                placeholder="شماره تماس ولی *"
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm outline-none focus:border-rose-800 focus:bg-white transition"
              />
              <input
                type="number"
                placeholder="سن بازیکن"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm outline-none focus:border-rose-800 focus:bg-white transition"
              />
            </div>

            <textarea
              rows={2}
              placeholder="سابقه ورزشی یا توضیحات (اختیاری)"
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm outline-none focus:border-rose-800 focus:bg-white transition"
            />

            {submitMessage && (
              <div
                className={
                  "rounded-xl p-3 text-xs font-bold border " +
                  (submitMessage.type === "success"
                    ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                    : "bg-rose-50 text-rose-900 border-rose-200")
                }
              >
                {submitMessage.text}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto sm:px-8 rounded-xl bg-rose-900 hover:bg-rose-800 py-3 text-sm font-bold text-white shadow-sm transition disabled:opacity-60"
            >
              {submitting ? "در حال ثبت..." : "ثبت درخواست تعیین سطح"}
            </button>
          </form>
        </section>
      </div>

      {/* پنجره بازشونده (Modal) برنامه کلاس‌ها */}
      {showClassesModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setShowClassesModal(false)}
        >
          <div
            className="w-full max-w-xl max-h-[85vh] overflow-hidden rounded-3xl bg-white shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* هدر مودال */}
            <div className="flex items-center justify-between bg-gradient-to-l from-slate-900 to-rose-950 px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <Calendar className="h-5 w-5 text-amber-300" />
                <div>
                  <h3 className="text-base font-black">برنامه کلاس‌های فعال</h3>
                  <p className="text-[11px] text-slate-300">
                    ظرفیت استاندارد هر کلاس ۱۴ نفر | سالن وکیلی ۹۹
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowClassesModal(false)}
                className="rounded-xl bg-white/10 p-1.5 text-white hover:bg-white/20 transition"
                aria-label="بستن"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* لیست کلاس‌ها */}
            <div className="overflow-y-auto p-4 space-y-2.5">
              {loading ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  در حال دریافت لیست کلاس‌ها...
                </div>
              ) : classes.length === 0 ? (
                <div className="rounded-2xl bg-slate-50 p-6 text-center text-xs text-slate-500">
                  کلاسی برای نمایش عمومی یافت نشد.
                </div>
              ) : (
                classes.map((cls) => (
                  <div
                    key={cls.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 hover:border-rose-300 transition"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-amber-300">
                          کد {cls.class_code}
                        </span>
                        <span className="text-sm font-extrabold text-slate-900">
                          {cls.title}
                        </span>
                      </div>
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600">
                        <Clock className="h-3.5 w-3.5 text-rose-800 shrink-0" />
                        <span>
                          {cls.schedule_days || "برنامه در سالن"} |{" "}
                          {cls.schedule_time || "هماهنگی با مربی"}
                        </span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1 rounded-xl bg-rose-50 border border-rose-200/70 px-2.5 py-1.5 text-xs font-bold text-rose-900">
                      <Users className="h-3.5 w-3.5" />
                      <span>{cls.capacity} نفر</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* فوتر مودال */}
            <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 flex justify-end">
              <button
                type="button"
                onClick={() => setShowClassesModal(false)}
                className="rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-2 text-xs font-bold text-white transition"
              >
                بستن پنجره
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
