"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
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
  TrendingUp,
  TrendingDown,
  Minus,
  Target,
  Award,
  Dumbbell,
  Send,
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
  skill_title: string | null;
  learning_score: number | null;
  mastery_score: number | null;
  effective_score: number | null;
  xp_awarded: number;
  eval_date: string | null;
  note: string | null;
  created_at: string;
}

interface SynthesisData {
  performance_index: number | null;
  avg_eval_5: number | null;
  eval_count: number;
  total_eval_xp: number;
  eval_trend: "improving" | "stable" | "declining" | "insufficient";
  avg_exam_pct: number | null;
  drills_total: number;
  drills_approved: number;
  active_injuries_count: number;
  behaviors_count: number;
  strengths: string[];
  priorities: string[];
  alerts: Array<{
    level: "high" | "medium" | "ok";
    title: string;
    detail: string;
  }>;
  feedback: {
    parent: string;
    coach: string;
    athlete: string;
  };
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

interface UnifiedApiPayload {
  intel: AthleteIntelRow;
  synthesis: SynthesisData;
  session_evals: SessionEvalRow[];
  payments: PaymentRow[];
  orders: ShopOrderRow[];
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
  const [payload, setPayload] = useState<UnifiedApiPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [feedbackAudience, setFeedbackAudience] =
    useState<FeedbackAudience>("parent");
  const [feedbackDraft, setFeedbackDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const [sendingApp, setSendingApp] = useState(false);
  const [appNotice, setAppNotice] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!athleteId) return;
    let mounted = true;
    const currentActor = getActorInfo();
    setActor(currentActor);

    async function loadUnifiedData() {
      setLoading(true);
      setError(null);
      try {
        if (!currentActor.id) {
          throw new Error(
            "اطلاعات ورود یافت نشد. لطفاً مجدداً وارد پنل مدیریت شوید."
          );
        }

        const qs = new URLSearchParams({
          athleteId,
          actorProfileId: currentActor.id,
        });

        const res = await fetch(
          `/api/reports/unified-intelligence?${qs.toString()}`,
          {
            cache: "no-store",
            headers: {
              "x-actor-id": currentActor.id,
            },
          }
        );

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json?.error || "خطا در بارگذاری پرونده یکپارچه");
        }

        if (mounted) {
          const data = json as UnifiedApiPayload;
          setPayload(data);
          setFeedbackDraft(data.synthesis.feedback.parent || "");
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

  function handleSwitchAudience(aud: FeedbackAudience) {
    setFeedbackAudience(aud);
    setCopied(false);
    setAppNotice(null);
    if (payload) {
      setFeedbackDraft(payload.synthesis.feedback[aud] || "");
    }
  }

  async function handleCopyFeedback() {
    try {
      await navigator.clipboard.writeText(feedbackDraft);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard error
    }
  }

  async function handleSendInAppFeedback() {
    if (!actor.id) {
      setAppNotice({
        type: "err",
        text: "اطلاعات ورود یافت نشد. لطفاً مجدداً وارد پنل شوید.",
      });
      return;
    }
    if (!payload || !feedbackDraft.trim()) return;

    setSendingApp(true);
    setAppNotice(null);
    try {
      const athleteLabel =
        payload.intel.full_name || payload.intel.username || "ورزشکار";
      const audienceLabel =
        feedbackAudience === "parent"
          ? "والدین"
          : feedbackAudience === "coach"
          ? "مربی"
          : "ورزشکار";

      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: actor.id,
          targetType: feedbackAudience,
          athleteId: payload.intel.athlete_id,
          classId: payload.intel.class_id || undefined,
          title: `بازخورد ${audienceLabel} — ${athleteLabel}`,
          message: feedbackDraft,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAppNotice({
          type: "err",
          text: json?.error || "ارسال پیام در اپ ناموفق بود.",
        });
      } else {
        const pushInfo =
          Number(json?.pushDelivered || 0) > 0
            ? ` و نوتیفیکیشن گوشی (${Number(json.pushDelivered).toLocaleString("fa-IR")} دستگاه)`
            : "";
        setAppNotice({
          type: "ok",
          text: `پیام با موفقیت در صندوق پیام (${json.recipient || audienceLabel}) ثبت شد${pushInfo}.`,
        });
      }
    } catch {
      setAppNotice({
        type: "err",
        text: "خطای ارتباط با سرور هنگام ارسال پیام در اپ.",
      });
    } finally {
      setSendingApp(false);
    }
  }

  if (loading) {
    return (
      <div
        dir="rtl"
        className="mx-auto max-w-6xl p-4 sm:p-6 text-center text-sm font-bold text-slate-500"
      >
        در حال تحلیل و بارگذاری پروفایل هوشمند ورزشکار...
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div dir="rtl" className="mx-auto max-w-4xl p-4 sm:p-6 space-y-4">
        <Link
          href="/dashboard/intelligence"
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-2 text-xs font-bold text-slate-700"
        >
          <ArrowRight className="h-4 w-4" />
          <span>بازگشت به هوشمندی کلاس‌ها</span>
        </Link>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-bold text-rose-800">
          {error || "اطلاعاتی یافت نشد."}
        </div>
      </div>
    );
  }

  const { intel, synthesis, session_evals, payments, orders } = payload;

  const riskBadge =
    intel.risk_level === "high" || synthesis.active_injuries_count > 0
      ? {
          label: "نیازمند پیگیری فوری",
          cls: "bg-rose-100 text-rose-800 border-rose-300",
        }
      : intel.risk_level === "medium" || synthesis.eval_trend === "declining"
      ? {
          label: "نیازمند توجه",
          cls: "bg-amber-100 text-amber-900 border-amber-300",
        }
      : {
          label: "وضعیت پایدار",
          cls: "bg-emerald-100 text-emerald-800 border-emerald-300",
        };

  const trendMeta =
    synthesis.eval_trend === "improving"
      ? {
          label: "رو به رشد",
          cls: "text-emerald-300",
          icon: <TrendingUp className="h-3.5 w-3.5" />,
        }
      : synthesis.eval_trend === "declining"
      ? {
          label: "روند کاهشی",
          cls: "text-rose-300",
          icon: <TrendingDown className="h-3.5 w-3.5" />,
        }
      : synthesis.eval_trend === "stable"
      ? {
          label: "پایدار",
          cls: "text-amber-200",
          icon: <Minus className="h-3.5 w-3.5" />,
        }
      : {
          label: "در حال جمع‌بندی",
          cls: "text-slate-300",
          icon: <Minus className="h-3.5 w-3.5" />,
        };

  const recentChartEvals = [...session_evals]
    .filter((e) => e.effective_score !== null)
    .slice(0, 8)
    .reverse();

  return (
    <div dir="rtl" className="mx-auto max-w-6xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/intelligence"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 px-3.5 py-2 text-xs font-black text-slate-700 shadow-sm transition"
          >
            <ArrowRight className="h-4 w-4" />
            <span>هوشمندی کلاس‌ها</span>
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition"
          >
            <span>مرکز مدیریت</span>
          </Link>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-black ${riskBadge.cls}`}
        >
          {intel.risk_level === "low" && synthesis.active_injuries_count === 0 ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5" />
          )}
          <span>{riskBadge.label}</span>
        </span>
      </div>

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

          <div className="rounded-2xl bg-white/10 border border-amber-400/30 px-4 py-2.5 text-center min-w-[140px]">
            <div className="text-[10px] font-bold text-amber-200">
              شاخص کل عملکرد
            </div>
            <div className="text-2xl font-black text-amber-300 mt-0.5">
              {synthesis.performance_index !== null
                ? `${synthesis.performance_index.toLocaleString("fa-IR")} / ۱۰۰`
                : "—"}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1">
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
              {synthesis.avg_eval_5 !== null
                ? `${synthesis.avg_eval_5} / 5`
                : "—"}
            </div>
            <div
              className={`text-[10px] font-bold flex items-center gap-1 ${trendMeta.cls}`}
            >
              {trendMeta.icon}
              <span>{trendMeta.label}</span>
            </div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <div className="text-[11px] text-slate-300 flex items-center gap-1">
              <Dumbbell className="h-3.5 w-3.5 text-amber-300" />
              <span>تمرین خانگی</span>
            </div>
            <div className="mt-1 text-lg font-black text-white">
              {synthesis.drills_approved.toLocaleString("fa-IR")} /{" "}
              {synthesis.drills_total.toLocaleString("fa-IR")}
            </div>
            <div className="text-[10px] text-slate-300">تأییدشده توسط مربی</div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <div className="text-[11px] text-slate-300 flex items-center gap-1">
              <Award className="h-3.5 w-3.5 text-amber-300" />
              <span>میانگین آزمون</span>
            </div>
            <div className="mt-1 text-lg font-black text-white">
              {synthesis.avg_exam_pct !== null
                ? `${synthesis.avg_exam_pct.toLocaleString("fa-IR")}٪`
                : "—"}
            </div>
            <div className="text-[10px] text-slate-300">میان‌ترم / پایان‌ترم</div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <div className="text-[11px] text-slate-300 flex items-center gap-1">
              <Wallet className="h-3.5 w-3.5 text-amber-300" />
              <span>مانده شهریه</span>
            </div>
            <div className="mt-1 text-sm sm:text-base font-black text-white">
              {intel.remaining_tuition > 0
                ? fmtToman(intel.remaining_tuition)
                : "تسویه کامل"}
            </div>
            <div className="text-[10px] text-slate-300">
              پرداختی: {fmtToman(intel.paid_amount)}
            </div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/10 p-3">
            <div className="text-[11px] text-slate-300 flex items-center gap-1">
              <ShieldAlert className="h-3.5 w-3.5 text-amber-300" />
              <span>بیمه و ایمنی</span>
            </div>
            <div className="mt-1 text-sm sm:text-base font-black text-white">
              {intel.insurance_status === "valid"
                ? "بیمه معتبر"
                : intel.insurance_status === "expired"
                ? "منقضی"
                : intel.insurance_status === "none"
                ? "فاقد بیمه"
                : "نامشخص"}
            </div>
            <div className="text-[10px] text-slate-300">
              {synthesis.active_injuries_count > 0
                ? `${synthesis.active_injuries_count} مصدومیت فعال`
                : intel.insurance_expiry_jalali || "بدون مصدومیت"}
            </div>
          </div>
        </div>
      </section>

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

      {activeTab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white border border-emerald-200 p-4 space-y-2.5 shadow-sm">
              <h2 className="text-sm font-black text-emerald-900 flex items-center gap-1.5">
                <Award className="h-4 w-4 text-emerald-600" />
                <span>نقاط قوت برتر (شناسایی‌شده از IDP و آزمون‌ها)</span>
              </h2>
              {synthesis.strengths.length === 0 ? (
                <p className="text-xs text-slate-400">
                  با تکمیل IDP یا ثبت نمرات آزمون، نقاط قوت برتر اینجا نمایش
                  داده می‌شوند.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {synthesis.strengths.map((st, idx) => (
                    <span
                      key={idx}
                      className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-bold text-emerald-900"
                    >
                      {st}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white border border-amber-200 p-4 space-y-2.5 shadow-sm">
              <h2 className="text-sm font-black text-amber-950 flex items-center gap-1.5">
                <Target className="h-4 w-4 text-amber-600" />
                <span>اولویت‌های بهبود و تمرکز جلسه آینده</span>
              </h2>
              {synthesis.priorities.length === 0 ? (
                <p className="text-xs text-slate-400">
                  موردی به‌عنوان اولویت بهبود ثبت یا شناسایی نشده است.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {synthesis.priorities.map((pr, idx) => (
                    <span
                      key={idx}
                      className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-bold text-amber-950"
                    >
                      {pr}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3 shadow-sm">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-rose-700" />
                <span>تحلیل و هشدارهای ترکیبی هوشمند</span>
              </h2>
              <div className="space-y-2.5">
                {synthesis.alerts.map((al, idx) => (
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
                  <span>بازخورد هوشمند (قابل ویرایش)</span>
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
                      onClick={() => handleSwitchAudience(aud)}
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
                rows={7}
                value={feedbackDraft}
                onChange={(e) => {
                  setFeedbackDraft(e.target.value);
                  setCopied(false);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-rose-400 outline-none p-3 text-xs leading-6 text-slate-800 transition"
              />

              {appNotice && (
                <div
                  className={`rounded-xl border p-2.5 text-[11px] font-bold ${
                    appNotice.type === "ok"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                      : "bg-rose-50 border-rose-200 text-rose-900"
                  }`}
                >
                  {appNotice.text}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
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
                      <span>کپی متن</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={sendingApp || !feedbackDraft.trim()}
                  onClick={() => void handleSendInAppFeedback()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white px-4 py-2 text-xs font-black transition disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>{sendingApp ? "در حال ارسال..." : "ارسال در اپ"}</span>
                </button>
              </div>
            </div>
          </div>

          <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <Star className="h-4 w-4 text-amber-500" />
                <span>روند ارزیابی ۵ نمره‌ای جلسات</span>
              </h2>
              {synthesis.total_eval_xp > 0 && (
                <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-0.5 text-[11px] font-black text-amber-900">
                  مجموع XP جلسات:{" "}
                  {synthesis.total_eval_xp.toLocaleString("fa-IR")}
                </span>
              )}
            </div>

            {recentChartEvals.length >= 2 && (
              <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                <div className="text-[11px] font-bold text-slate-500 mb-2">
                  نمودار روند {recentChartEvals.length.toLocaleString("fa-IR")}{" "}
                  جلسهٔ اخیر (از ۵):
                </div>
                <div className="flex items-end gap-2 h-24">
                  {recentChartEvals.map((ev) => {
                    const sc = Number(ev.effective_score || 0);
                    const pct = Math.min(100, Math.max(12, (sc / 5) * 100));
                    const barColor =
                      sc >= 4
                        ? "bg-emerald-500"
                        : sc >= 3
                        ? "bg-amber-400"
                        : "bg-rose-500";
                    return (
                      <div
                        key={ev.id}
                        className="flex-1 flex flex-col items-center justify-end gap-1 h-full"
                      >
                        <span className="text-[10px] font-black text-slate-700">
                          {sc}
                        </span>
                        <div className="w-full max-w-[36px] bg-slate-200 rounded-t-lg h-16 flex items-end overflow-hidden">
                          <div
                            className={`w-full rounded-t-lg ${barColor}`}
                            style={{ height: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-500 truncate max-w-full">
                          {ev.session_number != null
                            ? `ج ${ev.session_number}`
                            : "—"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {session_evals.length === 0 ? (
              <p className="text-xs text-slate-400">
                هنوز ارزیابی ۵ نمره‌ای جلسه‌ای برای این ورزشکار ثبت نشده است.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold">
                    <tr>
                      <th className="p-3">جلسه</th>
                      <th className="p-3">سرفصل</th>
                      <th className="p-3">نمره (از ۵)</th>
                      <th className="p-3">XP</th>
                      <th className="p-3">یادداشت مربی</th>
                      <th className="p-3">تاریخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {session_evals.map((ev) => {
                      const scoreNum = Number(ev.effective_score ?? 0);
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
                          <td className="p-3 font-bold text-slate-700">
                            {ev.skill_title || "ارزیابی جلسه"}
                          </td>
                          <td className="p-3">
                            <span
                              className={`inline-block rounded-lg px-2.5 py-0.5 font-black ${scoreBadge}`}
                            >
                              {ev.effective_score != null
                                ? `${ev.effective_score} از ۵`
                                : "—"}
                            </span>
                          </td>
                          <td className="p-3 font-bold text-slate-700">
                            {ev.xp_awarded > 0
                              ? `+${ev.xp_awarded.toLocaleString("fa-IR")}`
                              : "—"}
                          </td>
                          <td className="p-3 text-slate-600">
                            {ev.note || "—"}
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

      {activeTab === "report360" && (
        <AthleteReport360
          athleteId={intel.athlete_id}
          athleteName={intel.full_name || undefined}
        />
      )}

      {activeTab === "advanced" && (
        <AthleteAdvancedProfile
          athleteId={intel.athlete_id}
          viewerRole={actor.role}
          actorProfileId={actor.id}
        />
      )}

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
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <ShoppingBag className="h-4 w-4 text-rose-700" />
              <span>سفارش‌های فروشگاه تجهیزات</span>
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
