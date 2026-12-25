"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Season = "spring" | "summer" | "fall" | "winter" | "camp";
type TermStatus = "upcoming" | "active" | "archived";
type EnrollmentStatus =
  | "pending_approval"
  | "active"
  | "transferred"
  | "dropped"
  | "completed";
type PaymentStatus = "pending" | "partial" | "paid" | "exempt" | "refunded";

interface TermRow {
  id: string;
  title: string;
  academic_year: number;
  season: Season;
  start_date: string;
  end_date: string;
  total_sessions: number;
  base_tuition: number;
  status: TermStatus;
  is_public_registration_open: boolean;
}

interface ClassRow {
  id: string;
  term_id: string;
  class_code: string;
  title: string;
  level_id: number | null;
  coach_id: string | null;
  assistant_coach_id: string | null;
  capacity: number;
  schedule_days: string | null;
  schedule_time: string | null;
  location: string;
  is_public: boolean;
}

interface EnrollmentRow {
  id: string;
  athlete_id: string;
  class_id: string;
  term_id: string;
  tuition_amount: number;
  discount_amount: number;
  paid_amount: number;
  payment_status: PaymentStatus;
  enrollment_status: EnrollmentStatus;
  admin_note: string | null;
}

interface ProfileRow {
  id: string;
  full_name: string;
  phone: string;
  role: "admin" | "coach" | "athlete" | "parent";
  is_active: boolean;
}

interface AthleteLevelRow {
  athlete_id: string;
  current_level_id: number;
}

const LEVELS: { id: number; label: string }[] = [
  { id: 1, label: "سطح ۱: مقدماتی" },
  { id: 2, label: "سطح ۲: مبتدی" },
  { id: 3, label: "سطح ۳: نیمه‌پیشرفته" },
  { id: 4, label: "سطح ۴: پیشرفته" },
  { id: 5, label: "سطح ۵: حرفه‌ای" },
];

const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  pending: "در انتظار پرداخت",
  partial: "پرداخت ناقص",
  paid: "تسویه کامل",
  exempt: "معاف",
  refunded: "عودت داده‌شده",
};

const PAYMENT_STYLES: Record<PaymentStatus, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  partial: "bg-sky-50 text-sky-800 border-sky-200",
  paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
  exempt: "bg-purple-50 text-purple-800 border-purple-200",
  refunded: "bg-slate-100 text-slate-700 border-slate-300",
};

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export default function ClassesManagementPage() {
  const [terms, setTerms] = useState<TermRow[]>([]);
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [levelMap, setLevelMap] = useState<Record<string, number>>({});

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // انتخاب چندنفره برای انتقال گروهی
  const [selectedEnrollmentIds, setSelectedEnrollmentIds] = useState<string[]>([]);

  // جستجو و فیلتر ورزشکاران بدون کلاس
  const [unassignedSearch, setUnassignedSearch] = useState("");
  const [unassignedLevelFilter, setUnassignedLevelFilter] = useState<number | "all">("all");
  const [showOnlyUnassigned, setShowOnlyUnassigned] = useState(true);

  // مودال انتقال (تک‌نفره یا گروهی)
  const [transferItems, setTransferItems] = useState<EnrollmentRow[]>([]);
  const [transferTargetClassId, setTransferTargetClassId] = useState<string>("");
  const [syncLevelOnTransfer, setSyncLevelOnTransfer] = useState<boolean>(false);

  // مودال ساخت/ویرایش کلاس
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [clsCode, setClsCode] = useState("");
  const [clsTitle, setClsTitle] = useState("");
  const [clsLevelId, setClsLevelId] = useState<string>("1");
  const [clsCoachId, setClsCoachId] = useState<string>("");
  const [clsAssistantId, setClsAssistantId] = useState<string>("");
  const [clsCapacity, setClsCapacity] = useState<number>(14);
  const [clsDays, setClsDays] = useState("");
  const [clsTime, setClsTime] = useState("");
  const [clsLocation, setClsLocation] = useState("سالن وکیلی ۹۹");
  const [clsPublic, setClsPublic] = useState(true);

  // مودال ساخت ترم جدید
  const [termModalOpen, setTermModalOpen] = useState(false);
  const [termTitle, setTermTitle] = useState("");
  const [termYear, setTermYear] = useState<number>(1405);
  const [termSeason, setTermSeason] = useState<Season>("spring");
  const [termStart, setTermStart] = useState("2026-03-21");
  const [termEnd, setTermEnd] = useState("2026-06-21");
  const [termSessions, setTermSessions] = useState<number>(24);
  const [termTuition, setTermTuition] = useState<number>(0);
  const [termStatus, setTermStatus] = useState<TermStatus>("upcoming");

  const loadBaseData = useCallback(async () => {
    setLoading(true);
    const [tRes, pRes, aRes] = await Promise.all([
      supabase.from("terms").select("*").order("start_date", { ascending: false }),
      supabase
        .from("profiles")
        .select("id, full_name, phone, role, is_active")
        .order("full_name", { ascending: true }),
      supabase.from("athlete_profiles").select("athlete_id, current_level_id"),
    ]);

    if (tRes.error) {
      setMessage({ type: "error", text: "خطا در خواندن ترم‌ها: " + tRes.error.message });
      setLoading(false);
      return;
    }

    const loadedTerms = (tRes.data as TermRow[]) || [];
    setTerms(loadedTerms);
    setProfiles((pRes.data as ProfileRow[]) || []);

    const lMap: Record<string, number> = {};
    if (aRes.data) {
      for (const row of aRes.data as AthleteLevelRow[]) {
        lMap[row.athlete_id] = row.current_level_id;
      }
    }
    setLevelMap(lMap);

    setSelectedTermId((prev) => {
      if (prev && loadedTerms.some((t) => t.id === prev)) return prev;
      const activeTerm = loadedTerms.find((t) => t.status === "active") || loadedTerms[0];
      return activeTerm ? activeTerm.id : "";
    });

    setLoading(false);
  }, []);

  const loadTermData = useCallback(async (termId: string) => {
    if (!termId) {
      setClasses([]);
      setEnrollments([]);
      return;
    }

    const [cRes, eRes] = await Promise.all([
      supabase
        .from("classes")
        .select("*")
        .eq("term_id", termId)
        .order("class_code", { ascending: true }),
      supabase.from("enrollments").select("*").eq("term_id", termId),
    ]);

    if (cRes.error) {
      setMessage({ type: "error", text: "خطا در خواندن کلاس‌ها: " + cRes.error.message });
      return;
    }

    const loadedClasses = (cRes.data as ClassRow[]) || [];
    setClasses(loadedClasses);
    setEnrollments((eRes.data as EnrollmentRow[]) || []);

    setSelectedClassId((prev) => {
      if (prev && loadedClasses.some((c) => c.id === prev)) return prev;
      return loadedClasses[0]?.id || "";
    });
  }, []);

  useEffect(() => {
    loadBaseData();
  }, [loadBaseData]);

  useEffect(() => {
    if (selectedTermId) {
      loadTermData(selectedTermId);
    }
  }, [selectedTermId, loadTermData]);

  // پاک شدن انتخاب‌های گروهی با عوض شدن کلاس
  useEffect(() => {
    setSelectedEnrollmentIds([]);
  }, [selectedClassId, selectedTermId]);

  const selectedTerm = useMemo(
    () => terms.find((t) => t.id === selectedTermId) || null,
    [terms, selectedTermId]
  );

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) || null,
    [classes, selectedClassId]
  );

  const profileById = useMemo(() => {
    const map: Record<string, ProfileRow> = {};
    for (const p of profiles) map[p.id] = p;
    return map;
  }, [profiles]);

  const coaches = useMemo(
    () => profiles.filter((p) => p.is_active && (p.role === "coach" || p.role === "admin")),
    [profiles]
  );

  const activeAthletes = useMemo(
    () => profiles.filter((p) => p.is_active && p.role === "athlete"),
    [profiles]
  );

  const activeEnrollmentsByClass = useMemo(() => {
    const map: Record<string, EnrollmentRow[]> = {};
    for (const e of enrollments) {
      if (e.enrollment_status === "active" || e.enrollment_status === "pending_approval") {
        if (!map[e.class_id]) map[e.class_id] = [];
        map[e.class_id].push(e);
      }
    }
    return map;
  }, [enrollments]);

  const activeAthleteIdsInTerm = useMemo(() => {
    const set = new Set<string>();
    for (const e of enrollments) {
      if (e.enrollment_status === "active" || e.enrollment_status === "pending_approval") {
        set.add(e.athlete_id);
      }
    }
    return set;
  }, [enrollments]);

  const selectedClassRoster = useMemo(() => {
    if (!selectedClassId) return [];
    return (activeEnrollmentsByClass[selectedClassId] || []).sort((a, b) => {
      const nameA = profileById[a.athlete_id]?.full_name || "";
      const nameB = profileById[b.athlete_id]?.full_name || "";
      return nameA.localeCompare(nameB, "fa");
    });
  }, [activeEnrollmentsByClass, selectedClassId, profileById]);

  const selectedClassAthleteIds = useMemo(
    () => new Set(selectedClassRoster.map((e) => e.athlete_id)),
    [selectedClassRoster]
  );

  const candidateAthletes = useMemo(() => {
    const q = unassignedSearch.trim().toLowerCase();
    return activeAthletes.filter((a) => {
      if (selectedClassAthleteIds.has(a.id)) return false;
      if (showOnlyUnassigned && activeAthleteIdsInTerm.has(a.id)) return false;
      const lvl = levelMap[a.id] ?? 1;
      if (unassignedLevelFilter !== "all" && lvl !== unassignedLevelFilter) return false;
      if (!q) return true;
      return a.full_name.toLowerCase().includes(q) || a.phone.toLowerCase().includes(q);
    });
  }, [
    activeAthletes,
    selectedClassAthleteIds,
    showOnlyUnassigned,
    activeAthleteIdsInTerm,
    unassignedLevelFilter,
    levelMap,
    unassignedSearch,
  ]);

  const unassignedCount = useMemo(
    () => activeAthletes.filter((a) => !activeAthleteIdsInTerm.has(a.id)).length,
    [activeAthletes, activeAthleteIdsInTerm]
  );

  function toggleSelectEnrollment(enrollmentId: string) {
    setSelectedEnrollmentIds((prev) =>
      prev.includes(enrollmentId)
        ? prev.filter((id) => id !== enrollmentId)
        : [...prev, enrollmentId]
    );
  }

  function toggleSelectAllRoster() {
    if (selectedEnrollmentIds.length === selectedClassRoster.length) {
      setSelectedEnrollmentIds([]);
    } else {
      setSelectedEnrollmentIds(selectedClassRoster.map((e) => e.id));
    }
  }

  function openTransferModal(items: EnrollmentRow[]) {
    if (items.length === 0) return;
    const otherClasses = classes.filter((c) => c.id !== selectedClassId);
    if (otherClasses.length === 0) {
      setMessage({ type: "error", text: "کلاس دیگری در این ترم برای انتقال وجود ندارد." });
      return;
    }
    setTransferItems(items);
    setTransferTargetClassId(otherClasses[0].id);
    setSyncLevelOnTransfer(false);
    setMessage(null);
  }

  async function enrollOrActivateInClass(
    athleteId: string,
    targetClassId: string,
    carryOver?: {
      tuition_amount: number;
      discount_amount: number;
      paid_amount: number;
      payment_status: PaymentStatus;
      admin_note: string | null;
    }
  ) {
    if (!selectedTermId || !targetClassId) return false;

    const existing = enrollments.find(
      (e) =>
        e.athlete_id === athleteId &&
        e.term_id === selectedTermId &&
        e.class_id === targetClassId
    );

    const financeFields = carryOver
      ? {
          tuition_amount: carryOver.tuition_amount,
          discount_amount: carryOver.discount_amount,
          paid_amount: carryOver.paid_amount,
          payment_status: carryOver.payment_status,
          admin_note: carryOver.admin_note,
        }
      : {
          tuition_amount: selectedTerm?.base_tuition ?? 0,
          discount_amount: 0,
          paid_amount: 0,
          payment_status: "pending" as PaymentStatus,
          admin_note: null,
        };

    if (existing) {
      const { error } = await supabase
        .from("enrollments")
        .update({
          enrollment_status: "active",
          ...financeFields,
        })
        .eq("id", existing.id);

      if (error) {
        setMessage({ type: "error", text: "خطا در فعال‌سازی ثبت‌نام: " + error.message });
        return false;
      }
      return true;
    }

    const { error } = await supabase.from("enrollments").insert({
      id: generateUuid(),
      athlete_id: athleteId,
      class_id: targetClassId,
      term_id: selectedTermId,
      enrollment_status: "active",
      ...financeFields,
    });

    if (error) {
      setMessage({ type: "error", text: "خطا در افزودن ورزشکار به کلاس: " + error.message });
      return false;
    }
    return true;
  }

  async function handleAssignToSelectedClass(athlete: ProfileRow) {
    if (!selectedClass) return;
    setSaving(true);
    setMessage(null);
    const ok = await enrollOrActivateInClass(athlete.id, selectedClass.id);
    if (ok) {
      setMessage({
        type: "success",
        text: "«" + athlete.full_name + "» به کلاس «" + selectedClass.title + "» اضافه شد.",
      });
      await loadTermData(selectedTermId);
    }
    setSaving(false);
  }

  async function handleDropFromClass(enrollment: EnrollmentRow) {
    const name = profileById[enrollment.athlete_id]?.full_name || "ورزشکار";
    if (!window.confirm("«" + name + "» از این کلاس خارج (حذف از لیست فعال) شود؟")) {
      return;
    }

    setSaving(true);
    setMessage(null);
    const { error } = await supabase
      .from("enrollments")
      .update({ enrollment_status: "dropped" })
      .eq("id", enrollment.id);

    if (error) {
      setMessage({ type: "error", text: "خطا در خروج از کلاس: " + error.message });
    } else {
      setMessage({ type: "success", text: "«" + name + "» از این کلاس خارج شد." });
      setSelectedEnrollmentIds((prev) => prev.filter((id) => id !== enrollment.id));
      await loadTermData(selectedTermId);
    }
    setSaving(false);
  }

  async function handleConfirmTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (transferItems.length === 0 || !transferTargetClassId) return;

    const targetClass = classes.find((c) => c.id === transferTargetClassId);
    if (!targetClass) return;

    setSaving(true);
    setMessage(null);

    let movedCount = 0;

    for (const item of transferItems) {
      const { error: markOldErr } = await supabase
        .from("enrollments")
        .update({ enrollment_status: "transferred" })
        .eq("id", item.id);

      if (markOldErr) {
        setMessage({ type: "error", text: "خطا در انتقال کلاس: " + markOldErr.message });
        setSaving(false);
        return;
      }

      const ok = await enrollOrActivateInClass(item.athlete_id, transferTargetClassId, {
        tuition_amount: item.tuition_amount,
        discount_amount: item.discount_amount,
        paid_amount: item.paid_amount,
        payment_status: item.payment_status,
        admin_note: item.admin_note,
      });

      if (!ok) {
        setSaving(false);
        return;
      }

      if (syncLevelOnTransfer && targetClass.level_id) {
        await supabase
          .from("athlete_profiles")
          .update({ current_level_id: targetClass.level_id })
          .eq("athlete_id", item.athlete_id);
      }

      movedCount++;
    }

    const successText =
      movedCount === 1
        ? "«" +
          (profileById[transferItems[0].athlete_id]?.full_name || "ورزشکار") +
          "» با حفظ سوابق مالی به «" +
          targetClass.title +
          "» منتقل شد."
        : movedCount +
          " ورزشکار با حفظ سوابق مالی به «" +
          targetClass.title +
          "» منتقل شدند.";

    setTransferItems([]);
    setTransferTargetClassId("");
    setSelectedEnrollmentIds([]);
    setMessage({ type: "success", text: successText });

    await loadTermData(selectedTermId);
    if (syncLevelOnTransfer && targetClass.level_id) {
      await loadBaseData();
    }
    setSaving(false);
  }

  async function handlePaymentStatusChange(enrollmentId: string, status: PaymentStatus) {
    const target = enrollments.find((e) => e.id === enrollmentId);
    const netFee = target
      ? Math.max(0, Number(target.tuition_amount || 0) - Number(target.discount_amount || 0))
      : 0;

    const updatePayload: { payment_status: PaymentStatus; paid_amount?: number } = {
      payment_status: status,
    };
    if (status === "paid" && target) {
      updatePayload.paid_amount = netFee;
    } else if (status === "pending" || status === "refunded") {
      updatePayload.paid_amount = 0;
    }

    const { error } = await supabase
      .from("enrollments")
      .update(updatePayload)
      .eq("id", enrollmentId);

    if (error) {
      setMessage({ type: "error", text: "خطا در تغییر وضعیت شهریه: " + error.message });
      return;
    }
    setEnrollments((prev) =>
      prev.map((e) => (e.id === enrollmentId ? { ...e, ...updatePayload } : e))
    );
  }

  function openNewClassModal() {
    setEditingClassId(null);
    setClsCode("");
    setClsTitle("");
    setClsLevelId("1");
    setClsCoachId("");
    setClsAssistantId("");
    setClsCapacity(14);
    setClsDays("");
    setClsTime("");
    setClsLocation("سالن وکیلی ۹۹");
    setClsPublic(true);
    setClassModalOpen(true);
  }

  function openEditClassModal(c: ClassRow) {
    setEditingClassId(c.id);
    setClsCode(c.class_code);
    setClsTitle(c.title);
    setClsLevelId(c.level_id ? String(c.level_id) : "");
    setClsCoachId(c.coach_id || "");
    setClsAssistantId(c.assistant_coach_id || "");
    setClsCapacity(c.capacity);
    setClsDays(c.schedule_days || "");
    setClsTime(c.schedule_time || "");
    setClsLocation(c.location || "سالن وکیلی ۹۹");
    setClsPublic(c.is_public);
    setClassModalOpen(true);
  }

  async function handleSaveClass(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTermId || !clsCode.trim() || !clsTitle.trim()) return;

    setSaving(true);
    setMessage(null);

    const payload = {
      term_id: selectedTermId,
      class_code: clsCode.trim(),
      title: clsTitle.trim(),
      level_id: clsLevelId ? Number(clsLevelId) : null,
      coach_id: clsCoachId || null,
      assistant_coach_id: clsAssistantId || null,
      capacity: Math.max(1, Number(clsCapacity) || 14),
      schedule_days: clsDays.trim() || null,
      schedule_time: clsTime.trim() || null,
      location: clsLocation.trim() || "سالن وکیلی ۹۹",
      is_public: clsPublic,
    };

    const { error } = editingClassId
      ? await supabase.from("classes").update(payload).eq("id", editingClassId)
      : await supabase.from("classes").insert({ id: generateUuid(), ...payload });

    if (error) {
      setMessage({
        type: "error",
        text:
          error.code === "23505"
            ? "کد کلاس در این ترم تکراری است."
            : "خطا در ذخیره کلاس: " + error.message,
      });
      setSaving(false);
      return;
    }

    setClassModalOpen(false);
    setSaving(false);
    setMessage({
      type: "success",
      text: editingClassId ? "اطلاعات کلاس به‌روزرسانی شد." : "کلاس جدید با موفقیت ساخته شد.",
    });
    await loadTermData(selectedTermId);
  }

  async function handleCreateTerm(e: React.FormEvent) {
    e.preventDefault();
    if (!termTitle.trim()) return;

    setSaving(true);
    setMessage(null);
    const newTermId = generateUuid();

    const { error } = await supabase.from("terms").insert({
      id: newTermId,
      title: termTitle.trim(),
      academic_year: Number(termYear) || 1405,
      season: termSeason,
      start_date: termStart,
      end_date: termEnd,
      total_sessions: Number(termSessions) || 24,
      base_tuition: Number(termTuition) || 0,
      status: termStatus,
      is_public_registration_open: true,
    });

    if (error) {
      setMessage({ type: "error", text: "خطا در ساخت ترم: " + error.message });
      setSaving(false);
      return;
    }

    setTermModalOpen(false);
    setTermTitle("");
    setSaving(false);
    setMessage({ type: "success", text: "ترم جدید با موفقیت ایجاد شد." });
    await loadBaseData();
    setSelectedTermId(newTermId);
  }

  const targetClassObj = useMemo(
    () => classes.find((c) => c.id === transferTargetClassId) || null,
    [classes, transferTargetClassId]
  );

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* هدر */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-slate-900 text-white p-5 rounded-2xl shadow-sm">
          <div>
            <h1 className="text-xl md:text-2xl font-bold">مدیریت کلاس‌بندی و جابه‌جایی ورزشکاران</h1>
            <p className="text-slate-300 text-sm mt-1">
              سازماندهی کلاس‌ها، ظرفیت، مربیان، جابه‌جایی تکی و گروهی ورزشکاران و وضعیت شهریه
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openNewClassModal}
              disabled={!selectedTermId}
              className="px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold disabled:opacity-50"
            >
              + کلاس جدید
            </button>
            <button
              type="button"
              onClick={() => setTermModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold"
            >
              + ترم جدید
            </button>
            <Link
              href="/dashboard/members"
              className="px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-sm font-semibold"
            >
              مدیریت اعضا
            </Link>
            <Link
              href="/dashboard"
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm"
            >
              داشبورد
            </Link>
          </div>
        </div>

        {/* نوار انتخاب ترم و آمار */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between">
          <div className="flex items-center gap-3">
            <label className="text-sm font-bold text-slate-700 whitespace-nowrap">ترم جاری:</label>
            <select
              value={selectedTermId}
              onChange={(e) => setSelectedTermId(e.target.value)}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white min-w-[220px]"
            >
              {terms.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} (
                  {t.status === "active"
                    ? "فعال"
                    : t.status === "upcoming"
                    ? "آینده"
                    : "آرشیو"}
                  )
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-3 text-xs">
            <div className="px-3 py-2 rounded-xl bg-slate-100 text-slate-800">
              تعداد کلاس‌ها: <strong>{classes.length}</strong>
            </div>
            <div className="px-3 py-2 rounded-xl bg-sky-50 text-sky-900">
              کلاس‌بندی‌شده در این ترم: <strong>{activeAthleteIdsInTerm.size}</strong>
            </div>
            <div className="px-3 py-2 rounded-xl bg-amber-50 text-amber-900">
              ورزشکاران فعال بدون کلاس: <strong>{unassignedCount}</strong>
            </div>
          </div>
        </div>

        {/* پیام وضعیت */}
        {message && (
          <div
            className={
              "p-4 rounded-xl text-sm font-medium border " +
              (message.type === "success"
                ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                : "bg-rose-50 text-rose-900 border-rose-200")
            }
          >
            {message.text}
          </div>
        )}

        {loading ? (
          <div className="bg-white p-10 rounded-2xl text-center text-slate-500 text-sm">
            در حال بارگذاری اطلاعات کلاس‌ها...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* ستون راست: لیست کلاس‌ها */}
            <div className="lg:col-span-4 space-y-3">
              <h2 className="text-sm font-bold text-slate-700 px-1">لیست کلاس‌های ترم</h2>
              {classes.length === 0 ? (
                <div className="bg-white p-6 rounded-2xl border border-slate-200 text-center text-sm text-slate-500">
                  برای این ترم هنوز کلاسی تعریف نشده است.
                </div>
              ) : (
                classes.map((c) => {
                  const count = (activeEnrollmentsByClass[c.id] || []).length;
                  const isFull = count >= c.capacity;
                  const isSelected = c.id === selectedClassId;
                  const coachName = c.coach_id
                    ? profileById[c.coach_id]?.full_name
                    : "تعیین نشده";
                  const assistantName = c.assistant_coach_id
                    ? profileById[c.assistant_coach_id]?.full_name
                    : null;

                  return (
                    <div
                      key={c.id}
                      onClick={() => setSelectedClassId(c.id)}
                      className={
                        "cursor-pointer p-4 rounded-2xl border transition " +
                        (isSelected
                          ? "bg-slate-900 text-white border-slate-900 shadow-md"
                          : "bg-white hover:border-rose-400 border-slate-200")
                      }
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs opacity-75 font-mono">{c.class_code}</div>
                          <div className="font-bold text-sm mt-0.5">{c.title}</div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditClassModal(c);
                          }}
                          className={
                            "text-xs px-2.5 py-1 rounded-lg " +
                            (isSelected
                              ? "bg-slate-700 hover:bg-slate-600 text-white"
                              : "bg-slate-100 hover:bg-slate-200 text-slate-700")
                          }
                        >
                          ویرایش
                        </button>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="opacity-85">
                          مربی: {coachName}
                          {assistantName ? " / کمک: " + assistantName : ""}
                        </span>
                        <span
                          className={
                            "px-2 py-0.5 rounded-full font-semibold " +
                            (isFull
                              ? "bg-rose-600 text-white"
                              : isSelected
                              ? "bg-sky-700 text-white"
                              : "bg-sky-100 text-sky-900")
                          }
                        >
                          {count} / {c.capacity} نفر
                        </span>
                      </div>

                      {(c.schedule_days || c.schedule_time) && (
                        <div className="mt-2 text-[11px] opacity-75">
                          {[c.schedule_days, c.schedule_time].filter(Boolean).join(" • ")}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* ستون چپ: لیست ورزشکاران کلاس انتخاب‌شده + انتقال گروهی + افزودن سریع */}
            <div className="lg:col-span-8 space-y-6">
              {selectedClass ? (
                <>
                  {/* لیست اعضای فعلی کلاس */}
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                    <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
                      <div>
                        <h2 className="font-bold text-base text-slate-900">
                          ورزشکاران {selectedClass.title} ({selectedClassRoster.length} از{" "}
                          {selectedClass.capacity})
                        </h2>
                        <div className="text-xs text-slate-500 mt-0.5">
                          محل برگزاری: {selectedClass.location}
                          {selectedClass.level_id ? " • سطح " + selectedClass.level_id : ""}
                        </div>
                      </div>

                      {selectedEnrollmentIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const items = selectedClassRoster.filter((e) =>
                              selectedEnrollmentIds.includes(e.id)
                            );
                            openTransferModal(items);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold shadow-sm transition"
                        >
                          انتقال گروهی ({selectedEnrollmentIds.length} نفر انتخاب‌شده)
                        </button>
                      )}
                    </div>

                    {selectedClassRoster.length === 0 ? (
                      <div className="p-8 text-center text-sm text-slate-500">
                        هنوز ورزشکاری به این کلاس اختصاص داده نشده است. از کادر پایین با یک کلیک اضافه کنید.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-right">
                          <thead className="bg-slate-100 text-slate-600 text-xs">
                            <tr>
                              <th className="py-2.5 px-3 w-8 text-center">
                                <input
                                  type="checkbox"
                                  checked={
                                    selectedClassRoster.length > 0 &&
                                    selectedEnrollmentIds.length === selectedClassRoster.length
                                  }
                                  onChange={toggleSelectAllRoster}
                                  className="h-4 w-4"
                                  title="انتخاب همه"
                                />
                              </th>
                              <th className="py-2.5 px-2">#</th>
                              <th className="py-2.5 px-3">نام ورزشکار</th>
                              <th className="py-2.5 px-3">سطح</th>
                              <th className="py-2.5 px-3">وضعیت شهریه</th>
                              <th className="py-2.5 px-3 text-center">عملیات</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {selectedClassRoster.map((enr, idx) => {
                              const ath = profileById[enr.athlete_id];
                              const lvl = levelMap[enr.athlete_id] ?? 1;
                              const isChecked = selectedEnrollmentIds.includes(enr.id);

                              return (
                                <tr
                                  key={enr.id}
                                  className={isChecked ? "bg-sky-50/60" : "hover:bg-slate-50"}
                                >
                                  <td className="py-2.5 px-3 text-center">
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => toggleSelectEnrollment(enr.id)}
                                      className="h-4 w-4"
                                    />
                                  </td>
                                  <td className="py-2.5 px-2 text-xs text-slate-400">
                                    {idx + 1}
                                  </td>
                                  <td className="py-2.5 px-3 font-semibold text-slate-900">
                                    <Link
                                      href={`/dashboard/athletes/${enr.athlete_id}`}
                                      className="hover:text-rose-700 hover:underline transition"
                                    >
                                      {ath?.full_name || "نامشخص"}
                                    </Link>
                                  </td>
                                  <td className="py-2.5 px-3 text-xs text-slate-600">
                                    سطح {lvl}
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <select
                                      value={enr.payment_status}
                                      onChange={(e) =>
                                        handlePaymentStatusChange(
                                          enr.id,
                                          e.target.value as PaymentStatus
                                        )
                                      }
                                      className={
                                        "text-xs font-semibold px-2 py-1 rounded-lg border " +
                                        PAYMENT_STYLES[enr.payment_status]
                                      }
                                    >
                                      {(Object.keys(PAYMENT_LABELS) as PaymentStatus[]).map(
                                        (st) => (
                                          <option key={st} value={st}>
                                            {PAYMENT_LABELS[st]}
                                          </option>
                                        )
                                      )}
                                    </select>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <div className="flex items-center justify-center gap-1.5">
                                      <Link
                                        href={`/dashboard/athletes/${enr.athlete_id}`}
                                        className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold"
                                      >
                                        پرونده یکپارچه
                                      </Link>
                                      <button
                                        type="button"
                                        onClick={() => openTransferModal([enr])}
                                        className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-medium"
                                      >
                                        جابه‌جایی
                                      </button>
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => handleDropFromClass(enr)}
                                        className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-medium"
                                      >
                                        حذف از کلاس
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* افزودن ورزشکار به کلاس انتخاب‌شده */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-bold text-sm text-slate-900">
                        افزودن ورزشکار به «{selectedClass.title}»
                      </h3>
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showOnlyUnassigned}
                          onChange={(e) => setShowOnlyUnassigned(e.target.checked)}
                          className="h-4 w-4"
                        />
                        فقط ورزشکاران بدون کلاس در این ترم ({unassignedCount} نفر)
                      </label>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={unassignedSearch}
                        onChange={(e) => setUnassignedSearch(e.target.value)}
                        placeholder="جستجوی نام ورزشکار..."
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                      <select
                        value={unassignedLevelFilter}
                        onChange={(e) =>
                          setUnassignedLevelFilter(
                            e.target.value === "all" ? "all" : Number(e.target.value)
                          )
                        }
                        className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                      >
                        <option value="all">همه سطوح</option>
                        {LEVELS.map((lv) => (
                          <option key={lv.id} value={lv.id}>
                            {lv.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-xl">
                      {candidateAthletes.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          ورزشکاری برای افزودن با این فیلتر پیدا نشد.
                        </div>
                      ) : (
                        candidateAthletes.map((a) => (
                          <div
                            key={a.id}
                            className="flex items-center justify-between px-3.5 py-2.5 hover:bg-slate-50"
                          >
                            <div>
                              <span className="text-sm font-medium text-slate-900">
                                {a.full_name}
                              </span>
                              <span className="mr-2 text-xs text-slate-500">
                                (سطح {levelMap[a.id] ?? 1})
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleAssignToSelectedClass(a)}
                              className="px-3 py-1.5 rounded-lg bg-rose-800 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
                            >
                              + افزودن به کلاس
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-slate-500 text-sm">
                  یک کلاس را از ستون سمت راست انتخاب کنید.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* مودال جابه‌جایی تک‌نفره یا گروهی */}
      {transferItems.length > 0 && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleConfirmTransfer}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              {transferItems.length === 1
                ? "جابه‌جایی «" +
                  (profileById[transferItems[0].athlete_id]?.full_name || "ورزشکار") +
                  "»"
                : "انتقال گروهی " + transferItems.length + " ورزشکار"}
            </h3>

            {transferItems.length > 1 && (
              <div className="max-h-28 overflow-y-auto rounded-xl bg-slate-50 p-2.5 text-xs text-slate-700 border border-slate-200">
                {transferItems
                  .map((it) => profileById[it.athlete_id]?.full_name || "نامشخص")
                  .join(" ، ")}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                انتخاب کلاس مقصد
              </label>
              <select
                required
                value={transferTargetClassId}
                onChange={(e) => setTransferTargetClassId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {classes
                  .filter((c) => c.id !== selectedClassId)
                  .map((c) => {
                    const cnt = (activeEnrollmentsByClass[c.id] || []).length;
                    return (
                      <option key={c.id} value={c.id}>
                        {c.title} ({cnt} / {c.capacity} نفر)
                      </option>
                    );
                  })}
              </select>
            </div>

            {targetClassObj && targetClassObj.level_id && (
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncLevelOnTransfer}
                  onChange={(e) => setSyncLevelOnTransfer(e.target.checked)}
                  className="h-4 w-4"
                />
                سطح ورزشکار هم به سطح کلاس مقصد (سطح {targetClassObj.level_id}) تغییر کند
              </label>
            )}

            <p className="text-[11px] text-slate-500">
              وضعیت شهریه و مبلغ پرداخت‌شده این ورزشکار(ان) عیناً به کلاس جدید منتقل می‌شود.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTransferItems([])}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-sm font-semibold disabled:opacity-60"
              >
                {saving ? "در حال انتقال..." : "تایید جابه‌جایی"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* مودال ساخت / ویرایش کلاس */}
      {classModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveClass}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold">
                {editingClassId ? "ویرایش کلاس" : "تعریف کلاس جدید"}
              </h3>
              <button
                type="button"
                onClick={() => setClassModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-xl font-bold"
              >
                ×
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  کد کلاس *
                </label>
                <input
                  type="text"
                  required
                  value={clsCode}
                  onChange={(e) => setClsCode(e.target.value)}
                  placeholder="مثلاً: 537"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ظرفیت *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={clsCapacity}
                  onChange={(e) => setClsCapacity(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  عنوان کلاس *
                </label>
                <input
                  type="text"
                  required
                  value={clsTitle}
                  onChange={(e) => setClsTitle(e.target.value)}
                  placeholder="مثلاً: کلاس ۵۳۷ - مقدماتی"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">سطح</label>
                <select
                  value={clsLevelId}
                  onChange={(e) => setClsLevelId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">عمومی / بدون سطح</option>
                  {LEVELS.map((lv) => (
                    <option key={lv.id} value={lv.id}>
                      {lv.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  محل برگزاری *
                </label>
                <input
                  type="text"
                  required
                  value={clsLocation}
                  onChange={(e) => setClsLocation(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  سرمربی (مربی اصلی)
                </label>
                <select
                  value={clsCoachId}
                  onChange={(e) => setClsCoachId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">انتخاب مربی...</option>
                  {coaches.map((co) => (
                    <option key={co.id} value={co.id}>
                      {co.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  کمک‌مربی
                </label>
                <select
                  value={clsAssistantId}
                  onChange={(e) => setClsAssistantId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">بدون کمک‌مربی</option>
                  {coaches.map((co) => (
                    <option key={co.id} value={co.id}>
                      {co.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  روزهای برگزاری
                </label>
                <input
                  type="text"
                  value={clsDays}
                  onChange={(e) => setClsDays(e.target.value)}
                  placeholder="مثلاً: زوج (شنبه و دوشنبه)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  ساعت برگزاری
                </label>
                <input
                  type="text"
                  value={clsTime}
                  onChange={(e) => setClsTime(e.target.value)}
                  placeholder="مثلاً: ۱۶:۰۰ تا ۱۷:۳۰"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2 flex items-center gap-2">
                <input
                  id="clsPublic"
                  type="checkbox"
                  checked={clsPublic}
                  onChange={(e) => setClsPublic(e.target.checked)}
                  className="h-4 w-4"
                />
                <label htmlFor="clsPublic" className="text-sm text-slate-700">
                  نمایش عمومی کلاس در سایت
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setClassModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-rose-800 hover:bg-rose-700 text-white text-sm font-semibold"
              >
                {saving ? "در حال ذخیره..." : "ذخیره کلاس"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* مودال ساخت ترم جدید */}
      {termModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleCreateTerm}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold">تعریف ترم جدید</h3>
              <button
                type="button"
                onClick={() => setTermModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 text-xl font-bold"
              >
                ×
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  عنوان ترم *
                </label>
                <input
                  type="text"
                  required
                  value={termTitle}
                  onChange={(e) => setTermTitle(e.target.value)}
                  placeholder="مثلاً: ترم بهار ۱۴۰۵"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">سال</label>
                <input
                  type="number"
                  required
                  value={termYear}
                  onChange={(e) => setTermYear(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">فصل</label>
                <select
                  value={termSeason}
                  onChange={(e) => setTermSeason(e.target.value as Season)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="spring">بهار</option>
                  <option value="summer">تابستان</option>
                  <option value="fall">پاییز</option>
                  <option value="winter">زمستان</option>
                  <option value="camp">کمپ / اردو</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  تاریخ شروع
                </label>
                <input
                  type="date"
                  required
                  value={termStart}
                  onChange={(e) => setTermStart(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  تاریخ پایان
                </label>
                <input
                  type="date"
                  required
                  value={termEnd}
                  onChange={(e) => setTermEnd(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  تعداد جلسات
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={termSessions}
                  onChange={(e) => setTermSessions(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  شهریه پایه (تومان)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={termTuition}
                  onChange={(e) => setTermTuition(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">وضعیت</label>
                <select
                  value={termStatus}
                  onChange={(e) => setTermStatus(e.target.value as TermStatus)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="upcoming">آینده</option>
                  <option value="active">فعال</option>
                  <option value="archived">آرشیو</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setTermModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-rose-800 hover:bg-rose-700 text-white text-sm font-semibold"
              >
                ایجاد ترم
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
