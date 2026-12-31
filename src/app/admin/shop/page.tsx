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
