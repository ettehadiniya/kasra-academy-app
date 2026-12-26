"use client";

import React, { useState } from "react";
import { Lock, Unlock, Loader2 } from "lucide-react";

interface AdminClassLockedSessionsProps {
  classId: string;
  classTitle: string;
  lockedSessions: number[];
  actorProfileId: string;
  onUnlocked: (classId: string, sessionNumber: number) => void;
}

export default function AdminClassLockedSessions({
  classId,
  classTitle,
  lockedSessions,
  actorProfileId,
  onUnlocked,
}: AdminClassLockedSessionsProps) {
  const [unlockingSession, setUnlockingSession] = useState<number | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (!lockedSessions || lockedSessions.length === 0) {
    return null;
  }

  async function handleUnlock(sessionNumber: number) {
    if (!actorProfileId || unlockingSession !== null) return;

    const confirmed = window.confirm(
      `آیا قفل جلسه ${sessionNumber.toLocaleString("fa-IR")} کلاس «${classTitle}» برای ویرایش مجدد باز شود؟`
    );
    if (!confirmed) return;

    setUnlockingSession(sessionNumber);
    setErrMsg(null);
    try {
      const res = await fetch("/api/coach/sessions/close", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          classId,
          sessionNumber,
          isLocked: false,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrMsg(json?.error || "خطا در بازگشایی قفل جلسه.");
        return;
      }

      onUnlocked(classId, sessionNumber);
    } catch {
      setErrMsg("خطای ارتباط با سرور هنگام بازگشایی قفل.");
    } finally {
      setUnlockingSession(null);
    }
  }

  return (
    <div className="mt-2.5 rounded-xl bg-rose-50/80 border border-rose-200 p-2.5 space-y-2">
      <div className="flex items-center gap-1.5 text-[11px] font-black text-rose-900">
        <Lock className="h-3.5 w-3.5 text-rose-700 shrink-0" />
        <span>جلسات قفل‌شده (برای بازگشایی کلیک کنید):</span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {lockedSessions.map((num) => {
          const isBusy = unlockingSession === num;
          return (
            <button
              key={num}
              type="button"
              disabled={isBusy}
              onClick={() => void handleUnlock(num)}
              className="inline-flex items-center gap-1 rounded-lg bg-white hover:bg-amber-50 border border-rose-300 hover:border-amber-400 px-2.5 py-1 text-[11px] font-black text-slate-800 transition disabled:opacity-50"
              title="باز کردن قفل جلسه برای ویرایش"
            >
              {isBusy ? (
                <Loader2 className="h-3 w-3 animate-spin text-amber-600" />
              ) : (
                <Unlock className="h-3 w-3 text-amber-600" />
              )}
              <span>جلسه {num.toLocaleString("fa-IR")}</span>
            </button>
          );
        })}
      </div>

      {errMsg && (
        <div className="text-[11px] font-bold text-rose-700">{errMsg}</div>
      )}
    </div>
  );
}
