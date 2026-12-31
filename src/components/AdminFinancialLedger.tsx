"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Plus,
  Trash2,
  Pencil,
  Save,
  X,
  CheckCircle2,
  AlertCircle,
  Scale,
  Building2,
  UserCheck,
  Package,
  Landmark,
} from "lucide-react";

interface TermItem {
  id: string;
  title: string;
  is_active: boolean;
}

interface ClassFinanceItem {
  id: string;
  class_code: string;
  title: string;
  coach_id: string | null;
  coach_name: string;
  assistant_coach_id: string | null;
  assistant_coach_name: string | null;
  hall_hourly_rate: number;
  session_duration_hours: number;
  planned_sessions: number;
  canceled_sessions: number;
  effective_sessions: number;
  hall_rent_total: number;
  coach_session_rate: number;
  coach_absent_sessions: number;
  coach_paid_sessions: number;
  coach_payroll_total: number;
  assistant_session_rate: number;
  assistant_absent_sessions: number;
  assistant_paid_sessions: number;
  assistant_payroll_total: number;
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
  totalHallRent: number;
  totalCoachPayroll: number;
  manualExpenses: number;
  totalExpenses: number;
  netProfit: number;
}

interface WalletEscrowSummary {
  total_topup_inflow: number;
  total_xp_converted: number;
  total_spent_on_tuition: number;
  total_spent_on_shop: number;
  current_escrow_liability: number;
}

const INITIAL_ESCROW: WalletEscrowSummary = {
  total_topup_inflow: 0,
  total_xp_converted: 0,
  total_spent_on_tuition: 0,
  total_spent_on_shop: 0,
  current_escrow_liability: 0,
};

const INCOME_CATEGORIES = [
  "اسپانسر",
  "کمک مالی / حمایت",
  "فروش لباس و تجهیزات",
  "سایر ورودی‌ها",
];

const EXPENSE_CATEGORIES = [
  "خرید تجهیزات ورزشی",
  "تبلیغات و بازاریابی",
  "جوایز و مسابقات",
  "هزینه‌های جاری و اداری",
  "سایر هزینه‌ها",
];

function normalizeNumeric(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/,/g, "")
    .replace(/٫/g, ".")
    .trim();
}

export default function AdminFinancialLedger({
  actorProfileId,
}: {
  actorProfileId: string;
}) {
  const [activeTab, setActiveTab] = useState<"hall" | "coaches" | "ledger">(
    "hall"
  );
  const [terms, setTerms] = useState<TermItem[]>([]);
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [summary, setSummary] = useState<FinancialSummary>({
    tuitionCollected: 0,
    otherIncome: 0,
    totalIncome: 0,
    totalHallRent: 0,
    totalCoachPayroll: 0,
    manualExpenses: 0,
    totalExpenses: 0,
    netProfit: 0,
  });
  const [walletEscrow, setWalletEscrow] =
    useState<WalletEscrowSummary>(INITIAL_ESCROW);
  const [classesFinance, setClassesFinance] = useState<ClassFinanceItem[]>([]);
  const [classDrafts, setClassDrafts] = useState<
    Record<string, ClassFinanceItem>
  >({});
  const [savingClassId, setSavingClassId] = useState<string | null>(null);

  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // فرم ثبت ردیف جدید
  const [entryType, setEntryType] = useState<"income" | "expense">("expense");
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [title, setTitle] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [dateJalali, setDateJalali] = useState("");
  const [savingEntry, setSavingEntry] = useState(false);

  // ویرایش ردیف دفتر کل
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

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

        const [res, escrowRes] = await Promise.all([
          fetch(`/api/admin/financial-summary?${qs.toString()}`, {
            cache: "no-store",
          }),
          supabase
            .from("academy_wallet_escrow_view")
            .select(
              "total_topup_inflow, total_xp_converted, total_spent_on_tuition, total_spent_on_shop, current_escrow_liability"
            )
            .maybeSingle(),
        ]);

        if (!escrowRes.error && escrowRes.data) {
          setWalletEscrow({
            total_topup_inflow: Number(escrowRes.data.total_topup_inflow || 0),
            total_xp_converted: Number(escrowRes.data.total_xp_converted || 0),
            total_spent_on_tuition: Number(
              escrowRes.data.total_spent_on_tuition || 0
            ),
            total_spent_on_shop: Number(
              escrowRes.data.total_spent_on_shop || 0
            ),
            current_escrow_liability: Number(
              escrowRes.data.current_escrow_liability || 0
            ),
          });
        }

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
        const clsList = (data.classesFinance || []) as ClassFinanceItem[];
        setClassesFinance(clsList);
        const draftsMap: Record<string, ClassFinanceItem> = {};
        for (const c of clsList) {
          draftsMap[c.id] = { ...c };
        }
        setClassDrafts(draftsMap);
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

  function updateClassDraft(
    classId: string,
    field: keyof ClassFinanceItem,
    rawValue: string
  ) {
    const val = Number(normalizeNumeric(rawValue) || 0);
    if (!Number.isFinite(val) || val < 0) return;

    setClassDrafts((prev) => {
      const current = prev[classId];
      if (!current) return prev;
      const next = { ...current, [field]: val };
      const effective = Math.max(0, next.planned_sessions - next.canceled_sessions);
      next.effective_sessions = effective;
      next.hall_rent_total = Math.round(
        effective * next.session_duration_hours * next.hall_hourly_rate
      );
      next.coach_paid_sessions = Math.max(
        0,
        effective - next.coach_absent_sessions
      );
      next.coach_payroll_total = Math.round(
        next.coach_paid_sessions * next.coach_session_rate
      );
      next.assistant_paid_sessions = next.assistant_coach_id
        ? Math.max(0, effective - next.assistant_absent_sessions)
        : 0;
      next.assistant_payroll_total = Math.round(
        next.assistant_paid_sessions * next.assistant_session_rate
      );
      return { ...prev, [classId]: next };
    });
  }

  async function handleSaveClassFinance(classId: string) {
    const draft = classDrafts[classId];
    if (!draft) return;
    setSavingClassId(classId);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/financial-summary", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "update_class_finance",
          classId,
          hall_hourly_rate: draft.hall_hourly_rate,
          session_duration_hours: draft.session_duration_hours,
          planned_sessions: draft.planned_sessions,
          canceled_sessions: draft.canceled_sessions,
          coach_session_rate: draft.coach_session_rate,
          coach_absent_sessions: draft.coach_absent_sessions,
          assistant_session_rate: draft.assistant_session_rate,
          assistant_absent_sessions: draft.assistant_absent_sessions,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data?.error || "خطا در ذخیره اطلاعات کلاس.",
        });
        return;
      }
      setFeedback({
        type: "ok",
        text: `محاسبات مالی کلاس «${draft.title}» ذخیره شد و تراز ترم به‌روزرسانی گردید.`,
      });
      await loadData(selectedTermId);
    } finally {
      setSavingClassId(null);
    }
  }

  function handleSwitchType(next: "income" | "expense") {
    setEntryType(next);
    setCategory(
      next === "income" ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0]
    );
  }

  async function handleCreateEntry(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Number(normalizeNumeric(amountInput));
    if (!title.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFeedback({ type: "err", text: "عنوان و مبلغ معتبر وارد کنید." });
      return;
    }

    setSavingEntry(true);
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
      setSavingEntry(false);
    }
  }

  function startEditEntry(entry: LedgerEntry) {
    setEditingEntryId(entry.id);
    setEditCategory(entry.category);
    setEditTitle(entry.title);
    setEditAmount(String(entry.amount));
    setEditDate(entry.entry_date_jalali || "");
    setFeedback(null);
  }

  async function handleSaveEditEntry(id: string) {
    const numericAmount = Number(normalizeNumeric(editAmount));
    if (!editTitle.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFeedback({ type: "err", text: "عنوان و مبلغ معتبر وارد کنید." });
      return;
    }

    setSavingEdit(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/financial-summary", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "update_ledger_entry",
          id,
          category: editCategory,
          title: editTitle.trim(),
          amount: numericAmount,
          entryDateJalali: editDate.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "err", text: data?.error || "خطا در ویرایش ردیف." });
        return;
      }

      setEditingEntryId(null);
      setFeedback({ type: "ok", text: "ردیف مالی با موفقیت ویرایش شد." });
      await loadData(selectedTermId);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteEntry(id: string) {
    const res = await fetch(
      `/api/admin/financial-summary?actorProfileId=${encodeURIComponent(
        actorProfileId
      )}&id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setFeedback({ type: "ok", text: "ردیف مالی حذف شد." });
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
          <span>ترازنامه، اجاره سالن، حق‌الزحمه مربیان و سود خالص ترم</span>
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
            شهریه: {summary.tuitionCollected.toLocaleString("fa-IR")} | اسپانسر و سایر:{" "}
            {summary.otherIncome.toLocaleString("fa-IR")}
          </div>
        </div>

        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
          <div className="flex items-center justify-between text-[11px] text-rose-800 font-bold">
            <span>کل خروجی‌ها</span>
            <TrendingDown className="h-4 w-4" />
          </div>
          <div className="mt-1.5 text-base font-black text-rose-950">
            {loading ? "..." : summary.totalExpenses.toLocaleString("fa-IR")} تومان
          </div>
          <div className="text-[10px] text-rose-700 mt-0.5">
            سالن: {summary.totalHallRent.toLocaleString("fa-IR")} | مربیان:{" "}
            {summary.totalCoachPayroll.toLocaleString("fa-IR")} | سایر:{" "}
            {summary.manualExpenses.toLocaleString("fa-IR")}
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
            جمع اجاره سالن + مربیان
          </div>
          <div className="mt-1.5 text-base font-black text-amber-950">
            {loading
              ? "..."
              : (
                  summary.totalHallRent + summary.totalCoachPayroll
                ).toLocaleString("fa-IR")}{" "}
            تومان
          </div>
          <div className="text-[10px] text-amber-800 mt-0.5">
            محاسبه خودکار پس از کسر تعطیلی و غیبت
          </div>
        </div>
      </div>

      {/* نوار تفکیکی بدهی امانی کیف پول (خارج از سود و زیان ترم) */}
      <div className="rounded-2xl bg-indigo-50/80 border border-indigo-200 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-black text-indigo-950">
            <Landmark className="h-4 w-4 text-indigo-700 shrink-0" />
            <span>بدهی امانی کیف پول اعضا (خارج از سود و زیان ترم)</span>
          </div>
          <p className="text-[10px] text-indigo-800">
            شارژهای کارت‌به‌کارت و تبدیل XP تا زمان مصرف در شهریه یا فروشگاه،
            بدهی امانی محسوب شده و در سود خالص ترم لحاظ نمی‌شوند.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="rounded-xl bg-white border border-indigo-200 px-3 py-1.5 text-center">
            <div className="text-[10px] text-slate-500 font-bold">
              مانده امانی فعلی
            </div>
            <div className="text-sm font-black text-indigo-950">
              {loading
                ? "..."
                : walletEscrow.current_escrow_liability.toLocaleString("fa-IR")}{" "}
              تومان
            </div>
          </div>
          <div className="text-[10px] text-indigo-900 space-y-0.5 font-bold">
            <div>
              شارژ کارت‌به‌کارت:{" "}
              {walletEscrow.total_topup_inflow.toLocaleString("fa-IR")} | تبدیل
              XP: {walletEscrow.total_xp_converted.toLocaleString("fa-IR")}
            </div>
            <div>
              مصرف در شهریه:{" "}
              {walletEscrow.total_spent_on_tuition.toLocaleString("fa-IR")} |
              مصرف در فروشگاه:{" "}
              {walletEscrow.total_spent_on_shop.toLocaleString("fa-IR")}
            </div>
          </div>
        </div>
      </div>

      {/* تب‌های مدیریت جزئیات مالی */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("hall")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-bold transition ${
            activeTab === "hall"
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>اجاره سالن و تعطیلی‌ها</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("coaches")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-bold transition ${
            activeTab === "coaches"
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          <UserCheck className="h-4 w-4" />
          <span>حق‌الزحمه و غیبت مربیان</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("ledger")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-bold transition ${
            activeTab === "ledger"
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          <Package className="h-4 w-4" />
          <span>تجهیزات، تبلیغات و اسپانسرها</span>
        </button>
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

      {/* تب ۱: اجاره سالن و تعطیلی جلسات */}
      {activeTab === "hall" && (
        <div className="space-y-3">
          {classesFinance.length === 0 ? (
            <div className="rounded-xl bg-slate-50 p-4 text-center text-slate-400">
              کلاسی برای این ترم ثبت نشده است.
            </div>
          ) : (
            classesFinance.map((cls) => {
              const d = classDrafts[cls.id] || cls;
              return (
                <div
                  key={cls.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="rounded-lg bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-black ml-2">
                        {d.class_code}
                      </span>
                      <span className="font-black text-slate-900">
                        {d.title}
                      </span>
                    </div>
                    <div className="text-xs font-black text-rose-800">
                      اجاره محاسبه‌شده:{" "}
                      {d.hall_rent_total.toLocaleString("fa-IR")} تومان (
                      {d.effective_sessions.toLocaleString("fa-IR")} جلسه فعال)
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">
                        نرخ ساعتی سالن (تومان)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={d.hall_hourly_rate}
                        onChange={(e) =>
                          updateClassDraft(
                            cls.id,
                            "hall_hourly_rate",
                            e.target.value
                          )
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">
                        مدت هر جلسه (ساعت)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={d.session_duration_hours}
                        onChange={(e) =>
                          updateClassDraft(
                            cls.id,
                            "session_duration_hours",
                            e.target.value
                          )
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">
                        کل جلسات ترم
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={d.planned_sessions}
                        onChange={(e) =>
                          updateClassDraft(
                            cls.id,
                            "planned_sessions",
                            e.target.value
                          )
                        }
                        className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-rose-700 mb-1">
                        جلسات تعطیل (کسر اجاره)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={d.canceled_sessions}
                        onChange={(e) =>
                          updateClassDraft(
                            cls.id,
                            "canceled_sessions",
                            e.target.value
                          )
                        }
                        className="w-full rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1.5 font-bold text-rose-900"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={savingClassId === cls.id}
                      onClick={() => void handleSaveClassFinance(cls.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-3 py-2 font-bold transition"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>
                        {savingClassId === cls.id ? "ذخیره..." : "ذخیره"}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* تب ۲: حق‌الزحمه و غیبت مربیان */}
      {activeTab === "coaches" && (
        <div className="space-y-3">
          {classesFinance.length === 0 ? (
            <div className="rounded-xl bg-slate-50 p-4 text-center text-slate-400">
              کلاسی برای این ترم ثبت نشده است.
            </div>
          ) : (
            classesFinance.map((cls) => {
              const d = classDrafts[cls.id] || cls;
              return (
                <div
                  key={cls.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="rounded-lg bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-black ml-2">
                        {d.class_code}
                      </span>
                      <span className="font-black text-slate-900">
                        {d.title}
                      </span>
                      <span className="mr-2 text-[11px] text-slate-500">
                        (جلسات برگزارشده کلاس:{" "}
                        {d.effective_sessions.toLocaleString("fa-IR")})
                      </span>
                    </div>
                    <div className="text-xs font-black text-emerald-800">
                      جمع حق‌الزحمه:{" "}
                      {(
                        d.coach_payroll_total + d.assistant_payroll_total
                      ).toLocaleString("fa-IR")}{" "}
                      تومان
                    </div>
                  </div>

                  {/* سرمربی */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end rounded-xl bg-white border border-slate-200 p-2.5">
                    <div>
                      <div className="text-[10px] text-slate-500">سرمربی</div>
                      <div className="font-black text-slate-900 mt-0.5">
                        {d.coach_name}
                      </div>
                      <div className="text-[10px] text-emerald-700 font-bold">
                        {d.coach_paid_sessions.toLocaleString("fa-IR")} جلسه حضور →{" "}
                        {d.coach_payroll_total.toLocaleString("fa-IR")} تومان
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">
                        نرخ هر جلسه (تومان)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={d.coach_session_rate}
                        onChange={(e) =>
                          updateClassDraft(
                            cls.id,
                            "coach_session_rate",
                            e.target.value
                          )
                        }
                        className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-rose-700 mb-1">
                        جلسات غیبت مربی (کسر)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={d.coach_absent_sessions}
                        onChange={(e) =>
                          updateClassDraft(
                            cls.id,
                            "coach_absent_sessions",
                            e.target.value
                          )
                        }
                        className="w-full rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1.5 font-bold text-rose-900"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={savingClassId === cls.id}
                      onClick={() => void handleSaveClassFinance(cls.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-3 py-2 font-bold transition"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>
                        {savingClassId === cls.id ? "ذخیره..." : "ذخیره"}
                      </span>
                    </button>
                  </div>

                  {/* کمک‌مربی در صورت وجود */}
                  {d.assistant_coach_id && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end rounded-xl bg-white border border-slate-200 p-2.5">
                      <div>
                        <div className="text-[10px] text-slate-500">کمک‌مربی</div>
                        <div className="font-black text-slate-900 mt-0.5">
                          {d.assistant_coach_name}
                        </div>
                        <div className="text-[10px] text-emerald-700 font-bold">
                          {d.assistant_paid_sessions.toLocaleString("fa-IR")} جلسه حضور →{" "}
                          {d.assistant_payroll_total.toLocaleString("fa-IR")} تومان
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">
                          نرخ هر جلسه (تومان)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={d.assistant_session_rate}
                          onChange={(e) =>
                            updateClassDraft(
                              cls.id,
                              "assistant_session_rate",
                              e.target.value
                            )
                          }
                          className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 font-bold"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-rose-700 mb-1">
                          جلسات غیبت کمک‌مربی
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={d.assistant_absent_sessions}
                          onChange={(e) =>
                            updateClassDraft(
                              cls.id,
                              "assistant_absent_sessions",
                              e.target.value
                            )
                          }
                          className="w-full rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1.5 font-bold text-rose-900"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={savingClassId === cls.id}
                        onClick={() => void handleSaveClassFinance(cls.id)}
                        className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-3 py-2 font-bold transition"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>ذخیره</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* تب ۳: تجهیزات، تبلیغات، اسپانسرها (با امکان ویرایش و حذف) */}
      {activeTab === "ledger" && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleCreateEntry(e)}
            className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-slate-800">
                ثبت ورودی یا هزینه جدید
              </span>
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
                  - خروجی (تجهیزات / تبلیغات / ...)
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
                placeholder="شرح (مثلاً خرید ۵ عدد توپ مولتن)"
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

            <button
              type="submit"
              disabled={savingEntry}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-4 py-2 font-bold transition"
            >
              <Plus className="h-4 w-4" />
              <span>{savingEntry ? "در حال ثبت..." : "ثبت در تراز ترم"}</span>
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
            {entries.length === 0 ? (
              <div className="p-4 text-center text-slate-400">
                هنوز ردیف تجهیزاتی، تبلیغاتی یا اسپانسری برای این ترم ثبت نشده است.
              </div>
            ) : (
              entries.map((item) => {
                const isEditing = editingEntryId === item.id;
                const editCats =
                  item.entry_type === "income"
                    ? INCOME_CATEGORIES
                    : EXPENSE_CATEGORIES;

                if (isEditing) {
                  return (
                    <div key={item.id} className="p-3 bg-amber-50/60 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value)}
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
                        >
                          {editCats.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          placeholder="1405/10/02"
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-left font-mono"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => void handleSaveEditEntry(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 font-bold"
                        >
                          <Save className="h-3.5 w-3.5" />
                          <span>{savingEdit ? "ذخیره..." : "ذخیره تغییرات"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingEntryId(null)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 px-3 py-1.5 font-bold"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>انصراف</span>
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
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

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-black ml-1 ${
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
                        onClick={() => startEditEntry(item)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700 transition"
                        title="ویرایش ردیف"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteEntry(item.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 transition"
                        title="حذف ردیف"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
