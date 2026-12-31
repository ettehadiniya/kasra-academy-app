"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { CheckCircle2, Loader2, Wallet } from "lucide-react";

interface WalletTuitionSettlementBoxProps {
  actorProfileId: string;
  athleteId: string;
  athleteName?: string;
  onSettled?: () => void;
}

interface EnrollmentRow {
  id: string;
  tuition_amount: number | null;
  discount_amount: number | null;
  paid_amount: number | null;
  payment_status: string | null;
  classes?:
    | { title?: string | null; class_code?: string | null }
    | Array<{ title?: string | null; class_code?: string | null }>
    | null;
}

export default function WalletTuitionSettlementBox({
  actorProfileId,
  athleteId,
  athleteName,
  onSettled,
}: WalletTuitionSettlementBoxProps) {
  const [enrollment, setEnrollment] = useState<EnrollmentRow | null>(null);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [customAmount, setCustomAmount] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(
    null
  );

  const loadData = useCallback(async () => {
    if (!actorProfileId || !athleteId) return;
    setLoading(true);
    try {
      const [enrRes, walRes] = await Promise.all([
        supabase
          .from("enrollments")
          .select(
            "id, tuition_amount, discount_amount, paid_amount, payment_status, classes:class_id (title, class_code)"
          )
          .eq("athlete_id", athleteId)
          .eq("enrollment_status", "active")
          .order("enrolled_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        fetch(
          `/api/wallet/topup?actorProfileId=${encodeURIComponent(
            actorProfileId
          )}&athleteId=${encodeURIComponent(athleteId)}`,
          { cache: "no-store" }
        )
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      if (!enrRes.error && enrRes.data) {
        const row = enrRes.data as EnrollmentRow;
        setEnrollment(row);
        const net = Math.max(
          0,
          Number(row.tuition_amount || 0) - Number(row.discount_amount || 0)
        );
        const rem = Math.max(0, net - Number(row.paid_amount || 0));
        const bal = Number(walRes?.balanceToman ?? 0);
        const suggested = Math.min(rem, Math.max(0, bal));
        setCustomAmount(suggested > 0 ? String(suggested) : "");
      } else {
        setEnrollment(null);
      }

      if (walRes && typeof walRes.balanceToman === "number") {
        setWalletBalance(Math.max(0, Number(walRes.balanceToman)));
      }
    } finally {
      setLoading(false);
    }
  }, [actorProfileId, athleteId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const financial = useMemo(() => {
    if (!enrollment) {
      return { net: 0, paid: 0, remaining: 0, classLabel: "" };
    }
    const net = Math.max(
      0,
      Number(enrollment.tuition_amount || 0) -
        Number(enrollment.discount_amount || 0)
    );
    const paid = Math.max(0, Number(enrollment.paid_amount || 0));
    const remaining = Math.max(0, net - paid);
    const cls = Array.isArray(enrollment.classes)
      ? enrollment.classes[0]
      : enrollment.classes;
    const classLabel = cls?.title
      ? `${cls.title}${cls.class_code ? ` (${cls.class_code})` : ""}`
      : "";
    return { net, paid, remaining, classLabel };
  }, [enrollment]);

  async function handleSettle(amountToPay: number) {
    if (!enrollment?.id) return;
    const cleanAmount = Math.round(Number(amountToPay));
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      setMsg({ text: "مبلغ تسویه باید بزرگ‌تر از صفر باشد.", type: "err" });
      return;
    }
    if (cleanAmount > financial.remaining) {
      setMsg({
        text: `مبلغ نمی‌تواند از مانده شهریه (${financial.remaining.toLocaleString("fa-IR")} تومان) بیشتر باشد.`,
        type: "err",
      });
      return;
    }
    if (cleanAmount > walletBalance) {
      setMsg({
        text: "موجودی کیف پول برای این مبلغ کافی نیست. ابتدا کیف پول را شارژ کنید.",
        type: "err",
      });
      return;
    }

    setSubmitting(true);
    setMsg(null);
    try {
      const res = await fetch("/api/wallet/settle-tuition", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          athleteId,
          enrollmentId: enrollment.id,
          amountToman: cleanAmount,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "خطا در تسویه شهریه از کیف پول.");
      }

      setWalletBalance(Number(data?.balanceAfter ?? 0));
      setMsg({
        text:
          data?.paymentStatus === "paid"
            ? "مانده شهریه ترم به‌طور کامل از کیف پول تسویه شد."
            : `${cleanAmount.toLocaleString("fa-IR")} تومان از مانده شهریه تسویه شد.`,
        type: "ok",
      });
      await loadData();
      onSettled?.();
    } catch (err: unknown) {
      setMsg({
        text:
          err instanceof Error ? err.message : "خطا در تسویه شهریه از کیف پول.",
        type: "err",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const fullSettlementAmount = Math.min(financial.remaining, walletBalance);

  return (
    <section
      dir="rtl"
      className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2 font-black text-slate-900">
          <Wallet className="h-4 w-4 text-emerald-700 shrink-0" />
          <span>
            تسویه شهریه ترم از کیف پول
            {athleteName ? ` — ${athleteName}` : ""}
          </span>
        </div>
        <span className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-1 font-black">
          موجودی کیف پول: {walletBalance.toLocaleString("fa-IR")} تومان
        </span>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 font-bold ${
            msg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          {msg.type === "ok" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-4 text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بررسی وضعیت شهریه و کیف پول...</span>
        </div>
      ) : !enrollment ? (
        <div className="rounded-xl bg-slate-50 py-4 text-center font-bold text-slate-500">
          ثبت‌نام فعالی برای این ورزشکار یافت نشد.
        </div>
      ) : financial.remaining <= 0 ? (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 font-black text-emerald-800">
          شهریه این ترم {financial.classLabel ? `(${financial.classLabel}) ` : ""}
          تسویه کامل است.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
            <span className="font-bold text-slate-700">
              {financial.classLabel ? `کلاس ${financial.classLabel} — ` : ""}
              مانده شهریه ترم:
            </span>
            <span className="font-black text-rose-800">
              {financial.remaining.toLocaleString("fa-IR")} تومان
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="number"
              dir="ltr"
              min={1000}
              step={1000}
              max={Math.min(financial.remaining, walletBalance)}
              value={customAmount}
              onChange={(e) => setCustomAmount(e.target.value)}
              placeholder="مبلغ تسویه (تومان)"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 font-black text-left outline-none focus:border-emerald-700"
            />

            <button
              type="button"
              disabled={submitting || Number(customAmount) <= 0 || walletBalance <= 0}
              onClick={() => void handleSettle(Number(customAmount))}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 px-4 py-2 font-black transition disabled:opacity-40"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>تسویه مبلغ واردشده</span>
            </button>

            <button
              type="button"
              disabled={submitting || fullSettlementAmount <= 0}
              onClick={() => void handleSettle(fullSettlementAmount)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white px-4 py-2 font-black transition disabled:opacity-40"
            >
              <span>
                {fullSettlementAmount >= financial.remaining
                  ? `تسویه کامل مانده (${financial.remaining.toLocaleString("fa-IR")})`
                  : `پرداخت حداکثر موجودی (${fullSettlementAmount.toLocaleString("fa-IR")})`}
              </span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
