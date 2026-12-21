"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  CreditCard,
  Upload,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Copy,
  Check,
  Loader2,
  ChevronDown,
} from "lucide-react";

interface ParentTuitionPaymentBoxProps {
  athleteId: string;
  parentId: string;
  remainingTuition?: number | null;
  tuitionAmount?: number | null;
  paymentStatus?: string | null;
  onSuccess?: () => void;
}

interface TuitionCardSettings {
  number: string;
  holder: string;
  bank: string;
}

interface ActiveEnrollmentSummary {
  id: string;
  class_id: string | null;
  tuition_amount: number;
  discount_amount: number;
  paid_amount: number;
  payment_status: string | null;
}

const JALALI_MONTHS = [
  { value: "01", label: "فروردین" },
  { value: "02", label: "اردیبهشت" },
  { value: "03", label: "خرداد" },
  { value: "04", label: "تیر" },
  { value: "05", label: "مرداد" },
  { value: "06", label: "شهریور" },
  { value: "07", label: "مهر" },
  { value: "08", label: "آبان" },
  { value: "09", label: "آذر" },
  { value: "10", label: "دی" },
  { value: "11", label: "بهمن" },
  { value: "12", label: "اسفند" },
];

function toEnglishDigits(str: string): string {
  return str
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .trim();
}

function formatCardNumber(raw: string): string {
  const digits = toEnglishDigits(raw).replace(/\D/g, "");
  return digits.length === 16 ? digits.replace(/(\d{4})(?=\d)/g, "$1-") : raw;
}

function getTodayJalaliParts() {
  try {
    const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: "Asia/Tehran",
    }).formatToParts(new Date());

    const read = (type: string, fallback: string) =>
      toEnglishDigits(parts.find((p) => p.type === type)?.value || "").replace(
        /[^0-9]/g,
        ""
      ) || fallback;

    return {
      year: read("year", "1405"),
      month: read("month", "01").padStart(2, "0"),
      day: read("day", "01").padStart(2, "0"),
    };
  } catch {
    return { year: "1405", month: "10", day: "01" };
  }
}

export default function ParentTuitionPaymentBox({
  athleteId,
  parentId,
  remainingTuition,
  tuitionAmount,
  paymentStatus,
  onSuccess,
}: ParentTuitionPaymentBoxProps) {
  const today = useMemo(() => getTodayJalaliParts(), []);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [cardInfo, setCardInfo] = useState<TuitionCardSettings>({
    number: "",
    holder: "",
    bank: "",
  });
  const [enrollmentInfo, setEnrollmentInfo] =
    useState<ActiveEnrollmentSummary | null>(null);
  const [cardLoading, setCardLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [manualExpand, setManualExpand] = useState<boolean | null>(null);

  const [amount, setAmount] = useState(
    remainingTuition && remainingTuition > 0 ? String(remainingTuition) : ""
  );
  const [trackingCode, setTrackingCode] = useState("");
  const [jalaliYear, setJalaliYear] = useState(today.year);
  const [jalaliMonth, setJalaliMonth] = useState(today.month);
  const [jalaliDay, setJalaliDay] = useState(today.day);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function loadMeta() {
      setCardLoading(true);
      const [settingsRes, enrRes] = await Promise.all([
        supabase
          .from("site_settings")
          .select("tuition_card_number, tuition_card_holder, tuition_bank_name")
          .eq("id", 1)
          .maybeSingle(),
        supabase
          .from("enrollments")
          .select(
            "id, class_id, tuition_amount, discount_amount, paid_amount, payment_status, enrollment_status, enrolled_at"
          )
          .eq("athlete_id", athleteId)
          .in("enrollment_status", ["active", "pending_approval"])
          .order("enrolled_at", { ascending: false })
          .limit(5),
      ]);

      if (!mounted) return;
      if (!settingsRes.error && settingsRes.data) {
        setCardInfo({
          number: String(settingsRes.data.tuition_card_number || "").trim(),
          holder: String(settingsRes.data.tuition_card_holder || "").trim(),
          bank: String(settingsRes.data.tuition_bank_name || "").trim(),
        });
      }

      if (!enrRes.error && Array.isArray(enrRes.data) && enrRes.data.length > 0) {
        const rows = enrRes.data as Array<{
          id: string;
          class_id: string | null;
          tuition_amount: number | null;
          discount_amount: number | null;
          paid_amount: number | null;
          payment_status: string | null;
          enrollment_status: string | null;
        }>;
        // اولویت با ثبت‌نام فعال و دارای مبلغ شهریه یا پرداختی
        rows.sort((a, b) => {
          const score = (r: typeof a) =>
            (r.enrollment_status === "active" ? 10 : 0) +
            (Number(r.tuition_amount || 0) > 0 ? 5 : 0) +
            (Number(r.paid_amount || 0) > 0 ? 3 : 0);
          return score(b) - score(a);
        });
        const best = rows[0];
        const summary: ActiveEnrollmentSummary = {
          id: best.id,
          class_id: best.class_id,
          tuition_amount: Number(best.tuition_amount || 0),
          discount_amount: Number(best.discount_amount || 0),
          paid_amount: Number(best.paid_amount || 0),
          payment_status: best.payment_status,
        };
        setEnrollmentInfo(summary);
        const net = Math.max(0, summary.tuition_amount - summary.discount_amount);
        const rem = Math.max(0, net - summary.paid_amount);
        if (rem > 0) setAmount((prev) => prev || String(rem));
      }

      setCardLoading(false);
    }

    if (athleteId) void loadMeta();
    return () => {
      mounted = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, [athleteId]);

  const effectiveStatus = paymentStatus ?? enrollmentInfo?.payment_status ?? null;
  const effectiveTuition =
    tuitionAmount !== undefined && tuitionAmount !== null
      ? Number(tuitionAmount)
      : enrollmentInfo?.tuition_amount ?? 0;
  const effectiveDiscount = enrollmentInfo?.discount_amount ?? 0;
  const effectiveNetFee = Math.max(0, effectiveTuition - effectiveDiscount);
  const effectiveRemaining =
    remainingTuition !== undefined && remainingTuition !== null
      ? Math.max(
          0,
          effectiveNetFee > 0
            ? Math.max(effectiveNetFee - (enrollmentInfo?.paid_amount ?? 0), Number(remainingTuition))
            : Number(remainingTuition)
        )
      : Math.max(0, effectiveNetFee - (enrollmentInfo?.paid_amount ?? 0));

  const feeNotConfigured =
    effectiveStatus !== "exempt" && effectiveNetFee <= 0 && !cardLoading;

  // تسویه واقعی: فقط معافیت یا پرداخت کامل یک شهریهٔ دارای مبلغ > 0
  const isSettled =
    !cardLoading &&
    (effectiveStatus === "exempt" ||
      (effectiveStatus === "paid" &&
        effectiveNetFee > 0 &&
        effectiveRemaining <= 0));

  const isExpanded = manualExpand !== null ? manualExpand : !isSettled;

  const years = useMemo(() => {
    const current = Number(today.year) || 1405;
    return [String(current - 1), String(current), String(current + 1)];
  }, [today.year]);

  const days = useMemo(
    () => Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")),
    []
  );

  const cleanCardDigits = toEnglishDigits(cardInfo.number).replace(/\D/g, "");
  const cardTextToCopy = cleanCardDigits || cardInfo.number;

  async function handleCopyCard() {
    if (!cardTextToCopy) return;
    setCopyError(false);
    let ok = false;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(cardTextToCopy);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok && typeof document !== "undefined") {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = cardTextToCopy;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.top = "-9999px";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        ok = document.execCommand("copy");
        document.body.removeChild(textarea);
      } catch {
        ok = false;
      }
    }
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    if (ok) {
      setCopied(true);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } else {
      setCopyError(true);
      copyTimerRef.current = setTimeout(() => setCopyError(false), 3000);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const numericAmount = Number(
      toEnglishDigits(amount).replace(/[^0-9]/g, "")
    );
    if (!numericAmount || numericAmount <= 0) {
      setErrorMsg("لطفاً مبلغ معتبر (به تومان) وارد کنید.");
      return;
    }

    setSubmitting(true);
    try {
      let receiptUrl: string | null = null;

      if (receiptFile) {
        const ext = receiptFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const filePath = `${athleteId}/${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("receipts")
          .upload(filePath, receiptFile, { upsert: true });

        if (uploadError) {
          throw new Error("خطا در آپلود تصویر رسید: " + uploadError.message);
        }

        const { data: pubData } = supabase.storage
          .from("receipts")
          .getPublicUrl(filePath);
        receiptUrl = pubData.publicUrl;
      }

      const paymentDateJalali = `${jalaliYear}/${jalaliMonth}/${jalaliDay}`;

      const { error: insertError } = await supabase
        .from("tuition_payments")
        .insert({
          enrollment_id: enrollmentInfo?.id ?? null,
          class_id: enrollmentInfo?.class_id ?? null,
          athlete_id: athleteId,
          parent_id: parentId,
          amount: numericAmount,
          payment_method: "card_receipt",
          tracking_code: toEnglishDigits(trackingCode) || null,
          receipt_url: receiptUrl,
          payment_date_jalali: paymentDateJalali,
          status: "pending",
        });

      if (insertError) {
        throw new Error("خطا در ثبت پرداخت: " + insertError.message);
      }

      setSuccessMsg(
        `رسید پرداخت به مبلغ ${numericAmount.toLocaleString("fa-IR")} تومان در تاریخ ${paymentDateJalali} ثبت شد و پس از تأیید مدیریت اعمال می‌شود.`
      );
      setTrackingCode("");
      setReceiptFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (onSuccess) onSuccess();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطای غیرمنتظره در ثبت رسید."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-white p-3.5 sm:p-4 shadow-sm border border-slate-200 space-y-3"
    >
      <button
        type="button"
        onClick={() => setManualExpand(!isExpanded)}
        className="w-full flex flex-wrap items-center justify-between gap-2 text-right"
      >
        <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          {isSettled ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          ) : (
            <CreditCard className="h-4 w-4 text-rose-800 shrink-0" />
          )}
          <span>
            {isSettled
              ? "وضعیت شهریه دوره: تسویه شده"
              : "ثبت رسید پرداخت شهریه (کارت‌به‌کارت)"}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isSettled ? (
            <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
              {effectiveStatus === "exempt" ? "معاف" : "تسویه کامل"}
            </span>
          ) : feeNotConfigured ? (
            <span className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              مبلغ شهریه هنوز ثبت نشده
            </span>
          ) : effectiveRemaining > 0 ? (
            <span className="rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
              مانده: {effectiveRemaining.toLocaleString("fa-IR")} تومان
            </span>
          ) : null}

          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500">
            <span>{isExpanded ? "بستن" : "مشاهده / ثبت رسید"}</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${
                isExpanded ? "rotate-180" : ""
              }`}
            />
          </span>
        </div>
      </button>

      {isExpanded && (
        <div className="space-y-3 pt-2 border-t border-slate-100">
          {feeNotConfigured && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-bold text-amber-900">
              مبلغ شهریه این دوره هنوز توسط مدیریت نهایی نشده است. در صورت واریز، می‌توانید رسید را ثبت کنید تا بررسی شود.
            </div>
          )}

          {cardLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-xl bg-slate-50 border border-slate-200 py-4 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>در حال دریافت شماره کارت شهریه...</span>
            </div>
          ) : cardInfo.number ? (
            <div className="rounded-2xl bg-gradient-to-l from-slate-900 to-rose-950 p-4 text-white shadow-sm border border-rose-800/40 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-black text-amber-300">
                  <CreditCard className="h-4 w-4 shrink-0" />
                  <span>
                    شماره کارت جهت واریز شهریه
                    {cardInfo.bank ? ` (${cardInfo.bank})` : ""}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCard}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[11px] font-bold text-white transition"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                      <span>کپی شد</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>کپی شماره</span>
                    </>
                  )}
                </button>
              </div>

              <div
                dir="ltr"
                className="select-all text-center font-mono text-base sm:text-lg font-black tracking-wider bg-black/25 rounded-xl py-2.5 border border-white/10"
              >
                {formatCardNumber(cardInfo.number)}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-slate-200 text-center">
                {cardInfo.holder && (
                  <span>
                    به نام: <strong className="text-white">{cardInfo.holder}</strong>
                  </span>
                )}
                {copyError && (
                  <span className="text-amber-300 font-bold">
                    کپی خودکار انجام نشد؛ روی شماره کارت نگه دارید و کپی کنید.
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-[11px] font-bold text-amber-900">
              شماره کارت واریز شهریه هنوز در تنظیمات آکادمی ثبت نشده است.
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs font-bold text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  مبلغ واریزی (تومان)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="مثلاً 3900000"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  کد پیگیری / شماره ارجاع
                </label>
                <input
                  type="text"
                  placeholder="اختیاری"
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
                />
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 mb-1">
                <Calendar className="h-3.5 w-3.5 text-rose-800" />
                تاریخ واریز (شمسی)
              </label>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={jalaliDay}
                  onChange={(e) => setJalaliDay(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold outline-none focus:border-rose-800"
                >
                  {days.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={jalaliMonth}
                  onChange={(e) => setJalaliMonth(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold outline-none focus:border-rose-800"
                >
                  {JALALI_MONTHS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <select
                  value={jalaliYear}
                  onChange={(e) => setJalaliYear(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold outline-none focus:border-rose-800"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="cursor-pointer flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 py-2.5 text-xs font-bold text-slate-700 transition">
              <Upload className="h-4 w-4 text-rose-800 shrink-0" />
              <span className="truncate">
                {receiptFile
                  ? receiptFile.name
                  : "انتخاب تصویر رسید بانکی (اختیاری)"}
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-rose-900 hover:bg-rose-800 py-2.5 text-xs font-black text-white transition disabled:opacity-50"
            >
              {submitting ? "در حال ثبت و آپلود رسید..." : "ثبت و ارسال رسید شهریه"}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
