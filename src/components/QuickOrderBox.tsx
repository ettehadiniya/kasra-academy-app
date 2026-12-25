"use client";

import React, { useState } from "react";
import { CheckCircle2, AlertCircle, ShoppingBag } from "lucide-react";

interface QuickOrderResult {
  order_code: string;
  total_amount: number;
  shipping_cost: number;
  card_number: string;
  card_holder: string;
  bank_name: string;
  pickup_note: string;
  support_phone: string;
}

export default function QuickOrderBox({
  productId,
  variant,
  maxStock,
  onOrderSuccess,
}: {
  productId: string;
  variant: string;
  maxStock: number;
  onOrderSuccess: (newStock: number) => void;
}) {
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [deliveryMethod, setDeliveryMethod] = useState<
    "hall_pickup" | "courier"
  >("hall_pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<QuickOrderResult | null>(null);

  if (result) {
    return (
      <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2.5 text-xs">
        <div className="flex items-center gap-2 font-black text-emerald-900">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
          <span>سفارش شما با موفقیت ثبت شد!</span>
        </div>
        <div className="rounded-xl bg-white border border-emerald-200 p-3 space-y-1.5 text-slate-800">
          <div className="flex justify-between">
            <span>کد پیگیری:</span>
            <strong dir="ltr" className="text-rose-800">
              {result.order_code}
            </strong>
          </div>
          <div className="flex justify-between">
            <span>مبلغ قابل پرداخت:</span>
            <strong>
              {Number(result.total_amount).toLocaleString("fa-IR")} تومان
            </strong>
          </div>
          <div className="border-t border-slate-100 pt-2 mt-2 space-y-1">
            <div className="text-[11px] text-slate-500">
              برای نهایی شدن، مبلغ را به کارت زیر واریز کنید:
            </div>
            <div
              dir="ltr"
              className="text-center font-black text-sm tracking-wider text-slate-900 bg-slate-100 rounded-lg py-1.5"
            >
              {result.card_number}
            </div>
            <div className="text-[11px] text-slate-600 text-center">
              به نام {result.card_holder}
              {result.bank_name ? ` (${result.bank_name})` : ""}
            </div>
          </div>
        </div>
        <p className="text-[11px] text-emerald-900 leading-5">
          {result.pickup_note} • پشتیبانی:{" "}
          <span dir="ltr">{result.support_phone}</span>
        </p>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/shop/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_id: productId,
          variant,
          quantity,
          customer_name: customerName,
          customer_phone: customerPhone,
          delivery_method: deliveryMethod,
          delivery_address: deliveryAddress,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "خطا در ثبت سفارش.");
        return;
      }

      onOrderSuccess(Number(data.new_stock ?? 0));
      setResult({
        order_code: data.order.order_code,
        total_amount: data.order.total_amount,
        shipping_cost: data.order.shipping_cost,
        card_number: data.payment.card_number,
        card_holder: data.payment.card_holder,
        bank_name: data.payment.bank_name,
        pickup_note: data.payment.pickup_note,
        support_phone: data.payment.support_phone,
      });
    } catch {
      setError("خطا در ارتباط با سرور. لطفاً دوباره تلاش کنید.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5 text-xs"
    >
      <div className="font-black text-slate-900">ثبت سفارش سریع</div>

      {error && (
        <div className="flex items-center gap-1.5 rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-[11px] font-bold text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          type="text"
          required
          placeholder="نام و نام خانوادگی *"
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2"
        />
        <input
          type="tel"
          required
          dir="ltr"
          placeholder="0915..."
          value={customerPhone}
          onChange={(e) => setCustomerPhone(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-left"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <select
          value={deliveryMethod}
          onChange={(e) =>
            setDeliveryMethod(
              e.target.value === "courier" ? "courier" : "hall_pickup"
            )
          }
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
        >
          <option value="hall_pickup">تحویل حضوری در سالن</option>
          <option value="courier">ارسال با پیک (نیشابور)</option>
        </select>
        <input
          type="number"
          min={1}
          max={Math.max(1, maxStock)}
          value={quantity}
          onChange={(e) =>
            setQuantity(
              Math.max(1, Math.min(maxStock, Number(e.target.value || 1)))
            )
          }
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-center font-bold"
        />
      </div>

      {deliveryMethod === "courier" && (
        <input
          type="text"
          required
          placeholder="آدرس دقیق در نیشابور *"
          value={deliveryAddress}
          onChange={(e) => setDeliveryAddress(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
        />
      )}

      <button
        type="submit"
        disabled={submitting || maxStock <= 0}
        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#E12626] hover:bg-red-700 text-white py-2.5 text-xs font-black disabled:opacity-60 transition"
      >
        <ShoppingBag className="h-4 w-4" />
        <span>{submitting ? "در حال ثبت سفارش..." : "ثبت نهایی سفارش"}</span>
      </button>
    </form>
  );
}
