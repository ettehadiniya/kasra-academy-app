"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { resolveMediaUrl } from "@/lib/media";
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Check,
  Clock,
  X,
  AlertCircle,
  Loader2,
  BookOpen,
  BarChart3,
  UserCheck,
  UserX,
  User,
  CalendarDays,
  Lock,
  Unlock,
  Sparkles,
  MessageSquareHeart,
  Send,
} from "lucide-react";

export interface CoachClassItem {
  id: string;
  class_code: string;
  title: string;
}

export interface CoachBriefingRow {
  athlete_id: string;
  full_name: string;
  class_id: string;
  class_code: string;
  current_overall_rating: number;
  readiness_status: string;
  recent_absences_14d: number;
}

interface FeedbackPresetItem {
  id: string;
  title: string;
  body: string;
  tone: string;
  target_level_id: number | null;
}

type AttendanceStatus = "present" | "late" | "absent";

const XP_RULES = {
  present: 20,
  late: 10,
  absent: 0,
  evalPerPoint: 10,
  evalMax: 50,
} as const;

interface CoachCourtPanelProps {
  coachClasses: CoachClassItem[];
  briefing: CoachBriefingRow[];
  avatarsById: Record<string, string | null>;
  recordedBy: string | null;
  onOpenAthlete: (athlete: { id: string; name: string }) => void;
}

function getTodayIso(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function findFirstOpenSession(locked: number[]): number {
  const lockedSet = new Set(locked);
  for (let n = 1; n <= 24; n += 1) {
    if (!lockedSet.has(n)) return n;
  }
  return 24;
}

function toJalaliReadable(isoDate: string): string {
  if (!isoDate) return "—";
  try {
    const d = new Date(`${isoDate}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) return isoDate;
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(d);
  } catch {
    return isoDate;
  }
}

function toJalaliNumeric(isoDate: string): string {
  if (!isoDate) return "";
  try {
    const d = new Date(`${isoDate}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("en-US-u-ca-persian", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .format(d)
      .replace(/\s*AP$/i, "");
  } catch {
    return "";
  }
}

function getPresetToneClass(tone: string, active: boolean): string {
  if (tone === "positive") {
    return active
      ? "bg-emerald-600 text-white border-emerald-700"
      : "bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100";
  }
  if (tone === "attention") {
    return active
      ? "bg-amber-500 text-slate-950 border-amber-600"
      : "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100";
  }
  if (tone === "health") {
    return active
      ? "bg-sky-600 text-white border-sky-700"
      : "bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100";
  }
  return active
    ? "bg-slate-900 text-amber-300 border-slate-900"
    : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200";
}

function PlayerAvatar({
  name,
  avatarUrl,
}: {
  name: string;
  avatarUrl?: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const resolvedUrl = resolveMediaUrl(avatarUrl);

  useEffect(() => {
    setFailed(false);
  }, [resolvedUrl]);

  if (resolvedUrl && !failed) {
    return (
      <img
        src={resolvedUrl}
        alt={name}
        onError={() => setFailed(true)}
        className="h-11 w-11 shrink-0 rounded-full object-cover object-top border border-slate-200 bg-slate-100"
      />
    );
  }

  return (
    <div className="h-11 w-11 shrink-0 rounded-full bg-slate-900 text-amber-300 text-sm font-black flex items-center justify-center">
      {name.trim().charAt(0) || "ب"}
    </div>
  );
}

export default function CoachCourtPanel({
  coachClasses,
  briefing,
  avatarsById,
  recordedBy,
  onOpenAthlete,
}: CoachCourtPanelProps) {
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [sessionNumber, setSessionNumber] = useState<number>(1);
  const [sessionDate, setSessionDate] = useState<string>(() => getTodayIso());
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, AttendanceStatus>
  >({});
  const [scoreMap, setScoreMap] = useState<Record<string, number>>({});
  const [xpMap, setXpMap] = useState<Record<string, number>>({});
  const [savingScoreMap, setSavingScoreMap] = useState<Record<string, boolean>>(
    {}
  );

  // بازخورد کوتاه و پریست‌های تک‌لمسی برای هر ورزشکار
  const [classLevelId, setClassLevelId] = useState<number | null>(null);
  const [classMetaLoaded, setClassMetaLoaded] = useState(false);
  const [feedbackPresets, setFeedbackPresets] = useState<FeedbackPresetItem[]>(
    []
  );
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [presetIdMap, setPresetIdMap] = useState<Record<string, string | null>>(
    {}
  );
  const [draftNoteMap, setDraftNoteMap] = useState<Record<string, string>>({});
  const [draftPresetIdMap, setDraftPresetIdMap] = useState<
    Record<string, string | null>
  >({});
  const [openFeedbackAthleteId, setOpenFeedbackAthleteId] = useState<
    string | null
  >(null);
  const [savingNoteMap, setSavingNoteMap] = useState<Record<string, boolean>>(
    {}
  );

  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [savingMap, setSavingMap] = useState<Record<string, boolean>>({});
  const [bulkSaving, setBulkSaving] = useState(false);
  const [showOnlyUnmarked, setShowOnlyUnmarked] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // وضعیت قفل و بستن پرونده جلسه
  const [lockedSessions, setLockedSessions] = useState<number[]>([]);
  const [closingSession, setClosingSession] = useState(false);
  const [closeWarnings, setCloseWarnings] = useState<string[]>([]);

  // حضور و غیاب کمک‌مربی
  const [assistantCoach, setAssistantCoach] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [assistantStatus, setAssistantStatus] = useState<"present" | "absent">(
    "present"
  );
  const [savingAssistantAtt, setSavingAssistantAtt] = useState(false);

  const contextKeyRef = useRef<string>("");
  const autoJumpedClassIdRef = useRef<string>("");

  const isCurrentLocked = useMemo(
    () => lockedSessions.includes(sessionNumber),
    [lockedSessions, sessionNumber]
  );

  const sessionKey = useMemo(
    () => (sessionDate ? sessionDate.slice(0, 10) : `num:${sessionNumber}`),
    [sessionDate, sessionNumber]
  );

  useEffect(() => {
    if (coachClasses.length === 1 && !selectedClassId) {
      setSelectedClassId(coachClasses[0].id);
    } else if (
      selectedClassId &&
      !coachClasses.some((c) => c.id === selectedClassId)
    ) {
      setSelectedClassId("");
    }
  }, [coachClasses, selectedClassId]);

  const selectedClass = useMemo(
    () => coachClasses.find((c) => c.id === selectedClassId) || null,
    [coachClasses, selectedClassId]
  );

  useEffect(() => {
    const currentKey = selectedClassId
      ? `${selectedClassId}::${sessionNumber}::${recordedBy ?? ""}`
      : "";
    contextKeyRef.current = currentKey;
    return () => {
      if (contextKeyRef.current === currentKey) {
        contextKeyRef.current = "";
      }
    };
  }, [selectedClassId, sessionNumber, recordedBy]);

  // دریافت سطح کلاس و بررسی سرمربی/کمک‌مربی
  useEffect(() => {
    if (!selectedClassId || !recordedBy) {
      setAssistantCoach(null);
      setAssistantStatus("present");
      setClassLevelId(null);
      setClassMetaLoaded(false);
      return;
    }

    let cancelled = false;
    setClassMetaLoaded(false);

    async function loadClassMeta() {
      const { data: cls } = await supabase
        .from("classes")
        .select("coach_id, assistant_coach_id, level_id")
        .eq("id", selectedClassId)
        .maybeSingle();

      if (cancelled) return;

      setClassLevelId(
        typeof cls?.level_id === "number" ? cls.level_id : null
      );
      setClassMetaLoaded(true);

      if (
        !cls?.assistant_coach_id ||
        cls.coach_id !== recordedBy ||
        cls.assistant_coach_id === cls.coach_id
      ) {
        setAssistantCoach(null);
        return;
      }

      const { data: prof } = await supabase
        .from("profiles")
        .select("id, full_name")
        .eq("id", cls.assistant_coach_id)
        .maybeSingle();

      if (!cancelled) {
        setAssistantCoach({
          id: cls.assistant_coach_id,
          name: prof?.full_name || "کمک‌مربی کلاس",
        });
      }
    }

    void loadClassMeta();
    return () => {
      cancelled = true;
    };
  }, [selectedClassId, recordedBy]);

  // دریافت پیام‌های آماده بازخورد متناسب با سطح کلاس
  useEffect(() => {
    if (!selectedClassId || !recordedBy || !classMetaLoaded) {
      setFeedbackPresets([]);
      return;
    }

    let cancelled = false;
    async function loadPresets() {
      try {
        const qs = new URLSearchParams({
          mode: "presets",
          actorProfileId: recordedBy!,
        });
        if (classLevelId !== null) {
          qs.set("level_id", String(classLevelId));
        }
        const res = await fetch(
          `/api/athlete/engagement-content?${qs.toString()}`,
          { cache: "no-store" }
        );
        const data = await res.json().catch(() => null);
        if (!cancelled && res.ok && Array.isArray(data?.presets)) {
          setFeedbackPresets(data.presets as FeedbackPresetItem[]);
        }
      } catch {
        if (!cancelled) setFeedbackPresets([]);
      }
    }

    void loadPresets();
    return () => {
      cancelled = true;
    };
  }, [selectedClassId, recordedBy, classLevelId, classMetaLoaded]);

  // بارگذاری وضعیت حضور/غیبت کمک‌مربی برای جلسه و تاریخ فعلی
  useEffect(() => {
    if (!selectedClassId || !assistantCoach?.id || !sessionKey) {
      setAssistantStatus("present");
      return;
    }

    let cancelled = false;
    async function loadAssistantAttendance() {
      try {
        const res = await fetch(
          `/api/coach/coach-attendance?class_id=${encodeURIComponent(
            selectedClassId
          )}&session_key=${encodeURIComponent(sessionKey)}`,
          { cache: "no-store" }
        );
        const data = await res.json().catch(() => null);
        if (!cancelled && res.ok && Array.isArray(data?.records)) {
          const found = (
            data.records as { coach_id: string; status: "present" | "absent" }[]
          ).find((r) => r.coach_id === assistantCoach?.id);
          setAssistantStatus(found?.status === "absent" ? "absent" : "present");
        } else if (!cancelled) {
          setAssistantStatus("present");
        }
      } catch {
        if (!cancelled) setAssistantStatus("present");
      }
    }

    void loadAssistantAttendance();
    return () => {
      cancelled = true;
    };
  }, [selectedClassId, assistantCoach?.id, sessionKey]);

  async function handleSetAssistantAttendance(status: "present" | "absent") {
    if (
      !selectedClassId ||
      !recordedBy ||
      !assistantCoach ||
      savingAssistantAtt
    ) {
      return;
    }

    setSavingAssistantAtt(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await fetch("/api/coach/coach-attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: recordedBy,
          class_id: selectedClassId,
          coach_id: assistantCoach.id,
          session_key: sessionKey,
          status,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "خطا در ثبت وضعیت حضور کمک‌مربی.");
      }
      setAssistantStatus(status);
      setInfoMsg(
        status === "absent"
          ? `غیبت ${assistantCoach.name} برای این جلسه ثبت شد و از حق‌الزحمه کسر می‌گردد.`
          : `حضور ${assistantCoach.name} در این جلسه ثبت شد.`
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در ثبت وضعیت حضور کمک‌مربی."
      );
    } finally {
      setSavingAssistantAtt(false);
    }
  }

  useEffect(() => {
    const actorId = recordedBy;
    if (!selectedClassId || !actorId) {
      setAttendanceMap({});
      setScoreMap({});
      setXpMap({});
      setNoteMap({});
      setPresetIdMap({});
      setDraftNoteMap({});
      setDraftPresetIdMap({});
      setOpenFeedbackAthleteId(null);
      setSavingNoteMap({});
      setSavingScoreMap({});
      setSavingMap({});
      setBulkSaving(false);
      setAttendanceLoading(false);
      setErrorMsg(null);
      setInfoMsg(null);
      setShowOnlyUnmarked(false);
      setLockedSessions([]);
      setCloseWarnings([]);
      return;
    }

    let mounted = true;
    const controller = new AbortController();

    async function loadSessionAttendance() {
      setAttendanceLoading(true);
      setAttendanceMap({});
      setScoreMap({});
      setXpMap({});
      setNoteMap({});
      setPresetIdMap({});
      setDraftNoteMap({});
      setDraftPresetIdMap({});
      setOpenFeedbackAthleteId(null);
      setSavingNoteMap({});
      setSavingScoreMap({});
      setSavingMap({});
      setBulkSaving(false);
      setErrorMsg(null);
      setInfoMsg(null);
      setShowOnlyUnmarked(false);
      setCloseWarnings([]);

      try {
        const [attRes, lockRes, evalRes] = await Promise.all([
          fetch(
            `/api/coach/session-records?actorProfileId=${encodeURIComponent(
              actorId
            )}&class_id=${encodeURIComponent(
              selectedClassId
            )}&session_number=${encodeURIComponent(String(sessionNumber))}`,
            {
              cache: "no-store",
              signal: controller.signal,
            }
          ),
          fetch(
            `/api/coach/sessions/close?actorProfileId=${encodeURIComponent(
              actorId
            )}&classId=${encodeURIComponent(selectedClassId)}`,
            {
              cache: "no-store",
              signal: controller.signal,
            }
          ).catch(() => null),
          fetch(
            `/api/coach/session-evaluations?actorProfileId=${encodeURIComponent(
              actorId
            )}&classId=${encodeURIComponent(
              selectedClassId
            )}&sessionNumber=${encodeURIComponent(String(sessionNumber))}`,
            {
              cache: "no-store",
              signal: controller.signal,
            }
          ).catch(() => null),
        ]);

        const data = await attRes.json().catch(() => ({}));
        if (!attRes.ok) {
          throw new Error(
            data?.error || `خطا در دریافت حضوروغیاب قبلی (کد ${attRes.status})`
          );
        }

        const lockData = lockRes?.ok
          ? await lockRes.json().catch(() => null)
          : null;
        const evalData = evalRes?.ok
          ? await evalRes.json().catch(() => null)
          : null;

        if (!mounted || controller.signal.aborted) return;

        if (Array.isArray(lockData?.lockedSessions)) {
          const nextLocked = lockData.lockedSessions as number[];
          setLockedSessions(nextLocked);

          // فقط یک‌بار هنگام ورود به این کلاس، خودکار به اولین جلسه باز برو
          if (autoJumpedClassIdRef.current !== selectedClassId) {
            autoJumpedClassIdRef.current = selectedClassId;
            const firstOpen = findFirstOpenSession(nextLocked);
            if (firstOpen !== sessionNumber) {
              setSessionNumber(firstOpen);
            }
          }
        }

        const nextScores: Record<string, number> = {};
        const nextXp: Record<string, number> = {};
        const nextNotes: Record<string, string> = {};
        const nextPresets: Record<string, string | null> = {};
        const evalRows = Array.isArray(evalData?.evaluations)
          ? evalData.evaluations
          : [];
        for (const ev of evalRows as {
          athlete_id?: string;
          learning_score?: number | null;
          xp_awarded?: number | null;
          note?: string | null;
          feedback_preset_id?: string | null;
        }[]) {
          if (!ev.athlete_id) continue;
          if (
            typeof ev.learning_score === "number" &&
            ev.learning_score >= 1 &&
            ev.learning_score <= 5
          ) {
            nextScores[ev.athlete_id] = ev.learning_score;
            const normalizedXp = Math.min(
              XP_RULES.evalMax,
              typeof ev.xp_awarded === "number"
                ? ev.xp_awarded
                : ev.learning_score * XP_RULES.evalPerPoint
            );
            nextXp[ev.athlete_id] = normalizedXp;
          }
          if (typeof ev.note === "string" && ev.note.trim()) {
            nextNotes[ev.athlete_id] = ev.note.trim();
          }
          if (ev.feedback_preset_id) {
            nextPresets[ev.athlete_id] = ev.feedback_preset_id;
          }
        }
        setScoreMap(nextScores);
        setXpMap(nextXp);
        setNoteMap(nextNotes);
        setPresetIdMap(nextPresets);
        setDraftNoteMap(nextNotes);
        setDraftPresetIdMap(nextPresets);

        const nextMap: Record<string, AttendanceStatus> = {};
        let existingDate: string | null = null;
        const rows = Array.isArray(data?.attendance) ? data.attendance : [];
        for (const row of rows as {
          athlete_id?: string;
          status?: string;
          session_date?: string | null;
        }[]) {
          if (
            row.athlete_id &&
            (row.status === "present" ||
              row.status === "late" ||
              row.status === "absent")
          ) {
            nextMap[row.athlete_id] = row.status;
          }
          if (!existingDate && row.session_date) {
            existingDate = String(row.session_date).slice(0, 10);
          }
        }
        setAttendanceMap(nextMap);
        setSessionDate(existingDate || getTodayIso());
      } catch (err: unknown) {
        if (!mounted || controller.signal.aborted) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "خطا در دریافت حضوروغیاب قبلی."
        );
      } finally {
        if (mounted && !controller.signal.aborted) {
          setAttendanceLoading(false);
        }
      }
    }

    void loadSessionAttendance();
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [selectedClassId, sessionNumber, recordedBy]);

  const classAthletes = useMemo(() => {
    if (!selectedClassId) return [];
    const deduped = new Map<string, CoachBriefingRow>();
    for (const row of briefing) {
      if (row.class_id === selectedClassId && !deduped.has(row.athlete_id)) {
        deduped.set(row.athlete_id, row);
      }
    }
    return Array.from(deduped.values()).sort((a, b) =>
      a.full_name.localeCompare(b.full_name, "fa")
    );
  }, [briefing, selectedClassId]);

  const visibleAthletes = useMemo(() => {
    if (!showOnlyUnmarked) return classAthletes;
    return classAthletes.filter((a) => !attendanceMap[a.athlete_id]);
  }, [classAthletes, attendanceMap, showOnlyUnmarked]);

  const stats = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    for (const a of classAthletes) {
      const st = attendanceMap[a.athlete_id];
      if (st === "present") present += 1;
      else if (st === "late") late += 1;
      else if (st === "absent") absent += 1;
    }
    const unmarked = Math.max(
      0,
      classAthletes.length - (present + late + absent)
    );
    return { present, late, absent, unmarked };
  }, [classAthletes, attendanceMap]);

  async function handleSetAttendance(
    row: CoachBriefingRow,
    status: AttendanceStatus
  ) {
    if (
      !selectedClassId ||
      isCurrentLocked ||
      savingMap[row.athlete_id] ||
      bulkSaving
    ) {
      return;
    }

    const actorId = recordedBy;
    if (!actorId) {
      setErrorMsg(
        "شناسه مربی یافت نشد یا در حالت دمو هستید. لطفاً با حساب واقعی مربی وارد شوید."
      );
      return;
    }

    const previousStatus = attendanceMap[row.athlete_id];
    if (previousStatus === status) return;

    const requestKey = `${selectedClassId}::${sessionNumber}::${actorId}`;
    setErrorMsg(null);
    setInfoMsg(null);
    setCloseWarnings([]);
    setAttendanceMap((prev) => ({
      ...prev,
      [row.athlete_id]: status,
    }));
    setSavingMap((prev) => ({
      ...prev,
      [row.athlete_id]: true,
    }));

    try {
      const res = await fetch("/api/coach/session-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "attendance",
          actorProfileId: actorId,
          class_id: selectedClassId,
          athlete_id: row.athlete_id,
          session_number: sessionNumber,
          session_date: sessionDate || getTodayIso(),
          session_date_jalali: toJalaliNumeric(sessionDate || getTodayIso()),
          status,
          xp_points: XP_RULES[status],
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error ||
            `خطا در ثبت وضعیت ${row.full_name} (کد ${res.status})`
        );
      }
    } catch (err: unknown) {
      if (contextKeyRef.current === requestKey) {
        setAttendanceMap((prev) => {
          const next = { ...prev };
          if (previousStatus) next[row.athlete_id] = previousStatus;
          else delete next[row.athlete_id];
          return next;
        });
        setErrorMsg(
          err instanceof Error
            ? err.message
            : `خطا در ثبت وضعیت ${row.full_name}.`
        );
      }
    } finally {
      if (contextKeyRef.current === requestKey) {
        setSavingMap((prev) => {
          const next = { ...prev };
          delete next[row.athlete_id];
          return next;
        });
      }
    }
  }

  async function handleSetLearningScore(row: CoachBriefingRow, score: number) {
    if (
      !selectedClassId ||
      isCurrentLocked ||
      savingScoreMap[row.athlete_id]
    ) {
      return;
    }

    const actorId = recordedBy;
    if (!actorId) {
      setErrorMsg(
        "شناسه مربی یافت نشد یا در حالت دمو هستید. لطفاً با حساب واقعی مربی وارد شوید."
      );
      return;
    }

    const previousScore = scoreMap[row.athlete_id];
    const previousXp = xpMap[row.athlete_id];
    const targetXp = Math.min(XP_RULES.evalMax, score * XP_RULES.evalPerPoint);
    const requestKey = `${selectedClassId}::${sessionNumber}::${actorId}`;

    setErrorMsg(null);
    setInfoMsg(null);
    setScoreMap((prev) => ({ ...prev, [row.athlete_id]: score }));
    setXpMap((prev) => ({ ...prev, [row.athlete_id]: targetXp }));
    setSavingScoreMap((prev) => ({ ...prev, [row.athlete_id]: true }));

    try {
      const res = await fetch("/api/coach/session-evaluations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: actorId,
          classId: selectedClassId,
          athleteId: row.athlete_id,
          sessionNumber,
          evalDate: sessionDate || getTodayIso(),
          score,
          xpAwarded: targetXp,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error || `خطا در ثبت نمره یادگیری ${row.full_name}`
        );
      }

      if (contextKeyRef.current !== requestKey) return;

      const xpAwarded = Math.min(
        XP_RULES.evalMax,
        Number(data?.xpAwarded ?? targetXp)
      );
      setXpMap((prev) => ({ ...prev, [row.athlete_id]: xpAwarded }));
      if (data?.xpLedgerWarning) {
        setErrorMsg(String(data.xpLedgerWarning));
      } else {
        setInfoMsg(
          `نمره یادگیری ${score.toLocaleString("fa-IR")} از ۵ و ${xpAwarded.toLocaleString("fa-IR")} XP برای ${row.full_name} ثبت شد.`
        );
      }
    } catch (err: unknown) {
      if (contextKeyRef.current === requestKey) {
        setScoreMap((prev) => {
          const next = { ...prev };
          if (previousScore) next[row.athlete_id] = previousScore;
          else delete next[row.athlete_id];
          return next;
        });
        setXpMap((prev) => {
          const next = { ...prev };
          if (previousXp !== undefined) next[row.athlete_id] = previousXp;
          else delete next[row.athlete_id];
          return next;
        });
        setErrorMsg(
          err instanceof Error ? err.message : "خطا در ثبت نمره یادگیری."
        );
      }
    } finally {
      if (contextKeyRef.current === requestKey) {
        setSavingScoreMap((prev) => {
          const next = { ...prev };
          delete next[row.athlete_id];
          return next;
        });
      }
    }
  }

  async function handleSaveFeedback(
    row: CoachBriefingRow,
    overrideNote?: string,
    overridePresetId?: string | null
  ) {
    if (
      !selectedClassId ||
      isCurrentLocked ||
      savingNoteMap[row.athlete_id]
    ) {
      return;
    }

    const actorId = recordedBy;
    if (!actorId) {
      setErrorMsg(
        "شناسه مربی یافت نشد یا در حالت دمو هستید. لطفاً با حساب واقعی مربی وارد شوید."
      );
      return;
    }

    const rawNote =
      overrideNote !== undefined
        ? overrideNote
        : draftNoteMap[row.athlete_id] ?? "";
    const cleanNote = rawNote.trim();
    const chosenPresetId =
      overridePresetId !== undefined
        ? overridePresetId
        : cleanNote
        ? draftPresetIdMap[row.athlete_id] ?? null
        : null;

    const requestKey = `${selectedClassId}::${sessionNumber}::${actorId}`;
    setErrorMsg(null);
    setInfoMsg(null);
    setSavingNoteMap((prev) => ({ ...prev, [row.athlete_id]: true }));

    try {
      const res = await fetch("/api/coach/session-evaluations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: actorId,
          classId: selectedClassId,
          athleteId: row.athlete_id,
          sessionNumber,
          evalDate: sessionDate || getTodayIso(),
          note: cleanNote || null,
          feedbackPresetId: chosenPresetId,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error || `خطا در ذخیره بازخورد ${row.full_name}`
        );
      }

      if (contextKeyRef.current !== requestKey) return;

      setNoteMap((prev) => {
        const next = { ...prev };
        if (cleanNote) next[row.athlete_id] = cleanNote;
        else delete next[row.athlete_id];
        return next;
      });
      setPresetIdMap((prev) => ({
        ...prev,
        [row.athlete_id]: chosenPresetId,
      }));
      setDraftNoteMap((prev) => {
        const next = { ...prev };
        if (cleanNote) next[row.athlete_id] = cleanNote;
        else delete next[row.athlete_id];
        return next;
      });
      setDraftPresetIdMap((prev) => ({
        ...prev,
        [row.athlete_id]: chosenPresetId,
      }));
      setOpenFeedbackAthleteId(null);
      setInfoMsg(
        cleanNote
          ? `بازخورد جلسه ${sessionNumber.toLocaleString("fa-IR")} برای ${row.full_name} ذخیره شد.`
          : `بازخورد جلسه ${sessionNumber.toLocaleString("fa-IR")} برای ${row.full_name} پاک شد.`
      );
    } catch (err: unknown) {
      if (contextKeyRef.current === requestKey) {
        setErrorMsg(
          err instanceof Error ? err.message : "خطا در ذخیره بازخورد."
        );
      }
    } finally {
      if (contextKeyRef.current === requestKey) {
        setSavingNoteMap((prev) => {
          const next = { ...prev };
          delete next[row.athlete_id];
          return next;
        });
      }
    }
  }

  async function handleMarkUnmarkedPresent() {
    if (!selectedClassId || isCurrentLocked || bulkSaving || attendanceLoading) {
      return;
    }

    const actorId = recordedBy;
    if (!actorId) {
      setErrorMsg(
        "شناسه مربی یافت نشد یا در حالت دمو هستید. لطفاً با حساب واقعی مربی وارد شوید."
      );
      return;
    }

    const unmarkedRows = classAthletes.filter(
      (a) => !attendanceMap[a.athlete_id]
    );
    if (unmarkedRows.length === 0) return;

    const ok = window.confirm(
      `آیا همهٔ ${unmarkedRows.length.toLocaleString("fa-IR")} بازیکن ثبت‌نشده در جلسه ${sessionNumber.toLocaleString("fa-IR")} (${toJalaliReadable(sessionDate)}) به‌عنوان «حاضر» ثبت شوند؟`
    );
    if (!ok) return;

    const requestKey = `${selectedClassId}::${sessionNumber}::${actorId}`;
    setErrorMsg(null);
    setInfoMsg(null);
    setCloseWarnings([]);
    setBulkSaving(true);

    try {
      const res = await fetch("/api/coach/session-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "attendance_bulk",
          actorProfileId: actorId,
          class_id: selectedClassId,
          session_number: sessionNumber,
          session_date: sessionDate || getTodayIso(),
          session_date_jalali: toJalaliNumeric(sessionDate || getTodayIso()),
          records: unmarkedRows.map((a) => ({
            athlete_id: a.athlete_id,
            status: "present",
            xp_points: XP_RULES.present,
          })),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error || `خطا در ثبت دسته‌جمعی حضور (کد ${res.status})`
        );
      }

      if (contextKeyRef.current !== requestKey) return;

      const savedIds: string[] = Array.isArray(data?.savedAthleteIds)
        ? data.savedAthleteIds
        : unmarkedRows.map((a) => a.athlete_id);

      setAttendanceMap((prev) => {
        const next = { ...prev };
        for (const id of savedIds) {
          next[id] = "present";
        }
        return next;
      });
      setShowOnlyUnmarked(false);
      setInfoMsg(
        `${savedIds.length.toLocaleString("fa-IR")} بازیکن ثبت‌نشده با وضعیت «حاضر» (+${XP_RULES.present.toLocaleString("fa-IR")} XP) ذخیره شدند.`
      );
    } catch (err: unknown) {
      if (contextKeyRef.current === requestKey) {
        setErrorMsg(
          err instanceof Error ? err.message : "خطا در ثبت دسته‌جمعی حضور."
        );
      }
    } finally {
      if (contextKeyRef.current === requestKey) {
        setBulkSaving(false);
      }
    }
  }

  async function handleCloseSession(force = false) {
    if (!selectedClassId || !recordedBy || isCurrentLocked || closingSession) {
      return;
    }

    setClosingSession(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const res = await fetch("/api/coach/sessions/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: recordedBy,
          classId: selectedClassId,
          sessionNumber,
          sessionDate: sessionDate || getTodayIso(),
          force,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 422 && data?.requiresConfirmation) {
        setCloseWarnings(
          Array.isArray(data.warnings) && data.warnings.length > 0
            ? data.warnings
            : [data.error || "برخی اطلاعات جلسه هنوز ثبت نشده است."]
        );
        return;
      }

      if (!res.ok) {
        throw new Error(data?.error || "خطا در بستن پرونده جلسه.");
      }

      const updatedLocked = lockedSessions.includes(sessionNumber)
        ? lockedSessions
        : [...lockedSessions, sessionNumber];

      setCloseWarnings([]);
      setLockedSessions(updatedLocked);

      const firstOpen = findFirstOpenSession(updatedLocked);
      setInfoMsg(
        `پرونده جلسه ${sessionNumber.toLocaleString("fa-IR")} بسته و قفل شد.`
      );
      if (firstOpen !== sessionNumber) {
        setSessionNumber(firstOpen);
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در بستن پرونده جلسه."
      );
    } finally {
      setClosingSession(false);
    }
  }

  if (!selectedClass) {
    return (
      <div dir="rtl" className="space-y-4">
        <section className="rounded-2xl bg-white p-4 sm:p-5 shadow-sm border border-slate-200 space-y-3.5">
          <div>
            <h2 className="text-base font-black text-slate-900">
              انتخاب کلاس برای شروع جلسه
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ابتدا کلاس مورد نظر را لمس کنید تا فقط بازیکنان همان کلاس با دکمه‌های بزرگ نمایش داده شوند.
            </p>
          </div>

          {coachClasses.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 text-center">
              هنوز کلاسی به حساب مربیگری شما اختصاص داده نشده است.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {coachClasses.map((cls) => {
                const uniqueIds = new Set(
                  briefing
                    .filter((b) => b.class_id === cls.id)
                    .map((b) => b.athlete_id)
                );
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => setSelectedClassId(cls.id)}
                    className="min-h-[82px] rounded-2xl bg-slate-900 hover:bg-rose-900 active:scale-[0.99] text-white p-4 flex items-center justify-between gap-3 text-right shadow-sm transition"
                  >
                    <div className="space-y-1">
                      <div className="text-sm sm:text-base font-black">
                        {cls.title}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-amber-300 font-bold">
                        <span>کد {cls.class_code}</span>
                        <span className="text-white/40">•</span>
                        <span className="text-slate-200">
                          {uniqueIds.size.toLocaleString("fa-IR")} بازیکن
                        </span>
                      </div>
                    </div>
                    <ChevronLeft className="h-6 w-6 shrink-0 text-amber-300" />
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Link
            href="/dashboard/coach"
            className="min-h-[56px] rounded-2xl bg-white hover:border-rose-300 border border-slate-200 px-4 py-3 flex items-center justify-between gap-2 text-slate-900 shadow-sm transition"
          >
            <div className="flex items-center gap-2.5">
              <BookOpen className="h-5 w-5 text-rose-800 shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold">
                ثبت محتوای جلسه و ارزیابی فنی
              </span>
            </div>
            <ChevronLeft className="h-4 w-4 text-slate-400 shrink-0" />
          </Link>

          <Link
            href="/dashboard/analytics"
            className="min-h-[56px] rounded-2xl bg-white hover:border-rose-300 border border-slate-200 px-4 py-3 flex items-center justify-between gap-2 text-slate-900 shadow-sm transition"
          >
            <div className="flex items-center gap-2.5">
              <BarChart3 className="h-5 w-5 text-slate-700 shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold">
                تحلیل کلاس و تأیید تکالیف
              </span>
            </div>
            <ChevronLeft className="h-4 w-4 text-slate-400 shrink-0" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-3.5">
      <section className="rounded-2xl bg-slate-900 text-white p-4 shadow-md space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-amber-300">
              <span>
                کد کلاس {selectedClass.class_code} •{" "}
                {classAthletes.length.toLocaleString("fa-IR")} بازیکن
              </span>
              {isCurrentLocked ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/25 border border-rose-300/40 px-2 py-0.5 text-[10px] text-rose-200">
                  <Lock className="h-3 w-3" />
                  قفل‌شده
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-300/30 px-2 py-0.5 text-[10px] text-emerald-200">
                  <Unlock className="h-3 w-3" />
                  جلسه باز
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-black truncate mt-0.5">
              {selectedClass.title}
            </h2>
          </div>

          {coachClasses.length > 1 && (
            <button
              type="button"
              onClick={() => {
                autoJumpedClassIdRef.current = "";
                setSelectedClassId("");
              }}
              className="min-h-[44px] shrink-0 inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 px-3.5 text-xs font-black text-white transition"
            >
              <ChevronRight className="h-4 w-4" />
              <span>تغییر کلاس</span>
            </button>
          )}
        </div>

        {/* انتخاب شماره جلسه */}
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
            {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                جلسه {n.toLocaleString("fa-IR")} از ۲۴{" "}
                {lockedSessions.includes(n) ? "🔒" : ""}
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

        {/* انتخاب تاریخ جلسه */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/10 border border-white/15 px-3 py-2">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
            <CalendarDays className="h-4 w-4 shrink-0" />
            <span>تاریخ جلسه:</span>
            <span className="text-white">{toJalaliReadable(sessionDate)}</span>
          </div>
          <input
            type="date"
            disabled={isCurrentLocked}
            value={sessionDate}
            onChange={(e) => setSessionDate(e.target.value || getTodayIso())}
            className="rounded-lg bg-white text-slate-900 px-2.5 py-1.5 text-xs font-bold outline-none disabled:opacity-60"
            aria-label="تاریخ برگزاری جلسه"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Link
            href={`/dashboard/coach?classId=${selectedClass.id}&session=${sessionNumber}&date=${encodeURIComponent(
              sessionDate
            )}`}
            className="min-h-[48px] w-full rounded-xl bg-rose-700 hover:bg-rose-600 text-white px-4 flex items-center justify-between gap-2 text-xs sm:text-sm font-black transition"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen className="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                ثبت محتوای جلسه {sessionNumber.toLocaleString("fa-IR")} و ارزیابی
                فنی
              </span>
            </span>
            <ChevronLeft className="h-5 w-5 shrink-0" />
          </Link>

          <button
            type="button"
            disabled={isCurrentLocked || closingSession || !recordedBy}
            onClick={() => handleCloseSession(false)}
            className="min-h-[48px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-white/15 disabled:text-slate-300 text-slate-950 px-4 flex items-center justify-center gap-2 text-xs sm:text-sm font-black transition"
          >
            {closingSession ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            ) : (
              <Lock className="h-4 w-4 shrink-0" />
            )}
            <span>
              {isCurrentLocked
                ? `پرونده جلسه ${sessionNumber.toLocaleString("fa-IR")} بسته است`
                : closingSession
                ? "در حال بستن پرونده..."
                : `ثبت نهایی و بستن پرونده جلسه ${sessionNumber.toLocaleString("fa-IR")}`}
            </span>
          </button>
        </div>
      </section>

      {/* باکس حضور و غیاب کمک‌مربی (فقط برای سرمربی کلاس نمایش داده می‌شود) */}
      {assistantCoach && (
        <section className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-slate-500">
              وضعیت حضور کمک‌مربی در این جلسه
            </div>
            <div className="text-sm font-black text-slate-900 truncate mt-0.5">
              {assistantCoach.name}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={savingAssistantAtt || isCurrentLocked}
              onClick={() => void handleSetAssistantAttendance("present")}
              className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-black border transition disabled:opacity-50 ${
                assistantStatus === "present"
                  ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-400"
              }`}
            >
              {savingAssistantAtt && assistantStatus !== "present" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserCheck className="h-3.5 w-3.5" />
              )}
              <span>حاضر</span>
            </button>

            <button
              type="button"
              disabled={savingAssistantAtt || isCurrentLocked}
              onClick={() => void handleSetAssistantAttendance("absent")}
              className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-black border transition disabled:opacity-50 ${
                assistantStatus === "absent"
                  ? "bg-rose-700 text-white border-rose-700 shadow-sm"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:border-rose-400"
              }`}
            >
              {savingAssistantAtt && assistantStatus !== "absent" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <UserX className="h-3.5 w-3.5" />
              )}
              <span>غایب</span>
            </button>
          </div>
        </section>
      )}

      {closeWarnings.length > 0 && !isCurrentLocked && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 text-xs font-bold text-amber-950 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>{closeWarnings.join(" ")}</span>
          </div>
          <button
            type="button"
            disabled={closingSession}
            onClick={() => handleCloseSession(true)}
            className="min-h-[40px] rounded-xl bg-amber-700 hover:bg-amber-800 text-white px-3.5 text-xs font-black transition"
          >
            با این حال پرونده بسته و قفل شود
          </button>
        </div>
      )}

      {!recordedBy && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-bold text-amber-900 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>
            در حالت دمو یا بدون شناسه کاربری، امکان ثبت حضوروغیاب وجود ندارد.
          </span>
        </div>
      )}

      <section className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200 space-y-3">
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="rounded-xl bg-emerald-50 border border-emerald-100 py-2">
            <div className="text-base font-black text-emerald-700">
              {stats.present.toLocaleString("fa-IR")}
            </div>
            <div className="text-[10px] font-bold text-emerald-800">حاضر</div>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-100 py-2">
            <div className="text-base font-black text-amber-700">
              {stats.late.toLocaleString("fa-IR")}
            </div>
            <div className="text-[10px] font-bold text-amber-800">تأخیر</div>
          </div>
          <div className="rounded-xl bg-rose-50 border border-rose-100 py-2">
            <div className="text-base font-black text-rose-700">
              {stats.absent.toLocaleString("fa-IR")}
            </div>
            <div className="text-[10px] font-bold text-rose-800">غایب</div>
          </div>
          <div className="rounded-xl bg-slate-100 border border-slate-200 py-2">
            <div className="text-base font-black text-slate-800">
              {stats.unmarked.toLocaleString("fa-IR")}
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
            همه ({classAthletes.length.toLocaleString("fa-IR")})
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
            ثبت‌نشده ({stats.unmarked.toLocaleString("fa-IR")})
          </button>

          {stats.unmarked > 0 && !isCurrentLocked && (
            <button
              type="button"
              disabled={bulkSaving || attendanceLoading}
              onClick={handleMarkUnmarkedPresent}
              className="min-h-[44px] w-full sm:w-auto sm:px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 transition"
            >
              {bulkSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserCheck className="h-4 w-4" />
              )}
              <span>ثبت «حاضر» برای همهٔ ثبت‌نشده‌ها</span>
            </button>
          )}
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {infoMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <Check className="h-4 w-4 shrink-0" />
          <span>{infoMsg}</span>
        </div>
      )}

      {attendanceLoading ? (
        <div className="rounded-2xl bg-white border border-slate-200 py-10 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>در حال بارگذاری لیست حضوروغیاب جلسه...</span>
        </div>
      ) : classAthletes.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center text-xs font-bold text-slate-500">
          هنوز ورزشکاری در این کلاس ثبت نشده است.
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
        <div className="space-y-3">
          {visibleAthletes.map((row) => {
            const currentStatus = attendanceMap[row.athlete_id];
            const isSaving = Boolean(savingMap[row.athlete_id]);
            const currentScore = scoreMap[row.athlete_id];
            const currentXp = xpMap[row.athlete_id];
            const isSavingScore = Boolean(savingScoreMap[row.athlete_id]);
            const savedNote = noteMap[row.athlete_id] || "";
            const draftNote = draftNoteMap[row.athlete_id] ?? "";
            const draftPresetId = draftPresetIdMap[row.athlete_id] ?? null;
            const isSavingNote = Boolean(savingNoteMap[row.athlete_id]);
            const isFeedbackOpen = openFeedbackAthleteId === row.athlete_id;

            return (
              <div
                key={row.athlete_id}
                className={`rounded-2xl bg-white p-3.5 border shadow-sm space-y-3 transition ${
                  currentStatus === "present"
                    ? "border-emerald-300"
                    : currentStatus === "late"
                    ? "border-amber-300"
                    : currentStatus === "absent"
                    ? "border-rose-300"
                    : "border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAthlete({
                        id: row.athlete_id,
                        name: row.full_name,
                      })
                    }
                    className="flex items-center gap-3 min-w-0 text-right"
                  >
                    <PlayerAvatar
                      name={row.full_name}
                      avatarUrl={avatarsById[row.athlete_id]}
                    />
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-black text-slate-900 truncate">
                        {row.full_name}
                      </div>
                      {row.readiness_status !== "optimal" && (
                        <span className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span>احتیاط فشار تمرینی</span>
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {(isSaving || isSavingScore || isSavingNote) && (
                      <Loader2 className="h-4 w-4 animate-spin text-slate-400 shrink-0" />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onOpenAthlete({
                          id: row.athlete_id,
                          name: row.full_name,
                        })
                      }
                      className="min-h-[42px] inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 text-xs font-bold text-slate-700 transition"
                    >
                      <User className="h-3.5 w-3.5" />
                      <span>پرونده</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    disabled={isCurrentLocked || isSaving || bulkSaving}
                    onClick={() => handleSetAttendance(row, "present")}
                    className={`min-h-[54px] rounded-xl text-xs sm:text-sm font-black flex flex-col items-center justify-center gap-0.5 border transition active:scale-[0.98] disabled:opacity-60 ${
                      currentStatus === "present"
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                        : "bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Check className="h-4 w-4 shrink-0" />
                      <span>حاضر</span>
                    </span>
                    <span className="text-[10px] font-bold opacity-85">
                      +{XP_RULES.present.toLocaleString("fa-IR")} XP
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isCurrentLocked || isSaving || bulkSaving}
                    onClick={() => handleSetAttendance(row, "late")}
                    className={`min-h-[54px] rounded-xl text-xs sm:text-sm font-black flex flex-col items-center justify-center gap-0.5 border transition active:scale-[0.98] disabled:opacity-60 ${
                      currentStatus === "late"
                        ? "bg-amber-500 text-white border-amber-500 shadow-sm"
                        : "bg-amber-50/70 text-amber-800 border-amber-200 hover:bg-amber-100"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-4 w-4 shrink-0" />
                      <span>تأخیر</span>
                    </span>
                    <span className="text-[10px] font-bold opacity-85">
                      +{XP_RULES.late.toLocaleString("fa-IR")} XP
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isCurrentLocked || isSaving || bulkSaving}
                    onClick={() => handleSetAttendance(row, "absent")}
                    className={`min-h-[54px] rounded-xl text-xs sm:text-sm font-black flex flex-col items-center justify-center gap-0.5 border transition active:scale-[0.98] disabled:opacity-60 ${
                      currentStatus === "absent"
                        ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                        : "bg-rose-50/70 text-rose-800 border-rose-200 hover:bg-rose-100"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <X className="h-4 w-4 shrink-0" />
                      <span>غایب</span>
                    </span>
                    <span className="text-[10px] font-bold opacity-85">
                      {XP_RULES.absent.toLocaleString("fa-IR")} XP
                    </span>
                  </button>
                </div>

                {/* ارزیابی یادگیری محتوای جلسه (۱ تا ۵) و XP */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700">
                    <Sparkles className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                    <span>یادگیری جلسه (هر نمره ۱۰ XP • سقف ۵۰):</span>
                    {currentXp !== undefined && (
                      <span className="rounded-md bg-amber-100 text-amber-900 px-1.5 py-0.5 text-[10px] font-black">
                        +{currentXp.toLocaleString("fa-IR")} XP
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => {
                      const active = currentScore === n;
                      return (
                        <button
                          key={n}
                          type="button"
                          disabled={
                            isCurrentLocked || isSavingScore || !recordedBy
                          }
                          onClick={() => void handleSetLearningScore(row, n)}
                          className={`h-9 w-9 rounded-lg text-xs font-black border transition active:scale-95 disabled:opacity-50 ${
                            active
                              ? "bg-amber-500 text-slate-950 border-amber-500 shadow-sm"
                              : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-amber-50"
                          }`}
                        >
                          {n.toLocaleString("fa-IR")}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* بازخورد کوتاه و دکمه‌های آماده تک‌لمسی برای نمایش در پنل ورزشکار */}
                <div className="space-y-2 pt-1.5 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      if (isFeedbackOpen) {
                        setOpenFeedbackAthleteId(null);
                      } else {
                        setDraftNoteMap((prev) => ({
                          ...prev,
                          [row.athlete_id]: noteMap[row.athlete_id] || "",
                        }));
                        setDraftPresetIdMap((prev) => ({
                          ...prev,
                          [row.athlete_id]:
                            presetIdMap[row.athlete_id] ?? null,
                        }));
                        setOpenFeedbackAthleteId(row.athlete_id);
                      }
                    }}
                    className="w-full flex items-center justify-between gap-2 text-right rounded-xl bg-slate-50 hover:bg-rose-50/70 px-3 py-2 text-[11px] font-bold text-slate-700 transition"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <MessageSquareHeart className="h-3.5 w-3.5 text-rose-800 shrink-0" />
                      <span className="truncate">
                        {savedNote
                          ? `بازخورد ثبت‌شده: ${savedNote}`
                          : "ثبت بازخورد کوتاه برای بازیکن"}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10px] font-black text-rose-800">
                      {isFeedbackOpen
                        ? "بستن"
                        : savedNote
                        ? "ویرایش"
                        : "باز کردن"}
                    </span>
                  </button>

                  {isFeedbackOpen && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
                      {feedbackPresets.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-bold text-slate-500">
                            پیام‌های آماده (با یک لمس انتخاب کنید):
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {feedbackPresets.map((preset) => {
                              const active = draftPresetId === preset.id;
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  disabled={isCurrentLocked || isSavingNote}
                                  onClick={() => {
                                    setDraftNoteMap((prev) => ({
                                      ...prev,
                                      [row.athlete_id]: preset.body,
                                    }));
                                    setDraftPresetIdMap((prev) => ({
                                      ...prev,
                                      [row.athlete_id]: preset.id,
                                    }));
                                  }}
                                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-50 ${getPresetToneClass(
                                    preset.tone,
                                    active
                                  )}`}
                                >
                                  {preset.title}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <textarea
                        rows={2}
                        disabled={isCurrentLocked || isSavingNote || !recordedBy}
                        placeholder="بازخورد کوتاه برای نمایش در کارنامه بازیکن..."
                        value={draftNote}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftNoteMap((prev) => ({
                            ...prev,
                            [row.athlete_id]: val,
                          }));
                          if (!val.trim()) {
                            setDraftPresetIdMap((prev) => ({
                              ...prev,
                              [row.athlete_id]: null,
                            }));
                          }
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-rose-800 disabled:opacity-60"
                      />

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={
                            isCurrentLocked || isSavingNote || !recordedBy
                          }
                          onClick={() => void handleSaveFeedback(row)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3.5 py-2 text-xs font-black transition disabled:opacity-50"
                        >
                          {isSavingNote ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          <span>ذخیره بازخورد</span>
                        </button>

                        {(savedNote || draftNote.trim()) && (
                          <button
                            type="button"
                            disabled={
                              isCurrentLocked || isSavingNote || !recordedBy
                            }
                            onClick={() =>
                              void handleSaveFeedback(row, "", null)
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-white hover:bg-rose-50 border border-slate-300 text-rose-700 px-3 py-2 text-xs font-bold transition disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>پاک کردن</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Link
        href="/dashboard/analytics"
        className="min-h-[50px] rounded-2xl bg-white border border-slate-200 hover:border-rose-300 px-4 flex items-center justify-between text-xs font-extrabold text-slate-700 transition"
      >
        <span className="inline-flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-rose-800" />
          <span>گزارش تحلیلی کلاس و تأیید تکالیف</span>
        </span>
        <ChevronLeft className="h-4 w-4 text-slate-400" />
      </Link>
    </div>
  );
}
