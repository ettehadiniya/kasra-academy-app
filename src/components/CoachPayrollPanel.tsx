"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Calculator, Loader2, Save, Printer, CheckCircle2 } from "lucide-react";

const FALLBACK_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface ClassBreakdown {
  class_code: string;
  title: string;
  role: "primary" | "assistant";
  sessions: number;
}

interface PayrollRow {
  coach_id: string;
  full_name: string;
  phone: string;
  base_salary_per_session: number;
  assistant_rate_per_session: number;
  monthly_fixed_allowance: number;
  primary_sessions: number;
  assistant_sessions: number;
  primary_pay: number;
  assistant_pay: number;
  total_pay: number;
  class_breakdown: ClassBreakdown[];
}

interface CoachCommissionSummary {
  earnedTotal: number;
  paidTotal: number;
  items: Array<{
    id: string;
    referred_name: string;
    base_tuition_amount: number;
    reward_type: string;
    reward_value: number;
    commission_amount: number;
    status: string;
    created_at: string;
  }>;
}

interface RateDraft {
  base: string;
  fixed: string;
  bonus: string;
}

function formatToman(n: number): string {
  return `${Math.round(n).toLocaleString("fa-IR")} تومان`;
}

export default function CoachPayrollPanel({
  actorProfileId: propActorId,
  role: propRole,
}: {
  actorProfileId?: string;
  role?: string;
} = {}) {
  const [termId, setTermId] = useState<string>(FALLBACK_TERM_ID);
  const [assistantRatio, setAssistantRatio] = useState<number>(1);
  const [rows, setRows] = useState<PayrollRow[]>([]);
  const [commissionsByCoach, setCommissionsByCoach] = useState<
    Record<string, CoachCommissionSummary>
  >({});
  const [drafts, setDrafts] = useState<Record<string, RateDraft>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [settlingCoachId, setSettlingCoachId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    text: string;
    type: "ok" | "err";
  } | null>(null);

  const { actorProfileId, isAdmin } = useMemo(() => {
    if (propActorId && UUID_REGEX.test(propActorId)) {
      const r = String(propRole || "").toLowerCase();
      return {
        actorProfileId: propActorId,
        isAdmin: r === "admin" || r === "manager",
      };
    }
    if (typeof window === "undefined") {
      return { actorProfileId: "", isAdmin: false };
    }
    try {
      const raw = localStorage.getItem("kasra_user");
      const parsed = raw ? JSON.parse(raw) : null;
      const id =
        typeof parsed?.id === "string" && UUID_REGEX.test(parsed.id)
          ? parsed.id
          : "";
      const role = String(parsed?.role || "").toLowerCase();
      return {
        actorProfileId: id,
        isAdmin: role === "admin" || role === "manager",
      };
    } catch {
      return { actorProfileId: "", isAdmin: false };
    }
  }, [propActorId, propRole]);

  const loadPayroll = useCallback(async () => {
    if (!actorProfileId) {
      setLoading(false);
      setFeedback({
        text: "شناسه کاربری یافت نشد. لطفاً مجدداً وارد شوید.",
        type: "err",
      });
      return;
    }

    setLoading(true);
    setFeedback(null);
    try {
      const qs = new URLSearchParams({
        actorProfileId,
        term_id: termId,
        assistantRatio: String(assistantRatio),
      });
      const [payRes, commRes] = await Promise.all([
        fetch(`/api/coach-payroll?${qs.toString()}`, { cache: "no-store" }),
        fetch("/api/referrals?action=coach_commissions", { cache: "no-store" }),
      ]);

      const data = await payRes.json().catch(() => ({}));
      if (!payRes.ok) {
        throw new Error(data?.error || "خطا در دریافت گزارش حق‌الزحمه");
      }

      if (commRes.ok) {
        const commJson = await commRes.json().catch(() => ({}));
        setCommissionsByCoach(commJson?.byCoach || {});
      }

      if (data.term_id) setTermId(String(data.term_id));
      const fetchedRows = (data.rows ?? []) as PayrollRow[];
      setRows(fetchedRows);

      const nextDrafts: Record<string, RateDraft> = {};
      for (const r of fetchedRows) {
        nextDrafts[r.coach_id] = {
          base: String(r.base_salary_per_session || 0),
          fixed: String(r.monthly_fixed_allowance || 0),
          bonus: "0",
        };
      }
      setDrafts(nextDrafts);
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در بارگذاری حق‌الزحمه.",
        type: "err",
      });
    } finally {
      setLoading(false);
    }
  }, [actorProfileId, termId, assistantRatio]);

  useEffect(() => {
    void loadPayroll();
  }, [loadPayroll]);

  async function saveRates(coachId: string) {
    if (!actorProfileId || !isAdmin) return;
    const d = drafts[coachId];
    if (!d) return;

    setSavingId(coachId);
    setFeedback(null);
    try {
      const res = await fetch("/api/coach-payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          coach_id: coachId,
          base_salary_per_session: Math.max(0, Number(d.base) || 0),
          monthly_fixed_allowance: Math.max(0, Number(d.fixed) || 0),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ذخیره نرخ مربی.");

      setFeedback({ text: "نرخ حق‌الزحمه مربی با موفقیت ذخیره شد.", type: "ok" });
      await loadPayroll();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در ذخیره نرخ مربی.",
        type: "err",
      });
    } finally {
      setSavingId(null);
    }
  }

  async function settleCoachCommissions(coachId: string) {
    if (!actorProfileId || !isAdmin) return;
    setSettlingCoachId(coachId);
    setFeedback(null);
    try {
      const res = await fetch("/api/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "settle_coach_all",
          actorProfileId,
          coachId,
        }),
      });
      if (!res.ok) throw new Error("خطا در تسویه پورسانت مربی");
      setFeedback({
        text: "پورسانت جذب مربی با موفقیت به عنوان تسویه‌شده ثبت شد.",
        type: "ok",
      });
      await loadPayroll();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در تسویه پورسانت.",
        type: "err",
      });
    } finally {
      setSettlingCoachId(null);
    }
  }

  const computedRows = useMemo(() => {
    return rows.map((r) => {
      const d = drafts[r.coach_id];
      const baseRate = d
        ? Math.max(0, Number(d.base) || 0)
        : r.base_salary_per_session;
      const fixed = d
        ? Math.max(0, Number(d.fixed) || 0)
        : r.monthly_fixed_allowance;
      const bonus = d ? Number(d.bonus) || 0 : 0;

      const comm = commissionsByCoach[r.coach_id] || {
        earnedTotal: 0,
        paidTotal: 0,
        items: [],
      };

      const primaryPay = r.primary_sessions * baseRate;
      const assistantRate = Math.round(baseRate * assistantRatio);
      const assistantPay = r.assistant_sessions * assistantRate;
      const netTotal =
        primaryPay + assistantPay + fixed + bonus + comm.earnedTotal;

      return {
        ...r,
        liveBaseRate: baseRate,
        liveAssistantRate: assistantRate,
        liveFixed: fixed,
        liveBonus: bonus,
        livePrimaryPay: primaryPay,
        liveAssistantPay: assistantPay,
        referralCommission: comm,
        liveNetTotal: netTotal,
      };
    });
  }, [rows, drafts, assistantRatio, commissionsByCoach]);

  const grandTotal = useMemo(
    () => computedRows.reduce((sum, r) => sum + r.liveNetTotal, 0),
    [computedRows]
  );

  return (
    <div
      dir="rtl"
      className="space-y-4 rounded-2xl bg-white border border-slate-200 p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-rose-800" />
          <div>
            <h2 className="text-base font-black text-slate-900">
              {isAdmin
                ? "محاسبه دقیق حق‌الزحمه و پورسانت جذب مربیان"
                : "گزارش جلسات، پورسانت جذب و حق‌الزحمه من"}
            </h2>
            <p className="text-[11px] text-slate-500">
              بر اساس جلسات یکتای حضورغیاب + پورسانت اتوماتیک معرفی اعضای جدید
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {isAdmin && (
            <label className="flex items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700">
              <span>ضریب کمک‌مربی:</span>
              <select
                value={assistantRatio}
                onChange={(e) => setAssistantRatio(Number(e.target.value))}
                className="bg-transparent font-black text-rose-900 focus:outline-none"
              >
                <option value={0.4}>۴۰٪</option>
                <option value={0.5}>۵۰٪</option>
                <option value={0.6}>۶۰٪</option>
                <option value={0.75}>۷۵٪</option>
                <option value={1}>۱۰۰٪</option>
              </select>
            </label>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-bold transition"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>چاپ فیش</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border p-3 text-xs font-bold ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs font-bold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال محاسبه جلسات و پورسانت‌ها...</span>
        </div>
      ) : computedRows.length === 0 ? (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs font-bold text-amber-900">
          اطلاعات جلسات یا نرخ حق‌الزحمه‌ای برای نمایش یافت نشد.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="p-3">مربی و کلاس‌ها</th>
                <th className="p-3">جلسات سرمربی</th>
                <th className="p-3">جلسات کمک‌مربی</th>
                <th className="p-3">پورسانت جذب عضو</th>
                <th className="p-3">نرخ هر جلسه</th>
                <th className="p-3">کمک‌هزینه ثابت</th>
                {isAdmin && <th className="p-3">پاداش / کسورات</th>}
                <th className="p-3">جمع قابل پرداخت</th>
                {isAdmin && <th className="p-3 print:hidden">عملیات</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {computedRows.map((r) => {
                const d = drafts[r.coach_id] || {
                  base: "0",
                  fixed: "0",
                  bonus: "0",
                };
                const earnedItems = r.referralCommission.items.filter(
                  (x) => x.status === "earned"
                );
                return (
                  <tr key={r.coach_id} className="hover:bg-slate-50/70">
                    <td className="p-3">
                      <div className="font-black text-slate-900">
                        {r.full_name}
                      </div>
                      {r.class_breakdown.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {r.class_breakdown.map((cb, idx) => (
                            <span
                              key={idx}
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                cb.role === "primary"
                                  ? "bg-slate-200 text-slate-800"
                                  : "bg-sky-100 text-sky-800"
                              }`}
                            >
                              کد {cb.class_code} ({cb.sessions} جلسه)
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="p-3">
                      <div className="font-black text-slate-900">
                        {r.primary_sessions.toLocaleString("fa-IR")} جلسه
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {formatToman(r.livePrimaryPay)}
                      </div>
                    </td>

                    <td className="p-3">
                      <div className="font-black text-sky-900">
                        {r.assistant_sessions.toLocaleString("fa-IR")} جلسه
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {formatToman(r.liveAssistantPay)}
                      </div>
                    </td>

                    <td className="p-3">
                      <div className="font-black text-amber-800">
                        {formatToman(r.referralCommission.earnedTotal)}
                      </div>
                      {earnedItems.length > 0 ? (
                        <div className="mt-1 space-y-0.5">
                          {earnedItems.map((it) => (
                            <div
                              key={it.id}
                              className="text-[10px] text-slate-600"
                            >
                              • جذب {it.referred_name} (
                              {formatToman(it.commission_amount)})
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[10px] text-slate-400">
                          بدون پورسانت تسویه‌نشده
                        </div>
                      )}
                    </td>

                    <td className="p-3">
                      {isAdmin ? (
                        <input
                          type="number"
                          min={0}
                          step={10000}
                          value={d.base}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [r.coach_id]: { ...d, base: e.target.value },
                            }))
                          }
                          className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
                        />
                      ) : (
                        <span className="font-bold text-slate-800">
                          {formatToman(r.liveBaseRate)}
                        </span>
                      )}
                    </td>

                    <td className="p-3">
                      {isAdmin ? (
                        <input
                          type="number"
                          min={0}
                          step={50000}
                          value={d.fixed}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [r.coach_id]: { ...d, fixed: e.target.value },
                            }))
                          }
                          className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
                        />
                      ) : (
                        <span className="font-bold text-slate-800">
                          {formatToman(r.liveFixed)}
                        </span>
                      )}
                    </td>

                    {isAdmin && (
                      <td className="p-3">
                        <input
                          type="number"
                          step={50000}
                          value={d.bonus}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [r.coach_id]: { ...d, bonus: e.target.value },
                            }))
                          }
                          className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold"
                          title="عدد منفی برای کسورات"
                        />
                      </td>
                    )}

                    <td className="p-3 font-black text-emerald-800 whitespace-nowrap">
                      {formatToman(r.liveNetTotal)}
                    </td>

                    {isAdmin && (
                      <td className="p-3 print:hidden space-y-1">
                        <button
                          type="button"
                          disabled={savingId === r.coach_id}
                          onClick={() => void saveRates(r.coach_id)}
                          className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-rose-900 hover:bg-rose-800 text-white px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-50"
                        >
                          {savingId === r.coach_id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Save className="h-3.5 w-3.5" />
                          )}
                          <span>ذخیره</span>
                        </button>
                        {r.referralCommission.earnedTotal > 0 && (
                          <button
                            type="button"
                            disabled={settlingCoachId === r.coach_id}
                            onClick={() =>
                              void settleCoachCommissions(r.coach_id)
                            }
                            className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-[10px] font-bold transition disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>تسویه پورسانت</span>
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
            {isAdmin && (
              <tfoot className="bg-slate-900 text-white">
                <tr>
                  <td colSpan={7} className="p-3 font-black text-left">
                    جمع کل حق‌الزحمه و پورسانت مربیان در این ترم:
                  </td>
                  <td
                    colSpan={2}
                    className="p-3 font-black text-amber-300 text-sm"
                  >
                    {formatToman(grandTotal)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </div>
  );
}
