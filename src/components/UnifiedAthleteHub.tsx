"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import AthleteReport360 from "@/components/AthleteReport360";
import AthleteAdvancedProfile, {
  ViewerRole,
} from "@/components/AthleteAdvancedProfile";
import {
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
  User,
  Wallet,
  FileText,
  Sliders,
  Sparkles,
  ShoppingBag,
  ShieldAlert,
  CalendarDays,
  Star,
} from "lucide-react";

interface AthleteIntelRow {
  athlete_id: string;
  full_name: string | null;
  phone: string | null;
  username: string | null;
  member_code: string | null;
  avatar_url: string | null;
  is_active: boolean | null;
  playing_position: string | null;
  insurance_status: string | null;
  insurance_expiry_jalali: string | null;
  panel_access_restricted: boolean | null;
  class_id: string | null;
  class_code: string | null;
  class_title: string | null;
  term_title: string | null;
  tuition_amount: number;
  discount_amount: number;
  paid_amount: number;
  remaining_tuition: number;
  payment_status: string | null;
  pending_receipts_count: number;
  total_sessions: number;
  present_count: number;
  late_count: number;
  absent_count: number;
  attendance_rate_pct: number | null;
  last_session_date: string | null;
  shop_orders_count: number;
  shop_total_spent: number;
  risk_level: "high" | "medium" | "low" | string;
}

interface SessionEvalRow {
  id: string;
  session_number: number | null;
  learning_score: number | null;
  mastery_score: number | null;
  xp_awarded: number | null;
  eval_date: string | null;
  note: string | null;
  notes: string | null;
  created_at: string;
}

interface PaymentRow {
  id: string;
  amount: number | null;
  status: string | null;
  payment_method: string | null;
  payment_date_jalali: string | null;
  receipt_date_jalali: string | null;
  tracking_code: string | null;
  created_at: string;
}

interface ShopOrderRow {
  id: string;
  order_code: string | null;
  total_amount: number | null;
  order_status: string | null;
  payment_status: string | null;
  created_at: string;
}

type TabKey = "overview" | "report360" | "advanced" | "finance";
type FeedbackAudience = "parent" | "coach" | "athlete";

function getActorInfo(): { id: string; role: ViewerRole } {
  if (typeof window === "undefined") return { id: "", role: "admin" };
  try {
    const raw = localStorage.getItem("kasra_user");
    const parsed = raw ? JSON.parse(raw) : null;
    const id = typeof parsed?.id === "string" ? parsed.id.trim() : "";
    const roleRaw = String(parsed?.role || "admin").toLowerCase();
    const validRoles: ViewerRole[] = [
      "admin",
      "manager",
      "coach",
      "instructor",
      "parent",
      "athlete",
    ];
    const role = validRoles.includes(roleRaw as ViewerRole)
      ? (roleRaw as ViewerRole)
      : "admin";
    return { id, role };
  } catch {
    return { id: "", role: "admin" };
  }
}

function fmtToman(n: number | null | undefined): string {
  return `${Math.max(0, Math.round(Number(n || 0))).toLocaleString("fa-IR")} تومان`;
}

function fmtEvalDate(d?: string | null): string {
  if (!d) return "—";
  const s = String(d).trim();
  if (/^1[34]\d{2}[\/\-]/.test(s)) return s;
  try {
    const dt = new Date(s);
    if (Number.isNaN(dt.getTime())) return s;
    return dt.toLocaleDateString("fa-IR");
  } catch {
    return s;
  }
}

export default function UnifiedAthleteHub({
  athleteId,
}: {
  athleteId: string;
}) {
  const [actor, setActor] = useState<{ id: string; role: ViewerRole }>({
    id: "",
    role: "admin",
  });
  const [intel, setIntel] = useState<AthleteIntelRow | null>(null);
  const [sessionEvals, setSessionEvals] = useState<SessionEvalRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [orders, setOrders] = useState<ShopOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [feedbackAudience, setFeedbackAudience] =
    useState<FeedbackAudience>("parent");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setActor(getActorInfo());
  }, []);

  useEffect(() => {
    if (!athleteId) return;
    let mounted = true;

    async function loadUnifiedData() {
      setLoading(true);
      setError(null);
      try {
        const [intelRes, evalRes, payRes, orderRes] = await Promise.all([
          supabase
            .from("admin_athlete_intelligence_view")
            .select("*")
            .eq("athlete_id", athleteId)
            .maybeSingle(),
          supabase
            .from("athlete_curriculum_assessments")
            .select(
              "id, session_number, learning_score, mastery_score, xp_awarded, eval_date, note, notes, created_at"
            )
            .eq("athlete_id", athleteId)
            .order("session_number", { ascending: false, nullsFirst: false })
            .order("created_at", { ascending: false })
            .limit(24),
          supabase
            .from("tuition_payments")
            .select(
              "id, amount, status, payment_method, payment_date_jalali, receipt_date_jalali, tracking_code, created_at"
            )
            .eq("athlete_id", athleteId)
            .order("created_at", { ascending: false })
            .limit(10),
          supabase
            .from("shop_orders")
            .select(
              "id, order_code, total_amount, order_status, payment_status, created_at"
            )
            .eq("profile_id", athleteId)
            .order("created_at", { ascending: false })
            .limit(10),
        ]);

        if (!mounted) return;

        if (intelRes.error) {
          throw new Error(intelRes.error.message);
        }
        if (!intelRes.data) {
          throw new Error("پروفایل ورزشکار یافت نشد.");
        }

        setIntel(intelRes.data as AthleteIntelRow);
        if (!evalRes.error && Array.isArray(evalRes.data)) {
          setSessionEvals(evalRes.data as SessionEvalRow[]);
        }
        if (!payRes.error && Array.isArray(payRes.data)) {
          setPayments(payRes.data as PaymentRow[]);
        }
        if (!orderRes.error && Array.isArray(orderRes.data)) {
          setOrders(orderRes.data as ShopOrderRow[]);
        }
      } catch (e: unknown) {
        if (mounted) {
          setError(
            e instanceof Error ? e.message : "خطا در بارگذاری پرونده یکپارچه"
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void loadUnifiedData();
    return () => {
      mounted = false;
    };
  }, [athleteId]);

  // محاسبه میانگین ارزیابی ۵ نمره‌ای جلسات
  const evalSummary = useMemo(() => {
    const scores = sessionEvals
      .map((e) => Number(e.learning_score ?? e.mastery_score))
      .filter((n) => Number.isFinite(n) && n > 0);
    const avg =
      scores.length > 0
        ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1))
        : null;
    const totalXp = sessionEvals.reduce(
      (acc, e) => acc + Number(e.xp_awarded || 0),
      0
    );
    return { count: scores.length, avg, totalXp };
  }, [sessionEvals]);

  // تولید هشدارهای هوشمند بر اساس روابط میان داده‌ها
  const smartAlerts = useMemo(() => {
    if (!intel) return [];
    const alerts: Array<{
      level: "high" | "medium" | "ok";
      title: string;
      detail: string;
    }> = [];

    if (
      intel.total_sessions >= 3 &&
      intel.attendance_rate_pct !== null &&
      intel.attendance_rate_pct < 65
    ) {
      alerts.push({
        level: "high",
        title: "هشدار افت حضور و ریسک ریزش",
        detail: `نرخ حضور ${intel.attendance_rate_pct.toLocaleString("fa-IR")}٪ (${intel.absent_count.toLocaleString("fa-IR")} غیبت از ${intel.total_sessions.toLocaleString("fa-IR")} جلسه). پیگیری با والدین توصیه می‌شود.`,
      });
    } else if (
      intel.total_sessions >= 3 &&
      intel.attendance_rate_pct !== null &&
      intel.attendance_rate_pct < 80
    ) {
      alerts.push({
        level: "medium",
        title: "نظم حضور نیازمند توجه",
        detail: `نرخ حضور ${intel.attendance_rate_pct.toLocaleString("fa-IR")}٪ است. یادآوری نظم جلسات به پیشرفت فنی کمک می‌کند.`,
      });
    }

    if (evalSummary.avg !== null && evalSummary.avg < 3) {
      alerts.push({
        level: "medium",
        title: "افت میانگین ارزیابی ۵ نمره‌ای جلسات",
        detail: `میانگین نمرهٔ یادگیری در ${evalSummary.count.toLocaleString("fa-IR")} جلسهٔ ارزیابی‌شده ${evalSummary.avg} از ۵ است. تخصیص تمرین خانگی هدفمند توصیه می‌شود.`,
      });
    }

    const ins = String(intel.insurance_status || "").toLowerCase();
    if (ins === "expired" || ins === "none") {
      alerts.push({
        level: "high",
        title: "نقص یا انقضای بیمه ورزشی",
        detail:
          ins === "expired"
            ? `بیمه ورزشی منقضی شده است (${intel.insurance_expiry_jalali || "تاریخ نامشخص"}).`
            : "هنوز بیمه ورزشی معتبر برای این ورزشکار ثبت نشده است.",
      });
    }

    if (intel.remaining_tuition > 0) {
      alerts.push({
        level: "medium",
        title: "مانده شهریه ترم",
        detail: `مبلغ ${fmtToman(intel.remaining_tuition)} از شهریه ترم تسویه نشده است.`,
      });
    }

    if (intel.pending_receipts_count > 0) {
      alerts.push({
        level: "medium",
        title: "رسید پرداخت در انتظار تأیید",
        detail: `${intel.pending_receipts_count.toLocaleString("fa-IR")} رسید واریزی در انتظار بررسی مدیریت است.`,
      });
    }

    if (intel.panel_access_restricted) {
      alerts.push({
        level: "high",
        title: "محدودیت دسترسی پنل فعال است",
        detail: "دسترسی این ورزشکار به پنل در حال حاضر محدود شده است.",
      });
    }

    if (alerts.length === 0) {
      alerts.push({
        level: "ok",
        title: "وضعیت پایدار و مطلوب",
        detail:
          "هیچ هشدار انضباطی، فنی، بیمه‌ای یا مالی برای این ورزشکار شناسایی نشد.",
      });
    }

    return alerts;
  }, [intel, evalSummary]);

  // موتور تولید متن بازخورد آماده
  const generatedFeedback = useMemo(() => {
    if (!intel) return "";
    const name = intel.full_name || "ورزشکار عزیز";
    const cls = intel.class_title || intel.class_code || "کلاس جاری";
    const attText =
      intel.attendance_rate_pct !== null
        ? `${intel.attendance_rate_pct.toLocaleString("fa-IR")}٪ (${intel.present_count.toLocaleString("fa-IR")} حضور از ${intel.total_sessions.toLocaleString("fa-IR")} جلسه)`
        : "در حال تکمیل";
    const evalText =
      evalSummary.avg !== null
        ? `${evalSummary.avg} از ۵ (بر اساس ${evalSummary.count.toLocaleString("fa-IR")} ارزیابی جلسه‌ای)`
        : "هنوز ثبت نشده";

    if (feedbackAudience === "parent") {
      const notes: string[] = [];
      if (
        intel.attendance_rate_pct !== null &&
        intel.attendance_rate_pct < 75
      ) {
        notes.push(
          "• حضور منظم‌تر در جلسات نقش کلیدی در تثبیت مهارت‌های پایه دارد."
        );
      } else {
        notes.push("• نظم و پیگیری حضور در تمرینات بسیار خوب بوده است.");
      }
      if (evalSummary.avg !== null) {
        notes.push(`• میانگین ارزیابی ۵ نمره‌ای جلسات: ${evalText}`);
      }
      if (
        ["expired", "none"].includes(
          String(intel.insurance_status || "").toLowerCase()
        )
      ) {
        notes.push(
          "• لطفاً جهت ایمنی بیشتر، نسبت به تمدید/ارائه بیمه ورزشی اقدام فرمایید."
        );
      }
      if (intel.remaining_tuition > 0) {
        notes.push(
          `• یادآوری مالی: مانده شهریه ترم به مبلغ ${fmtToman(intel.remaining_tuition)} قابل تسویه است.`
        );
      }

      return [
        `با سلام و احترام خدمت ولی گرامی ${name} 🏀`,
        `گزارش خلاصه وضعیت در ${cls} (آکادمی بسکتبال کسری):`,
        `• نرخ حضور در تمرینات: ${attText}`,
        ...notes,
        `با تشکر از همراهی شما — مدیریت آکادمی بسکتبال کسری`,
      ].join("\n");
    }

    if (feedbackAudience === "coach") {
      return [
        `گزارش مدیریتی برای مربی درباره ${name} (${cls}):`,
        `• حضور: ${attText} | غیبت: ${intel.absent_count.toLocaleString("fa-IR")} جلسه`,
        `• میانگین ارزیابی ۵ نمره‌ای جلسات: ${evalText}`,
        `• پست/استعدادیابی: ${intel.playing_position || "در حال ارزیابی"}`,
        `• سطح توجه/ریسک: ${
          intel.risk_level === "high"
            ? "بالا (نیازمند گفت‌وگو و پیگیری انگیزشی)"
            : intel.risk_level === "medium"
            ? "متوسط"
            : "پایدار"
        }`,
        `پیشنهاد: در جلسه آینده بازخورد مستقیم فنی و یک هدف کوتاه‌مدت در IDP ثبت شود.`,
      ].join("\n");
    }

    // athlete
    return [
      `سلام ${name} قهرمان! 🏀🔥`,
      `در ${cls} تا الان ${intel.present_count.toLocaleString("fa-IR")} جلسه حضور ثبت کردی (نرخ حضور: ${attText}).`,
      evalSummary.avg !== null
        ? `میانگین امتیاز ارزیابی جلساتت ${evalSummary.avg} از ۵ هست!`
        : "",
      intel.attendance_rate_pct !== null && intel.attendance_rate_pct >= 80
        ? `عالی داری پیش میری! همین نظم و تمرین‌های خانگی رو ادامه بده تا امتیازت بالاتر بره.`
        : `تلاش کن جلسات آینده رو منظم‌تر بیای و تمرین‌های خانگی رو انجام بدی تا سریع‌تر پیشرفت کنی.`,
      `موفق باشی — آکادمی بسکتبال کسری`,
    ]
      .filter(Boolean)
      .join("\n");
  }, [intel, feedbackAudience, evalSummary]);

  async function handleCopyFeedback() {
    try {
      await navigator.clipboard.writeText(generatedFeedback);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard error
    }
  }

  if (loading) {
    return (
      <div
        dir="rtl"
        className="mx-auto max-w-6xl p-4 sm:p-6 text-center text-sm font-bold text-slate-500"
      >
        در حال بارگذاری پروفایل یکپارچه ورزشکار...
      </div>
    );
  }

  if (error || !intel) {
    return (
      <div dir="rtl" className="mx-auto max-w-4xl p-4 sm:p-6 space-y-4">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-2 text-xs font-bold text-slate-700"
        >
          <ArrowRight className="h-4 w-4" />
          <span>بازگشت به داشبورد</span>
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-bold text-rose-800">
          {error || "اطلاعاتی یافت نشد."}
        </div>
      </div>
    );
  }

  const riskBadge =
    intel.risk_level === "high"
      ? {
          label: "نیازمند پیگیری فوری",
          cls: "bg-rose-100 text-rose-800 border-rose-300",
        }
      : intel.risk_level === "medium"
      ? {
          label: "نیازمند توجه",
          cls: "bg-amber-100 text-amber-900 border-amber-300",
        }
      : {
          label: "وضعیت پایدار",
          cls: "bg-emerald-100 text-emerald-800 border-emerald-300",
        };

  return (
    <div dir="rtl" className="mx-auto max-w-6xl p-4 sm:p-6 space-y-5">
      {/* نوار بازگشت و هدر هویتی یکپارچه */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 px-3.5 py-2 text-xs font-black text-slate-700 shadow-sm transition"
        >
          <ArrowRight className="h-4 w-4" />
          <span>بازگشت به مرکز مدیریت</span>
        </Link>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-black ${riskBadge.cls}`}
        >
          {intel.risk_level === "low" ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5" />
          )}
          <span>{riskBadge.label}</span>
        </span>
      </div>

      {/* کارت خلاصه ورزشکار */}
      <section className="rounded-3xl bg-gradient-to-l from-slate-900 via-slate-900 to-rose-950 text-white p-5 sm:p-6 shadow-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {intel.avatar_url ? (
              <img
                src={intel.avatar_url}
                alt={intel.full_name || "ورزشکار"}
                className="h-14 w-14 rounded-2xl object-cover border-2 border-amber-400/60"
              />
            ) : (
              <div className="h-14 w-14 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-amber-300">
                <User className="h-7 w-7" />
              </div>
            )}
            <div>
              <h1 className="text-lg sm:text-xl font-black">
                {intel.full_name || intel.username || "ورزشکار"}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-300 font-bold">
                {intel.member_code && (
                  <span className="rounded-md bg-white/10 px-2 py-0.5 text-amber-300">
                    کد عضویت: {intel.member_code}
                  </span>
                )}
                <span>
                  کلاس: {intel.class_title || intel.class_code || "ثبت‌نام نشده"}
                </span>
                {intel.phone && <span dir="ltr">• {intel.phone}</span>}
              </div>
            </div>
          </div>
        </div>

        {/* ۵ شاخص کلیدی */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 pt-2">
          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <div className="text-[11px] text-slate-300 flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5 text-amber-300" />
              <span>نرخ حضور</span>
            </div>
            <div className="mt-1 text-lg font-black text-white">
              {intel.attendance_rate_pct !== null
                ? `${intel.attendance_rate_pct.toLocaleString("fa-IR")}٪`
                : "—"}
            </div>
            <div className="text-[10px] text-slate-300">
              {intel.present_count.toLocaleString("fa-IR")} حاضر /{" "}
              {intel.absent_count.toLocaleString("fa-IR")} غایب
            </div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <div className="text-[11px] text-slate-300 flex items-center gap-1">
              <Star className="h-3.5 w-3.5 text-amber-300" />
              <span>ارزیابی ۵ نمره‌ای</span>
            </div>
            <div className="mt-1 text-lg font-black text-amber-300">
              {evalSummary.avg !== null ? `${evalSummary.avg} / 5` : "—"}
            </div>
            <div className="text-[10px] text-slate-300">
              {evalSummary.count.toLocaleString("fa-IR")} جلسه ارزیابی‌شده
            </div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <div className="text-[11px] text-slate-300 flex items-center gap-1">
              <Wallet className="h-3.5 w-3.5 text-amber-300" />
              <span>مانده شهریه</span>
            </div>
            <div className="mt-1 text-base sm:text-lg font-black text-white">
              {intel.remaining_tuition > 0
                ? fmtToman(intel.remaining_tuition)
                : "تسویه کامل"}
            </div>
            <div className="text-[10px] text-slate-300">
              پرداخت‌شده: {fmtToman(intel.paid_amount)}
            </div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <div className="text-[11px] text-slate-300 flex items-center gap-1">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-300" />
              <span>بیمه ورزشی</span>
            </div>
            <div className="mt-1 text-base sm:text-lg font-black text-white">
              {intel.insurance_status === "valid"
                ? "معتبر"
                : intel.insurance_status === "expired"
                ? "منقضی"
                : intel.insurance_status === "none"
                ? "فاقد بیمه"
                : "نامشخص"}
            </div>
            <div className="text-[10px] text-slate-300">
              انقضا: {intel.insurance_expiry_jalali || "—"}
            </div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3 col-span-2 lg:col-span-1">
            <div className="text-[11px] text-slate-300 flex items-center gap-1">
              <ShoppingBag className="h-3.5 w-3.5 text-amber-300" />
              <span>خرید فروشگاه</span>
            </div>
            <div className="mt-1 text-lg font-black text-white">
              {intel.shop_orders_count.toLocaleString("fa-IR")} سفارش
            </div>
            <div className="text-[10px] text-slate-300">
              جمع: {fmtToman(intel.shop_total_spent)}
            </div>
          </div>
        </div>
      </section>

      {/* تب‌های یکپارچه */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 print:hidden">
        {(
          [
            [
              "overview",
              "نمای هوشمند و ارزیابی جلسات",
              <Sparkles key="i1" className="h-4 w-4" />,
            ],
            [
              "report360",
              "گزارش ۳۶۰ درجه و فنی",
              <FileText key="i2" className="h-4 w-4" />,
            ],
            [
              "advanced",
              "پرونده استاندارد و IDP",
              <Sliders key="i3" className="h-4 w-4" />,
            ],
            [
              "finance",
              "مالی و سفارش‌ها",
              <Wallet key="i4" className="h-4 w-4" />,
            ],
          ] as const
        ).map(([key, label, icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${
              activeTab === key
                ? "bg-slate-900 text-amber-300 shadow-sm"
                : "bg-white text-slate-700 border border-slate-200 hover:border-rose-400"
            }`}
          >
            {icon}
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* محتوای تب ۱: نمای هوشمند، ارزیابی ۵ نمره‌ای جلسات و تولید بازخورد */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3 shadow-sm">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-rose-700" />
                <span>تحلیل و هشدارهای هوشمند</span>
              </h2>
              <div className="space-y-2.5">
                {smartAlerts.map((al, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl border p-3 text-xs space-y-1 ${
                      al.level === "high"
                        ? "bg-rose-50 border-rose-200 text-rose-900"
                        : al.level === "medium"
                        ? "bg-amber-50 border-amber-200 text-amber-950"
                        : "bg-emerald-50 border-emerald-200 text-emerald-900"
                    }`}
                  >
                    <div className="font-black">{al.title}</div>
                    <div className="leading-5 opacity-90">{al.detail}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-amber-600" />
                  <span>تولید بازخورد آماده</span>
                </h2>
                <div className="flex items-center gap-1">
                  {(
                    [
                      ["parent", "والدین"],
                      ["coach", "مربی"],
                      ["athlete", "ورزشکار"],
                    ] as const
                  ).map(([aud, lbl]) => (
                    <button
                      key={aud}
                      type="button"
                      onClick={() => {
                        setFeedbackAudience(aud);
                        setCopied(false);
                      }}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                        feedbackAudience === aud
                          ? "bg-slate-900 text-amber-300"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                readOnly
                rows={7}
                value={generatedFeedback}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-6 text-slate-800"
              />

              <button
                type="button"
                onClick={handleCopyFeedback}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white px-4 py-2 text-xs font-black transition"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>متن کپی شد!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>کپی متن برای ارسال در تلگرام / پیامک</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* بخش ارزیابی ۵ نمره‌ای هر جلسه */}
          <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <Star className="h-4 w-4 text-amber-500" />
                <span>روند ارزیابی ۵ نمره‌ای جلسات</span>
              </h2>
              {evalSummary.totalXp > 0 && (
                <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-0.5 text-[11px] font-black text-amber-900">
                  مجموع XP جلسات:{" "}
                  {evalSummary.totalXp.toLocaleString("fa-IR")}
                </span>
              )}
            </div>

            {sessionEvals.length === 0 ? (
              <p className="text-xs text-slate-400">
                هنوز ارزیابی ۵ نمره‌ای جلسه‌ای برای این ورزشکار ثبت نشده است.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold">
                    <tr>
                      <th className="p-3">جلسه</th>
                      <th className="p-3">نمره (از ۵)</th>
                      <th className="p-3">امتیاز XP</th>
                      <th className="p-3">یادداشت مربی</th>
                      <th className="p-3">تاریخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sessionEvals.map((ev) => {
                      const score = ev.learning_score ?? ev.mastery_score;
                      const scoreNum = Number(score ?? 0);
                      const scoreBadge =
                        scoreNum >= 4
                          ? "bg-emerald-100 text-emerald-800"
                          : scoreNum >= 3
                          ? "bg-amber-100 text-amber-900"
                          : scoreNum > 0
                          ? "bg-rose-100 text-rose-800"
                          : "bg-slate-100 text-slate-500";

                      return (
                        <tr key={ev.id} className="hover:bg-slate-50/70">
                          <td className="p-3 font-black text-slate-900">
                            {ev.session_number != null
                              ? `جلسه ${ev.session_number.toLocaleString("fa-IR")}`
                              : "ارزیابی فنی"}
                          </td>
                          <td className="p-3">
                            <span
                              className={`inline-block rounded-lg px-2.5 py-0.5 font-black ${scoreBadge}`}
                            >
                              {score != null ? `${score} از ۵` : "—"}
                            </span>
                          </td>
                          <td className="p-3 font-bold text-slate-700">
                            {ev.xp_awarded != null && ev.xp_awarded > 0
                              ? `+${ev.xp_awarded.toLocaleString("fa-IR")}`
                              : "—"}
                          </td>
                          <td className="p-3 text-slate-600">
                            {ev.note || ev.notes || "—"}
                          </td>
                          <td className="p-3 text-[11px] text-slate-500">
                            {fmtEvalDate(ev.eval_date || ev.created_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* محتوای تب ۲: گزارش ۳۶۰ درجه */}
      {activeTab === "report360" && (
        <AthleteReport360
          athleteId={intel.athlete_id}
          athleteName={intel.full_name || undefined}
        />
      )}

      {/* محتوای تب ۳: پرونده پیشرفته و IDP */}
      {activeTab === "advanced" && (
        <AthleteAdvancedProfile
          athleteId={intel.athlete_id}
          viewerRole={actor.role}
          actorProfileId={actor.id}
        />
      )}

      {/* محتوای تب ۴: مالی و فروشگاه */}
      {activeTab === "finance" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-sm">
            <h3 className="text-sm font-black text-slate-900">
              سوابق پرداخت شهریه (۱۰ مورد اخیر)
            </h3>
            {payments.length === 0 ? (
              <p className="text-xs text-slate-400">
                هنوز پرداختی ثبت نشده است.
              </p>
            ) : (
              <div className="space-y-2">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                  >
                    <div>
                      <div className="font-black text-slate-900">
                        {fmtToman(p.amount)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {p.payment_date_jalali || p.receipt_date_jalali || "—"}
                        {p.tracking_code ? ` • پیگیری: ${p.tracking_code}` : ""}
                      </div>
                    </div>
                    <span className="rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[10px] font-bold text-slate-700">
                      {p.status || "—"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-sm">
            <h3 className="text-sm font-black text-slate-900">
              سفارش‌های فروشگاه تجهیزات
            </h3>
            {orders.length === 0 ? (
              <p className="text-xs text-slate-400">
                سفارش فروشگاهی برای این حساب ثبت نشده است.
              </p>
            ) : (
              <div className="space-y-2">
                {orders.map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                  >
                    <div>
                      <div className="font-black text-slate-900" dir="ltr">
                        {o.order_code || o.id.slice(0, 8)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {fmtToman(o.total_amount)}
                      </div>
                    </div>
                    <span className="rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[10px] font-bold text-slate-700">
                      {o.order_status || o.payment_status || "ثبت‌شده"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
