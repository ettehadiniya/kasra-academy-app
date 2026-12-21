"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Wallet,
  Calculator,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  Trash2,
} from "lucide-react";

interface CoachPayrollPanelProps {
  actorProfileId: string;
  role: "admin" | "manager" | "coach" | "instructor";
}

interface TermOption {
  id: string;
  title: string;
  status: string;
}

interface CoachSummaryRow {
  coach_id: string;
  full_name: string;
  role: string;
  coaching_grade: string | null;
  base_salary_per_session: number;
  monthly_fixed_allowance: number;
  primary_sessions: number;
  assistant_sessions: number;
  primary_class_codes: string[];
}

interface PayrollRow {
  id: string;
  coach_id: string;
  term_id: string | null;
  period_label: string;
  sessions_held: number;
  rate_per_session: number;
  bonus_amount: number;
  deduction_amount: number;
  total_payable: number | null;
  payment_status: "pending" | "paid" | "on_hold";
  paid_at: string | null;
  tracking_code: string | null;
  note: string | null;
  created_at: string;
}

const STATUS_META: Record<
  PayrollRow["payment_status"],
  { label: string; cls: string }
> = {
  pending: {
    label: "در انتظار پرداخت",
    cls: "bg-amber-100 text-amber-900 border-amber-200",
  },
  paid: {
    label: "پرداخت‌شده",
    cls: "bg-emerald-100 text-emerald-900 border-emerald-200",
  },
  on_hold: {
    label: "معلق / بررسی",
    cls: "bg-slate-200 text-slate-700 border-slate-300",
  },
};

function toEnglishInt(val: string): number {
  const cleaned = val
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/\D/g, "");
  return cleaned ? Number(cleaned) : 0;
}

export default function CoachPayrollPanel({
  actorProfileId,
  role,
}: CoachPayrollPanelProps) {
  const isAdmin = role === "admin" || role === "manager";
  const [terms, setTerms] = useState<TermOption[]>([]);
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [coaches, setCoaches] = useState<CoachSummaryRow[]>([]);
  const [payrolls, setPayrolls] = useState<PayrollRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // ویرایش نرخ هر مربی
  const [rateDrafts, setRateDrafts] = useState<
    Record<string, { rate: string; allowance: string }>
  >({});

  // فرم صدور فیش حق‌الزحمه
  const [formCoachId, setFormCoachId] = useState("");
  const [formPeriodLabel, setFormPeriodLabel] = useState("");
  const [formSessions, setFormSessions] = useState("0");
  const [formRate, setFormRate] = useState("0");
  const [formBonus, setFormBonus] = useState("0");
  const [formDeduction, setFormDeduction] = useState("0");
  const [formStatus, setFormStatus] =
    useState<PayrollRow["payment_status"]>("pending");
  const [formTracking, setFormTracking] = useState("");
  const [formNote, setFormNote] = useState("");

  const loadData = useCallback(
    async (termOverride?: string) => {
      if (!actorProfileId) return;
      setLoading(true);
      try {
        const qs = new URLSearchParams({ actorProfileId });
        const termToUse = termOverride ?? selectedTermId;
        if (termToUse) qs.set("term_id", termToUse);

        const res = await fetch(`/api/coach-payroll?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || `خطا در دریافت اطلاعات (کد ${res.status})`);
        }

        const loadedTerms = (data.terms ?? []) as TermOption[];
        const loadedCoaches = (data.coaches ?? []) as CoachSummaryRow[];
        setTerms(loadedTerms);
        setSelectedTermId(data.selectedTermId || "");
        setCoaches(loadedCoaches);
        setPayrolls((data.payrolls ?? []) as PayrollRow[]);

        const drafts: Record<string, { rate: string; allowance: string }> = {};
        for (const c of loadedCoaches) {
          drafts[c.coach_id] = {
            rate: String(c.base_salary_per_session),
            allowance: String(c.monthly_fixed_allowance),
          };
        }
        setRateDrafts(drafts);

        const activeTermTitle =
          loadedTerms.find((t) => t.id === data.selectedTermId)?.title ||
          "دوره جاری";
        setFormPeriodLabel((prev) => prev || activeTermTitle);
        setFormCoachId((prev) => prev || loadedCoaches[0]?.coach_id || "");
      } catch (err: unknown) {
        setMsg({
          type: "err",
          text:
            err instanceof Error
              ? err.message
              : "خطا در بارگذاری بخش حق‌الزحمه.",
        });
      } finally {
        setLoading(false);
      }
    },
    [actorProfileId, selectedTermId]
  );

  useEffect(() => {
    void loadData("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actorProfileId]);

  const coachNameMap = useMemo(
    () => new Map(coaches.map((c) => [c.coach_id, c.full_name])),
    [coaches]
  );

  const previewTotal =
    toEnglishInt(formSessions) * toEnglishInt(formRate) +
    toEnglishInt(formBonus) -
    toEnglishInt(formDeduction);

  function fillFormFromCoach(coach: CoachSummaryRow) {
    const activeTermTitle =
      terms.find((t) => t.id === selectedTermId)?.title || "دوره جاری";
    setFormCoachId(coach.coach_id);
    setFormPeriodLabel(activeTermTitle);
    setFormSessions(String(coach.primary_sessions));
    setFormRate(String(coach.base_salary_per_session));
    setFormBonus(String(coach.monthly_fixed_allowance));
    setFormDeduction("0");
    setFormStatus("pending");
    setFormTracking("");
    setFormNote(
      coach.assistant_sessions > 0
        ? `جلسات کمک‌مربی ثبت‌شده: ${coach.assistant_sessions}`
        : ""
    );
  }

  async function handleSaveRate(coachId: string) {
    const draft = rateDrafts[coachId];
    if (!draft) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/coach-payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "update_rate",
          coach_id: coachId,
          base_salary_per_session: toEnglishInt(draft.rate),
          monthly_fixed_allowance: toEnglishInt(draft.allowance),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ذخیره نرخ مربی.");
      setMsg({ type: "ok", text: "نرخ هر جلسه مربی ذخیره شد." });
      await loadData(selectedTermId);
    } catch (err: unknown) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در ذخیره نرخ.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePayroll(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/coach-payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "save_payroll",
          coach_id: formCoachId,
          term_id: selectedTermId || null,
          period_label: formPeriodLabel.trim(),
          sessions_held: toEnglishInt(formSessions),
          rate_per_session: toEnglishInt(formRate),
          bonus_amount: toEnglishInt(formBonus),
          deduction_amount: toEnglishInt(formDeduction),
          payment_status: formStatus,
          tracking_code: formTracking.trim() || null,
          note: formNote.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ثبت فیش حق‌الزحمه.");
      setMsg({ type: "ok", text: "فیش حق‌الزحمه مربی با موفقیت ثبت شد." });
      setFormTracking("");
      setFormNote("");
      await loadData(selectedTermId);
    } catch (err: unknown) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در ثبت فیش.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(
    id: string,
    nextStatus: PayrollRow["payment_status"]
  ) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/coach-payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "update_status",
          id,
          payment_status: nextStatus,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در تغییر وضعیت فیش.");
      setPayrolls((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                payment_status: nextStatus,
                paid_at: nextStatus === "paid" ? new Date().toISOString() : null,
              }
            : p
        )
      );
      setMsg({ type: "ok", text: "وضعیت پرداخت فیش به‌روزرسانی شد." });
    } catch (err: unknown) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در تغییر وضعیت.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePayroll(id: string) {
    if (!window.confirm("آیا از حذف این فیش حق‌الزحمه مطمئن هستید؟")) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/coach-payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "delete_payroll",
          id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در حذف فیش.");
      setPayrolls((prev) => prev.filter((p) => p.id !== id));
      setMsg({ type: "ok", text: "فیش حذف شد." });
    } catch (err: unknown) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در حذف فیش.",
      });
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-5 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>در حال بارگذاری سیستم حق‌الزحمه...</span>
      </div>
    );
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Wallet className="h-5 w-5 text-rose-800 shrink-0" />
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900">
              {isAdmin
                ? "محاسبه و مدیریت حق‌الزحمه مربیان (بر اساس جلسات)"
                : "جلسات برگزارشده و فیش‌های حق‌الزحمه من"}
            </h3>
            <p className="text-[11px] text-slate-500">
              شمارش خودکار از اجتماع جلسات متمایز حضوروغیاب و گزارش جلسه
            </p>
          </div>
        </div>

        {terms.length > 0 && (
          <select
            value={selectedTermId}
            onChange={(e) => void loadData(e.target.value)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-900"
          >
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs font-bold ${
            msg.type === "ok"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200"
              : "bg-rose-50 text-rose-900 border-rose-200"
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

      {/* خلاصه مربیان و نرخ جلسه */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {coaches.map((c) => {
          const draft = rateDrafts[c.coach_id] ?? {
            rate: String(c.base_salary_per_session),
            allowance: String(c.monthly_fixed_allowance),
          };
          const estimated =
            c.primary_sessions * c.base_salary_per_session +
            c.monthly_fixed_allowance;

          return (
            <div
              key={c.coach_id}
              className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs sm:text-sm font-black text-slate-900">
                    {c.full_name}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    کلاس‌های سرمربی:{" "}
                    {c.primary_class_codes.length > 0
                      ? c.primary_class_codes.join("، ")
                      : "—"}
                  </div>
                </div>

                <div className="text-left shrink-0">
                  <div className="rounded-lg bg-slate-900 text-amber-300 px-2.5 py-1 text-[11px] font-black">
                    {c.primary_sessions.toLocaleString("fa-IR")} جلسه
                  </div>
                  {c.assistant_sessions > 0 && (
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      +{c.assistant_sessions.toLocaleString("fa-IR")} کمک‌مربی
                    </div>
                  )}
                </div>
              </div>

              {isAdmin ? (
                <div className="space-y-2 pt-1 border-t border-slate-200/70">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[10px] font-bold text-slate-600 space-y-1">
                      <span>نرخ هر جلسه (تومان)</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={draft.rate}
                        onChange={(e) =>
                          setRateDrafts((prev) => ({
                            ...prev,
                            [c.coach_id]: { ...draft, rate: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                    </label>
                    <label className="text-[10px] font-bold text-slate-600 space-y-1">
                      <span>مبلغ ثابت / کمک‌هزینه</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={draft.allowance}
                        onChange={(e) =>
                          setRateDrafts((prev) => ({
                            ...prev,
                            [c.coach_id]: {
                              ...draft,
                              allowance: e.target.value,
                            },
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSaveRate(c.coach_id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 text-[11px] font-bold disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>ذخیره نرخ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fillFormFromCoach(c)}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-900 hover:bg-rose-800 text-white px-3 py-1.5 text-[11px] font-bold"
                    >
                      <Calculator className="h-3.5 w-3.5" />
                      <span>آماده‌سازی فیش</span>
                    </button>
                    <span className="text-[11px] font-bold text-emerald-800 mr-auto">
                      برآورد: {estimated.toLocaleString("fa-IR")} ت
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-[11px]">
                  <span className="text-slate-600">
                    نرخ هر جلسه:{" "}
                    <strong className="text-slate-900">
                      {c.base_salary_per_session.toLocaleString("fa-IR")} تومان
                    </strong>
                  </span>
                  <span className="text-emerald-800 font-black">
                    برآورد این ترم: {estimated.toLocaleString("fa-IR")} تومان
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* فرم صدور فیش حق‌الزحمه فقط برای مدیر */}
      {isAdmin && coaches.length > 0 && (
        <form
          onSubmit={handleCreatePayroll}
          className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-black text-slate-900">
              صدور فیش جدید حق‌الزحمه
            </h4>
            <span className="rounded-lg bg-emerald-100 text-emerald-900 px-2.5 py-1 text-xs font-black">
              جمع قابل پرداخت: {previewTotal.toLocaleString("fa-IR")} تومان
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <select
              value={formCoachId}
              onChange={(e) => setFormCoachId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
            >
              {coaches.map((c) => (
                <option key={c.coach_id} value={c.coach_id}>
                  {c.full_name}
                </option>
              ))}
            </select>

            <input
              type="text"
              required
              placeholder="عنوان دوره (مثلاً دی ۱۴۰۵)"
              value={formPeriodLabel}
              onChange={(e) => setFormPeriodLabel(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
            />

            <input
              type="text"
              inputMode="numeric"
              placeholder="تعداد جلسات"
              value={formSessions}
              onChange={(e) => setFormSessions(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
            />

            <input
              type="text"
              inputMode="numeric"
              placeholder="نرخ هر جلسه"
              value={formRate}
              onChange={(e) => setFormRate(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
            />

            <input
              type="text"
              inputMode="numeric"
              placeholder="پاداش / ثابت"
              value={formBonus}
              onChange={(e) => setFormBonus(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />

            <input
              type="text"
              inputMode="numeric"
              placeholder="کسورات"
              value={formDeduction}
              onChange={(e) => setFormDeduction(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <select
              value={formStatus}
              onChange={(e) =>
                setFormStatus(e.target.value as PayrollRow["payment_status"])
              }
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
            >
              <option value="pending">در انتظار پرداخت</option>
              <option value="paid">پرداخت‌شده</option>
              <option value="on_hold">معلق / بررسی</option>
            </select>

            <input
              type="text"
              placeholder="کد پیگیری (اختیاری)"
              value={formTracking}
              onChange={(e) => setFormTracking(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />

            <input
              type="text"
              placeholder="توضیحات فیش (اختیاری)"
              value={formNote}
              onChange={(e) => setFormNote(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />

            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-rose-900 hover:bg-rose-800 text-white py-2 text-xs font-black transition disabled:opacity-50"
            >
              ثبت فیش حق‌الزحمه
            </button>
          </div>
        </form>
      )}

      {/* جدول تاریخچه فیش‌ها */}
      <div className="space-y-2">
        <h4 className="text-xs font-black text-slate-800">
          فیش‌های ثبت‌شده ({payrolls.length.toLocaleString("fa-IR")})
        </h4>
        {payrolls.length === 0 ? (
          <p className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-center text-xs text-slate-500">
            هنوز فیش حق‌الزحمه‌ای ثبت نشده است.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  {isAdmin && <th className="p-2.5">مربی</th>}
                  <th className="p-2.5">دوره</th>
                  <th className="p-2.5">جلسات</th>
                  <th className="p-2.5">نرخ</th>
                  <th className="p-2.5">جمع کل</th>
                  <th className="p-2.5">وضعیت</th>
                  {isAdmin && <th className="p-2.5 text-center">حذف</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payrolls.map((p) => {
                  const total =
                    p.total_payable ??
                    p.sessions_held * p.rate_per_session +
                      p.bonus_amount -
                      p.deduction_amount;
                  const meta = STATUS_META[p.payment_status];

                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      {isAdmin && (
                        <td className="p-2.5 font-bold text-slate-900">
                          {coachNameMap.get(p.coach_id) || "مربی"}
                        </td>
                      )}
                      <td className="p-2.5">
                        <div className="font-bold">{p.period_label}</div>
                        {p.note && (
                          <div className="text-[10px] text-slate-500">
                            {p.note}
                          </div>
                        )}
                      </td>
                      <td className="p-2.5">
                        {p.sessions_held.toLocaleString("fa-IR")}
                      </td>
                      <td className="p-2.5">
                        {p.rate_per_session.toLocaleString("fa-IR")}
                      </td>
                      <td className="p-2.5 font-black text-emerald-800">
                        {Number(total).toLocaleString("fa-IR")} ت
                      </td>
                      <td className="p-2.5">
                        {isAdmin ? (
                          <select
                            value={p.payment_status}
                            disabled={busy}
                            onChange={(e) =>
                              handleStatusChange(
                                p.id,
                                e.target.value as PayrollRow["payment_status"]
                              )
                            }
                            className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${meta.cls}`}
                          >
                            <option value="pending">در انتظار پرداخت</option>
                            <option value="paid">پرداخت‌شده</option>
                            <option value="on_hold">معلق / بررسی</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-block rounded-lg border px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}
                          >
                            {meta.label}
                          </span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="p-2.5 text-center">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeletePayroll(p.id)}
                            className="rounded-lg bg-rose-50 hover:bg-rose-100 p-1.5 text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
