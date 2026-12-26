"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import AdminEnrollmentTuitionModal from "@/components/AdminEnrollmentTuitionModal";
import {
  Tag,
  Plus,
  CheckCircle2,
  AlertCircle,
  Percent,
  Search,
  Calculator,
} from "lucide-react";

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

interface DirectDiscountItem {
  enrollment_id: string;
  athlete_id: string;
  full_name: string;
  tuition_amount: number;
  discount_amount: number;
  admin_discount_percent: number;
  paid_amount: number;
}

export default function AdminDiscountCodesManager({
  actorProfileId: propActorId,
}: AdminDiscountCodesManagerProps) {
  const [activeTab, setActiveTab] = useState<"direct" | "codes">("direct");
  const [actorId, setActorId] = useState<string>(propActorId || "");

  // --- بخش کد تخفیف ---
  const [athletes, setAthletes] = useState<AthleteOption[]>([]);
  const [codes, setCodes] = useState<DiscountRow[]>([]);
  const [codeInput, setCodeInput] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">(
    "percent"
  );
  const [valueInput, setValueInput] = useState("10");
  const [selectedAthleteIds, setSelectedAthleteIds] = useState<string[]>([]);
  const [savingCode, setSavingCode] = useState(false);

  // --- بخش تخفیف درصدی مستقیم مدیریت ---
  const [directItems, setDirectItems] = useState<DirectDiscountItem[]>([]);
  const [loadingDirect, setLoadingDirect] = useState(false);
  const [directSearch, setDirectSearch] = useState("");
  const [selectedEnrollmentIds, setSelectedEnrollmentIds] = useState<string[]>(
    []
  );
  const [directPercent, setDirectPercent] = useState("15");
  const [savingDirect, setSavingDirect] = useState(false);

  // --- مودال ویرایش شهریه میان‌ترم ---
  const [tuitionModalItem, setTuitionModalItem] =
    useState<DirectDiscountItem | null>(null);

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

  const loadCodesData = useCallback(async () => {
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
        countMap.set(
          a.discount_code_id,
          (countMap.get(a.discount_code_id) || 0) + 1
        );
      }

      setCodes(
        (json.codes ?? []).map((c) => ({
          ...c,
          assigned_count: countMap.get(c.id) || 0,
        }))
      );
    }
  }, []);

  const loadDirectData = useCallback(async () => {
    if (!actorId) return;
    setLoadingDirect(true);
    try {
      const res = await fetch(
        `/api/admin/direct-discounts?actorProfileId=${encodeURIComponent(actorId)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data?.items)) {
        setDirectItems(data.items as DirectDiscountItem[]);
      } else if (data?.error) {
        setFeedback({ type: "err", text: String(data.error) });
      }
    } finally {
      setLoadingDirect(false);
    }
  }, [actorId]);

  useEffect(() => {
    void loadCodesData();
  }, [loadCodesData]);

  useEffect(() => {
    if (actorId) {
      void loadDirectData();
    }
  }, [actorId, loadDirectData]);

  function toggleAthlete(id: string) {
    setSelectedAthleteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleEnrollment(id: string) {
    setSelectedEnrollmentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleApplyDirectDiscount(e: React.FormEvent) {
    e.preventDefault();
    const pct = Number(directPercent);
    if (!Number.isInteger(pct) || pct < 0 || pct > 100) {
      setFeedback({
        type: "err",
        text: "درصد تخفیف باید عدد صحیح بین ۰ تا ۱۰۰ باشد.",
      });
      return;
    }
    if (selectedEnrollmentIds.length === 0) {
      setFeedback({
        type: "err",
        text: "حداقل یک عضو منتخب را انتخاب کنید.",
      });
      return;
    }
    if (!actorId) {
      setFeedback({
        type: "err",
        text: "شناسه مدیر یافت نشد؛ دوباره وارد شوید.",
      });
      return;
    }

    setSavingDirect(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/direct-discounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: actorId,
          enrollmentIds: selectedEnrollmentIds,
          discountPercent: pct,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "خطا در اعمال تخفیف مستقیم.");
      }

      setSelectedEnrollmentIds([]);
      setFeedback({
        type: "ok",
        text:
          pct === 0
            ? `تخفیف مستقیم برای ${Number(data.updatedCount || 0).toLocaleString("fa-IR")} عضو حذف شد.`
            : `${pct.toLocaleString("fa-IR")}٪ تخفیف مدیریت برای ${Number(data.updatedCount || 0).toLocaleString("fa-IR")} عضو اعمال و مبلغ پرداختی آن‌ها به‌روزرسانی شد.`,
      });
      await loadDirectData();
    } catch (err: unknown) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در ذخیره‌سازی.",
      });
    } finally {
      setSavingDirect(false);
    }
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
      setFeedback({
        type: "err",
        text: "شناسه مدیر یافت نشد؛ دوباره وارد شوید.",
      });
      return;
    }

    setSavingCode(true);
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
      await loadCodesData();
    } catch (err: unknown) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در ذخیره‌سازی.",
      });
    } finally {
      setSavingCode(false);
    }
  }

  const filteredDirectItems = directItems.filter((item) =>
    directSearch.trim()
      ? item.full_name.toLowerCase().includes(directSearch.trim().toLowerCase())
      : true
  );

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Tag className="h-4 w-4 text-rose-800" />
          <h3 className="text-sm font-black text-slate-900">
            مدیریت تخفیف‌ها و شهریه میان‌ترم
          </h3>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab("direct");
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              activeTab === "direct"
                ? "bg-rose-900 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <Percent className="h-3.5 w-3.5" />
            <span>تخفیف مستقیم و شهریه</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("codes");
              setFeedback(null);
            }}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              activeTab === "codes"
                ? "bg-rose-900 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            <span>کد تخفیف اختصاصی</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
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

      {activeTab === "direct" ? (
        <form
          onSubmit={(e) => void handleApplyDirectDiscount(e)}
          className="space-y-3 text-xs"
        >
          <p className="text-[11px] text-slate-500">
            با ثبت درصد تخفیف برای اعضای منتخب، مبلغ قابل پرداخت در پنل والدین به‌صورت خودکار اصلاح می‌شود (برای حذف تخفیف عدد ۰ وارد کنید). همچنین برای ورزشکارانی که وسط ترم اضافه شده‌اند می‌توانید با دکمه «ویرایش شهریه» مبلغ پایه را اصلاح کنید.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2 relative">
              <Search className="h-4 w-4 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                value={directSearch}
                onChange={(e) => setDirectSearch(e.target.value)}
                placeholder="جستجوی نام ورزشکار..."
                className="w-full rounded-xl border border-slate-300 pr-9 pl-3 py-2 text-xs"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={100}
                value={directPercent}
                onChange={(e) => setDirectPercent(e.target.value)}
                placeholder="درصد (۰ تا ۱۰۰)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              />
              <span className="font-black text-slate-600 shrink-0">%</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="flex items-center justify-between font-bold text-slate-700">
              <span>
                انتخاب اعضای منتخب (
                {selectedEnrollmentIds.length.toLocaleString("fa-IR")} نفر)
              </span>
              {loadingDirect && (
                <span className="text-[11px] text-slate-400">
                  در حال بارگذاری...
                </span>
              )}
            </div>

            <div className="max-h-64 overflow-y-auto space-y-1.5">
              {filteredDirectItems.map((item) => {
                const checked = selectedEnrollmentIds.includes(
                  item.enrollment_id
                );
                const payable = Math.max(
                  0,
                  item.tuition_amount - item.discount_amount - item.paid_amount
                );
                return (
                  <div
                    key={item.enrollment_id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${
                      checked
                        ? "bg-rose-50 border-rose-300 text-rose-950 font-bold"
                        : "bg-white border-slate-200 text-slate-700"
                    }`}
                  >
                    <label className="flex cursor-pointer items-center gap-2 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEnrollment(item.enrollment_id)}
                      />
                      <span className="truncate">{item.full_name}</span>
                      {item.admin_discount_percent > 0 && (
                        <span className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-black shrink-0">
                          {item.admin_discount_percent.toLocaleString("fa-IR")}٪
                          تخفیف فعال
                        </span>
                      )}
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="text-[11px] text-slate-500">
                        شهریه: {item.tuition_amount.toLocaleString("fa-IR")} |
                        مانده:{" "}
                        <strong className="text-slate-900">
                          {payable.toLocaleString("fa-IR")}
                        </strong>{" "}
                        تومان
                      </div>

                      <button
                        type="button"
                        onClick={() => setTuitionModalItem(item)}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 px-2.5 py-1 text-[11px] font-black transition shrink-0"
                        title="تغییر مبلغ شهریه برای ورود میان‌ترم"
                      >
                        <Calculator className="h-3.5 w-3.5" />
                        <span>ویرایش شهریه</span>
                      </button>
                    </div>
                  </div>
                );
              })}
              {!loadingDirect && filteredDirectItems.length === 0 && (
                <div className="text-center text-slate-400 py-4">
                  ثبت‌نام فعالی یافت نشد.
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingDirect}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 disabled:opacity-50 text-white px-4 py-2 font-bold transition"
          >
            <Percent className="h-4 w-4" />
            <span>
              {savingDirect
                ? "در حال اعمال تخفیف..."
                : "اعمال درصد تخفیف مدیریت روی منتخب‌ها"}
            </span>
          </button>
        </form>
      ) : (
        <>
          <form
            onSubmit={(e) => void handleCreateCode(e)}
            className="space-y-3 text-xs"
          >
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
                placeholder={
                  discountType === "percent" ? "مثلاً 15" : "مثلاً 500000"
                }
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="font-bold text-slate-700">
                انتخاب اعضای مجاز (
                {selectedAthleteIds.length.toLocaleString("fa-IR")} نفر
                انتخاب‌شده)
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

            <button
              type="submit"
              disabled={savingCode}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 disabled:opacity-50 text-white px-4 py-2 font-bold transition"
            >
              <Plus className="h-4 w-4" />
              <span>
                {savingCode
                  ? "در حال فعال‌سازی..."
                  : "ثبت و فعال‌سازی کد برای منتخب‌ها"}
              </span>
            </button>
          </form>

          {codes.length > 0 && (
            <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2 text-xs">
              {codes.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="font-mono font-bold text-slate-900">
                    {c.code}
                  </div>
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
        </>
      )}

      {tuitionModalItem && (
        <AdminEnrollmentTuitionModal
          isOpen={true}
          onClose={() => setTuitionModalItem(null)}
          actorProfileId={actorId}
          enrollmentId={tuitionModalItem.enrollment_id}
          athleteName={tuitionModalItem.full_name}
          baseTermTuition={tuitionModalItem.tuition_amount}
          initialTuition={tuitionModalItem.tuition_amount}
          initialDiscount={tuitionModalItem.discount_amount}
          onSaved={() => {
            setFeedback({
              type: "ok",
              text: `مبلغ شهریه ${tuitionModalItem.full_name} با موفقیت به‌روزرسانی شد.`,
            });
            void loadDirectData();
          }}
        />
      )}
    </section>
  );
}
