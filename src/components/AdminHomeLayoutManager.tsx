"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  LayoutList,
} from "lucide-react";

export type HomeSectionKey =
  | "promo_banners"
  | "classes"
  | "reels"
  | "gallery"
  | "sponsors"
  | "stars"
  | "shop"
  | "coaches"
  | "podcasts_resources"
  | "faq"
  | "partners";

export interface HomeLayoutItem {
  key: HomeSectionKey;
  visible: boolean;
}

export const DEFAULT_HOME_LAYOUT: HomeLayoutItem[] = [
  { key: "promo_banners", visible: true },
  { key: "classes", visible: true },
  { key: "reels", visible: true },
  { key: "gallery", visible: true },
  { key: "sponsors", visible: true },
  { key: "stars", visible: true },
  { key: "shop", visible: true },
  { key: "coaches", visible: true },
  { key: "podcasts_resources", visible: true },
  { key: "faq", visible: true },
  { key: "partners", visible: true },
];

const SECTION_LABELS: Record<HomeSectionKey, { title: string; desc: string }> =
  {
    promo_banners: {
      title: "بنرهای تبلیغاتی و اطلاعیه‌های ویژه",
      desc: "بنرهای عادی صفحه اول",
    },
    classes: {
      title: "جدول کلاس‌ها و ظرفیت ترم",
      desc: "برنامه روزها، ساعات و ظرفیت باقی‌مانده",
    },
    reels: {
      title: "معرفی بازیکنان و صحنه‌های جذاب (ویدیوها)",
      desc: "ویترین ویدیوهای MP4 و آپارات",
    },
    gallery: {
      title: "آلبوم تصاویر آکادمی",
      desc: "گالری عکس تمرینات و مسابقات",
    },
    sponsors: {
      title: "حامیان و اسپانسرهای رسمی",
      desc: "کارت‌های تبلیغاتی اسپانسرها",
    },
    stars: {
      title: "تالار ستارگان XP",
      desc: "برترین ورزشکاران از نظر امتیاز",
    },
    shop: {
      title: "فروشگاه تجهیزات ورزشی",
      desc: "نمایش محصولات و ثبت سفارش",
    },
    coaches: {
      title: "کادر فنی و مربیان آکادمی",
      desc: "معرفی سرمربی و مربیان",
    },
    podcasts_resources: {
      title: "پادکست‌ها و منابع آموزشی",
      desc: "فایل‌های صوتی و مقالات",
    },
    faq: {
      title: "سوالات متداول (FAQ)",
      desc: "پاسخ به پرسش‌های والدین و هنرجویان",
    },
    partners: {
      title: "سایت‌ها و مجموعه‌های همکار",
      desc: "بخش تبادل لینک (بالای فوتر)",
    },
  };

export function normalizeHomeLayout(raw: unknown): HomeLayoutItem[] {
  const validKeys = new Set<string>(DEFAULT_HOME_LAYOUT.map((x) => x.key));
  const result: HomeLayoutItem[] = [];
  const seen = new Set<string>();

  if (Array.isArray(raw)) {
    for (const item of raw) {
      const k = String((item as { key?: string })?.key || "");
      if (validKeys.has(k) && !seen.has(k)) {
        seen.add(k);
        result.push({
          key: k as HomeSectionKey,
          visible: (item as { visible?: boolean })?.visible !== false,
        });
      }
    }
  }

  for (const def of DEFAULT_HOME_LAYOUT) {
    if (!seen.has(def.key)) {
      result.push({ ...def });
    }
  }

  return result;
}

export default function AdminHomeLayoutManager() {
  const [items, setItems] = useState<HomeLayoutItem[]>(DEFAULT_HOME_LAYOUT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      const { data, error } = await supabase
        .from("site_settings")
        .select("home_layout")
        .eq("id", 1)
        .maybeSingle();

      if (active) {
        if (!error && data?.home_layout) {
          setItems(normalizeHomeLayout(data.home_layout));
        } else {
          setItems(DEFAULT_HOME_LAYOUT);
        }
        setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  function moveItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
    setMsg(null);
  }

  function toggleVisibility(key: HomeSectionKey) {
    setItems((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, visible: !item.visible } : item
      )
    );
    setMsg(null);
  }

  async function handleSave() {
    setSaving(true);
    setMsg(null);
    const { error } = await supabase
      .from("site_settings")
      .update({ home_layout: items })
      .eq("id", 1);
    setSaving(false);

    if (error) {
      setMsg({ type: "err", text: "خطا در ذخیره چیدمان: " + error.message });
      return;
    }
    setMsg({
      type: "ok",
      text: "چیدمان صفحه اول ذخیره شد و بلافاصله در سایت اعمال می‌شود.",
    });
  }

  if (loading) {
    return (
      <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>در حال بارگذاری چیدمان صفحه اول...</span>
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <LayoutList className="h-5 w-5 text-rose-800" />
          <div>
            <h3 className="text-sm font-black text-slate-900">
              چیدمان و ترتیب بخش‌های صفحه اول سایت
            </h3>
            <p className="text-[11px] text-slate-500">
              بخش‌ها را با فلش بالا/پایین جابه‌جا کنید یا نمایش آن‌ها را خاموش/روشن نمایید (همه بخش‌ها بالای فوتر نمایش داده می‌شوند).
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setItems(DEFAULT_HOME_LAYOUT);
            setMsg(null);
          }}
          className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>چیدمان پیش‌فرض</span>
        </button>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-bold ${
            msg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {msg.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      <div className="space-y-2">
        {items.map((item, idx) => {
          const meta = SECTION_LABELS[item.key];
          return (
            <div
              key={item.key}
              className={`flex items-center justify-between gap-3 rounded-xl border p-3 transition ${
                item.visible
                  ? "bg-white border-slate-200"
                  : "bg-slate-100/70 border-slate-200 opacity-65"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="h-7 w-7 rounded-lg bg-slate-900 text-amber-300 text-xs font-black flex items-center justify-center shrink-0">
                  {(idx + 1).toLocaleString("fa-IR")}
                </span>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black text-slate-900 truncate">
                    {meta.title}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {meta.desc}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, -1)}
                  className="rounded-lg bg-slate-100 hover:bg-slate-200 p-2 text-slate-700 disabled:opacity-30"
                  title="انتقال به بالا"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  onClick={() => moveItem(idx, 1)}
                  className="rounded-lg bg-slate-100 hover:bg-slate-200 p-2 text-slate-700 disabled:opacity-30"
                  title="انتقال به پایین"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleVisibility(item.key)}
                  className={`rounded-lg p-2 border transition ${
                    item.visible
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : "bg-rose-50 border-rose-200 text-rose-800"
                  }`}
                  title={item.visible ? "در حال نمایش" : "مخفی"}
                >
                  {item.visible ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        disabled={saving}
        onClick={() => void handleSave()}
        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-5 py-2.5 text-xs font-black transition disabled:opacity-60"
      >
        {saving ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Save className="h-4 w-4" />
        )}
        <span>{saving ? "در حال ذخیره..." : "ذخیره چیدمان صفحه اول"}</span>
      </button>
    </div>
  );
}
