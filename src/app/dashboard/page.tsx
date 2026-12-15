"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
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
  Plus,
  Pencil,
  Trash2,
  Search,
  BookOpen,
  Dumbbell,
  Save,
  X,
  Eye,
} from "lucide-react";

type UserRole = "admin" | "coach" | "parent" | "athlete";
type AdminTab = "overview" | "members" | "classes" | "drills";

interface UserSession {
  id: string;
  full_name: string;
  phone?: string | null;
  username?: string | null;
  role: UserRole;
  avatar_url?: string | null;
  is_demo?: boolean;
}

interface ProfileRow {
  id: string;
  full_name: string;
  username: string | null;
  phone: string | null;
  password: string | null;
  role: UserRole;
  is_active: boolean | null;
  parent_id: string | null;
  avatar_url?: string | null;
}

interface ClassRow {
  id: string;
  class_code: string | null;
  title: string;
  coach_id: string | null;
  assistant_coach_id: string | null;
  capacity?: number | null;
  tuition_fee?: number | null;
  [key: string]: unknown;
}

interface EnrollmentRow {
  id?: string;
  class_id: string;
  athlete_id: string;
  [key: string]: unknown;
}

interface PlacementRow {
  id: string;
  applicant_name: string;
  parent_phone: string | null;
  age: number | null;
  status: string;
}

interface PaymentRow {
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

interface DrillRow {
  id: string;
  title: string;
  instructions: string | null;
  video_url: string | null;
  xp_reward: number;
  is_active: boolean;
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
  coach: "مربی",
  parent: "والدین",
  athlete: "ورزشکار",
};

const PLACEMENT_STATUS_LABELS: Record<string, string> = {
  new: "جدید",
  pending: "در انتظار بررسی",
  contacted: "تماس گرفته شده",
  approved: "تایید شده",
  rejected: "رد شده",
};

function pickNumber(row: Record<string, unknown>, keys: string[]): number {
  for (const key of keys) {
    const val = row[key];
    if (typeof val === "number" && !Number.isNaN(val)) return val;
    if (typeof val === "string" && val.trim() !== "" && !Number.isNaN(Number(val))) {
      return Number(val);
    }
  }
  return 0;
}

function pickString(row: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = row[key];
    if (typeof val === "string" && val.trim() !== "") return val;
  }
  return "";
}

function toEnglishDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .trim();
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Admin navigation & data
  const [adminTab, setAdminTab] = useState<AdminTab>("overview");
  const [classSummary, setClassSummary] = useState<Record<string, unknown>[]>([]);
  const [placements, setPlacements] = useState<PlacementRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [drills, setDrills] = useState<DrillRow[]>([]);

  // Admin: Members filter & modal/form
  const [memberSearch, setMemberSearch] = useState("");
  const [memberRoleFilter, setMemberRoleFilter] = useState<string>("all");
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [memberForm, setMemberForm] = useState({
    full_name: "",
    role: "athlete" as UserRole,
    phone: "",
    username: "",
    password: "",
    parent_id: "",
    is_active: true,
  });
  const [viewingAthleteReport, setViewingAthleteReport] = useState<{
    id: string;
    name: string;
  } | null>(null);

  // Admin: Class editing & enrollment
  const [showClassForm, setShowClassForm] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [classForm, setClassForm] = useState({
    class_code: "",
    title: "",
    coach_id: "",
    assistant_coach_id: "",
  });
  const [selectedClassForEnroll, setSelectedClassForEnroll] = useState<string | null>(null);
  const [athleteToEnroll, setAthleteToEnroll] = useState<string>("");

  // Admin: Manual payment form
  const [showManualPaymentForm, setShowManualPaymentForm] = useState(false);
  const [manualPaymentForm, setManualPaymentForm] = useState({
    athlete_id: "",
    class_id: "",
    amount: "",
    payment_method: "card_to_card",
    tracking_code: "",
    status: "approved",
  });

  // Admin: Drills form
  const [showDrillForm, setShowDrillForm] = useState(false);
  const [editingDrillId, setEditingDrillId] = useState<string | null>(null);
  const [drillForm, setDrillForm] = useState({
    title: "",
    instructions: "",
    video_url: "",
    xp_reward: "20",
    is_active: true,
  });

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

  function notify(msg: string, isError = false) {
    if (isError) {
      setErrorMsg(msg);
      setStatusMsg(null);
    } else {
      setStatusMsg(msg);
      setErrorMsg(null);
    }
  }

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
        const [finRes, plRes, payRes, profRes, clsRes, enrRes, drlRes] =
          await Promise.all([
            supabase
              .from("class_financial_summary_view")
              .select("*")
              .order("class_code"),
            supabase
              .from("placement_requests")
              .select("id, applicant_name, parent_phone, age, status")
              .order("created_at", { ascending: false })
              .limit(50),
            supabase
              .from("tuition_payments")
              .select(
                "id, athlete_id, parent_id, class_id, amount, payment_method, tracking_code, receipt_url, status, created_at"
              )
              .order("created_at", { ascending: false })
              .limit(60),
            supabase
              .from("profiles")
              .select(
                "id, full_name, username, phone, password, role, is_active, parent_id, avatar_url"
              )
              .order("role")
              .order("full_name"),
            supabase.from("classes").select("*").order("class_code"),
            supabase.from("enrollments").select("*"),
            supabase
              .from("home_drills")
              .select("id, title, instructions, video_url, xp_reward, is_active")
              .order("created_at", { ascending: false }),
          ]);

        if (!finRes.error && finRes.data) {
          setClassSummary(finRes.data as Record<string, unknown>[]);
        }
        if (!plRes.error && plRes.data) {
          setPlacements(plRes.data as PlacementRow[]);
        }

        const loadedProfiles =
          !profRes.error && profRes.data ? (profRes.data as ProfileRow[]) : [];
        setProfiles(loadedProfiles);

        const nameMap: Record<string, string> = {};
        for (const p of loadedProfiles) {
          nameMap[p.id] = p.full_name;
        }

        if (!payRes.error && payRes.data) {
          const enriched = (payRes.data as PaymentRow[]).map((item) => ({
            ...item,
            athlete_name: nameMap[item.athlete_id] || "ورزشکار",
          }));
          setPayments(enriched);
        }

        if (!clsRes.error && clsRes.data) {
          setClasses(clsRes.data as ClassRow[]);
        }
        if (!enrRes.error && enrRes.data) {
          setEnrollments(enrRes.data as EnrollmentRow[]);
        }
        if (!drlRes.error && drlRes.data) {
          setDrills(drlRes.data as DrillRow[]);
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
      notify("خطا در بارگذاری برخی اطلاعات داشبورد.", true);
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

  // --- Admin Actions: Payments ---
  async function handlePaymentAction(
    paymentId: string,
    newStatus: "approved" | "rejected"
  ) {
    const { error } = await supabase
      .from("tuition_payments")
      .update({ status: newStatus })
      .eq("id", paymentId);

    if (error) {
      notify("خطا در تغییر وضعیت فیش: " + error.message, true);
      return;
    }
    setPayments((prev) =>
      prev.map((p) => (p.id === paymentId ? { ...p, status: newStatus } : p))
    );
    notify(newStatus === "approved" ? "فیش شهریه تایید شد." : "فیش شهریه رد شد.");
  }

  async function handleDeletePayment(paymentId: string) {
    const { error } = await supabase
      .from("tuition_payments")
      .delete()
      .eq("id", paymentId);
    if (error) {
      notify("خطا در حذف فیش: " + error.message, true);
      return;
    }
    setPayments((prev) => prev.filter((p) => p.id !== paymentId));
    notify("رکورد پرداخت حذف شد.");
  }

  async function handleSaveManualPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!manualPaymentForm.athlete_id || !manualPaymentForm.amount) return;
    const numericAmount =
      Number(toEnglishDigits(manualPaymentForm.amount).replace(/[^0-9]/g, "")) || 0;

    const { error } = await supabase.from("tuition_payments").insert({
      athlete_id: manualPaymentForm.athlete_id,
      class_id: manualPaymentForm.class_id || null,
      amount: numericAmount,
      payment_method: manualPaymentForm.payment_method,
      tracking_code: manualPaymentForm.tracking_code.trim() || null,
      status: manualPaymentForm.status,
    });

    if (error) {
      notify("خطا در ثبت پرداخت: " + error.message, true);
      return;
    }

    setShowManualPaymentForm(false);
    setManualPaymentForm({
      athlete_id: "",
      class_id: "",
      amount: "",
      payment_method: "card_to_card",
      tracking_code: "",
      status: "approved",
    });
    notify("پرداخت شهریه با موفقیت ثبت شد.");
    if (user) await loadRoleData(user);
  }

  // --- Admin Actions: Placements ---
  async function handleUpdatePlacementStatus(placementId: string, newStatus: string) {
    const { error } = await supabase
      .from("placement_requests")
      .update({ status: newStatus })
      .eq("id", placementId);

    if (error) {
      notify("خطا در تغییر وضعیت درخواست: " + error.message, true);
      return;
    }
    setPlacements((prev) =>
      prev.map((item) =>
        item.id === placementId ? { ...item, status: newStatus } : item
      )
    );
    notify("وضعیت درخواست تعیین سطح به‌روزرسانی شد.");
  }

  async function handleDeletePlacement(placementId: string) {
    const { error } = await supabase
      .from("placement_requests")
      .delete()
      .eq("id", placementId);

    if (error) {
      notify("خطا در حذف درخواست: " + error.message, true);
      return;
    }
    setPlacements((prev) => prev.filter((item) => item.id !== placementId));
    notify("درخواست تعیین سطح حذف شد.");
  }

  // --- Admin Actions: Members ---
  function openNewMemberForm() {
    setEditingMemberId(null);
    setMemberForm({
      full_name: "",
      role: "athlete",
      phone: "",
      username: "",
      password: "",
      parent_id: "",
      is_active: true,
    });
    setShowMemberForm(true);
  }

  function openEditMemberForm(m: ProfileRow) {
    setEditingMemberId(m.id);
    setMemberForm({
      full_name: m.full_name || "",
      role: m.role,
      phone: m.phone || "",
      username: m.username || "",
      password: m.password || "",
      parent_id: m.parent_id || "",
      is_active: m.is_active !== false,
    });
    setShowMemberForm(true);
  }

  async function handleSaveMember(e: React.FormEvent) {
    e.preventDefault();
    const cleanPhone = toEnglishDigits(memberForm.phone) || null;
    const cleanUsername = toEnglishDigits(memberForm.username) || cleanPhone;
    const cleanPassword =
      toEnglishDigits(memberForm.password) || cleanPhone || cleanUsername;

    const payload = {
      full_name: memberForm.full_name.trim(),
      role: memberForm.role,
      phone: cleanPhone,
      username: cleanUsername,
      password: cleanPassword,
      parent_id: memberForm.role === "athlete" && memberForm.parent_id ? memberForm.parent_id : null,
      is_active: memberForm.is_active,
    };

    if (editingMemberId) {
      const { error } = await supabase
        .from("profiles")
        .update(payload)
        .eq("id", editingMemberId);

      if (error) {
        notify("خطا در ویرایش کاربر: " + error.message, true);
        return;
      }
      notify("اطلاعات کاربر با موفقیت ویرایش شد.");
    } else {
      const { error } = await supabase.from("profiles").insert(payload);
      if (error) {
        notify("خطا در افزودن کاربر جدید: " + error.message, true);
        return;
      }
      notify("عضو جدید با موفقیت ثبت شد.");
    }

    setShowMemberForm(false);
    setEditingMemberId(null);
    if (user) await loadRoleData(user);
  }

  async function handleToggleMemberActive(m: ProfileRow) {
    const nextState = m.is_active === false;
    const { error } = await supabase
      .from("profiles")
      .update({ is_active: nextState })
      .eq("id", m.id);

    if (error) {
      notify("خطا در تغییر وضعیت حساب: " + error.message, true);
      return;
    }
    setProfiles((prev) =>
      prev.map((p) => (p.id === m.id ? { ...p, is_active: nextState } : p))
    );
    notify(nextState ? "حساب کاربری فعال شد." : "حساب کاربری غیرفعال شد.");
  }

  // --- Admin Actions: Classes & Enrollments ---
  function openNewClassForm() {
    setEditingClassId(null);
    setClassForm({
      class_code: "",
      title: "",
      coach_id: "",
      assistant_coach_id: "",
    });
    setShowClassForm(true);
  }

  function openEditClassForm(cls: ClassRow) {
    setEditingClassId(cls.id);
    setClassForm({
      class_code: cls.class_code || "",
      title: cls.title || "",
      coach_id: cls.coach_id || "",
      assistant_coach_id: cls.assistant_coach_id || "",
    });
    setShowClassForm(true);
  }

  async function handleSaveClass(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      class_code: toEnglishDigits(classForm.class_code) || null,
      title: classForm.title.trim(),
      coach_id: classForm.coach_id || null,
      assistant_coach_id: classForm.assistant_coach_id || null,
    };

    if (editingClassId) {
      const { error } = await supabase
        .from("classes")
        .update(payload)
        .eq("id", editingClassId);
      if (error) {
        notify("خطا در ویرایش کلاس: " + error.message, true);
        return;
      }
      notify("اطلاعات کلاس ویرایش شد.");
    } else {
      const { error } = await supabase.from("classes").insert(payload);
      if (error) {
        notify("خطا در ایجاد کلاس: " + error.message, true);
        return;
      }
      notify("کلاس جدید ایجاد شد.");
    }

    setShowClassForm(false);
    setEditingClassId(null);
    if (user) await loadRoleData(user);
  }

  async function handleAddEnrollment(classId: string) {
    if (!athleteToEnroll) return;
    const exists = enrollments.some(
      (e) => e.class_id === classId && e.athlete_id === athleteToEnroll
    );
    if (exists) {
      notify("این ورزشکار قبلاً در این کلاس ثبت‌نام شده است.", true);
      return;
    }

    const { error } = await supabase.from("enrollments").insert({
      class_id: classId,
      athlete_id: athleteToEnroll,
    });

    if (error) {
      notify("خطا در افزودن ورزشکار به کلاس: " + error.message, true);
      return;
    }
    setAthleteToEnroll("");
    notify("ورزشکار به کلاس اضافه شد.");
    if (user) await loadRoleData(user);
  }

  async function handleRemoveEnrollment(classId: string, athleteId: string) {
    const { error } = await supabase
      .from("enrollments")
      .delete()
      .eq("class_id", classId)
      .eq("athlete_id", athleteId);

    if (error) {
      notify("خطا در حذف از کلاس: " + error.message, true);
      return;
    }
    setEnrollments((prev) =>
      prev.filter((e) => !(e.class_id === classId && e.athlete_id === athleteId))
    );
    notify("ورزشکار از کلاس حذف شد.");
  }

  // --- Admin Actions: Drills ---
  function openNewDrillForm() {
    setEditingDrillId(null);
    setDrillForm({
      title: "",
      instructions: "",
      video_url: "",
      xp_reward: "20",
      is_active: true,
    });
    setShowDrillForm(true);
  }

  function openEditDrillForm(d: DrillRow) {
    setEditingDrillId(d.id);
    setDrillForm({
      title: d.title,
      instructions: d.instructions || "",
      video_url: d.video_url || "",
      xp_reward: String(d.xp_reward ?? 20),
      is_active: d.is_active !== false,
    });
    setShowDrillForm(true);
  }

  async function handleSaveDrill(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      title: drillForm.title.trim(),
      instructions: drillForm.instructions.trim() || null,
      video_url: drillForm.video_url.trim() || null,
      xp_reward: Number(toEnglishDigits(drillForm.xp_reward)) || 10,
      is_active: drillForm.is_active,
    };

    if (editingDrillId) {
      const { error } = await supabase
        .from("home_drills")
        .update(payload)
        .eq("id", editingDrillId);
      if (error) {
        notify("خطا در ویرایش تکلیف: " + error.message, true);
        return;
      }
      notify("تکلیف خانگی ویرایش شد.");
    } else {
      const { error } = await supabase.from("home_drills").insert(payload);
      if (error) {
        notify("خطا در ثبت تکلیف: " + error.message, true);
        return;
      }
      notify("تکلیف خانگی جدید اضافه شد.");
    }

    setShowDrillForm(false);
    setEditingDrillId(null);
    if (user) await loadRoleData(user);
  }

  async function handleDeleteDrill(drillId: string) {
    const { error } = await supabase
      .from("home_drills")
      .delete()
      .eq("id", drillId);
    if (error) {
      notify("خطا در حذف تکلیف: " + error.message, true);
      return;
    }
    setDrills((prev) => prev.filter((d) => d.id !== drillId));
    notify("تکلیف خانگی حذف شد.");
  }

  // --- Parent Action ---
  async function handleSubmitParentPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !selectedChildId || !payAmount) return;

    setSubmittingPayment(true);
    const numericAmount =
      Number(toEnglishDigits(payAmount).replace(/[^0-9]/g, "")) || 0;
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
      notify("خطا در ثبت فیش: " + error.message, true);
    } else {
      setPayAmount("");
      setPayTracking("");
      notify("اطلاعات واریز شهریه ثبت شد و پس از تایید مدیریت اعمال می‌شود.");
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

  const coaches = profiles.filter((p) => p.role === "coach" || p.role === "admin");
  const parents = profiles.filter((p) => p.role === "parent");
  const athletes = profiles.filter((p) => p.role === "athlete");

  const profileNameMap: Record<string, string> = {};
  for (const p of profiles) {
    profileNameMap[p.id] = p.full_name;
  }

  const pendingPayments = payments.filter((p) => p.status === "pending");

  const filteredProfiles = profiles.filter((p) => {
    const matchRole =
      memberRoleFilter === "all" || p.role === memberRoleFilter;
    const q = memberSearch.trim().toLowerCase();
    const matchQuery =
      !q ||
      p.full_name.toLowerCase().includes(q) ||
      (p.phone || "").includes(q) ||
      (p.username || "").toLowerCase().includes(q);
    return matchRole && matchQuery;
  });

  const activeChild =
    parentChildren.find((c) => c.athlete_id === selectedChildId) ||
    parentChildren[0];

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900 pb-14">
      {/* هدر داشبورد */}
      <header className="sticky top-0 z-20 bg-slate-950 text-white border-b border-rose-900/40 shadow-md">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/kasra-icon.jpg"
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
          <div className="flex items-center justify-between rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-900">
            <span>{statusMsg}</span>
            <button type="button" onClick={() => setStatusMsg(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {errorMsg && (
          <div className="flex items-center justify-between rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-900">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ==================== 1. پنل مدیریت ==================== */}
        {user.role === "admin" && (
          <div className="space-y-5">
            {/* آمار سریع */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-sm">
                <div className="text-[11px] font-bold text-slate-500">ورزشکاران</div>
                <div className="mt-1 text-xl font-black text-slate-900">
                  {athletes.length.toLocaleString("fa-IR")}
                </div>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-sm">
                <div className="text-[11px] font-bold text-slate-500">کلاس‌های فعال</div>
                <div className="mt-1 text-xl font-black text-slate-900">
                  {classes.length.toLocaleString("fa-IR")}
                </div>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-sm">
                <div className="text-[11px] font-bold text-slate-500">فیش در انتظار تایید</div>
                <div className="mt-1 text-xl font-black text-rose-800">
                  {pendingPayments.length.toLocaleString("fa-IR")}
                </div>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-sm">
                <div className="text-[11px] font-bold text-slate-500">درخواست تعیین سطح</div>
                <div className="mt-1 text-xl font-black text-amber-600">
                  {placements.filter((p) => p.status === "new" || p.status === "pending").length.toLocaleString("fa-IR")}
                </div>
              </div>
            </div>

            {/* نوار تب‌های مدیریت */}
            <nav className="flex flex-wrap gap-2 rounded-2xl bg-white p-2 border border-slate-200 shadow-sm">
              <button
                type="button"
                onClick={() => setAdminTab("overview")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${
                  adminTab === "overview"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Wallet className="h-4 w-4" />
                مالی و تعیین سطح
              </button>
              <button
                type="button"
                onClick={() => setAdminTab("members")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${
                  adminTab === "members"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Users className="h-4 w-4" />
                مدیریت اعضا ({profiles.length})
              </button>
              <button
                type="button"
                onClick={() => setAdminTab("classes")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${
                  adminTab === "classes"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <BookOpen className="h-4 w-4" />
                کلاس‌ها و ثبت‌نام ({classes.length})
              </button>
              <button
                type="button"
                onClick={() => setAdminTab("drills")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black transition ${
                  adminTab === "drills"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Dumbbell className="h-4 w-4" />
                تکالیف خانگی ({drills.length})
              </button>
            </nav>

            {/* --- تب ۱: مالی و درخواست‌های تعیین سطح --- */}
            {adminTab === "overview" && (
              <div className="space-y-5">
                {/* بخش فیش‌های شهریه */}
                <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                      <Wallet className="h-4 w-4 text-rose-800" />
                      پرداخت‌های شهریه ({payments.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowManualPaymentForm((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3 py-1.5 text-xs font-bold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      ثبت پرداخت دستی
                    </button>
                  </div>

                  {showManualPaymentForm && (
                    <form
                      onSubmit={handleSaveManualPayment}
                      className="rounded-xl bg-slate-50 border border-slate-200 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                    >
                      <select
                        required
                        value={manualPaymentForm.athlete_id}
                        onChange={(e) =>
                          setManualPaymentForm((f) => ({ ...f, athlete_id: e.target.value }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      >
                        <option value="">انتخاب ورزشکار...</option>
                        {athletes.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.full_name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={manualPaymentForm.class_id}
                        onChange={(e) =>
                          setManualPaymentForm((f) => ({ ...f, class_id: e.target.value }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      >
                        <option value="">انتخاب کلاس (اختیاری)</option>
                        {classes.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        required
                        placeholder="مبلغ (تومان)"
                        value={manualPaymentForm.amount}
                        onChange={(e) =>
                          setManualPaymentForm((f) => ({ ...f, amount: e.target.value }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="شماره پیگیری"
                        value={manualPaymentForm.tracking_code}
                        onChange={(e) =>
                          setManualPaymentForm((f) => ({ ...f, tracking_code: e.target.value }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <select
                        value={manualPaymentForm.payment_method}
                        onChange={(e) =>
                          setManualPaymentForm((f) => ({
                            ...f,
                            payment_method: e.target.value,
                          }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      >
                        <option value="card_to_card">کارت به کارت</option>
                        <option value="pos">کارتخوان سالن</option>
                        <option value="cash">نقدی</option>
                      </select>
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 text-xs font-bold"
                        >
                          <Save className="h-3.5 w-3.5" />
                          ذخیره پرداخت
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowManualPaymentForm(false)}
                          className="rounded-xl bg-slate-200 px-3 py-2 text-xs font-bold text-slate-700"
                        >
                          انصراف
                        </button>
                      </div>
                    </form>
                  )}

                  {payments.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      هنوز پرداختی ثبت نشده است.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {payments.map((p) => (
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
                              پیگیری: {p.tracking_code || "-"} | روش:{" "}
                              {p.payment_method || "کارت به کارت"} | وضعیت:{" "}
                              <span
                                className={`font-bold ${
                                  p.status === "approved"
                                    ? "text-emerald-700"
                                    : p.status === "rejected"
                                    ? "text-rose-700"
                                    : "text-amber-700"
                                }`}
                              >
                                {p.status === "approved"
                                  ? "تایید شده"
                                  : p.status === "rejected"
                                  ? "رد شده"
                                  : "در انتظار تایید"}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {p.status !== "approved" && (
                              <button
                                type="button"
                                onClick={() => handlePaymentAction(p.id, "approved")}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-xs font-bold"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                تایید
                              </button>
                            )}
                            {p.status !== "rejected" && (
                              <button
                                type="button"
                                onClick={() => handlePaymentAction(p.id, "rejected")}
                                className="inline-flex items-center gap-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 px-2.5 py-1.5 text-xs font-bold"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                رد
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeletePayment(p.id)}
                              title="حذف"
                              className="rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 p-1.5"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* خلاصه مالی و ظرفیت کلاس‌ها */}
                <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                      <Users className="h-4 w-4 text-slate-800" />
                      وضعیت مالی و ظرفیت کلاس‌ها
                    </h2>
                    <button
                      type="button"
                      onClick={() => setAdminTab("classes")}
                      className="text-xs font-bold text-rose-800 hover:underline"
                    >
                      مدیریت و ویرایش کلاس‌ها
                    </button>
                  </div>
                  {classSummary.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      اطلاعات خلاصه مالی ثبت نشده است.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {classSummary.map((row, idx) => {
                        const code = pickString(row, ["class_code", "code"]);
                        const title =
                          pickString(row, ["class_title", "title", "name"]) ||
                          `کلاس ${code}`;
                        const classId = pickString(row, ["class_id", "id"]);
                        const enrolledCount =
                          pickNumber(row, [
                            "enrolled_count",
                            "active_students",
                            "students_count",
                            "student_count",
                            "athletes_count",
                            "total_students",
                          ]) ||
                          enrollments.filter((e) => e.class_id === classId).length;

                        const paid =
                          pickNumber(row, [
                            "total_paid",
                            "paid_total",
                            "paid_amount",
                            "collected_amount",
                            "total_collected",
                            "received_amount",
                          ]) ||
                          payments
                            .filter(
                              (p) => p.class_id === classId && p.status === "approved"
                            )
                            .reduce((acc, cur) => acc + (cur.amount || 0), 0);

                        const rem = pickNumber(row, [
                          "total_remaining",
                          "remaining_total",
                          "remaining_amount",
                          "remaining_tuition",
                          "pending_amount",
                          "total_debt",
                          "unpaid_amount",
                        ]);

                        return (
                          <div
                            key={classId || code || idx}
                            className="rounded-xl border border-slate-100 bg-slate-50 p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-black text-slate-900">
                                {title}
                              </span>
                              {code && (
                                <span className="rounded-lg bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                                  کد {code}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600 flex flex-wrap justify-between gap-2">
                              <span>اعضا: {enrolledCount.toLocaleString("fa-IR")} نفر</span>
                              <span>وصولی: {paid.toLocaleString("fa-IR")} ت</span>
                              <span>مانده: {rem.toLocaleString("fa-IR")} ت</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* درخواست‌های تعیین سطح */}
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
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3"
                        >
                          <div>
                            <div className="text-xs font-extrabold text-slate-900">
                              {pl.applicant_name}{" "}
                              {pl.age ? `(${pl.age} ساله)` : ""}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              تماس: {pl.parent_phone || "-"} | وضعیت:{" "}
                              <span className="font-bold text-slate-800">
                                {PLACEMENT_STATUS_LABELS[pl.status] || pl.status}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              value={pl.status}
                              onChange={(e) =>
                                handleUpdatePlacementStatus(pl.id, e.target.value)
                              }
                              className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                            >
                              <option value="new">جدید</option>
                              <option value="contacted">تماس گرفته شده</option>
                              <option value="approved">تایید شده</option>
                              <option value="rejected">رد شده</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => handleDeletePlacement(pl.id)}
                              title="حذف درخواست"
                              className="rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 p-1.5"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* --- تب ۲: مدیریت اعضا (ورزشکاران، مربیان، والدین، مدیران) --- */}
            {adminTab === "members" && (
              <div className="space-y-4">
                <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                      <Users className="h-4 w-4 text-rose-800" />
                      مدیریت کاربران، رمزها و دسترسی‌ها
                    </h2>
                    <button
                      type="button"
                      onClick={openNewMemberForm}
                      className="inline-flex items-center gap-1 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3 py-1.5 text-xs font-bold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      افزودن عضو جدید
                    </button>
                  </div>

                  {/* فرم افزودن / ویرایش کاربر */}
                  {showMemberForm && (
                    <form
                      onSubmit={handleSaveMember}
                      className="rounded-xl bg-slate-50 border border-rose-200 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-900">
                          {editingMemberId ? "ویرایش اطلاعات کاربر" : "ثبت عضو جدید"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowMemberForm(false)}
                          className="text-slate-400 hover:text-slate-700"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          required
                          placeholder="نام و نام خانوادگی"
                          value={memberForm.full_name}
                          onChange={(e) =>
                            setMemberForm((f) => ({ ...f, full_name: e.target.value }))
                          }
                          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        />
                        <select
                          value={memberForm.role}
                          onChange={(e) =>
                            setMemberForm((f) => ({
                              ...f,
                              role: e.target.value as UserRole,
                            }))
                          }
                          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        >
                          <option value="athlete">ورزشکار</option>
                          <option value="parent">والدین</option>
                          <option value="coach">مربی</option>
                          <option value="admin">مدیر</option>
                        </select>
                        <input
                          type="text"
                          placeholder="شماره موبایل (مثلاً 0915...)"
                          value={memberForm.phone}
                          onChange={(e) =>
                            setMemberForm((f) => ({ ...f, phone: e.target.value }))
                          }
                          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          placeholder="نام کاربری"
                          value={memberForm.username}
                          onChange={(e) =>
                            setMemberForm((f) => ({ ...f, username: e.target.value }))
                          }
                          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          placeholder="رمز عبور"
                          value={memberForm.password}
                          onChange={(e) =>
                            setMemberForm((f) => ({ ...f, password: e.target.value }))
                          }
                          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        />
                        {memberForm.role === "athlete" && (
                          <select
                            value={memberForm.parent_id}
                            onChange={(e) =>
                              setMemberForm((f) => ({ ...f, parent_id: e.target.value }))
                            }
                            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                          >
                            <option value="">انتخاب والد (اختیاری)</option>
                            {parents.map((par) => (
                              <option key={par.id} value={par.id}>
                                {par.full_name} ({par.phone || "-"})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                          <input
                            type="checkbox"
                            checked={memberForm.is_active}
                            onChange={(e) =>
                              setMemberForm((f) => ({
                                ...f,
                                is_active: e.target.checked,
                              }))
                            }
                          />
                          حساب کاربری فعال باشد
                        </label>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold"
                        >
                          <Save className="h-3.5 w-3.5" />
                          ذخیره تغییرات
                        </button>
                      </div>
                    </form>
                  )}

                  {/* جستجو و فیلتر */}
                  <div className="flex flex-wrap gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="h-4 w-4 text-slate-400 absolute right-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="جستجو با نام، موبایل یا نام کاربری..."
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 pr-9 pl-3 py-2 text-xs outline-none focus:border-rose-800"
                      />
                    </div>
                    <select
                      value={memberRoleFilter}
                      onChange={(e) => setMemberRoleFilter(e.target.value)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                    >
                      <option value="all">همه نقش‌ها ({profiles.length})</option>
                      <option value="athlete">ورزشکاران ({athletes.length})</option>
                      <option value="coach">
                        مربیان ({profiles.filter((p) => p.role === "coach").length})
                      </option>
                      <option value="parent">والدین ({parents.length})</option>
                      <option value="admin">
                        مدیران ({profiles.filter((p) => p.role === "admin").length})
                      </option>
                    </select>
                  </div>

                  {/* لیست اعضا */}
                  <div className="space-y-2 max-h-[520px] overflow-y-auto pl-1">
                    {filteredProfiles.map((m) => (
                      <div
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-slate-900">
                              {m.full_name}
                            </span>
                            <span className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                              {ROLE_LABELS[m.role]}
                            </span>
                            {m.is_active === false && (
                              <span className="rounded-md bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-bold">
                                غیرفعال
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            موبایل: {m.phone || "-"} | نام کاربری: {m.username || "-"} | رمز:{" "}
                            <span className="font-mono text-slate-800">
                              {m.password || "ندارد"}
                            </span>
                            {m.parent_id && profileNameMap[m.parent_id]
                              ? ` | والد: ${profileNameMap[m.parent_id]}`
                              : ""}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {m.role === "athlete" && (
                            <button
                              type="button"
                              onClick={() =>
                                setViewingAthleteReport({ id: m.id, name: m.full_name })
                              }
                              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-2.5 py-1.5 text-[11px] font-bold"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              کارنامه
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditMemberForm(m)}
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 px-2.5 py-1.5 text-[11px] font-bold"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            ویرایش
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleMemberActive(m)}
                            className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold ${
                              m.is_active === false
                                ? "bg-emerald-100 text-emerald-900"
                                : "bg-rose-100 text-rose-900"
                            }`}
                          >
                            {m.is_active === false ? "فعال‌سازی" : "غیرفعال"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {viewingAthleteReport && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-700">
                        نمایش کارنامه: {viewingAthleteReport.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setViewingAthleteReport(null)}
                        className="rounded-xl bg-slate-200 px-3 py-1 text-xs font-bold text-slate-800"
                      >
                        بستن کارنامه
                      </button>
                    </div>
                    <AthleteReportCard
                      athleteId={viewingAthleteReport.id}
                      athleteName={viewingAthleteReport.name}
                      isAthleteView={false}
                    />
                  </div>
                )}
              </div>
            )}

            {/* --- تب ۳: مدیریت کلاس‌ها و ثبت‌نام‌ها --- */}
            {adminTab === "classes" && (
              <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-rose-800" />
                    مدیریت کلاس‌ها، مربیان و ثبت‌نام ورزشکاران
                  </h2>
                  <button
                    type="button"
                    onClick={openNewClassForm}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3 py-1.5 text-xs font-bold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    کلاس جدید
                  </button>
                </div>

                {showClassForm && (
                  <form
                    onSubmit={handleSaveClass}
                    className="rounded-xl bg-slate-50 border border-rose-200 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-900">
                        {editingClassId ? "ویرایش کلاس" : "ایجاد کلاس جدید"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowClassForm(false)}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="کد کلاس (مثلاً 531)"
                        value={classForm.class_code}
                        onChange={(e) =>
                          setClassForm((f) => ({ ...f, class_code: e.target.value }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        required
                        placeholder="عنوان کلاس (مثلاً کلاس ۵۳۱ - مقدماتی ۱)"
                        value={classForm.title}
                        onChange={(e) =>
                          setClassForm((f) => ({ ...f, title: e.target.value }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <select
                        value={classForm.coach_id}
                        onChange={(e) =>
                          setClassForm((f) => ({ ...f, coach_id: e.target.value }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      >
                        <option value="">انتخاب مربی اصلی...</option>
                        {coaches.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.full_name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={classForm.assistant_coach_id}
                        onChange={(e) =>
                          setClassForm((f) => ({
                            ...f,
                            assistant_coach_id: e.target.value,
                          }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      >
                        <option value="">کمک‌مربی (اختیاری)</option>
                        {coaches.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.full_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold"
                    >
                      <Save className="h-3.5 w-3.5" />
                      ذخیره کلاس
                    </button>
                  </form>
                )}

                <div className="space-y-3">
                  {classes.map((cls) => {
                    const clsEnrolls = enrollments.filter((e) => e.class_id === cls.id);
                    const isOpen = selectedClassForEnroll === cls.id;
                    return (
                      <div
                        key={cls.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-black text-slate-900">
                                {cls.title}
                              </span>
                              {cls.class_code && (
                                <span className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                                  کد {cls.class_code}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 text-[11px] text-slate-500">
                              مربی: {cls.coach_id ? profileNameMap[cls.coach_id] || "-" : "تعیین نشده"}{" "}
                              | تعداد ثبت‌نامی: {clsEnrolls.length.toLocaleString("fa-IR")} نفر
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditClassForm(cls)}
                              className="inline-flex items-center gap-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 px-2.5 py-1.5 text-[11px] font-bold"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              ویرایش
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedClassForEnroll(isOpen ? null : cls.id)
                              }
                              className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 text-[11px] font-bold"
                            >
                              {isOpen ? "بستن لیست اعضا" : "مدیریت اعضا"}
                            </button>
                          </div>
                        </div>

                        {isOpen && (
                          <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-3">
                            <div className="flex flex-wrap gap-2">
                              <select
                                value={athleteToEnroll}
                                onChange={(e) => setAthleteToEnroll(e.target.value)}
                                className="flex-1 min-w-[180px] rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                              >
                                <option value="">افزودن ورزشکار به این کلاس...</option>
                                {athletes.map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.full_name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleAddEnrollment(cls.id)}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                ثبت‌نام در کلاس
                              </button>
                            </div>

                            {clsEnrolls.length === 0 ? (
                              <p className="text-[11px] text-slate-400">
                                هنوز ورزشکاری در این کلاس ثبت‌نام نشده است.
                              </p>
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                {clsEnrolls.map((enr) => (
                                  <span
                                    key={`${enr.class_id}-${enr.athlete_id}`}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-800"
                                  >
                                    {profileNameMap[enr.athlete_id] || "ورزشکار"}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRemoveEnrollment(cls.id, enr.athlete_id)
                                      }
                                      className="text-rose-700 hover:text-rose-900"
                                      title="حذف از کلاس"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* --- تب ۴: مدیریت تکالیف خانگی --- */}
            {adminTab === "drills" && (
              <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <Dumbbell className="h-4 w-4 text-amber-500" />
                    مدیریت تمرین‌ها و تکالیف خانگی
                  </h2>
                  <button
                    type="button"
                    onClick={openNewDrillForm}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3 py-1.5 text-xs font-bold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    افزودن تکلیف
                  </button>
                </div>

                {showDrillForm && (
                  <form
                    onSubmit={handleSaveDrill}
                    className="rounded-xl bg-slate-50 border border-rose-200 p-4 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        placeholder="عنوان تمرین"
                        value={drillForm.title}
                        onChange={(e) =>
                          setDrillForm((f) => ({ ...f, title: e.target.value }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="امتیاز XP (مثلاً 25)"
                        value={drillForm.xp_reward}
                        onChange={(e) =>
                          setDrillForm((f) => ({ ...f, xp_reward: e.target.value }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="توضیحات و دستورالعمل اجرا"
                        value={drillForm.instructions}
                        onChange={(e) =>
                          setDrillForm((f) => ({ ...f, instructions: e.target.value }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="لینک ویدیو (اختیاری)"
                        value={drillForm.video_url}
                        onChange={(e) =>
                          setDrillForm((f) => ({ ...f, video_url: e.target.value }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="inline-flex items-center gap-2 text-xs font-bold">
                        <input
                          type="checkbox"
                          checked={drillForm.is_active}
                          onChange={(e) =>
                            setDrillForm((f) => ({ ...f, is_active: e.target.checked }))
                          }
                        />
                        فعال برای ورزشکاران
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold"
                        >
                          <Save className="h-3.5 w-3.5" />
                          ذخیره تکلیف
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowDrillForm(false)}
                          className="rounded-xl bg-slate-200 px-3 py-2 text-xs font-bold text-slate-700"
                        >
                          انصراف
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {drills.length === 0 ? (
                  <p className="text-xs text-slate-400">هنوز تکلیفی ثبت نشده است.</p>
                ) : (
                  <div className="space-y-2">
                    {drills.map((d) => (
                      <div
                        key={d.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-slate-900">
                              {d.title}
                            </span>
                            <span className="rounded-md bg-amber-100 text-amber-800 px-1.5 py-0.5 text-[10px] font-bold">
                              +{d.xp_reward} XP
                            </span>
                            {!d.is_active && (
                              <span className="rounded-md bg-slate-200 text-slate-600 px-1.5 py-0.5 text-[10px] font-bold">
                                غیرفعال
                              </span>
                            )}
                          </div>
                          {d.instructions && (
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {d.instructions}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditDrillForm(d)}
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 px-2.5 py-1.5 text-[11px] font-bold"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            ویرایش
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDrill(d.id)}
                            className="rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 p-1.5"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* ==================== 2. پنل مربی ==================== */}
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

        {/* ==================== 3. پنل والدین ==================== */}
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

                    <AthleteReportCard
                      athleteId={activeChild.athlete_id}
                      athleteName={activeChild.athlete_name}
                      isAthleteView={false}
                    />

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

        {/* ==================== 4. پنل ورزشکار ==================== */}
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
