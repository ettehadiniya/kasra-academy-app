"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  RotateCcw,
  Loader2,
  Plus,
  Trash2,
  X,
  BarChart3,
  ShieldCheck,
  Sparkles,
  CheckCheck,
} from "lucide-react";

const WINTER_1405_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const CATEGORY_LABELS: Record<string, string> = {
  core: "ثبات مرکزی (Core)",
  lower_body: "قدرت و استقامت پایین‌تنه",
  upper_body: "قدرت بالاتنه و پاس",
  balance_agility: "تعادل، مچ پا و پاکار",
  general: "عمومی بدون وزنه",
};

const LEVEL_LABELS: Record<number, string> = {
  1: "سطح ۱ (۷–۹ سال)",
  2: "سطح ۲ (۱۰–۱۱ سال)",
  3: "سطح ۳ (۱۲–۱۴ سال)",
};

const IRAN_DAYS = [
  { index: 0, short: "ش" },
  { index: 1, short: "ی" },
  { index: 2, short: "د" },
  { index: 3, short: "س" },
  { index: 4, short: "چ" },
  { index: 5, short: "پ" },
  { index: 6, short: "ج" },
];

interface ClassOption {
  id: string;
  class_code: string;
  title: string;
  level_id?: number | null;
}

interface DrillOption {
  id: string;
  class_id: string | null;
  coach_id: string | null;
  title: string;
  instructions: string | null;
  video_url: string | null;
  xp_reward: number;
  category: string | null;
  difficulty_level: number | null;
  target_prescription: string | null;
  target_days_per_week: number | null;
  scheduled_days: number[] | null;
  is_template: boolean | null;
}

interface ClassAssignmentRow {
  id: string;
  class_id: string;
  drill_id: string;
  target_reps: number | null;
  due_date: string | null;
  source: "assignment" | "class_direct";
}

interface SubmissionRow {
  id: string;
  athlete_id: string;
  athlete_name?: string;
  drill_id: string;
  status: string;
  athlete_note?: string | null;
  completed_at?: string | null;
  class_codes?: string[];
  logged_days_this_week?: number;
  parent_verified_days?: number;
  target_days_per_week?: number;
}

interface ClassComplianceItem {
  class_id: string;
  class_code: string;
  active_athletes: number;
  active_participants: number;
  target_days_per_athlete: number;
  avg_pct: number;
  athletes: Array<{
    athlete_id: string;
    full_name: string;
    logged_days: number;
    target_days: number;
    approved_this_week: number;
    pct: number;
  }>;
}

interface Props {
  selectedClassCode?: string;
  classIdMap?: Record<string, string>;
  actorProfileId?: string | null;
}

function formatTehranDate(iso?: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export default function CoachHomeDrillQuickBar({
  selectedClassCode,
  classIdMap,
  actorProfileId,
}: Props) {
  const [termId, setTermId] = useState<string>(WINTER_1405_TERM_ID);
  const [weeklyXpCap, setWeeklyXpCap] = useState<number>(200);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [activeClassCode, setActiveClassCode] = useState<string>(
    selectedClassCode || ""
  );
  const [dueDate, setDueDate] = useState<string>(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [drills, setDrills] = useState<DrillOption[]>([]);
  const [classAssignments, setClassAssignments] = useState<ClassAssignmentRow[]>(
    []
  );
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [athleteNames, setAthleteNames] = useState<Record<string, string>>({});
  const [classCompliance, setClassCompliance] = useState<
    Record<string, ClassComplianceItem>
  >({});

  const [filterPendingByClass, setFilterPendingByClass] =
    useState<boolean>(false);
  const [showComplianceChart, setShowComplianceChart] = useState<boolean>(true);
  const [showBank, setShowBank] = useState<boolean>(false);

  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(
    null
  );

  // فرم ایجاد تمرین جدید بدنسازی بدون وزنه توسط مربی
  const [showCreate, setShowCreate] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState<string>("");
  const [newCategory, setNewCategory] = useState<string>("core");
  const [newLevel, setNewLevel] = useState<number>(1);
  const [newPrescription, setNewPrescription] = useState<string>("۳×۳۰ ثانیه");
  const [newXp, setNewXp] = useState<number>(25);
  const [newScheduledDays, setNewScheduledDays] = useState<number[]>([0, 2, 4]);
  const [newVideoUrl, setNewVideoUrl] = useState<string>("");
  const [newInstructions, setNewInstructions] = useState<string>("");

  useEffect(() => {
    if (selectedClassCode) setActiveClassCode(selectedClassCode);
  }, [selectedClassCode]);

  const resolvedCoachId = useMemo(() => {
    if (actorProfileId && UUID_REGEX.test(actorProfileId)) return actorProfileId;
    if (typeof window === "undefined") return "";
    try {
      const raw = localStorage.getItem("kasra_user");
      const parsed = raw ? JSON.parse(raw) : null;
      return typeof parsed?.id === "string" && UUID_REGEX.test(parsed.id)
        ? parsed.id
        : "";
    } catch {
      return "";
    }
  }, [actorProfileId]);

  const loadData = useCallback(async () => {
    if (!resolvedCoachId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/drills?actorProfileId=${encodeURIComponent(resolvedCoachId)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `خطا در دریافت تکالیف (کد ${res.status})`);
      }

      if (data.term_id) setTermId(String(data.term_id));
      if (typeof data.weekly_xp_cap === "number") {
        setWeeklyXpCap(data.weekly_xp_cap);
      }

      const clsList = (data.classes ?? []) as ClassOption[];
      setClasses(clsList);
      setActiveClassCode((prev) =>
        prev && clsList.some((c) => c.class_code === prev)
          ? prev
          : selectedClassCode || clsList[0]?.class_code || ""
      );
      setDrills((data.drills ?? []) as DrillOption[]);
      setClassAssignments((data.classAssignments ?? []) as ClassAssignmentRow[]);
      setSubmissions((data.pendingSubmissions ?? []) as SubmissionRow[]);
      setAthleteNames((data.athleteNames ?? {}) as Record<string, string>);
      setClassCompliance(
        (data.classCompliance ?? {}) as Record<string, ClassComplianceItem>
      );
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در بارگذاری تکالیف.",
        type: "err",
      });
    } finally {
      setLoading(false);
    }
  }, [resolvedCoachId, selectedClassCode]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resolvedClassId = useMemo(() => {
    const code = String(activeClassCode).trim();
    if (classIdMap && classIdMap[code]) return classIdMap[code];
    return classes.find((c) => String(c.class_code).trim() === code)?.id || "";
  }, [activeClassCode, classIdMap, classes]);

  const drillById = useMemo(
    () => new Map(drills.map((d) => [d.id, d])),
    [drills]
  );

  // تمرین‌های فعالِ کلاس انتخاب‌شده
  const activeClassDrillRows = useMemo(() => {
    if (!resolvedClassId) return [];
    const seen = new Set<string>();
    const list: Array<{ asg: ClassAssignmentRow; drill: DrillOption }> = [];
    for (const a of classAssignments) {
      if (a.class_id !== resolvedClassId || seen.has(a.drill_id)) continue;
      const drill = drillById.get(a.drill_id);
      if (!drill) continue;
      seen.add(a.drill_id);
      list.push({ asg: a, drill });
    }
    return list;
  }, [classAssignments, resolvedClassId, drillById]);

  const activeClassDrillIds = useMemo(
    () => new Set(activeClassDrillRows.map((x) => x.drill.id)),
    [activeClassDrillRows]
  );

  // تمرین‌های بانک که فعلاً روی کلاس انتخاب‌شده فعال نیستند
  const bankDrills = useMemo(
    () => drills.filter((d) => !activeClassDrillIds.has(d.id)),
    [drills, activeClassDrillIds]
  );

  const activeClassTotalXp = useMemo(
    () =>
      activeClassDrillRows.reduce(
        (sum, x) => sum + Number(x.drill.xp_reward || 0),
        0
      ),
    [activeClassDrillRows]
  );

  const currentCompliance = activeClassCode
    ? classCompliance[activeClassCode]
    : undefined;

  const visibleSubmissions = useMemo(() => {
    if (!filterPendingByClass || !activeClassCode) return submissions;
    return submissions.filter((s) =>
      (s.class_codes ?? []).includes(activeClassCode)
    );
  }, [submissions, filterPendingByClass, activeClassCode]);

  function toggleDaySelection(dayIdx: number) {
    setNewScheduledDays((prev) => {
      if (prev.includes(dayIdx)) {
        return prev.length > 1 ? prev.filter((d) => d !== dayIdx) : prev;
      }
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
  }

  async function handleCreateDrill(e: React.FormEvent) {
    e.preventDefault();
    if (!resolvedCoachId || !newTitle.trim()) return;
    setBusyId("create_drill");
    setMsg(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: resolvedCoachId,
          action: "create_drill",
          title: newTitle.trim(),
          category: newCategory,
          difficulty_level: newLevel,
          target_prescription: newPrescription.trim() || null,
          xp_reward: Math.min(50, Math.max(0, Number(newXp) || 0)),
          target_days_per_week: Math.max(1, newScheduledDays.length),
          scheduled_days: newScheduledDays,
          video_url: newVideoUrl.trim() || null,
          instructions: newInstructions.trim() || null,
          term_id: termId,
          class_id: resolvedClassId || null,
          target_reps: 25,
          due_date: dueDate || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ساخت تمرین جدید.");

      setNewTitle("");
      setNewInstructions("");
      setNewVideoUrl("");
      setShowCreate(false);
      setMsg({
        text: data?.assigned
          ? `تمرین جدید ساخته و به کد ${activeClassCode} اضافه شد.`
          : "تمرین جدید به بانک تمرینات اضافه شد.",
        type: "ok",
      });
      await loadData();
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در ساخت تمرین جدید.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function assignDrill(drill: DrillOption) {
    if (!resolvedClassId || !resolvedCoachId) {
      setMsg({ text: "کلاس انتخاب‌شده معتبر نیست.", type: "err" });
      return;
    }
    setBusyId(`assign-${drill.id}`);
    setMsg(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: resolvedCoachId,
          action: "assign",
          term_id: termId,
          class_id: resolvedClassId,
          drill_id: drill.id,
          target_reps: 25,
          due_date: dueDate || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در تخصیص تمرین.");

      setMsg({
        text: `«${drill.title}» به کد ${activeClassCode} اضافه شد.`,
        type: "ok",
      });
      await loadData();
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در تخصیص تمرین.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function unassignDrillFromClass(drill: DrillOption) {
    if (!resolvedClassId || !resolvedCoachId) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `«${drill.title}» از برنامه کد ${activeClassCode} حذف شود؟ (سابقه و XP قبلی ورزشکاران محفوظ می‌ماند.)`
      )
    ) {
      return;
    }
    setBusyId(`unassign-${drill.id}`);
    setMsg(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: resolvedCoachId,
          action: "unassign_class_drill",
          term_id: termId,
          class_id: resolvedClassId,
          drill_id: drill.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در حذف تمرین از کلاس.");

      setMsg({
        text: `«${drill.title}» از کد ${activeClassCode} حذف شد.`,
        type: "ok",
      });
      await loadData();
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در حذف تمرین از کلاس.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function deleteDrillFromBank(drill: DrillOption) {
    if (!resolvedCoachId) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `تمرین «${drill.title}» برای همه کلاس‌ها غیرفعال و حذف شود؟ (سابقه XP قبلی پاک نمی‌شود.)`
      )
    ) {
      return;
    }
    setBusyId(`delete-${drill.id}`);
    setMsg(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: resolvedCoachId,
          action: "delete_drill",
          drill_id: drill.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در حذف تمرین از بانک.");

      setMsg({
        text: `تمرین «${drill.title}» از بانک تمرینات حذف شد.`,
        type: "ok",
      });
      await loadData();
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در حذف تمرین.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function reviewSubmission(
    id: string,
    status: "approved_by_coach" | "assigned"
  ) {
    if (!resolvedCoachId) return;
    setBusyId(id);
    setMsg(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: resolvedCoachId,
          action: "review",
          id,
          status,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در بررسی ارسال.");

      setSubmissions((prev) => prev.filter((s) => s.id !== id));
      if (status === "approved_by_coach") {
        const awarded = Number(data?.awarded_xp ?? 0);
        setMsg({
          text:
            awarded > 0
              ? `تمرین تأیید شد و +${awarded.toLocaleString("fa-IR")} XP ثبت گردید.`
              : `تمرین تأیید و آرشیو شد (سقف هفتگی ${weeklyXpCap.toLocaleString("fa-IR")} XP ورزشکار تکمیل بوده است).`,
          type: "ok",
        });
      } else {
        setMsg({
          text: "تمرین به وضعیت انجام مجدد برگردانده شد.",
          type: "ok",
        });
      }
      await loadData();
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در بروزرسانی وضعیت.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleBulkApprove() {
    if (!resolvedCoachId || visibleSubmissions.length === 0) return;
    if (
      typeof window !== "undefined" &&
      !window.confirm(
        `${visibleSubmissions.length.toLocaleString("fa-IR")} تمرین در انتظار بررسی تأیید شوند؟`
      )
    ) {
      return;
    }
    setBusyId("bulk_review");
    setMsg(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: resolvedCoachId,
          action: "bulk_review",
          ids: visibleSubmissions.map((s) => s.id),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در تأیید گروهی.");

      setMsg({
        text: `${Number(data?.approved_count || 0).toLocaleString("fa-IR")} تمرین تأیید شد (مجموع +${Number(data?.total_awarded_xp || 0).toLocaleString("fa-IR")} XP ثبت‌شده).`,
        type: "ok",
      });
      await loadData();
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در تأیید گروهی.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      dir="rtl"
      className="rounded-2xl bg-white border border-slate-200 p-4 space-y-4 shadow-sm"
    >
      {/* هدر کنترل کلاس، مهلت، سقف XP و دکمه تمرین جدید */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex flex-wrap items-center gap-2 text-sm font-black text-[#262B30]">
          <ClipboardList className="h-4 w-4 text-[#E12626]" />
          <span>مدیریت تمرینات بدنسازی خانگی</span>
          {classes.length > 0 && (
            <select
              value={activeClassCode}
              onChange={(e) => setActiveClassCode(e.target.value)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-bold"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.class_code}>
                  کد {c.class_code}
                </option>
              ))}
            </select>
          )}
          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-black text-amber-900">
            <Sparkles className="h-3 w-3 text-amber-600" />
            سقف: {weeklyXpCap.toLocaleString("fa-IR")} XP/هفته
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
            <span>مهلت:</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowComplianceChart((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 px-2.5 py-1 text-xs font-bold transition"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>نمودار کلاس</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-900 hover:bg-rose-800 text-white px-2.5 py-1 text-xs font-bold transition"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showCreate ? "بستن فرم" : "تمرین جدید"}</span>
          </button>
        </div>
      </div>

      {/* فرم ساخت تمرین بدنسازی جدید بدون وزنه */}
      {showCreate && (
        <form
          onSubmit={handleCreateDrill}
          className="rounded-xl bg-rose-50/50 border border-rose-200 p-3.5 space-y-2.5 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              required
              placeholder="عنوان تمرین بدون وزنه (مثلاً پلانک ساعد) *"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select
              value={newLevel}
              onChange={(e) => setNewLevel(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold"
            >
              {Object.entries(LEVEL_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              placeholder="ست/مدت هدف (مثلاً ۳×۳۰ ثانیه)"
              value={newPrescription}
              onChange={(e) => setNewPrescription(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <label className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs">
              <span className="font-bold text-slate-500 shrink-0">XP:</span>
              <input
                type="number"
                min={0}
                max={50}
                value={newXp}
                onChange={(e) => setNewXp(Number(e.target.value))}
                className="w-full text-xs font-bold focus:outline-none"
              />
            </label>
            <input
              type="url"
              dir="ltr"
              placeholder="لینک ویدیو (اختیاری)"
              value={newVideoUrl}
              onChange={(e) => setNewVideoUrl(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-left"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-700">
              روزهای هدف هفته ({newScheduledDays.length.toLocaleString("fa-IR")} روز):
            </span>
            {IRAN_DAYS.map((day) => {
              const active = newScheduledDays.includes(day.index);
              return (
                <button
                  key={day.index}
                  type="button"
                  onClick={() => toggleDaySelection(day.index)}
                  className={`h-7 w-7 rounded-lg text-[11px] font-black border transition ${
                    active
                      ? "bg-slate-900 text-amber-300 border-slate-900"
                      : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  {day.short}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="نکته ایمنی و نحوه صحیح اجرا (اختیاری)"
              value={newInstructions}
              onChange={(e) => setNewInstructions(e.target.value)}
              className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={busyId === "create_drill"}
              className="rounded-lg bg-[#262B30] hover:bg-[#E12626] text-white px-4 py-1.5 text-xs font-black transition disabled:opacity-50"
            >
              {busyId === "create_drill"
                ? "در حال ثبت..."
                : `ساخت و افزودن به کد ${activeClassCode || "انتخابی"}`}
            </button>
          </div>
        </form>
      )}

      {msg && (
        <div
          className={`rounded-xl px-3 py-2 text-xs font-bold border ${
            msg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-700"
          }`}
        >
          {msg.text}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-5 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بارگذاری...</span>
        </div>
      ) : (
        <>
          {/* ۱. تمرینات فعال کلاس انتخاب‌شده (با قابلیت حذف تکی از کلاس) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-black text-slate-800">
                تمرینات فعال کد {activeClassCode || "—"} (
                {activeClassDrillRows.length.toLocaleString("fa-IR")} تمرین • جمع{" "}
                {activeClassTotalXp.toLocaleString("fa-IR")} XP)
              </span>
              <button
                type="button"
                onClick={() => setShowBank((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1 text-[11px] font-black text-amber-900 transition"
              >
                <Plus className="h-3 w-3" />
                <span>
                  {showBank
                    ? "بستن بانک تمرینات"
                    : `افزودن از بانک (${bankDrills.length.toLocaleString("fa-IR")})`}
                </span>
              </button>
            </div>

            {activeClassDrillRows.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-3 text-xs text-slate-500">
                تمرینی برای این کلاس فعال نیست. از «تمرین جدید» یا «افزودن از بانک» اضافه کنید.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {activeClassDrillRows.map(({ asg, drill }) => (
                  <div
                    key={asg.id}
                    className="rounded-xl bg-slate-900 text-white p-3 flex flex-col justify-between gap-2 border border-slate-800"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-black truncate">
                          {drill.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-slate-300">
                          <span className="rounded bg-white/10 px-1.5 py-0.5">
                            {CATEGORY_LABELS[drill.category || "general"] ||
                              "عمومی"}
                          </span>
                          {drill.target_prescription && (
                            <span className="rounded bg-amber-400/15 text-amber-200 px-1.5 py-0.5">
                              {drill.target_prescription}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === `unassign-${drill.id}`}
                        onClick={() => void unassignDrillFromClass(drill)}
                        title={`حذف از کد ${activeClassCode}`}
                        className="rounded-lg bg-white/10 hover:bg-rose-600 p-1.5 text-slate-200 hover:text-white transition shrink-0 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-300 pt-1.5 border-t border-white/10">
                      <span className="font-bold text-amber-300">
                        +{drill.xp_reward} XP
                      </span>
                      <span>
                        {(drill.target_days_per_week || 3).toLocaleString("fa-IR")}{" "}
                        روز در هفته
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ۲. بانک تمرینات برای افزودن یا حذف نرم */}
          {showBank && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
              <div className="text-xs font-black text-slate-700">
                بانک تمرینات قابل افزودن به کد {activeClassCode}
              </div>
              {bankDrills.length === 0 ? (
                <div className="text-xs text-slate-500 py-2">
                  همه تمرینات موجود هم‌اکنون برای این کلاس فعال هستند.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {bankDrills.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl bg-white border border-slate-200 p-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-black text-slate-900 truncate">
                          {d.title}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          +{d.xp_reward} XP •{" "}
                          {(d.target_days_per_week || 3).toLocaleString("fa-IR")}{" "}
                          روز/هفته
                          {d.difficulty_level
                            ? ` • سطح ${d.difficulty_level.toLocaleString("fa-IR")}`
                            : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={
                            busyId === `assign-${d.id}` || !resolvedClassId
                          }
                          onClick={() => void assignDrill(d)}
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
                        >
                          افزودن
                        </button>
                        {!d.is_template && (
                          <button
                            type="button"
                            disabled={busyId === `delete-${d.id}`}
                            onClick={() => void deleteDrillFromBank(d)}
                            title="حذف نرم از کل سیستم"
                            className="rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 p-1.5 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ۳. گزارش نموداری پایبندی تمرینات خانگی اعضای کلاس */}
          {showComplianceChart && currentCompliance && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 font-black text-slate-900">
                  <BarChart3 className="h-4 w-4 text-rose-800" />
                  <span>
                    نمودار پایبندی هفته جاری — کد {currentCompliance.class_code}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-600">
                  <span className="rounded-lg bg-white border border-slate-200 px-2 py-0.5">
                    مشارکت:{" "}
                    {currentCompliance.active_participants.toLocaleString("fa-IR")}{" "}
                    از {currentCompliance.active_athletes.toLocaleString("fa-IR")} نفر
                  </span>
                  <span className="rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 px-2 py-0.5 font-black">
                    میانگین کلاس:{" "}
                    {currentCompliance.avg_pct.toLocaleString("fa-IR")}٪
                  </span>
                </div>
              </div>

              {currentCompliance.athletes.length === 0 ? (
                <div className="text-xs text-slate-500 py-2">
                  ورزشکار فعالی برای این کلاس ثبت نشده است.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-56 overflow-y-auto pl-1">
                  {currentCompliance.athletes.map((ath) => {
                    const barColor =
                      ath.pct >= 80
                        ? "bg-emerald-500"
                        : ath.pct >= 40
                        ? "bg-amber-400"
                        : ath.pct > 0
                        ? "bg-rose-500"
                        : "bg-slate-300";

                    return (
                      <div
                        key={ath.athlete_id}
                        className="rounded-lg bg-white border border-slate-200 px-2.5 py-2 space-y-1 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-slate-800 truncate">
                            {ath.full_name}
                          </span>
                          <span className="font-bold text-slate-600 shrink-0">
                            {ath.logged_days.toLocaleString("fa-IR")}/
                            {ath.target_days.toLocaleString("fa-IR")} روز (
                            {ath.pct.toLocaleString("fa-IR")}٪)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                            style={{ width: `${Math.max(ath.pct > 0 ? 6 : 0, ath.pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ۴. ارسال‌های در انتظار تأیید مربی (تکی و گروهی) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-black text-slate-700">
                  ارسال‌های در انتظار بررسی (
                  {visibleSubmissions.length.toLocaleString("fa-IR")})
                </span>
                {activeClassCode && (
                  <button
                    type="button"
                    onClick={() => setFilterPendingByClass((v) => !v)}
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-bold border transition ${
                      filterPendingByClass
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {filterPendingByClass
                      ? `فقط کد ${activeClassCode} ✓`
                      : `فیلتر کد ${activeClassCode}`}
                  </button>
                )}
              </div>

              {visibleSubmissions.length > 1 && (
                <button
                  type="button"
                  disabled={busyId === "bulk_review"}
                  onClick={() => void handleBulkApprove()}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-black transition disabled:opacity-50"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>تأیید همه ({visibleSubmissions.length.toLocaleString("fa-IR")})</span>
                </button>
              )}
            </div>

            {visibleSubmissions.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 px-3 py-3 text-xs text-slate-500 text-center">
                ارسال در انتظار بررسی وجود ندارد.
              </div>
            ) : (
              visibleSubmissions.map((sub) => {
                const name =
                  sub.athlete_name ||
                  athleteNames[sub.athlete_id] ||
                  `${sub.athlete_id.slice(0, 8)}…`;
                const drillLabel =
                  drillById.get(sub.drill_id)?.title || "تمرین خانه";
                const completedLabel = formatTehranDate(sub.completed_at);
                return (
                  <div
                    key={sub.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-black text-[#262B30]">{name}</span>
                        <span className="text-slate-600">— {drillLabel}</span>
                        {(sub.class_codes ?? []).length > 0 && (
                          <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                            کد {(sub.class_codes ?? []).join("، ")}
                          </span>
                        )}
                        {completedLabel && (
                          <span className="text-[10px] text-slate-400">
                            ({completedLabel})
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                        <span className="text-slate-600">
                          تیک هفته:{" "}
                          {(sub.logged_days_this_week ?? 0).toLocaleString("fa-IR")}{" "}
                          از{" "}
                          {(sub.target_days_per_week ?? 3).toLocaleString("fa-IR")}{" "}
                          روز
                        </span>
                        {(sub.parent_verified_days ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-emerald-700">
                            <ShieldCheck className="h-3 w-3" />
                            تأیید والد:{" "}
                            {(sub.parent_verified_days ?? 0).toLocaleString("fa-IR")}{" "}
                            روز
                          </span>
                        )}
                      </div>

                      {sub.athlete_note && (
                        <div className="text-[11px] text-slate-500 truncate">
                          {sub.athlete_note}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === sub.id}
                        onClick={() =>
                          void reviewSubmission(sub.id, "approved_by_coach")
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 font-bold disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>تأیید</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === sub.id}
                        onClick={() => void reviewSubmission(sub.id, "assigned")}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 px-2.5 py-1 font-bold disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>برگشت</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
