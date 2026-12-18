"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  ShieldAlert,
  ChevronDown,
  PhoneCall,
  MessageSquare,
  CheckCircle2,
} from "lucide-react";

interface AthleteInsuranceRow {
  id: string;
  full_name: string;
  phone: string | null;
  insurance_status: string | null;
  insurance_expiry_jalali: string | null;
}

function formatInsuranceBadge(status: string | null) {
  switch (status) {
    case "expired":
      return { label: "منقضی شده", cls: "bg-rose-600 text-white" };
    case "none":
      return { label: "فاقد بیمه", cls: "bg-red-800 text-white" };
    default:
      return { label: "ثبت نشده / نامشخص", cls: "bg-amber-500 text-white" };
  }
}

export default function AdminInsuranceAlert() {
  const [athletes, setAthletes] = useState<AthleteInsuranceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  async function loadAlerts() {
    setLoading(true);
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, phone, insurance_status, insurance_expiry_jalali")
      .eq("role", "athlete")
      .eq("is_active", true)
      .order("full_name", { ascending: true });

    if (!error && data) {
      const needsAttention = (data as AthleteInsuranceRow[]).filter(
        (a) => a.insurance_status !== "valid"
      );
      setAthletes(needsAttention);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadAlerts();
  }, []);

  if (loading) return null;

  // اگر همه بازیکنان بیمه معتبر دارند، یک نوار سبز جمع‌وجور نمایش می‌دهد
  if (athletes.length === 0) {
    return (
      <section className="flex items-center gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-800">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
        <span>وضعیت بیمه ورزشی تمام بازیکنان فعال آکادمی معتبر است.</span>
      </section>
    );
  }

  return (
    <section className="rounded-2xl bg-rose-50 border border-rose-200 shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-right hover:bg-rose-100/60 transition"
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="rounded-xl bg-rose-600 p-2 text-white">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-black text-rose-950">
              هشدار بیمه ورزشی ({athletes.length.toLocaleString("fa-IR")} بازیکن)
            </div>
            <div className="text-[11px] font-bold text-rose-700 mt-0.5">
              بازیکنانی که بیمه ورزشی آن‌ها منقضی شده یا هنوز ثبت نشده است
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-800 shrink-0">
          <span>{open ? "بستن لیست" : "مشاهده لیست"}</span>
          <ChevronDown
            className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </div>
      </button>

      {open && (
        <div className="border-t border-rose-200 bg-white p-3.5 space-y-2 max-h-80 overflow-y-auto">
          {athletes.map((a) => {
            const badge = formatInsuranceBadge(a.insurance_status);
            const smsText = encodeURIComponent(
              `سلام، یادآوری آکادمی بسکتبال کسری: لطفاً نسبت به ثبت یا تمدید بیمه ورزشی ${a.full_name} اقدام فرمایید.`
            );

            return (
              <div
                key={a.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-slate-900">
                    {a.full_name}
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                  {a.insurance_expiry_jalali && (
                    <span className="text-[11px] text-slate-500">
                      انقضا: {a.insurance_expiry_jalali}
                    </span>
                  )}
                </div>

                {a.phone && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={`tel:${a.phone}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-2.5 py-1 text-[11px] font-bold"
                    >
                      <PhoneCall className="h-3 w-3" />
                      تماس
                    </a>
                    <a
                      href={`sms:${a.phone}?body=${smsText}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white px-2.5 py-1 text-[11px] font-bold"
                    >
                      <MessageSquare className="h-3 w-3" />
                      پیامک یادآوری
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
