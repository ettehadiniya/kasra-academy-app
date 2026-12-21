"use client";

import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { normalizeIranPhoneForSms } from "@/lib/media";
import TuitionReminderButtons from "@/components/TuitionReminderButtons";
import {
  Wallet,
  AlertCircle,
  CheckCircle2,
  Search,
  PhoneCall,
  RefreshCw,
} from "lucide-react";

interface DebtorEnrollmentRow {
  id: string;
  athlete_id: string;
  class_id: string;
  tuition_amount: number | null;
  discount_amount: number | null;
  paid_amount: number | null;
  payment_status: string | null;
  enrollment_status: string | null;
  profiles?:
    | {
        id: string;
        full_name: string | null;
        phone: string | null;
        parent_id: string | null;
      }
    | Array<{
        id: string;
        full_name: string | null;
        phone: string | null;
        parent_id: string | null;
      }>
    | null;
  classes?:
    | { class_code: string | null; title: string | null }
    | Array<{ class_code: string | null; title: string | null }>
    | null;
}

function isRealPhone(phone?: string | null): boolean {
  return normalizeIranPhoneForSms(phone).length >= 10;
}

export default function TuitionDebtorsList() {
  const [rows, setRows] = useState<DebtorEnrollmentRow[]>([]);
  const [parentPhones, setParentPhones] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function loadDebtors() {
    setLoading(true);
    try {
      const [enrRes, parRes] = await Promise.all([
        supabase
          .from("enrollments")
          .select(
            "id, athlete_id, class_id, tuition_amount, discount_amount, paid_amount, payment_status, enrollment_status, profiles:athlete_id(id, full_name, phone, parent_id), classes:class_id(class_code, title)"
          )
          .in("enrollment_status", ["active", "pending_approval"])
          .order("enrolled_at", { ascending: false }),
        supabase
          .from("profiles")
          .select("id, phone")
          .eq("role", "parent")
          .eq("is_active", true),
      ]);

      const pPhoneMap: Record<string, string> = {};
      if (!parRes.error && parRes.data) {
        for (const p of parRes.data as { id: string; phone: string | null }[]) {
          const clean = normalizeIranPhoneForSms(p.phone);
          if (clean.length >= 10) {
            pPhoneMap[p.id] = clean;
          }
        }
      }
      setParentPhones(pPhoneMap);

      if (!enrRes.error && enrRes.data) {
        setRows(enrRes.data as DebtorEnrollmentRow[]);
      } else {
        setRows([]);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDebtors();
  }, []);

  const debtors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    // حذف تکرار بر اساس کلید یکتای (class_id, athlete_id) با اولویت ردیف دارای مبلغ یا پرداخت
    const dedupedMap = new Map<string, DebtorEnrollmentRow>();
    for (const r of rows) {
      const key = `${r.class_id}::${r.athlete_id}`;
      const existing = dedupedMap.get(key);
      if (!existing) {
        dedupedMap.set(key, r);
        continue;
      }
      const score = (item: DebtorEnrollmentRow) =>
        (item.enrollment_status === "active" ? 10 : 0) +
        (Number(item.tuition_amount || 0) > 0 ? 5 : 0) +
        (Number(item.paid_amount || 0) > 0 ? 3 : 0);
      if (score(r) > score(existing)) {
        dedupedMap.set(key, r);
      }
    }

    return Array.from(dedupedMap.values())
      .map((r) => {
        const prof = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
        const cls = Array.isArray(r.classes) ? r.classes[0] : r.classes;
        const name = prof?.full_name || "ورزشکار بدون نام";
        const clsCode = cls?.class_code || "—";
        const clsTitle = cls?.title || "";
        const phone =
          (prof?.parent_id && parentPhones[prof.parent_id]) ||
          (isRealPhone(prof?.phone) ? normalizeIranPhoneForSms(prof?.phone) : "");

        const netFee = Math.max(
          0,
          Number(r.tuition_amount || 0) - Number(r.discount_amount || 0)
        );
        const paid = Number(r.paid_amount || 0);
        const remaining = Math.max(0, netFee - paid);

        return {
          ...r,
          displayName: name,
          displayClassCode: clsCode,
          displayClassTitle: clsTitle,
          phone,
          netFee,
          paid,
          remaining,
        };
      })
      .filter((item) => {
        const isExemptOrPaid =
          item.payment_status === "exempt" ||
          item.payment_status === "refunded" ||
          (item.payment_status === "paid" && item.remaining === 0);
        if (isExemptOrPaid) return false;
        if (item.remaining <= 0 && item.payment_status !== "pending") return false;
        if (!q) return true;
        return (
          item.displayName.toLowerCase().includes(q) ||
          item.displayClassCode.toLowerCase().includes(q) ||
          item.displayClassTitle.toLowerCase().includes(q) ||
          item.phone.toLowerCase().includes(q)
        );
      });
  }, [rows, parentPhones, searchQuery]);

  const totalRemaining = useMemo(
    () => debtors.reduce((sum, d) => sum + d.remaining, 0),
    [debtors]
  );

  async function handleMarkSettled(item: {
    id: string;
    netFee: number;
    displayName: string;
  }) {
    const ok = window.confirm(
      `آیا تسویه کامل شهریه «${item.displayName}» ثبت شود؟`
    );
    if (!ok) return;

    setSettlingId(item.id);
    setFeedback(null);

    const { error } = await supabase
      .from("enrollments")
      .update({
        paid_amount: item.netFee,
        payment_status: "paid",
        enrollment_status: "active",
        updated_at: new Date().toISOString(),
      })
      .eq("id", item.id);

    if (!error) {
      setFeedback(`تسویه کامل شهریه «${item.displayName}» در سیستم ثبت شد.`);
      await loadDebtors();
    } else {
      setFeedback("خطا در ثبت تسویه: " + error.message);
    }
    setSettlingId(null);
  }

  return (
    <section
      dir="rtl"
      className="rounded-3xl bg-white p-5 border border-slate-200 shadow-sm space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-2xl bg-[#262B30] text-amber-300 flex items-center justify-center shrink-0">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-[#262B30]">
              لیست بدهکاران و وضعیت شهریه
            </h3>
            <p className="text-[11px] text-slate-500">
              {debtors.length.toLocaleString("fa-IR")} ثبت‌نام دارای مانده شهریه
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2 text-xs font-black text-[#E12626]">
            جمع مانده: {totalRemaining.toLocaleString("fa-IR")} تومان
          </div>
          <button
            type="button"
            onClick={loadDebtors}
            title="به‌روزرسانی لیست"
            className="rounded-xl bg-slate-100 hover:bg-slate-200 p-2 text-[#262B30] transition"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="relative">
        <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="جست‌وجو بر اساس نام ورزشکار، کد کلاس یا شماره تماس..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-slate-50 pr-9 pl-3 py-2 text-xs outline-none focus:bg-white focus:border-[#E12626]"
        />
      </div>

      {loading ? (
        <div className="rounded-2xl bg-slate-50 p-5 text-center text-xs font-bold text-slate-500">
          در حال بارگذاری لیست شهریه...
        </div>
      ) : debtors.length === 0 ? (
        <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/80 p-5 text-center text-xs font-bold text-emerald-800">
          موردی با مانده شهریه ثبت نشده است.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-96 overflow-y-auto">
          {debtors.map((item) => (
            <div
              key={item.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs sm:text-sm font-black text-[#262B30]">
                    {item.displayName}
                  </span>
                  <span className="rounded-md bg-[#262B30] text-amber-300 px-2 py-0.5 text-[10px] font-black">
                    کد {item.displayClassCode}
                  </span>
                  {item.paid > 0 && (
                    <span className="rounded-md bg-sky-100 text-sky-900 px-2 py-0.5 text-[10px] font-bold">
                      پرداختی: {item.paid.toLocaleString("fa-IR")} تومان
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-600">
                  <span className="inline-flex items-center gap-1 text-[#E12626]">
                    <AlertCircle className="h-3.5 w-3.5" />
                    مانده: {item.remaining.toLocaleString("fa-IR")} تومان
                  </span>
                  {item.phone && (
                    <a
                      href={`tel:${item.phone}`}
                      className="inline-flex items-center gap-1 text-[#262B30] hover:text-[#E12626]"
                    >
                      <PhoneCall className="h-3.5 w-3.5" />
                      <span dir="ltr">{item.phone}</span>
                    </a>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <TuitionReminderButtons
                  athleteName={item.displayName}
                  phone={item.phone}
                  remainingAmount={item.remaining}
                />
                <button
                  type="button"
                  disabled={settlingId === item.id}
                  onClick={() => handleMarkSettled(item)}
                  className="rounded-lg bg-[#262B30] hover:bg-emerald-700 text-white px-3 py-1.5 text-[11px] font-black transition disabled:opacity-50"
                >
                  {settlingId === item.id ? "در حال ثبت..." : "ثبت تسویه کامل"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
