"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import WalletTopupManager from "@/components/WalletTopupManager";
import {
  ShoppingBag,
  ArrowRight,
  BarChart3,
  ClipboardList,
  Settings,
  Package,
  CheckCircle2,
  AlertCircle,
  Wallet,
} from "lucide-react";

const AdminShopManager = dynamic(
  () => import("@/components/AdminShopManager"),
  {
    loading: () => (
      <div className="rounded-2xl bg-white p-8 text-center text-xs text-slate-500 border border-slate-200">
        در حال بارگذاری مدیریت محصولات...
      </div>
    ),
  }
);

type TabKey = "overview" | "products" | "orders" | "wallet" | "settings";

interface OrderRow {
  id: string;
  order_code: string;
  customer_name: string;
  customer_phone: string;
  delivery_method: string;
  delivery_address: string | null;
  total_amount: number;
  payment_status: string;
  payment_method?: string | null;
  order_status: string;
  receipt_ref: string | null;
  created_at: string;
}

interface ShopSettings {
  shop_enabled: boolean;
  card_number: string;
  card_holder: string;
  bank_name: string;
  courier_fee: number;
  pickup_note: string;
  support_phone: string;
}

interface ShopStats {
  totalOrders: number;
  newOrdersCount: number;
  pendingPaymentCount: number;
  totalRevenue: number;
}

const DEFAULT_SETTINGS: ShopSettings = {
  shop_enabled: true,
  card_number: "6037-9982-6068-6869",
  card_holder: "مجتبی اتحادی نیا",
  bank_name: "",
  courier_fee: 0,
  pickup_note: "تحویل فوری ",
  support_phone: "09150100935",
};

function formatDeliveryText(method: string, address: string | null): string {
  if (method === "post") {
    return `ارسال پستی: ${address || "ثبت نشده"}`;
  }
  if (method === "neyshabur_courier" || method === "courier") {
    return `پیک نیشابور: ${address || "ثبت نشده"}`;
  }
  return "تحویل حضوری در سالن";
}

export default function AdminShopDashboardPage() {
  const router = useRouter();
  const [actorId, setActorId] = useState<string>("");
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [stats, setStats] = useState<ShopStats>({
    totalOrders: 0,
    newOrdersCount: 0,
    pendingPaymentCount: 0,
    totalRevenue: 0,
  });
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SETTINGS);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("kasra_user");
      if (!raw) {
        router.push("/login");
        return;
      }
      const user = JSON.parse(raw);
      if (user?.role !== "admin" && user?.role !== "manager") {
        router.push("/dashboard");
        return;
      }
      setActorId(user.id);
      void loadOrdersAndStats(user.id);
    } catch {
      router.push("/login");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  async function loadOrdersAndStats(profileId: string) {
    setLoadingOrders(true);
    try {
      const res = await fetch(
        `/api/admin/shop/orders?actorProfileId=${encodeURIComponent(profileId)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (res.ok) {
        setOrders(Array.isArray(data.orders) ? data.orders : []);
        if (data.stats) setStats(data.stats);
        if (data.settings) setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
      }
    } finally {
      setLoadingOrders(false);
    }
  }

  async function updateOrder(
    id: string,
    patch: { order_status?: string; payment_status?: string }
  ) {
    const res = await fetch("/api/admin/shop/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actorProfileId: actorId, id, ...patch }),
    });
    if (res.ok) {
      setStatusMsg({ type: "ok", text: "وضعیت سفارش به‌روزرسانی شد." });
      void loadOrdersAndStats(actorId);
    } else {
      setStatusMsg({ type: "err", text: "خطا در به‌روزرسانی سفارش." });
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/admin/shop/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: actorId,
          type: "settings",
          ...settings,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg({
          type: "err",
          text: data.error || "خطا در ذخیره تنظیمات.",
        });
      } else {
        setStatusMsg({ type: "ok", text: "تنظیمات فروشگاه ذخیره شد." });
      }
    } finally {
      setSavingSettings(false);
    }
  }

  if (!actorId) return null;

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: "overview", label: "آمار و خلاصه", icon: <BarChart3 className="h-4 w-4" /> },
    { key: "products", label: "محصولات", icon: <Package className="h-4 w-4" /> },
    { key: "orders", label: "سفارش‌ها", icon: <ClipboardList className="h-4 w-4" /> },
    { key: "wallet", label: "شارژهای کیف پول", icon: <Wallet className="h-4 w-4" /> },
    { key: "settings", label: "تنظیمات فروشگاه", icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-gradient-to-l from-slate-900 via-slate-900 to-rose-950 text-white p-4 sm:p-5 shadow">
        <div className="mx-auto max-w-6xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black">
                داشبورد مستقل فروشگاه کسری
              </h1>
              <p className="text-[11px] text-amber-200">
                مدیریت مجزا از پنل آموزشی، بدون تأثیر روی سرعت صفحه اول
              </p>
            </div>
          </div>

          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-bold transition"
          >
            <ArrowRight className="h-4 w-4" />
            بازگشت به پنل آکادمی
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl p-4 sm:p-6 space-y-5">
        {/* تب‌ها */}
        <nav className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setActiveTab(t.key);
                setStatusMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black border transition ${
                activeTab === t.key
                  ? "bg-slate-900 text-amber-300 border-slate-900 shadow-sm"
                  : "bg-white text-slate-700 border-slate-200 hover:border-rose-800"
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.key === "orders" && stats.newOrdersCount > 0 && (
                <span className="rounded-full bg-rose-600 text-white px-1.5 py-0.5 text-[10px]">
                  {stats.newOrdersCount.toLocaleString("fa-IR")}
                </span>
              )}
            </button>
          ))}
        </nav>

        {statusMsg && (
          <div
            className={`flex items-center gap-2 rounded-xl p-3 text-xs font-bold border ${
              statusMsg.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-rose-50 text-rose-800 border-rose-200"
            }`}
          >
            {statusMsg.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* تب ۱: آمار */}
        {activeTab === "overview" && (
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm">
              <div className="text-[11px] font-bold text-slate-500">
                فروش تأییدشده
              </div>
              <div className="mt-1.5 text-lg font-black text-emerald-700">
                {stats.totalRevenue.toLocaleString("fa-IR")} تومان
              </div>
            </div>
            <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm">
              <div className="text-[11px] font-bold text-slate-500">
                کل سفارش‌ها
              </div>
              <div className="mt-1.5 text-lg font-black text-slate-900">
                {stats.totalOrders.toLocaleString("fa-IR")}
              </div>
            </div>
            <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm">
              <div className="text-[11px] font-bold text-slate-500">
                سفارش‌های جدید
              </div>
              <div className="mt-1.5 text-lg font-black text-rose-700">
                {stats.newOrdersCount.toLocaleString("fa-IR")}
              </div>
            </div>
            <div className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm">
              <div className="text-[11px] font-bold text-slate-500">
                در انتظار پرداخت
              </div>
              <div className="mt-1.5 text-lg font-black text-amber-700">
                {stats.pendingPaymentCount.toLocaleString("fa-IR")}
              </div>
            </div>
          </section>
        )}

        {/* تب ۲: محصولات (لود تنبل) */}
        {activeTab === "products" && (
          <AdminShopManager actorProfileId={actorId} />
        )}

        {/* تب ۳: سفارش‌ها */}
        {activeTab === "orders" && (
          <section className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3">
            <h2 className="text-sm font-black text-slate-900">
              لیست سفارش‌های مشتریان
            </h2>
            {loadingOrders ? (
              <p className="text-center text-xs text-slate-500 py-6">
                در حال دریافت سفارش‌ها...
              </p>
            ) : orders.length === 0 ? (
              <p className="rounded-xl bg-slate-50 border border-slate-200 p-5 text-center text-xs text-slate-500">
                هنوز سفارشی ثبت نشده است.
              </p>
            ) : (
              <div className="space-y-2.5">
                {orders.map((o) => (
                  <div
                    key={o.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 font-black text-slate-900">
                        <span>
                          {o.order_code} • {o.customer_name} ({o.customer_phone})
                        </span>
                        {o.payment_method === "wallet" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-black">
                            <Wallet className="h-3 w-3" />
                            کیف پول
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        مبلغ: {Number(o.total_amount).toLocaleString("fa-IR")} تومان
                        {" • "}
                        {formatDeliveryText(
                          o.delivery_method,
                          o.delivery_address
                        )}
                      </div>
                      {o.receipt_ref && (
                        <div className="text-[11px] font-bold text-emerald-800">
                          مرجع پرداخت: {o.receipt_ref}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={o.payment_status}
                        onChange={(e) =>
                          void updateOrder(o.id, {
                            payment_status: e.target.value,
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold"
                      >
                        <option value="pending">پرداخت نشده</option>
                        <option value="paid">پرداخت شده</option>
                        <option value="refunded">عودت‌شده</option>
                      </select>

                      <select
                        value={o.order_status}
                        onChange={(e) =>
                          void updateOrder(o.id, {
                            order_status: e.target.value,
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold"
                      >
                        <option value="new">جدید</option>
                        <option value="processing">در حال آماده‌سازی</option>
                        <option value="ready">آماده تحویل</option>
                        <option value="completed">تحویل‌شده</option>
                        <option value="cancelled">لغو‌شده</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* تب ۴: بررسی شارژهای کیف پول */}
        {activeTab === "wallet" && (
          <WalletTopupManager actorProfileId={actorId} mode="admin" />
        )}

        {/* تب ۵: تنظیمات */}
        {activeTab === "settings" && (
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3.5 text-xs"
          >
            <h2 className="text-sm font-black text-slate-900">
              تنظیمات پرداخت و تحویل فروشگاه
            </h2>

            <label className="inline-flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.shop_enabled}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, shop_enabled: e.target.checked }))
                }
              />
              <span>فروشگاه فعال باشد</span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="font-bold text-slate-700">شماره کارت فروشگاه</span>
                <input
                  type="text"
                  dir="ltr"
                  value={settings.card_number}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, card_number: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-left"
                />
              </label>
              <label className="space-y-1 block">
                <span className="font-bold text-slate-700">نام صاحب کارت</span>
                <input
                  type="text"
                  value={settings.card_holder}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, card_holder: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="space-y-1 block">
                <span className="font-bold text-slate-700">نام بانک</span>
                <input
                  type="text"
                  value={settings.bank_name}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, bank_name: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </label>
              <label className="space-y-1 block">
                <span className="font-bold text-slate-700">هزینه ارسال پیک (تومان)</span>
                <input
                  type="number"
                  min={0}
                  dir="ltr"
                  value={settings.courier_fee}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      courier_fee: Number(e.target.value || 0),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-left"
                />
              </label>
            </div>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700">تلفن پشتیبانی فروشگاه</span>
              <input
                type="text"
                dir="ltr"
                value={settings.support_phone}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, support_phone: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-left"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700">
                متن راهنمای تحویل حضوری
              </span>
              <input
                type="text"
                value={settings.pickup_note}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, pickup_note: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </label>

            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-2.5 font-black disabled:opacity-60"
            >
              {savingSettings ? "در حال ذخیره..." : "ذخیره تنظیمات فروشگاه"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
