"use client";

import React, { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  CreditCard,
  Upload,
  CheckCircle2,
  AlertCircle,
  Calendar,
} from "lucide-react";

interface ParentTuitionPaymentBoxProps {
  athleteId: string;
  parentId: string;
  remainingTuition?: number | null;
  onSuccess?: () => void;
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

function getTodayJalaliParts() {
  try {
    const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());

    const year = parts.find((p) => p.type === "year")?.value || "1405";
    const month = parts.find((p) => p.type === "month")?.value || "01";
    const day = parts.find((p) => p.type === "day")?.value || "01";
    return {
      year: year.replace(/[^0-9]/g, ""),
      month: month.padStart(2, "0"),
      day: day.padStart(2, "0"),
    };
  } catch {
    return { year: "1405", month: "09", day: "01" };
  }
}

export default function ParentTuitionPaymentBox({
  athleteId,
  parentId,
  remainingTuition,
  onSuccess,
}: ParentTuitionPaymentBoxProps) {
  const today = useMemo(() => getTodayJalaliParts(), []);

  const [amount, setAmount] = useState(
    remainingTuition && remainingTuition > 0 ? String(remainingTuition) : ""
  );
  const [trackingCode, setTrackingCode] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"card_receipt" | "online_gateway">(
    "card_receipt"
  );
  const [jalaliYear, setJalaliYear] = useState(today.year);
  const [jalaliMonth, setJalaliMonth] = useState(today.month);
  const [jalaliDay, setJalaliDay] = useState(today.day);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const years = useMemo(() => {
    const current = Number(today.year) || 1405;
    return [String(current - 1), String(current), String(current + 1)];
  }, [today.year]);

  const days = useMemo(
    () => Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")),
    []
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const numericAmount = Number(toEnglishDigits(amount).replace(/[^0-9]/g, ""));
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

      const { error: insertError } = await supabase.from("tuition_payments").insert({
        athlete_id: athleteId,
        parent_id: parentId,
        amount: numericAmount,
        payment_method: paymentMethod,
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
      if (onSuccess) onSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "خطای غیرمنتظره در ثبت رسید.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <CreditCard className="h-4 w-4 text-rose-800" />
          ثبت رسید پرداخت شهریه
        </h3>
        {remainingTuition !== null && remainingTuition !== undefined && (
          <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-800">
            مانده: {Number(remainingTuition).toLocaleString("fa-IR")} تومان
          </span>
        )}
      </div>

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
              placeholder="مثلاً 1500000"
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

        {/* انتخابگر تاریخ شمسی */}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              روش پرداخت
            </label>
            <select
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as "card_receipt" | "online_gateway")
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-rose-800"
            >
              <option value="card_receipt">کارت به کارت (ارسال رسید)</option>
              <option value="online_gateway">درگاه آنلاین</option>
            </select>
          </div>

          <label className="cursor-pointer flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition">
            <Upload className="h-4 w-4 text-rose-800 shrink-0" />
            <span className="truncate">
              {receiptFile ? receiptFile.name : "انتخاب تصویر رسید (اختیاری)"}
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-rose-900 hover:bg-rose-800 py-2.5 text-xs font-black text-white transition disabled:opacity-50"
        >
          {submitting ? "در حال ثبت و آپلود رسید..." : "ثبت و ارسال رسید شهریه"}
        </button>
      </form>
    </section>
  );
}
