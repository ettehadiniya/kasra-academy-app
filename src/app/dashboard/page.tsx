"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { uploadProfileAvatar } from "@/lib/avatar";
import { resolveMediaUrl } from "@/lib/media";
import AdminOperationsAccordions from "@/components/AdminOperationsAccordions";
import AdminDiscountCodesManager from "@/components/AdminDiscountCodesManager";
import AdminInstallmentManager from "@/components/AdminInstallmentManager";
import CoachCourtPanel, { CoachClassItem } from "@/components/CoachCourtPanel";
import CoachHomeDrillQuickBar from "@/components/CoachHomeDrillQuickBar";
import TargetedDrillAssigner from "@/components/TargetedDrillAssigner";
import CoachPayrollPanel from "@/components/CoachPayrollPanel";
import AdminHomeDrillManager from "@/components/AdminHomeDrillManager";
import WeeklyHomeDrillsBox from "@/components/WeeklyHomeDrillsBox";
import AthleteInsuranceCard from "@/components/AthleteInsuranceCard";
import AthleteAdvancedProfile from "@/components/AthleteAdvancedProfile";
import AthleteCurriculumView from "@/components/AthleteCurriculumView";
import AdminProfileModulesControl from "@/components/AdminProfileModulesControl";
import AdminInsuranceAlert from "@/components/AdminInsuranceAlert";
import AdminTermsManager from "@/components/AdminTermsManager";
import ChangePasswordCard from "@/components/ChangePasswordCard";
import AthleteReportCard from "@/components/AthleteReportCard";
import AthleteReport360 from "@/components/AthleteReport360";
import ParentTuitionPaymentBox from "@/components/ParentTuitionPaymentBox";
import UserNotificationsBox from "@/components/UserNotificationsBox";
import AdminSiteAssetsManager from "@/components/AdminSiteAssetsManager";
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
  BarChart3,
  Headphones,
  Image as ImageIcon,
  Sliders,
  FileText,
  CalendarDays,
  Dumbbell,
  Lock,
  Tag,
  SplitSquareHorizontal,
} from "lucide-react";

type UserSession = {
  id: string;
  full_name: string;
  role: "admin" | "manager" | "coach" | "instructor" | "athlete" | "parent";
  phone: string;
  username?: string;
  avatar_url?: string | null;
  is_demo?: boolean;
  panel_access_restricted?: boolean;
  panel_restriction_category?: string | null;
  panel_restriction_reason?: string | null;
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
  admin_discount_percent?: number | null;
  paid_amount?: number | null;
  panel_access_restricted?: boolean;
  panel_restriction_category?: string | null;
  panel_restriction_reason?: string | null;
};

const DEFAULT_TUITION_CARD = {
  number: "6037-9982-6068-6869",
  holder: "مجتبی اتحادی نیا",
};

function getRestrictionCategoryLabel(category?: string | null): string {
  switch (category) {
    case "unpaid_tuition":
      return "عدم تسویه حساب شهریه";
    case "insurance_docs":
      return "نقص بیمه یا مدارک";
    case "disciplinary_admin":
      return "محدودیت اداری";
    default:
      return "محدودیت دسترسی";
  }
}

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
  const [briefing, setBriefing] = useState<BriefingRow[]>([]);
  const [coachClasses, setCoachClasses] = useState<CoachClassItem[]>([]);
  const [parentChildren, setParentChildren] = useState<ParentChildRow[]>([]);
  const [tuitionCard, setTuitionCard] = useState(DEFAULT_TUITION_CARD);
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
  const [showDiscountCodes, setShowDiscountCodes] = useState(false);
  const [showInstallmentManager, setShowInstallmentManager] = useState(false);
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
      let activeSession = session;
      if (session.id && !session.is_demo) {
        const { data: selfProfile, error: selfErr } = await supabase
          .from("profiles")
          .select(
            "avatar_url, panel_access_restricted, panel_restriction_category, panel_restriction_reason"
          )
          .eq("id", session.id)
          .maybeSingle();

        if (!selfErr && selfProfile) {
          activeSession = {
            ...session,
            avatar_url: selfProfile.avatar_url ?? session.avatar_url,
            panel_access_restricted: Boolean(
              selfProfile.panel_access_restricted
            ),
            panel_restriction_category:
              selfProfile.panel_restriction_category ?? null,
            panel_restriction_reason:
              selfProfile.panel_restriction_reason ?? null,
          };
          setUser(activeSession);
          localStorage.setItem("kasra_user", JSON.stringify(activeSession));
        }
      }

      if (activeSession.role === "admin" || activeSession.role === "manager") {
        const { data: athData, error: athErr } = await supabase
          .from("profiles")
          .select("id, full_name")
          .eq("role", "athlete")
          .order("full_name", { ascending: true });

        if (!athErr && athData) {
          const athleteList = (
            athData as { id: string; full_name: string | null }[]
          ).map((a) => ({
            id: a.id,
            full_name: a.full_name || "ورزشکار",
          }));
          setAdminAthletes(athleteList);
          if (athleteList.length > 0) {
            setSelectedAdminAthleteId((prev) => prev || athleteList[0].id);
          }
        }
      } else if (
        activeSession.role === "coach" ||
        activeSession.role === "instructor"
      ) {
        const { data: myClasses, error: clsErr } = await supabase
          .from("classes")
          .select("id, class_code, title")
          .or(
            `coach_id.eq.${activeSession.id},assistant_coach_id.eq.${activeSession.id}`
          );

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
      } else if (activeSession.role === "parent") {
        const [siteRes, viewRes, childrenRes] = await Promise.all([
          supabase
            .from("site_settings")
            .select(
              "tuition_card_number, tuition_card_holder, tuition_bank_name"
            )
            .eq("id", 1)
            .maybeSingle(),
          supabase
            .from("parent_athlete_dashboard_view")
            .select("*")
            .eq("parent_id", activeSession.id),
          supabase
            .from("profiles")
            .select(
              "id, full_name, avatar_url, panel_access_restricted, panel_restriction_category, panel_restriction_reason"
            )
            .eq("parent_id", activeSession.id)
            .eq("is_active", true)
            .order("full_name", { ascending: true }),
        ]);

        if (!siteRes.error && siteRes.data) {
          const s = siteRes.data as {
            tuition_card_number?: string | null;
            tuition_card_holder?: string | null;
            tuition_bank_name?: string | null;
          };
          const holderBase = (s.tuition_card_holder || "").trim();
          const bankBase = (s.tuition_bank_name || "").trim();
          const formattedHolder =
            holderBase && bankBase
              ? `${holderBase} — ${bankBase}`
              : holderBase || DEFAULT_TUITION_CARD.holder;
          setTuitionCard({
            number:
              (s.tuition_card_number || "").trim() ||
              DEFAULT_TUITION_CARD.number,
            holder: formattedHolder,
          });
        }

        const avatarMap: Record<string, string | null> = {};
        const restrictionMap = new Map<
          string,
          {
            restricted: boolean;
            category: string | null;
            reason: string | null;
          }
        >();
        const merged = new Map<string, ParentChildRow>();

        if (!childrenRes.error && childrenRes.data) {
          for (const child of childrenRes.data as {
            id: string;
            full_name: string;
            avatar_url: string | null;
            panel_access_restricted?: boolean | null;
            panel_restriction_category?: string | null;
            panel_restriction_reason?: string | null;
          }[]) {
            avatarMap[child.id] = child.avatar_url;
            restrictionMap.set(child.id, {
              restricted: Boolean(child.panel_access_restricted),
              category: child.panel_restriction_category ?? null,
              reason: child.panel_restriction_reason ?? null,
            });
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
              admin_discount_percent: 0,
              panel_access_restricted: Boolean(child.panel_access_restricted),
              panel_restriction_category:
                child.panel_restriction_category ?? null,
              panel_restriction_reason: child.panel_restriction_reason ?? null,
            });
          }
        }

        if (!viewRes.error && viewRes.data) {
          for (const row of viewRes.data as ParentChildRow[]) {
            const rest = restrictionMap.get(row.athlete_id);
            merged.set(row.athlete_id, {
              ...row,
              admin_discount_percent: row.admin_discount_percent ?? 0,
              panel_access_restricted: rest?.restricted ?? false,
              panel_restriction_category: rest?.category ?? null,
              panel_restriction_reason: rest?.reason ?? null,
            });
          }
        }

        const childIds = Array.from(merged.keys());
        if (childIds.length > 0) {
          const { data: enrDiscounts } = await supabase
            .from("enrollments")
            .select(
              "athlete_id, tuition_amount, discount_amount, paid_amount, admin_discount_percent"
            )
            .in("athlete_id", childIds)
            .eq("enrollment_status", "active");

          if (enrDiscounts) {
            for (const e of enrDiscounts as {
              athlete_id: string;
              tuition_amount?: number | null;
              discount_amount?: number | null;
              paid_amount?: number | null;
              admin_discount_percent?: number | null;
            }[]) {
              const existing = merged.get(e.athlete_id);
              if (!existing) continue;
              const pct = Number(e.admin_discount_percent || 0);
              const tuition = Number(e.tuition_amount || 0);
              const disc = Number(e.discount_amount || 0);
              const paid = Number(e.paid_amount || 0);
              merged.set(e.athlete_id, {
                ...existing,
                admin_discount_percent: pct,
                tuition_amount:
                  tuition > 0 ? tuition : existing.tuition_amount,
                discount_amount: disc,
                paid_amount: paid,
                remaining_tuition:
                  tuition > 0
                    ? Math.max(0, tuition - disc - paid)
                    : existing.remaining_tuition,
              });
            }
          }
        }

        setAvatarsById(avatarMap);
        setParentChildren(Array.from(merged.values()));
      } else if (activeSession.role === "athlete") {
        if (activeSession.panel_access_restricted) {
          setWeeklyDrillsCount(0);
          return;
        }

        const { data: enr } = await supabase
          .from("enrollments")
          .select("classes(class_code, level_id)")
          .eq("athlete_id", activeSession.id)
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
              {showHomeDrills && (
                <div className="space-y-4">
                  <TargetedDrillAssigner
                    actorProfileId={user.id}
                    role={user.role as "admin" | "manager"}
                  />
                  <AdminHomeDrillManager />
                </div>
              )}
            </section>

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

            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-rose-800" />
                  <h2 className="text-sm font-extrabold text-slate-900">
                    مدیریت تخفیف‌ها (تخفیف مستقیم مدیریت و کد تخفیف)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDiscountCodes((prev) => !prev)}
                  className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold transition"
                >
                  {showDiscountCodes
                    ? "بستن بخش تخفیف‌ها"
                    : "مدیریت تخفیف‌ها"}
                </button>
              </div>
              {showDiscountCodes && (
                <AdminDiscountCodesManager actorProfileId={user.id} />
              )}
            </section>

            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <SplitSquareHorizontal className="h-4 w-4 text-rose-800" />
                  <h2 className="text-sm font-extrabold text-slate-900">
                    مجوز پرداخت دو مرحله‌ای (اعضای منتخب)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInstallmentManager((prev) => !prev)}
                  className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold transition"
                >
                  {showInstallmentManager
                    ? "بستن پرداخت قسطی"
                    : "مدیریت پرداخت قسطی"}
                </button>
              </div>
              {showInstallmentManager && (
                <AdminInstallmentManager actorProfileId={user.id} />
              )}
            </section>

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
            <AdminOperationsAccordions actorProfileId={user.id} />

            {adminReportAthlete && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm print:static print:bg-white print:p-0 print:block">
                <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-slate-50 p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-4 print:max-h-none print:overflow-visible print:border-0 print:shadow-none print:bg-white print:p-0">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
                    <h3 className="text-sm sm:text-base font-black text-slate-900">
                      پرونده و گزارش ۳۶۰ درجه: {adminReportAthlete.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setAdminReportAthlete(null)}
                      className="rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 px-3 py-1.5 text-xs font-bold transition"
                    >
                      بستن ✕
                    </button>
                  </div>

                  <AthleteAdvancedProfile
                    athleteId={adminReportAthlete.id}
                    viewerRole="admin"
                    actorProfileId={user.id}
                  />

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
                    <div className="space-y-4">
                      <TargetedDrillAssigner
                        actorProfileId={user.id}
                        role={user.role as "coach" | "instructor"}
                      />
                      <CoachHomeDrillQuickBar
                        selectedClassCode={coachClasses[0]?.class_code}
                        classIdMap={coachClassIdMap}
                        actorProfileId={user.id}
                      />
                    </div>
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
                    actorProfileId={user.id}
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
              parentChildren.map((child) => {
                const isChildRestricted = Boolean(child.panel_access_restricted);
                const adminDiscountPct = Number(
                  child.admin_discount_percent || 0
                );
                return (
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
                          <div className="font-bold text-rose-800 mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span>
                              {child.tuition_amount !== undefined &&
                              child.tuition_amount !== null &&
                              Number(child.tuition_amount) <= 0
                                ? "—"
                                : child.remaining_tuition !== null
                                ? Number(child.remaining_tuition).toLocaleString(
                                    "fa-IR"
                                  ) + " تومان"
                                : "—"}
                            </span>
                            {adminDiscountPct > 0 && (
                              <span className="rounded-full bg-emerald-100 text-emerald-900 px-2 py-0.5 text-[10px] font-black">
                                با احتساب{" "}
                                {adminDiscountPct.toLocaleString("fa-IR")} درصد
                                تخفیف مدیریت
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {isChildRestricted && (
                      <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-rose-950 shadow-sm space-y-1.5">
                        <div className="flex items-center gap-2 text-sm font-black">
                          <Lock className="h-4 w-4 text-rose-700 shrink-0" />
                          <span>
                            دسترسی به اطلاعات پرونده {child.athlete_name} محدود
                            شده است (
                            {getRestrictionCategoryLabel(
                              child.panel_restriction_category
                            )}
                            )
                          </span>
                        </div>
                        <p className="text-xs leading-6 text-rose-900">
                          {child.panel_restriction_reason ||
                            "برای رفع محدودیت و مشاهده کارنامه، بیمه و گزارش‌ها، لطفاً نسبت به تسویه یا هماهنگی با مدیریت آکادمی اقدام کنید."}
                        </p>
                      </div>
                    )}

                    {/* باکس شهریه و ارسال رسید همواره باز می‌ماند تا امکان رفع محدودیت وجود داشته باشد */}
                    <ParentTuitionPaymentBox
                      athleteId={child.athlete_id}
                      actorProfileId={user.id}
                      athleteName={child.athlete_name}
                      outstandingAmount={
                        child.remaining_tuition !== null
                          ? Number(child.remaining_tuition)
                          : undefined
                      }
                      adminDiscountPercent={adminDiscountPct}
                      cardNumber={tuitionCard.number}
                      cardHolder={tuitionCard.holder}
                      defaultOpen={isChildRestricted}
                      onSuccess={() => void loadRoleData(user)}
                    />

                    {!isChildRestricted && (
                      <>
                        <AthleteInsuranceCard
                          athleteId={child.athlete_id}
                          title={`کارت بیمه ورزشی — ${child.athlete_name}`}
                        />

                        <AthleteAdvancedProfile
                          athleteId={child.athlete_id}
                          viewerRole="parent"
                          actorProfileId={user.id}
                        />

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
                      </>
                    )}
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* نمای ورزشکار */}
        {user.role === "athlete" && (
          <div className="space-y-4">
            {user.panel_access_restricted ? (
              <section className="rounded-2xl border border-rose-300 bg-rose-50 p-5 text-rose-950 shadow-sm space-y-2">
                <div className="flex items-center gap-2 text-base font-black">
                  <Lock className="h-5 w-5 text-rose-700 shrink-0" />
                  <span>
                    دسترسی به اطلاعات پنل شما محدود شده است (
                    {getRestrictionCategoryLabel(
                      user.panel_restriction_category
                    )}
                    )
                  </span>
                </div>
                <p className="text-xs sm:text-sm leading-6 text-rose-900">
                  {user.panel_restriction_reason ||
                    "برای رفع محدودیت و مشاهده کارنامه، سرفصل‌ها و تمرینات، لطفاً با مدیریت آکادمی تماس بگیرید."}
                </p>
              </section>
            ) : (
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
            )}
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
