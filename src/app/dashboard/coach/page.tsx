"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  ArrowRight,
  CalendarCheck,
  ClipboardList,
  Activity,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  UserCheck,
  Clock,
  UserX,
  HeartPulse,
  Sparkles,
  CalendarDays,
} from "lucide-react";

type ClassRow = {
  id: string;
  class_code: string;
  title: string;
};

type AthleteRow = {
  id: string;
  full_name: string;
};

type CurriculumItem = {
  id: string;
  level_id: number;
  category: string;
  title: string;
};

type FitnessTest = {
  id: string;
  title: string;
  unit: string;
  better_direction: "higher" | "lower";
};

interface OfficialSessionSchedule {
  session_date_jalali: string;
  topic_hint: string | null;
}

const BEHAVIOR_TAGS = [
  { type: "positive", label: "کار تیمی عالی" },
  { type: "positive", label: "تمرکز و نظم بالا" },
  { type: "positive", label: "تلاش و انگیزه فوق‌العاده" },
  { type: "attention", label: "نیاز به تمرکز بیشتر" },
  { type: "attention", label: "نیاز به تمرین خانگی بیشتر" },
  { type: "health_readiness", label: "رعایت تغذیه و آب کافی" },
  { type: "health_readiness", label: "خستگی عضلانی / نیاز به استراحت" },
] as const;

export default function CoachPanelPage() {
  const [activeTab, setActiveTab] = useState<"session" | "assessment" | "fitness">("session");
  const [coachId, setCoachId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // داده‌های پایه
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [athletes, setAthletes] = useState<AthleteRow[]>([]);
  const [loadingAthletes, setLoadingAthletes] = useState<boolean>(false);
  const [curriculumItems, setCurriculumItems] = useState<CurriculumItem[]>([]);
  const [fitnessTests, setFitnessTests] = useState<FitnessTest[]>([]);

  // --- استیت‌های تب ۱: جلسه و حضورغیاب ---
  const [sessionNumber, setSessionNumber] = useState<number>(1);
  const [sessionLevelFilter, setSessionLevelFilter] = useState<number>(1);
  const [selectedCurriculumIds, setSelectedCurriculumIds] = useState<string[]>([]);
  const [coachNote, setCoachNote] = useState<string>("");
  const [attendanceMap, setAttendanceMap] = useState<Record<string, "present" | "late" | "absent">>({});
  const [savingSession, setSavingSession] = useState(false);

  // تقویم رسمی جلسه از پنل مدیر (فقط نمایشی)
  const [officialSchedule, setOfficialSchedule] = useState<OfficialSessionSchedule | null>(null);
  const [scheduleLoading, setScheduleLoading] = useState<boolean>(false);

  // --- استیت‌های تب ۲: ارزیابی فنی ۱ تا ۴ ---
  const [evalPeriod, setEvalPeriod] = useState<"baseline" | "midterm" | "final">("midterm");
  const [evalAthleteId, setEvalAthleteId] = useState<string>("");
  const [evalLevelId, setEvalLevelId] = useState<number>(1);
  const [scoresMap, setScoresMap] = useState<Record<string, number>>({});
  const [savingEval, setSavingEval] = useState(false);

  // --- استیت‌های تب ۳: تست جسمانی و رفتاری ---
  const [fitAthleteId, setFitAthleteId] = useState<string>("");
  const [selectedTestId, setSelectedTestId] = useState<string>("");
  const [fitPeriod, setFitPeriod] = useState<"baseline" | "midterm" | "final">("midterm");
  const [fitValue, setFitValue] = useState<string>("");
  const [savingFit, setSavingFit] = useState(false);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? null,
    [classes, selectedClassId]
  );
  const selectedClassCode = selectedClass?.class_code ?? "";

  function showToast(type: "success" | "error", text: string) {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 5000);
  }

  function handleClassChange(nextClassId: string) {
    setSelectedClassId(nextClassId);
    setAthletes([]);
    setAttendanceMap({});
    setScoresMap({});
    setSelectedCurriculumIds([]);
    setCoachNote("");
    setOfficialSchedule(null);
  }

  // بارگذاری اولیه اطلاعات
  useEffect(() => {
    const rawUser = localStorage.getItem("kasra_user");
    if (rawUser) {
      try {
        const parsed = JSON.parse(rawUser);
        if (parsed?.id) setCoachId(parsed.id);
      } catch {}
    }

    async function loadInitial() {
      const [clsRes, curRes, fitRes] = await Promise.all([
        supabase.from("classes").select("id, class_code, title").order("class_code"),
        supabase
          .from("curriculum_items")
          .select("id, level_id, category, title")
          .eq("is_active", true)
          .order("level_id"),
        supabase
          .from("fitness_test_definitions")
          .select("id, title, unit, better_direction")
          .eq("is_active", true),
      ]);

      if (clsRes.data && clsRes.data.length > 0) {
        setClasses(clsRes.data);
        setSelectedClassId(clsRes.data[0].id);
      }
      if (curRes.data) setCurriculumItems(curRes.data);
      if (fitRes.data && fitRes.data.length > 0) {
        setFitnessTests(fitRes.data);
        setSelectedTestId(fitRes.data[0].id);
      }
    }

    loadInitial();
  }, []);

  // بارگذاری بازیکنان کلاس انتخاب‌شده (بدون ماندن اسامی کلاس قبلی)
  useEffect(() => {
    if (!selectedClassId) return;

    let cancelled = false;

    async function loadClassAthletes() {
      setLoadingAthletes(true);
      setAthletes([]);

      const { data } = await supabase
        .from("enrollments")
        .select("athlete_id, profiles:athlete_id (id, full_name)")
        .eq("class_id", selectedClassId);

      if (cancelled) return;

      if (data) {
        const uniqueMap = new Map<string, AthleteRow>();
        for (const row of data as any[]) {
          const profile = row?.profiles;
          if (profile?.id) {
            uniqueMap.set(profile.id, {
              id: profile.id,
              full_name: profile.full_name || "ورزشکار",
            });
          }
        }
        const list = Array.from(uniqueMap.values());
        setAthletes(list);
        if (list.length > 0) {
          setEvalAthleteId(list[0].id);
          setFitAthleteId(list[0].id);
        } else {
          setEvalAthleteId("");
          setFitAthleteId("");
        }
      }

      setLoadingAthletes(false);
    }

    void loadClassAthletes();

    return () => {
      cancelled = true;
    };
  }, [selectedClassId]);

  // بارگذاری وضعیت حضور و غیاب و یادداشت جلسه برای (class_id, session_number)
  useEffect(() => {
    if (!selectedClassId || !sessionNumber) return;

    let cancelled = false;

    async function loadSessionAndAttendance() {
      setAttendanceMap({});

      const [attRes, logRes] = await Promise.all([
        supabase
          .from("attendance")
          .select("athlete_id, status")
          .eq("class_id", selectedClassId)
          .eq("session_number", sessionNumber),
        supabase
          .from("session_logs")
          .select("coach_note")
          .eq("class_id", selectedClassId)
          .eq("session_number", sessionNumber)
          .maybeSingle(),
      ]);

      if (cancelled) return;

      const nextMap: Record<string, "present" | "late" | "absent"> = {};
      for (const row of attRes.data || []) {
        if (row.athlete_id && (row.status === "present" || row.status === "late" || row.status === "absent")) {
          nextMap[row.athlete_id] = row.status;
        }
      }
      setAttendanceMap(nextMap);
      setCoachNote(logRes.data?.coach_note || "");
    }

    void loadSessionAndAttendance();

    return () => {
      cancelled = true;
    };
  }, [selectedClassId, sessionNumber]);

  // خواندن تاریخ رسمی از Route Handler (بدون وابستگی به auth.uid و فقط نمایشی)
  useEffect(() => {
    if (!selectedClassCode || !sessionNumber) {
      setOfficialSchedule(null);
      return;
    }

    let cancelled = false;

    const loadOfficialSchedule = async () => {
      setScheduleLoading(true);
      setOfficialSchedule(null);

      try {
        const res = await fetch(
          `/api/admin/session-schedules?class_code=${encodeURIComponent(
            String(selectedClassCode).trim()
          )}&session_number=${encodeURIComponent(String(sessionNumber))}`
        );

        if (!res.ok) throw new Error("Schedule fetch failed");
        const data = await res.json();

        if (cancelled) return;

        if (data?.schedule?.session_date_jalali) {
          setOfficialSchedule({
            session_date_jalali: data.schedule.session_date_jalali,
            topic_hint: data.schedule.topic_hint ?? null,
          });
        } else {
          setOfficialSchedule(null);
        }
      } catch {
        if (!cancelled) {
          setOfficialSchedule(null);
        }
      } finally {
        if (!cancelled) {
          setScheduleLoading(false);
        }
      }
    };

    void loadOfficialSchedule();

    return () => {
      cancelled = true;
    };
  }, [selectedClassCode, sessionNumber]);

  // تغییر تیک سرفصل‌های جلسه
  function toggleCurriculumItem(id: string) {
    setSelectedCurriculumIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  // ذخیره محتوای جلسه تمرینی از طریق Route Handler امن
  async function handleSaveSessionLog() {
    if (!selectedClassId) return;
    if (!coachId) {
      return showToast("error", "شناسه مربی یافت نشد. لطفاً یک‌بار خارج شده و دوباره وارد شوید.");
    }

    setSavingSession(true);
    try {
      const res = await fetch("/api/coach/session-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "session_log",
          actorProfileId: coachId,
          class_id: selectedClassId,
          session_number: sessionNumber,
          coach_note: coachNote.trim() || null,
          curriculum_item_ids: selectedCurriculumIds,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `خطا در ثبت اطلاعات جلسه (کد ${res.status})`);
      }

      showToast("success", `محتوای جلسه ${sessionNumber} با موفقیت ذخیره شد.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطا در ثبت اطلاعات جلسه.";
      showToast("error", msg);
    } finally {
      setSavingSession(false);
    }
  }

  // ثبت سریع حضور و غیاب یک بازیکن از طریق Route Handler امن
  async function handleAttendance(athleteId: string, status: "present" | "late" | "absent") {
    if (!selectedClassId) return;
    if (!coachId) {
      return showToast("error", "شناسه مربی یافت نشد. لطفاً دوباره وارد شوید.");
    }

    const previousStatus = attendanceMap[athleteId];
    setAttendanceMap((prev) => ({ ...prev, [athleteId]: status }));

    try {
      const res = await fetch("/api/coach/session-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "attendance",
          actorProfileId: coachId,
          class_id: selectedClassId,
          athlete_id: athleteId,
          session_number: sessionNumber,
          status,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `خطا در ثبت حضور و غیاب (کد ${res.status})`);
      }
    } catch (err: unknown) {
      setAttendanceMap((prev) => {
        const next = { ...prev };
        if (previousStatus) next[athleteId] = previousStatus;
        else delete next[athleteId];
        return next;
      });
      const msg = err instanceof Error ? err.message : "خطا در ثبت حضور و غیاب.";
      showToast("error", msg);
    }
  }

  // ذخیره ارزیابی فنی بازیکن از طریق Route Handler امن
  async function handleSaveAssessment() {
    if (!evalAthleteId || !selectedClassId) return;
    if (!coachId) {
      return showToast("error", "شناسه مربی یافت نشد. لطفاً دوباره وارد شوید.");
    }

    const entries = Object.entries(scoresMap);
    if (entries.length === 0) {
      return showToast("error", "حداقل برای یک سرفصل نمره انتخاب کنید.");
    }

    setSavingEval(true);
    try {
      const res = await fetch("/api/coach/session-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assessment",
          actorProfileId: coachId,
          athlete_id: evalAthleteId,
          class_id: selectedClassId,
          eval_period: evalPeriod,
          scores: entries.map(([curriculum_item_id, mastery_score]) => ({
            curriculum_item_id,
            mastery_score,
          })),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `خطا در ذخیره ارزیابی فنی (کد ${res.status})`);
      }

      showToast("success", "ارزیابی فنی بازیکن با موفقیت ثبت شد.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطا در ذخیره ارزیابی فنی.";
      showToast("error", msg);
    } finally {
      setSavingEval(false);
    }
  }

  // ثبت رکورد آمادگی جسمانی از طریق Route Handler امن
  async function handleSaveFitness(e: React.FormEvent) {
    e.preventDefault();
    if (!fitAthleteId || !selectedTestId || !fitValue) return;
    if (!coachId) {
      return showToast("error", "شناسه مربی یافت نشد. لطفاً دوباره وارد شوید.");
    }

    setSavingFit(true);
    try {
      const res = await fetch("/api/coach/session-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fitness",
          actorProfileId: coachId,
          athlete_id: fitAthleteId,
          class_id: selectedClassId || null,
          test_id: selectedTestId,
          eval_period: fitPeriod,
          result_value: Number(fitValue),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `خطا در ثبت رکورد جسمانی (کد ${res.status})`);
      }

      setFitValue("");
      showToast("success", "رکورد جدید با موفقیت در پرونده ورزشکار ثبت شد.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطا در ثبت رکورد آمادگی جسمانی.";
      showToast("error", msg);
    } finally {
      setSavingFit(false);
    }
  }

  // ثبت تک‌کلیکی تگ رفتاری و سلامت از طریق Route Handler امن
  async function handleQuickBehavior(
    logType: "positive" | "attention" | "health_readiness",
    tag: string
  ) {
    if (!fitAthleteId) return;
    if (!coachId) {
      return showToast("error", "شناسه مربی یافت نشد. لطفاً دوباره وارد شوید.");
    }

    try {
      const res = await fetch("/api/coach/session-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "behavior",
          actorProfileId: coachId,
          athlete_id: fitAthleteId,
          class_id: selectedClassId || null,
          log_type: logType,
          tag,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `خطا در ثبت گزارش رفتاری (کد ${res.status})`);
      }

      showToast("success", `تگ «${tag}» در پرونده بازیکن ثبت شد.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطا در ثبت گزارش رفتاری.";
      showToast("error", msg);
    }
  }

  const sessionLevelItems = curriculumItems.filter((i) => i.level_id === sessionLevelFilter);
  const evalLevelItems = curriculumItems.filter((i) => i.level_id === evalLevelId);

  return (
    <main className="min-h-screen bg-slate-50 pb-20">
      {/* هدر */}
      <header className="bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 text-white px-4 py-5 shadow-md">
        <div className="mx-auto max-w-4xl flex items-center justify-between">
          <div>
            <h1 className="text-lg sm:text-xl font-black">پنل هوشمند مربی سالن</h1>
            <p className="text-xs text-slate-300 mt-0.5">
              ثبت سریع محتوای جلسه، حضورغیاب، ارزیابی فنی و رکوردهای جسمانی
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold transition"
          >
            <ArrowRight className="h-4 w-4" />
            <span>داشبورد</span>
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 mt-5 space-y-4">
        {/* انتخاب کلاس فعال */}
        <div className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs font-extrabold text-slate-700">کلاس فعال در سالن:</span>
          <select
            value={selectedClassId}
            onChange={(e) => handleClassChange(e.target.value)}
            className="flex-1 sm:max-w-sm rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-rose-800"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                کد {c.class_code} — {c.title}
              </option>
            ))}
          </select>
        </div>

        {/* پیام وضعیت */}
        {message && (
          <div
            className={`flex items-center gap-2 rounded-2xl p-3.5 text-xs font-bold border ${
              message.type === "success"
                ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                : "bg-rose-50 text-rose-900 border-rose-200"
            }`}
          >
            {message.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        {/* تب‌های اصلی */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1.5 shadow-sm border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab("session")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              activeTab === "session" ? "bg-rose-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <CalendarCheck className="h-4 w-4" />
            <span>جلسه و حضور</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("assessment")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              activeTab === "assessment" ? "bg-rose-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            <span>ارزیابی فنی</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("fitness")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              activeTab === "fitness" ? "bg-rose-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Activity className="h-4 w-4" />
            <span>جسمانی و رفتار</span>
          </button>
        </div>

        {/* ================= تب ۱: جلسه تمرینی و حضورغیاب ================= */}
        {activeTab === "session" && (
          <div className="space-y-4">
            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                  <BookOpen className="h-4 w-4 text-rose-800" />
                  محتوای آموزشی جلسه
                </h2>
                <div className="flex items-center gap-2">
                  <select
                    value={sessionNumber}
                    onChange={(e) => setSessionNumber(Number(e.target.value))}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold bg-slate-50"
                  >
                    {Array.from({ length: 24 }, (_, idx) => idx + 1).map((num) => (
                      <option key={num} value={num}>
                        جلسه {num}
                      </option>
                    ))}
                  </select>
                  <select
                    value={sessionLevelFilter}
                    onChange={(e) => setSessionLevelFilter(Number(e.target.value))}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold bg-slate-50"
                  >
                    <option value={1}>سطح ۱</option>
                    <option value={2}>سطح ۲</option>
                    <option value={3}>سطح ۳</option>
                    <option value={4}>سطح ۴</option>
                  </select>
                </div>
              </div>

              {/* تاریخ رسمی جلسه از تقویم مدیر (فقط نمایشی) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4 text-rose-800" />
                    تاریخ رسمی کلاس {selectedClassCode || "—"} — جلسه {sessionNumber}
                  </span>
                  {scheduleLoading ? (
                    <span className="text-[11px] text-slate-500">در حال بررسی...</span>
                  ) : officialSchedule ? (
                    <span className="rounded-lg bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                      {officialSchedule.session_date_jalali}
                    </span>
                  ) : (
                    <span className="rounded-lg bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      در تقویم مدیر ثبت نشده
                    </span>
                  )}
                </div>

                {officialSchedule?.topic_hint && (
                  <p className="text-[11px] text-slate-600">
                    موضوع پیشنهادی تقویم: <strong>{officialSchedule.topic_hint}</strong>
                  </p>
                )}
              </div>

              {sessionLevelItems.length === 0 ? (
                <p className="text-xs text-slate-400 py-3">
                  برای این سطح هنوز سرفصلی ثبت نشده است (از صفحه تنظیمات متد اضافه کنید).
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {sessionLevelItems.map((item) => {
                    const active = selectedCurriculumIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleCurriculumItem(item.id)}
                        className={`rounded-xl px-3 py-2 text-xs font-bold border transition ${
                          active
                            ? "bg-slate-900 text-amber-300 border-slate-900"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:border-rose-300"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {item.title}
                      </button>
                    );
                  })}
                </div>
              )}

              <input
                type="text"
                placeholder="یادداشت کوتاه مربی درباره جلسه امروز (اختیاری)..."
                value={coachNote}
                onChange={(e) => setCoachNote(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-rose-800"
              />

              <button
                type="button"
                disabled={savingSession}
                onClick={handleSaveSessionLog}
                className="rounded-xl bg-rose-900 hover:bg-rose-800 px-5 py-2.5 text-xs font-bold text-white transition disabled:opacity-60"
              >
                {savingSession ? "در حال ذخیره..." : `ذخیره محتوای جلسه ${sessionNumber}`}
              </button>
            </section>

            {/* لیست حضور و غیاب */}
            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
              <h2 className="text-sm font-black text-slate-900">
                حضور و غیاب سریع (کلاس {selectedClassCode || "—"} • جلسه {sessionNumber})
              </h2>
              {loadingAthletes ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  در حال بارگذاری لیست بازیکنان...
                </p>
              ) : athletes.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  بازیکنی در این کلاس ثبت‌نام نشده است.
                </p>
              ) : (
                <div className="space-y-2">
                  {athletes.map((ath) => {
                    const st = attendanceMap[ath.id];
                    return (
                      <div
                        key={`${selectedClassId}-${ath.id}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5"
                      >
                        <span className="text-sm font-bold text-slate-800">{ath.full_name}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleAttendance(ath.id, "present")}
                            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                              st === "present"
                                ? "bg-emerald-600 text-white shadow-sm"
                                : "bg-white border border-slate-200 text-slate-600"
                            }`}
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>حاضر</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAttendance(ath.id, "late")}
                            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                              st === "late"
                                ? "bg-amber-500 text-white shadow-sm"
                                : "bg-white border border-slate-200 text-slate-600"
                            }`}
                          >
                            <Clock className="h-3.5 w-3.5" />
                            <span>تأخیر</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAttendance(ath.id, "absent")}
                            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                              st === "absent"
                                ? "bg-rose-600 text-white shadow-sm"
                                : "bg-white border border-slate-200 text-slate-600"
                            }`}
                          >
                            <UserX className="h-3.5 w-3.5" />
                            <span>غایب</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================= تب ۲: ارزیابی فنی سرفصل‌محور ================= */}
        {activeTab === "assessment" && (
          <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={evalAthleteId}
                onChange={(e) => {
                  setEvalAthleteId(e.target.value);
                  setScoresMap({});
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
              >
                {athletes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name}
                  </option>
                ))}
              </select>
              <select
                value={evalPeriod}
                onChange={(e) => setEvalPeriod(e.target.value as any)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
              >
                <option value="baseline">ارزیابی ابتدای ترم</option>
                <option value="midterm">ارزیابی طول ترم</option>
                <option value="final">ارزیابی پایان ترم</option>
              </select>
              <select
                value={evalLevelId}
                onChange={(e) => setEvalLevelId(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
              >
                <option value={1}>سرفصل‌های سطح ۱</option>
                <option value={2}>سرفصل‌های سطح ۲</option>
                <option value={3}>سرفصل‌های سطح ۳</option>
                <option value={4}>سرفصل‌های سطح ۴</option>
              </select>
            </div>

            <div className="rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-600 flex flex-wrap gap-3">
              <span><b>۱:</b> نیاز به آموزش</span>
              <span><b>۲:</b> در حال یادگیری</span>
              <span><b>۳:</b> اجرای استاندارد</span>
              <span><b>۴:</b> تسلط در بازی</span>
            </div>

            {evalLevelItems.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                سرفصلی برای این سطح تعریف نشده است.
              </p>
            ) : (
              <div className="space-y-2.5">
                {evalLevelItems.map((item) => {
                  const val = scoresMap[item.id] || 0;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/60 p-3"
                    >
                      <span className="text-xs font-extrabold text-slate-800">{item.title}</span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setScoresMap((prev) => ({ ...prev, [item.id]: num }))}
                            className={`rounded-lg px-3 py-1.5 text-xs font-black transition ${
                              val === num
                                ? "bg-rose-900 text-white shadow-sm"
                                : "bg-white border border-slate-200 text-slate-600 hover:border-rose-300"
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              disabled={savingEval || !evalAthleteId}
              onClick={handleSaveAssessment}
              className="w-full sm:w-auto rounded-xl bg-slate-900 hover:bg-slate-800 px-6 py-2.5 text-xs font-bold text-white transition disabled:opacity-60"
            >
              {savingEval ? "در حال ذخیره..." : "ثبت نهایی ارزیابی فنی"}
            </button>
          </section>
        )}

        {/* ================= تب ۳: تست آمادگی جسمانی و تگ رفتاری ================= */}
        {activeTab === "fitness" && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200 flex items-center justify-between gap-3">
              <span className="text-xs font-extrabold text-slate-700">ورزشکار:</span>
              <select
                value={fitAthleteId}
                onChange={(e) => setFitAthleteId(e.target.value)}
                className="flex-1 sm:max-w-sm rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
              >
                {athletes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name}
                  </option>
                ))}
              </select>
            </div>

            <form
              onSubmit={handleSaveFitness}
              className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3"
            >
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-rose-800" />
                ثبت رکورد آزمون آمادگی جسمانی
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={selectedTestId}
                  onChange={(e) => setSelectedTestId(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold bg-white"
                >
                  {fitnessTests.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.unit})
                    </option>
                  ))}
                </select>
                <select
                  value={fitPeriod}
                  onChange={(e) => setFitPeriod(e.target.value as any)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold bg-white"
                >
                  <option value="baseline">ابتدای ترم</option>
                  <option value="midterm">طول ترم</option>
                  <option value="final">پایان ترم</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="عدد رکورد (مثلاً 4.25)"
                  value={fitValue}
                  onChange={(e) => setFitValue(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-rose-800"
                />
              </div>
              <button
                type="submit"
                disabled={savingFit || !fitAthleteId}
                className="rounded-xl bg-rose-900 hover:bg-rose-800 px-5 py-2.5 text-xs font-bold text-white transition disabled:opacity-60"
              >
                {savingFit ? "در حال ثبت..." : "ثبت رکورد جسمانی"}
              </button>
            </form>

            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <HeartPulse className="h-4 w-4 text-emerald-600" />
                ثبت سریع وضعیت رفتاری، انضباطی و سلامت (تک‌کلیکی)
              </h2>
              <div className="flex flex-wrap gap-2">
                {BEHAVIOR_TAGS.map((b) => (
                  <button
                    key={b.label}
                    type="button"
                    disabled={!fitAthleteId}
                    onClick={() => handleQuickBehavior(b.type, b.label)}
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold border transition ${
                      b.type === "positive"
                        ? "bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100"
                        : b.type === "attention"
                        ? "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100"
                        : "bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{b.label}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
