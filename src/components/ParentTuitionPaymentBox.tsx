"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  CreditCard,
  Upload,
  CheckCircle2,
  AlertCircle,
  Clock,
  Lock,
} from "lucide-react";

type PaymentSetting = {
  online_gateway_enabled: boolean;
  gateway_provider: string;
  card_number: string | null;
  card_holder: string | null;
};

type PaymentHistoryRow = {
  id: string;
  amount: number;
  payment_method: "card_receipt" | "online_gateway";
  tracking_code: string | null;
  status: "pending" | "verified" | "rejected";
  created_at: string;
};

export default function ParentTuitionPaymentBox({
  athleteId,
  parentId,
  classId,
  remainingTuition,
  onSuccess,
}: {
  athleteId: string;
  parentId: string;
  classId?: string | null;
  remainingTuition?: number | null;
  onSuccess?: () => void;
}) {
  const [settings, setSettings] = useState<PaymentSetting | null>(null);
  const [history, setHistory] = useState<PaymentHistoryRow[]>([]);
  const [amount, setAmount] = useState<string>(
    remainingTuition && remainingTuition > 0 ? String(remainingTuition) : ""
  );
  const [trackingCode, setTrackingCode] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const envGatewayEnabled =
    process.env.NEXT_PUBLIC_ONLINE_GATEWAY_ENABLED === "true";
  const isOnlineReady = Boolean(settings?.online_gateway_enabled || envGatewayEnabled);

  async function loadData() {
    const [setRes, histRes] = await Promise.all([
      supabase
        .from("payment_settings")
        .select("online_gateway_enabled, gateway_provider, card_number, card_holder")
        .eq("id", "default")
        .maybeSingle(),
      supabase
        .from("tuition_payments")
        .select("id, amount, payment_method, tracking_code, status, created_at")
        .eq("athlete_id", athleteId)
        .order("created_at", { ascending: false })
        .limit(8),
    ]);

    if (setRes.data) setSettings(setRes.data as PaymentSetting);
    if (histRes.data) setHistory(histRes.data as PaymentHistoryRow[]);
  }

  useEffect(() => {
    if (athleteId) loadData();
  }, [athleteId]);

  useEffect(() => {
    if (remainingTuition && remainingTuition > 0 && !amount) {
      setAmount(String(remainingTuition));
    }
  }, [remainingTuition]);

  async function handleCardReceiptSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      return setFeedback({ type: "error", text: "لطفاً مبلغ معتبر وارد کنید." });
    }
    if (!trackingCode.trim() && !receiptFile) {
      return setFeedback({
        type: "error",
        text: "کد پیگیری را وارد کنید یا تصویر رسید را بارگذاری نمایید.",
      });
    }

    setSubmitting(true);
    let receiptUrl: string | null = null;

    if (receiptFile) {
      const ext = receiptFile.name.split(".").pop() || "jpg";
      const fileName = `receipt-${athleteId}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("tuition_receipts")
        .upload(fileName, receiptFile);

      if (upErr) {
        setSubmitting(false);
        return setFeedback({
          type: "error",
          text: "خطا در آپلود رسید: " + upErr.message,
        });
      }
      const { data: pub } = supabase.storage
        .from("tuition_receipts")
        .getPublicUrl(fileName);
      receiptUrl = pub.publicUrl;
    }

    const { error } = await supabase.from("tuition_payments").insert({
      athlete_id: athleteId,
      parent_id: parentId,
      class_id: classId || null,
      amount: numAmount,
      payment_method: "card_receipt",
      tracking_code: trackingCode.trim() || null,
      receipt_url: receiptUrl,
      status: "pending",
    });

    setSubmitting(false);
    if (error) {
      return setFeedback({
        type: "error",
        text: "خطا در ثبت پرداخت: " + error.message,
      });
    }

    setTrackingCode("");
    setReceiptFile(null);
    setFeedback({
      type: "success",
      text: "رسید پرداخت با وضعیت «در انتظار تأیید مدیر» ثبت شد.",
    });
    loadData();
    onSuccess?.();
  }

  async function handleOnlinePay() {
    setFeedback(null);
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      return setFeedback({ type: "error", text: "لطفاً مبلغ پرداختی را وارد کنید." });
    }
    if (!isOnlineReady) {
      return setFeedback({
        type: "error",
        text: "درگاه پرداخت آنلاین هنوز فعال نشده است؛ از ثبت رسید کارت‌به‌کارت استفاده کنید.",
      });
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/payment/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          athlete_id: athleteId,
          parent_id: parentId,
          class_id: classId || null,
          amount: numAmount,
        }),
      });
      const data = await res.json();
      if (data?.payment_url) {
        window.location.href = data.payment_url;
      } else {
        setFeedback({
          type: "error",
          text: data?.error || "درگاه آنلاین در حال آماده‌سازی است.",
        });
      }
    } catch {
      setFeedback({ type: "error", text: "خطا در ارتباط با درگاه پرداخت." });
    }
    setSubmitting(false);
  }

  function renderStatusBadge(status: PaymentHistoryRow["status"]) {
    if (status === "verified") {
      return (
        <span className="rounded-md bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold">
          تأیید شده
        </span>
      );
    }
    if (status === "rejected") {
      return (
        <span className="rounded-md bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-bold">
          رد شده
        </span>
      );
    }
    return (
      <span className="rounded-md bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold">
        در انتظار تأیید
      </span>
    );
  }

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">
          <CreditCard className="h-4 w-4 text-rose-800" />
          پرداخت و ثبت رسید شهریه
        </h3>
        {remainingTuition !== null && remainingTuition !== undefined && (
          <span className="rounded-xl bg-rose-50 border border-rose-200 px-2.5 py-1 text-xs font-extrabold text-rose-800">
            مانده: {Number(remainingTuition).toLocaleString("fa-IR")} تومان
          </span>
        )}
      </div>

      {/* اطلاعات کارت در صورت وجود */}
      {settings?.card_number && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
          <div className="font-bold text-slate-700">شماره کارت واریز شهریه:</div>
          <div className="font-mono text-sm font-black text-slate-900 tracking-wider">
            {settings.card_number}
          </div>
          {settings.card_holder && (
            <div className="text-[11px] text-slate-500">به نام: {settings.card_holder}</div>
          )}
        </div>
      )}

      <form onSubmit={handleCardReceiptSubmit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              مبلغ پرداختی (تومان) *
            </label>
            <input
              type="number"
              required
              min={1000}
              placeholder="مثلاً: 1500000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold outline-none focus:border-rose-800"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              کد پیگیری تراکنش
            </label>
            <input
              type="text"
              placeholder="شماره پیگیری کارت‌به‌کارت"
              value={trackingCode}
              onChange={(e) => setTrackingCode(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
            />
          </div>
        </div>

        <label className="flex items-center justify-center gap-2 cursor-pointer rounded-xl border-2 border-dashed border-slate-300 hover:border-rose-800 bg-slate-50 p-3 text-xs font-bold text-slate-700 transition">
          <Upload className="h-4 w-4 text-rose-800" />
          <span>{receiptFile ? receiptFile.name : "بارگذاری عکس رسید پرداخت (اختیاری)"}</span>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
            className="hidden"
          />
        </label>

        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-xl p-3 text-xs font-bold border ${
              feedback.type === "success"
                ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                : "bg-rose-50 text-rose-900 border-rose-200"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-rose-900 hover:bg-rose-800 px-5 py-2.5 text-xs font-bold text-white transition disabled:opacity-60"
          >
            {submitting ? "در حال ثبت..." : "ثبت رسید و ارسال برای تأیید"}
          </button>

          <button
            type="button"
            disabled={submitting || !isOnlineReady}
            onClick={handleOnlinePay}
            title={
              isOnlineReady
                ? "پرداخت اینترنتی از طریق درگاه"
                : "درگاه پرداخت آنلاین به‌زودی فعال می‌شود"
            }
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
              isOnlineReady
                ? "bg-emerald-700 hover:bg-emerald-600 text-white"
                : "bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200"
            }`}
          >
            {isOnlineReady ? (
              <CreditCard className="h-4 w-4" />
            ) : (
              <Lock className="h-3.5 w-3.5" />
            )}
            <span>
              {isOnlineReady ? "پرداخت آنلاین (درگاه)" : "درگاه آنلاین (به‌زودی)"}
            </span>
          </button>
        </div>
      </form>

      {/* سابقه پرداخت‌های ثبت‌شده */}
      {history.length > 0 && (
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="text-[11px] font-extrabold text-slate-600 flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            <span>سوابق پرداخت اخیر</span>
          </div>
          <div className="space-y-1.5">
            {history.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs border border-slate-100"
              >
                <div>
                  <span className="font-black text-slate-900">
                    {Number(h.amount).toLocaleString("fa-IR")} تومان
                  </span>
                  {h.tracking_code && (
                    <span className="mr-2 text-[11px] text-slate-500">
                      کد پیگیری: {h.tracking_code}
                    </span>
                  )}
                </div>
                {renderStatusBadge(h.status)}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
