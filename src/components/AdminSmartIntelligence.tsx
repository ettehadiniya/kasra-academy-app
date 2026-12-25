"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  ArrowRight,
  Brain,
  AlertTriangle,
  Users,
  TrendingDown,
  Wallet,
  Copy,
  Check,
  Search,
  ExternalLink,
  ShieldAlert,
  Sparkles,
  BookOpen,
} from "lucide-react";

interface ClassIntelRow {
  class_id: string;
  class_code: string | null;
  class_title: string | null;
  schedule_days: string | null;
  schedule_time: string | null;
  capacity: number;
  term_title: string | null;
  is_active_term: boolean | null;
  coach_name: string | null;
  enrolled_count: number;
  fill_rate_pct: number;
  total_tuition: number;
  total_paid: number;
  total_debt: number;
  unpaid_members_count: number;
  held_sessions: number;
  avg_attendance_pct: number | null;
  active_drills_count: number;
  high_risk_athletes: number;
  insurance_issue_count: number;
}

interface AthleteIntelRow {
  athlete_id: string;
  full_name: string | null;
  phone: string | null;
  member_code: string | null;
  class_id: string | null;
  class_code: string | null;
  class_title: string | null;
  remaining_tuition: number;
  attendance_rate_pct: number | null;
  present_count: number;
  absent_count: number;
  total_sessions: number;
  insurance_status: string | null;
  risk_level: "high" | "medium" | "low" | string;
}

function fmtToman(n: number | null | undefined): string {
  return `${Math.max(0, Math.round(Number(n || 0))).toLocaleString("fa-IR")} تومان`;
}

export default function AdminSmartIntelligence() {
  const [classes, setClasses] = useState<ClassIntelRow[]>([]);
  const [athletes, setAthletes] = useState<AthleteIntelRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedClassId, setSelectedClassId] = useState<string>("all");
  const [riskFilter, setRiskFilter] = useState<"all" | "high" | "medium" | "low">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedClassId, setCopiedClassId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function loadAll() {
      setLoading(true);
      setError(null);
      try {
        const [clsRes, athRes] = await Promise.all([
          supabase
            .from("admin_class_intelligence_view")
            .select("*")
            .order("class_code", { ascending: true }),
          supabase
            .from("admin_athlete_intelligence_view")
            .select(
              "athlete_id, full_name, phone, member_code, class_id, class_code, class_title, remaining_tuition, attendance_rate_pct, present_count, absent_count, total_sessions, insurance_status, risk_level"
            )
            .order("full_name", { ascending: true }),
        ]);

        if (!mounted) return;
        if (clsRes.error) throw new Error(clsRes.error.message);
        if (athRes.error) throw new Error(athRes.error.message);

        setClasses((clsRes.data || []) as ClassIntelRow[]);
        setAthletes((athRes.data || []) as AthleteIntelRow[]);
      } catch (e: unknown) {
        if (mounted) {
          setError(
            e instanceof Error ? e.message : "خطا در دریافت داده‌های تحلیلی"
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void loadAll();
    return () => {
      mounted = false;
    };
  }, []);

  // شاخص‌های کلان آکادمی
  const summary = useMemo(() => {
    const totalAthletes = athletes.length;
    const highRiskCount = athletes.filter((a) => a.risk_level === "high").length;
    const totalDebt = classes.reduce((acc, c) => acc + Number(c.total_debt || 0), 0);
    const validAtt = classes.filter((c) => c.avg_attendance_pct !== null);
    const avgAttendance =
      validAtt.length > 0
        ? Math.round(
            validAtt.reduce((acc, c) => acc + Number(c.avg_attendance_pct || 0), 0) /
              validAtt.length
          )
        : 0;
    return { totalAthletes, highRiskCount, totalDebt, avgAttendance };
  }, [classes, athletes]);

  // کشف خودکار روابط میان داده‌ها (Smart Insights)
  const smartInsights = useMemo(() => {
    const list: Array<{
      level: "high" | "medium" | "ok";
      title: string;
      detail: string;
    }> = [];

    // ۱. کلاس‌های پرظرفیت اما با افت شدید حضور
    const lowAttHighFill = classes.filter(
      (c) => c.fill_rate_pct >= 75 && c.avg_attendance_pct !== null && c.avg_attendance_pct < 60
    );
    for (const c of lowAttHighFill) {
      list.push({
        level: "high",
        title: `افت شدید حضور در کلاس پرظرفیت (${c.class_title || c.class_code})`,
        detail: `ظرفیت این کلاس ${c.fill_rate_pct.toLocaleString("fa-IR")}٪ تکمیل شده اما میانگین حضور فقط ${c.avg_attendance_pct?.toLocaleString("fa-IR")}٪ است. بررسی زمان‌بندی یا پیگیری غایبین با مربی (${c.coach_name || "نامشخص"}) ضروری است.`,
      });
    }

    // ۲. کلاس‌های فعال بدون تمرین خانگی
    const noDrills = classes.filter(
      (c) => c.enrolled_count > 0 && c.active_drills_count === 0
    );
    if (noDrills.length > 0) {
      list.push({
        level: "medium",
        title: `${noDrills.length.toLocaleString("fa-IR")} کلاس بدون تمرین خانگی فعال`,
        detail: `کلاس‌های ${noDrills.map((x) => x.class_code || x.class_title).join("، ")} تمرین خانگی فعالی ندارند. تعریف تمرین هفتگی نرخ پیشرفت و درگیری بچه‌ها را بالا می‌برد.`,
      });
    }

    // ۳. هشدار بیمه ورزشی
    const totalInsIssues = classes.reduce(
      (acc, c) => acc + Number(c.insurance_issue_count || 0),
      0
    );
    if (totalInsIssues > 0) {
      list.push({
        level: "high",
        title: `${totalInsIssues.toLocaleString("fa-IR")} ورزشکار دارای نقص یا انقضای بیمه`,
        detail: `از لیست زیر با فیلتر «ریسک بالا» وارد پرونده یکپارچه هر ورزشکار شوید و پیام آماده تمدید بیمه را برای والدین ارسال کنید.`,
      });
    }

    if (list.length === 0) {
      list.push({
        level: "ok",
        title: "شاخص‌های کلاسی در وضعیت متعادل هستند",
        detail: "در حال حاضر ناهنجاری بحرانی بین ظرفیت، حضورغیاب و بیمه‌ها شناسایی نشد.",
      });
    }

    return list;
  }, [classes]);

  // فیلتر لیست ورزشکاران
  const filteredAthletes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return athletes.filter((a) => {
      if (selectedClassId !== "all" && a.class_id !== selectedClassId) return false;
      if (riskFilter !== "all" && a.risk_level !== riskFilter) return false;
      if (q) {
        const hay = `${a.full_name || ""} ${a.phone || ""} ${a.member_code || ""} ${a.class_title || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [athletes, selectedClassId, riskFilter, searchQuery]);

  async function handleCopyCoachFeedback(cls: ClassIntelRow) {
    const text = [
      `گزارش مدیریتی کلاس ${cls.class_title || cls.class_code} (مربی: ${cls.coach_name || "محترم"}):`,
      `• تعداد ورزشکاران: ${cls.enrolled_count.toLocaleString("fa-IR")} نفر (تکمیل ظرفیت: ${cls.fill_rate_pct.toLocaleString("fa-IR")}٪)`,
      `• میانگین حضور در ${cls.held_sessions.toLocaleString("fa-IR")} جلسه برگزارشده: ${
        cls.avg_attendance_pct !== null ? `${cls.avg_attendance_pct.toLocaleString("fa-IR")}٪` : "ثبت نشده"
      }`,
      `• تمرین خانگی فعال: ${cls.active_drills_count.toLocaleString("fa-IR")} مورد`,
      cls.avg_attendance_pct !== null && cls.avg_attendance_pct < 70
        ? `⚠️ نکته مدیریتی: نرخ حضور کلاس پایین‌تر از حد مطلوب است. لطفاً غایبین اخیر را بررسی و در جلسه آینده پیگیری انگیزشی انجام دهید.`
        : `✅ وضعیت نظم کلاس مطلوب است. لطفاً ثبت ارزیابی‌های فنی و تمرین‌های خانگی ادامه یابد.`,
      `مدیریت آکادمی بسکتبال کسری`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopiedClassId(cls.class_id);
      setTimeout(() => setCopiedClassId(null), 2000);
    } catch {
      // ignore
    }
  }

  if (loading) {
    return (
      <div dir="rtl" className="mx-auto max-w-6xl p-6 text-center text-sm font-bold text-slate-500">
        در حال تحلیل هوشمند داده‌های کلاس‌ها و ورزشکاران...
      </div>
    );
  }

  if (error) {
    return (
      <div dir="rtl" className="mx-auto max-w-4xl p-6 space-y-4">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center text-sm font-bold text-rose-800">
          {error}
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="mx-auto max-w-6xl p-4 sm:p-6 space-y-6">
      {/* هدر */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 text-rose-800 px-3 py-1 text-[11px] font-black">
            <Brain className="h-3.5 w-3.5" />
            <span>هوش تجاری و تصمیم‌یار آکادمی کسری</span>
          </div>
          <h1 className="text-lg sm:text-xl font-black text-slate-900">
            گزارش هوشمند کلاس‌ها و پروفایل یکپارچه ورزشکاران
          </h1>
        </div>

        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 px-3.5 py-2 text-xs font-black text-slate-700 shadow-sm transition"
        >
          <ArrowRight className="h-4 w-4" />
          <span>بازگشت به داشبورد</span>
        </Link>
      </div>

      {/* کارت‌های شاخص کلان */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <Users className="h-4 w-4 text-slate-700" />
            <span>کل ورزشکاران</span>
          </div>
          <div className="mt-1.5 text-2xl font-black text-slate-900">
            {summary.totalAthletes.toLocaleString("fa-IR")}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-emerald-600" />
            <span>میانگین حضور کل</span>
          </div>
          <div className="mt-1.5 text-2xl font-black text-emerald-700">
            {summary.avgAttendance.toLocaleString("fa-IR")}٪
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-rose-200 p-4 shadow-sm">
          <div className="text-[11px] font-bold text-rose-700 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            <span>نیازمند پیگیری فوری</span>
          </div>
          <div className="mt-1.5 text-2xl font-black text-rose-700">
            {summary.highRiskCount.toLocaleString("fa-IR")} نفر
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
            <Wallet className="h-4 w-4 text-amber-600" />
            <span>کل مانده شهریه‌ها</span>
          </div>
          <div className="mt-1.5 text-base sm:text-lg font-black text-slate-900">
            {fmtToman(summary.totalDebt)}
          </div>
        </div>
      </div>

      {/* بخش ۱: کشف خودکار روابط میان داده‌ها */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
        <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
          <TrendingDown className="h-4 w-4 text-rose-700" />
          <span>تحلیل‌ها و هشدارهای هوشمند (کشف خودکار روابط)</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {smartInsights.map((ins, idx) => (
            <div
              key={idx}
              className={`rounded-xl border p-3.5 text-xs space-y-1 ${
                ins.level === "high"
                  ? "bg-rose-50 border-rose-200 text-rose-900"
                  : ins.level === "medium"
                  ? "bg-amber-50 border-amber-200 text-amber-950"
                  : "bg-emerald-50 border-emerald-200 text-emerald-900"
              }`}
            >
              <div className="font-black">{ins.title}</div>
              <div className="leading-5 opacity-90">{ins.detail}</div>
            </div>
          ))}
        </div>
      </section>

      {/* بخش ۲: تحلیل مقایسه‌ای کلاس‌ها + بازخورد آماده به مربی */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
        <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
          <BookOpen className="h-4 w-4 text-slate-800" />
          <span>کارنامه هوشمند کلاس‌ها</span>
        </h2>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-600 font-bold">
              <tr>
                <th className="p-3">کلاس / مربی</th>
                <th className="p-3">ظرفیت</th>
                <th className="p-3">میانگین حضور</th>
                <th className="p-3">تمرین خانگی</th>
                <th className="p-3">معوقه مالی</th>
                <th className="p-3">اقدام مدیریتی</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classes.map((cls) => {
                const lowAtt =
                  cls.avg_attendance_pct !== null && cls.avg_attendance_pct < 65;
                return (
                  <tr key={cls.class_id} className="hover:bg-slate-50/70">
                    <td className="p-3">
                      <div className="font-black text-slate-900">
                        {cls.class_title || `کد ${cls.class_code}`}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        مربی: {cls.coach_name || "نامشخص"}
                      </div>
                    </td>
                    <td className="p-3 font-bold">
                      {cls.enrolled_count.toLocaleString("fa-IR")} نفر (
                      {cls.fill_rate_pct.toLocaleString("fa-IR")}٪)
                    </td>
                    <td className="p-3">
                      <span
                        className={`inline-block rounded-lg px-2.5 py-1 font-black ${
                          cls.avg_attendance_pct === null
                            ? "bg-slate-100 text-slate-500"
                            : lowAtt
                            ? "bg-rose-100 text-rose-800"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {cls.avg_attendance_pct !== null
                          ? `${cls.avg_attendance_pct.toLocaleString("fa-IR")}٪`
                          : "—"}
                      </span>
                    </td>
                    <td className="p-3 font-bold text-slate-700">
                      {cls.active_drills_count.toLocaleString("fa-IR")} فعال
                    </td>
                    <td className="p-3 font-bold text-slate-700">
                      {cls.total_debt > 0 ? fmtToman(cls.total_debt) : "تسویه"}
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => void handleCopyCoachFeedback(cls)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-rose-700 text-white px-2.5 py-1.5 text-[11px] font-bold transition"
                      >
                        {copiedClassId === cls.class_id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-300" />
                            <span>کپی شد</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>بازخورد به مربی</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* بخش ۳: دایرکتوری یکپارچه ورزشکاران با لینک مستقیم به پروفایل ۳۶۰ */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
            <ShieldAlert className="h-4 w-4 text-rose-700" />
            <span>دسترسی مستقیم به پروفایل یکپارچه ورزشکاران</span>
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="جستجوی نام، موبایل یا کد..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="rounded-xl border border-slate-300 pr-8 pl-3 py-1.5 text-xs"
              />
            </div>

            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
            >
              <option value="all">همه کلاس‌ها</option>
              {classes.map((c) => (
                <option key={c.class_id} value={c.class_id}>
                  {c.class_title || c.class_code}
                </option>
              ))}
            </select>

            <select
              value={riskFilter}
              onChange={(e) =>
                setRiskFilter(e.target.value as "all" | "high" | "medium" | "low")
              }
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
            >
              <option value="all">همه وضعیت‌ها</option>
              <option value="high">ریسک بالا (پیگیری فوری)</option>
              <option value="medium">نیازمند توجه</option>
              <option value="low">وضعیت پایدار</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredAthletes.slice(0, 60).map((ath) => {
            const badge =
              ath.risk_level === "high"
                ? "bg-rose-100 text-rose-800"
                : ath.risk_level === "medium"
                ? "bg-amber-100 text-amber-900"
                : "bg-emerald-100 text-emerald-800";

            return (
              <div
                key={ath.athlete_id}
                className="rounded-xl border border-slate-200 p-3 flex flex-col justify-between gap-3 hover:border-rose-300 transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-slate-900">
                      {ath.full_name || "بدون نام"}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {ath.class_title || ath.class_code || "بدون کلاس"}
                    </div>
                  </div>
                  <span className={`rounded-md px-2 py-0.5 text-[10px] font-black ${badge}`}>
                    {ath.risk_level === "high"
                      ? "پیگیری فوری"
                      : ath.risk_level === "medium"
                      ? "نیاز به توجه"
                      : "پایدار"}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-600 border-t border-slate-100 pt-2">
                  <span>
                    حضور:{" "}
                    <strong>
                      {ath.attendance_rate_pct !== null
                        ? `${ath.attendance_rate_pct.toLocaleString("fa-IR")}٪`
                        : "—"}
                    </strong>
                  </span>
                  <Link
                    href={`/dashboard/athletes/${ath.athlete_id}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-rose-700 text-white px-2.5 py-1 text-[11px] font-bold transition"
                  >
                    <span>پرونده یکپارچه</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
