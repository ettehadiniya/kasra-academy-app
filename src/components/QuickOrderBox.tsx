"use client";

import React, { useEffect, useState } from "react";
import ShopWalletPayButton from "@/components/ShopWalletPayButton";
import {
  ShoppingBag,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Wallet,
  X,
} from "lucide-react";

interface ProductItem {
  id: string;
  title: string;
  price: number;
  stock: number;
}

interface ChildWalletOption {
  athlete_id: string;
  full_name: string;
  balance: number;
}

interface QuickOrderBoxProps {
  product: ProductItem;
  initialAthleteId?: string;
  onClose?: () => void;
  onOrderCompleted?: (orderId: string) => void;
}

export default function QuickOrderBox({
  product,
  initialAthleteId = "",
  onClose,
  onOrderCompleted,
}: QuickOrderBoxProps) {
  const [user, setUser] = useState<{
    id: string;
    full_name: string;
    phone: string;
    role: string;
  } | null>(null);

  const [walletOptions, setWalletOptions] = useState<ChildWalletOption[]>([]);
  const [selectedAthleteId, setSelectedAthleteId] = useState<string>(initialAthleteId);
  const [loadingWallets, setLoadingWallets] = useState(false);

  const [quantity, setQuantity] = useState(1);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<"pickup" | "neyshabur_courier" | "post">("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [selectedSize, setSelectedSize] = useState("");
  const [note, setNote] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<{
    id: string;
    totalAmount: number;
  } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("kasra_user");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.id) {
        setUser(parsed);
        setCustomerName(parsed.full_name || "");
        setCustomerPhone(parsed.phone || "");
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!user?.id && !initialAthleteId) return;

    let cancelled = false;
    async function loadWallets() {
      setLoadingWallets(true);
      try {
        const qs = new URLSearchParams();
        if (user?.id) qs.set("profileId", user.id);
        if (initialAthleteId) qs.set("athleteId", initialAthleteId);

        const res = await fetch(`/api/wallet/children?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        if (!cancelled && res.ok && Array.isArray(data?.items)) {
          const items = data.items as ChildWalletOption[];
          setWalletOptions(items);
          if (items.length > 0) {
            setSelectedAthleteId((prev) =>
              items.some((i) => i.athlete_id === prev)
                ? prev
                : initialAthleteId && items.some((i) => i.athlete_id === initialAthleteId)
                ? initialAthleteId
                : items[0].athlete_id
            );
          }
        }
      } finally {
        if (!cancelled) setLoadingWallets(false);
      }
    }

    void loadWallets();
    return () => {
      cancelled = true;
    };
  }, [user?.id, initialAthleteId]);

  const selectedWallet =
    walletOptions.find((w) => w.athlete_id === selectedAthleteId) || null;
  const totalAmount = Math.max(0, Math.round(Number(product.price || 0))) * quantity;

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || product.stock < quantity) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/shop/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          profileId: selectedAthleteId || user?.id || null,
          quantity,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          deliveryMethod,
          deliveryAddress: deliveryMethod === "pickup" ? null : deliveryAddress.trim(),
          selectedSize: selectedSize.trim() || null,
          note: note.trim() || null,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "خطا در ثبت سفارش.");
      }

      setCreatedOrder({
        id: String(data.orderId),
        totalAmount: Number(data.totalAmount ?? totalAmount),
      });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "خطا در ثبت سفارش.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 text-sm font-black text-slate-900">
            <ShoppingBag className="h-4 w-4 text-emerald-700" />
            <span>سفارش سریع: {product.title}</span>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-100 hover:bg-slate-200 p-1.5 text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* انتخاب کیف پول / فرزند (در صورت وجود) */}
        {walletOptions.length > 0 && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-2 text-xs">
            <div className="flex items-center gap-1.5 font-black text-emerald-900">
              <Wallet className="h-4 w-4" />
              <span>پرداخت با کیف پول آکادمی</span>
            </div>
            {walletOptions.length > 1 ? (
              <select
                value={selectedAthleteId}
                onChange={(e) => setSelectedAthleteId(e.target.value)}
                disabled={Boolean(createdOrder)}
                className="w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-2 text-xs font-bold text-slate-900"
              >
                {walletOptions.map((w) => (
                  <option key={w.athlete_id} value={w.athlete_id}>
                    {w.full_name} — موجودی: {w.balance.toLocaleString("fa-IR")} تومان
                  </option>
                ))}
              </select>
            ) : (
              <div className="text-[11px] font-bold text-emerald-800">
                کیف پول {walletOptions[0].full_name} — موجودی:{" "}
                <strong>{walletOptions[0].balance.toLocaleString("fa-IR")} تومان</strong>
              </div>
            )}
          </div>
        )}

        {loadingWallets && (
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>در حال بررسی موجودی کیف پول...</span>
          </div>
        )}

        {!createdOrder ? (
          <form onSubmit={handleCreateOrder} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="font-bold text-slate-700">تعداد</span>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, product.stock)}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value || 1)))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
              </label>

              <label className="space-y-1 block">
                <span className="font-bold text-slate-700">سایز (اختیاری)</span>
                <input
                  type="text"
                  placeholder="مثلاً L یا 42"
                  value={selectedSize}
                  onChange={(e) => setSelectedSize(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="font-bold text-slate-700">نام تحویل‌گیرنده</span>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </label>

              <label className="space-y-1 block">
                <span className="font-bold text-slate-700">شماره تماس</span>
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-left"
                />
              </label>
            </div>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700">روش تحویل</span>
              <select
                value={deliveryMethod}
                onChange={(e) =>
                  setDeliveryMethod(
                    e.target.value as "pickup" | "neyshabur_courier" | "post"
                  )
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
              >
                <option value="pickup">تحویل حضوری در سالن</option>
                <option value="neyshabur_courier">پیک نیشابور</option>
                <option value="post">ارسال پستی</option>
              </select>
            </label>

            {deliveryMethod !== "pickup" && (
              <label className="space-y-1 block">
                <span className="font-bold text-slate-700">آدرس دقیق تحویل</span>
                <textarea
                  rows={2}
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </label>
            )}

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700">توضیحات (اختیاری)</span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </label>

            <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 font-black">
              <span className="text-slate-600">مبلغ قابل پرداخت:</span>
              <span className="text-emerald-700">
                {totalAmount.toLocaleString("fa-IR")} تومان
              </span>
            </div>

            {errorMsg && (
              <div className="flex items-center gap-1.5 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-bold text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || product.stock < quantity}
              className="w-full min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {product.stock < quantity
                  ? "موجودی کافی نیست"
                  : submitting
                  ? "در حال ثبت سفارش..."
                  : "ثبت سفارش و ادامه به پرداخت"}
              </span>
            </button>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                سفارش شما ثبت شد (مبلغ:{" "}
                {createdOrder.totalAmount.toLocaleString("fa-IR")} تومان).
              </span>
            </div>

            {selectedWallet ? (
              <ShopWalletPayButton
                orderId={createdOrder.id}
                profileId={selectedWallet.athlete_id}
                athleteName={selectedWallet.full_name}
                amount={createdOrder.totalAmount}
                balance={selectedWallet.balance}
                onSuccess={() => {
                  onOrderCompleted?.(createdOrder.id);
                }}
              />
            ) : (
              <p className="text-xs text-slate-600 leading-6">
                کیف پول فعالی برای پرداخت آنی یافت نشد. می‌توانید سفارش را از طریق
                کارت‌به‌کارت با مدیریت فروشگاه تسویه کنید.
              </p>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 py-2.5 text-xs font-bold text-slate-700"
              >
                بستن
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
