"use client";

import CoachCourtPanel, { CoachClassItem } from "@/components/CoachCourtPanel";
import AthleteInsuranceCard from "@/components/AthleteInsuranceCard";
import TuitionCardInfoBox from "@/components/TuitionCardInfoBox";
import AthleteAdvancedProfile from "@/components/AthleteAdvancedProfile";
import AthleteCurriculumView from "@/components/AthleteCurriculumView";
import AdminProfileModulesControl from "@/components/AdminProfileModulesControl";
import AdminInsuranceAlert from "@/components/AdminInsuranceAlert";
import AdminTermsManager from "@/components/AdminTermsManager";
import TuitionDebtorsList from "@/components/TuitionDebtorsList";
import TuitionReminderButtons from "@/components/TuitionReminderButtons";
import TuitionCardInfoBox from "@/components/TuitionCardInfoBox";
import ChangePasswordCard from "@/components/ChangePasswordCard";
import AthleteReportCard from "@/components/AthleteReportCard";
import AthleteReport360 from "@/components/AthleteReport360";
import ParentTuitionPaymentBox from "@/components/ParentTuitionPaymentBox";
import UserNotificationsBox from "@/components/UserNotificationsBox";
import AdminSiteAssetsManager from "@/components/AdminSiteAssetsManager";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { uploadProfileAvatar } from "@/lib/avatar";
import {
  LogOut,
  Users,
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Wallet,
  Award,
  Layers,
  ChevronLeft,
  Camera,
  BookOpen,
  Sparkles,
  PhoneCall,
  Check,
  X,
  Trash2,
  BarChart3,
  Headphones,
  CreditCard,
  ExternalLink,
  Image as ImageIcon,
  Sliders,
  FileText,
  CalendarDays,
} from "lucide-react";

type UserSession = {
  id: string;
  full_name: string;
  role: "admin" | "manager" | "coach" | "athlete" | "parent";
  phone: string;
  username?: string;
  avatar_url?: string | null;
  is_demo?: boolean;
};

type ClassFinanceRow = {
  class_id: string;
  class_code: string;
  class_title: string;
  capacity: number;
  enrolled_count: number;
  total_collected_tuition: number;
  total_outstanding_tuition: number;
};

type PlacementRow = {
  id: string;
  applicant_name: string;
  parent_phone: string;
  age: number | null;
  status: string;
};

type PendingPaymentRow = {
  id: string;
  athlete_id: string;
  parent_id: string | null;
  class_id: string | null;
  amount: number;
  payment_method: "card_receipt" | "online_gateway";
  tracking_code: string | null;
  receipt_url: string | null;
  status: "pending" | "verified" | "rejected";
  created_at: string;
  athlete_name?: string;
  athlete_phone?: string | null;
};

type BriefingRow = {
  athlete_id: string;
  full_name: string;
  class_id: string;
  class_code: string;
  current_overall_rating: number;
  readiness_status: string;
  recent_absences_14d: number;
};

type ParentChildRow = {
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
};

function formatPaymentStatus(status: string | null): string {
  switch (status) {
    case "paid":
      return "تسویه کامل";
    case "partial":
      return "پرداخت ناقص";
    case "pending":
      return "در انتظار پرداخت";
    case "exempt":
      return "معاف";
    case "refunded":
      return "عودت داده‌شده";
    default:
      return "ثبت نشده";
  }
}

function formatAttendanceStatus(status: string | null): string {
  switch (status) {
    case "present":
      return "حاضر";
    case "late":
      return "تأخیر";
    case "absent":
      return "غایب";
    default:
      return "ثبت نشده";
  }
}

function formatPlacementStatus(status: string | null) {
  switch (status) {
    case "contacted":
      return { label: "تماس گرفته شد", cls: "bg-sky-600 text-white" };
    case "completed":
      return { label: "انجام شد", cls: "bg-emerald-600 text-white" };
    default:
      return { label: "جدید", cls: "bg-amber-600 text-white" };
  }
}

function UserAvatar({
  name,
  avatarUrl,
  size = "md",
}: {
  name: string;
  avatarUrl?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const cls =
    size === "lg"
      ? "h-14 w-14 text-base"
      : size === "sm"
      ? "h-9 w-9 text-xs"
      : "h-11 w-11 text-sm";

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`${cls} shrink-0 rounded-full object-cover border-2 border-amber-300/80 bg-slate-900 shadow`}
      />
    );
  }

  return (
    <div
      className={`${cls} shrink-0 rounded-full bg-white/15 border border-amber-300/50 text-amber-200 font-black flex items-center justify-center`}
    >
      {name.trim().charAt(0) || "ک"}
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const [briefingSession, setBriefingSession] = useState<number>(1);
  const [selectedAthlete, setSelectedAthlete] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [adminAthletes, setAdminAthletes] = useState<
    { id: string; full_name: string }[]
  >([]);
  const [selectedAdminAthleteId, setSelectedAdminAthleteId] =
    useState<string>("");
  const [adminReportAthlete, setAdminReportAthlete] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [user, setUser] = useState<UserSession | null>(null);
  const [classSummary, setClassSummary] = useState<ClassFinanceRow[]>([]);
  const [placements, setPlacements] = useState<PlacementRow[]>([]);
  const [pendingPayments, setPendingPayments] = useState<PendingPaymentRow[]>(
    []
  );
  const [briefing, setBriefing] = useState<BriefingRow[]>([]);
  const [coachClassTitles, setCoachClassTitles] = useState<string[]>([]);
  const [parentChildren, setParentChildren] = useState<ParentChildRow[]>([]);
  const [avatarsById, setAvatarsById] = useState<Record<string, string | null>>(
    {}
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [uploadingSelfAvatar, setUploadingSelfAvatar] = useState(false);
  const [showSiteAssets, setShowSiteAssets] = useState(false);
  const [showProfileModules, setShowProfileModules] = useState(false);
  const [showTermsManager, setShowTermsManager] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("kasra_user");
      if (!raw) {
        router.push("/login");
        return;
      }
      const parsed: UserSession = JSON.parse(raw);
      if (!parsed || !parsed.id || !parsed.role) {
        localStorage.removeItem("kasra_user");
        router.push("/login");
        return;
      }
      setUser(parsed);
      loadRoleData(parsed);
    } catch {
      localStorage.removeItem("kasra_user");
      router.push("/login");
    }
  }, [router]);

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

      if (session.role === "admin" || session.role === "manager") {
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
            .select("id, full_name, phone")
            .eq("role", "athlete")
            .order("full_name", { ascending: true }),
        ]);

        if (!finRes.error && finRes.data) {
          setClassSummary(finRes.data as ClassFinanceRow[]);
        }
        if (!plRes.error && plRes.data) {
          setPlacements(plRes.data as PlacementRow[]);
        }

        const nameMap: Record<string, string> = {};
        const phoneMap: Record<string, string | null> = {};
        if (!athRes.error && athRes.data) {
          const athleteList = athRes.data as {
            id: string;
            full_name: string;
            phone?: string | null;
          }[];
          setAdminAthletes(
            athleteList.map((a) => ({
              id: a.id,
              full_name: a.full_name || "ورزشکار",
            }))
          );
          if (athleteList.length > 0) {
            setSelectedAdminAthleteId((prev) => prev || athleteList[0].id);
          }
          for (const a of athleteList) {
            nameMap[a.id] = a.full_name;
            phoneMap[a.id] = a.phone || null;
          }
        }

        if (!payRes.error && payRes.data) {
          const enriched = (payRes.data as PendingPaymentRow[]).map((item) => ({
            ...item,
            athlete_name: nameMap[item.athlete_id] || "ورزشکار",
            athlete_phone: phoneMap[item.athlete_id] || null,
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

        const [briefRes, profRes] = await Promise.all([
          supabase
            .from("coach_court_briefing_view")
            .select("*")
            .order("class_code"),
          supabase
            .from("profiles")
            .select("id, avatar_url")
            .eq("role", "athlete"),
        ]);

        const allBriefing =
          !briefRes.error && briefRes.data
            ? (briefRes.data as BriefingRow[])
            : [];
        const filteredBriefing =
          allowedIds.length > 0
            ? allBriefing.filter((row) => allowedIds.includes(row.class_id))
            : [];

        setBriefing(filteredBriefing);

        if (!profRes.error && profRes.data) {
          const map: Record<string, string | null> = {};
          for (const p of profRes.data as {
            id: string;
            avatar_url: string | null;
          }[]) {
            map[p.id] = p.avatar_url;
          }
          setAvatarsById(map);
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

        const avatarMap: Record<string, string | null> = {};
        const merged = new Map<string, ParentChildRow>();

        if (!childrenRes.error && childrenRes.data) {
          for (const child of childrenRes.data as {
            id: string;
            full_name: string;
            avatar_url: string | null;
          }[]) {
            avatarMap[child.id] = child.avatar_url;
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

        setAvatarsById(avatarMap);
        setParentChildren(Array.from(merged.values()));
      }
    } catch (err) {
      console.error("Dashboard load error:", err);
      setStatusMsg("برخی بخش‌های داشبورد در حال بارگذاری مجدد هستند.");
    }
  }

  async function handleVerifyPayment(payment: PendingPaymentRow) {
    setStatusMsg(null);
    const { error } = await supabase
      .from("tuition_payments")
      .update({
        status: "verified",
        verified_at: new Date().toISOString(),
      })
      .eq("id", payment.id);

    if (error) {
      setStatusMsg("خطا در تأیید پرداخت: " + error.message);
    } else {
      setPendingPayments((prev) => prev.filter((p) => p.id !== payment.id));
      setStatusMsg(
        `پرداخت ${Number(payment.amount).toLocaleString("fa-IR")} تومان برای «${
          payment.athlete_name || "ورزشکار"
        }» تأیید و حساب شهریه به‌روزرسانی شد.`
      );
      if (user) {
        const [finRes] = await Promise.all([
          supabase
            .from("class_financial_summary_view")
            .select("*")
            .order("class_code"),
        ]);
        if (finRes.data) setClassSummary(finRes.data as ClassFinanceRow[]);
      }
    }
  }

  async function handleRejectPayment(payment: PendingPaymentRow) {
    const ok = window.confirm(
      `آیا از رد پرداخت ${Number(payment.amount).toLocaleString(
        "fa-IR"
      )} تومان برای «${payment.athlete_name || "ورزشکار"}» مطمئن هستید؟`
    );
    if (!ok) return;

    setStatusMsg(null);
    const { error } = await supabase
      .from("tuition_payments")
      .update({ status: "rejected" })
      .eq("id", payment.id);

    if (error) {
      setStatusMsg("خطا در رد پرداخت: " + error.message);
    } else {
      setPendingPayments((prev) => prev.filter((p) => p.id !== payment.id));
      setStatusMsg("پرداخت مورد نظر رد شد.");
    }
  }

  async function handleUpdatePlacementStatus(
    id: string,
    newStatus: "contacted" | "completed"
  ) {
    setStatusMsg(null);
    const { error } = await supabase
      .from("placement_requests")
      .update({ status: newStatus })
      .eq("id", id);

    if (error) {
      setStatusMsg("خطا در تغییر وضعیت درخواست: " + error.message);
    } else {
      setPlacements((prev) =>
        prev.map((p) => (p.id === id ? { ...p, status: newStatus } : p))
      );
      setStatusMsg(
        newStatus === "contacted"
          ? "وضعیت درخواست به «تماس گرفته شد» تغییر یافت."
          : "وضعیت درخواست به «انجام شد» تغییر یافت."
      );
    }
  }

  async function handleDeletePlacement(id: string, name: string) {
    const ok = window.confirm(
      `آیا از حذف درخواست تعیین سطح «${name}» مطمئن هستید؟`
    );
    if (!ok) return;

    setStatusMsg(null);
    const { error } = await supabase
      .from("placement_requests")
      .delete()
      .eq("id", id);

    if (error) {
      setStatusMsg("خطا در حذف درخواست: " + error.message);
    } else {
      setPlacements((prev) => prev.filter((p) => p.id !== id));
      setStatusMsg(`درخواست «${name}» با موفقیت حذف شد.`);
    }
  }

  async function handleSelfAvatarChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploadingSelfAvatar(true);
    setStatusMsg(null);

    const res = await uploadProfileAvatar(user.id, file);
    if (res.error || !res.url) {
      setStatusMsg("خطا در آپلود عکس: " + (res.error || ""));
    } else {
      const nextUser = { ...user, avatar_url: res.url };
      setUser(nextUser);
      localStorage.setItem("kasra_user", JSON.stringify(nextUser));
      setStatusMsg("عکس پروفایل شما با موفقیت به‌روزرسانی شد.");
    }
    setUploadingSelfAvatar(false);
    e.target.value = "";
  }

  async function recordAttendance(
    row: BriefingRow,
    status: "present" | "absent" | "late"
  ) {
    setStatusMsg(null);
    const { error } = await supabase.from("attendance").upsert(
      {
        class_id: row.class_id,
        athlete_id: row.athlete_id,
        session_number: briefingSession,
        status,
        recorded_by: user?.is_demo ? null : user?.id,
      },
      { onConflict: "class_id,athlete_id,session_number" }
    );

    if (error) {
      setStatusMsg("خطا در ثبت حضور و غیاب: " + error.message);
    } else {
      const statusLabel =
        status === "present"
          ? "حاضر +15 XP"
          : status === "late"
          ? "تأخیر +5 XP"
          : "غایب";
      setStatusMsg(
        "وضعیت " + row.full_name + " (" + statusLabel + ") در دیتابیس ثبت شد."
      );
    }
  }

  function handleLogout() {
    localStorage.removeItem("kasra_user");
    router.push("/login");
  }

  if (!user) return null;

  const isAdmin = user.role === "admin" || user.role === "manager";

  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      <section className="bg-gradient-to-l from-slate-900 via-slate-900 to-rose-950 flex flex-wrap items-center justify-between gap-3 p-5 text-white shadow-sm print:hidden">
        <div className="flex items-center gap-3.5">
          <UserAvatar
            name={user.full_name}
            avatarUrl={user.avatar_url}
            size="lg"
          />
          <div>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
              {isAdmin
                ? "پنل مدیر آکادمی"
                : user.role === "coach"
                ? "پنل مربی سالن"
                : user.role === "athlete"
                ? "پنل ورزشکار"
                : "پنل ولی / والدین"}
            </span>
            <h1 className="mt-1 text-lg font-black">{user.full_name}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!user.is_demo && (
            <label className="cursor-pointer flex items-center gap-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 px-3 py-2 text-xs font-bold text-amber-200 border border-amber-300/30 transition">
              <Camera className="h-4 w-4" />
              <span>
                {uploadingSelfAvatar ? "در حال آپلود..." : "تغییر عکس"}
              </span>
              <input
                type="file"
                accept="image/*"
                disabled={uploadingSelfAvatar}
                onChange={handleSelfAvatarChange}
                className="hidden"
              />
            </label>
          )}
          <button
            onClick={handleLogout}
            className="flex items-center gap-1 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold hover:bg-white/25"
          >
            <LogOut className="h-4 w-4" />
            خروج
          </button>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-5 p-4 md:p-6">
        {!user.is_demo && !isAdmin && (
          <UserNotificationsBox userId={user.id} role={user.role} />
        )}

        {statusMsg && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-bold text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* نمای مدیر آکادمی */}
        {isAdmin && (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <Link
                href="/dashboard/members"
                className="flex items-center justify-between rounded-2xl bg-slate-900 p-4 text-white shadow-sm hover:bg-slate-800 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-white/15 p-2.5">
                    <Users className="h-5 w-5 text-amber-300" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold">
                      مدیریت اعضا و دسترسی‌ها
                    </div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      ثبت عضو، یوزرنیم، رمز عبور و والدین
                    </div>
                  </div>
                </div>
                <ChevronLeft className="h-5 w-5 text-slate-300 shrink-0" />
              </Link>

              <Link
                href="/dashboard/classes"
                className="flex items-center justify-between rounded-2xl bg-rose-900 p-4 text-white shadow-sm hover:bg-rose-800 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-white/15 p-2.5">
                    <Layers className="h-5 w-5 text-amber-200" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold">
                      مدیریت کلاس‌بندی و جابه‌جایی
                    </div>
                    <div className="text-[11px] text-rose-100 mt-0.5">
                      کلاس ۵۳۱ تا ۵۳۶، ظرفیت و شهریه
                    </div>
                  </div>
                </div>
                <ChevronLeft className="h-5 w-5 text-rose-100 shrink-0" />
              </Link>

              <Link
                href="/dashboard/curriculum"
                className="flex items-center justify-between rounded-2xl bg-gradient-to-l from-slate-900 to-emerald-950 p-4 text-white shadow-sm hover:opacity-95 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-white/15 p-2.5">
                    <BookOpen className="h-5 w-5 text-emerald-300" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold">
                      متد آموزشی، تست‌ها و تکالیف
                    </div>
                    <div className="text-[11px] text-emerald-100 mt-0.5">
                      تنظیم سرفصل سطوح، آزمون جسمانی و تمرین خانه
                    </div>
                  </div>
                </div>
                <ChevronLeft className="h-5 w-5 text-emerald-100 shrink-0" />
              </Link>

              <Link
                href="/dashboard/analytics"
                className="flex items-center justify-between rounded-2xl bg-gradient-to-l from-amber-600 to-rose-900 p-4 text-white shadow-sm hover:opacity-95 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-white/15 p-2.5">
                    <BarChart3 className="h-5 w-5 text-amber-200" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold">
                      مرکز تحلیل و گزارش‌ها
                    </div>
                    <div className="text-[11px] text-amber-100 mt-0.5">
                      نقاط ضعف کلاس، پوشش سرفصل و تحلیل مالی
                    </div>
                  </div>
                </div>
                <ChevronLeft className="h-5 w-5 text-amber-100 shrink-0" />
              </Link>

              <Link
                href="/dashboard/podcasts"
                className="flex items-center justify-between rounded-2xl bg-gradient-to-l from-slate-900 to-indigo-950 p-4 text-white shadow-sm hover:opacity-95 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-white/15 p-2.5">
                    <Headphones className="h-5 w-5 text-sky-300" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold">
                      پادکست‌های آموزشی
                    </div>
                    <div className="text-[11px] text-sky-100 mt-0.5">
                      آپلود فایل صوتی یا لینک پادکست برای صفحه اصلی
                    </div>
                  </div>
                </div>
                <ChevronLeft className="h-5 w-5 text-sky-100 shrink-0" />
              </Link>

              <Link
                href="/dashboard/content"
                className="flex items-center justify-between rounded-2xl bg-gradient-to-l from-rose-950 to-amber-700 p-4 text-white shadow-sm hover:opacity-95 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-white/15 p-2.5">
                    <Sparkles className="h-5 w-5 text-amber-200" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold">
                      بنرها، اعلان‌ها، مسابقات و منابع
                    </div>
                    <div className="text-[11px] text-amber-100 mt-0.5">
                      مدیریت صفحه اصلی، هشدار شهریه و رویدادها
                    </div>
                  </div>
                </div>
                <ChevronLeft className="h-5 w-5 text-amber-100 shrink-0" />
              </Link>
            </section>

            {/* دکمه باز و بسته کردن مدیریت فعال و غیرفعال کردن ترم‌ها */}
            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-rose-800" />
                  <h2 className="text-sm font-extrabold text-slate-900">
                    مدیریت فعال و غیرفعال کردن ترم‌ها
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTermsManager((prev) => !prev)}
                  className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold transition"
                >
                  {showTermsManager
                    ? "بستن مدیریت ترم‌ها"
                    : "باز کردن مدیریت ترم‌ها"}
                </button>
              </div>
              {showTermsManager && <AdminTermsManager />}
            </section>

            {/* دکمه باز و بسته کردن مدیریت تصاویر و تنظیمات صفحه اصلی */}
            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-rose-800" />
                  <h2 className="text-sm font-extrabold text-slate-900">
                    مدیریت تصاویر، لوگو و تنظیمات صفحه اصلی
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSiteAssets((prev) => !prev)}
                  className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold transition"
                >
                  {showSiteAssets
                    ? "بستن بخش مدیریت تصاویر"
                    : "باز کردن مدیریت تصاویر صفحه اصلی"}
                </button>
              </div>
              {showSiteAssets && <AdminSiteAssetsManager />}
            </section>

            {/* دکمه باز و بسته کردن کنترل ماژول‌های پروفایل استاندارد بازیکن */}
            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-rose-800" />
                  <h2 className="text-sm font-extrabold text-slate-900">
                    کنترل ماژول‌های پروفایل استاندارد (ورزشکار، والدین، مربی)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowProfileModules((prev) => !prev)}
                  className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold transition"
                >
                  {showProfileModules
                    ? "بستن تنظیمات ماژول‌ها"
                    : "باز کردن تنظیمات ماژول‌های پروفایل"}
                </button>
              </div>
              {showProfileModules && <AdminProfileModulesControl />}
            </section>

            {/* گزارش جامع ۳۶۰ درجه ورزشکاران برای مدیر */}
            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-rose-800" />
                <h2 className="text-sm font-extrabold text-slate-900">
                  گزارش جامع ۳۶۰ درجه ورزشکاران
                </h2>
              </div>

              {adminAthletes.length === 0 ? (
                <p className="text-xs text-slate-500">
                  هنوز ورزشکاری در سامانه ثبت نشده است.
                </p>
              ) : (
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <select
                    value={selectedAdminAthleteId}
                    onChange={(e) => setSelectedAdminAthleteId(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                  >
                    {adminAthletes.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.full_name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const found = adminAthletes.find(
                        (a) => a.id === selectedAdminAthleteId
                      );
                      if (found) {
                        setAdminReportAthlete({
                          id: found.id,
                          name: found.full_name,
                        });
                      }
                    }}
                    className="rounded-xl bg-slate-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold transition shrink-0"
                  >
                    مشاهده گزارش ۳۶۰ درجه
                  </button>
                </div>
              )}
            </section>

            {/* لیست بدهکاران شهریه و ارسال سریع پیامک یادآوری */}
            <AdminInsuranceAlert />
            <TuitionDebtorsList />

            {/* رسیدها و پرداخت‌های شهریه در انتظار تأیید */}
            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <CreditCard className="h-4 w-4 text-emerald-700" />
                پرداخت‌های شهریه در انتظار تأیید ({pendingPayments.length} مورد)
              </h2>

              {pendingPayments.length === 0 ? (
                <p className="text-xs text-slate-500">
                  در حال حاضر پرداخت یا رسیدی در انتظار تأیید وجود ندارد.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pendingPayments.map((pay) => (
                    <div
                      key={pay.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-emerald-50/50 p-3 text-xs border border-emerald-200/70"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-black text-slate-900">
                            {pay.athlete_name || "ورزشکار"}
                          </span>
                          <span className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[11px] font-bold">
                            {Number(pay.amount).toLocaleString("fa-IR")} تومان
                          </span>
                          <span className="rounded-md bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold">
                            {pay.payment_method === "card_receipt"
                              ? "رسید کارت‌به‌کارت"
                              : "درگاه آنلاین"}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                          {pay.tracking_code && (
                            <span>
                              کد پیگیری: <strong>{pay.tracking_code}</strong>
                            </span>
                          )}
                          {pay.receipt_url && (
                            <a
                              href={pay.receipt_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-bold text-rose-800 hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" />
                              مشاهده رسید
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <TuitionReminderButtons
                          athleteName={pay.athlete_name || "ورزشکار"}
                          phone={pay.athlete_phone}
                          remainingAmount={Number(pay.amount || 0)}
                        />
                        <button
                          type="button"
                          onClick={() => handleVerifyPayment(pay)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white transition"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>تأیید پرداخت</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRejectPayment(pay)}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-100 hover:bg-rose-200 px-2.5 py-1.5 text-[11px] font-bold text-rose-800 transition"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>رد</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <Wallet className="h-4 w-4 text-rose-800" />
                  وضعیت ظرفیت و مالی کلاس‌ها (زنده از دیتابیس)
                </h2>
                <Link
                  href="/dashboard/classes"
                  className="text-xs font-bold text-rose-800 hover:underline"
                >
                  ویرایش کلاس‌ها
                </Link>
              </div>
              {classSummary.length === 0 ? (
                <p className="text-xs text-slate-500">
                  داده‌ای یافت نشد. مطمئن شوید فایل SQL در Supabase اجرا شده
                  است.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {classSummary.map((c) => (
                    <div
                      key={c.class_id}
                      className="rounded-xl bg-slate-50 p-3 border border-slate-100"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-slate-900">
                          {c.class_title}
                        </span>
                        <span className="rounded-lg bg-slate-900/10 px-2 py-0.5 text-xs font-bold text-slate-900">
                          {c.enrolled_count} / {c.capacity} نفر
                        </span>
                      </div>
                      <div className="mt-2 flex justify-between text-[11px] text-slate-600">
                        <span>
                          دریافتی:{" "}
                          <strong className="text-emerald-700">
                            {Number(c.total_collected_tuition).toLocaleString(
                              "fa-IR"
                            )}
                          </strong>
                        </span>
                        <span>
                          مانده:{" "}
                          <strong className="text-rose-800">
                            {Number(c.total_outstanding_tuition).toLocaleString(
                              "fa-IR"
                            )}
                          </strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <Users className="h-4 w-4 text-amber-600" />
                درخواست‌های تعیین سطح ({placements.length} مورد)
              </h2>
              {placements.length === 0 ? (
                <p className="text-xs text-slate-500">
                  هنوز درخواستی از صفحه اول ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {placements.map((p) => {
                    const st = formatPlacementStatus(p.status);
                    return (
                      <div
                        key={p.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-amber-50/60 p-3 text-xs border border-amber-200/60"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-800">
                              {p.applicant_name}{" "}
                              {p.age ? "(" + p.age + " ساله)" : ""}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${st.cls}`}
                            >
                              {st.label}
                            </span>
                          </div>
                          <a
                            href={`tel:${p.parent_phone}`}
                            className="mt-1 inline-block text-slate-600 hover:text-rose-800 font-medium"
                          >
                            {p.parent_phone}
                          </a>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {p.status !== "contacted" && (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdatePlacementStatus(p.id, "contacted")
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-100 hover:bg-sky-200 px-2.5 py-1.5 text-[11px] font-bold text-sky-900 transition"
                            >
                              <PhoneCall className="h-3.5 w-3.5" />
                              <span>تماس گرفته شد</span>
                            </button>
                          )}
                          {p.status !== "completed" && (
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdatePlacementStatus(p.id, "completed")
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 px-2.5 py-1.5 text-[11px] font-bold text-emerald-900 transition"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>انجام شد</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              handleDeletePlacement(p.id, p.applicant_name)
                            }
                            title="حذف درخواست"
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-100 hover:bg-rose-200 px-2.5 py-1.5 text-[11px] font-bold text-rose-800 transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>حذف</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* پنجره بازشونده گزارش جامع ۳۶۰ درجه برای مدیر */}
            {adminReportAthlete && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm print:static print:bg-white print:p-0 print:block">
                <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-slate-50 p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4 print:max-h-none print:overflow-visible print:border-0 print:shadow-none print:bg-white print:p-0">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
                    <h3 className="text-sm sm:text-base font-black text-slate-900">
                      گزارش جامع ۳۶۰ درجه: {adminReportAthlete.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setAdminReportAthlete(null)}
                      className="rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 px-3 py-1.5 text-xs font-bold transition"
                    >
                      بستن ✕
                    </button>
                  </div>

                  <AthleteReport360
                    athleteId={adminReportAthlete.id}
                    athleteName={adminReportAthlete.name}
                  />
                </div>
              </div>
            )}
          </>
        )}

        {/* نمای مربی سالن */}
        {user.role === "coach" && (
          <div className="space-y-4">
            <Link
              href="/dashboard/coach"
              className="flex items-center justify-between rounded-2xl bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 p-4 text-white shadow-md hover:opacity-95 transition"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-white/15 p-2.5">
                  <Sparkles className="h-5 w-5 text-amber-300" />
                </div>
                <div>
                  <div className="text-sm font-black">
                    ورود به پنل هوشمند مربی سالن
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    ثبت محتوای جلسه (۱ تا ۲۴)، ارزیابی فنی سرفصل‌محور، رکورد
                    جسمانی و تگ رفتاری
                  </div>
                </div>
              </div>
              <ChevronLeft className="h-5 w-5 text-amber-300 shrink-0" />
            </Link>

            <Link
              href="/dashboard/analytics"
              className="flex items-center justify-between rounded-2xl bg-white p-4 text-slate-900 shadow-sm border border-slate-200 hover:border-rose-300 transition"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-rose-50 p-2.5">
                  <BarChart3 className="h-5 w-5 text-rose-800" />
                </div>
                <div>
                  <div className="text-sm font-extrabold">
                    گزارش تحلیلی کلاس و تأیید تکالیف
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    نقاط ضعف کلاس، سرفصل‌های از دست‌رفته غایبین و لیست آماده
                    ارتقا
                  </div>
                </div>
              </div>
              <ChevronLeft className="h-5 w-5 text-slate-400 shrink-0" />
            </Link>

            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <ClipboardCheck className="h-4 w-4 text-rose-800" />
                  بریفینگ سریع کلاس‌های شما
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={briefingSession}
                    onChange={(e) => setBriefingSession(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-800"
                  >
                    {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        جلسه {n}
                      </option>
                    ))}
                  </select>
                  {coachClassTitles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {coachClassTitles.map((title) => (
                        <span
                          key={title}
                          className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-amber-200"
                        >
                          {title}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {briefing.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
                  هنوز ورزشکاری در کلاس‌های اختصاص‌یافته به شما ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-3">
                  {briefing.map((b) => (
                    <div
                      key={b.athlete_id}
                      className="rounded-xl border border-slate-200 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <img
                            src={
                              avatarsById[b.athlete_id] || "/kasra-logo.jpg"
                            }
                            alt={b.full_name}
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                            className="h-10 w-10 rounded-full object-cover border border-slate-200"
                          />
                          <div>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedAthlete({
                                  id: b.athlete_id,
                                  name: b.full_name,
                                })
                              }
                              className="text-right text-sm font-bold text-slate-900 hover:text-rose-800 hover:underline transition"
                            >
                              {b.full_name}
                            </button>
                            <div className="text-[11px] text-slate-500">
                              کد {b.class_code} | امتیاز کل:{" "}
                              {b.current_overall_rating}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedAthlete({
                                id: b.athlete_id,
                                name: b.full_name,
                              })
                            }
                            className="rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700 transition"
                          >
                            پرونده
                          </button>
                          {b.readiness_status !== "optimal" && (
                            <span className="flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800">
                              <AlertCircle className="h-3 w-3" />
                              هشدار فشار تمرینی
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="mt-2.5 grid grid-cols-3 gap-2">
                        <button
                          onClick={() => recordAttendance(b, "present")}
                          className="rounded-lg bg-emerald-600 py-1.5 text-xs font-bold text-white"
                        >
                          حاضر
                        </button>
                        <button
                          onClick={() => recordAttendance(b, "late")}
                          className="rounded-lg bg-amber-500 py-1.5 text-xs font-bold text-white"
                        >
                          تأخیر
                        </button>
                        <button
                          onClick={() => recordAttendance(b, "absent")}
                          className="rounded-lg bg-rose-600 py-1.5 text-xs font-bold text-white"
                        >
                          غایب
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* پنجره بازشونده پروفایل استاندارد بازیکن و گزارش ۳۶۰ درجه برای مربی */}
            {selectedAthlete && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm print:static print:bg-white print:p-0 print:block">
                <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-slate-50 p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4 print:max-h-none print:overflow-visible print:border-0 print:shadow-none print:bg-white print:p-0">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
                    <h3 className="text-sm sm:text-base font-black text-slate-900">
                      پرونده استاندارد بازیکن: {selectedAthlete.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSelectedAthlete(null)}
                      className="rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 px-3 py-1.5 text-xs font-bold transition"
                    >
                      بستن ✕
                    </button>
                  </div>

                  <AthleteAdvancedProfile
                    athleteId={selectedAthlete.id}
                    viewerRole="coach"
                  />

                  <div className="border-t border-slate-200 pt-4">
                    <AthleteReport360
                      athleteId={selectedAthlete.id}
                      athleteName={selectedAthlete.name}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* نمای والدین */}
        {user.role === "parent" && (
          <section className="space-y-4">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 px-1">
              <Users className="h-4 w-4 text-rose-800" />
              وضعیت فرزندان شما در آکادمی ({parentChildren.length} نفر)
            </h2>
            {parentChildren.length === 0 ? (
              <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200 text-center">
                <Award className="mx-auto h-10 w-10 text-amber-500" />
                <p className="mt-2 text-xs leading-6 text-slate-600">
                  هنوز ورزشکاری به حساب کاربری شما متصل نشده است. از بخش مدیریت
                  آکادمی درخواست اتصال پرونده فرزندتان را ثبت کنید.
                </p>
              </div>
            ) : (
              parentChildren.map((child) => (
                <div key={child.athlete_id} className="space-y-3">
                  <div className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <div className="flex items-center gap-3">
                        <img
                          src={
                            avatarsById[child.athlete_id] || "/kasra-logo.jpg"
                          }
                          alt={child.athlete_name}
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                          className="h-12 w-12 rounded-full object-cover border border-slate-200"
                        />
                        <div>
                          <div className="text-base font-extrabold text-slate-900">
                            {child.athlete_name}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {child.level_title ||
                              (child.current_level_id
                                ? "سطح " + child.current_level_id
                                : "در انتظار سطح‌بندی")}
                          </div>
                        </div>
                      </div>
                      <span className="rounded-xl bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                        {(child.total_xp ?? 0) + " XP"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <div className="text-[10px] text-slate-500">
                          کلاس فعلی
                        </div>
                        <div className="font-bold text-slate-800 mt-0.5">
                          {child.class_title || "هنوز کلاس‌بندی نشده"}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <div className="text-[10px] text-slate-500">
                          آخرین حضور و غیاب
                        </div>
                        <div className="font-bold text-slate-800 mt-0.5">
                          {formatAttendanceStatus(child.last_attendance_status)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <div className="text-[10px] text-slate-500">
                          وضعیت شهریه
                        </div>
                        <div className="font-bold text-slate-800 mt-0.5">
                          {formatPaymentStatus(child.payment_status)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <div className="text-[10px] text-slate-500">
                          مانده شهریه
                        </div>
                        <div className="font-bold text-rose-800 mt-0.5">
                          {child.remaining_tuition !== null
                            ? Number(child.remaining_tuition).toLocaleString(
                                "fa-IR"
                              ) + " تومان"
                            : "—"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* نمایش شماره کارت جهت واریز شهریه */}
                  <TuitionCardInfoBox />

                  {/* پرداخت و ثبت رسید شهریه توسط والدین */}
                  <ParentTuitionPaymentBox
                    athleteId={child.athlete_id}
                    parentId={user.id}
                    remainingTuition={child.remaining_tuition}
                    onSuccess={() => loadRoleData(user)}
                  />
                    athleteId={child.athlete_id}
                    parentId={user.id}
                    remainingTuition={child.remaining_tuition}
                    onSuccess={() => loadRoleData(user)}
                  />
                  {/* نمایش شماره کارت جهت واریز شهریه */}
                  <TuitionCardInfoBox />

                  {/* پرداخت و ثبت رسید شهریه توسط والدین */}
                  <ParentTuitionPaymentBox
                    athleteId={child.athlete_id}
                    parentId={user.id}
                    remainingTuition={child.remaining_tuition}
                    onSuccess={() => loadRoleData(user)}
                  />

                  {/* وضعیت، تاریخ انقضا و لینک ورود به سامانه بیمه ورزشی */}
                  <AthleteInsuranceCard
                    athleteId={child.athlete_id}
                    title={`کارت بیمه ورزشی — ${child.athlete_name}`}
                  />

                  {/* کارنامه تحلیلی ۳۶۰ درجه فرزند */}
                  <AthleteReportCard
                    athleteId={child.athlete_id}
                    athleteName={child.athlete_name}
                    viewerRole="parent"
                    isAthleteView={false}
                  />

                  {/* کارنامه تحلیلی ۳۶۰ درجه فرزند */}
                  <AthleteReportCard
                    athleteId={child.athlete_id}
                    athleteName={child.athlete_name}
                    viewerRole="parent"
                    isAthleteView={false}
                  />

                  {/* گزارش جامع ۳۶۰ درجه قابل چاپ */}
                  <AthleteReport360
                    athleteId={child.athlete_id}
                    athleteName={child.athlete_name}
                  />
                </div>
              ))
            )}
          </section>
        )}

        {/* نمای ورزشکار */}
        {user.role === "athlete" && (
          <div className="space-y-5">
            <AthleteInsuranceCard athleteId={user.id} />

            <AthleteCurriculumView athleteId={user.id} />

            <AthleteReportCard
              athleteId={user.id}
              athleteName={user.full_name}
              isAthleteView={true}
              viewerRole="athlete"
            />
          </div>
        )}
        
        {/* فرم تغییر رمز عبور برای همه کاربران */}
        {!user.is_demo && (
          <section className="pt-2">
            <ChangePasswordCard profileId={user.id} />
          </section>
        )}
      </div>
    </main>
  );
}
