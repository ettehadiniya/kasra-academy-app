"use client";

import React, { useState } from "react";
import { Wallet, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";

interface ShopWalletPayButtonProps {
  orderId: string;
  profileId: string;
  athleteName?: string;
  amount: number;
  balance: number;
  disabled?: boolean;
  onSuccess?: (result: {
    orderId: string;
    newBalance: number;
    paidAmount: number;
  }) => void;
  onError?: (message: string) => void;
}

export default function ShopWalletPayButton({
  orderId,
  profileId,
  athleteName,
  amount,
  balance,
  disabled = false,
  onSuccess,
  onError,
}: ShopWalletPayButtonProps) {
  const [loading, setLoading] = useState(false);
  const [paid, setPaid] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const safeAmount = Math.max(0, Math.round(Number(amount || 0)));
  const safeBalance = Math.max(0, Math.round(Number(balance || 0)));
  const hasEnough = safeBalance >= safeAmount && safeAmount > 0;

  async function handlePay() {
    if (loading || paid || disabled || !orderId || !profileId || !hasEnough) {
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/shop/wallet-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          profileId,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        const msg = data?.error || "پرداخت با کیف پول انجام نشد.";
        setErrorMsg(msg);
        onError?.(msg);
        return;
      }

      setPaid(true);
      onSuccess?.({
        orderId: String(data.orderId || orderId),
        newBalance: Number(data.newBalance ?? Math.max(0, safeBalance - safeAmount)),
        paidAmount: Number(data.paidAmount ?? safeAmount),
      });
    } catch {
      const msg = "خطای ارتباط با سرور هنگام پرداخت با کیف پول.";
      setErrorMsg(msg);
      onError?.(msg);
    } finally {
      setLoading(false);
    }
  }

  if (paid) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-bold text-emerald-800">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>
          سفارش با موفقیت از موجودی کیف پول
          {athleteName ? ` ${athleteName}` : ""} پرداخت شد.
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={loading || disabled || !hasEnough}
        onClick={() => void handlePay()}
        className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition ${
          hasEnough && !disabled
            ? "bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm"
            : "bg-slate-200 text-slate-500 cursor-not-allowed"
        }`}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
        ) : (
          <Wallet className="h-4 w-4 shrink-0" />
        )}
        <span>
          {loading
            ? "در حال کسر از کیف پول..."
            : hasEnough
            ? `پرداخت آنی با کیف پول${
                athleteName ? ` (${athleteName})` : ""
              } — ${safeAmount.toLocaleString("fa-IR")} تومان`
            : `موجودی کیف پول کافی نیست (${safeBalance.toLocaleString(
                "fa-IR"
              )} تومان)`}
        </span>
      </button>

      {errorMsg && (
        <div className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-800">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
}
