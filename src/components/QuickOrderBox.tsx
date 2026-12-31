"use client";

import React, { useEffect, useState } from "react";
import ShopWalletPayButton from "@/components/ShopWalletPayButton";
import { CheckCircle2, AlertCircle, ShoppingBag, Wallet } from "lucide-react";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface StoredUser {
  id: string;
  role: string;
  full_name?: string;
  phone?: string;
}

interface ChildProfile {
  id: string;
  full_name: string;
  member_code?: string | null;
}

interface QuickOrderResult {
  order_id: string;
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
  const [actorUser, setActorUser] = useState<StoredUser | null>(null);
  const [childrenList, setChildrenList] = useState<ChildProfile[]>([]);
  const [selectedAthleteId, setSelectedAthleteId] = useState<string>("");
  const [loadingChildren, setLoadingChildren] = useState<boolean>(false);
  const [childrenError, setChildrenError] = useState<string | null>(null);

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
  const [paidWithWallet, setPaidWithWallet] = useState(false);
  const [walletBalanceAfter, setWalletBalanceAfter] = useState<number | null>(
    null
  );

  useEffect(() => {
    let cancelled = false;

    async function loadLoggedInUser() {
      try {
        const raw = localStorage.getItem("kasra_user");
        if (!raw) return;
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const id = String(parsed?.id || "").trim();
        const role = String(parsed?.role || "")
          .trim()
          .toLowerCase();

        if (!UUID_REGEX.test(id) || !role) return;

        const user: StoredUser = {
          id,
          role,
          full_name: parsed?.full_name ? String(parsed.full_name).trim() : "",
          phone: parsed?.phone ? String(parsed.phone).trim() : "",
        };

        if (cancelled) return;
        setActorUser(user);

        if (user.full_name) {
          setCustomerName((prev) => prev || user.full_name || "");
        }
        if (user.phone) {
          setCustomerPhone((prev) => prev || user.phone || "");
        }

        if (role === "parent") {
          setLoadingChildren(true);
          setChildrenError(null);
          try {
            const qs = new URLSearchParams({ actorProfileId: id });
            const res = await fetch(`/api/wallet/children?${qs.toString()}`, {
              cache: "no-store",
            });
            const data = (await res.json().catch(() => ({}))) as {
              children?: ChildProfile[];
              error?: string;
            };

            if (cancelled) return;

            if (!res.ok) {
              setChildrenError(
                data?.error || "خطا در دریافت لیست فرزندان از سرور."
              );
              return;
            }

            const kids = (Array.isArray(data?.children) ? data.children : [])
              .filter((row) => UUID_REGEX.test(String(row?.id || "")))
              .map((row) => ({
                id: String(row.id),
                full_name: String(row.full_name || "ورزشکار"),
                member_code: row.member_code ? String(row.member_code) : null,
              }));

            setChildrenList(kids);
            if (kids.length > 0) {
              setSelectedAthleteId(kids[0].id);
            }
          } catch {
            if (!cancelled) {
              setChildrenError("ارتباط با سرور برای دریافت کیف پول برقرار نشد.");
            }
          } finally {
            if (!cancelled) setLoadingChildren(false);
          }
        } else {
          setSelectedAthleteId(id);
        }
      } catch {
        // در صورت خطای خواندن localStorage، خرید به‌صورت مهمان (کارت‌به‌کارت) ادامه می‌یابد
      }
    }

    void loadLoggedInUser();
    return () => {
      cancelled = true;
    };
  }, []);

  if (result) {
    const canUseWallet = Boolean(
      actorUser &&
        selectedAthleteId &&
        UUID_REGEX.test(result.order_id) &&
        !paidWithWallet
    );
    const activeChild = childrenList.find((k) => k.id === selectedAthleteId);

    return (
      <div dir="rtl" className="space-y-3 text-xs">
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2.5">
          <div className="flex items-center gap-2 font-black text-emerald-900">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            <span>
              {paidWithWallet
                ? "سفارش شما ثبت و از کیف پول پرداخت شد!"
                : "سفارش شما با موفقیت ثبت شد!"}
            </span>
          </div>

          <div className="rounded-xl bg-white border border-emerald-200 p-3 space-y-1.5 text-slate-800">
            <div className="flex justify-between">
              <span>کد پیگیری:</span>
              <strong dir="ltr" className="text-rose-800">
                {result.order_code}
              </strong>
            </div>

            {result.shipping_cost > 0 && (
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>هزینه ارسال:</span>
                <span>
                  {Number(result.shipping_cost).toLocaleString("fa-IR")} تومان
                </span>
              </div>
            )}

            <div className="flex justify-between">
              <span>
                {paidWithWallet ? "مبلغ پرداخت‌شده:" : "مبلغ قابل پرداخت:"}
              </span>
              <strong>
                {Number(result.total_amount).toLocaleString("fa-IR")} تومان
              </strong>
            </div>

            {paidWithWallet ? (
              <div className="border-t border-emerald-100 pt-2 mt-2 space-y-1 text-[11px] text-emerald-900">
                <div className="flex justify-between font-bold">
                  <span>روش پرداخت:</span>
                  <span>کیف پول آکادمی (تسویه آنی)</span>
                </div>
                {walletBalanceAfter !== null && (
                  <div className="flex justify-between">
                    <span>مانده جدید کیف پول:</span>
                    <strong>
                      {walletBalanceAfter.toLocaleString("fa-IR")} تومان
                    </strong>
                  </div>
                )}
                <div className="pt-1 text-emerald-800 font-bold">
                  نیازی به واریز کارت‌به‌کارت نیست.
                </div>
              </div>
            ) : (
              <div className="border-t border-slate-100 pt-2 mt-2 space-y-1">
                <div className="text-[11px] text-slate-500">
                  {canUseWallet
                    ? "یا مبلغ را از طریق کارت‌به‌کارت به شماره زیر واریز کنید:"
                    : "برای نهایی شدن، مبلغ را به کارت زیر واریز کنید:"}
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
            )}
          </div>

          <p className="text-[11px] text-emerald-900 leading-5">
            {result.pickup_note} • پشتیبانی:{" "}
            <span dir="ltr">{result.support_phone}</span>
          </p>
        </div>

        {/* وضعیت دریافت کیف پول فرزندان برای حساب والد */}
        {!paidWithWallet && actorUser?.role === "parent" && loadingChildren && (
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-center text-[11px] text-slate-500">
            در حال بررسی کیف پول فرزندان...
          </div>
        )}

        {!paidWithWallet &&
          actorUser?.role === "parent" &&
          !loadingChildren &&
          childrenError && (
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                پرداخت از کیف پول موقتاً در دسترس نیست ({childrenError}). لطفاً
                از روش کارت‌به‌کارت استفاده کنید.
              </span>
            </div>
          )}

        {!paidWithWallet &&
          actorUser?.role === "parent" &&
          !loadingChildren &&
          !childrenError &&
          childrenList.length === 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-700">
              هنوز ورزشکاری به حساب کاربری والد شما متصل نشده است؛ پرداخت را از
              طریق کارت‌به‌کارت انجام دهید یا با مدیریت هماهنگ کنید.
            </div>
          )}

        {canUseWallet && actorUser && (
          <div className="space-y-2">
            {actorUser.role === "parent" && childrenList.length > 1 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                  <Wallet className="h-3.5 w-3.5 text-emerald-700" />
                  <span>برداشت از کیف پول:</span>
                </span>
                <select
                  value={selectedAthleteId}
                  onChange={(e) => setSelectedAthleteId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                >
                  {childrenList.map((kid) => (
                    <option key={kid.id} value={kid.id}>
                      {kid.full_name}
                      {kid.member_code ? ` (${kid.member_code})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {actorUser.role === "parent" &&
              childrenList.length === 1 &&
              activeChild && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 flex items-center gap-1.5 text-[11px] font-bold text-emerald-900">
                  <Wallet className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                  <span>
                    کیف پول متصل: {activeChild.full_name}
                    {activeChild.member_code
                      ? ` (${activeChild.member_code})`
                      : ""}
                  </span>
                </div>
              )}

            <ShopWalletPayButton
              key={`${result.order_id}-${selectedAthleteId}`}
              actorProfileId={actorUser.id}
              athleteId={selectedAthleteId}
              orderId={result.order_id}
              amountToman={result.total_amount}
              note={`پرداخت سفارش فروشگاه ${result.order_code}${
                variant ? ` (${variant})` : ""
              }`}
              onPaid={(balanceAfter) => {
                setPaidWithWallet(true);
                setWalletBalanceAfter(balanceAfter);
              }}
            />
          </div>
        )}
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
      setPaidWithWallet(false);
      setWalletBalanceAfter(null);
      setResult({
        order_id: String(data.order?.id || ""),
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
      dir="rtl"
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
