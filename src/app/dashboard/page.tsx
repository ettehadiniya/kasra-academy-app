"use client";

import CoachCourtPanel, { CoachClassItem } from "@/components/CoachCourtPanel";
import CoachHomeDrillQuickBar from "@/components/CoachHomeDrillQuickBar";
import CoachPayrollPanel from "@/components/CoachPayrollPanel";
import AdminHomeDrillManager from "@/components/AdminHomeDrillManager";
import WeeklyHomeDrillsBox from "@/components/WeeklyHomeDrillsBox";
import AthleteInsuranceCard from "@/components/AthleteInsuranceCard";
import AthleteAdvancedProfile from "@/components/AthleteAdvancedProfile";
import AthleteCurriculumView from "@/components/AthleteCurriculumView";
import AdminProfileModulesControl from "@/components/AdminProfileModulesControl";
import AdminInsuranceAlert from "@/components/AdminInsuranceAlert";
import AdminTermsManager from "@/components/AdminTermsManager";
import TuitionDebtorsList from "@/components/TuitionDebtorsList";
import TuitionReminderButtons from "@/components/TuitionReminderButtons";
import ChangePasswordCard from "@/components/ChangePasswordCard";
import AthleteReportCard from "@/components/AthleteReportCard";
import AthleteReport360 from "@/components/AthleteReport360";
import ParentTuitionPaymentBox from "@/components/ParentTuitionPaymentBox";
import UserNotificationsBox from "@/components/UserNotificationsBox";
import AdminSiteAssetsManager from "@/components/AdminSiteAssetsManager";
import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { uploadProfileAvatar } from "@/lib/avatar";
import { resolveMediaUrl, normalizeIranPhoneForSms } from "@/lib/media";
import {
  LogOut,
  Users,
  CheckCircle2,
  Wallet,
  Award,
  Layers,
  ChevronLeft,
  ChevronDown,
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
  Dumbbell,
} from "lucide-react";

type UserSession = {
  id: string;
  full_name: string;
  role: "admin" | "manager" | "coach" | "instructor" | "athlete" | "parent";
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

type PaymentRow = {
  id: string;
  athlete_id: string;
  parent_id: string | null;
  class_id: string | null;
  amount: number;
  payment_method: string;
  tracking_code: string | null;
  receipt_url: string | null;
  status: "pending" | "verified" | "approved" | "rejected";
  created_at: string;
  athlete_name?: string;
  contact_phone?: string | null;
};

type DirectEnrollmentPaymentRow = {
  id: string;
  athlete_id: string;
  class_id: string | null;
  paid_amount: number | null;
  payment_status: string | null;
  enrollment_status: string | null;
  updated_at?: string | null;
  enrolled_at?: string | null;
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
  tuition_amount?: number | null;
  discount_amount?: number | null;
  paid_amount?: number | null;
};

function formatPaymentStatus(
  status: string | null,
  tuitionAmount?: number | null
): string {
  if (
    tuitionAmount !== undefined &&
    tuitionAmount !== null &&
    Number(tuitionAmount) <= 0 &&
    status !== "exempt" &&
    status !== "refunded"
  ) {
    return "مبلغ شهریه ثبت نشده";
  }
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
  const [failed, setFailed] = useState(false);
  const resolved = resolveMediaUrl(avatarUrl);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  const cls =
    size === "lg"
      ? "h-14 w-14 text-base"
      : size === "sm"
      ? "h-9 w-9 text-xs"
      : "h-11 w-11 text-sm";

  if (resolved && !failed) {
    return (
      <img
        src={resolved}
        alt={name}
        onError={() => setFailed(true)}
        className={`${cls} shrink-0 rounded-full object-cover border-2 border-amber-300/80 bg-slate-900 shadow`}
      />
    );
  }

  return (
    <div
      className={`${cls} shrink-0 rounded-full bg-slate-800 border border-amber-300/50 text-amber-200 font-black flex items-center justify-center`}
    >
      {name.trim().charAt(0) || "ک"}
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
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
  const [allPayments, setAllPayments] = useState<PaymentRow[]>([]);
  const [paymentFilter, setPaymentFilter] = useState<
    "pending" | "verified" | "rejected" | "all"
  >("all");
  const [briefing, setBriefing] = useState<BriefingRow[]>([]);
  const [coachClasses, setCoachClasses] = useState<CoachClassItem[]>([]);
  const [parentChildren, setParentChildren] = useState<ParentChildRow[]>([]);
  const [athleteMeta, setAthleteMeta] = useState<{
    classCode: string | null;
    levelTitle: string | null;
  }>({ classCode: null, levelTitle: null });
  const [weeklyDrillsCount, setWeeklyDrillsCount] = useState<number>(0);
  const [avatarsById, setAvatarsById] = useState<Record<string, string | null>>(
    {}
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [uploadingSelfAvatar, setUploadingSelfAvatar] = useState(false);

  const [showSiteAssets, setShowSiteAssets] = useState(false);
  const [showProfileModules, setShowProfileModules] = useState(false);
  const [showTermsManager, setShowTermsManager] = useState(false);
  const [showHomeDrills, setShowHomeDrills] = useState(false);
  const [showPayroll, setShowPayroll] = useState(false);
  const [showWeeklyDrills, setShowWeeklyDrills] = useState(false);
  const [showCurriculum, setShowCurriculum] = useState(false);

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
      void loadRoleData(parsed);
    } catch {
      localStorage.removeItem("kasra_user");
      router.push("/login");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        const [finRes, plRes, payRes, athRes, parRes, enrPaidRes] =
          await Promise.all([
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
              .order("created_at", { ascending: false })
              .limit(100),
            supabase
              .from("profiles")
              .select("id, full_name, phone, parent_id")
              .eq("role", "athlete")
              .order("full_name", { ascending: true }),
            supabase
              .from("profiles")
              .select("id, phone")
              .eq("role", "parent")
              .eq("is_active", true),
            supabase
              .from("enrollments")
              .select(
                "id, athlete_id, class_id, paid_amount, payment_status, enrollment_status, updated_at, enrolled_at"
              )
              .gt("paid_amount", 0),
          ]);

        if (!finRes.error && finRes.data) {
          setClassSummary(finRes.data as ClassFinanceRow[]);
        }
        if (!plRes.error && plRes.data) {
          setPlacements(plRes.data as PlacementRow[]);
        }

        const parentPhoneMap: Record<string, string> = {};
        if (!parRes.error && parRes.data) {
          for (const p of parRes.data as {
            id: string;
            phone: string | null;
          }[]) {
            const clean = normalizeIranPhoneForSms(p.phone);
            if (clean.length >= 10) parentPhoneMap[p.id] = clean;
          }
        }

        const nameMap: Record<string, string> = {};
        const phoneMap: Record<string, string | null> = {};
        if (!athRes.error && athRes.data) {
          const athleteList = athRes.data as {
            id: string;
            full_name: string;
            phone?: string | null;
            parent_id?: string | null;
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
            phoneMap[a.id] =
              (a.parent_id && parentPhoneMap[a.parent_id]) ||
              normalizeIranPhoneForSms(a.phone) ||
              null;
          }
        }

        const enrichedPayments: PaymentRow[] =
          !payRes.error && payRes.data
            ? (payRes.data as PaymentRow[]).map((item) => ({
                ...item,
                athlete_name: nameMap[item.athlete_id] || "ورزشکار",
                contact_phone:
                  (item.parent_id && parentPhoneMap[item.parent_id]) ||
                  phoneMap[item.athlete_id] ||
                  null,
              }))
            : [];

        const verifiedKeys = new Set(
          enrichedPayments
            .filter((p) => p.status === "verified" || p.status === "approved")
            .map((p) => `${p.athlete_id}::${p.class_id ?? ""}`)
        );

        const directEnrollmentPayments: PaymentRow[] =
          !enrPaidRes.error && enrPaidRes.data
            ? (enrPaidRes.data as DirectEnrollmentPaymentRow[])
                .filter(
                  (e) =>
                    e.enrollment_status !== "cancelled" &&
                    Number(e.paid_amount || 0) > 0 &&
                    !verifiedKeys.has(`${e.athlete_id}::${e.class_id ?? ""}`)
                )
                .map((e) => ({
                  id: `enr_${e.id}`,
                  athlete_id: e.athlete_id,
                  parent_id: null,
                  class_id: e.class_id,
                  amount: Number(e.paid_amount || 0),
                  payment_method: "direct",
                  tracking_code: "ثبت مستقیم در پرونده",
                  receipt_url: null,
                  status: "verified",
                  created_at:
                    e.updated_at || e.enrolled_at || new Date().toISOString(),
                  athlete_name: nameMap[e.athlete_id] || "ورزشکار",
                  contact_phone: phoneMap[e.athlete_id] || null,
                }))
            : [];

        const mergedPayments = [
          ...enrichedPayments,
          ...directEnrollmentPayments,
        ].sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );

        setAllPayments(mergedPayments);
      } else if (session.role === "coach" || session.role === "instructor") {
        const { data: myClasses, error: clsErr } = await supabase
          .from("classes")
          .select("id, class_code, title")
          .or(`coach_id.eq.${session.id},assistant_coach_id.eq.${session.id}`);

        const allowedClasses =
          !clsErr && myClasses ? (myClasses as CoachClassItem[]) : [];
        setCoachClasses(allowedClasses);
        const allowedIds = new Set(allowedClasses.map((c) => c.id));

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
        const deduped = new Map<string, BriefingRow>();
        for (const row of allBriefing) {
          if (allowedIds.has(row.class_id)) {
            deduped.set(`${row.class_id}::${row.athlete_id}`, row);
          }
        }
        setBriefing(Array.from(deduped.values()));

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
            .select("*")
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
              tuition_amount: null,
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
      } else if (session.role === "athlete") {
        const { data: enr } = await supabase
          .from("enrollments")
          .select("classes(class_code, level_id)")
          .eq("athlete_id", session.id)
          .eq("enrollment_status", "active")
          .order("enrolled_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        let levelNum: number | null = null;
        if (enr) {
          const row = enr as {
            classes?:
              | { class_code?: string | null; level_id?: number | null }
              | Array<{ class_code?: string | null; level_id?: number | null }>
              | null;
          };
          const cls = Array.isArray(row.classes) ? row.classes[0] : row.classes;
          levelNum = cls?.level_id ?? null;
          setAthleteMeta({
            classCode: cls?.class_code ?? null,
            levelTitle: levelNum ? `سطح ${levelNum}` : null,
          });
        }

        const drillsQuery = levelNum
          ? supabase
              .from("home_drills")
              .select("id", { count: "exact", head: true })
              .eq("is_active", true)
              .eq("level_id", levelNum)
          : supabase
              .from("home_drills")
              .select("id", { count: "exact", head: true })
              .eq("is_active", true);

        const { count } = await drillsQuery;
        setWeeklyDrillsCount(count ?? 0);
      }
    } catch (err) {
      console.error("Dashboard load error:", err);
      setStatusMsg("برخی بخش‌های داشبورد در حال بارگذاری مجدد هستند.");
    }
  }

  async function refreshFinanceAndPayments() {
    if (!user) return;
    await loadRoleData(user);
  }

  async function handleVerifyPayment(payment: PaymentRow) {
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
      setStatusMsg(
        `پرداخت ${Number(payment.amount).toLocaleString("fa-IR")} تومان برای «${
          payment.athlete_name || "ورزشکار"
        }» تأیید شد.`
      );
      await refreshFinanceAndPayments();
    }
  }

  async function handleRejectPayment(payment: PaymentRow) {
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
      setStatusMsg("پرداخت مورد نظر رد شد.");
      await refreshFinanceAndPayments();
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

  function handleLogout() {
    localStorage.removeItem("kasra_user");
    router.push("/login");
  }

  const paymentCounts = useMemo(() => {
    let pending = 0;
    let verified = 0;
    let verifiedSum = 0;
    let rejected = 0;
    for (const p of allPayments) {
      if (p.status === "pending") pending += 1;
      else if (p.status === "verified" || p.status === "approved") {
        verified += 1;
        verifiedSum += Number(p.amount || 0);
      } else if (p.status === "rejected") rejected += 1;
    }
    return { pending, verified, verifiedSum, rejected };
  }, [allPayments]);

  const filteredPayments = useMemo(() => {
    if (paymentFilter === "all") return allPayments;
    if (paymentFilter === "verified") {
      return allPayments.filter(
        (p) => p.status === "verified" || p.status === "approved"
      );
    }
    return allPayments.filter((p) => p.status === paymentFilter);
  }, [allPayments, paymentFilter]);

  const coachClassIdMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of coachClasses) map[c.class_code] = c.id;
    return map;
  }, [coachClasses]);

  if (!user) return null;

  const isAdmin = user.role === "admin" || user.role === "manager";
  const isCoach = user.role === "coach" || user.role === "instructor";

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
                : isCoach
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
                      مدیریت کلاس‌ها، ظرفیت و شهریه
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

            {/* مدیریت تکالیف خانگی */}
            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Dumbbell className="h-4 w-4 text-rose-800" />
                  <h2 className="text-sm font-extrabold text-slate-900">
                    مدیریت تکالیف و تمرین‌های خانگی
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHomeDrills((prev) => !prev)}
                  className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold transition"
                >
                  {showHomeDrills
                    ? "بستن تکالیف خانگی"
                    : "باز کردن تکالیف خانگی"}
                </button>
              </div>
              {showHomeDrills && <AdminHomeDrillManager />}
            </section>

            {/* مدیریت حق‌الزحمه مربیان */}
            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-rose-800" />
                  <h2 className="text-sm font-extrabold text-slate-900">
                    حق‌الزحمه مربیان بر اساس جلسات برگزارشده
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPayroll((prev) => !prev)}
                  className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold transition"
                >
                  {showPayroll ? "بستن حق‌الزحمه" : "باز کردن حق‌الزحمه مربیان"}
                </button>
              </div>
              {showPayroll && (
                <CoachPayrollPanel
                  actorProfileId={user.id}
                  role={user.role as "admin" | "manager"}
                />
              )}
            </section>

            {/* مدیریت فعال و غیرفعال کردن ترم‌ها */}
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

            {/* مدیریت تصاویر و تنظیمات صفحه اصلی */}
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

            {/* کنترل ماژول‌های پروفایل استاندارد بازیکن */}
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

            <AdminInsuranceAlert />
            <TuitionDebtorsList />

            {/* تمام پرداخت‌ها و رسیدهای شهریه با فیلتر وضعیت */}
            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <CreditCard className="h-4 w-4 text-emerald-700" />
                  <span>پرداخت‌ها و رسیدهای شهریه</span>
                </h2>
                <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                  جمع تأییدشده:{" "}
                  {paymentCounts.verifiedSum.toLocaleString("fa-IR")} تومان
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    {
                      key: "all",
                      label: `همه (${allPayments.length.toLocaleString("fa-IR")})`,
                    },
                    {
                      key: "pending",
                      label: `در انتظار (${paymentCounts.pending.toLocaleString("fa-IR")})`,
                    },
                    {
                      key: "verified",
                      label: `تأییدشده (${paymentCounts.verified.toLocaleString("fa-IR")})`,
                    },
                    {
                      key: "rejected",
                      label: `ردشده (${paymentCounts.rejected.toLocaleString("fa-IR")})`,
                    },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setPaymentFilter(t.key)}
                    className={`rounded-xl px-3 py-1.5 text-[11px] font-bold transition ${
                      paymentFilter === t.key
                        ? "bg-slate-900 text-amber-300"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {filteredPayments.length === 0 ? (
                <p className="text-xs text-slate-500">
                  در این فیلتر رکورد پرداختی ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {filteredPayments.map((pay) => {
                    const isPending = pay.status === "pending";
                    const isVerified =
                      pay.status === "verified" || pay.status === "approved";

                    return (
                      <div
                        key={pay.id}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl p-3 text-xs border ${
                          isVerified
                            ? "bg-emerald-50/60 border-emerald-200"
                            : isPending
                            ? "bg-amber-50/60 border-amber-200"
                            : "bg-rose-50/50 border-rose-200"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-black text-slate-900">
                              {pay.athlete_name || "ورزشکار"}
                            </span>
                            <span className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[11px] font-bold">
                              {Number(pay.amount).toLocaleString("fa-IR")} تومان
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                isVerified
                                  ? "bg-emerald-600 text-white"
                                  : isPending
                                  ? "bg-amber-200 text-amber-950"
                                  : "bg-rose-200 text-rose-900"
                              }`}
                            >
                              {isVerified
                                ? "تأییدشده"
                                : isPending
                                ? "در انتظار تأیید"
                                : "ردشده"}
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
                                href={
                                  resolveMediaUrl(pay.receipt_url) ||
                                  pay.receipt_url
                                }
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
                            phone={pay.contact_phone}
                            remainingAmount={
                              isPending ? Number(pay.amount || 0) : undefined
                            }
                          />
                          {isPending && (
                            <>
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
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* وضعیت ظرفیت و مالی کلاس‌ها */}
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
                  داده‌ای یافت نشد. مطمئن شوید ویوی مالی در Supabase ایجاد شده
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

            {/* درخواست‌های تعیین سطح */}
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
                    const cleanPhone = normalizeIranPhoneForSms(p.parent_phone);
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
                            href={`tel:${cleanPhone || p.parent_phone}`}
                            dir="ltr"
                            className="mt-1 inline-block text-slate-600 hover:text-rose-800 font-medium"
                          >
                            {cleanPhone || p.parent_phone}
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
        {isCoach && (
          <div className="space-y-4">
            <CoachCourtPanel
              coachClasses={coachClasses}
              briefing={briefing}
              avatarsById={avatarsById}
              recordedBy={user.is_demo ? null : user.id}
              onOpenAthlete={(athlete) => setSelectedAthlete(athlete)}
            />

            {!user.is_demo && (
              <>
                <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                      <Dumbbell className="h-4 w-4 text-rose-800" />
                      <span>تکالیف خانگی و تأیید ارسال‌ها</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowHomeDrills((prev) => !prev)}
                      className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-bold transition"
                    >
                      {showHomeDrills ? "بستن" : "مدیریت تکالیف"}
                    </button>
                  </div>
                  {showHomeDrills && (
                    <CoachHomeDrillQuickBar
                      selectedClassCode={coachClasses[0]?.class_code}
                      classIdMap={coachClassIdMap}
                      actorProfileId={user.id}
                    />
                  )}
                </section>

                <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                      <Wallet className="h-4 w-4 text-rose-800" />
                      <span>جلسات و حق‌الزحمه من</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPayroll((prev) => !prev)}
                      className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-bold transition"
                    >
                      {showPayroll ? "بستن" : "مشاهده حق‌الزحمه"}
                    </button>
                  </div>
                  {showPayroll && (
                    <CoachPayrollPanel
                      actorProfileId={user.id}
                      role={user.role as "coach" | "instructor"}
                    />
                  )}
                </section>
              </>
            )}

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
                        <UserAvatar
                          name={child.athlete_name}
                          avatarUrl={avatarsById[child.athlete_id]}
                          size="md"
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
                          {formatPaymentStatus(
                            child.payment_status,
                            child.tuition_amount
                          )}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <div className="text-[10px] text-slate-500">
                          مانده شهریه
                        </div>
                        <div className="font-bold text-rose-800 mt-0.5">
                          {child.tuition_amount !== undefined &&
                          child.tuition_amount !== null &&
                          Number(child.tuition_amount) <= 0
                            ? "—"
                            : child.remaining_tuition !== null
                            ? Number(child.remaining_tuition).toLocaleString(
                                "fa-IR"
                              ) + " تومان"
                            : "—"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* باکس کشویی شهریه و بیمه ورزشی */}
                  <ParentTuitionPaymentBox
                    athleteId={child.athlete_id}
                    parentId={user.id}
                    remainingTuition={child.remaining_tuition}
                    tuitionAmount={child.tuition_amount}
                    paymentStatus={child.payment_status}
                    onSuccess={() => void loadRoleData(user)}
                  />

                  <AthleteInsuranceCard
                    athleteId={child.athlete_id}
                    title={`کارت بیمه ورزشی — ${child.athlete_name}`}
                  />

                  {/* کارت ترکیبی عضویت+XP + باکس هفتگی تکالیف + کارنامه */}
                  <AthleteReportCard
                    athleteId={child.athlete_id}
                    athleteName={child.athlete_name}
                    classCode={child.class_code}
                    levelTitle={child.level_title}
                    viewerRole="parent"
                    isAthleteView={false}
                    topSlot={
                      <WeeklyHomeDrillsBox
                        athleteId={child.athlete_id}
                        actorProfileId={user.id}
                        canSubmit={false}
                      />
                    }
                  />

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
          <div className="space-y-4">
            <AthleteReportCard
              athleteId={user.id}
              athleteName={user.full_name}
              classCode={athleteMeta.classCode}
              levelTitle={athleteMeta.levelTitle}
              isAthleteView={true}
              viewerRole="athlete"
              topSlot={
                <div className="space-y-4">
                  <section className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowWeeklyDrills((prev) => !prev)}
                      aria-expanded={showWeeklyDrills}
                      className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-9 w-9 rounded-xl bg-amber-500/15 text-amber-800 flex items-center justify-center shrink-0">
                          <Dumbbell className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h2 className="text-sm font-extrabold text-slate-900 truncate">
                              برنامه هفتگی تمرینات در خانه
                            </h2>
                            <span className="rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-[11px] font-black shrink-0">
                              {weeklyDrillsCount.toLocaleString("fa-IR")}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate">
                            برای مشاهده یا ارسال تمرین‌ها، باز کنید
                          </p>
                        </div>
                      </div>

                      <ChevronDown
                        className={`h-4 w-4 text-slate-500 transition-transform duration-200 shrink-0 ${
                          showWeeklyDrills ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {showWeeklyDrills && (
                      <div className="border-t border-slate-100 p-3 sm:p-4">
                        <WeeklyHomeDrillsBox
                          athleteId={user.id}
                          actorProfileId={user.id}
                          canSubmit={true}
                        />
                      </div>
                    )}
                  </section>

                  <AthleteInsuranceCard athleteId={user.id} />

                  <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
                    <button
                      type="button"
                      onClick={() => setShowCurriculum((prev) => !prev)}
                      aria-expanded={showCurriculum}
                      className="w-full flex items-center justify-between gap-3 text-right"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-9 w-9 rounded-xl bg-rose-950/10 text-rose-900 flex items-center justify-center shrink-0">
                          <BookOpen className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-sm font-extrabold text-slate-900 truncate">
                            سرفصل‌های آموزشی و آزمون‌های ترم
                          </h2>
                          <p className="text-[11px] text-slate-500 truncate">
                            برای مشاهده سرفصل‌ها و شرکت در آزمون، باز کنید
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
                          {showCurriculum ? "بستن" : "باز کردن"}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${
                            showCurriculum ? "rotate-180" : ""
                          }`}
                        />
                      </div>
                    </button>

                    {showCurriculum && (
                      <div className="border-t border-slate-100 pt-3">
                        <AthleteCurriculumView athleteId={user.id} />
                      </div>
                    )}
                  </section>
                </div>
              }
            />
          </div>
        )}

        {!user.is_demo && (
          <section className="pt-2">
            <ChangePasswordCard profileId={user.id} />
          </section>
        )}
      </div>
    </main>
  );
}
