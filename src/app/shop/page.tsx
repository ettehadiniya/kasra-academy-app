"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import QuickOrderBox from "@/components/QuickOrderBox";
import { ShoppingBag, ArrowRight, Loader2, Package } from "lucide-react";

interface ProductRow {
  id: string;
  title: string;
  price: number;
  stock_qty: number;
  description?: string | null;
  image_url?: string | null;
}

function ShopContent() {
  const searchParams = useSearchParams();
  const athleteId = searchParams.get("athleteId") || "";

  const [products, setProducts] = useState<ProductRow[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<ProductRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadProducts() {
      setLoading(true);
      setErrorMsg(null);
      const { data, error } = await supabase
        .from("products")
        .select("id, title, price, stock_qty, description, image_url")
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (error) {
        setErrorMsg("خطا در دریافت لیست محصولات: " + error.message);
      } else {
        setProducts((data || []) as ProductRow[]);
      }
      setLoading(false);
    }

    void loadProducts();
  }, []);

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-gradient-to-l from-slate-900 via-slate-900 to-rose-950 text-white p-4 sm:p-5 shadow">
        <div className="mx-auto max-w-5xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-black">
                فروشگاه آکادمی بسکتبال کسری
              </h1>
              <p className="text-[11px] text-amber-200">
                خرید محصولات با موجودی کیف پول آکادمی
              </p>
            </div>
          </div>

          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-bold transition"
          >
            <ArrowRight className="h-4 w-4" />
            بازگشت به پنل
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-5xl p-4 sm:p-6 space-y-4">
        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl bg-white border border-slate-200 py-12 text-xs font-bold text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>در حال بارگذاری محصولات...</span>
          </div>
        ) : errorMsg ? (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs font-bold text-rose-800">
            {errorMsg}
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center space-y-2">
            <Package className="mx-auto h-10 w-10 text-slate-300" />
            <p className="text-xs font-bold text-slate-500">
              در حال حاضر محصول فعالی در فروشگاه ثبت نشده است.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map((p) => {
              const inStock = Number(p.stock_qty || 0) > 0;
              return (
                <div
                  key={p.id}
                  className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden flex flex-col justify-between p-4 space-y-3"
                >
                  <div className="space-y-2">
                    {p.image_url && (
                      <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-slate-100">
                        <img
                          src={p.image_url}
                          alt={p.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <h2 className="text-sm font-black text-slate-900">
                      {p.title}
                    </h2>
                    {p.description && (
                      <p className="text-xs text-slate-500 line-clamp-2">
                        {p.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-black text-emerald-700">
                        {Number(p.price || 0).toLocaleString("fa-IR")} تومان
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">
                        موجودی: {Number(p.stock_qty || 0).toLocaleString("fa-IR")}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={!inStock}
                      onClick={() => setSelectedProduct(p)}
                      className="w-full min-h-[42px] rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 text-white py-2 text-xs font-black transition"
                    >
                      {inStock ? "خرید و پرداخت با کیف پول" : "ناموجود"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {athleteId && (
          <p className="text-[11px] text-slate-400 text-center">
            شناسه کیف پول متصل: <span className="font-mono">{athleteId}</span>
          </p>
        )}
      </div>

      {selectedProduct && (
        <QuickOrderBox
          product={{
            id: selectedProduct.id,
            title: selectedProduct.title,
            price: selectedProduct.price,
            stock: selectedProduct.stock_qty,
          }}
          initialAthleteId={athleteId}
          onClose={() => setSelectedProduct(null)}
          onOrderCompleted={() => {
            setProducts((prev) =>
              prev.map((item) =>
                item.id === selectedProduct.id
                  ? {
                      ...item,
                      stock_qty: Math.max(0, Number(item.stock_qty || 0) - 1),
                    }
                  : item
              )
            );
          }}
        />
      )}
    </main>
  );
}

export default function ShopPage() {
  return (
    <Suspense
      fallback={
        <div
          dir="rtl"
          className="flex min-h-screen items-center justify-center bg-slate-50 text-xs font-bold text-slate-500"
        >
          <Loader2 className="ml-2 h-5 w-5 animate-spin" />
          در حال بارگذاری فروشگاه...
        </div>
      }
    >
      <ShopContent />
    </Suspense>
  );
}
