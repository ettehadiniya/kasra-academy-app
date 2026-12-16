"use client";

import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Wallet,
  AlertCircle,
  CheckCircle2,
  Search,
  PhoneCall,
  RefreshCw,
} from "lucide-react";

interface TuitionRow {
  id: string;
  athlete_id: string | null;
  athlete_name: string | null;
  class_code: string | null;
  amount_due: number | null;
  amount_paid: number | null;
  status: string | null;
  due_date_jalali: string | null;
}

interface ProfileAthlete {
  id: string;
  full_name: string | null;
  class_code?: string | null;
  phone?: string | null;
}

export default function TuitionDebtorsList() {
  const [rows, setRows] = useState<TuitionRow[]>([]);
  const [profilesMap, setProfilesMap] = useState<Record<string, ProfileAthlete>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function loadDebtors() {
    setLoading(true);
    try {
      const [tuitionRes, profRes] = await Promise.all([
        supabase
          .from("tuition_records")
          .select(
            "id, athlete_id, athlete_name, class_code, amount_due, amount_paid, status, due_date_jalali"
          )
          .order("id", { ascending: false }),
        supabase.from("profiles").select("id, full_name, class_code, phone"),
      ]);

      const pMap: Record<string, ProfileAthlete> = {};
      if (!profRes.error && profRes.data) {
        for (const p of profRes.data as ProfileAthlete[]) {
          pMap[p.id] = p;
        }
      }
      setProfilesMap(pMap);

      if (!tuitionRes.error && tuitionRes.data) {
        setRows(tuitionRes.data as TuitionRow[]);
      } else {
        setRows([]);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDebtors();
  }, []);

  const debtors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows
      .map((r) => {
        const prof = r.athlete_id ? profilesMap[r.athlete_id] : undefined;
        const name = r.athlete_name || prof?.full_name || "ورزشکار بدون نام";
        const clsCode = r.class_code || prof?.class_code || "—";
        const phone = prof?.phone || "";
        const due = Number(r.amount_due || 0);
        const paid = Number(r.amount_paid || 0);
        const remaining = Math.max(0, due - paid);
        return {
          ...r,
          displayName: name,
          displayClassCode: clsCode,
          phone,
          remaining,
        };
      })
      .filter((item) => {
        const isUnpaid =
          item.remaining > 0 ||
          item.status === "unpaid" ||
          item.status === "partial" ||
          item.status === "overdue";
        if (!isUnpaid) return false;
        if (!q) return true;
        return (
          item.displayName.toLowerCase().includes(q) ||
          item.displayClassCode.toLowerCase().includes(q) ||
          item.phone.toLowerCase().includes(q)
        );
      });
  }, [rows, profilesMap, searchQuery]);

  const totalRemaining = useMemo(
    () => debtors.reduce((sum, d) => sum + d.remaining, 0),
    [debtors]
  );

  async function handleMarkSettled(row: {
    id: string;
    amount_due: number | null;
    remaining: number;
  }) {
    setSettlingId(row.id);
    setFeedback(null);
    const targetPaid = Number(row.amount_due || row.remaining || 0);
    const { error } = await supabase
      .from("tuition_records")
      .update({
        amount_paid: targetPaid,
        status: "paid",
      })
      .eq("id", row.id);

    if (!error) {
      setFeedback("وضعیت تسویه شهریه با موفقیت ثبت شد.");
      await loadDebtors();
    }
    setSettlingId(null);
  }

  return (
    <section
      dir="rtl"
      className="rounded-3xl bg-white p-5 border border-slate-200 shadow-sm space-y-4"
    >
      {/* هدر بخش بدهکاران شهریه */}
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
              {debtors.length} پرونده دارای مانده یا معوقه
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

      {/* جست‌وجو */}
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

      {/* لیست بدهکاران */}
      {loading ? (
        <div className="rounded-2xl bg-slate-50 p-5 text-center text-xs font-bold text-slate-500">
          در حال بارگذاری لیست شهریه...
        </div>
      ) : debtors.length === 0 ? (
        <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200/80 p-5 text-center text-xs font-bold text-emerald-800">
          موردی با مانده شهریه ثبت نشده است.
        </div>
      ) : (
        <div className="space-y-2.5">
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
                  {item.due_date_jalali && (
                    <span className="rounded-md bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold">
                      سررسید: {item.due_date_jalali}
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
                      <span>{item.phone}</span>
                    </a>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={settlingId === item.id}
                onClick={() => handleMarkSettled(item)}
                className="shrink-0 rounded-xl bg-[#262B30] hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-black transition disabled:opacity-50"
              >
                {settlingId === item.id ? "در حال ثبت..." : "ثبت تسویه کامل"}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
