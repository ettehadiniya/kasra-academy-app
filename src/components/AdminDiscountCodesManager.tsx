"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Tag, Plus, CheckCircle2, AlertCircle } from "lucide-react";

export interface AdminDiscountCodesManagerProps {
  actorProfileId?: string;
}

interface AthleteOption {
  id: string;
  full_name: string;
}

interface DiscountRow {
  id: string;
  code: string;
  discount_type: "percent" | "fixed";
  value: number;
  is_active: boolean;
  assigned_count: number;
}

export default function AdminDiscountCodesManager({
  actorProfileId: propActorId,
}: AdminDiscountCodesManagerProps) {
  const [actorId, setActorId] = useState<string>(propActorId || "");
  const [athletes, setAthletes] = useState<AthleteOption[]>([]);
  const [codes, setCodes] = useState<DiscountRow[]>([]);
  const [codeInput, setCodeInput] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">(
    "percent"
  );
  const [valueInput, setValueInput] = useState("10");
  const [selectedAthleteIds, setSelectedAthleteIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (propActorId) {
      setActorId(propActorId);
      return;
    }
    try {
      const raw = localStorage.getItem("kasra_user");
      if (raw) {
        const parsed = JSON.parse(raw) as { id?: string };
        if (parsed?.id) setActorId(parsed.id);
      }
    } catch {
      // ignore
    }
  }, [propActorId]);

  const loadData = useCallback(async () => {
    const [athRes, apiRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("role", "athlete")
        .eq("is_active", true)
        .order("full_name", { ascending: true }),
      fetch("/api/admin/discount-codes", { cache: "no-store" }),
    ]);

    if (athRes.data) setAthletes(athRes.data as AthleteOption[]);

    if (apiRes.ok) {
      const json = (await apiRes.json()) as {
        codes?: Array<{
          id: string;
          code: string;
          discount_type: "percent" | "fixed";
          value: number;
          is_active: boolean;
        }>;
        assignments?: Array<{ discount_code_id: string }>;
      };

      const countMap = new Map<string, number>();
      for (const a of json.assignments ?? []) {
        countMap.set(a.discount_code_id, (countMap.get(a.discount_code_id) || 0) + 1);
      }

      setCodes(
        (json.codes ?? []).map((c) => ({
          ...c,
          assigned_count: countMap.get(c.id) || 0,
        }))
      );
    } else {
      const errJson = await apiRes.json().catch(() => ({}));
      if (errJson?.error) {
        setFeedback({ type: "err", text: String(errJson.error) });
      }
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function toggleAthlete(id: string) {
    setSelectedAthleteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleCreateCode(e: React.FormEvent) {
    e.preventDefault();
    const cleanCode = codeInput.trim().toUpperCase().replace(/\s+/g, "");
    const numVal = Number(valueInput);
    if (!cleanCode || !Number.isFinite(numVal) || numVal <= 0) {
      setFeedback({ type: "err", text: "کد و مقدار تخفیف معتبر وارد کنید." });
      return;
    }
    if (selectedAthleteIds.length === 0) {
      setFeedback({
        type: "err",
        text: "حداقل یک عضو منتخب را برای فعال‌سازی کد انتخاب کنید.",
      });
      return;
    }
    if (!actorId) {
      setFeedback({ type: "err", text: "شناسه مدیر یافت نشد؛ دوباره وارد شوید." });
      return;
    }

    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/discount-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: actorId,
          code: cleanCode,
          discount_type: discountType,
          value: numVal,
          athleteIds: selectedAthleteIds,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "خطا در ثبت کد تخفیف.");
      }

      setCodeInput("");
      setSelectedAthleteIds([]);
      setFeedback({
        type: "ok",
        text: `کد تخفیف «${cleanCode}» برای ${Number(data.assigned || selectedAthleteIds.length).toLocaleString("fa-IR")} عضو منتخب فعال شد.`,
      });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در ذخیره‌سازی.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-4"
    >
      <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
        <Tag className="h-4 w-4 text-rose-800" />
        <h3 className="text-sm font-black text-slate-900">
          مدیریت کد تخفیف اختصاصی اعضای منتخب
        </h3>
      </div>

      <form onSubmit={(e) => void handleCreateCode(e)} className="space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            dir="ltr"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            placeholder="KASRA-VIP"
            className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-left"
          />
          <select
            value={discountType}
            onChange={(e) =>
              setDiscountType(e.target.value as "percent" | "fixed")
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2"
          >
            <option value="percent">درصدی (%)</option>
            <option value="fixed">مبلغ ثابت (تومان)</option>
          </select>
          <input
            type="number"
            min={1}
            value={valueInput}
            onChange={(e) => setValueInput(e.target.value)}
            placeholder={discountType === "percent" ? "مثلاً 15" : "مثلاً 500000"}
            className="rounded-xl border border-slate-300 px-3 py-2"
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
          <div className="font-bold text-slate-700">
            انتخاب اعضای مجاز ({selectedAthleteIds.length.toLocaleString("fa-IR")} نفر انتخاب‌شده)
          </div>
          <div className="max-h-40 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {athletes.map((a) => {
              const checked = selectedAthleteIds.includes(a.id);
              return (
                <label
                  key={a.id}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
                    checked
                      ? "bg-rose-50 border-rose-300 text-rose-950 font-bold"
                      : "bg-white border-slate-200 text-slate-700"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleAthlete(a.id)}
                  />
                  <span className="truncate">{a.full_name}</span>
                </label>
              );
            })}
          </div>
        </div>

        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 font-bold ${
              feedback.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            {feedback.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 disabled:opacity-50 text-white px-4 py-2 font-bold transition"
        >
          <Plus className="h-4 w-4" />
          <span>{saving ? "در حال فعال‌سازی..." : "ثبت و فعال‌سازی برای منتخب‌ها"}</span>
        </button>
      </form>

      {codes.length > 0 && (
        <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2 text-xs">
          {codes.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <div className="font-mono font-bold text-slate-900">{c.code}</div>
              <div className="text-slate-600">
                {c.discount_type === "percent"
                  ? `${c.value}% تخفیف`
                  : `${Number(c.value).toLocaleString("fa-IR")} تومان`}
                {" • "}
                {c.assigned_count.toLocaleString("fa-IR")} عضو منتخب
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  c.is_active
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-slate-200 text-slate-600"
                }`}
              >
                {c.is_active ? "فعال" : "غیرفعال"}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
