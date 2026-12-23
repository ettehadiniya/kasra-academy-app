"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { normalizeIranPhoneForSms, resolveMediaUrl } from "@/lib/media";

export interface AdminOperationsAccordionsProps {
  actorProfileId: string;
}

type SectionKey =
  | "debtors"
  | "receipts"
  | "classes"
  | "placements"
  | "locked_sessions";

interface DebtorRow {
  enrollment_id: string;
  athlete_id: string;
  athlete_name: string;
  phone: string | null;
  class_title: string;
  tuition_amount: number;
  discount_amount: number;
  paid_amount: number;
  remaining: number;
}

interface ReceiptRow {
  id: string;
  athlete_id: string;
  athlete_name: string;
  amount: number;
  status: string;
  tracking_code: string | null;
  receipt_date_jalali: string | null;
  receipt_url: string | null;
  receipt_path: string | null;
  admin_note: string | null;
  created_at: string;
}

interface ClassFinancialRow {
  class_id: string;
  class_code: string;
  class_title: string;
  capacity: number;
  enrolled_count: number;
  total_collected_tuition: number;
  total_outstanding_tuition: number;
}

interface PlacementRow {
  id: string;
  applicant_name?: string | null;
  full_name?: string | null;
  athlete_name?: string | null;
  parent_phone?: string | null;
  phone?: string | null;
  age?: number | null;
  status?: string | null;
  created_at?: string | null;
}

interface LockedSessionRow {
  id: string;
  class_id: string;
  class_title: string;
  session_number: number;
  closed_by_name: string;
  summary_note: string | null;
  closed_at: string | null;
}

function formatToman(value: number): string {
  return `${Number(value || 0).toLocaleString("fa-IR")} تومان`;
}

function formatTehranDateTime(iso?: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

function formatPlacementStatus(status?: string | null) {
  switch (status) {
    case "contacted":
      return { label: "تماس گرفته شد", cls: "bg-sky-600 text-white" };
    case "completed":
      return { label: "انجام شد", cls: "bg-emerald-600 text-white" };
    default:
      return { label: "جدید", cls: "bg-amber-600 text-white" };
  }
}

export default function AdminOperationsAccordions({
  actorProfileId,
}: AdminOperationsAccordionsProps) {
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    debtors: false,
    receipts: false,
    classes: false,
    placements: false,
    locked_sessions: false,
  });

  // KPIهای سبک هدر (در لحظه ورود لود می‌شوند)
  const [kpi, setKpi] = useState({
    debtorsCount: 0,
    debtorsTotal: 0,
    receiptsPendingCount: 0,
    receiptsTotalCount: 0,
    receiptsVerifiedAmount: 0,
    classesCount: 0,
    classesEnrolled: 0,
    classesCapacity: 0,
    classesCollected: 0,
    classesOutstanding: 0,
    placementsTotal: 0,
    placementsPending: 0,
    lockedSessionsCount: 0,
  });

  // داده‌های کامل هر بخش (فقط هنگام باز شدن لود می‌شوند)
  const [debtors, setDebtors] = useState<DebtorRow[] | null>(null);
  const [receipts, setReceipts] = useState<ReceiptRow[] | null>(null);
  const [classesData, setClassesData] = useState<ClassFinancialRow[] | null>(
    null
  );
  const [placements, setPlacements] = useState<PlacementRow[] | null>(null);
  const [lockedSessions, setLockedSessions] = useState<
    LockedSessionRow[] | null
  >(null);

  const [loadingSection, setLoadingSection] = useState<
    Record<SectionKey, boolean>
  >({
    debtors: false,
    receipts: false,
    classes: false,
    placements: false,
    locked_sessions: false,
  });

  const [drafts, setDrafts] = useState<
    Record<string, { amount: string; tracking_code: string; admin_note: string }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [placementBusyId, setPlacementBusyId] = useState<string | null>(null);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // ۱. لود سریع و موازی فقط KPIهای هدر
  const loadHeaderKpis = useCallback(async () => {
    const [enrRes, payRes, clsRes, plcRes, lockRes] = await Promise.all([
      supabase
        .from("enrollments")
        .select("tuition_amount, discount_amount, paid_amount, payment_status")
        .eq("enrollment_status", "active"),
      supabase.from("tuition_payments").select("amount, status"),
      supabase
        .from("class_financial_summary_view")
        .select(
          "class_id, capacity, enrolled_count, total_collected_tuition, total_outstanding_tuition"
        ),
      supabase.from("placement_requests").select("id, status"),
      supabase
        .from("class_session_closures")
        .select("id", { count: "exact", head: true })
        .eq("is_locked", true),
    ]);

    let debtorsCount = 0;
    let debtorsTotal = 0;
    for (const e of enrRes.data ?? []) {
      const status = String(e.payment_status || "unpaid");
      if (status === "paid" || status === "exempt") continue;
      const rem = Math.max(
        0,
        Number(e.tuition_amount || 0) -
          Number(e.discount_amount || 0) -
          Number(e.paid_amount || 0)
      );
      if (rem > 0) {
        debtorsCount += 1;
        debtorsTotal += rem;
      }
    }

    const payRows = payRes.data ?? [];
    const receiptsPendingCount = payRows.filter(
      (p) => p.status === "pending"
    ).length;
    const receiptsVerifiedAmount = payRows
      .filter((p) => p.status === "verified" || p.status === "approved")
      .reduce((s, p) => s + Number(p.amount || 0), 0);

    const clsRows = (clsRes.data ?? []) as Array<{
      capacity: number;
      enrolled_count: number;
      total_collected_tuition: number;
      total_outstanding_tuition: number;
    }>;

    const plcRows = plcRes.error ? [] : (plcRes.data ?? []);
    const placementsPending = plcRows.filter(
      (r: { status?: string | null }) =>
        !r.status || r.status === "pending" || r.status === "new"
    ).length;

    setKpi({
      debtorsCount,
      debtorsTotal,
      receiptsPendingCount,
      receiptsTotalCount: payRows.length,
      receiptsVerifiedAmount,
      classesCount: clsRows.length,
      classesEnrolled: clsRows.reduce(
        (s, c) => s + Number(c.enrolled_count || 0),
        0
      ),
      classesCapacity: clsRows.reduce((s, c) => s + Number(c.capacity || 0), 0),
      classesCollected: clsRows.reduce(
        (s, c) => s + Number(c.total_collected_tuition || 0),
        0
      ),
      classesOutstanding: clsRows.reduce(
        (s, c) => s + Number(c.total_outstanding_tuition || 0),
        0
      ),
      placementsTotal: plcRows.length,
      placementsPending,
      lockedSessionsCount: lockRes.error ? 0 : (lockRes.count ?? 0),
    });
  }, []);

  useEffect(() => {
    void loadHeaderKpis();
  }, [loadHeaderKpis]);

  // ۲. توابع لود تنبل هر بخش هنگام باز شدن
  const loadDebtors = useCallback(async () => {
    setLoadingSection((prev) => ({ ...prev, debtors: true }));
    const { data: enrRows } = await supabase
      .from("enrollments")
      .select(
        "id, athlete_id, class_id, tuition_amount, discount_amount, paid_amount, payment_status"
      )
      .eq("enrollment_status", "active");

    const filtered = (enrRows ?? [])
      .map((e) => {
        const rem = Math.max(
          0,
          Number(e.tuition_amount || 0) -
            Number(e.discount_amount || 0) -
            Number(e.paid_amount || 0)
        );
        return { ...e, remaining: rem };
      })
      .filter(
        (e) =>
          e.remaining > 0 &&
          e.payment_status !== "paid" &&
          e.payment_status !== "exempt"
      );

    const athleteIds = Array.from(new Set(filtered.map((e) => e.athlete_id)));
    const classIds = Array.from(
      new Set(filtered.map((e) => e.class_id).filter(Boolean))
    );

    const [profRes, clsRes] = await Promise.all([
      athleteIds.length
        ? supabase
            .from("profiles")
            .select("id, full_name, phone")
            .in("id", athleteIds)
        : Promise.resolve({ data: [] }),
      classIds.length
        ? supabase.from("classes").select("id, title").in("id", classIds)
        : Promise.resolve({ data: [] }),
    ]);

    const profMap = new Map(
      (profRes.data ?? []).map(
        (p: { id: string; full_name: string; phone: string | null }) => [
          p.id,
          p,
        ]
      )
    );
    const clsMap = new Map(
      (clsRes.data ?? []).map((c: { id: string; title: string }) => [
        c.id,
        c.title,
      ])
    );

    const rows: DebtorRow[] = filtered
      .map((e) => {
        const prof = profMap.get(e.athlete_id);
        return {
          enrollment_id: e.id,
          athlete_id: e.athlete_id,
          athlete_name: prof?.full_name || "ورزشکار",
          phone: prof?.phone || null,
          class_title: clsMap.get(e.class_id) || "—",
          tuition_amount: Number(e.tuition_amount || 0),
          discount_amount: Number(e.discount_amount || 0),
          paid_amount: Number(e.paid_amount || 0),
          remaining: e.remaining,
        };
      })
      .sort((a, b) => b.remaining - a.remaining);

    setDebtors(rows);
    setLoadingSection((prev) => ({ ...prev, debtors: false }));
  }, []);

  const loadReceipts = useCallback(async () => {
    setLoadingSection((prev) => ({ ...prev, receipts: true }));
    const { data: payRows } = await supabase
      .from("tuition_payments")
      .select(
        "id, athlete_id, amount, status, tracking_code, receipt_date_jalali, receipt_url, receipt_path, admin_note, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(80);

    const list = payRows ?? [];
    const athleteIds = Array.from(new Set(list.map((p) => p.athlete_id)));
    const { data: profRows } = athleteIds.length
      ? await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", athleteIds)
      : { data: [] };

    const profMap = new Map(
      (profRows ?? []).map((p: { id: string; full_name: string }) => [
        p.id,
        p.full_name,
      ])
    );

    const mapped: ReceiptRow[] = list.map((p) => ({
      ...p,
      athlete_name: profMap.get(p.athlete_id) || "ورزشکار",
    }));

    const nextDrafts: Record<
      string,
      { amount: string; tracking_code: string; admin_note: string }
    > = {};
    for (const r of mapped) {
      nextDrafts[r.id] = {
        amount: String(r.amount ?? ""),
        tracking_code: r.tracking_code ?? "",
        admin_note: r.admin_note ?? "",
      };
    }

    setDrafts(nextDrafts);
    setReceipts(mapped);
    setLoadingSection((prev) => ({ ...prev, receipts: false }));
  }, []);

  const loadClasses = useCallback(async () => {
    setLoadingSection((prev) => ({ ...prev, classes: true }));
    const { data } = await supabase
      .from("class_financial_summary_view")
      .select("*")
      .order("class_code", { ascending: true });
    setClassesData((data ?? []) as ClassFinancialRow[]);
    setLoadingSection((prev) => ({ ...prev, classes: false }));
  }, []);

  const loadPlacements = useCallback(async () => {
    setLoadingSection((prev) => ({ ...prev, placements: true }));
    const { data } = await supabase
      .from("placement_requests")
      .select("id, applicant_name, parent_phone, age, status, created_at")
      .order("created_at", { ascending: false })
      .limit(50);
    setPlacements((data ?? []) as PlacementRow[]);
    setLoadingSection((prev) => ({ ...prev, placements: false }));
  }, []);

  const loadLockedSessions = useCallback(async () => {
    setLoadingSection((prev) => ({ ...prev, locked_sessions: true }));
    const { data: lockRows } = await supabase
      .from("class_session_closures")
      .select("id, class_id, session_number, closed_by, summary_note, closed_at")
      .eq("is_locked", true)
      .order("closed_at", { ascending: false })
      .limit(60);

    const list = (lockRows ?? []) as Array<{
      id: string;
      class_id: string;
      session_number: number;
      closed_by: string | null;
      summary_note: string | null;
      closed_at: string | null;
    }>;

    const classIds = Array.from(new Set(list.map((r) => r.class_id)));
    const closerIds = Array.from(
      new Set(
        list.map((r) => r.closed_by).filter((id): id is string => Boolean(id))
      )
    );

    const [clsRes, profRes] = await Promise.all([
      classIds.length
        ? supabase.from("classes").select("id, title").in("id", classIds)
        : Promise.resolve({ data: [] }),
      closerIds.length
        ? supabase.from("profiles").select("id, full_name").in("id", closerIds)
        : Promise.resolve({ data: [] }),
    ]);

    const clsMap = new Map(
      (clsRes.data ?? []).map((c: { id: string; title: string }) => [
        c.id,
        c.title,
      ])
    );
    const profMap = new Map(
      (profRes.data ?? []).map((p: { id: string; full_name: string }) => [
        p.id,
        p.full_name,
      ])
    );

    const mapped: LockedSessionRow[] = list.map((r) => ({
      id: r.id,
      class_id: r.class_id,
      class_title: clsMap.get(r.class_id) || "کلاس",
      session_number: r.session_number,
      closed_by_name: r.closed_by ? profMap.get(r.closed_by) || "مربی" : "—",
      summary_note: r.summary_note,
      closed_at: r.closed_at,
    }));

    setLockedSessions(mapped);
    setLoadingSection((prev) => ({ ...prev, locked_sessions: false }));
  }, []);

  async function handleRefreshAll() {
    setRefreshingAll(true);
    const tasks: Promise<unknown>[] = [loadHeaderKpis()];
    if (openSections.debtors) tasks.push(loadDebtors());
    if (openSections.receipts) tasks.push(loadReceipts());
    if (openSections.classes) tasks.push(loadClasses());
    if (openSections.placements) tasks.push(loadPlacements());
    if (openSections.locked_sessions) tasks.push(loadLockedSessions());
    await Promise.all(tasks);
    setRefreshingAll(false);
    setToast({ type: "ok", text: "آمار و لیست‌های باز به‌روزرسانی شدند." });
  }

  function toggleSection(key: SectionKey) {
    const willOpen = !openSections[key];
    setOpenSections((prev) => ({ ...prev, [key]: willOpen }));
    if (!willOpen) return;

    if (key === "debtors" && debtors === null) void loadDebtors();
    if (key === "receipts" && receipts === null) void loadReceipts();
    if (key === "classes" && classesData === null) void loadClasses();
    if (key === "placements" && placements === null) void loadPlacements();
    if (key === "locked_sessions" && lockedSessions === null) {
      void loadLockedSessions();
    }
  }

  // ۳. ذخیره ویرایش مبلغ / کد پیگیری / وضعیت رسید
  async function handleSaveReceipt(
    paymentId: string,
    overrideStatus?: "verified" | "rejected" | "pending"
  ) {
    const draft = drafts[paymentId];
    if (!draft) return;

    setSavingId(paymentId);
    setToast(null);
    try {
      const res = await fetch(`/api/admin/tuition-payments/${paymentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          amount: draft.amount,
          tracking_code: draft.tracking_code,
          admin_note: draft.admin_note,
          ...(overrideStatus ? { status: overrideStatus } : {}),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({ type: "err", text: data.error || "خطا در ذخیره رسید" });
        return;
      }

      if (data.payment) {
        setReceipts((prev) =>
          prev
            ? prev.map((r) =>
                r.id === paymentId
                  ? {
                      ...r,
                      amount: data.payment.amount,
                      status: data.payment.status,
                      tracking_code: data.payment.tracking_code,
                      admin_note: data.payment.admin_note,
                    }
                  : r
              )
            : prev
        );
      }

      setToast({
        type: "ok",
        text: "تغییرات رسید ذخیره و مانده شهریه ورزشکار به‌روزرسانی شد.",
      });
      void loadHeaderKpis();
      if (openSections.classes) {
        void loadClasses();
      }
      if (openSections.debtors) {
        void loadDebtors();
      }
    } catch {
      setToast({ type: "err", text: "خطا در ارتباط با سرور" });
    } finally {
      setSavingId(null);
    }
  }

  // ۴. مدیریت درخواست‌های تعیین سطح (تماس گرفته شد / انجام شد / حذف)
  async function handleUpdatePlacementStatus(
    id: string,
    newStatus: "contacted" | "completed"
  ) {
    setPlacementBusyId(id);
    setToast(null);
    const { error } = await supabase
      .from("placement_requests")
      .update({ status: newStatus })
      .eq("id", id);

    if (error) {
      setToast({
        type: "err",
        text: "خطا در تغییر وضعیت درخواست: " + error.message,
      });
    } else {
      setPlacements((prev) =>
        prev
          ? prev.map((p) => (p.id === id ? { ...p, status: newStatus } : p))
          : prev
      );
      setToast({
        type: "ok",
        text:
          newStatus === "contacted"
            ? "وضعیت درخواست به «تماس گرفته شد» تغییر یافت."
            : "وضعیت درخواست به «انجام شد» تغییر یافت.",
      });
      void loadHeaderKpis();
    }
    setPlacementBusyId(null);
  }

  async function handleDeletePlacement(id: string, name: string) {
    const ok = window.confirm(
      `آیا از حذف درخواست تعیین سطح «${name}» مطمئن هستید؟`
    );
    if (!ok) return;

    setPlacementBusyId(id);
    setToast(null);
    const { error } = await supabase
      .from("placement_requests")
      .delete()
      .eq("id", id);

    if (error) {
      setToast({
        type: "err",
        text: "خطا در حذف درخواست: " + error.message,
      });
    } else {
      setPlacements((prev) => (prev ? prev.filter((p) => p.id !== id) : prev));
      setToast({
        type: "ok",
        text: `درخواست «${name}» با موفقیت حذف شد.`,
      });
      void loadHeaderKpis();
    }
    setPlacementBusyId(null);
  }

  // ۵. بازگشایی اضطراری پرونده جلسه قفل‌شده با یک کلیک
  async function handleUnlockSession(row: LockedSessionRow) {
    setUnlockingId(row.id);
    setToast(null);
    try {
      const res = await fetch("/api/coach/sessions/close", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          classId: row.class_id,
          sessionNumber: row.session_number,
          isLocked: false,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setToast({
          type: "err",
          text: data.error || "خطا در بازگشایی پرونده جلسه.",
        });
        return;
      }

      setLockedSessions((prev) =>
        prev ? prev.filter((item) => item.id !== row.id) : prev
      );
      setKpi((prev) => ({
        ...prev,
        lockedSessionsCount: Math.max(0, prev.lockedSessionsCount - 1),
      }));
      setToast({
        type: "ok",
        text: `پرونده جلسه ${row.session_number.toLocaleString("fa-IR")} کلاس «${row.class_title}» با موفقیت بازگشایی شد.`,
      });
    } catch {
      setToast({ type: "err", text: "خطا در ارتباط با سرور." });
    } finally {
      setUnlockingId(null);
    }
  }

  const occupancyPct =
    kpi.classesCapacity > 0
      ? Math.round((kpi.classesEnrolled / kpi.classesCapacity) * 100)
      : 0;

  const manualVsReceiptsDiff = Math.max(
    0,
    kpi.classesCollected - kpi.receiptsVerifiedAmount
  );

  return (
    <div dir="rtl" className="space-y-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-xs font-bold text-slate-600">
          عملیات سریع مالی، تعیین سطح و جلسات
        </span>
        <button
          type="button"
          disabled={refreshingAll}
          onClick={() => void handleRefreshAll()}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {refreshingAll ? "در حال بروزرسانی..." : "به‌روزرسانی آمار"}
        </button>
      </div>

      {toast && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs font-medium ${
            toast.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* ۱. آکاردئون لیست بدهکاران */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => toggleSection("debtors")}
          className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3.5 text-right hover:bg-slate-50"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900">
              لیست بدهکاران شهریه
            </span>
            <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 border border-rose-200">
              {kpi.debtorsCount.toLocaleString("fa-IR")} نفر
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="font-bold text-rose-700">
              جمع مانده: {formatToman(kpi.debtorsTotal)}
            </span>
            <span className="text-slate-400">
              {openSections.debtors ? "▲" : "▼"}
            </span>
          </div>
        </button>

        {openSections.debtors && (
          <div className="border-t border-slate-100 p-4">
            {loadingSection.debtors ? (
              <p className="text-xs text-slate-400">در حال دریافت لیست بدهکاران...</p>
            ) : !debtors || debtors.length === 0 ? (
              <p className="text-xs text-emerald-700">بدهکار فعالی وجود ندارد.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pl-2">ورزشکار</th>
                      <th className="py-2 pl-2">کلاس</th>
                      <th className="py-2 pl-2">پرداختی</th>
                      <th className="py-2">مانده</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {debtors.map((d) => (
                      <tr key={d.enrollment_id}>
                        <td className="py-2 pl-2 font-semibold text-slate-800">
                          {d.athlete_name}
                          {d.phone && (
                            <span className="mr-1.5 text-[11px] font-normal text-slate-400">
                              ({d.phone})
                            </span>
                          )}
                        </td>
                        <td className="py-2 pl-2 text-slate-600">{d.class_title}</td>
                        <td className="py-2 pl-2 text-emerald-700">
                          {formatToman(d.paid_amount)}
                        </td>
                        <td className="py-2 font-bold text-rose-700">
                          {formatToman(d.remaining)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ۲. آکاردئون پرداخت‌ها و رسیدهای شهریه (جمع فقط برای تأییدشده‌ها) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => toggleSection("receipts")}
          className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3.5 text-right hover:bg-slate-50"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900">
              پرداخت‌ها و رسیدهای شهریه
            </span>
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-200">
              {kpi.receiptsPendingCount.toLocaleString("fa-IR")} در انتظار
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600">
              کل: {kpi.receiptsTotalCount.toLocaleString("fa-IR")}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="font-bold text-emerald-700">
              جمع رسیدهای تأییدشده: {formatToman(kpi.receiptsVerifiedAmount)}
            </span>
            <span className="text-slate-400">
              {openSections.receipts ? "▲" : "▼"}
            </span>
          </div>
        </button>

        {openSections.receipts && (
          <div className="border-t border-slate-100 p-4 space-y-3">
            <p className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-600">
              این جمع فقط شامل رسیدهای ثبت‌شده و تأییدشده در جدول پرداخت‌هاست؛ تسویه‌های دستی ثبت‌شده در ثبت‌نام‌ها در این عدد لحاظ نمی‌شوند.
            </p>
            {loadingSection.receipts ? (
              <p className="text-xs text-slate-400">در حال دریافت رسیدها...</p>
            ) : !receipts || receipts.length === 0 ? (
              <p className="text-xs text-slate-400">رسیدی ثبت نشده است.</p>
            ) : (
              <div className="space-y-3">
                {receipts.map((r) => {
                  const d = drafts[r.id] || {
                    amount: String(r.amount),
                    tracking_code: r.tracking_code || "",
                    admin_note: r.admin_note || "",
                  };
                  const isBusy = savingId === r.id;
                  const isVerified =
                    r.status === "verified" || r.status === "approved";
                  const rawReceipt = (r.receipt_url || r.receipt_path || "").trim();
                  const receiptHref = rawReceipt
                    ? resolveMediaUrl(rawReceipt) || rawReceipt
                    : null;

                  return (
                    <div
                      key={r.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs"
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-slate-900">
                          {r.athlete_name}
                          {r.receipt_date_jalali && (
                            <span className="mr-2 font-normal text-slate-500">
                              تاریخ: {r.receipt_date_jalali}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {receiptHref && (
                            <a
                              href={receiptHref}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                            >
                              مشاهده تصویر رسید
                            </a>
                          )}
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              isVerified
                                ? "bg-emerald-100 text-emerald-800"
                                : r.status === "rejected"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {isVerified
                              ? "تأیید شده"
                              : r.status === "rejected"
                              ? "رد شده"
                              : "در انتظار"}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={d.amount}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [r.id]: { ...d, amount: e.target.value },
                            }))
                          }
                          placeholder="مبلغ (تومان)"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={d.tracking_code}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [r.id]: { ...d, tracking_code: e.target.value },
                            }))
                          }
                          placeholder="شماره پیگیری"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={d.admin_note}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [r.id]: { ...d, admin_note: e.target.value },
                            }))
                          }
                          placeholder="یادداشت مدیر (اختیاری)"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSaveReceipt(r.id, "verified")}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          تأیید و ذخیره
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSaveReceipt(r.id, "rejected")}
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                        >
                          رد رسید
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSaveReceipt(r.id)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                        >
                          {isBusy ? "در حال ذخیره..." : "ذخیره ویرایش مبلغ/کدپیگیری"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ۳. آکاردئون وضعیت ظرفیت و مالی کلاس‌ها (زنده از دیتابیس) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => toggleSection("classes")}
          className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3.5 text-right hover:bg-slate-50"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900">
              وضعیت ظرفیت و مالی کلاس‌ها (زنده)
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {kpi.classesCount.toLocaleString("fa-IR")} کلاس • اشغال{" "}
              {occupancyPct.toLocaleString("fa-IR")}%
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-emerald-700">
              وصولی ثبت‌نام‌ها (شامل تسویه دستی):{" "}
              {formatToman(kpi.classesCollected)}
            </span>
            <span className="font-semibold text-rose-700">
              مطالبات: {formatToman(kpi.classesOutstanding)}
            </span>
            <span className="text-slate-400">
              {openSections.classes ? "▲" : "▼"}
            </span>
          </div>
        </button>

        {openSections.classes && (
          <div className="border-t border-slate-100 p-4 space-y-3">
            {manualVsReceiptsDiff > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-950">
                اختلاف {formatToman(manualVsReceiptsDiff)} با «جمع رسیدهای تأییدشده» ناشی از تسویه‌های دستی ثبت‌شده در بخش مدیریت شهریه (بدون ردیف رسید) است و خطا محسوب نمی‌شود.
              </div>
            )}
            {loadingSection.classes ? (
              <p className="text-xs text-slate-400">در حال دریافت اطلاعات کلاس‌ها...</p>
            ) : !classesData || classesData.length === 0 ? (
              <p className="text-xs text-slate-400">کلاس فعالی یافت نشد.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pl-2">کلاس</th>
                      <th className="py-2 pl-2">ظرفیت / ثبت‌نام</th>
                      <th className="py-2 pl-2">وصولی ثبت‌نام‌ها (دستی + رسید)</th>
                      <th className="py-2">مطالبات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classesData.map((c) => {
                      const over = c.enrolled_count > c.capacity;
                      return (
                        <tr key={c.class_id}>
                          <td className="py-2 pl-2 font-semibold text-slate-800">
                            {c.class_title}
                          </td>
                          <td className="py-2 pl-2">
                            <span
                              className={`rounded-full px-2 py-0.5 font-semibold ${
                                over
                                  ? "bg-rose-50 text-rose-700"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {c.enrolled_count.toLocaleString("fa-IR")} /{" "}
                              {c.capacity.toLocaleString("fa-IR")}
                            </span>
                          </td>
                          <td className="py-2 pl-2 font-medium text-emerald-700">
                            {formatToman(c.total_collected_tuition)}
                          </td>
                          <td className="py-2 font-bold text-rose-700">
                            {formatToman(c.total_outstanding_tuition)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ۴. آکاردئون درخواست‌های تعیین سطح (با تمام امکانات تماس، تغییر وضعیت و حذف) */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => toggleSection("placements")}
          className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3.5 text-right hover:bg-slate-50"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900">
              درخواست‌های تعیین سطح
            </span>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 border border-indigo-200">
              {kpi.placementsPending.toLocaleString("fa-IR")} جدید
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-600">
              کل درخواست‌ها: {kpi.placementsTotal.toLocaleString("fa-IR")}
            </span>
            <span className="text-slate-400">
              {openSections.placements ? "▲" : "▼"}
            </span>
          </div>
        </button>

        {openSections.placements && (
          <div className="border-t border-slate-100 p-4">
            {loadingSection.placements ? (
              <p className="text-xs text-slate-400">در حال دریافت درخواست‌ها...</p>
            ) : !placements || placements.length === 0 ? (
              <p className="text-xs text-slate-400">
                هنوز درخواستی از صفحه اول ثبت نشده است.
              </p>
            ) : (
              <div className="space-y-2.5">
                {placements.map((p) => {
                  const st = formatPlacementStatus(p.status);
                  const displayName =
                    p.applicant_name || p.full_name || p.athlete_name || "متقاضی";
                  const rawPhone = p.parent_phone || p.phone || "";
                  const cleanPhone = normalizeIranPhoneForSms(rawPhone);
                  const isBusy = placementBusyId === p.id;

                  return (
                    <div
                      key={p.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-amber-50/60 p-3 text-xs border border-amber-200/60"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-800">
                            {displayName}{" "}
                            {p.age ? `(${p.age.toLocaleString("fa-IR")} ساله)` : ""}
                          </span>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${st.cls}`}
                          >
                            {st.label}
                          </span>
                        </div>
                        {(cleanPhone || rawPhone) && (
                          <a
                            href={`tel:${cleanPhone || rawPhone}`}
                            dir="ltr"
                            className="mt-1 inline-block text-slate-600 hover:text-rose-800 font-medium"
                          >
                            {cleanPhone || rawPhone}
                          </a>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {p.status !== "contacted" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleUpdatePlacementStatus(p.id, "contacted")
                            }
                            className="rounded-lg bg-sky-100 hover:bg-sky-200 px-2.5 py-1.5 text-[11px] font-bold text-sky-900 transition disabled:opacity-50"
                          >
                            تماس گرفته شد
                          </button>
                        )}
                        {p.status !== "completed" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleUpdatePlacementStatus(p.id, "completed")
                            }
                            className="rounded-lg bg-emerald-100 hover:bg-emerald-200 px-2.5 py-1.5 text-[11px] font-bold text-emerald-900 transition disabled:opacity-50"
                          >
                            انجام شد
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleDeletePlacement(p.id, displayName)
                          }
                          className="rounded-lg bg-rose-100 hover:bg-rose-200 px-2.5 py-1.5 text-[11px] font-bold text-rose-800 transition disabled:opacity-50"
                        >
                          حذف
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ۵. آکاردئون جلسات قفل‌شده و بازگشایی اضطراری */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button
          type="button"
          onClick={() => toggleSection("locked_sessions")}
          className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3.5 text-right hover:bg-slate-50"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900">
              جلسات قفل‌شده (بازگشایی اضطراری)
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 border border-slate-200">
              {kpi.lockedSessionsCount.toLocaleString("fa-IR")} جلسه قفل
            </span>
          </div>
          <span className="text-xs text-slate-400">
            {openSections.locked_sessions ? "▲" : "▼"}
          </span>
        </button>

        {openSections.locked_sessions && (
          <div className="border-t border-slate-100 p-4">
            {loadingSection.locked_sessions ? (
              <p className="text-xs text-slate-400">
                در حال دریافت لیست جلسات قفل‌شده...
              </p>
            ) : !lockedSessions || lockedSessions.length === 0 ? (
              <p className="text-xs text-slate-400">
                در حال حاضر جلسهٔ قفل‌شده‌ای وجود ندارد.
              </p>
            ) : (
              <div className="space-y-2">
                {lockedSessions.map((row) => (
                  <div
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-900">
                        {row.class_title} — جلسه{" "}
                        {row.session_number.toLocaleString("fa-IR")}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        بسته‌شده توسط: {row.closed_by_name}
                        {row.closed_at
                          ? ` • ${formatTehranDateTime(row.closed_at)}`
                          : ""}
                      </div>
                      {row.summary_note && (
                        <div className="text-[11px] text-slate-600">
                          یادداشت: {row.summary_note}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={unlockingId === row.id}
                      onClick={() => void handleUnlockSession(row)}
                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                    >
                      {unlockingId === row.id
                        ? "در حال بازگشایی..."
                        : "بازگشایی جلسه (Unlock)"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
