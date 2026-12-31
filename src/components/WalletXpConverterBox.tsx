"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeftRight, CheckCircle2, Loader2, Sparkles } from "lucide-react";

interface WalletXpConverterBoxProps {
  actorProfileId: string;
  athleteId: string;
  athleteName?: string;
  onConverted?: () => void;
}

interface ConvertStatusResponse {
  ok?: boolean;
  earnedXp?: number;
  convertedXp?: number;
  availableXp?: number;
  walletBalanceToman?: number;
  tomanPerXp?: number;
  minXpConversion?: number;
}

export default function WalletXpConverterBox({
  actorProfileId,
  athleteId,
  athleteName,
  onConverted,
}: WalletXpConverterBoxProps) {
  const [availableXp, setAvailableXp] = useState<number>(0);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [tomanPerXp, setTomanPerXp] = useState<number>(100);
  const [minXp, setMinXp] = useState<number>(10);
  const [xpInput, setXpInput] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(
    null
  );

  const loadStatus = useCallback(async () => {
    if (!actorProfileId || !athleteId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ actorProfileId, athleteId });
      const res = await fetch(`/api/wallet/convert-xp?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as ConvertStatusResponse;
      if (!res.ok) {
        throw new Error(
          (data as { error?: string })?.error ||
            "خطا در دریافت امتیاز قابل تبدیل."
        );
      }

      const avail = Math.max(0, Number(data.availableXp ?? 0));
      const minReq = Math.max(1, Number(data.minXpConversion ?? 10));
      setAvailableXp(avail);
      setWalletBalance(Math.max(0, Number(data.walletBalanceToman ?? 0)));
      setTomanPerXp(Math.max(1, Number(data.tomanPerXp ?? 100)));
      setMinXp(minReq);

      setXpInput((prev) => {
        if (prev) return prev;
        return avail >= minReq ? String(minReq) : "";
      });
    } catch (err: unknown) {
      setMsg({
        text:
          err instanceof Error
            ? err.message
            : "خطا در بارگذاری وضعیت تبدیل XP.",
        type: "err",
      });
    } finally {
      setLoading(false);
    }
  }, [actorProfileId, athleteId]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const numericXp = Math.max(0, Math.round(Number(xpInput || 0)));
  const previewToman = numericXp * tomanPerXp;
  const canConvert =
    !submitting &&
    numericXp >= minXp &&
    numericXp <= availableXp &&
    previewToman > 0;

  async function handleConvert(e: React.FormEvent) {
    e.preventDefault();
    if (!canConvert) return;

    setSubmitting(true);
    setMsg(null);
    try {
      const res = await fetch("/api/wallet/convert-xp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          athleteId,
          xpToConvert: numericXp,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "تبدیل امتیاز XP انجام نشد.");
      }

      const nextAvail = Math.max(0, Number(data?.availableXp ?? 0));
      const nextWallet = Math.max(0, Number(data?.walletBalanceAfter ?? 0));
      const credited = Math.max(0, Number(data?.creditedToman ?? previewToman));

      setAvailableXp(nextAvail);
      setWalletBalance(nextWallet);
      setXpInput(nextAvail >= minXp ? String(Math.min(nextAvail, minXp)) : "");
      setMsg({
        text: `${numericXp.toLocaleString("fa-IR")} XP به ${credited.toLocaleString("fa-IR")} تومان در کیف پول تبدیل شد.`,
        type: "ok",
      });
      onConverted?.();
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در تبدیل امتیاز XP.",
        type: "err",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div className="flex items-center gap-2 font-black text-slate-900">
          <Sparkles className="h-4 w-4 text-amber-500 shrink-0" />
          <span>
            تبدیل امتیاز XP به کیف پول
            {athleteName ? ` — ${athleteName}` : ""}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 font-black">
          <span className="rounded-xl bg-amber-50 border border-amber-200 text-amber-950 px-2.5 py-1">
            قابل تبدیل: {availableXp.toLocaleString("fa-IR")} XP
          </span>
          <span className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 px-2.5 py-1">
            کیف پول: {walletBalance.toLocaleString("fa-IR")} تومان
          </span>
        </div>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 font-bold ${
            msg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          {msg.type === "ok" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-4 text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بررسی امتیاز قابل تبدیل...</span>
        </div>
      ) : availableXp < minXp ? (
        <div className="rounded-xl bg-slate-50 py-3.5 px-3 text-center font-bold text-slate-500">
          حداقل امتیاز برای تبدیل {minXp.toLocaleString("fa-IR")} XP است. (موجودی فعلی: {availableXp.toLocaleString("fa-IR")} XP)
        </div>
      ) : (
        <form onSubmit={handleConvert} className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <span>
              نرخ فعلی: هر ۱ XP = {tomanPerXp.toLocaleString("fa-IR")} تومان
            </span>
            <div className="flex items-center gap-1.5">
              {[50, 100].map((preset) =>
                availableXp >= preset ? (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setXpInput(String(preset))}
                    className="rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2 py-0.5 font-bold text-slate-700"
                  >
                    {preset.toLocaleString("fa-IR")} XP
                  </button>
                ) : null
              )}
              <button
                type="button"
                onClick={() => setXpInput(String(availableXp))}
                className="rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 px-2 py-0.5 font-black text-amber-950"
              >
                همه ({availableXp.toLocaleString("fa-IR")})
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="number"
              dir="ltr"
              min={minXp}
              max={availableXp}
              step={1}
              value={xpInput}
              onChange={(e) => setXpInput(e.target.value)}
              placeholder={`حداقل ${minXp} XP`}
              className="w-full sm:w-40 rounded-xl border border-slate-300 bg-white px-3 py-2 font-black text-left outline-none focus:border-amber-500"
            />

            <div className="flex-1 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 font-bold text-slate-700 flex items-center justify-between">
              <span>معادل واریزی:</span>
              <strong className="text-emerald-800 font-black">
                {previewToman.toLocaleString("fa-IR")} تومان
              </strong>
            </div>

            <button
              type="submit"
              disabled={!canConvert}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 px-4 py-2 font-black transition disabled:opacity-40"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowLeftRight className="h-4 w-4" />
              )}
              <span>{submitting ? "در حال تبدیل..." : "تبدیل به کیف پول"}</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
