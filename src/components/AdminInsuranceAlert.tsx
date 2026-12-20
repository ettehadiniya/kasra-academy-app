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

interface InsuranceEvaluation {
  needsAttention: boolean;
  label: string;
  cls: string;
  priority: number;
}

const INSURANCE_PORTAL_URL = "https://athlete.ifsm.ir/login";

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .trim();
}

function normalizeJalaliInput(raw: string): string {
  const cleaned = normalizeDigits(raw)
    .replace(/[-.\\]/g, "/")
    .replace(/\s+/g, "");
  const parts = cleaned.split("/");
  if (parts.length !== 3) return cleaned;
  const [y, m, d] = parts;
  if (!/^\d{4}$/.test(y) || !/^\d{1,2}$/.test(m) || !/^\d{1,2}$/.test(d)) {
    return cleaned;
  }
  return `${y}/${m.padStart(2, "0")}/${d.padStart(2, "0")}`;
}

function isValidJalaliDate(value: string): boolean {
  const match = value.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (y < 1390 || y > 1420 || m < 1 || m > 12 || d < 1) return false;
  if (m <= 6) return d <= 31;
  return d <= 30;
}

function getJalaliParts(date: Date): { y: number; m: number; d: number } | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", {
      year: "numeric",
      month: "numeric",
      day: "numeric",
      timeZone: "Asia/Tehran",
    }).formatToParts(date);

    const readNum = (type: string) =>
      Number(
        normalizeDigits(parts.find((p) => p.type === type)?.value || "").replace(
          /\D/g,
          ""
        )
      );

    const y = readNum("year");
    const m = readNum("month");
    const d = readNum("day");
    if (!y || !m || !d) return null;
    return { y, m, d };
  } catch {
    return null;
  }
}

function daysUntilJalali(targetStr: string): number | null {
  const match = targetStr.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  if (!match) return null;
  const ty = Number(match[1]);
  const tm = Number(match[2]);
  const td = Number(match[3]);

  const now = new Date();
  const today = getJalaliParts(now);
  if (!today) return null;

  if (ty === today.y && tm === today.m && td === today.d) return 0;

  const baseMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    12,
    0,
    0
  );

  let anchorMs = baseMs;
  for (const offset of [-1, 0, 1]) {
    const cp = getJalaliParts(new Date(baseMs + offset * 86400000));
    if (cp && cp.y === today.y && cp.m === today.m && cp.d === today.d) {
      anchorMs = baseMs + offset * 86400000;
      break;
    }
  }

  const approx =
    Math.round((ty - today.y) * 365.2422) + (tm - today.m) * 30 + (td - today.d);

  for (let delta = approx - 12; delta <= approx + 12; delta++) {
    const cp = getJalaliParts(new Date(anchorMs + delta * 86400000));
    if (cp && cp.y === ty && cp.m === tm && cp.d === td) {
      return delta;
    }
  }
  return null;
}

function evaluateInsurance(row: AthleteInsuranceRow): InsuranceEvaluation {
  const status = (row.insurance_status || "unknown").trim();
  const normalizedExpiry = normalizeJalaliInput(
    row.insurance_expiry_jalali || ""
  );
  const hasValidFormat = normalizedExpiry
    ? isValidJalaliDate(normalizedExpiry)
    : false;
  const daysLeft = hasValidFormat ? daysUntilJalali(normalizedExpiry) : null;

  if (status === "none") {
    return {
      needsAttention: true,
      label: "فاقد بیمه",
      cls: "bg-red-800 text-white",
      priority: 1,
    };
  }

  if (
    status === "expired" ||
    ((status === "valid" || status === "active") &&
      daysLeft !== null &&
      daysLeft < 0)
  ) {
    return {
      needsAttention: true,
      label:
        daysLeft !== null && daysLeft < 0
          ? `منقضی شده (${Math.abs(daysLeft).toLocaleString("fa-IR")} روز گذشته)`
          : "منقضی شده",
      cls: "bg-rose-600 text-white",
      priority: 0,
    };
  }

  if (status === "valid" || status === "active") {
    if (normalizedExpiry && !hasValidFormat) {
      return {
        needsAttention: true,
        label: "تاریخ انقضا نامعتبر",
        cls: "bg-amber-600 text-white",
        priority: 3,
      };
    }
    if (daysLeft !== null && daysLeft === 0) {
      return {
        needsAttention: true,
        label: "آخرین روز اعتبار",
        cls: "bg-rose-600 text-white",
        priority: 0,
      };
    }
    if (daysLeft !== null && daysLeft <= 30) {
      return {
        needsAttention: true,
        label: `${daysLeft.toLocaleString("fa-IR")} روز تا انقضا`,
        cls: "bg-amber-600 text-white",
        priority: 2,
      };
    }
    return {
      needsAttention: false,
      label: "معتبر",
      cls: "bg-emerald-600 text-white",
      priority: 99,
    };
  }

  if (status === "pending") {
    return {
      needsAttention: true,
      label: "در انتظار صدور",
      cls: "bg-sky-600 text-white",
      priority: 3,
    };
  }

  return {
    needsAttention: true,
    label: "ثبت نشده / نامشخص",
    cls: "bg-amber-500 text-white",
    priority: 4,
  };
}

export default function AdminInsuranceAlert() {
  const [items, setItems] = useState<
    { row: AthleteInsuranceRow; evaluation: InsuranceEvaluation }[]
  >([]);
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
      const needsAttention = (data as AthleteInsuranceRow[])
        .map((row) => ({ row, evaluation: evaluateInsurance(row) }))
        .filter((item) => item.evaluation.needsAttention)
        .sort(
          (a, b) =>
            a.evaluation.priority - b.evaluation.priority ||
            a.row.full_name.localeCompare(b.row.full_name, "fa")
        );

      setItems(needsAttention);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadAlerts();
  }, []);

  if (loading) return null;

  if (items.length === 0) {
    return (
      <section
        dir="rtl"
        className="flex items-center gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-800"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
        <span>وضعیت بیمه ورزشی تمام بازیکنان فعال آکادمی معتبر است.</span>
      </section>
    );
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-rose-50 border border-rose-200 shadow-sm overflow-hidden"
    >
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
              هشدار بیمه ورزشی ({items.length.toLocaleString("fa-IR")} بازیکن)
            </div>
            <div className="text-[11px] font-bold text-rose-700 mt-0.5">
              بازیکنانی که بیمه ورزشی آن‌ها منقضی، نزدیک به انقضا، در انتظار
              صدور یا ثبت‌نشده است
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
          {items.map(({ row: a, evaluation }) => {
            const cleanPhone = a.phone
              ? normalizeDigits(a.phone).replace(/[^\d+]/g, "")
              : "";
            const smsText = encodeURIComponent(
              `سلام، یادآوری آکادمی بسکتبال کسری: لطفاً نسبت به ثبت یا تمدید بیمه ورزشی ${a.full_name} اقدام فرمایید.\n${INSURANCE_PORTAL_URL}`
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
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${evaluation.cls}`}
                  >
                    {evaluation.label}
                  </span>
                  {a.insurance_expiry_jalali && (
                    <span className="text-[11px] text-slate-500">
                      انقضا:{" "}
                      <span dir="ltr" className="inline-block font-mono">
                        {a.insurance_expiry_jalali}
                      </span>
                    </span>
                  )}
                </div>

                {cleanPhone && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={`tel:${cleanPhone}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-2.5 py-1 text-[11px] font-bold"
                    >
                      <PhoneCall className="h-3 w-3" />
                      تماس
                    </a>
                    <a
                      href={`sms:${cleanPhone}?body=${smsText}`}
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
