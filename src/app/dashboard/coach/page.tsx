"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  FileText,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Loader2,
  Check,
} from "lucide-react";

type ClassRow = {
  id: string;
  class_code: string;
  title: string;
  level_id: number | null;
  term_title?: string | null;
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

type RawClassQueryRow = {
  id: string;
  class_code: string;
  title: string;
  level_id: number | null;
  terms?: { title?: string | null } | { title?: string | null }[] | null;
};

type RawEnrollmentRow = {
  athlete_id: string;
  profiles?:
    | { id?: string; full_name?: string | null; is_active?: boolean | null }
    | { id?: string; full_name?: string | null; is_active?: boolean | null }[]
    | null;
};

interface OfficialSessionSchedule {
  session_date_jalali: string;
  topic_hint: string | null;
}

interface ManagerSessionPlan {
  id: string;
  term_code: string;
  level_number: number;
  session_number: number;
  title: string;
  skill_codes: string[];
  warmup_plan: string | null;
  main_drills: string | null;
  game_application: string | null;
  homework: string | null;
  coach_notes: string | null;
}

type AttendanceStatus = "present" | "late" | "absent";
type EvalPeriod = "baseline" | "midterm" | "final";

const BEHAVIOR_TAGS = [
  { type: "positive", label: "کار تیمی عالی" },
  { type: "positive", label: "تمرکز و نظم بالا" },
  { type: "positive", label: "تلاش و انگیزه فوق‌العاده" },
  { type: "attention", label: "نیاز به تمرکز بیشتر" },
  { type: "attention", label: "نیاز به تمرین خانگی بیشتر" },
  { type: "health_readiness", label: "رعایت تغذیه و آب کافی" },
  { type: "health_readiness", label: "خستگی عضلانی / نیاز به استراحت" },
] as const;

const SCORE_LEVELS = [
  { value: 1, short: "نیاز به آموزش" },
  { value: 2, short: "در حال یادگیری" },
  { value: 3, short: "استاندارد" },
  { value: 4, short: "تسلط در بازی" },
] as const;

function toEnglishDigits(str: string): string {
  return str
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .trim();
}

export default function CoachPanelPage() {
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [activeTab, setActiveTab] = useState<"attendance" | "session" | "eval">("attendance");
  const [evalSubTab, setEvalSubTab] = useState<"technical" | "fitness" | "behavior">("technical");
  const [coachId, setCoachId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // داده‌های پایه
  const [loadingClasses, setLoadingClasses] = useState<boolean>(true);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [athletes, setAthletes] = useState<AthleteRow[]>([]);
  const [loadingAthletes, setLoadingAthletes] = useState<boolean>(false);
  const [curriculumItems, setCurriculumItems] = useState<CurriculumItem[]>([]);
  const [fitnessTests, setFitnessTests] = useState<FitnessTest[]>([]);

  // استیت‌های جلسه و حضورغیاب
  const [sessionNumber, setSessionNumber] = useState<number>(1);
  const [sessionLevelFilter, setSessionLevelFilter] = useState<number>(1);
  const [selectedCurriculumIds, setSelectedCurriculumIds] = useState<string[]>([]);
  const [coachNote, setCoachNote] = useState<string>("");
  const [attendanceMap, setAttendanceMap] = useState<Record<string, AttendanceStatus>>({});
  const [attendanceLoading, setAttendanceLoading] = useState<boolean>(false);
  const [savingAttendanceMap, setSavingAttendanceMap] = useState<Record<string, boolean>>({});
  const [bulkSavingAttendance, setBulkSavingAttendance] = useState<boolean>(false);
  const [showOnlyUnmarked, setShowOnlyUnmarked] = useState<boolean>(false);
  const [savingSession, setSavingSession] = useState<boolean>(false);

  // تقویم رسمی جلسه از پنل مدیر + طرح‌درس ۲۴ جلسه‌ای مدیر
  const [officialSchedule, setOfficialSchedule] = useState<OfficialSessionSchedule | null>(null);
  const [scheduleLoading, setScheduleLoading] = useState<boolean>(false);
  const [managerPlan, setManagerPlan] = useState<ManagerSessionPlan | null>(null);
  const [planLoading, setPlanLoading] = useState<boolean>(false);

  // استیت‌های ارزیابی، جسمانی و رفتاری
  const [selectedAthleteId, setSelectedAthleteId] = useState<string>("");
  const [evalPeriod, setEvalPeriod] = useState<EvalPeriod>("midterm");
  const [evalLevelId, setEvalLevelId] = useState<number>(1);
  const [scoresMap, setScoresMap] = useState<Record<string, number>>({});
  const [savingEval, setSavingEval] = useState<boolean>(false);

  const [selectedTestId, setSelectedTestId] = useState<string>("");
  const [fitPeriod, setFitPeriod] = useState<EvalPeriod>("midterm");
  const [fitValue, setFitValue] = useState<string>("");
  const [savingFit, setSavingFit] = useState<boolean>(false);
  const [savingBehaviorTag, setSavingBehaviorTag] = useState<string | null>(null);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? null,
    [classes, selectedClassId]
  );
  const selectedClassCode = selectedClass?.class_code ?? "";

  const visibleAthletes = useMemo(() => {
    if (!showOnlyUnmarked) return athletes;
    return athletes.filter((a) => !attendanceMap[a.id]);
  }, [athletes, attendanceMap, showOnlyUnmarked]);

  const attendanceStats = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    for (const a of athletes) {
      const st = attendanceMap[a.id];
      if (st === "present") present += 1;
      else if (st === "late") late += 1;
      else if (st === "absent") absent += 1;
    }
    const unmarked = Math.max(0, athletes.length - (present + late + absent));
    return { present, late, absent, unmarked };
  }, [athletes, attendanceMap]);

  const selectedAthleteIndex = useMemo(
    () => athletes.findIndex((a) => a.id === selectedAthleteId),
    [athletes, selectedAthleteId]
  );

  const selectedFitnessTest = useMemo(
    () => fitnessTests.find((t) => t.id === selectedTestId) ?? null,
    [fitnessTests, selectedTestId]
  );

  function showToast(type: "success" | "error", text: string) {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setMessage({ type, text });
    toastTimerRef.current = setTimeout(() => setMessage(null), 4500);
  }

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  function applyClassLevel(cls: ClassRow | undefined) {
    if (cls?.level_id && cls.level_id >= 1 && cls.level_id <= 5) {
      setSessionLevelFilter(cls.level_id);
      setEvalLevelId(cls.level_id);
    }
  }

  function handleClassChange(nextClassId: string) {
    setSelectedClassId(nextClassId);
    setAthletes([]);
    setSelectedAthleteId("");
    setAttendanceMap({});
    setSavingAttendanceMap({});
    setShowOnlyUnmarked(false);
    setScoresMap({});
    setFitValue("");
    setSelectedCurriculumIds([]);
    setCoachNote("");
    setOfficialSchedule(null);
    setManagerPlan(null);
    setActiveTab("attendance");

    const nextCls = classes.find((c) => c.id === nextClassId);
    applyClassLevel(nextCls);
  }

  function stepAthlete(direction: -1 | 1) {
    if (athletes.length === 0) return;
    const baseIdx = selectedAthleteIndex >= 0 ? selectedAthleteIndex : 0;
    const nextIdx = (baseIdx + direction + athletes.length) % athletes.length;
    setSelectedAthleteId(athletes[nextIdx].id);
    setScoresMap({});
    setFitValue("");
  }

  // بارگذاری اولیه بر اساس نقش کاربر و خواندن پارامترهای URL (?classId=&session=)
  useEffect(() => {
    let parsedUser: { id?: string; role?: string } | null = null;
    try {
      const rawUser = localStorage.getItem("kasra_user");
      if (rawUser) {
        parsedUser = JSON.parse(rawUser);
        if (parsedUser?.id) setCoachId(parsedUser.id);
      }
    } catch {
      parsedUser = null;
    }

    let urlClassId = "";
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      urlClassId = params.get("classId") || "";
      const urlSession = Number(params.get("session"));
      if (Number.isInteger(urlSession) && urlSession >= 1 && urlSession <= 24) {
        setSessionNumber(urlSession);
      }
    }

    let cancelled = false;

    async function loadInitial() {
      setLoadingClasses(true);
      let clsQuery = supabase
        .from("classes")
        .select("id, class_code, title, level_id, terms(title)")
        .order("class_code");

      if (parsedUser?.role === "coach" && parsedUser?.id) {
        clsQuery = clsQuery.or(
          `coach_id.eq.${parsedUser.id},assistant_coach_id.eq.${parsedUser.id}`
        );
      }

      const [clsRes, curRes, fitRes] = await Promise.all([
        clsQuery,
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

      if (cancelled) return;

      if (clsRes.data && clsRes.data.length > 0) {
        const normalizedClasses: ClassRow[] = (clsRes.data as RawClassQueryRow[]).map((c) => {
          const t = Array.isArray(c.terms) ? c.terms[0] : c.terms;
          return {
            id: c.id,
            class_code: c.class_code,
            title: c.title,
            level_id: c.level_id ?? null,
            term_title: t?.title ?? null,
          };
        });
        setClasses(normalizedClasses);

        const matchedFromUrl = urlClassId
          ? normalizedClasses.find((c) => c.id === urlClassId)
          : undefined;

        if (matchedFromUrl) {
          setSelectedClassId(matchedFromUrl.id);
          applyClassLevel(matchedFromUrl);
        } else if (normalizedClasses.length === 1) {
          setSelectedClassId(normalizedClasses[0].id);
          applyClassLevel(normalizedClasses[0]);
        }
      }

      if (curRes.data) setCurriculumItems(curRes.data as CurriculumItem[]);
      if (fitRes.data && fitRes.data.length > 0) {
        const tests = fitRes.data as FitnessTest[];
        setFitnessTests(tests);
        setSelectedTestId(tests[0].id);
      }

      setLoadingClasses(false);
    }

    void loadInitial();

    return () => {
      cancelled = true;
    };
  }, []);

  // بارگذاری فقط بازیکنان فعال کلاس انتخاب‌شده
  useEffect(() => {
    if (!selectedClassId) return;

    let cancelled = false;

    async function loadClassAthletes() {
      setLoadingAthletes(true);
      setAthletes([]);

      const { data } = await supabase
        .from("enrollments")
        .select("athlete_id, profiles:athlete_id (id, full_name, is_active)")
        .eq("class_id", selectedClassId)
        .eq("enrollment_status", "active");

      if (cancelled) return;

      if (data) {
        const uniqueMap = new Map<string, AthleteRow>();
        for (const row of data as RawEnrollmentRow[]) {
          const profile = Array.isArray(row?.profiles)
            ? row.profiles[0]
            : row?.profiles;
          if (profile?.id && profile.is_active !== false) {
            uniqueMap.set(profile.id, {
              id: profile.id,
              full_name: profile.full_name || "ورزشکار",
            });
          }
        }
        const list = Array.from(uniqueMap.values()).sort((a, b) =>
          a.full_name.localeCompare(b.full_name, "fa")
        );
        setAthletes(list);
        setSelectedAthleteId(list.length > 0 ? list[0].id : "");
      }

      setLoadingAthletes(false);
    }

    void loadClassAthletes();

    return () => {
      cancelled = true;
    };
  }, [selectedClassId]);

  // بارگذاری حضوروغیاب، یادداشت و سرفصل‌های تدریس‌شده قبلی از طریق API سرور
  useEffect(() => {
    const actorId = coachId;
    if (!selectedClassId || !sessionNumber || !actorId) return;

    let cancelled = false;
    const controller = new AbortController();

    async function loadSessionAndAttendance() {
      setAttendanceLoading(true);
      setAttendanceMap({});
      setSelectedCurriculumIds([]);
      setCoachNote("");
      setShowOnlyUnmarked(false);

      try {
        const res = await fetch(
          `/api/coach/session-records?actorProfileId=${encodeURIComponent(
            actorId
          )}&class_id=${encodeURIComponent(
            selectedClassId
          )}&session_number=${encodeURIComponent(
            String(sessionNumber)
          )}&include_log=1`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data?.error || `خطا در دریافت اطلاعات جلسه (کد ${res.status})`
          );
        }

        if (cancelled || controller.signal.aborted) return;

        const nextMap: Record<string, AttendanceStatus> = {};
        const rows = Array.isArray(data?.attendance) ? data.attendance : [];
        for (const row of rows as { athlete_id?: string; status?: string }[]) {
          if (
            row.athlete_id &&
            (row.status === "present" ||
              row.status === "late" ||
              row.status === "absent")
          ) {
            nextMap[row.athlete_id] = row.status;
          }
        }
        setAttendanceMap(nextMap);

        const log = data?.session_log;
        setCoachNote(typeof log?.coach_note === "string" ? log.coach_note : "");
        setSelectedCurriculumIds(
          Array.isArray(log?.curriculum_item_ids) ? log.curriculum_item_ids : []
        );
      } catch (err: unknown) {
        if (cancelled || controller.signal.aborted) return;
        const msg =
          err instanceof Error ? err.message : "خطا در دریافت اطلاعات جلسه.";
        showToast("error", msg);
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setAttendanceLoading(false);
        }
      }
    }

    void loadSessionAndAttendance();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selectedClassId, sessionNumber, coachId]);

  // خواندن طرح‌درس مصوب مدیر از term_level_session_plans
  useEffect(() => {
    if (!selectedClassId) {
      setManagerPlan(null);
      return;
    }
    const levelToLoad = selectedClass?.level_id || sessionLevelFilter;
    if (!levelToLoad || !sessionNumber) {
      setManagerPlan(null);
      return;
    }

    let cancelled = false;

    async function loadManagerPlan() {
      setPlanLoading(true);
      const { data, error } = await supabase
        .from("term_level_session_plans")
        .select("*")
        .eq("level_number", levelToLoad)
        .eq("session_number", sessionNumber)
        .order("updated_at", { ascending: false });

      if (cancelled) return;

      if (!error && Array.isArray(data) && data.length > 0) {
        const plans = data as ManagerSessionPlan[];
        const exactTermMatch = selectedClass?.term_title
          ? plans.find((p) => p.term_code.trim() === selectedClass.term_title?.trim())
          : undefined;
        setManagerPlan(exactTermMatch || plans[0]);
      } else {
        setManagerPlan(null);
      }
      setPlanLoading(false);
    }

    void loadManagerPlan();

    return () => {
      cancelled = true;
    };
  }, [
    selectedClassId,
    selectedClass?.level_id,
    selectedClass?.term_title,
    sessionLevelFilter,
    sessionNumber,
  ]);

  // خواندن تاریخ رسمی از Route Handler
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
        if (!cancelled) setOfficialSchedule(null);
      } finally {
        if (!cancelled) setScheduleLoading(false);
      }
    };

    void loadOfficialSchedule();

    return () => {
      cancelled = true;
    };
  }, [selectedClassCode, sessionNumber]);

  function toggleCurriculumItem(id: string) {
    setSelectedCurriculumIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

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

      showToast(
        "success",
        `محتوای جلسه ${sessionNumber.toLocaleString("fa-IR")} با موفقیت ذخیره شد.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطا در ثبت اطلاعات جلسه.";
      showToast("error", msg);
    } finally {
      setSavingSession(false);
    }
  }

  async function handleAttendance(athleteId: string, status: AttendanceStatus) {
    if (!selectedClassId || savingAttendanceMap[athleteId] || bulkSavingAttendance) return;
    if (!coachId) {
      return showToast("error", "شناسه مربی یافت نشد. لطفاً دوباره وارد شوید.");
    }

    const previousStatus = attendanceMap[athleteId];
    setAttendanceMap((prev) => ({ ...prev, [athleteId]: status }));
    setSavingAttendanceMap((prev) => ({ ...prev, [athleteId]: true }));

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
    } finally {
      setSavingAttendanceMap((prev) => ({ ...prev, [athleteId]: false }));
    }
  }

  async function handleMarkUnmarkedPresent() {
    if (!selectedClassId || bulkSavingAttendance) return;
    if (!coachId) {
      return showToast("error", "شناسه مربی یافت نشد. لطفاً دوباره وارد شوید.");
    }

    const unmarkedAthletes = athletes.filter((a) => !attendanceMap[a.id]);
    if (unmarkedAthletes.length === 0) return;

    const ok = window.confirm(
      `آیا همهٔ ${unmarkedAthletes.length.toLocaleString("fa-IR")} بازیکن ثبت‌نشده در جلسه ${sessionNumber.toLocaleString("fa-IR")} به‌عنوان «حاضر» ثبت شوند؟`
    );
    if (!ok) return;

    setBulkSavingAttendance(true);
    try {
      const res = await fetch("/api/coach/session-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "attendance_bulk",
          actorProfileId: coachId,
          class_id: selectedClassId,
          session_number: sessionNumber,
          records: unmarkedAthletes.map((ath) => ({
            athlete_id: ath.id,
            status: "present",
          })),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `خطا در ثبت گروهی حضوروغیاب (کد ${res.status})`);
      }

      const savedIds: string[] = Array.isArray(data?.savedAthleteIds)
        ? data.savedAthleteIds
        : unmarkedAthletes.map((a) => a.id);

      setAttendanceMap((prev) => {
        const next = { ...prev };
        for (const id of savedIds) next[id] = "present";
        return next;
      });
      setShowOnlyUnmarked(false);
      showToast(
        "success",
        `${savedIds.length.toLocaleString("fa-IR")} بازیکن ثبت‌نشده با وضعیت «حاضر» ذخیره شدند.`
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "خطا در ثبت گروهی حضوروغیاب.";
      showToast("error", msg);
    } finally {
      setBulkSavingAttendance(false);
    }
  }

  async function handleSaveAssessment() {
    if (!selectedAthleteId || !selectedClassId) return;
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
          athlete_id: selectedAthleteId,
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

  async function handleSaveFitness(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAthleteId || !selectedTestId) return;
    if (!coachId) {
      return showToast("error", "شناسه مربی یافت نشد. لطفاً دوباره وارد شوید.");
    }

    const normalizedStr = toEnglishDigits(fitValue).replace(/[,،]/g, ".");
    const numericValue = Number(normalizedStr);
    if (!normalizedStr || !Number.isFinite(numericValue) || numericValue < 0) {
      return showToast("error", "لطفاً عدد رکورد معتبر وارد کنید (مثلاً 4.25).");
    }

    setSavingFit(true);
    try {
      const res = await fetch("/api/coach/session-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fitness",
          actorProfileId: coachId,
          athlete_id: selectedAthleteId,
          class_id: selectedClassId || null,
          test_id: selectedTestId,
          eval_period: fitPeriod,
          result_value: numericValue,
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

  async function handleQuickBehavior(
    logType: "positive" | "attention" | "health_readiness",
    tag: string
  ) {
    if (!selectedAthleteId || savingBehaviorTag) return;
    if (!coachId) {
      return showToast("error", "شناسه مربی یافت نشد. لطفاً دوباره وارد شوید.");
    }

    setSavingBehaviorTag(tag);
    try {
      const res = await fetch("/api/coach/session-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "behavior",
          actorProfileId: coachId,
          athlete_id: selectedAthleteId,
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
    } finally {
      setSavingBehaviorTag(null);
    }
  }

  const sessionLevelItems = curriculumItems.filter((i) => i.level_id === sessionLevelFilter);
  const evalLevelItems = curriculumItems.filter((i) => i.level_id === evalLevelId);
  const scoredCount = Object.keys(scoresMap).length;

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 pb-20">
      {/* هدر فشرده برای آزاد ماندن فضای صفحه در موبایل */}
      <header className="bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 text-white px-4 py-3.5 shadow-sm">
        <div className="mx-auto max-w-3xl flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-black truncate">پنل مربی سالن</h1>
          </div>
          <Link
            href="/dashboard"
            className="min-h-[42px] shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3.5 text-xs font-bold transition"
          >
            <ArrowRight className="h-4 w-4" />
            <span>داشبورد</span>
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-3.5 sm:px-4 mt-4 space-y-3.5">
        {/* پیام وضعیت */}
        {message && (
          <div
            className={`flex items-center gap-2 rounded-2xl p-3.5 text-xs font-bold border shadow-sm ${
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

        {/* مرحله ۱: انتخاب کلاس (صفحه کاملاً خلوت تا قبل از انتخاب کلاس) */}
        {loadingClasses ? (
          <div className="rounded-2xl bg-white border border-slate-200 py-12 flex items-center justify-center gap-2 text-xs font-bold text-slate-500 shadow-sm">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>در حال دریافت لیست کلاس‌ها...</span>
          </div>
        ) : classes.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center text-xs font-bold text-slate-500 shadow-sm">
            هنوز کلاسی به حساب کاربری شما اختصاص داده نشده است.
          </div>
        ) : !selectedClass ? (
          <section className="rounded-2xl bg-white p-4 sm:p-5 shadow-sm border border-slate-200 space-y-3.5">
            <div>
              <h2 className="text-base font-black text-slate-900">
                ابتدا کلاس را انتخاب کنید
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                کلاس مورد نظر را لمس کنید تا حضوروغیاب، طرح‌درس همان جلسه و ارزیابی با دکمه‌های بزرگ باز شود.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {classes.map((cls) => (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => handleClassChange(cls.id)}
                  className="min-h-[82px] rounded-2xl bg-slate-900 hover:bg-rose-900 active:scale-[0.99] text-white p-4 flex items-center justify-between gap-3 text-right shadow-sm transition"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm sm:text-base font-black truncate">
                      {cls.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      <span className="text-amber-300">کد {cls.class_code}</span>
                      {cls.level_id && (
                        <>
                          <span className="text-white/30">•</span>
                          <span className="text-slate-200">
                            سطح {cls.level_id.toLocaleString("fa-IR")}
                          </span>
                        </>
                      )}
                      {cls.term_title && (
                        <>
                          <span className="text-white/30">•</span>
                          <span className="text-slate-300 truncate">{cls.term_title}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <ChevronLeft className="h-6 w-6 shrink-0 text-amber-300" />
                </button>
              ))}
            </div>
          </section>
        ) : (
          <>
            {/* کارت فشرده کلاس فعال و انتخابگر بزرگ شماره جلسه */}
            <section className="rounded-2xl bg-slate-900 text-white p-4 shadow-md space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold text-amber-300">
                    <span>کد {selectedClass.class_code}</span>
                    {selectedClass.level_id && (
                      <span>• سطح {selectedClass.level_id.toLocaleString("fa-IR")}</span>
                    )}
                    {scheduleLoading ? (
                      <span className="text-slate-300">• بررسی تاریخ...</span>
                    ) : officialSchedule ? (
                      <span className="text-emerald-300 inline-flex items-center gap-1">
                        • <CalendarDays className="h-3 w-3" />
                        {officialSchedule.session_date_jalali}
                      </span>
                    ) : null}
                  </div>
                  <h2 className="text-base sm:text-lg font-black truncate mt-0.5">
                    {selectedClass.title}
                  </h2>
                </div>

                {classes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setSelectedClassId("")}
                    className="min-h-[44px] shrink-0 inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 px-3 text-xs font-black transition"
                  >
                    <ChevronRight className="h-4 w-4" />
                    <span>تغییر کلاس</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="جلسه قبلی"
                  disabled={sessionNumber <= 1}
                  onClick={() => setSessionNumber((s) => Math.max(1, s - 1))}
                  className="h-12 w-12 shrink-0 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-35 flex items-center justify-center transition"
                >
                  <Minus className="h-5 w-5" />
                </button>

                <select
                  value={sessionNumber}
                  onChange={(e) => setSessionNumber(Number(e.target.value))}
                  className="h-12 flex-1 rounded-xl bg-white text-slate-900 text-center text-sm sm:text-base font-black outline-none"
                >
                  {Array.from({ length: 24 }, (_, idx) => idx + 1).map((num) => (
                    <option key={num} value={num}>
                      جلسه {num.toLocaleString("fa-IR")} از ۲۴
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  aria-label="جلسه بعدی"
                  disabled={sessionNumber >= 24}
                  onClick={() => setSessionNumber((s) => Math.min(24, s + 1))}
                  className="h-12 w-12 shrink-0 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-35 flex items-center justify-center transition"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
            </section>

            {/* ۳ تب اصلی لمسی و بزرگ */}
            <nav className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1.5 shadow-sm border border-slate-200">
              <button
                type="button"
                onClick={() => setActiveTab("attendance")}
                className={`min-h-[52px] flex flex-col sm:flex-row items-center justify-center gap-1 rounded-xl px-1 text-[11px] sm:text-xs font-black transition ${
                  activeTab === "attendance"
                    ? "bg-rose-900 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <CalendarCheck className="h-4 w-4 shrink-0" />
                <span>حضور و غیاب</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("session")}
                className={`min-h-[52px] flex flex-col sm:flex-row items-center justify-center gap-1 rounded-xl px-1 text-[11px] sm:text-xs font-black transition ${
                  activeTab === "session"
                    ? "bg-rose-900 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <BookOpen className="h-4 w-4 shrink-0" />
                <span>
                  طرح‌درس و محتوا
                  {selectedCurriculumIds.length > 0
                    ? ` (${selectedCurriculumIds.length.toLocaleString("fa-IR")})`
                    : ""}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("eval")}
                className={`min-h-[52px] flex flex-col sm:flex-row items-center justify-center gap-1 rounded-xl px-1 text-[11px] sm:text-xs font-black transition ${
                  activeTab === "eval"
                    ? "bg-rose-900 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <ClipboardList className="h-4 w-4 shrink-0" />
                <span>ارزیابی و رفتار</span>
              </button>
            </nav>

            {/* ================= تب ۱: حضور و غیاب سریع و خلوت ================= */}
            {activeTab === "attendance" && (
              <div className="space-y-3">
                {/* خلاصه تک‌خطی طرح‌درس جلسه برای تمرکز بدون شلوغی */}
                {!planLoading && managerPlan && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("session")}
                    className="w-full min-h-[52px] rounded-2xl bg-amber-50 hover:bg-amber-100/80 border border-amber-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-right transition"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold text-amber-800">
                        طرح‌درس این جلسه
                      </div>
                      <div className="text-xs sm:text-sm font-black text-slate-900 truncate">
                        {managerPlan.title}
                      </div>
                    </div>
                    <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-black text-rose-900">
                      <span>جزئیات</span>
                      <ChevronLeft className="h-4 w-4" />
                    </span>
                  </button>
                )}

                {/* آمار خلاصه + فیلتر سریع + ثبت دسته‌جمعی */}
                <section className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200 space-y-3">
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-xl bg-emerald-50 border border-emerald-100 py-2">
                      <div className="text-base font-black text-emerald-700">
                        {attendanceStats.present.toLocaleString("fa-IR")}
                      </div>
                      <div className="text-[10px] font-bold text-emerald-800">حاضر</div>
                    </div>
                    <div className="rounded-xl bg-amber-50 border border-amber-100 py-2">
                      <div className="text-base font-black text-amber-700">
                        {attendanceStats.late.toLocaleString("fa-IR")}
                      </div>
                      <div className="text-[10px] font-bold text-amber-800">تأخیر</div>
                    </div>
                    <div className="rounded-xl bg-rose-50 border border-rose-100 py-2">
                      <div className="text-base font-black text-rose-700">
                        {attendanceStats.absent.toLocaleString("fa-IR")}
                      </div>
                      <div className="text-[10px] font-bold text-rose-800">غایب</div>
                    </div>
                    <div className="rounded-xl bg-slate-100 border border-slate-200 py-2">
                      <div className="text-base font-black text-slate-800">
                        {attendanceStats.unmarked.toLocaleString("fa-IR")}
                      </div>
                      <div className="text-[10px] font-bold text-slate-600">مانده</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowOnlyUnmarked(false)}
                      className={`min-h-[44px] flex-1 rounded-xl text-xs font-black border transition ${
                        !showOnlyUnmarked
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      همه ({athletes.length.toLocaleString("fa-IR")})
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowOnlyUnmarked(true)}
                      className={`min-h-[44px] flex-1 rounded-xl text-xs font-black border transition ${
                        showOnlyUnmarked
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-slate-50 text-slate-700 border-slate-200"
                      }`}
                    >
                      ثبت‌نشده ({attendanceStats.unmarked.toLocaleString("fa-IR")})
                    </button>

                    {attendanceStats.unmarked > 0 && (
                      <button
                        type="button"
                        disabled={bulkSavingAttendance || attendanceLoading || loadingAthletes}
                        onClick={handleMarkUnmarkedPresent}
                        className="min-h-[46px] w-full sm:w-auto sm:px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 transition"
                      >
                        {bulkSavingAttendance ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Check className="h-4 w-4" />
                        )}
                        <span>ثبت «حاضر» برای همهٔ ثبت‌نشده‌ها</span>
                      </button>
                    )}
                  </div>
                </section>

                {/* لیست بازیکنان با دکمه‌های بزرگ لمسی */}
                {loadingAthletes || attendanceLoading ? (
                  <div className="rounded-2xl bg-white border border-slate-200 py-10 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>در حال بارگذاری لیست حضوروغیاب...</span>
                  </div>
                ) : athletes.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center text-xs font-bold text-slate-500">
                    بازیکن فعالی در این کلاس ثبت‌نام نشده است.
                  </div>
                ) : visibleAthletes.length === 0 ? (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2">
                    <div className="text-sm font-black text-emerald-900">
                      حضوروغیاب همهٔ بازیکنان این جلسه ثبت شده است.
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowOnlyUnmarked(false)}
                      className="text-xs font-bold text-emerald-800 underline"
                    >
                      نمایش دوبارهٔ همهٔ بازیکنان
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {visibleAthletes.map((ath) => {
                      const st = attendanceMap[ath.id];
                      const isSaving = Boolean(savingAttendanceMap[ath.id]);

                      return (
                        <div
                          key={`${selectedClassId}-${ath.id}`}
                          className={`rounded-2xl bg-white p-3.5 border shadow-sm space-y-2.5 transition ${
                            st === "present"
                              ? "border-emerald-300"
                              : st === "late"
                              ? "border-amber-300"
                              : st === "absent"
                              ? "border-rose-300"
                              : "border-slate-200"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm sm:text-base font-black text-slate-900">
                              {ath.full_name}
                            </span>
                            {isSaving && (
                              <Loader2 className="h-4 w-4 animate-spin text-slate-400 shrink-0" />
                            )}
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <button
                              type="button"
                              disabled={isSaving || bulkSavingAttendance}
                              onClick={() => handleAttendance(ath.id, "present")}
                              className={`min-h-[54px] rounded-xl text-sm font-black inline-flex items-center justify-center gap-1.5 border transition active:scale-[0.98] disabled:opacity-60 ${
                                st === "present"
                                  ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                                  : "bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                              }`}
                            >
                              <UserCheck className="h-4 w-4 shrink-0" />
                              <span>حاضر</span>
                            </button>

                            <button
                              type="button"
                              disabled={isSaving || bulkSavingAttendance}
                              onClick={() => handleAttendance(ath.id, "late")}
                              className={`min-h-[54px] rounded-xl text-sm font-black inline-flex items-center justify-center gap-1.5 border transition active:scale-[0.98] disabled:opacity-60 ${
                                st === "late"
                                  ? "bg-amber-500 text-white border-amber-500 shadow-sm"
                                  : "bg-amber-50/70 text-amber-800 border-amber-200 hover:bg-amber-100"
                              }`}
                            >
                              <Clock className="h-4 w-4 shrink-0" />
                              <span>تأخیر</span>
                            </button>

                            <button
                              type="button"
                              disabled={isSaving || bulkSavingAttendance}
                              onClick={() => handleAttendance(ath.id, "absent")}
                              className={`min-h-[54px] rounded-xl text-sm font-black inline-flex items-center justify-center gap-1.5 border transition active:scale-[0.98] disabled:opacity-60 ${
                                st === "absent"
                                  ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                                  : "bg-rose-50/70 text-rose-800 border-rose-200 hover:bg-rose-100"
                              }`}
                            >
                              <UserX className="h-4 w-4 shrink-0" />
                              <span>غایب</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ================= تب ۲: طرح‌درس مدیر و ثبت محتوای جلسه ================= */}
            {activeTab === "session" && (
              <div className="space-y-3.5">
                {/* نمایش موضوع تقویم رسمی فقط در صورت ثبت بودن */}
                {officialSchedule?.topic_hint && (
                  <div className="rounded-2xl bg-sky-50 border border-sky-200 px-4 py-3 text-xs text-sky-950 flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-sky-700 shrink-0" />
                    <span>
                      موضوع تقویم رسمی: <strong>{officialSchedule.topic_hint}</strong>
                    </span>
                  </div>
                )}

                {/* طرح‌درس مصوب مدیر */}
                {planLoading ? (
                  <div className="rounded-2xl bg-white border border-slate-200 py-8 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>در حال دریافت طرح‌درس مدیر...</span>
                  </div>
                ) : managerPlan ? (
                  <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-3 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h2 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-1.5">
                        <FileText className="h-4 w-4 text-rose-800 shrink-0" />
                        <span>{managerPlan.title}</span>
                      </h2>
                      <span className="rounded-lg bg-slate-900 text-amber-300 px-2.5 py-0.5 text-[10px] font-bold shrink-0">
                        سطح {managerPlan.level_number.toLocaleString("fa-IR")} • جلسه{" "}
                        {managerPlan.session_number.toLocaleString("fa-IR")}
                      </span>
                    </div>

                    {Array.isArray(managerPlan.skill_codes) &&
                      managerPlan.skill_codes.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {managerPlan.skill_codes.map((code) => (
                            <span
                              key={code}
                              className="rounded-lg bg-rose-900 text-white px-2.5 py-1 text-[11px] font-bold"
                            >
                              {code}
                            </span>
                          ))}
                        </div>
                      )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-800 leading-6">
                      {managerPlan.warmup_plan && (
                        <div className="rounded-xl bg-white p-3 border border-amber-200/70">
                          <strong className="text-slate-950 block mb-0.5">گرم‌کردن</strong>
                          {managerPlan.warmup_plan}
                        </div>
                      )}
                      {managerPlan.main_drills && (
                        <div className="rounded-xl bg-white p-3 border border-amber-200/70">
                          <strong className="text-slate-950 block mb-0.5">تمرینات اصلی</strong>
                          {managerPlan.main_drills}
                        </div>
                      )}
                      {managerPlan.game_application && (
                        <div className="rounded-xl bg-white p-3 border border-amber-200/70">
                          <strong className="text-slate-950 block mb-0.5">بازی کاربردی</strong>
                          {managerPlan.game_application}
                        </div>
                      )}
                      {managerPlan.homework && (
                        <div className="rounded-xl bg-white p-3 border border-amber-200/70">
                          <strong className="text-slate-950 block mb-0.5">تکلیف خانگی</strong>
                          {managerPlan.homework}
                        </div>
                      )}
                    </div>

                    {managerPlan.coach_notes && (
                      <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-900">
                        نکته مدیر: {managerPlan.coach_notes}
                      </div>
                    )}
                  </section>
                ) : (
                  <div className="rounded-2xl bg-white border border-slate-200 p-4 text-xs text-slate-500 text-center">
                    برای این سطح و شماره جلسه هنوز طرح‌درسی در پنل مدیر ثبت نشده است.
                  </div>
                )}

                {/* ثبت سرفصل‌های تدریس‌شده و یادداشت مربی */}
                <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                      <BookOpen className="h-4 w-4 text-rose-800" />
                      <span>ثبت سرفصل‌های اجرا‌شده</span>
                    </h3>
                    <select
                      value={sessionLevelFilter}
                      onChange={(e) => setSessionLevelFilter(Number(e.target.value))}
                      className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-bold bg-slate-50"
                    >
                      <option value={1}>سطح ۱</option>
                      <option value={2}>سطح ۲</option>
                      <option value={3}>سطح ۳</option>
                      <option value={4}>سطح ۴</option>
                      <option value={5}>سطح ۵</option>
                    </select>
                  </div>

                  {sessionLevelItems.length === 0 ? (
                    <p className="text-xs text-slate-400 py-3 text-center">
                      برای این سطح هنوز سرفصلی ثبت نشده است.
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
                            className={`min-h-[48px] rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold border transition active:scale-[0.98] ${
                              active
                                ? "bg-slate-900 text-amber-300 border-slate-900 shadow-sm"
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
                    placeholder="یادداشت کوتاه درباره جلسه امروز (اختیاری)..."
                    value={coachNote}
                    onChange={(e) => setCoachNote(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-rose-800"
                  />

                  <button
                    type="button"
                    disabled={savingSession || !selectedClassId}
                    onClick={handleSaveSessionLog}
                    className="min-h-[54px] w-full rounded-xl bg-rose-900 hover:bg-rose-800 text-sm font-black text-white transition disabled:opacity-60 inline-flex items-center justify-center gap-2"
                  >
                    {savingSession && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {savingSession
                        ? "در حال ذخیره..."
                        : `ذخیره محتوای جلسه ${sessionNumber.toLocaleString("fa-IR")}`}
                    </span>
                  </button>
                </section>
              </div>
            )}

            {/* ================= تب ۳: ارزیابی فنی، جسمانی و رفتاری ================= */}
            {activeTab === "eval" && (
              <div className="space-y-3.5">
                {/* انتخابگر مشترک بازیکن با دکمه قبلی / بعدی */}
                <section className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                    <span>انتخاب بازیکن</span>
                    {athletes.length > 0 && selectedAthleteIndex >= 0 && (
                      <span>
                        {(selectedAthleteIndex + 1).toLocaleString("fa-IR")} از{" "}
                        {athletes.length.toLocaleString("fa-IR")}
                      </span>
                    )}
                  </div>

                  {loadingAthletes ? (
                    <div className="py-3 text-center text-xs text-slate-400">
                      در حال بارگذاری بازیکنان...
                    </div>
                  ) : athletes.length === 0 ? (
                    <div className="py-3 text-center text-xs text-slate-400">
                      بازیکن فعالی در این کلاس نیست.
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="بازیکن قبلی"
                        disabled={athletes.length <= 1}
                        onClick={() => stepAthlete(-1)}
                        className="h-12 w-12 shrink-0 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 flex items-center justify-center text-slate-800 transition"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>

                      <select
                        value={selectedAthleteId}
                        onChange={(e) => {
                          setSelectedAthleteId(e.target.value);
                          setScoresMap({});
                          setFitValue("");
                        }}
                        className="h-12 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-black text-slate-900 outline-none focus:border-rose-800"
                      >
                        {athletes.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.full_name}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        aria-label="بازیکن بعدی"
                        disabled={athletes.length <= 1}
                        onClick={() => stepAthlete(1)}
                        className="h-12 w-12 shrink-0 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 flex items-center justify-center text-slate-800 transition"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                    </div>
                  )}
                </section>

                {/* زیرتب‌های خلوت ارزیابی */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setEvalSubTab("technical")}
                    className={`min-h-[46px] rounded-xl text-xs font-black border transition ${
                      evalSubTab === "technical"
                        ? "bg-slate-900 text-amber-300 border-slate-900"
                        : "bg-white text-slate-700 border-slate-200"
                    }`}
                  >
                    ارزیابی فنی
                  </button>
                  <button
                    type="button"
                    onClick={() => setEvalSubTab("fitness")}
                    className={`min-h-[46px] rounded-xl text-xs font-black border transition ${
                      evalSubTab === "fitness"
                        ? "bg-slate-900 text-amber-300 border-slate-900"
                        : "bg-white text-slate-700 border-slate-200"
                    }`}
                  >
                    رکورد جسمانی
                  </button>
                  <button
                    type="button"
                    onClick={() => setEvalSubTab("behavior")}
                    className={`min-h-[46px] rounded-xl text-xs font-black border transition ${
                      evalSubTab === "behavior"
                        ? "bg-slate-900 text-amber-300 border-slate-900"
                        : "bg-white text-slate-700 border-slate-200"
                    }`}
                  >
                    تگ رفتاری
                  </button>
                </div>

                {/* زیرتب ۱: ارزیابی فنی ۱ تا ۴ */}
                {evalSubTab === "technical" && (
                  <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <select
                        value={evalPeriod}
                        onChange={(e) => {
                          setEvalPeriod(e.target.value as EvalPeriod);
                          setScoresMap({});
                        }}
                        className="min-h-[46px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold"
                      >
                        <option value="baseline">ابتدای ترم</option>
                        <option value="midterm">طول ترم</option>
                        <option value="final">پایان ترم</option>
                      </select>
                      <select
                        value={evalLevelId}
                        onChange={(e) => setEvalLevelId(Number(e.target.value))}
                        className="min-h-[46px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold"
                      >
                        <option value={1}>سطح ۱</option>
                        <option value={2}>سطح ۲</option>
                        <option value={3}>سطح ۳</option>
                        <option value={4}>سطح ۴</option>
                        <option value={5}>سطح ۵</option>
                      </select>
                    </div>

                    {evalLevelItems.length === 0 ? (
                      <p className="text-xs text-slate-400 py-5 text-center">
                        سرفصلی برای این سطح تعریف نشده است.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {evalLevelItems.map((item) => {
                          const val = scoresMap[item.id] || 0;
                          return (
                            <div
                              key={item.id}
                              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                            >
                              <div className="text-sm font-black text-slate-900">
                                {item.title}
                              </div>
                              <div className="grid grid-cols-4 gap-1.5">
                                {SCORE_LEVELS.map((lvl) => (
                                  <button
                                    key={lvl.value}
                                    type="button"
                                    onClick={() =>
                                      setScoresMap((prev) => ({
                                        ...prev,
                                        [item.id]: lvl.value,
                                      }))
                                    }
                                    className={`min-h-[54px] rounded-xl px-1 py-1.5 flex flex-col items-center justify-center border transition active:scale-[0.98] ${
                                      val === lvl.value
                                        ? "bg-rose-900 text-white border-rose-900 shadow-sm"
                                        : "bg-white border-slate-200 text-slate-700 hover:border-rose-300"
                                    }`}
                                  >
                                    <span className="text-base font-black leading-none">
                                      {lvl.value.toLocaleString("fa-IR")}
                                    </span>
                                    <span
                                      className={`text-[9px] font-bold mt-1 leading-tight text-center ${
                                        val === lvl.value ? "text-amber-200" : "text-slate-500"
                                      }`}
                                    >
                                      {lvl.short}
                                    </span>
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
                      disabled={savingEval || !selectedAthleteId || scoredCount === 0}
                      onClick={handleSaveAssessment}
                      className="min-h-[54px] w-full rounded-xl bg-slate-900 hover:bg-rose-900 text-sm font-black text-white transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
                    >
                      {savingEval && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>
                        {savingEval
                          ? "در حال ذخیره..."
                          : scoredCount > 0
                          ? `ثبت ارزیابی فنی (${scoredCount.toLocaleString("fa-IR")} سرفصل)`
                          : "ثبت ارزیابی فنی"}
                      </span>
                    </button>
                  </section>
                )}

                {/* زیرتب ۲: ثبت رکورد آمادگی جسمانی */}
                {evalSubTab === "fitness" && (
                  <form
                    onSubmit={handleSaveFitness}
                    className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3.5"
                  >
                    <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                      <Activity className="h-4 w-4 text-rose-800" />
                      <span>ثبت رکورد آزمون جسمانی</span>
                    </h3>

                    <select
                      value={selectedTestId}
                      onChange={(e) => setSelectedTestId(e.target.value)}
                      className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3 text-sm font-bold bg-white"
                    >
                      {fitnessTests.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} ({t.unit})
                        </option>
                      ))}
                    </select>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <select
                        value={fitPeriod}
                        onChange={(e) => setFitPeriod(e.target.value as EvalPeriod)}
                        className="min-h-[48px] rounded-xl border border-slate-300 px-3 text-sm font-bold bg-white"
                      >
                        <option value="baseline">ابتدای ترم</option>
                        <option value="midterm">طول ترم</option>
                        <option value="final">پایان ترم</option>
                      </select>

                      <input
                        type="text"
                        inputMode="decimal"
                        dir="ltr"
                        required
                        placeholder={
                          selectedFitnessTest
                            ? `مثلاً 4.25 (${selectedFitnessTest.unit})`
                            : "عدد رکورد"
                        }
                        value={fitValue}
                        onChange={(e) => setFitValue(e.target.value)}
                        className="min-h-[48px] rounded-xl border border-slate-300 px-3 text-sm font-mono font-bold text-center outline-none focus:border-rose-800"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingFit || !selectedAthleteId || !selectedTestId}
                      className="min-h-[54px] w-full rounded-xl bg-rose-900 hover:bg-rose-800 text-sm font-black text-white transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
                    >
                      {savingFit && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>{savingFit ? "در حال ثبت..." : "ثبت رکورد جسمانی"}</span>
                    </button>
                  </form>
                )}

                {/* زیرتب ۳: ثبت سریع تگ رفتاری و سلامت */}
                {evalSubTab === "behavior" && (
                  <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3.5">
                    <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                      <HeartPulse className="h-4 w-4 text-emerald-600" />
                      <span>ثبت تک‌لمسی وضعیت رفتاری و سلامت</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {BEHAVIOR_TAGS.map((b) => {
                        const isBusy = savingBehaviorTag === b.label;
                        return (
                          <button
                            key={b.label}
                            type="button"
                            disabled={!selectedAthleteId || Boolean(savingBehaviorTag)}
                            onClick={() => handleQuickBehavior(b.type, b.label)}
                            className={`min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl px-4 text-xs sm:text-sm font-black border transition active:scale-[0.98] disabled:opacity-60 ${
                              b.type === "positive"
                                ? "bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100"
                                : b.type === "attention"
                                ? "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100"
                                : "bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100"
                            }`}
                          >
                            {isBusy ? (
                              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                            ) : (
                              <Sparkles className="h-4 w-4 shrink-0" />
                            )}
                            <span>{b.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
