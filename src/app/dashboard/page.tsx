"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { uploadProfileAvatar } from "@/lib/avatar";
import { resolveMediaUrl } from "@/lib/media";
import AdminCommandCenter from "@/components/AdminCommandCenter";
import CoachCourtPanel, { CoachClassItem } from "@/components/CoachCourtPanel";
import CoachHomeDrillQuickBar from "@/components/CoachHomeDrillQuickBar";
import TargetedDrillAssigner from "@/components/TargetedDrillAssigner";
import CoachPayrollPanel from "@/components/CoachPayrollPanel";
import AthleteEngagementHub from "@/components/AthleteEngagementHub";
import WeeklyHomeDrillsBox from "@/components/WeeklyHomeDrillsBox";
import MotionAnalysisManager from "@/components/MotionAnalysisManager";
import AthleteMotionReportsView from "@/components/AthleteMotionReportsView";
import AthleteInsuranceCard from "@/components/AthleteInsuranceCard";
import AthleteAdvancedProfile from "@/components/AthleteAdvancedProfile";
import AthleteCurriculumView from "@/components/AthleteCurriculumView";
import ChangePasswordCard from "@/components/ChangePasswordCard";
import AthleteReportCard from "@/components/AthleteReportCard";
import AthleteReport360 from "@/components/AthleteReport360";
import ParentTuitionPaymentBox from "@/components/ParentTuitionPaymentBox";
import ParentChildVisualDashboard from "@/components/ParentChildVisualDashboard";
import UserNotificationsBox from "@/components/UserNotificationsBox";
import PushNotificationToggle from "@/components/PushNotificationToggle";
import UserSurveyBox from "@/components/UserSurveyBox";
import ReferralWalletCard from "@/components/ReferralWalletCard";
import {
  LogOut,
  Users,
  CheckCircle2,
  Wallet,
  Award,
  ChevronDown,
  Camera,
  BookOpen,
  Dumbbell,
  Lock,
  IdCard,
  FileText,
  ShoppingBag,
  Activity,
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
  const [user, setUser] = useState<UserSession | null>(null);
  const [briefing, setBriefing] = useState<BriefingRow[]>([]);
  const [coachClasses, setCoachClasses] = useState<CoachClassItem[]>([]);
  const [allAthletes, setAllAthletes] = useState<
    Array<{ id: string; full_name: string }>
  >([]);
  const [parentChildren, setParentChildren] = useState<ParentChildRow[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string>("");
  const [parentOpenSections, setParentOpenSections] = useState<
    Record<string, boolean>
  >({});
  const [walletRefreshKey, setWalletRefreshKey] = useState(0);
  const [tuitionCard, setTuitionCard] = useState(DEFAULT_TUITION_CARD);
  const [athleteMeta, setAthleteMeta] = useState<{
    classCode: string | null;
    levelTitle: string | null;
  }>({ classCode: null, levelTitle: null });
  const [avatarsById, setAvatarsById] = useState<Record<string, string | null>>(
    {}
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [uploadingSelfAvatar, setUploadingSelfAvatar] = useState(false);

  const [showHomeDrills, setShowHomeDrills] = useState(false);
  const [showMotionAnalysis, setShowMotionAnalysis] = useState(false);
  const [showPayroll, setShowPayroll] = useState(false);
  const [showCurriculum, setShowCurriculum] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showShop, setShowShop] = useState(false);

  function toggleParentSection(key: string) {
    setParentOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }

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
        const { data: athData } = await supabase
          .from("profiles")
          .select("id, full_name")
          .eq("role", "athlete")
          .eq("is_active", true)
          .order("full_name", { ascending: true });
        if (athData) {
          setAllAthletes(athData as Array<{ id: string; full_name: string }>);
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

        const nextList = Array.from(merged.values());
        setAvatarsById(avatarMap);
        setParentChildren(nextList);
        if (nextList.length > 0) {
          setSelectedChildId((prev) =>
            nextList.some((c) => c.athlete_id === prev)
              ? prev
              : nextList[0].athlete_id
          );
        }
      } else if (activeSession.role === "athlete") {
        if (activeSession.panel_access_restricted) {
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

        if (enr) {
          const row = enr as {
            classes?:
              | { class_code?: string | null; level_id?: number | null }
              | Array<{ class_code?: string | null; level_id?: number | null }>
              | null;
          };
          const cls = Array.isArray(row.classes) ? row.classes[0] : row.classes;
          const levelNum = cls?.level_id ?? null;
          setAthleteMeta({
            classCode: cls?.class_code ?? null,
            levelTitle: levelNum ? `سطح ${levelNum}` : null,
          });
        }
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

  const coachAthletes = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of briefing) map.set(b.athlete_id, b.full_name);
    return Array.from(map.entries()).map(([id, full_name]) => ({
      id,
      full_name,
    }));
  }, [briefing]);

  const activeParentChild = useMemo(() => {
    if (parentChildren.length === 0) return null;
    return (
      parentChildren.find((c) => c.athlete_id === selectedChildId) ||
      parentChildren[0]
    );
  }, [parentChildren, selectedChildId]);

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
          <div className="space-y-3 print:hidden">
            <PushNotificationToggle profileId={user.id} />
            <UserNotificationsBox userId={user.id} role={user.role} />
          </div>
        )}

        {statusMsg && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-bold text-emerald-800 border border-emerald-200 print:hidden">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {isAdmin && (
          <div className="space-y-4">
            <AdminCommandCenter
              actorProfileId={user.id}
              actorRole={user.role as "admin" | "manager"}
            />

            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <Activity className="h-4 w-4 text-rose-800" />
                  <span>آنالیز حرکتی و بیومکانیک (تنظیم زوایا و ارسال گزارش)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMotionAnalysis((prev) => !prev)}
                  className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-bold transition"
                >
                  {showMotionAnalysis ? "بستن" : "باز کردن آنالیز حرکتی"}
                </button>
              </div>
              {showMotionAnalysis && (
                <MotionAnalysisManager
                  actorProfileId={user.id}
                  athletes={allAthletes}
                />
              )}
            </section>
          </div>
        )}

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
                <div className="print:hidden">
                  <ReferralWalletCard
                    key={`coach-wallet-${user.id}-${walletRefreshKey}`}
                    profileId={user.id}
                  />
                </div>

                <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                      <Activity className="h-4 w-4 text-rose-800" />
                      <span>آنالیز حرکتی و بیومکانیک (Canvas و گزارش دوگانه)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMotionAnalysis((prev) => !prev)}
                      className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 text-xs font-bold transition"
                    >
                      {showMotionAnalysis ? "بستن" : "باز کردن آنالیز حرکتی"}
                    </button>
                  </div>
                  {showMotionAnalysis && (
                    <MotionAnalysisManager
                      actorProfileId={user.id}
                      athletes={coachAthletes}
                    />
                  )}
                </section>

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

        {user.role === "parent" && (
          <section className="space-y-4">
            {!user.is_demo && (
              <div className="print:hidden">
                <UserSurveyBox actorProfileId={user.id} />
              </div>
            )}

            {parentChildren.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2 border border-slate-200 shadow-sm print:hidden">
                <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 px-2">
                  <Users className="h-4 w-4 text-rose-800" />
                  <span>انتخاب فرزند:</span>
                </span>
                {parentChildren.map((c) => {
                  const active = c.athlete_id === activeParentChild?.athlete_id;
                  return (
                    <button
                      key={c.athlete_id}
                      type="button"
                      onClick={() => setSelectedChildId(c.athlete_id)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-black transition ${
                        active
                          ? "bg-rose-900 text-white shadow-sm"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {c.athlete_name}
                    </button>
                  );
                })}
              </div>
            )}

            {!activeParentChild ? (
              <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200 text-center">
                <Award className="mx-auto h-10 w-10 text-amber-500" />
                <p className="mt-2 text-xs leading-6 text-slate-600">
                  هنوز ورزشکاری به حساب کاربری شما متصل نشده است. از بخش مدیریت
                  آکادمی درخواست اتصال پرونده فرزندتان را ثبت کنید.
                </p>
              </div>
            ) : (
              (() => {
                const child = activeParentChild;
                const isChildRestricted = Boolean(child.panel_access_restricted);
                const adminDiscountPct = Number(
                  child.admin_discount_percent || 0
                );
                const homeDrillsOpen = Boolean(
                  parentOpenSections[`drills-${child.athlete_id}`]
                );
                const reportCardOpen = Boolean(
                  parentOpenSections[`card-${child.athlete_id}`]
                );
                const report360Open = Boolean(
                  parentOpenSections[`report360-${child.athlete_id}`]
                );
                const shopOpen = Boolean(
                  parentOpenSections[`shop-${child.athlete_id}`]
                );

                return (
                  <div key={child.athlete_id} className="space-y-3.5">
                    <div className="print:hidden">
                      <ParentChildVisualDashboard
                        child={child}
                        avatarUrl={avatarsById[child.athlete_id]}
                        actorProfileId={user.id}
                        isDemo={Boolean(user.is_demo)}
                      />
                    </div>

                    {isChildRestricted && (
                      <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-rose-950 shadow-sm space-y-1.5 print:hidden">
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

                    <div className="print:hidden">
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
                        onSuccess={() => {
                          setWalletRefreshKey((k) => k + 1);
                          void loadRoleData(user);
                        }}
                      />
                    </div>

                    {!user.is_demo && (
                      <div className="print:hidden">
                        <ReferralWalletCard
                          key={`parent-wallet-${child.athlete_id}-${walletRefreshKey}`}
                          profileId={child.athlete_id}
                          viewerLabel={`کیف پول پاداش XP و معرفی دوستان — ${child.athlete_name}`}
                          defaultCollapsed={true}
                        />
                      </div>
                    )}

                    {!user.is_demo && (
                      <section className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden print:hidden">
                        <button
                          type="button"
                          onClick={() =>
                            toggleParentSection(`shop-${child.athlete_id}`)
                          }
                          aria-expanded={shopOpen}
                          className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 text-emerald-800 flex items-center justify-center shrink-0">
                              <ShoppingBag className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm font-extrabold text-slate-900 truncate">
                                فروشگاه آکادمی (خرید با کیف پول)
                              </h3>
                              <p className="text-[11px] text-slate-500 truncate">
                                خرید لباس، توپ و تجهیزات با موجودی کیف پول{" "}
                                {child.athlete_name}
                              </p>
                            </div>
                          </div>
                          <ChevronDown
                            className={`h-4 w-4 text-slate-500 transition-transform shrink-0 ${
                              shopOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {shopOpen && (
                          <div className="border-t border-slate-100 p-4 flex flex-wrap items-center justify-between gap-3 bg-emerald-50/40">
                            <p className="text-xs text-slate-700 leading-6">
                              برای مشاهده محصولات و پرداخت مستقیم از موجودی کیف
                              پول <strong>{child.athlete_name}</strong>، وارد
                              فروشگاه شوید.
                            </p>
                            <Link
                              href={`/shop?athleteId=${encodeURIComponent(
                                child.athlete_id
                              )}`}
                              className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 text-xs font-black transition shrink-0"
                            >
                              <ShoppingBag className="h-4 w-4" />
                              <span>ورود به فروشگاه آکادمی</span>
                            </Link>
                          </div>
                        )}
                      </section>
                    )}

                    {!isChildRestricted && (
                      <div className="space-y-3">
                        <section className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden print:hidden">
                          <button
                            type="button"
                            onClick={() =>
                              toggleParentSection(`drills-${child.athlete_id}`)
                            }
                            aria-expanded={homeDrillsOpen}
                            className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="h-9 w-9 rounded-xl bg-amber-500/15 text-amber-800 flex items-center justify-center shrink-0">
                                <Dumbbell className="h-4 w-4" />
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-sm font-extrabold text-slate-900 truncate">
                                  تمرینات بدنسازی خانگی — {child.athlete_name}
                                </h3>
                                <p className="text-[11px] text-slate-500 truncate">
                                  جدول ۷ روزه، تأیید والد و نمودار پایبندی ۴ هفته اخیر
                                </p>
                              </div>
                            </div>
                            <ChevronDown
                              className={`h-4 w-4 text-slate-500 transition-transform shrink-0 ${
                                homeDrillsOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>

                          {homeDrillsOpen && (
                            <div className="border-t border-slate-100 p-3 sm:p-4 bg-slate-50/50">
                              <WeeklyHomeDrillsBox
                                athleteId={child.athlete_id}
                                actorProfileId={user.id}
                                canSubmit={false}
                              />
                            </div>
                          )}
                        </section>

                        <AthleteMotionReportsView
                          athleteId={child.athlete_id}
                          viewerRole="parent"
                          title={`گزارش‌های آنالیز حرکتی — ${child.athlete_name}`}
                          defaultCollapsed={true}
                        />

                        <div className="print:hidden">
                          <AthleteInsuranceCard
                            athleteId={child.athlete_id}
                            title={`کارت بیمه ورزشی — ${child.athlete_name}`}
                            defaultCollapsed={true}
                          />
                        </div>

                        <section className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden print:hidden">
                          <button
                            type="button"
                            onClick={() =>
                              toggleParentSection(`card-${child.athlete_id}`)
                            }
                            aria-expanded={reportCardOpen}
                            className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="h-9 w-9 rounded-xl bg-rose-950/10 text-rose-900 flex items-center justify-center shrink-0">
                                <IdCard className="h-4 w-4" />
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-sm font-extrabold text-slate-900 truncate">
                                  کارت عضویت، حضور ۲۴ جلسه و پرونده رشد فیزیکی
                                </h3>
                                <p className="text-[11px] text-slate-500 truncate">
                                  کد QR عضویت، ریز جلسات ترم، نمودار قد/وزن و پرونده استاندارد بازیکن
                                </p>
                              </div>
                            </div>
                            <ChevronDown
                              className={`h-4 w-4 text-slate-500 transition-transform shrink-0 ${
                                reportCardOpen ? "rotate-180" : ""
                              }`}
                            />
                          </button>

                          {reportCardOpen && (
                            <div className="border-t border-slate-100 p-3 sm:p-4 bg-slate-50/50">
                              <AthleteReportCard
                                key={`card-${child.athlete_id}-${walletRefreshKey}`}
                                athleteId={child.athlete_id}
                                athleteName={child.athlete_name}
                                classCode={child.class_code}
                                levelTitle={child.level_title}
                                viewerRole="parent"
                                isAthleteView={false}
                              />
                            </div>
                          )}
                        </section>

                        <section className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden print:border-0 print:shadow-none">
                          <button
                            type="button"
                            onClick={() =>
                              toggleParentSection(
                                `report360-${child.athlete_id}`
                              )
                            }
                            aria-expanded={report360Open}
                            className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition print:hidden"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="h-9 w-9 rounded-xl bg-slate-900 text-amber-300 flex items-center justify-center shrink-0">
                                <FileText className="h-4 w-4" />
                              </div>
                              <div className="min-w-0">
                                <h3 className="text-sm font-extrabold text-slate-900 truncate">
                                  کارنامه جامع ۳۶۰ درجه و چاپ PDF
                                </h3>
                                <p className="text-[11px] text-slate-500 truncate">
                                  گزارش کامل ارزیابی‌های فنی، آزمون‌ها و خروجی چاپی رسمی
                                </p>
                              </div>
                            </div>
                            <ChevronDown
                              className={`h-4 w-4 text-slate-500 transition-transform shrink-0 ${
                                report360Open ? "rotate-180" : ""
                              }`}
                            />
                          </button>

                          {report360Open && (
                            <div className="border-t border-slate-100 p-3 sm:p-4 print:border-0 print:p-0">
                              <AthleteReport360
                                athleteId={child.athlete_id}
                                athleteName={child.athlete_name}
                              />
                            </div>
                          )}
                        </section>
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </section>
        )}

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
                    "برای رفع محدودیت و مشاهده کارنامه و سرفصل‌ها، لطفاً با مدیریت آکادمی تماس بگیرید."}
                </p>
              </section>
            ) : (
              <>
                <AthleteReportCard
                  key={`athlete-card-${user.id}-${walletRefreshKey}`}
                  athleteId={user.id}
                  athleteName={user.full_name}
                  classCode={athleteMeta.classCode}
                  levelTitle={athleteMeta.levelTitle}
                  isAthleteView={true}
                  viewerRole="athlete"
                  topSlot={
                    <div className="space-y-4">
                      {!user.is_demo && (
                        <>
                          <AthleteEngagementHub athleteId={user.id} />
                          <WeeklyHomeDrillsBox
                            athleteId={user.id}
                            actorProfileId={user.id}
                            canSubmit={true}
                          />
                          <AthleteMotionReportsView
                            athleteId={user.id}
                            viewerRole="athlete"
                            title="گزارش‌های آنالیز حرکتی من"
                            defaultCollapsed={true}
                          />
                          <UserSurveyBox actorProfileId={user.id} />
                        </>
                      )}

                      <section className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setShowCurriculum((prev) => !prev)}
                          aria-expanded={showCurriculum}
                          className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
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

                          <ChevronDown
                            className={`h-4 w-4 text-slate-500 transition-transform duration-200 shrink-0 ${
                              showCurriculum ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {showCurriculum && (
                          <div className="border-t border-slate-100 p-3 sm:p-4">
                            <AthleteCurriculumView athleteId={user.id} />
                          </div>
                        )}
                      </section>

                      <AthleteInsuranceCard
                        athleteId={user.id}
                        defaultCollapsed={true}
                      />
                    </div>
                  }
                />

                {!user.is_demo && (
                  <div className="print:hidden">
                    <ReferralWalletCard
                      key={`athlete-wallet-${user.id}-${walletRefreshKey}`}
                      profileId={user.id}
                      defaultCollapsed={true}
                    />
                  </div>
                )}

                {!user.is_demo && (
                  <section className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden print:hidden">
                    <button
                      type="button"
                      onClick={() => setShowShop((prev) => !prev)}
                      aria-expanded={showShop}
                      className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-9 w-9 rounded-xl bg-emerald-500/15 text-emerald-800 flex items-center justify-center shrink-0">
                          <ShoppingBag className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-extrabold text-slate-900 truncate">
                            فروشگاه آکادمی (خرید با کیف پول)
                          </h3>
                          <p className="text-[11px] text-slate-500 truncate">
                            خرید محصولات با موجودی کیف پول آکادمی
                          </p>
                        </div>
                      </div>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-500 transition-transform shrink-0 ${
                          showShop ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {showShop && (
                      <div className="border-t border-slate-100 p-4 flex flex-wrap items-center justify-between gap-3 bg-emerald-50/40">
                        <p className="text-xs text-slate-700 leading-6">
                          برای مشاهده محصولات و استفاده از موجودی کیف پول خود، وارد
                          فروشگاه شوید.
                        </p>
                        <Link
                          href={`/shop?athleteId=${encodeURIComponent(user.id)}`}
                          className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 text-xs font-black transition shrink-0"
                        >
                          <ShoppingBag className="h-4 w-4" />
                          <span>ورود به فروشگاه آکادمی</span>
                        </Link>
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {!user.is_demo && (
          <section className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden print:hidden">
            <button
              type="button"
              onClick={() => setShowChangePassword((prev) => !prev)}
              aria-expanded={showChangePassword}
              className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <Lock className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold text-slate-900 truncate">
                    تغییر رمز عبور
                  </h2>
                  <p className="text-[11px] text-slate-500 truncate">
                    برای تغییر رمز عبور حساب کاربری، باز کنید
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 text-slate-500 transition-transform duration-200 shrink-0 ${
                  showChangePassword ? "rotate-180" : ""
                }`}
              />
            </button>

            {showChangePassword && (
              <div className="border-t border-slate-100 p-3 sm:p-4">
                <ChangePasswordCard profileId={user.id} />
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
