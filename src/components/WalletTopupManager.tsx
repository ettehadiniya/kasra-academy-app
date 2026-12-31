"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, Upload, Wallet, XCircle } from "lucide-react";

interface WalletTopupManagerProps {
  actorProfileId: string;
  athleteId?: string;
  mode?: "submit" | "admin";
}

interface TopupRequest {
  id: string;
  athlete_id: string;
  amount_toman: number;
  tracking_code: string | null;
  receipt_date_jalali: string;
  status: "pending" | "approved" | "rejected";
  reject_reason: string | null;
  created_at: string;
}

export default function WalletTopupManager({
  actorProfileId,
  athleteId,
  mode = "submit",
}: WalletTopupManagerProps) {
  const [requests, setRequests] = useState<TopupRequest[]>([]);
  const [athleteNames, setAthleteNames] = useState<Record<string, string>>({});
  const [balanceToman, setBalanceToman] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(null);

  const [amount, setAmount] = useState("");
  const [trackingCode, setTrackingCode] = useState("");
  const [receiptDateJalali, setReceiptDateJalali] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const loadRequests = useCallback(async () => {
    if (!actorProfileId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ actorProfileId });
      if (athleteId) qs.set("athleteId", athleteId);
      const res = await fetch(`/api/wallet/topup?${qs.toString()}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در دریافت لیست شارژها.");
      setRequests((data.requests ?? []) as TopupRequest[]);
      setAthleteNames((data.athleteNames ?? {}) as Record<string, string>);
      setBalanceToman(Number(data.balanceToman ?? 0));
    } catch (err: unknown) {
      setMsg({ text: err instanceof Error ? err.message : "خطا در بارگذاری.", type: "err" });
    } finally {
      setLoading(false);
    }
  }, [actorProfileId, athleteId]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!athleteId || !file) return;
    setSubmitting(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append("actorProfileId", actorProfileId);
      fd.append("athleteId", athleteId);
      fd.append("amount", amount);
      fd.append("trackingCode", trackingCode);
      fd.append("receiptDateJalali", receiptDateJalali);
      fd.append("file", file);

      const res = await fetch("/api/wallet/topup", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ثبت رسید شارژ.");

      setAmount("");
      setTrackingCode("");
      setFile(null);
      setMsg({ text: "رسید شارژ کیف پول ثبت شد و در انتظار تأیید مدیر است.", type: "ok" });
      await loadRequests();
    } catch (err: unknown) {
      setMsg({ text: err instanceof Error ? err.message : "خطا در ثبت رسید.", type: "err" });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReview(requestId: string, decision: "approve" | "reject") {
    setBusyId(requestId);
    setMsg(null);
    try {
      const res = await fetch("/api/wallet/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: decision,
          actorProfileId,
          requestId,
          reason: decision === "reject" ? "مغایرت رسید یا کد پیگیری" : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در بررسی درخواست.");
      setMsg({ text: data?.message || "انجام شد.", type: "ok" });
      await loadRequests();
    } catch (err: unknown) {
      setMsg({ text: err instanceof Error ? err.message : "خطا در بررسی.", type: "err" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section dir="rtl" className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 text-xs shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 font-black text-slate-900">
          <Wallet className="h-4 w-4 text-rose-800" />
          <span>
            {mode === "admin"
              ? "بررسی رسیدهای شارژ کارت‌به‌کارت کیف پول"
              : "شارژ کیف پول (کارت‌به‌کارت — بدون اثر بر سود و زیان ترم)"}
          </span>
        </div>
        {athleteId && (
          <span className="rounded-xl bg-amber-100 text-amber-950 px-3 py-1 font-black">
            موجودی کیف پول: {balanceToman.toLocaleString("fa-IR")} تومان
          </span>
        )}
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-3 py-2 font-bold ${
            msg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          {msg.text}
        </div>
      )}

      {mode === "submit" && athleteId && (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="number"
            required
            min={1000}
            step={1000}
            placeholder="مبلغ شارژ (تومان)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 font-black"
          />
          <input
            type="text"
            required
            placeholder="تاریخ واریز شمسی (مثلاً 1405/10/10)"
            value={receiptDateJalali}
            onChange={(e) => setReceiptDateJalali(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
          />
          <input
            type="text"
            placeholder="کد پیگیری (اختیاری ولی توصیه‌شده)"
            value={trackingCode}
            onChange={(e) => setTrackingCode(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 font-mono"
          />
          <label className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 font-bold text-slate-700 cursor-pointer">
            <Upload className="h-4 w-4 text-rose-800" />
            <span className="truncate">{file ? file.name : "انتخاب تصویر رسید"}</span>
            <input
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </label>
          <button
            type="submit"
            disabled={submitting || !file}
            className="sm:col-span-2 rounded-xl bg-rose-900 hover:bg-rose-800 text-white py-2.5 font-black disabled:opacity-50"
          >
            {submitting ? "در حال ارسال رسید..." : "ثبت رسید شارژ کیف پول"}
          </button>
        </form>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-6 text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بارگذاری...</span>
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl bg-slate-50 py-6 text-center text-slate-500 font-bold">
          درخواست شارژی ثبت نشده است.
        </div>
      ) : (
        <div className="space-y-2 max-h-72 overflow-y-auto">
          {requests.map((req) => (
            <div
              key={req.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
            >
              <div className="space-y-0.5">
                <div className="font-black text-slate-900">
                  {mode === "admin" ? `${athleteNames[req.athlete_id] || "ورزشکار"} — ` : ""}
                  {Number(req.amount_toman).toLocaleString("fa-IR")} تومان
                  <span className="mr-2 text-[11px] font-bold text-slate-500">
                    • {req.receipt_date_jalali}
                    {req.tracking_code ? ` • کد ${req.tracking_code}` : ""}
                  </span>
                </div>
                {req.reject_reason && (
                  <div className="text-[11px] font-bold text-rose-700">
                    دلیل رد: {req.reject_reason}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <span
                  className={`rounded-lg px-2 py-0.5 text-[10px] font-black ${
                    req.status === "approved"
                      ? "bg-emerald-100 text-emerald-800"
                      : req.status === "rejected"
                      ? "bg-rose-100 text-rose-800"
                      : "bg-amber-100 text-amber-900"
                  }`}
                >
                  {req.status === "approved"
                    ? "تأییدشده"
                    : req.status === "rejected"
                    ? "ردشده"
                    : "در انتظار"}
                </span>

                {mode === "admin" && req.status === "pending" && (
                  <>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => void handleReview(req.id, "approve")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[11px] font-black disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>تأیید</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => void handleReview(req.id, "reject")}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 text-white px-2.5 py-1 text-[11px] font-black disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>رد</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
