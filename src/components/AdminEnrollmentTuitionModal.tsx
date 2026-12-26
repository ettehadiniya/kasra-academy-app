"use client";

import React, { useState } from "react";
import { X, Calculator, Loader2, CheckCircle2, AlertCircle } from "lucide-react";

interface AdminEnrollmentTuitionModalProps {
  isOpen: boolean;
  onClose: () => void;
  actorProfileId: string;
  enrollmentId: string;
  athleteName: string;
  classTitle?: string;
  baseTermTuition?: number; // شهریه کامل ترم (برای محاسبه خودکار)
  totalSessions?: number; // پیش‌فرض ۲۴ جلسه
  initialTuition?: number | null;
  initialDiscount?: number | null;
  initialJoinedSession?: number | null;
  initialNote?: string | null;
  onSaved?: (updated: {
    id: string;
    tuition_amount: number;
    discount_amount: number;
    joined_at_session: number | null;
    tuition_note: string | null;
  }) => void;
}

export default function AdminEnrollmentTuitionModal({
  isOpen,
  onClose,
  actorProfileId,
  enrollmentId,
  athleteName,
  classTitle,
  baseTermTuition = 0,
  totalSessions = 24,
  initialTuition,
  initialDiscount,
  initialJoinedSession,
  initialNote,
  onSaved,
}: AdminEnrollmentTuitionModalProps) {
  const [joinedSession, setJoinedSession] = useState<string>(
    initialJoinedSession ? String(initialJoinedSession) : ""
  );
  const [tuitionAmount, setTuitionAmount] = useState<string>(
    initialTuition !== null && initialTuition !== undefined
      ? String(initialTuition)
      : baseTermTuition > 0
      ? String(baseTermTuition)
      : ""
  );
  const [discountAmount, setDiscountAmount] = useState<string>(
    initialDiscount ? String(initialDiscount) : "0"
  );
  const [tuitionNote, setTuitionNote] = useState<string>(initialNote || "");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  function handleAutoCalculate() {
    const startSession = Math.max(1, Math.min(totalSessions, Number(joinedSession || 1)));
    const remainingSessions = Math.max(1, totalSessions - startSession + 1);
    if (baseTermTuition > 0) {
      const suggested = Math.round((remainingSessions / totalSessions) * baseTermTuition);
      setTuitionAmount(String(suggested));
      if (!tuitionNote.trim()) {
        setTuitionNote(
          `ورود از جلسه ${startSession.toLocaleString("fa-IR")} (${remainingSessions.toLocaleString("fa-IR")} جلسه باقی‌مانده)`
        );
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;

    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/admin/enrollments/tuition", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          enrollmentId,
          tuitionAmount: Number(tuitionAmount || 0),
          discountAmount: Number(discountAmount || 0),
          joinedAtSession: joinedSession ? Number(joinedSession) : null,
          tuitionNote: tuitionNote.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "خطا در ذخیره مبلغ شهریه.");
      }

      setSuccessMsg("مبلغ شهریه با موفقیت بروزرسانی شد.");
      if (onSaved && data?.enrollment) {
        onSaved(data.enrollment);
      }
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "خطای غیرمنتظره.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between bg-slate-900 text-white px-4 py-3.5">
          <div className="min-w-0">
            <h3 className="text-sm font-black truncate">تغییر مبلغ شهریه میان‌ترم</h3>
            <p className="text-[11px] text-amber-300 truncate mt-0.5">
              {athleteName}
              {classTitle ? ` • ${classTitle}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-white/10 hover:bg-white/20 p-1.5 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs font-bold text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              شماره جلسه ورود به کلاس (از {totalSessions.toLocaleString("fa-IR")} جلسه)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={totalSessions}
                placeholder="مثلاً 8"
                value={joinedSession}
                onChange={(e) => setJoinedSession(e.target.value)}
                className="h-11 flex-1 rounded-xl border border-slate-300 px-3 text-sm font-bold outline-none focus:border-rose-800"
              />
              {baseTermTuition > 0 && (
                <button
                  type="button"
                  onClick={handleAutoCalculate}
                  className="h-11 shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 px-3 text-xs font-black transition"
                >
                  <Calculator className="h-4 w-4" />
                  <span>محاسبه خودکار</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                مبلغ شهریه (تومان)
              </label>
              <input
                type="number"
                min={0}
                required
                value={tuitionAmount}
                onChange={(e) => setTuitionAmount(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm font-bold outline-none focus:border-rose-800"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                تخفیف (تومان)
              </label>
              <input
                type="number"
                min={0}
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm font-bold outline-none focus:border-rose-800"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              توضیحات (اختیاری)
            </label>
            <input
              type="text"
              placeholder="مثلاً ورود میان‌ترم از جلسه ۸"
              value={tuitionNote}
              onChange={(e) => setTuitionNote(e.target.value)}
              className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm outline-none focus:border-rose-800"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="h-11 flex-1 rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 transition disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{saving ? "در حال ذخیره..." : "ذخیره مبلغ جدید"}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 text-xs font-bold transition"
            >
              انصراف
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
