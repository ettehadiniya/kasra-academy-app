"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, AlertCircle, SplitSquareHorizontal } from "lucide-react";

interface AthleteRow {
  id: string;
  full_name: string;
  phone?: string | null;
}

interface EligibilityRow {
  athlete_id: string;
  is_enabled: boolean;
  note?: string | null;
}

export default function AdminInstallmentManager({
  actorProfileId,
}: {
  actorProfileId: string;
}) {
  const [athletes, setAthletes] = useState<AthleteRow[]>([]);
  const [enabledSet, setEnabledSet] = useState<Set<string>>(new Set());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!actorProfileId) return;
    const res = await fetch(
      `/api/admin/installment-eligibilities?actorProfileId=${encodeURIComponent(actorProfileId)}`,
      { cache: "no-store" }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg({ type: "err", text: data?.error || "خطا در دریافت لیست." });
      return;
    }
    setAthletes((data.athletes || []) as AthleteRow[]);
    const active = new Set<string>(
      ((data.eligibilities || []) as EligibilityRow[])
        .filter((r) => r.is_enabled)
        .map((r) => r.athlete_id)
    );
    setEnabledSet(active);
  }, [actorProfileId]);

  useEffect(() => {
    void load();
  }, [load]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function applyMode(isEnabled: boolean) {
    if (selectedIds.length === 0) {
      setMsg({ type: "err", text: "حداقل یک عضو را انتخاب کنید." });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/installment-eligibilities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          athleteIds: selectedIds,
          isEnabled,
          note,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ذخیره مجوز.");
      setSelectedIds([]);
      setNote("");
      setMsg({
        type: "ok",
        text: isEnabled
          ? "پرداخت دو مرحله‌ای برای اعضای انتخاب‌شده فعال شد."
          : "مجوز پرداخت دو مرحله‌ای برای اعضای انتخاب‌شده لغو شد.",
      });
      await load();
    } catch (e: unknown) {
      setMsg({ type: "err", text: e instanceof Error ? e.message : "خطا" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-white p-4 border border-slate-200 space-y-3 text-xs"
    >
      <div className="flex items-center gap-2 font-black text-slate-900 text-sm">
        <SplitSquareHorizontal className="h-4 w-4 text-rose-800" />
        <span>مجوز پرداخت دو مرحله‌ای (اختصاصی اعضای منتخب)</span>
      </div>

      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="یادداشت داخلی (اختیاری، مثلاً: هماهنگی با مدیریت)"
        className="w-full rounded-xl border border-slate-300 px-3 py-2"
      />

      <div className="max-h-44 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5 rounded-xl bg-slate-50 p-3 border border-slate-200">
        {athletes.map((a) => {
          const checked = selectedIds.includes(a.id);
          const hasAccess = enabledSet.has(a.id);
          return (
            <label
              key={a.id}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer ${
                checked ? "bg-rose-50 border-rose-300 font-bold" : "bg-white border-slate-200"
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleSelect(a.id)}
                />
                <span className="truncate">{a.full_name}</span>
              </span>
              {hasAccess && (
                <span className="shrink-0 rounded-full bg-emerald-100 text-emerald-800 px-1.5 py-0.5 text-[10px] font-bold">
                  ۲ قسط
                </span>
              )}
            </label>
          );
        })}
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl px-3 py-2 font-bold border ${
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

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => void applyMode(true)}
          className="rounded-xl bg-rose-900 hover:bg-rose-800 disabled:opacity-50 text-white px-4 py-2 font-bold"
        >
          فعال‌سازی پرداخت دو مرحله‌ای
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void applyMode(false)}
          className="rounded-xl bg-slate-200 hover:bg-slate-300 disabled:opacity-50 text-slate-800 px-4 py-2 font-bold"
        >
          لغو مجوز انتخاب‌شده‌ها
        </button>
      </div>
    </section>
  );
}
