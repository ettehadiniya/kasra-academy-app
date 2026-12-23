"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

export interface ParentTuitionPaymentBoxProps {
  athleteId: string;
  actorProfileId?: string;
  athleteName?: string;
  outstandingAmount?: number;
  onSuccess?: () => void;
}

interface PaymentRecord {
  id: string;
  amount: number;
  status: string;
  tracking_code: string | null;
  receipt_date_jalali: string | null;
  receipt_url: string | null;
  admin_note: string | null;
  created_at: string;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .trim();
}

function isValidJalaliDate(raw: string): boolean {
  const cleaned = normalizeDigits(raw)
    .replace(/[-.\\]/g, "/")
    .replace(/\s+/g, "");
  const parts = cleaned.split("/");
  if (parts.length !== 3) return false;
  const [y, m, d] = parts;
  if (!/^\d{4}$/.test(y) || !/^\d{1,2}$/.test(m) || !/^\d{1,2}$/.test(d)) {
    return false;
  }
  const yn = Number(y);
  const mn = Number(m);
  const dn = Number(d);
  if (yn < 1390 || yn > 1450 || mn < 1 || mn > 12 || dn < 1) return false;
  if (mn <= 6 && dn > 31) return false;
  if (mn > 6 && dn > 30) return false;
  return true;
}

function normalizeJalaliDate(raw: string): string {
  const cleaned = normalizeDigits(raw)
    .replace(/[-.\\]/g, "/")
    .replace(/\s+/g, "");
  const parts = cleaned.split("/");
  if (parts.length !== 3) return cleaned;
  return `${parts[0]}/${parts[1].padStart(2, "0")}/${parts[2].padStart(2, "0")}`;
}

function formatToman(value: number): string {
  return `${Number(value || 0).toLocaleString("fa-IR")} تومان`;
}

function resolveActorIdFromStorage(fallbackId: string): string {
  if (typeof window === "undefined") return fallbackId;
  const keys = ["kasra_user", "user", "profile", "academy_user"];
  for (const key of keys) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { id?: string; profile_id?: string };
      const id = parsed?.id || parsed?.profile_id;
      if (id && typeof id === "string") return id;
    } catch {
      // ignore malformed storage entry
    }
  }
  return fallbackId;
}

export default function ParentTuitionPaymentBox({
  athleteId,
  actorProfileId,
  athleteName,
  outstandingAmount,
  onSuccess,
}: ParentTuitionPaymentBoxProps) {
  const [amount, setAmount] = useState<string>(
    outstandingAmount && outstandingAmount > 0 ? String(outstandingAmount) : ""
  );
  const [receiptDate, setReceiptDate] = useState<string>("");
  const [trackingCode, setTrackingCode] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<string>("card_to_card");
  const [file, setFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(true);
  const [submittedFingerprints, setSubmittedFingerprints] = useState<string[]>(
    []
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // خواندن اثرانگشت‌های ثبت‌شده در نشست فعلی برای جلوگیری از ارسال تکراری
  useEffect(() => {
    if (typeof window === "undefined" || !athleteId) return;
    try {
      const saved = window.sessionStorage.getItem(
        `kasra_receipt_fps_${athleteId}`
      );
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setSubmittedFingerprints(parsed);
      }
    } catch {
      // ignore
    }
  }, [athleteId]);

  // دریافت سبک و سریع سوابق رسیدهای این ورزشکار (فقط ستون‌های لازم)
  useEffect(() => {
    let active = true;
    if (!athleteId) return;

    async function loadPayments() {
      setLoadingHistory(true);
      const { data, error } = await supabase
        .from("tuition_payments")
        .select(
          "id, amount, status, tracking_code, receipt_date_jalali, receipt_url, admin_note, created_at"
        )
        .eq("athlete_id", athleteId)
        .order("created_at", { ascending: false })
        .limit(15);

      if (!active) return;
      if (!error && data) {
        setPayments(data as PaymentRecord[]);
      }
      setLoadingHistory(false);
    }

    loadPayments();
    return () => {
      active = false;
    };
  }, [athleteId]);

  const parsedAmount = useMemo(() => {
    const clean = normalizeDigits(amount).replace(/[,،\s]/g, "");
    const n = Number(clean);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  }, [amount]);

  const dateIsValid = useMemo(
    () => isValidJalaliDate(receiptDate),
    [receiptDate]
  );

  const currentFingerprint = useMemo(() => {
    if (!parsedAmount || !dateIsValid) return "";
    const normDate = normalizeJalaliDate(receiptDate);
    const normTrack = normalizeDigits(trackingCode);
    return `${athleteId}|${parsedAmount}|${normDate}|${normTrack}`;
  }, [athleteId, parsedAmount, dateIsValid, receiptDate, trackingCode]);

  const isDuplicateInHistory = useMemo(() => {
    if (!currentFingerprint) return false;
    if (submittedFingerprints.includes(currentFingerprint)) return true;

    const normDate = normalizeJalaliDate(receiptDate);
    const normTrack = normalizeDigits(trackingCode);
    return payments.some(
      (p) =>
        (p.status === "pending" || p.status === "verified") &&
        Number(p.amount) === parsedAmount &&
        normalizeJalaliDate(p.receipt_date_jalali || "") === normDate &&
        normalizeDigits(p.tracking_code || "") === normTrack
    );
  }, [
    currentFingerprint,
    submittedFingerprints,
    payments,
    parsedAmount,
    receiptDate,
    trackingCode,
  ]);

  const canSubmit =
    !submitting &&
    parsedAmount > 0 &&
    dateIsValid &&
    Boolean(file) &&
    !isDuplicateInHistory;

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setErrorMsg(null);
    const selected = e.target.files?.[0] || null;
    if (!selected) {
      setFile(null);
      return;
    }
    if (selected.size > MAX_FILE_SIZE) {
      setErrorMsg("حجم فایل رسید نباید بیشتر از ۵ مگابایت باشد.");
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setFile(selected);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (parsedAmount <= 0) {
      setErrorMsg("وارد کردن مبلغ معتبر (بزرگ‌تر از صفر) الزامی است.");
      return;
    }
    if (!dateIsValid) {
      setErrorMsg("وارد کردن تاریخ معتبر واریز (مثلاً 1405/10/03) الزامی است.");
      return;
    }
    if (!file) {
      setErrorMsg("بارگذاری تصویر یا فایل رسید واریز الزامی است.");
      return;
    }
    if (isDuplicateInHistory) {
      setErrorMsg(
        "این رسید با همین مبلغ، تاریخ و شماره پیگیری قبلاً ثبت شده است."
      );
      return;
    }

    setSubmitting(true);
    try {
      const effectiveActorId =
        actorProfileId || resolveActorIdFromStorage(athleteId);

      const formData = new FormData();
      formData.append("actorProfileId", effectiveActorId);
      formData.append("athleteId", athleteId);
      formData.append("amount", String(parsedAmount));
      formData.append("receipt_date_jalali", normalizeJalaliDate(receiptDate));
      formData.append("tracking_code", normalizeDigits(trackingCode));
      formData.append("payment_method", paymentMethod);
      formData.append("file", file);

      const res = await fetch("/api/parent/tuition-receipt", {
        method: "POST",
        body: formData,
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setErrorMsg(data.error || "خطا در ثبت رسید شهریه. لطفاً دوباره تلاش کنید.");
        return;
      }

      // ثبت اثرانگشت برای جلوگیری از ارسال مجدد
      if (currentFingerprint) {
        const nextFps = Array.from(
          new Set([...submittedFingerprints, currentFingerprint])
        );
        setSubmittedFingerprints(nextFps);
        try {
          window.sessionStorage.setItem(
            `kasra_receipt_fps_${athleteId}`,
            JSON.stringify(nextFps)
          );
        } catch {
          // ignore
        }
      }

      // آپدیت محلی لیست بدون ریلود کل صفحه
      if (data.payment) {
        setPayments((prev) => [data.payment as PaymentRecord, ...prev]);
      }

      setSuccessMsg(
        "رسید واریز با موفقیت ثبت شد و در انتظار بررسی مدیریت آکادمی است."
      );
      setFile(null);
      setTrackingCode("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      onSuccess?.();
    } catch {
      setErrorMsg("خطا در ارتباط با سرور. لطفاً اتصال اینترنت را بررسی کنید.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      dir="rtl"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            ثبت رسید پرداخت شهریه
            {athleteName ? ` — ${athleteName}` : ""}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            تکمیل مبلغ، تاریخ واریز و بارگذاری تصویر رسید الزامی است.
          </p>
        </div>
        {typeof outstandingAmount === "number" && outstandingAmount > 0 && (
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 border border-amber-200">
            مانده قابل پرداخت: {formatToman(outstandingAmount)}
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              مبلغ واریزی (تومان) <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              placeholder="مثلاً 3900000"
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
            {parsedAmount > 0 && (
              <p className="mt-1 text-[11px] text-slate-500">
                {formatToman(parsedAmount)}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              تاریخ واریز (شمسی) <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              value={receiptDate}
              onChange={(e) => {
                setReceiptDate(e.target.value);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              placeholder="1405/10/03"
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
            {receiptDate.trim() !== "" && !dateIsValid && (
              <p className="mt-1 text-[11px] text-rose-600">
                فرمت صحیح تاریخ: YYYY/MM/DD (مثلاً 1405/10/03)
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              شماره پیگیری / ارجاع
            </label>
            <input
              type="text"
              value={trackingCode}
              onChange={(e) => {
                setTrackingCode(e.target.value);
                setErrorMsg(null);
              }}
              placeholder="اختیاری (برای بررسی سریع‌تر)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              روش پرداخت
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              <option value="card_to_card">کارت به کارت</option>
              <option value="pos">کارت‌خوان (POS)</option>
              <option value="bank_transfer">انتقال بانکی / شبا</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            تصویر یا فایل رسید واریز (حداکثر ۵ مگابایت){" "}
            <span className="text-rose-600">*</span>
          </label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf"
            onChange={handleFileChange}
            required
            className="block w-full cursor-pointer rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 file:ml-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:border-slate-400"
          />
          {file && (
            <p className="mt-1 text-[11px] text-emerald-700">
              فایل انتخاب‌شده: {file.name} (
              {(file.size / 1024).toFixed(0)} کیلوبایت)
            </p>
          )}
        </div>

        {isDuplicateInHistory && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
            این رسید با همین مبلغ، تاریخ و شماره پیگیری قبلاً ثبت شده است و امکان
            ارسال مجدد آن وجود ندارد.
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
            {successMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
        >
          {submitting ? "در حال ارسال و ثبت رسید..." : "ثبت و ارسال رسید شهریه"}
        </button>
      </form>

      {/* سوابق رسیدهای ثبت‌شده */}
      <div className="mt-5 border-t border-slate-100 pt-4">
        <h4 className="mb-2 text-xs font-bold text-slate-700">
          سوابق رسیدهای ارسال‌شده
        </h4>

        {loadingHistory ? (
          <p className="text-xs text-slate-400">در حال بارگذاری سوابق...</p>
        ) : payments.length === 0 ? (
          <p className="text-xs text-slate-400">هنوز رسیدی ثبت نشده است.</p>
        ) : (
          <div className="space-y-2">
            {payments.map((p) => {
              const badge =
                p.status === "verified"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : p.status === "rejected"
                  ? "bg-rose-50 text-rose-700 border-rose-200"
                  : "bg-amber-50 text-amber-700 border-amber-200";
              const label =
                p.status === "verified"
                  ? "تأیید شده"
                  : p.status === "rejected"
                  ? "رد شده"
                  : "در انتظار بررسی";

              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-800">
                      {formatToman(p.amount)}
                      {p.receipt_date_jalali ? (
                        <span className="mr-2 font-normal text-slate-500">
                          ({p.receipt_date_jalali})
                        </span>
                      ) : null}
                    </div>
                    {p.tracking_code && (
                      <div className="text-[11px] text-slate-500">
                        کد پیگیری: {p.tracking_code}
                      </div>
                    )}
                    {p.admin_note && (
                      <div className="text-[11px] text-rose-600">
                        توضیح مدیر: {p.admin_note}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {p.receipt_url && (
                      <a
                        href={p.receipt_url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        مشاهده رسید
                      </a>
                    )}
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge}`}
                    >
                      {label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
