"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  Calendar,
  CheckCircle2,
  Save,
  Loader2,
  ExternalLink,
} from "lucide-react";

interface AthleteInsuranceCardProps {
  athleteId: string;
  title?: string;
}

const INSURANCE_PORTAL_URL = "https://athlete.ifsm.ir/login";

// در صورت تفاوت مقادیر با AdminInsuranceAlert.tsx، فقط valueهای این لیست را تغییر دهید
const INSURANCE_STATUS_OPTIONS = [
  { value: "active", label: "دارای بیمه ورزشی معتبر" },
  { value: "pending", label: "در حال پیگیری / انتظار صدور" },
  { value: "expired", label: "منقضی شده (نیازمند تمدید)" },
  { value: "none", label: "فاقد کارت بیمه ورزشی" },
  { value: "unknown", label: "نامشخص / ثبت نشده" },
] as const;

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

  // هم‌تراز کردن مرجع زمانی با تاریخ روز تهران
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

export default function AthleteInsuranceCard({
  athleteId,
  title = "کارت بیمه ورزشی",
}: AthleteInsuranceCardProps) {
  const [status, setStatus] = useState<string>("unknown");
  const [expiryJalali, setExpiryJalali] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  useEffect(() => {
    let mounted = true;
    async function loadInsurance() {
      setLoading(true);
      setMsg(null);
      const { data, error } = await supabase
        .from("profiles")
        .select("insurance_status, insurance_expiry_jalali")
        .eq("id", athleteId)
        .maybeSingle();

      if (!mounted) return;
      if (error) {
        setMsg({
          type: "err",
          text: "خطا در دریافت اطلاعات بیمه: " + error.message,
        });
      } else if (data) {
        setStatus(String(data.insurance_status || "unknown").trim() || "unknown");
        setExpiryJalali(String(data.insurance_expiry_jalali || "").trim());
      }
      setLoading(false);
    }

    if (athleteId) loadInsurance();
    return () => {
      mounted = false;
    };
  }, [athleteId]);

  const dateDisabled = status === "none" || status === "unknown";

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);

    if (!status) {
      setMsg({
        type: "err",
        text: "لطفاً وضعیت کارت بیمه ورزشی را انتخاب کنید.",
      });
      return;
    }

    const normalizedDate = dateDisabled
      ? ""
      : normalizeJalaliInput(expiryJalali);

    if (status === "active" && !normalizedDate) {
      setMsg({
        type: "err",
        text: "برای بیمه معتبر، وارد کردن تاریخ انقضا الزامی است (مثلاً 1406/08/15).",
      });
      return;
    }

    if (normalizedDate && !isValidJalaliDate(normalizedDate)) {
      setMsg({
        type: "err",
        text: "فرمت تاریخ انقضا معتبر نیست. لطفاً به‌صورت سال/ماه/روز (مثلاً 1406/08/15) وارد کنید.",
      });
      return;
    }

    const finalExpiry = normalizedDate || null;

    setSaving(true);
    const { data, error } = await supabase
      .from("profiles")
      .update({
        insurance_status: status,
        insurance_expiry_jalali: finalExpiry,
      })
      .eq("id", athleteId)
      .select("id, insurance_status, insurance_expiry_jalali")
      .maybeSingle();
    setSaving(false);

    if (error) {
      setMsg({
        type: "err",
        text: "خطا در ذخیره اطلاعات بیمه: " + error.message,
      });
      return;
    }

    if (!data) {
      setMsg({
        type: "err",
        text: "ذخیره انجام نشد. رکورد ورزشکار یافت نشد.",
      });
      return;
    }

    setExpiryJalali(normalizedDate);
    setMsg({
      type: "ok",
      text: "وضعیت و تاریخ انقضای کارت بیمه ورزشی با موفقیت ذخیره شد.",
    });
  }

  const normalizedPreview = normalizeJalaliInput(expiryJalali);
  const daysLeft =
    !dateDisabled && isValidJalaliDate(normalizedPreview)
      ? daysUntilJalali(normalizedPreview)
      : null;

  const isKnownStatus = INSURANCE_STATUS_OPTIONS.some(
    (opt) => opt.value === status
  );

  const needsAction =
    !loading &&
    (!status ||
      status === "unknown" ||
      status === "none" ||
      status === "expired" ||
      (daysLeft !== null && daysLeft <= 30));

  let badgeCls = "bg-slate-100 text-slate-700 border-slate-200";
  let badgeText = "ثبت نشده";
  let BadgeIcon = AlertCircle;

  if (!status || status === "unknown") {
    badgeCls = "bg-slate-100 text-slate-700 border-slate-200";
    badgeText = "ثبت نشده";
    BadgeIcon = AlertCircle;
  } else if (status === "none") {
    badgeCls = "bg-rose-50 text-rose-800 border-rose-200";
    badgeText = "فاقد بیمه ورزشی";
    BadgeIcon = AlertTriangle;
  } else if (status === "pending") {
    badgeCls = "bg-amber-50 text-amber-900 border-amber-200";
    badgeText = "در حال پیگیری / انتظار صدور";
    BadgeIcon = AlertCircle;
  } else if (status === "expired" || (daysLeft !== null && daysLeft < 0)) {
    badgeCls = "bg-rose-50 text-rose-800 border-rose-200";
    badgeText =
      daysLeft !== null && daysLeft < 0
        ? `منقضی شده (${Math.abs(daysLeft).toLocaleString("fa-IR")} روز گذشته)`
        : "منقضی شده • نیازمند تمدید";
    BadgeIcon = AlertTriangle;
  } else if (status === "active") {
    if (daysLeft !== null && daysLeft === 0) {
      badgeCls = "bg-rose-50 text-rose-800 border-rose-200";
      badgeText = "آخرین روز اعتبار بیمه";
      BadgeIcon = AlertTriangle;
    } else if (daysLeft !== null && daysLeft <= 30) {
      badgeCls = "bg-amber-50 text-amber-900 border-amber-200";
      badgeText = `${daysLeft.toLocaleString("fa-IR")} روز تا انقضا باقی‌مانده`;
      BadgeIcon = AlertTriangle;
    } else {
      badgeCls = "bg-emerald-50 text-emerald-900 border-emerald-200";
      badgeText =
        daysLeft !== null
          ? `معتبر (${daysLeft.toLocaleString("fa-IR")} روز باقی‌مانده)`
          : "دارای بیمه ورزشی معتبر";
      BadgeIcon = ShieldCheck;
    }
  } else {
    badgeText = `وضعیت ثبت‌شده: ${status}`;
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-rose-800 shrink-0" />
          <h3 className="text-sm font-extrabold text-slate-900">{title}</h3>
        </div>

        {!loading && (
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${badgeCls}`}
          >
            <BadgeIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{badgeText}</span>
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بارگذاری اطلاعات بیمه...</span>
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-3">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 block">
              <span className="text-[11px] font-bold text-slate-700">
                وضعیت کارت بیمه ورزشی
              </span>
              <select
                value={status}
                onChange={(e) => {
                  const next = e.target.value;
                  setStatus(next);
                  if (next === "none" || next === "unknown") {
                    setExpiryJalali("");
                  }
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"
              >
                {status && !isKnownStatus && (
                  <option value={status}>{status} (مقدار فعلی دیتابیس)</option>
                )}
                {INSURANCE_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="flex items-center gap-1 text-[11px] font-bold text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                <span>تاریخ انقضای بیمه (شمسی)</span>
              </span>
              <input
                type="text"
                dir="ltr"
                disabled={dateDisabled}
                placeholder="1406/08/15"
                value={expiryJalali}
                onChange={(e) => setExpiryJalali(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-800 text-center disabled:bg-slate-100 disabled:text-slate-400"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[10px] text-slate-500">
              فرمت مجاز تاریخ: سال/ماه/روز (مثلاً 1406/08/15 — ارقام فارسی یا انگلیسی)
            </span>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold transition disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{saving ? "در حال ذخیره..." : "ثبت اطلاعات بیمه"}</span>
            </button>
          </div>
        </form>
      )}

      {/* لینک ورود به سامانه رسمی بیمه ورزشی */}
      <div
        className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
          needsAction
            ? "bg-amber-50/70 border-amber-200"
            : "bg-slate-50 border-slate-200"
        }`}
      >
        <div className="space-y-0.5 text-right">
          <div className="text-xs font-bold text-slate-800">
            ورود به سامانه بیمه ورزشی (صدور، تمدید و استعلام کارت)
          </div>
          <div className="text-[11px] text-slate-500">
            <span dir="ltr" className="inline-block font-mono">
              athlete.ifsm.ir/login
            </span>
          </div>
        </div>

        <a
          href={INSURANCE_PORTAL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-800 hover:bg-rose-900 text-white px-3.5 py-2 text-xs font-bold transition shrink-0"
        >
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          <span>ورود به سایت بیمه ورزشی</span>
        </a>
      </div>
    </section>
  );
}
