"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  Trophy,
  Calendar,
  BookOpen,
  LogIn,
  MapPin,
  CheckCircle2,
  Sparkles,
  Users,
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

  // فرم درخواست تعیین سطح
  const [applicantName, setApplicantName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [age, setAge] = useState("");
  const [experience, setExperience] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);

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
      setSubmitMessage("خطا در ثبت درخواست. لطفاً اتصال دیتابیس را بررسی کنید.");
    } else {
      setSubmitMessage(
        "درخواست تعیین سطح شما با موفقیت ثبت شد! به‌زودی با شما تماس می‌گیریم."
      );
      setApplicantName("");
      setParentPhone("");
      setAge("");
      setExperience("");
    }
  }

  return (
    <main className="pb-20">
      {/* هدر و بنر اصلی */}
      <header className="kasra-gradient rounded-b-3xl p-6 text-white shadow-lg">
        <div className="flex items-center justify-between">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              تأسیس ۱۳۹۳ | نیشابور
            </span>
            <h1 className="mt-2 text-2xl font-black tracking-tight">
              آکادمی بسکتبال کسری
            </h1>
            <p className="mt-1 flex items-center gap-1 text-xs text-slate-200">
              <MapPin className="h-3.5 w-3.5 text-amber-400" />
              سالن وکیلی ۹۹ (بلوار جانبازان، انتهای بلوار قدس غربی)
            </p>
          </div>
          <Link
            href="/login"
            className="flex flex-col items-center gap-1 rounded-2xl bg-kasra-crimson px-3.5 py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-kasra-crimsonHover"
          >
            <LogIn className="h-5 w-5" />
            <span>ورود اعضا</span>
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-white/10 p-2.5 backdrop-blur-sm">
            <div className="text-lg font-black text-amber-400">۴ سطح</div>
            <div className="text-[11px] text-slate-200">آموزش استاندارد</div>
          </div>
          <div className="rounded-2xl bg-white/10 p-2.5 backdrop-blur-sm">
            <div className="text-lg font-black text-white">
              {classes.length || 6} کلاس
            </div>
            <div className="text-[11px] text-slate-200">ترم فعال</div>
          </div>
          <div className="rounded-2xl bg-white/10 p-2.5 backdrop-blur-sm">
            <div className="text-lg font-black text-emerald-400">LTAD</div>
            <div className="text-[11px] text-slate-200">ارزیابی علمی</div>
          </div>
        </div>
      </header>

      <div className="space-y-6 p-4">
        {/* بخش ۱: زمان‌بندی کلاس‌ها */}
        <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200/70">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-kasra-navy">
              <Calendar className="h-5 w-5 text-kasra-crimson" />
              برنامه کلاس‌های فعال
            </h2>
            <span className="text-xs text-slate-500">ظرفیت استاندارد ۱۴ نفر</span>
          </div>

          {loading ? (
            <div className="py-6 text-center text-xs text-slate-400">
              در حال دریافت لیست کلاس‌ها از Supabase...
            </div>
          ) : classes.length === 0 ? (
            <div className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
              کلاسی برای نمایش عمومی یافت نشد.
            </div>
          ) : (
            <div className="space-y-2.5">
              {classes.map((cls) => (
                <div
                  key={cls.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-kasra-navy px-2 py-0.5 text-xs font-bold text-white">
                        کد {cls.class_code}
                      </span>
                      <span className="text-sm font-bold text-slate-800">
                        {cls.title}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {cls.schedule_days || "برنامه در سالن"} |{" "}
                      {cls.schedule_time || "هماهنگی با مربی"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-xs font-semibold text-kasra-crimson">
                    <Users className="h-4 w-4" />
                    <span>{cls.capacity} نفر</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* بخش ۲: مسابقات و جشنواره‌ها */}
        <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200/70">
          <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold text-kasra-navy">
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
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-800">
                      {evt.title}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      {evt.event_type}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    📅 {evt.event_date} | 📍 {evt.location}
                  </p>
                  {evt.fee_amount > 0 && (
                    <p className="mt-1 text-xs font-semibold text-kasra-crimson">
                      ورودی: {evt.fee_amount.toLocaleString("fa-IR")} تومان
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* بخش ۳: کتابخانه و منابع آموزشی */}
        <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200/70">
          <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold text-kasra-navy">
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
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {resources.map((res) => (
                <div
                  key={res.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <span className="text-[11px] font-semibold text-emerald-700">
                    {res.category}
                  </span>
                  <h3 className="mt-1 text-sm font-bold text-slate-800">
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

        {/* بخش ۴: فرم درخواست تعیین سطح */}
        <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200/70">
          <h2 className="mb-1 flex items-center gap-2 text-base font-extrabold text-kasra-navy">
            <CheckCircle2 className="h-5 w-5 text-kasra-crimson" />
            درخواست جلسه تعیین سطح (بازیکنان جدید)
          </h2>
          <p className="mb-4 text-xs text-slate-500">
            اگر هنوز سطح خود را نمی‌دانید، فرم زیر را پر کنید تا مربیان آکادمی با شما هماهنگ کنند.
          </p>

          <form onSubmit={handlePlacementSubmit} className="space-y-3">
            <input
              type="text"
              required
              placeholder="نام و نام خانوادگی بازیکن"
              value={applicantName}
              onChange={(e) => setApplicantName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-kasra-navy"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="tel"
                required
                placeholder="شماره تماس ولی"
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-kasra-navy"
              />
              <input
                type="number"
                placeholder="سن بازیکن"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-kasra-navy"
              />
            </div>
            <textarea
              rows={2}
              placeholder="سابقه ورزشی یا توضیحات (اختیاری)"
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-kasra-navy"
            />

            {submitMessage && (
              <div className="rounded-xl bg-slate-100 p-3 text-xs font-medium text-slate-700">
                {submitMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-kasra-crimson py-3 text-sm font-bold text-white shadow-sm transition hover:bg-kasra-crimsonHover disabled:opacity-60"
            >
              {submitting ? "در حال ثبت..." : "ثبت درخواست تعیین سطح"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
