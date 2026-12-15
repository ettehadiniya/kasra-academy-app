"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
// اگر فایل AthleteReportCard.tsx داخل همین پوشه dashboard است، مسیر را به "./AthleteReportCard" تغییر دهید
import AthleteReportCard from "@/components/AthleteReportCard";
import {
  LogOut,
  ShieldCheck,
  Users,
  Wallet,
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  Trophy,
  CreditCard,
  RefreshCw,
} from "lucide-react";

type UserRole = "admin" | "coach" | "parent" | "athlete";

interface UserSession {
  id: string;
  full_name: string;
  phone?: string | null;
  username?: string | null;
  role: UserRole;
  avatar_url?: string | null;
  is_demo?: boolean;
}

interface ClassFinanceRow {
  class_id?: string;
  class_code?: string;
  class_title?: string;
  title?: string;
  total_students?: number;
  enrolled_count?: number;
  paid_amount?: number;
  collected_amount?: number;
  remaining_amount?: number;
  pending_amount?: number;
}

interface PlacementRow {
  id: string;
  applicant_name: string;
  parent_phone: string | null;
  age: number | null;
  status: string;
}

interface PendingPaymentRow {
  id: string;
  athlete_id: string;
  parent_id: string | null;
  class_id: string | null;
  amount: number | null;
  payment_method: string | null;
  tracking_code: string | null;
  receipt_url: string | null;
  status: string;
  created_at: string;
  athlete_name?: string;
}

interface BriefingRow {
  class_id: string;
  class_code?: string;
  class_title?: string;
  title?: string;
  athlete_id: string;
  athlete_name: string;
  current_level_id?: number | null;
  level_title?: string | null;
  last_attendance_status?: string | null;
  payment_status?: string | null;
  remaining_tuition?: number | null;
}

interface ParentChildRow {
  athlete_id: string;
  athlete_name: string;
  current_level_id: number | null;
  level_title: string | null;
  class_code: string | null;
  class_title: string | null;
  remaining_tuition: number | null;
  payment_status: string | null;
  last_attendance_status: string | null;
  total_xp: number | null;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "مدیریت آکادمی",
  coach: "پنل مربی",
  parent: "پنل والدین",
  athlete: "پنل ورزشکار",
};

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Admin states
  const [classSummary, setClassSummary] = useState<ClassFinanceRow[]>([]);
  const [placements, setPlacements] = useState<PlacementRow[]>([]);
  const [pendingPayments, setPendingPayments] = useState<PendingPaymentRow[]>([]);

  // Coach states
  const [coachClassTitles, setCoachClassTitles] = useState<string[]>([]);
  const [briefing, setBriefing] = useState<BriefingRow[]>([]);
  const [selectedCoachAthlete, setSelectedCoachAthlete] = useState<{
    id: string;
    name: string;
  } | null>(null);

  // Parent states
  const [parentChildren, setParentChildren] = useState<ParentChildRow[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>("");
  const [payAmount, setPayAmount] = useState("");
  const [payTracking, setPayTracking] = useState("");
  const [payMethod, setPayMethod] = useState("card_to_card");
  const [submittingPayment, setSubmittingPayment] = useState(false);

  async function loadRoleData(session: UserSession) {
    try {
      if (session.id && !session.is_demo) {
        const { data: selfProfile, error: selfErr } = await supabase
          .from("profiles")
          .select("avatar_url")
          .eq("id", session.id)
          .maybeSingle();

        if (!selfErr && selfProfile?.avatar_url) {
          const updatedSession = {
            ...session,
            avatar_url: selfProfile.avatar_url,
          };
          setUser(updatedSession);
          localStorage.setItem("kasra_user", JSON.stringify(updatedSession));
        }
      }

      if (session.role === "admin") {
        const [finRes, plRes, payRes, athRes] = await Promise.all([
          supabase
            .from("class_financial_summary_view")
            .select("*")
            .order("class_code"),
          supabase
            .from("placement_requests")
            .select("id, applicant_name, parent_phone, age, status")
            .order("created_at", { ascending: false })
            .limit(20),
          supabase
            .from("tuition_payments")
            .select(
              "id, athlete_id, parent_id, class_id, amount, payment_method, tracking_code, receipt_url, status, created_at"
            )
            .eq("status", "pending")
            .order("created_at", { ascending: false })
            .limit(30),
          supabase
            .from("profiles")
            .select("id, full_name")
            .eq("role", "athlete"),
        ]);

        if (!finRes.error && finRes.data) {
          setClassSummary(finRes.data as ClassFinanceRow[]);
        }
        if (!plRes.error && plRes.data) {
          setPlacements(plRes.data as PlacementRow[]);
        }

        const nameMap: Record<string, string> = {};
        if (!athRes.error && athRes.data) {
          for (const a of athRes.data as { id: string; full_name: string }[]) {
            nameMap[a.id] = a.full_name;
          }
        }

        if (!payRes.error && payRes.data) {
          const enriched = (payRes.data as PendingPaymentRow[]).map((item) => ({
            ...item,
            athlete_name: nameMap[item.athlete_id] || "ورزشکار",
          }));
          setPendingPayments(enriched);
        }
      } else if (session.role === "coach") {
        const { data: myClasses, error: clsErr } = await supabase
          .from("classes")
          .select("id, class_code, title")
          .or(`coach_id.eq.${session.id},assistant_coach_id.eq.${session.id}`);

        const allowedClasses =
          !clsErr && myClasses
            ? (myClasses as { id: string; class_code: string; title: string }[])
            : [];
        setCoachClassTitles(allowedClasses.map((c) => c.title));
        const allowedIds = allowedClasses.map((c) => c.id);

        const { data: allBriefing, error: briefErr } = await supabase
          .from("coach_court_briefing_view")
          .select("*")
          .order("class_code");

        if (!briefErr && allBriefing) {
          const rows = allBriefing as BriefingRow[];
          const filtered =
            allowedIds.length > 0
              ? rows.filter((row) => allowedIds.includes(row.class_id))
              : rows;
          setBriefing(filtered);
        }
      } else if (session.role === "parent") {
        const [viewRes, childrenRes] = await Promise.all([
          supabase
            .from("parent_athlete_dashboard_view")
            .select(
              "athlete_id, athlete_name, current_level_id, level_title, class_code, class_title, remaining_tuition, payment_status, last_attendance_status, total_xp"
            )
            .eq("parent_id", session.id),
          supabase
            .from("profiles")
            .select("id, full_name, avatar_url")
            .eq("parent_id", session.id)
            .eq("is_active", true)
            .order("full_name", { ascending: true }),
        ]);

        const merged = new Map<string, ParentChildRow>();

        if (!childrenRes.error && childrenRes.data) {
          for (const child of childrenRes.data as {
            id: string;
            full_name: string;
          }[]) {
            merged.set(child.id, {
              athlete_id: child.id,
              athlete_name: child.full_name,
              current_level_id: null,
              level_title: null,
              class_code: null,
              class_title: null,
              remaining_tuition: null,
              payment_status: null,
              last_attendance_status: null,
              total_xp: 0,
            });
          }
        }

        if (!viewRes.error && viewRes.data) {
          for (const row of viewRes.data as ParentChildRow[]) {
            merged.set(row.athlete_id, row);
          }
        }

        const list = Array.from(merged.values());
        setParentChildren(list);
        if (list.length > 0) {
          setSelectedChildId((prev) => prev || list[0].athlete_id);
        }
      }
    } catch (err) {
      console.error("Dashboard load error:", err);
      setStatusMsg("برخی بخش‌های داشبورد در حال بارگذاری مجدد هستند.");
    }
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem("kasra_user");
      if (!raw) {
        router.replace("/login");
        return;
      }
      const parsed = JSON.parse(raw) as UserSession;
      if (!parsed || !parsed.id || !parsed.role) {
        localStorage.removeItem("kasra_user");
        router.replace("/login");
        return;
      }
      setUser(parsed);
      loadRoleData(parsed).finally(() => setLoading(false));
    } catch {
      localStorage.removeItem("kasra_user");
      router.replace("/login");
    }
  }, [router]);

  function handleLogout() {
    localStorage.removeItem("kasra_user");
    router.replace("/login");
  }

  async function handlePaymentAction(
    paymentId: string,
    newStatus: "approved" | "rejected"
  ) {
    const { error } = await supabase
      .from("tuition_payments")
      .update({ status: newStatus })
      .eq("id", paymentId);

    if (!error) {
      setPendingPayments((prev) => prev.filter((p) => p.id !== paymentId));
      setStatusMsg(
        newStatus === "approved"
          ? "فیش شهریه تایید شد."
          : "فیش شهریه رد شد."
      );
    }
  }

  async function handleApprovePlacement(placementId: string) {
    const { error } = await supabase
      .from("placement_requests")
      .update({ status: "approved" })
      .eq("id", placementId);

    if (!error) {
      setPlacements((prev) =>
        prev.map((item) =>
          item.id === placementId ? { ...item, status: "approved" } : item
        )
      );
    }
  }

  async function handleSubmitParentPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !selectedChildId || !payAmount) return;

    setSubmittingPayment(true);
    setStatusMsg(null);

    const numericAmount = Number(payAmount.replace(/[^0-9]/g, "")) || 0;
    const { error } = await supabase.from("tuition_payments").insert({
      athlete_id: selectedChildId,
      parent_id: user.id,
      amount: numericAmount,
      payment_method: payMethod,
      tracking_code: payTracking.trim() || null,
      status: "pending",
    });

    setSubmittingPayment(false);

    if (error) {
      setStatusMsg("خطا در ثبت فیش: " + error.message);
    } else {
      setPayAmount("");
      setPayTracking("");
      setStatusMsg("اطلاعات واریز شهریه ثبت شد و پس از تایید مدیریت اعمال می‌شود.");
    }
  }

  if (loading || !user) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-slate-50 flex items-center justify-center p-4"
      >
        <div className="rounded-2xl bg-white border border-slate-200 px-6 py-5 text-xs font-bold text-slate-600 shadow-sm">
          در حال بارگذاری داشبورد آکادمی بسکتبال کسری...
        </div>
      </div>
    );
  }

  const activeChild =
    parentChildren.find((c) => c.athlete_id === selectedChildId) ||
    parentChildren[0];

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900 pb-12">
      {/* هدر داشبورد */}
      <header className="sticky top-0 z-20 bg-slate-950 text-white border-b border-rose-900/40 shadow-md">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/kasra-logo.jpg"
              alt="آکادمی بسکتبال کسری"
              className="h-10 w-10 rounded-xl object-cover border border-rose-800/60"
            />
            <div>
              <h1 className="text-sm font-black">{user.full_name}</h1>
              <span className="inline-flex items-center gap-1 text-[11px] text-amber-300 font-bold">
                <ShieldCheck className="h-3.5 w-3.5" />
                {ROLE_LABELS[user.role]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadRoleData(user)}
              title="به‌روزرسانی اطلاعات"
              className="rounded-xl bg-white/10 hover:bg-white/20 p-2 text-slate-200 transition"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 px-3 py-2 text-xs font-bold text-white transition"
            >
              <LogOut className="h-4 w-4" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
        {statusMsg && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-bold text-amber-900">
            {statusMsg}
          </div>
        )}

        {/* 1. پنل مدیریت */}
        {user.role === "admin" && (
          <div className="space-y-5">
            {/* فیش‌های شهریه در انتظار تایید */}
            <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-3">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Wallet className="h-4 w-4 text-rose-800" />
                فیش‌های شهریه در انتظار تایید ({pendingPayments.length})
              </h2>
              {pendingPayments.length === 0 ? (
                <p className="text-xs text-slate-400">
                  در حال حاضر فیش در انتظار تاییدی وجود ندارد.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pendingPayments.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3"
                    >
                      <div className="space-y-0.5">
                        <div className="text-xs font-extrabold text-slate-900">
                          {p.athlete_name || "ورزشکار"} —{" "}
                          {(p.amount ?? 0).toLocaleString("fa-IR")} تومان
                        </div>
                        <div className="text-[11px] text-slate-500">
                          کد پیگیری: {p.tracking_code || "ثبت نشده"} | روش:{" "}
                          {p.payment_method || "کارت به کارت"}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handlePaymentAction(p.id, "approved")}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          تایید
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePaymentAction(p.id, "rejected")}
                          className="inline-flex items-center gap-1 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 px-3 py-1.5 text-xs font-bold"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          رد
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* خلاصه مالی کلاس‌ها */}
            <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-3">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Users className="h-4 w-4 text-slate-800" />
                وضعیت مالی و ظرفیت کلاس‌ها
              </h2>
              {classSummary.length === 0 ? (
                <p className="text-xs text-slate-400">
                  اطلاعات کلاس‌ها ثبت نشده است.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {classSummary.map((c, idx) => {
                    const paid = Number(
                      c.paid_amount ?? c.collected_amount ?? 0
                    );
                    const rem = Number(
                      c.remaining_amount ?? c.pending_amount ?? 0
                    );
                    return (
                      <div
                        key={c.class_id || c.class_code || idx}
                        className="rounded-xl border border-slate-100 bg-slate-50 p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black text-slate-900">
                            {c.class_title || c.title || `کلاس ${c.class_code || ""}`}
                          </span>
                          {c.class_code && (
                            <span className="rounded-lg bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                              کد {c.class_code}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600 flex justify-between">
                          <span>وصول‌شده: {paid.toLocaleString("fa-IR")} ت</span>
                          <span>مانده: {rem.toLocaleString("fa-IR")} ت</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* درخواست‌های تعیین سطح / ثبت‌نام */}
            <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-3">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="h-4 w-4 text-emerald-700" />
                درخواست‌های تعیین سطح ({placements.length})
              </h2>
              {placements.length === 0 ? (
                <p className="text-xs text-slate-400">
                  درخواست جدیدی ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-2">
                  {placements.map((pl) => (
                    <div
                      key={pl.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3"
                    >
                      <div>
                        <div className="text-xs font-extrabold text-slate-900">
                          {pl.applicant_name}{" "}
                          {pl.age ? `(${pl.age} ساله)` : ""}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          تماس: {pl.parent_phone || "-"} | وضعیت: {pl.status}
                        </div>
                      </div>
                      {pl.status === "pending" && (
                        <button
                          type="button"
                          onClick={() => handleApprovePlacement(pl.id)}
                          className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 text-xs font-bold"
                        >
                          تایید درخواست
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 2. پنل مربی */}
        {user.role === "coach" && (
          <div className="space-y-5">
            <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-3">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Users className="h-4 w-4 text-rose-800" />
                کلاس‌ها و ورزشکاران تحت نظر
              </h2>
              {coachClassTitles.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {coachClassTitles.map((title, idx) => (
                    <span
                      key={idx}
                      className="rounded-lg bg-slate-900 text-amber-300 px-2.5 py-1 text-[11px] font-bold"
                    >
                      {title}
                    </span>
                  ))}
                </div>
              )}

              {briefing.length === 0 ? (
                <p className="text-xs text-slate-400">
                  ورزشکاری برای کلاس‌های شما ثبت نشده است.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {briefing.map((row) => (
                    <button
                      key={`${row.class_id}-${row.athlete_id}`}
                      type="button"
                      onClick={() =>
                        setSelectedCoachAthlete({
                          id: row.athlete_id,
                          name: row.athlete_name,
                        })
                      }
                      className={`text-right rounded-xl border p-3 transition ${
                        selectedCoachAthlete?.id === row.athlete_id
                          ? "border-rose-800 bg-rose-50/60"
                          : "border-slate-200 bg-slate-50 hover:bg-white"
                      }`}
                    >
                      <div className="text-xs font-black text-slate-900">
                        {row.athlete_name}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        {row.class_title || row.title || `کلاس ${row.class_code || ""}`}{" "}
                        {row.level_title ? `• ${row.level_title}` : ""}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {selectedCoachAthlete && (
              <AthleteReportCard
                athleteId={selectedCoachAthlete.id}
                athleteName={selectedCoachAthlete.name}
                isAthleteView={false}
              />
            )}
          </div>
        )}

        {/* 3. پنل والدین */}
        {user.role === "parent" && (
          <div className="space-y-5">
            {parentChildren.length === 0 ? (
              <div className="rounded-2xl bg-white p-6 border border-slate-200 text-center text-xs text-slate-500">
                هنوز پرونده ورزشکاری به حساب شما متصل نشده است.
              </div>
            ) : (
              <>
                {parentChildren.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {parentChildren.map((child) => (
                      <button
                        key={child.athlete_id}
                        type="button"
                        onClick={() => setSelectedChildId(child.athlete_id)}
                        className={`rounded-xl px-4 py-2 text-xs font-black transition ${
                          activeChild?.athlete_id === child.athlete_id
                            ? "bg-rose-900 text-white shadow-sm"
                            : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {child.athlete_name}
                      </button>
                    ))}
                  </div>
                )}

                {activeChild && (
                  <>
                    {/* خلاصه شهریه و وضعیت فرزند */}
                    <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <div className="text-[11px] text-slate-500">کلاس / سطح</div>
                        <div className="mt-1 text-xs font-black text-slate-900">
                          {activeChild.class_title ||
                            activeChild.level_title ||
                            "در حال تعیین"}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3">
                        <div className="text-[11px] text-slate-500">امتیاز مهارتی</div>
                        <div className="mt-1 text-xs font-black text-amber-600 flex items-center gap-1">
                          <Trophy className="h-3.5 w-3.5" />
                          {(activeChild.total_xp ?? 0).toLocaleString("fa-IR")} XP
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3 col-span-2 sm:col-span-1">
                        <div className="text-[11px] text-slate-500">مانده شهریه</div>
                        <div className="mt-1 text-xs font-black text-rose-900">
                          {(activeChild.remaining_tuition ?? 0).toLocaleString(
                            "fa-IR"
                          )}{" "}
                          تومان
                        </div>
                      </div>
                    </section>

                    {/* کارنامه تحلیلی ورزشکار */}
                    <AthleteReportCard
                      athleteId={activeChild.athlete_id}
                      athleteName={activeChild.athlete_name}
                      isAthleteView={false}
                    />

                    {/* ثبت اطلاعات واریز شهریه */}
                    <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-3">
                      <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                        <CreditCard className="h-4 w-4 text-rose-800" />
                        ثبت فیش پرداخت شهریه ({activeChild.athlete_name})
                      </h3>
                      <form
                        onSubmit={handleSubmitParentPayment}
                        className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                      >
                        <input
                          type="text"
                          required
                          placeholder="مبلغ واریزی (تومان)"
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          className="rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
                        />
                        <input
                          type="text"
                          placeholder="شماره پیگیری / ارجاع"
                          value={payTracking}
                          onChange={(e) => setPayTracking(e.target.value)}
                          className="rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
                        />
                        <div className="flex gap-2">
                          <select
                            value={payMethod}
                            onChange={(e) => setPayMethod(e.target.value)}
                            className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs outline-none focus:border-rose-800"
                          >
                            <option value="card_to_card">کارت به کارت</option>
                            <option value="pos">کارتخوان سالن</option>
                            <option value="cash">نقدی</option>
                          </select>
                          <button
                            type="submit"
                            disabled={submittingPayment}
                            className="flex-1 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold transition disabled:opacity-50"
                          >
                            {submittingPayment ? "در حال ثبت..." : "ثبت فیش"}
                          </button>
                        </div>
                      </form>
                    </section>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {/* 4. پنل ورزشکار */}
        {user.role === "athlete" && (
          <AthleteReportCard
            athleteId={user.id}
            athleteName={user.full_name}
            isAthleteView={true}
          />
        )}
      </main>
    </div>
  );
}
