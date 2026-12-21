"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Loader2, Search, Wallet } from "lucide-react";
import { supabase } from "@/lib/supabase";

interface DebtorRow {
  enrollment_id: string;
  athlete_id: string;
  full_name: string;
  phone: string;
  class_code: string;
  tuition_amount: number;
  discount_amount: number;
  paid_amount: number;
  remaining: number;
  payment_status: string;
}

function formatToman(n: number): string {
  return `${Math.round(n).toLocaleString("fa-IR")} تومان`;
}

export default function TuitionDebtorsList() {
  const [rows, setRows] = useState<DebtorRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [search, setSearch] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<"card_to_card" | "cash" | "pos">(
    "card_to_card"
  );
  const [feedback, setFeedback] = useState<{
    text: string;
    type: "ok" | "err";
  } | null>(null);

  const loadDebtors = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const { data: enrollments, error: enrErr } = await supabase
        .from("enrollments")
        .select(
          "id, athlete_id, class_id, tuition_amount, discount_amount, paid_amount, payment_status"
        )
        .eq("enrollment_status", "active");

      if (enrErr) throw new Error(enrErr.message);

      const activeList = (enrollments ?? []) as {
        id: string;
        athlete_id: string;
        class_id: string | null;
        tuition_amount: number | null;
        discount_amount: number | null;
        paid_amount: number | null;
        payment_status: string | null;
      }[];

      const debtorEnrollments = activeList.filter((e) => {
        const net = Math.max(
          0,
          Number(e.tuition_amount || 0) - Number(e.discount_amount || 0)
        );
        const paid = Number(e.paid_amount || 0);
        return net - paid > 0 && e.payment_status !== "paid";
      });

      if (debtorEnrollments.length === 0) {
        setRows([]);
        setLoading(false);
        return;
      }

      const athleteIds = Array.from(
        new Set(debtorEnrollments.map((e) => e.athlete_id))
      ).filter(Boolean);
      const classIds = Array.from(
        new Set(debtorEnrollments.map((e) => e.class_id).filter(Boolean))
      ) as string[];

      const [profRes, clsRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, phone")
          .in("id", athleteIds),
        classIds.length > 0
          ? supabase
              .from("classes")
              .select("id, class_code")
              .in("id", classIds)
          : Promise.resolve({ data: [], error: null }),
      ]);

      const profMap = new Map(
        ((profRes.data ?? []) as { id: string; full_name: string; phone: string }[]).map(
          (p) => [p.id, p]
        )
      );
      const clsMap = new Map(
        ((clsRes.data ?? []) as { id: string; class_code: string }[]).map((c) => [
          c.id,
          c.class_code,
        ])
      );

      const mapped: DebtorRow[] = debtorEnrollments
        .map((e) => {
          const prof = profMap.get(e.athlete_id);
          const tuition = Number(e.tuition_amount || 0);
          const discount = Number(e.discount_amount || 0);
          const paid = Number(e.paid_amount || 0);
          const remaining = Math.max(0, tuition - discount - paid);

          return {
            enrollment_id: e.id,
            athlete_id: e.athlete_id,
            full_name: prof?.full_name || "ورزشکار",
            phone: prof?.phone || "—",
            class_code: (e.class_id && clsMap.get(e.class_id)) || "—",
            tuition_amount: tuition,
            discount_amount: discount,
            paid_amount: paid,
            remaining,
            payment_status: e.payment_status || "unpaid",
          };
        })
        .sort((a, b) => b.remaining - a.remaining);

      setRows(mapped);
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در دریافت لیست بدهکاران.",
        type: "err",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDebtors();
  }, [loadDebtors]);

  async function handleMarkSettled(row: DebtorRow) {
    const ok = window.confirm(
      `آیا تسویه کامل شهریه «${row.full_name}» به مبلغ باقیمانده ${formatToman(
        row.remaining
      )} ثبت شود؟`
    );
    if (!ok) return;

    setBusyId(row.enrollment_id);
    setFeedback(null);
    try {
      const netTuition = Math.max(0, row.tuition_amount - row.discount_amount);

      const { error: updErr } = await supabase
        .from("enrollments")
        .update({
          paid_amount: netTuition,
          payment_status: "paid",
        })
        .eq("id", row.enrollment_id);

      if (updErr) throw new Error(updErr.message);

      // ثبت خودکار رسید تأییدشده در tuition_payments برای همگام‌سازی لیست رسیدها
      if (row.remaining > 0) {
        const { error: payErr } = await supabase.from("tuition_payments").insert({
          athlete_id: row.athlete_id,
          amount: row.remaining,
          payment_method: paymentMethod,
          status: "verified",
        });

        if (payErr) {
          throw new Error(
            `ثبت‌نام تسویه شد اما ثبت رسید در tuition_payments خطا داد: ${payErr.message}`
          );
        }
      }

      setRows((prev) => prev.filter((item) => item.enrollment_id !== row.enrollment_id));
      setFeedback({
        text: `تسویه کامل «${row.full_name}» و رسید تأییدشده با موفقیت ثبت شد.`,
        type: "ok",
      });
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در ثبت تسویه کامل.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.full_name.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.class_code.toLowerCase().includes(q)
    );
  }, [rows, search]);

  const totalRemaining = useMemo(
    () => filtered.reduce((sum, r) => sum + r.remaining, 0),
    [filtered]
  );

  return (
    <div
      dir="rtl"
      className="space-y-4 rounded-2xl bg-white border border-slate-200 p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Wallet className="h-5 w-5 text-rose-800" />
          <div>
            <h2 className="text-base font-black text-slate-900">
              لیست بدهکاران شهریه ({filtered.length.toLocaleString("fa-IR")} نفر)
            </h2>
            <p className="text-xs text-slate-500">
              مجموع مطالبات باقیمانده:{" "}
              <strong className="text-rose-800">{formatToman(totalRemaining)}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={paymentMethod}
            onChange={(e) =>
              setPaymentMethod(e.target.value as "card_to_card" | "cash" | "pos")
            }
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold"
            title="روش پرداخت پیش‌فرض برای تسویه دستی"
          >
            <option value="card_to_card">روش ثبت: کارت‌به‌کارت</option>
            <option value="cash">روش ثبت: نقدی</option>
            <option value="pos">روش ثبت: کارت‌خوان (POS)</option>
          </select>

          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجوی نام، موبایل یا کد کلاس..."
              className="rounded-xl border border-slate-300 pr-8 pl-3 py-1.5 text-xs w-56"
            />
          </div>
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
          <span>در حال بارگذاری لیست بدهکاران...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-center text-xs font-bold text-emerald-800">
          بدهکار فعالی در این لیست وجود ندارد.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="p-3">ورزشکار</th>
                <th className="p-3">کد کلاس</th>
                <th className="p-3">شهریه خالص</th>
                <th className="p-3">پرداخت‌شده</th>
                <th className="p-3">باقیمانده</th>
                <th className="p-3 text-center">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row) => (
                <tr key={row.enrollment_id} className="hover:bg-slate-50">
                  <td className="p-3">
                    <div className="font-black text-slate-900">{row.full_name}</div>
                    <div className="font-mono text-[11px] text-slate-400" dir="ltr">
                      {row.phone}
                    </div>
                  </td>
                  <td className="p-3 font-bold">کد {row.class_code}</td>
                  <td className="p-3">
                    {formatToman(Math.max(0, row.tuition_amount - row.discount_amount))}
                  </td>
                  <td className="p-3 text-emerald-700 font-bold">
                    {formatToman(row.paid_amount)}
                  </td>
                  <td className="p-3 text-rose-800 font-black">
                    {formatToman(row.remaining)}
                  </td>
                  <td className="p-3 text-center">
                    <button
                      type="button"
                      disabled={busyId === row.enrollment_id}
                      onClick={() => handleMarkSettled(row)}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 text-xs font-black transition disabled:opacity-50"
                    >
                      {busyId === row.enrollment_id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      <span>ثبت تسویه کامل</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
