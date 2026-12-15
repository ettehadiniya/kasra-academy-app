"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import TuitionReminderButtons from "@/components/TuitionReminderButtons";
import { AlertTriangle, Phone } from "lucide-react";

interface DebtorItem {
  id: string;
  full_name: string;
  phone: string | null;
  remaining: number;
}

export default function TuitionDebtorsList() {
  const [debtors, setDebtors] = useState<DebtorItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadDebtors() {
      setLoading(true);
      const { data: profilesData } = await supabase
        .from("profiles")
        .select("id, full_name, phone")
        .eq("role", "athlete")
        .eq("is_active", true);

      const { data: paymentsData } = await supabase
        .from("tuition_payments")
        .select("athlete_id, amount, total_fee, remaining_amount, status");

      if (profilesData) {
        const list: DebtorItem[] = [];

        for (const p of profilesData as Array<{
          id: string;
          full_name: string;
          phone?: string | null;
        }>) {
          const userPayments = (paymentsData || []).filter(
            (pay: { athlete_id?: string }) => pay.athlete_id === p.id
          );

          const explicitRemaining = userPayments
            .filter(
              (pay: { status?: string; remaining_amount?: number | null }) =>
                pay.status !== "rejected" &&
                pay.remaining_amount !== null &&
                pay.remaining_amount !== undefined
            )
            .reduce(
              (acc: number, pay: { remaining_amount?: number | null }) =>
                acc + Number(pay.remaining_amount || 0),
              0
            );

          if (explicitRemaining > 0) {
            list.push({
              id: p.id,
              full_name: p.full_name,
              phone: p.phone || null,
              remaining: explicitRemaining,
            });
          }
        }

        setDebtors(list);
      }
      setLoading(false);
    }

    loadDebtors();
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-4 text-xs text-slate-400 border border-slate-200">
        در حال بررسی وضعیت بدهی شهریه...
      </div>
    );
  }

  if (debtors.length === 0) return null;

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm border border-rose-200 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-black text-rose-950">
          <AlertTriangle className="h-4 w-4 text-rose-700" />
          ورزشکاران دارای مانده شهریه ({debtors.length} نفر)
        </h3>
      </div>

      <div className="divide-y divide-slate-100">
        {debtors.map((item) => (
          <div
            key={item.id}
            className="py-2.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <div className="text-xs font-black text-slate-900">
                {item.full_name}
              </div>
              <div className="flex flex-wrap items-center gap-3 mt-0.5 text-[11px] text-slate-600">
                <span className="font-bold text-rose-800">
                  مانده: {item.remaining.toLocaleString("fa-IR")} تومان
                </span>
                {item.phone && (
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Phone className="h-3 w-3" />
                    {item.phone}
                  </span>
                )}
              </div>
            </div>

            <TuitionReminderButtons
              athleteName={item.full_name}
              phone={item.phone}
              remainingAmount={item.remaining}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
