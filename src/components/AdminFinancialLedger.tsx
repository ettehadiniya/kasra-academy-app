"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Scale,
} from "lucide-react";

interface TermItem {
  id: string;
  title: string;
  is_active: boolean;
}

interface LedgerEntry {
  id: string;
  entry_type: "income" | "expense";
  category: string;
  title: string;
  amount: number;
  entry_date_jalali: string | null;
  note: string | null;
}

interface FinancialSummary {
  tuitionCollected: number;
  otherIncome: number;
  totalIncome: number;
  totalExpenses: number;
  netProfit: number;
}

const INCOME_CATEGORIES = [
  "اسپانسر",
  "کمک مالی / حمایت",
  "فروش لباس و تجهیزات",
  "سایر ورودی‌ها",
];

const EXPENSE_CATEGORIES = [
  "حق‌الزحمه مربیان",
  "اجاره سالن",
  "خرید تجهیزات ورزشی",
  "تبلیغات و بازاریابی",
  "جوایز و مسابقات",
  "سایر هزینه‌ها",
];

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/,/g, "")
    .trim();
}

export default function AdminFinancialLedger({
  actorProfileId,
}: {
  actorProfileId: string;
}) {
  const [terms, setTerms] = useState<TermItem[]>([]);
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [summary, setSummary] = useState<FinancialSummary>({
    tuitionCollected: 0,
    otherIncome: 0,
    totalIncome: 0,
    totalExpenses: 0,
    netProfit: 0,
  });
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // فرم ثبت ردیف جدید
  const [entryType, setEntryType] = useState<"income" | "expense">("expense");
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [title, setTitle] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [dateJalali, setDateJalali] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const loadData = useCallback(
    async (termIdOverride?: string) => {
      if (!actorProfileId) return;
      setLoading(true);
      try {
        const qs = new URLSearchParams({ actorProfileId });
        const targetTerm = termIdOverride ?? selectedTermId;
        if (targetTerm) qs.set("termId", targetTerm);

        const res = await fetch(`/api/admin/financial-summary?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFeedback({
            type: "err",
            text: data?.error || "خطا در دریافت تراز مالی.",
          });
          return;
        }
        setTerms(data.terms || []);
        if (data.activeTermId && !termIdOverride) {
          setSelectedTermId(data.activeTermId);
        }
        setSummary(data.summary);
        setEntries(data.entries || []);
      } finally {
        setLoading(false);
      }
    },
    [actorProfileId, selectedTermId]
  );

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actorProfileId]);

  function handleSwitchType(next: "income" | "expense") {
    setEntryType(next);
    setCategory(
      next === "income" ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Number(normalizeDigits(amountInput));
    if (!title.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFeedback({ type: "err", text: "عنوان و مبلغ معتبر وارد کنید." });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/financial-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          termId: selectedTermId,
          entryType,
          category,
          title: title.trim(),
          amount: numericAmount,
          entryDateJalali: dateJalali.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "err", text: data?.error || "خطا در ثبت تراکنش." });
        return;
      }

      setTitle("");
      setAmountInput("");
      setDateJalali("");
      setFeedback({ type: "ok", text: "ردیف مالی با موفقیت ثبت شد." });
      await loadData(selectedTermId);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(
      `/api/admin/financial-summary?actorProfileId=${encodeURIComponent(
        actorProfileId
      )}&id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      await loadData(selectedTermId);
    }
  }

  const categories =
    entryType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div dir="rtl" className="space-y-4 text-xs">
      {/* انتخاب ترم */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
        <div className="flex items-center gap-2 font-black text-slate-900">
          <Scale className="h-4 w-4 text-rose-800" />
          <span>ترازنامه و سود خالص ترم</span>
        </div>
        <select
          value={selectedTermId}
          onChange={(e) => {
            setSelectedTermId(e.target.value);
            void loadData(e.target.value);
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"
        >
          {terms.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title} {t.is_active ? "(فعال)" : ""}
            </option>
          ))}
        </select>
      </div>

      {/* ۴ کارت شاخص کلیدی */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="flex items-center justify-between text-[11px] text-emerald-800 font-bold">
            <span>کل ورودی‌های ترم</span>
            <TrendingUp className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-base font-black text-emerald-950">
            {loading ? "..." : summary.totalIncome.toLocaleString("fa-IR")} تومان
          </div>
          <div className="text-[10px] text-emerald-700 mt-0.5">
            شهریه: {summary.tuitionCollected.toLocaleString("fa-IR")} | سایر:{" "}
            {summary.otherIncome.toLocaleString("fa-IR")}
          </div>
        </div>

        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
          <div className="flex items-center justify-between text-[11px] text-rose-800 font-bold">
            <span>کل خروجی‌ها و هزینه‌ها</span>
            <TrendingDown className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-base font-black text-rose-950">
            {loading ? "..." : summary.totalExpenses.toLocaleString("fa-IR")} تومان
          </div>
          <div className="text-[10px] text-rose-700 mt-0.5">
            مربیان، سالن، تجهیزات، تبلیغات
          </div>
        </div>

        <div
          className={`rounded-2xl border p-3 ${
            summary.netProfit >= 0
              ? "bg-slate-900 border-slate-800 text-white"
              : "bg-rose-950 border-rose-900 text-white"
          }`}
        >
          <div className="flex items-center justify-between text-[11px] text-amber-300 font-bold">
            <span>سود / زیان خالص ترم</span>
            <Wallet className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-base font-black text-amber-300">
            {loading ? "..." : summary.netProfit.toLocaleString("fa-IR")} تومان
          </div>
          <div className="text-[10px] text-slate-300 mt-0.5">
            {summary.netProfit >= 0 ? "تراز مثبت (سود خالص)" : "تراز منفی (زیان)"}
          </div>
        </div>

        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3">
          <div className="text-[11px] text-amber-900 font-bold">
            شهریه وصول‌شده (خودکار)
          </div>
          <div className="mt-1.5 text-base font-black text-amber-950">
            {loading ? "..." : summary.tuitionCollected.toLocaleString("fa-IR")} تومان
          </div>
          <div className="text-[10px] text-amber-800 mt-0.5">
            محاسبه‌شده از ثبت‌نام‌های ترم
          </div>
        </div>
      </div>

      {/* فرم ثبت ورودی یا خروجی جدید */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-black text-slate-800">ثبت ردیف مالی جدید</span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => handleSwitchType("income")}
              className={`rounded-xl px-3 py-1.5 font-bold transition ${
                entryType === "income"
                  ? "bg-emerald-700 text-white"
                  : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              + ورودی (اسپانسر / کمک مالی)
            </button>
            <button
              type="button"
              onClick={() => handleSwitchType("expense")}
              className={`rounded-xl px-3 py-1.5 font-bold transition ${
                entryType === "expense"
                  ? "bg-rose-800 text-white"
                  : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              - خروجی (هزینه‌ها)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="شرح (مثلاً اجاره سالن وکیلی دی‌ماه)"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2"
          />

          <input
            type="text"
            inputMode="numeric"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="مبلغ به تومان"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
          />

          <input
            type="text"
            dir="ltr"
            value={dateJalali}
            onChange={(e) => setDateJalali(e.target.value)}
            placeholder="تاریخ شمسی (1405/10/02)"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-left font-mono"
          />
        </div>

        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 font-bold ${
              feedback.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            {feedback.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-4 py-2 font-bold transition"
        >
          <Plus className="h-4 w-4" />
          <span>{saving ? "در حال ثبت..." : "ثبت در تراز مالی ترم"}</span>
        </button>
      </form>

      {/* لیست تراکنش‌های ثبت‌شده */}
      <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        {entries.length === 0 ? (
          <div className="p-4 text-center text-slate-400">
            هنوز ورودی یا خروجی دستی برای این ترم ثبت نشده است.
          </div>
        ) : (
          entries.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 p-3"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-black shrink-0 ${
                    item.entry_type === "income"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {item.category}
                </span>
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">
                    {item.title}
                  </div>
                  {item.entry_date_jalali && (
                    <div className="text-[10px] text-slate-400 font-mono">
                      {item.entry_date_jalali}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span
                  className={`font-black ${
                    item.entry_type === "income"
                      ? "text-emerald-700"
                      : "text-rose-700"
                  }`}
                >
                  {item.entry_type === "income" ? "+" : "-"}{" "}
                  {Number(item.amount).toLocaleString("fa-IR")} تومان
                </span>
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 transition"
                  title="حذف ردیف"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
