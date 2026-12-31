"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, ShoppingBag, Wallet } from "lucide-react";

interface ShopWalletPayButtonProps {
  actorProfileId: string;
  athleteId: string;
  orderId: string;
  amountToman: number;
  note?: string;
  onPaid?: (balanceAfter: number) => void;
}

export default function ShopWalletPayButton({
  actorProfileId,
  athleteId,
  orderId,
  amountToman,
  note,
  onPaid,
}: ShopWalletPayButtonProps) {
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [loadingBalance, setLoadingBalance] = useState<boolean>(true);
  const [paying, setPaying] = useState<boolean>(false);
  const [paidDone, setPaidDone] = useState<boolean>(false);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(
    null
  );

  const cleanAmount = Math.max(0, Math.round(Number(amountToman || 0)));

  const loadBalance = useCallback(async () => {
    if (!actorProfileId || !athleteId) return;
    setLoadingBalance(true);
    try {
      const qs = new URLSearchParams({ actorProfileId, athleteId });
      const res = await fetch(`/api/wallet/topup?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && typeof data?.balanceToman === "number") {
        setWalletBalance(Math.max(0, Number(data.balanceToman)));
      }
    } finally {
      setLoadingBalance(false);
    }
  }, [actorProfileId, athleteId]);

  useEffect(() => {
    void loadBalance();
  }, [loadBalance]);

  const hasEnoughBalance = cleanAmount > 0 && walletBalance >= cleanAmount;

  async function handlePayWithWallet() {
    if (!orderId || !hasEnoughBalance || paying || paidDone) return;
    setPaying(true);
    setMsg(null);
    try {
      const res = await fetch("/api/shop/wallet-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          athleteId,
          orderId,
          amountToman: cleanAmount,
          note: note || `پرداخت سفارش فروشگاه (${orderId.slice(0, 8)})`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "پرداخت از کیف پول انجام نشد.");
      }

      const nextBalance = Math.max(0, Number(data?.balanceAfter ?? 0));
      setWalletBalance(nextBalance);
      setPaidDone(true);
      setMsg({
        text: data?.message || "سفارش با موفقیت از کیف پول پرداخت شد.",
        type: "ok",
      });
      onPaid?.(nextBalance);
    } catch (err: unknown) {
      setMsg({
        text:
          err instanceof Error ? err.message : "خطا در پرداخت سفارش از کیف پول.",
        type: "err",
      });
    } finally {
      setPaying(false);
    }
  }

  return (
    <div
      dir="rtl"
      className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-black text-slate-900">
          <Wallet className="h-4 w-4 text-emerald-700 shrink-0" />
          <span>پرداخت سریع با کیف پول آکادمی</span>
        </span>
        <span className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 px-2.5 py-1 font-black">
          {loadingBalance
            ? "در حال بررسی موجودی..."
            : `موجودی: ${walletBalance.toLocaleString("fa-IR")} تومان`}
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

      {!loadingBalance && !hasEnoughBalance && !paidDone && cleanAmount > 0 && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 font-bold text-amber-900">
          موجودی کیف پول برای این سفارش ({cleanAmount.toLocaleString("fa-IR")}{" "}
          تومان) کافی نیست. کمبود:{" "}
          {(cleanAmount - walletBalance).toLocaleString("fa-IR")} تومان.
        </div>
      )}

      <button
        type="button"
        disabled={loadingBalance || !hasEnoughBalance || paying || paidDone}
        onClick={() => void handlePayWithWallet()}
        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 py-2.5 px-4 font-black transition disabled:opacity-40"
      >
        {paying ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : paidDone ? (
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
        ) : (
          <ShoppingBag className="h-4 w-4" />
        )}
        <span>
          {paying
            ? "در حال کسر از کیف پول..."
            : paidDone
            ? "سفارش از کیف پول پرداخت شد"
            : `پرداخت ${cleanAmount.toLocaleString("fa-IR")} تومان از کیف پول`}
        </span>
      </button>
    </div>
  );
}
