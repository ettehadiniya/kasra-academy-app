export const dynamic = "force-dynamic";
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  Trophy,
  Calendar,
  BookOpen,
  LogIn,
  MapPin,
  CheckCircle2,
  Sparkles,
  Users,
  AlertTriangle,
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
      if (!isSupabaseConfigured) {
        setLoading(false);
        return;
      }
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
      setSubmitMessage("درخواست تعیین سطح شما با موفقیت ثبت شد! به‌زودی با شما تماس می‌گیریم.");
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

        {!isSupabaseConfigured && (
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-500/20 p-3 text-xs text-amber-100 border border-amber-400/40">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
            <span>
              متغیرهای محیطی Supabase هنوز تنظیم نشده‌اند. پس از وارد کردن
              NEXT_PUBLIC_SUPABASE_URL و NEXT_PUBLIC_SUPABASE_ANON_KEY در Vercel،
              داده‌های زنده نمایش داده می‌شوند.
            </span>
          </div>
        )}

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
            مسابقات و جشنواره‌های پیش‌رو
          </h2>
          {events.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
              رویداد جدیدی در حال حاضر باز نیست؛ به محض تعریف مسابقه در پنل مدیر،
              اینجا نمایش داده می‌شود.
            </p>
          ) : (
            <div className="space-y-2.5">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-amber-200 bg-amber-50/50 p-3"
                >
                  <div className="font-bold text-sm text-kasra-navy">
                    {ev.title}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-600">
                    <span>تاریخ: {ev.event_date}</span>
                    <span className="font-bold text-kasra-crimson">
                      {ev.fee_amount === 0
                        ? "رایگان"
                        : `${ev.fee_amount.toLocaleString("fa-IR")} تومان`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* بخش ۳: کتابخانه آموزش رایگان */}
        <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200/70">
          <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold text-kasra-navy">
            <BookOpen className="h-5 w-5 text-kasra-crimson" />
            کتابخانه آموزشی رایگان
          </h2>
          {resources.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
              فیلم‌ها و مقالات آموزشی عمومی پس از انتشار توسط مربیان اینجا قرار
              می‌گیرند.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              {resources.map((res) => (
                <div
                  key={res.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                >
                  <div className="text-sm font-bold text-slate-800">
                    {res.title}
                  </div>
                  {res.summary && (
                    <p className="mt-1 text-xs text-slate-500">{res.summary}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* بخش ۴: فرم درخواست تعیین سطح آنلاین */}
        <section className="rounded-2xl bg-kasra-navy p-5 text-white shadow-md">
          <h2 className="text-base font-extrabold text-amber-400">
            درخواست جلسه تعیین سطح (ثبت‌نام جدید)
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            فرم زیر مستقیماً در داشبورد مدیر آکادمی ثبت می‌شود.
          </p>

          <form onSubmit={handlePlacementSubmit} className="mt-4 space-y-3">
            <input
              type="text"
              required
              placeholder="نام و نام خانوادگی ورزشکار"
              value={applicantName}
              onChange={(e) => setApplicantName(e.target.value)}
              className="w-full rounded-xl bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-300 outline-none ring-1 ring-white/20 focus:ring-amber-400"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="tel"
                required
                placeholder="شماره تماس ولی (09...)"
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value)}
                className="w-full rounded-xl bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-300 outline-none ring-1 ring-white/20 focus:ring-amber-400"
              />
              <input
                type="number"
                placeholder="سن (مثلاً ۱۲)"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full rounded-xl bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-300 outline-none ring-1 ring-white/20 focus:ring-amber-400"
              />
            </div>
            <input
              type="text"
              placeholder="سابقه بسکتبال (مبتدی، مدرسه، باشگاهی...)"
              value={experience}
              onChange={(e) => setExperience(e.target.value)}
              className="w-full rounded-xl bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-300 outline-none ring-1 ring-white/20 focus:ring-amber-400"
            />
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-kasra-crimson py-3 text-sm font-bold text-white shadow transition hover:bg-kasra-crimsonHover disabled:opacity-50"
            >
              {submitting ? "در حال ثبت..." : "ثبت درخواست تعیین سطح"}
            </button>
          </form>

          {submitMessage && (
            <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-500/20 p-3 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{submitMessage}</span>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
