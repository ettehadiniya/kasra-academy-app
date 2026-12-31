"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  CheckCircle2,
  XCircle,
  Loader2,
  RefreshCw,
  Wallet,
  ReceiptText,
  AlertCircle,
} from "lucide-react";

interface TopupRequestRow {
  id: string;
  profile_id: string;
  amount: number;
  receipt_ref: string | null;
  status: "pending" | "approved" | "rejected" | string;
  note?: string | null;
  created_at: string;
  profiles?: { full_name?: string | null; phone?: string | null } | null;
}

export default function AdminWalletTopupsTab() {
  const [rows, setRows] = useState<TopupRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "pending" | "approved" | "rejected">("pending");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setMsg(null);
    const { data, error } = await supabase
      .from("wallet_topup_requests")
      .select("id, profile_id, amount, receipt_ref, status, note, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      setMsg({ type: "err", text: "خطا در دریافت درخواست‌ها: " + error.message });
      setLoading(false);
      return;
    }

    const list = (data || []) as TopupRequestRow[];

    // دریافت نام و شماره کاربران برای نمایش خوانا
    const profileIds = Array.from(new Set(list.map((r) => r.profile_id).filter(Boolean)));
    if (profileIds.length > 0) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, full_name, phone")
        .in("id", profileIds);

      const map: Record<string, { full_name?: string | null; phone?: string | null }> = {};
      for (const p of (profs || []) as Array<{
        id: string;
        full_name?: string | null;
        phone?: string | null;
      }>) {
        map[p.id] = { full_name: p.full_name, phone: p.phone };
      }

      for (const r of list) {
        r.profiles = map[r.profile_id] || null;
      }
    }

    setRows(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const filteredRows = useMemo(() => {
    if (filter === "all") return rows;
    return rows.filter((r) => r.status === filter);
  }, [rows, filter]);

  async function handleApprove(row: TopupRequestRow) {
    if (actingId || row.status !== "pending") return;
    const ok = window.confirm(
      `آیا شارژ کیف پول به مبلغ ${Number(row.amount || 0).toLocaleString("fa-IR")} تومان برای «${
        row.profiles?.full_name || "کاربر"
      }» تأیید و اعمال شود؟`
    );
    if (!ok) return;

    setActingId(row.id);
    setMsg(null);

    try {
      // ۱. ثبت تراکنش مثبت شارژ در جدول wallet_transactions
      const { error: txErr } = await supabase.from("wallet_transactions").insert({
        profile_id: row.profile_id,
        amount: Math.abs(Math.round(Number(row.amount || 0))),
        tx_type: "topup",
        description: `تأیید شارژ کیف پول — کد پیگیری: ${row.receipt_ref || "نامشخص"}`,
        reference_id: row.id,
      });

      if (txErr) {
        throw new Error("خطا در ثبت تراکنش شارژ: " + txErr.message);
      }

      // ۲. تغییر وضعیت درخواست به approved
      const { error: upErr } = await supabase
        .from("wallet_topup_requests")
        .update({ status: "approved" })
        .eq("id", row.id);

      if (upErr) {
        throw new Error("تراکنش ثبت شد اما تغییر وضعیت ناموفق بود: " + upErr.message);
      }

      setRows((prev) =>
        prev.map((item) => (item.id === row.id ? { ...item, status: "approved" } : item))
      );
      setMsg({
        type: "ok",
        text: `شارژ ${Number(row.amount || 0).toLocaleString("fa-IR")} تومان با موفقیت اعمال شد.`,
      });
    } catch (err: unknown) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در تأیید درخواست شارژ.",
      });
    } finally {
      setActingId(null);
    }
  }

  async function handleReject(row: TopupRequestRow) {
    if (actingId || row.status !== "pending") return;
    if (!window.confirm("آیا این درخواست شارژ رد شود؟")) return;

    setActingId(row.id);
    setMsg(null);

    const { error } = await supabase
      .from("wallet_topup_requests")
      .update({ status: "rejected" })
      .eq("id", row.id);

    if (error) {
      setMsg({ type: "err", text: "خطا در رد درخواست: " + error.message });
    } else {
      setRows((prev) =>
        prev.map((item) => (item.id === row.id ? { ...item, status: "rejected" } : item))
      );
      setMsg({ type: "ok", text: "درخواست شارژ رد شد." });
    }
    setActingId(null);
  }

  return (
    <section dir="rtl" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: "pending", label: "در انتظار بررسی" },
              { key: "approved", label: "تأییدشده" },
              { key: "rejected", label: "ردشده" },
              { key: "all", label: "همه" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilter(t.key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                filter === t.key
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void loadRequests()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          بروزرسانی
        </button>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold ${
            msg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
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
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-10 text-xs font-bold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          در حال دریافت درخواست‌های شارژ کیف پول...
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs font-bold text-slate-500">
          <Wallet className="mx-auto mb-2 h-8 w-8 text-slate-300" />
          درخواستی در این وضعیت وجود ندارد.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredRows.map((row) => {
            const busy = actingId === row.id;
            return (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-slate-900">
                      {row.profiles?.full_name || "کاربر"}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                        row.status === "approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : row.status === "rejected"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {row.status === "approved"
                        ? "تأییدشده"
                        : row.status === "rejected"
                        ? "ردشده"
                        : "در انتظار بررسی"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="font-black text-emerald-700">
                      {Number(row.amount || 0).toLocaleString("fa-IR")} تومان
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800">
                      <ReceiptText className="h-3 w-3 text-slate-500" />
                      receipt_ref: {row.receipt_ref || "—"}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(row.created_at).toLocaleDateString("fa-IR")}
                    </span>
                  </div>

                  {row.note && (
                    <p className="text-[11px] text-slate-500">توضیح: {row.note}</p>
                  )}
                </div>

                {row.status === "pending" && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleApprove(row)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-black text-white transition disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      تأیید و شارژ
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReject(row)}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-2 text-xs font-bold text-rose-800 transition disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      رد
                    </button>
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
