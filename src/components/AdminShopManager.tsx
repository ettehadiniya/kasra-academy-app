"use client";

import React, { useEffect, useState } from "react";
import { resolveMediaUrl } from "@/lib/media";
import {
  ShoppingBag,
  Plus,
  Edit3,
  Trash2,
  Upload,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Star,
  Package,
  X,
} from "lucide-react";

interface ProductRow {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string | null;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  image_url: string | null;
  variants: string[] | null;
  stock_qty: number;
  is_featured: boolean;
  is_active: boolean;
  sort_order: number;
}

const DEFAULT_CATEGORIES = [
  "توپ بسکتبال",
  "پوشاک تمرینی",
  "کفش ورزشی",
  "تجهیزات کمکی",
  "اکسسوری آکادمی",
];

const EMPTY_FORM = {
  id: "",
  slug: "",
  title: "",
  category: "توپ بسکتبال",
  summary: "",
  description: "",
  price: "",
  compare_at_price: "",
  image_url: "",
  variantsText: "",
  stock_qty: "10",
  is_featured: false,
  is_active: true,
  sort_order: "0",
};

export default function AdminShopManager({
  actorProfileId,
}: {
  actorProfileId: string;
}) {
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [status, setStatus] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  async function loadProducts() {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/products?actorProfileId=${encodeURIComponent(
          actorProfileId
        )}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        setStatus({
          type: "err",
          text: data.error || "خطا در دریافت لیست محصولات.",
        });
      } else {
        setProducts(Array.isArray(data.products) ? data.products : []);
      }
    } catch {
      setStatus({ type: "err", text: "خطای ارتباط با سرور." });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actorProfileId]);

  function openCreateForm() {
    setForm(EMPTY_FORM);
    setStatus(null);
    setShowForm(true);
  }

  function openEditForm(product: ProductRow) {
    setForm({
      id: product.id,
      slug: product.slug || "",
      title: product.title || "",
      category: product.category || "توپ بسکتبال",
      summary: product.summary || "",
      description: product.description || "",
      price: String(product.price ?? 0),
      compare_at_price:
        product.compare_at_price !== null &&
        product.compare_at_price !== undefined
          ? String(product.compare_at_price)
          : "",
      image_url: product.image_url || "",
      variantsText: Array.isArray(product.variants)
        ? product.variants.join(", ")
        : "",
      stock_qty: String(product.stock_qty ?? 0),
      is_featured: Boolean(product.is_featured),
      is_active: product.is_active !== false,
      sort_order: String(product.sort_order ?? 0),
    });
    setStatus(null);
    setShowForm(true);
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setStatus(null);
    try {
      const fd = new FormData();
      fd.append("actorProfileId", actorProfileId);
      fd.append("file", file);

      const res = await fetch("/api/admin/products", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setStatus({ type: "err", text: data.error || "خطا در آپلود تصویر." });
      } else {
        setForm((prev) => ({ ...prev, image_url: data.url }));
        setStatus({ type: "ok", text: "تصویر محصول با موفقیت آپلود شد." });
      }
    } catch {
      setStatus({ type: "err", text: "خطا در ارسال تصویر به سرور." });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return;

    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          id: form.id || undefined,
          slug: form.slug,
          title: form.title,
          category: form.category,
          summary: form.summary,
          description: form.description,
          price: Number(form.price || 0),
          compare_at_price: form.compare_at_price
            ? Number(form.compare_at_price)
            : null,
          image_url: form.image_url,
          variants: form.variantsText
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean),
          stock_qty: Number(form.stock_qty || 0),
          is_featured: form.is_featured,
          is_active: form.is_active,
          sort_order: Number(form.sort_order || 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ type: "err", text: data.error || "خطا در ذخیره محصول." });
      } else {
        setStatus({
          type: "ok",
          text: form.id
            ? "محصول با موفقیت ویرایش شد."
            : "محصول جدید با موفقیت اضافه شد.",
        });
        setShowForm(false);
        setForm(EMPTY_FORM);
        await loadProducts();
      }
    } catch {
      setStatus({ type: "err", text: "خطا در ارتباط با سرور." });
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickPatch(
    id: string,
    patch: { is_active?: boolean; is_featured?: boolean; stock_qty?: number }
  ) {
    try {
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorProfileId, id, ...patch }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus({ type: "err", text: data.error || "خطا در تغییر وضعیت." });
        return;
      }
      setProducts((prev) =>
        prev.map((p) => (p.id === id ? (data.product as ProductRow) : p))
      );
    } catch {
      setStatus({ type: "err", text: "خطای ارتباط با سرور." });
    }
  }

  async function handleDelete(product: ProductRow) {
    const confirmed = window.confirm(
      `آیا از حذف محصول «${product.title}» مطمئن هستید؟`
    );
    if (!confirmed) return;

    try {
      const res = await fetch(
        `/api/admin/products?actorProfileId=${encodeURIComponent(
          actorProfileId
        )}&id=${encodeURIComponent(product.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setStatus({ type: "err", text: data.error || "خطا در حذف محصول." });
        return;
      }
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      setStatus({ type: "ok", text: "محصول حذف شد." });
    } catch {
      setStatus({ type: "err", text: "خطای ارتباط با سرور." });
    }
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-white p-4 sm:p-5 border border-slate-200 shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-xl bg-rose-50 text-rose-800 flex items-center justify-center shrink-0">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-slate-900">
              مدیریت فروشگاه و محصولات
            </h2>
            <p className="text-[11px] text-slate-500">
              افزودن، ویرایش، آپلود عکس و مدیریت موجودی ویترین صفحه اول
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-rose-800 text-white px-3.5 py-2 text-xs font-black transition"
        >
          <Plus className="h-4 w-4" />
          <span>افزودن محصول جدید</span>
        </button>
      </div>

      {status && (
        <div
          className={`flex items-center gap-2 rounded-xl p-3 text-xs font-bold border ${
            status.type === "ok"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          {status.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{status.text}</span>
        </div>
      )}

      {/* فرم افزودن / ویرایش محصول */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <h3 className="text-xs sm:text-sm font-black text-slate-900">
              {form.id ? "ویرایش محصول" : "ثبت محصول جدید"}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg bg-white border border-slate-200 p-1 text-slate-600 hover:text-rose-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="font-bold text-slate-700">نام محصول *</span>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) =>
                  setForm((f) => ({ ...f, title: e.target.value }))
                }
                placeholder="مثلاً توپ بسکتبال مولتن سایز ۷"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700">
                شناسه انگلیسی (Slug)
              </span>
              <input
                type="text"
                dir="ltr"
                value={form.slug}
                onChange={(e) =>
                  setForm((f) => ({ ...f, slug: e.target.value }))
                }
                placeholder="molten-ball-size-7"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-left"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700">دسته‌بندی</span>
              <input
                list="kasra-product-categories"
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({ ...f, category: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
              />
              <datalist id="kasra-product-categories">
                {DEFAULT_CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700">
                تنوع سایز / مدل (با کاما جدا کنید)
              </span>
              <input
                type="text"
                value={form.variantsText}
                onChange={(e) =>
                  setForm((f) => ({ ...f, variantsText: e.target.value }))
                }
                placeholder="مثلاً: سایز ۶, سایز ۷"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700">قیمت (تومان) *</span>
              <input
                type="number"
                min={0}
                required
                dir="ltr"
                value={form.price}
                onChange={(e) =>
                  setForm((f) => ({ ...f, price: e.target.value }))
                }
                placeholder="1850000"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-left"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700">
                قیمت قبل تخفیف (اختیاری)
              </span>
              <input
                type="number"
                min={0}
                dir="ltr"
                value={form.compare_at_price}
                onChange={(e) =>
                  setForm((f) => ({ ...f, compare_at_price: e.target.value }))
                }
                placeholder="2100000"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-left"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700">موجودی انبار</span>
              <input
                type="number"
                min={0}
                dir="ltr"
                value={form.stock_qty}
                onChange={(e) =>
                  setForm((f) => ({ ...f, stock_qty: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-left"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700">ترتیب نمایش</span>
              <input
                type="number"
                dir="ltr"
                value={form.sort_order}
                onChange={(e) =>
                  setForm((f) => ({ ...f, sort_order: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-left"
              />
            </label>
          </div>

          <div className="space-y-2 text-xs">
            <span className="font-bold text-slate-700 block">تصویر محصول</span>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="url"
                dir="ltr"
                value={form.image_url}
                onChange={(e) =>
                  setForm((f) => ({ ...f, image_url: e.target.value }))
                }
                placeholder="https://... یا از دکمه آپلود استفاده کنید"
                className="flex-1 min-w-[200px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-left"
              />
              <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3.5 py-2 font-black transition">
                <Upload className="h-4 w-4" />
                <span>{uploading ? "در حال آپلود..." : "آپلود عکس"}</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploading}
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>
            {form.image_url && resolveMediaUrl(form.image_url) && (
              <img
                src={resolveMediaUrl(form.image_url) || ""}
                alt="پیش‌نمایش محصول"
                className="h-24 w-32 rounded-xl object-cover border border-slate-200 bg-white"
              />
            )}
          </div>

          <label className="space-y-1 block text-xs">
            <span className="font-bold text-slate-700">توضیح کوتاه</span>
            <input
              type="text"
              value={form.summary}
              onChange={(e) =>
                setForm((f) => ({ ...f, summary: e.target.value }))
              }
              placeholder="مناسب سالن و تمرین‌های روزانه"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
            />
          </label>

          <label className="space-y-1 block text-xs">
            <span className="font-bold text-slate-700">توضیحات کامل</span>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) =>
                setForm((f) => ({ ...f, description: e.target.value }))
              }
              placeholder="جنس، کاربرد، راهنمای سایز و نحوه تحویل در سالن وکیلی ۹۹..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
            />
          </label>

          <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-slate-700">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) =>
                  setForm((f) => ({ ...f, is_active: e.target.checked }))
                }
                className="rounded border-slate-300"
              />
              <span>فعال و قابل نمایش در سایت</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_featured}
                onChange={(e) =>
                  setForm((f) => ({ ...f, is_featured: e.target.checked }))
                }
                className="rounded border-slate-300"
              />
              <span>نمایش ویژه در بالای لیست</span>
            </label>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={saving || uploading}
              className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-2.5 text-xs font-black disabled:opacity-60 transition"
            >
              {saving
                ? "در حال ذخیره..."
                : form.id
                ? "ذخیره تغییرات"
                : "ثبت محصول"}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 px-4 py-2.5 text-xs font-bold transition"
            >
              انصراف
            </button>
          </div>
        </form>
      )}

      {/* لیست محصولات */}
      {loading ? (
        <div className="text-center text-xs text-slate-500 py-8">
          در حال دریافت لیست محصولات...
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center space-y-2">
          <Package className="h-8 w-8 text-slate-400 mx-auto" />
          <p className="text-xs text-slate-600">
            هنوز محصولی ثبت نشده است. با دکمه «افزودن محصول جدید» اولین محصول
            را اضافه کنید.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {products.map((p) => {
            const imgSrc = resolveMediaUrl(p.image_url);
            return (
              <div
                key={p.id}
                className={`rounded-2xl border p-3 flex gap-3 transition ${
                  p.is_active
                    ? "bg-white border-slate-200"
                    : "bg-slate-50 border-slate-200 opacity-75"
                }`}
              >
                <div className="h-20 w-20 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={p.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ShoppingBag className="h-6 w-6 text-slate-400" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 truncate">
                        {p.title}
                      </div>
                      <div className="text-[10px] font-bold text-rose-800">
                        {p.category}
                      </div>
                    </div>
                    <span className="text-xs font-black text-slate-900 shrink-0">
                      {Number(p.price || 0).toLocaleString("fa-IR")} ت
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() =>
                        void handleQuickPatch(p.id, {
                          stock_qty: Math.max(0, p.stock_qty - 1),
                        })
                      }
                      className="rounded-lg bg-slate-100 hover:bg-slate-200 px-2 py-0.5 font-bold"
                    >
                      −
                    </button>
                    <span
                      className={`font-bold px-1.5 ${
                        p.stock_qty > 0 ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      موجودی: {p.stock_qty.toLocaleString("fa-IR")}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void handleQuickPatch(p.id, {
                          stock_qty: p.stock_qty + 1,
                        })
                      }
                      className="rounded-lg bg-slate-100 hover:bg-slate-200 px-2 py-0.5 font-bold"
                    >
                      +
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => openEditForm(p)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-2.5 py-1 text-[10px] font-bold"
                    >
                      <Edit3 className="h-3 w-3" />
                      ویرایش
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleQuickPatch(p.id, {
                          is_active: !p.is_active,
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold border ${
                        p.is_active
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                    >
                      {p.is_active ? (
                        <Eye className="h-3 w-3" />
                      ) : (
                        <EyeOff className="h-3 w-3" />
                      )}
                      {p.is_active ? "فعال" : "مخفی"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleQuickPatch(p.id, {
                          is_featured: !p.is_featured,
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold border ${
                        p.is_featured
                          ? "bg-amber-50 text-amber-800 border-amber-300"
                          : "bg-slate-50 text-slate-500 border-slate-200"
                      }`}
                    >
                      <Star className="h-3 w-3" />
                      ویژه
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(p)}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 px-2 py-1 text-[10px] font-bold border border-rose-200 mr-auto"
                    >
                      <Trash2 className="h-3 w-3" />
                      حذف
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
