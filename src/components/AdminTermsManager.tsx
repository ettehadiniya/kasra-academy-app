"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  CheckCircle2,
  AlertCircle,
  Power,
  Lock,
  Unlock,
  RefreshCw,
} from "lucide-react";

interface TermRow {
  id: string;
  title: string;
  academic_year: number | null;
  season: string | null;
  start_date: string | null;
  end_date: string | null;
  total_sessions: number | null;
  base_tuition: number | null;
  status: string;
  is_public_registration_open: boolean;
}

interface TermStats {
  totalClasses: number;
  publicClasses: number;
  activeEnrollments: number;
}

const SEASON_FA: Record<string, string> = {
  spring: "بهار",
  summer: "تابستان",
  autumn: "پاییز",
  fall: "پاییز",
  winter: "زمستان",
};

const STATUS_META: Record<string, { label: string; cls: string }> = {
  active: { label: "فعال", cls: "bg-emerald-100 text-emerald-900 border-emerald-200" },
  upcoming: { label: "در انتظار / غیرفعال", cls: "bg-amber-100 text-amber-900 border-amber-200" },
  inactive: { label: "غیرفعال", cls: "bg-slate-200 text-slate-700 border-slate-300" },
  completed: { label: "پایان‌یافته", cls: "bg-sky-100 text-sky-900 border-sky-200" },
  archived: { label: "آرشیو", cls: "bg-slate-200 text-slate-700 border-slate-300" },
};

export default function AdminTermsManager() {
  const [terms, setTerms] = useState<TermRow[]>([]);
  const [statsMap, setStatsMap] = useState<Record<string, TermStats>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncClasses, setSyncClasses] = useState(true);
  const [inactiveStatus, setInactiveStatus] = useState<string>("upcoming");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadTerms = useCallback(async () => {
    setLoading(true);
    const [tRes, cRes, eRes] = await Promise.all([
      supabase
        .from("terms")
        .select(
          "id, title, academic_year, season, start_date, end_date, total_sessions, base_tuition, status, is_public_registration_open"
        )
        .order("created_at", { ascending: false }),
      supabase.from("classes").select("id, term_id, is_public"),
      supabase.from("enrollments").select("id, term_id, class_id, enrollment_status"),
    ]);

    if (tRes.error) {
      setMsg({ type: "err", text: "خطا در دریافت ترم‌ها: " + tRes.error.message });
      setLoading(false);
      return;
    }

    const classToTerm: Record<string, string> = {};
    const stats: Record<string, TermStats> = {};

    if (cRes.data) {
      for (const c of cRes.data as { id: string; term_id: string | null; is_public: boolean }[]) {
        if (!c.term_id) continue;
        classToTerm[c.id] = c.term_id;
        if (!stats[c.term_id]) {
          stats[c.term_id] = { totalClasses: 0, publicClasses: 0, activeEnrollments: 0 };
        }
        stats[c.term_id].totalClasses += 1;
        if (c.is_public) stats[c.term_id].publicClasses += 1;
      }
    }

    if (eRes.data) {
      for (const e of eRes.data as {
        id: string;
        term_id: string | null;
        class_id: string | null;
        enrollment_status: string | null;
      }[]) {
        if (e.enrollment_status && e.enrollment_status !== "active") continue;
        const tid = e.term_id || (e.class_id ? classToTerm[e.class_id] : null);
        if (!tid) continue;
        if (!stats[tid]) {
          stats[tid] = { totalClasses: 0, publicClasses: 0, activeEnrollments: 0 };
        }
        stats[tid].activeEnrollments += 1;
      }
    }

    setTerms((tRes.data as TermRow[]) || []);
    setStatsMap(stats);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadTerms();
  }, [loadTerms]);

  async function handleActivate(term: TermRow) {
    const ok = window.confirm(
      `آیا «${term.title}» به‌عنوان تنها ترم فعال تنظیم شود؟ سایر ترم‌های فعال روی وضعیت «${
        STATUS_META[inactiveStatus]?.label || inactiveStatus
      }» قرار می‌گیرند.` +
        (syncClasses ? " همچنین نمایش عمومی کلاس‌ها روی این ترم همگام‌سازی می‌شود." : "")
    );
    if (!ok) return;

    setBusyId(term.id);
    setMsg(null);
    const { error } = await supabase.rpc("kasra_set_active_term", {
      p_term_id: term.id,
      p_inactive_status: inactiveStatus,
      p_sync_classes: syncClasses,
    });
    setBusyId(null);

    if (error) {
      setMsg({
        type: "err",
        text: "خطا در فعال‌سازی ترم: " + error.message,
      });
      return;
    }

    setMsg({ type: "ok", text: `ترم «${term.title}» با موفقیت فعال شد.` });
    await loadTerms();
  }

  async function handleDeactivate(term: TermRow) {
    const ok = window.confirm(
      `آیا «${term.title}» غیرفعال شود؟ ثبت‌نام عمومی این ترم بسته می‌شود` +
        (syncClasses ? " و کلاس‌های آن از صفحه اصلی مخفی می‌شوند." : ".")
    );
    if (!ok) return;

    setBusyId(term.id);
    setMsg(null);
    const { error } = await supabase.rpc("kasra_deactivate_term", {
      p_term_id: term.id,
      p_inactive_status: inactiveStatus,
      p_hide_classes: syncClasses,
    });
    setBusyId(null);

    if (error) {
      setMsg({
        type: "err",
        text: "خطا در غیرفعال‌سازی ترم: " + error.message,
      });
      return;
    }

    setMsg({ type: "ok", text: `ترم «${term.title}» غیرفعال شد.` });
    await loadTerms();
  }

  async function handleToggleRegistration(term: TermRow) {
    setBusyId(term.id);
    setMsg(null);
    const nextVal = !term.is_public_registration_open;
    const { error } = await supabase
      .from("terms")
      .update({
        is_public_registration_open: nextVal,
        updated_at: new Date().toISOString(),
      })
      .eq("id", term.id);
    setBusyId(null);

    if (error) {
      setMsg({ type: "err", text: "خطا در تغییر وضعیت ثبت‌نام: " + error.message });
      return;
    }

    setMsg({
      type: "ok",
      text: `ثبت‌نام عمومی «${term.title}» ${nextVal ? "باز" : "بسته"} شد.`,
    });
    await loadTerms();
  }

  return (
    <div dir="rtl" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
        <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={syncClasses}
            onChange={(e) => setSyncClasses(e.target.checked)}
            className="h-4 w-4 accent-rose-800"
          />
          <span>همگام‌سازی خودکار نمایش عمومی کلاس‌ها (is_public) هنگام تغییر وضعیت</span>
        </label>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold text-slate-600">
            وضعیت مقصد برای ترم غیرفعال:
          </span>
          <select
            value={inactiveStatus}
            onChange={(e) => setInactiveStatus(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold"
          >
            <option value="upcoming">upcoming (در انتظار / غیرفعال)</option>
            <option value="completed">completed (پایان‌یافته)</option>
            <option value="archived">archived (آرشیو)</option>
            <option value="inactive">inactive (غیرفعال)</option>
          </select>
          <button
            type="button"
            onClick={loadTerms}
            disabled={loading}
            className="rounded-lg bg-white border border-slate-300 hover:bg-slate-100 p-1.5"
            title="به‌روزرسانی لیست"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-slate-700 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl p-3 text-xs font-bold border ${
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

      {loading ? (
        <p className="text-center text-xs text-slate-500 py-6">در حال بارگذاری ترم‌ها...</p>
      ) : terms.length === 0 ? (
        <p className="text-center text-xs text-slate-500 py-6">هیچ ترمی ثبت نشده است.</p>
      ) : (
        <div className="space-y-2.5">
          {terms.map((t) => {
            const isActive = t.status === "active";
            const badge = STATUS_META[t.status] || {
              label: t.status,
              cls: "bg-slate-100 text-slate-700 border-slate-200",
            };
            const st = statsMap[t.id] || {
              totalClasses: 0,
              publicClasses: 0,
              activeEnrollments: 0,
            };

            return (
              <div
                key={t.id}
                className={`rounded-2xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                  isActive
                    ? "bg-emerald-50/60 border-emerald-300"
                    : "bg-white border-slate-200"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-slate-900">{t.title}</span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        t.is_public_registration_open
                          ? "bg-sky-100 text-sky-900"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {t.is_public_registration_open ? "ثبت‌نام باز" : "ثبت‌نام بسته"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                    <span>
                      فصل: <strong>{SEASON_FA[t.season || ""] || t.season || "—"}</strong>{" "}
                      {t.academic_year || ""}
                    </span>
                    <span>
                      کلاس‌ها: <strong>{st.totalClasses}</strong> ({st.publicClasses} عمومی)
                    </span>
                    <span>
                      ثبت‌نام فعال: <strong>{st.activeEnrollments} نفر</strong>
                    </span>
                    {t.base_tuition !== null && (
                      <span>
                        شهریه پایه:{" "}
                        <strong>{Number(t.base_tuition).toLocaleString("fa-IR")} تومان</strong>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => handleToggleRegistration(t)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-800 disabled:opacity-60"
                  >
                    {t.is_public_registration_open ? (
                      <>
                        <Lock className="h-3.5 w-3.5 text-rose-700" />
                        <span>بستن ثبت‌نام</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3.5 w-3.5 text-sky-700" />
                        <span>باز کردن ثبت‌نام</span>
                      </>
                    )}
                  </button>

                  {isActive ? (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => handleDeactivate(t)}
                      className="inline-flex items-center gap-1 rounded-xl bg-rose-900 hover:bg-rose-800 px-3.5 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-60"
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>غیرفعال کردن ترم</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => handleActivate(t)}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-1.5 text-[11px] font-extrabold text-white disabled:opacity-60"
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>فعال کردن این ترم</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
