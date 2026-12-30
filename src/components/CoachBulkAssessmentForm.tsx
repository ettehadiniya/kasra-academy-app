"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Activity,
  CheckCircle2,
  ClipboardList,
  Clock,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Save,
  Target,
  Users,
} from "lucide-react";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Mode = "conditioning" | "shooting";
type Phase = "baseline" | "midterm" | "final" | "practice";

type CondTestType =
  | "wall_sit"
  | "forearm_plank"
  | "push_up"
  | "bodyweight_squat"
  | "single_leg_balance";

type ShotType =
  | "form_shooting"
  | "free_throw"
  | "five_spot"
  | "mid_range"
  | "three_point"
  | "layup";

interface CoachBulkAssessmentFormProps {
  actorProfileId?: string | null;
  selectedClassCode?: string;
}

interface ClassOption {
  id: string;
  class_code: string;
  title: string;
  term_id: string | null;
}

interface RosterAthlete {
  athlete_id: string;
  full_name: string;
}

interface RowDraft {
  value: string; // برای بدنسازی (ثانیه/تکرار) یا تعداد گل در شوت
  attempt: string; // فقط برای شوت
  note: string;
  status?: "idle" | "saved" | "error";
  error?: string;
}

const COND_TESTS: Array<{
  type: CondTestType;
  label: string;
  unit: "seconds" | "reps";
  unitLabel: string;
  countdown60: boolean;
  variants: Array<{ value: string; label: string }>;
}> = [
  {
    type: "wall_sit",
    label: "اسکوات دیوار",
    unit: "seconds",
    unitLabel: "ثانیه",
    countdown60: false,
    variants: [{ value: "standard", label: "استاندارد" }],
  },
  {
    type: "forearm_plank",
    label: "پلانک ساعد",
    unit: "seconds",
    unitLabel: "ثانیه",
    countdown60: false,
    variants: [{ value: "standard", label: "استاندارد" }],
  },
  {
    type: "push_up",
    label: "شنا ۶۰ ثانیه",
    unit: "reps",
    unitLabel: "تکرار",
    countdown60: true,
    variants: [
      { value: "knee", label: "روی زانو" },
      { value: "wall", label: "روی دیوار" },
      { value: "standard", label: "استاندارد" },
    ],
  },
  {
    type: "bodyweight_squat",
    label: "اسکوات ۶۰ ثانیه",
    unit: "reps",
    unitLabel: "تکرار",
    countdown60: true,
    variants: [{ value: "standard", label: "استاندارد" }],
  },
  {
    type: "single_leg_balance",
    label: "تعادل تک‌پا",
    unit: "seconds",
    unitLabel: "ثانیه",
    countdown60: false,
    variants: [
      { value: "right_leg", label: "پای راست" },
      { value: "left_leg", label: "پای چپ" },
    ],
  },
];

const SHOT_TESTS: Array<{
  type: ShotType;
  label: string;
  defaultAttempt: number;
  countdown60: boolean;
  variants: Array<{ value: string; label: string }>;
}> = [
  {
    type: "free_throw",
    label: "پنالتی",
    defaultAttempt: 10,
    countdown60: false,
    variants: [{ value: "standard", label: "استاندارد" }],
  },
  {
    type: "form_shooting",
    label: "شوت فرم",
    defaultAttempt: 10,
    countdown60: false,
    variants: [{ value: "standard", label: "استاندارد" }],
  },
  {
    type: "five_spot",
    label: "۵ نقطه",
    defaultAttempt: 25,
    countdown60: false,
    variants: [{ value: "standard", label: "استاندارد" }],
  },
  {
    type: "mid_range",
    label: "میدرنج",
    defaultAttempt: 10,
    countdown60: false,
    variants: [
      { value: "standard", label: "ثابت / پس از پاس" },
      { value: "off_dribble", label: "پس از دریبل" },
    ],
  },
  {
    type: "three_point",
    label: "سه‌امتیازی",
    defaultAttempt: 10,
    countdown60: false,
    variants: [{ value: "standard", label: "استاندارد" }],
  },
  {
    type: "layup",
    label: "لی‌آپ / مایکن",
    defaultAttempt: 20,
    countdown60: false,
    variants: [
      { value: "both_hands", label: "هر دو دست" },
      { value: "right_hand", label: "دست راست" },
      { value: "left_hand", label: "دست چپ" },
      { value: "mikan_60s", label: "مایکن ۶۰ ثانیه" },
    ],
  },
];

function getTehranToday(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export default function CoachBulkAssessmentForm({
  actorProfileId,
  selectedClassCode,
}: CoachBulkAssessmentFormProps) {
  const [resolvedActorId, setResolvedActorId] = useState<string>("");
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [activeClassId, setActiveClassId] = useState<string>("");
  const [roster, setRoster] = useState<RosterAthlete[]>([]);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);

  const [mode, setMode] = useState<Mode>("conditioning");
  const [condType, setCondType] = useState<CondTestType>("wall_sit");
  const [condVariant, setCondVariant] = useState<string>("standard");
  const [shotType, setShotType] = useState<ShotType>("free_throw");
  const [shotVariant, setShotVariant] = useState<string>("standard");
  const [defaultAttempt, setDefaultAttempt] = useState<number>(10);

  const [phase, setPhase] = useState<Phase>("baseline");
  const [recordDate, setRecordDate] = useState<string>(() => getTehranToday());
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(
    null
  );

  // تایمر ۶۰ ثانیه‌ای مشترک کلاس
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startRef = useRef<number | null>(null);
  const baseMsRef = useRef<number>(0);

  useEffect(() => {
    if (actorProfileId && UUID_REGEX.test(actorProfileId)) {
      setResolvedActorId(actorProfileId);
      return;
    }
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem("kasra_user");
      const parsed = raw ? JSON.parse(raw) : null;
      if (typeof parsed?.id === "string" && UUID_REGEX.test(parsed.id)) {
        setResolvedActorId(parsed.id);
      }
    } catch {
      // نادیده گرفتن خطای localStorage
    }
  }, [actorProfileId]);

  const activeCondMeta =
    COND_TESTS.find((t) => t.type === condType) || COND_TESTS[0];
  const activeShotMeta =
    SHOT_TESTS.find((t) => t.type === shotType) || SHOT_TESTS[0];
  const isMikanTimed = shotType === "layup" && shotVariant === "mikan_60s";
  const showCountdown60 =
    mode === "conditioning" ? activeCondMeta.countdown60 : isMikanTimed;

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      if (startRef.current === null) return;
      const ms = baseMsRef.current + (Date.now() - startRef.current);
      if (ms >= 60000) {
        setElapsedMs(60000);
        setTimerRunning(false);
        startRef.current = null;
        baseMsRef.current = 60000;
        return;
      }
      setElapsedMs(ms);
    }, 100);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const resetTimer = () => {
    setTimerRunning(false);
    setElapsedMs(0);
    startRef.current = null;
    baseMsRef.current = 0;
  };

  const toggleTimer = () => {
    if (timerRunning) {
      const ms =
        baseMsRef.current +
        (startRef.current ? Date.now() - startRef.current : 0);
      baseMsRef.current = ms;
      startRef.current = null;
      setElapsedMs(ms);
      setTimerRunning(false);
    } else {
      if (elapsedMs >= 60000) {
        baseMsRef.current = 0;
        setElapsedMs(0);
      }
      startRef.current = Date.now();
      setTimerRunning(true);
    }
  };

  const timerLabel = useMemo(() => {
    const rem = Math.max(0, 60000 - elapsedMs) / 1000;
    return `00:${rem.toFixed(1).padStart(4, "0")}`;
  }, [elapsedMs]);

  // دریافت کلاس‌های مجاز مربی (یا همه کلاس‌ها برای مدیر)
  useEffect(() => {
    if (!resolvedActorId) {
      setLoadingClasses(false);
      return;
    }
    let cancelled = false;

    async function loadClasses() {
      setLoadingClasses(true);
      try {
        const { data: prof } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", resolvedActorId)
          .maybeSingle();

        const role = String(prof?.role || "").toLowerCase();
        const isAdmin = role === "admin" || role === "manager";

        let q = supabase
          .from("classes")
          .select("id, class_code, title, term_id");

        if (!isAdmin) {
          q = q.or(
            `coach_id.eq.${resolvedActorId},assistant_coach_id.eq.${resolvedActorId}`
          );
        }

        const { data } = await q;
        if (cancelled) return;

        const list = ((data ?? []) as ClassOption[]).sort((a, b) =>
          String(a.class_code || "").localeCompare(
            String(b.class_code || ""),
            "fa",
            { numeric: true }
          )
        );
        setClasses(list);

        const preferred =
          selectedClassCode &&
          list.find((c) => c.class_code === selectedClassCode)?.id;
        setActiveClassId((prev) =>
          prev && list.some((c) => c.id === prev)
            ? prev
            : preferred || list[0]?.id || ""
        );
      } finally {
        if (!cancelled) setLoadingClasses(false);
      }
    }

    void loadClasses();
    return () => {
      cancelled = true;
    };
  }, [resolvedActorId, selectedClassCode]);

  // دریافت ورزشکاران فعال کلاس انتخاب‌شده
  const loadRoster = useCallback(
    async (classId: string) => {
      if (!classId) {
        setRoster([]);
        return;
      }
      setLoadingRoster(true);
      setMsg(null);
      try {
        const { data: enrRows } = await supabase
          .from("enrollments")
          .select("athlete_id")
          .eq("class_id", classId)
          .eq("enrollment_status", "active");

        const ids = Array.from(
          new Set(
            ((enrRows ?? []) as Array<{ athlete_id: string | null }>)
              .map((r) => r.athlete_id)
              .filter((id): id is string => Boolean(id))
          )
        );

        if (ids.length === 0) {
          setRoster([]);
          setDrafts({});
          return;
        }

        const { data: profs } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", ids);

        const players = ((profs ?? []) as Array<{
          id: string;
          full_name: string | null;
        }>)
          .map((p) => ({
            athlete_id: p.id,
            full_name: p.full_name || "ورزشکار",
          }))
          .sort((a, b) => a.full_name.localeCompare(b.full_name, "fa"));

        setRoster(players);
        setDrafts({});
      } finally {
        setLoadingRoster(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadRoster(activeClassId);
  }, [activeClassId, loadRoster]);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === activeClassId) || null,
    [classes, activeClassId]
  );

  const filledCount = useMemo(
    () =>
      roster.filter((a) => (drafts[a.athlete_id]?.value ?? "").trim() !== "")
        .length,
    [roster, drafts]
  );

  function updateRow(athleteId: string, patch: Partial<RowDraft>) {
    setDrafts((prev) => {
      const cur = prev[athleteId] ?? {
        value: "",
        attempt: String(defaultAttempt),
        note: "",
        status: "idle",
      };
      return {
        ...prev,
        [athleteId]: { ...cur, ...patch, status: "idle", error: undefined },
      };
    });
  }

  function applyDefaultAttemptToAll(val: number) {
    setDefaultAttempt(val);
    setDrafts((prev) => {
      const next = { ...prev };
      for (const a of roster) {
        const cur = next[a.athlete_id] ?? {
          value: "",
          attempt: String(val),
          note: "",
          status: "idle",
        };
        next[a.athlete_id] = { ...cur, attempt: String(val) };
      }
      return next;
    });
  }

  async function handleSaveAll() {
    if (!resolvedActorId || !activeClassId || filledCount === 0) return;
    setSubmitting(true);
    setMsg(null);

    let okCount = 0;
    let errCount = 0;
    const isOfficial = phase !== "practice";

    for (const athlete of roster) {
      const row = drafts[athlete.athlete_id];
      const rawVal = (row?.value ?? "").trim();
      if (!rawVal) continue;

      try {
        if (mode === "conditioning") {
          const res = await fetch("/api/conditioning-tests", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "create",
              actorProfileId: resolvedActorId,
              athleteId: athlete.athlete_id,
              term_id: activeClass?.term_id || undefined,
              class_id: activeClassId,
              test_type: condType,
              variant: condVariant,
              metric_value: Number(rawVal),
              phase,
              is_official: isOfficial,
              record_date: recordDate,
              note: row?.note?.trim() || null,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data?.error || "خطا در ثبت");
        } else {
          const made = Number(rawVal);
          const attempt = isMikanTimed
            ? Math.max(1, made)
            : Number(row?.attempt || defaultAttempt);

          const res = await fetch("/api/shooting-logs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "create",
              actorProfileId: resolvedActorId,
              athleteId: athlete.athlete_id,
              term_id: activeClass?.term_id || undefined,
              class_id: activeClassId,
              shot_type: shotType,
              variant: shotVariant,
              made_count: made,
              attempt_count: attempt,
              phase,
              is_official: isOfficial,
              record_date: recordDate,
              note: row?.note?.trim() || null,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data?.error || "خطا در ثبت");
        }

        okCount += 1;
        setDrafts((prev) => ({
          ...prev,
          [athlete.athlete_id]: {
            ...(prev[athlete.athlete_id] ?? {
              value: "",
              attempt: String(defaultAttempt),
              note: "",
            }),
            value: "",
            note: "",
            status: "saved",
            error: undefined,
          },
        }));
      } catch (err: unknown) {
        errCount += 1;
        setDrafts((prev) => ({
          ...prev,
          [athlete.athlete_id]: {
            ...(prev[athlete.athlete_id] ?? {
              value: rawVal,
              attempt: String(defaultAttempt),
              note: "",
            }),
            status: "error",
            error: err instanceof Error ? err.message : "خطا",
          },
        }));
      }
    }

    setSubmitting(false);
    if (errCount === 0) {
      setMsg({
        text: `رکورد ${okCount.toLocaleString("fa-IR")} ورزشکار با موفقیت ثبت شد.`,
        type: "ok",
      });
    } else {
      setMsg({
        text: `${okCount.toLocaleString("fa-IR")} رکورد ثبت شد و ${errCount.toLocaleString("fa-IR")} مورد خطا داشت (موارد قرمز را بررسی کنید).`,
        type: "err",
      });
    }
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm"
    >
      {/* هدر */}
      <div className="bg-gradient-to-l from-slate-950 via-rose-950 to-slate-900 px-4 sm:px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center text-amber-300 shrink-0">
            <ClipboardList className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-black">
              ثبت سریع گروهی رکوردهای کلاس
            </h3>
            <p className="text-[11px] text-slate-300 mt-0.5">
              ارزیابی ۵ تست بدنسازی یا رکورد شوت کل کلاس در یک صفحه
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1 text-xs font-black">
          <button
            type="button"
            onClick={() => {
              setMode("conditioning");
              setDrafts({});
              resetTimer();
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
              mode === "conditioning"
                ? "bg-amber-400 text-slate-950"
                : "text-slate-200 hover:bg-white/10"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>بدنسازی</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("shooting");
              setDrafts({});
              resetTimer();
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 transition ${
              mode === "shooting"
                ? "bg-amber-400 text-slate-950"
                : "text-slate-200 hover:bg-white/10"
            }`}
          >
            <Target className="h-3.5 w-3.5" />
            <span>شوت</span>
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4 text-xs">
        {loadingClasses ? (
          <div className="flex items-center justify-center gap-2 py-8 text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>در حال بارگذاری کلاس‌ها...</span>
          </div>
        ) : classes.length === 0 ? (
          <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-4 text-center text-slate-500 font-bold">
            کلاس فعالی برای ثبت گروهی یافت نشد.
          </div>
        ) : (
          <>
            {/* تنظیمات بالای فرم */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <label className="space-y-1">
                <span className="font-bold text-slate-600">کلاس</span>
                <select
                  value={activeClassId}
                  onChange={(e) => setActiveClassId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 font-black"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      کد {c.class_code} — {c.title}
                    </option>
                  ))}
                </select>
              </label>

              {mode === "conditioning" ? (
                <>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-600">نوع تست</span>
                    <select
                      value={condType}
                      onChange={(e) => {
                        const nextType = e.target.value as CondTestType;
                        const meta = COND_TESTS.find((t) => t.type === nextType)!;
                        setCondType(nextType);
                        setCondVariant(meta.variants[0].value);
                        setDrafts({});
                        resetTimer();
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-bold"
                    >
                      {COND_TESTS.map((t) => (
                        <option key={t.type} value={t.type}>
                          {t.label} ({t.unitLabel})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold text-slate-600">نسخه اجرا</span>
                    <select
                      value={condVariant}
                      onChange={(e) => {
                        setCondVariant(e.target.value);
                        setDrafts({});
                      }}
                      disabled={activeCondMeta.variants.length <= 1}
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-bold disabled:bg-slate-100"
                    >
                      {activeCondMeta.variants.map((v) => (
                        <option key={v.value} value={v.value}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              ) : (
                <>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-600">نوع شوت</span>
                    <select
                      value={shotType}
                      onChange={(e) => {
                        const nextType = e.target.value as ShotType;
                        const meta = SHOT_TESTS.find((t) => t.type === nextType)!;
                        setShotType(nextType);
                        setShotVariant(meta.variants[0].value);
                        applyDefaultAttemptToAll(meta.defaultAttempt);
                        setDrafts({});
                        resetTimer();
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-bold"
                    >
                      {SHOT_TESTS.map((t) => (
                        <option key={t.type} value={t.type}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold text-slate-600">حالت اجرا</span>
                    <select
                      value={shotVariant}
                      onChange={(e) => {
                        setShotVariant(e.target.value);
                        setDrafts({});
                        resetTimer();
                      }}
                      disabled={activeShotMeta.variants.length <= 1}
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-bold disabled:bg-slate-100"
                    >
                      {activeShotMeta.variants.map((v) => (
                        <option key={v.value} value={v.value}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="font-bold text-slate-600">مرحله</span>
                  <select
                    value={phase}
                    onChange={(e) => setPhase(e.target.value as Phase)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2 font-bold"
                  >
                    <option value="baseline">پیش‌آزمون</option>
                    <option value="midterm">میان‌ترم</option>
                    <option value="final">پس‌آزمون</option>
                    <option value="practice">تمرینی</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-600">تاریخ</span>
                  <input
                    type="date"
                    max={getTehranToday()}
                    value={recordDate}
                    onChange={(e) => setRecordDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-1.5 py-2 font-bold text-[11px]"
                  />
                </label>
              </div>
            </div>

            {/* نوار کمکی: تعداد شوت پیش‌فرض + تایمر ۶۰ ثانیه‌ای */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 p-2.5">
              {mode === "shooting" && !isMikanTimed ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-slate-600">
                    تعداد اقدام پیش‌فرض کلاس:
                  </span>
                  {[10, 20, 25, 50].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => applyDefaultAttemptToAll(cnt)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-black border transition ${
                        defaultAttempt === cnt
                          ? "bg-slate-900 text-amber-300 border-slate-900"
                          : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                      }`}
                    >
                      {cnt.toLocaleString("fa-IR")} شوت
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 font-bold text-slate-600">
                  <Users className="h-4 w-4 text-rose-800" />
                  <span>
                    اعضای فعال: {roster.length.toLocaleString("fa-IR")} نفر
                  </span>
                </div>
              )}

              {showCountdown60 && (
                <div className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-rose-800" />
                  <span
                    dir="ltr"
                    className={`font-mono text-xs font-black px-2 py-0.5 rounded-lg ${
                      elapsedMs >= 60000
                        ? "bg-rose-100 text-rose-800"
                        : "bg-white border border-slate-200 text-slate-900"
                    }`}
                  >
                    {timerLabel}
                  </span>
                  <button
                    type="button"
                    onClick={toggleTimer}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 text-white px-2 py-1 text-[11px] font-bold"
                  >
                    {timerRunning ? (
                      <Pause className="h-3 w-3" />
                    ) : (
                      <Play className="h-3 w-3" />
                    )}
                    <span>{timerRunning ? "توقف" : "۶۰ ثانیه"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetTimer}
                    className="rounded-lg bg-white border border-slate-200 p-1 text-slate-600 hover:bg-slate-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {msg && (
              <div
                className={`rounded-xl border px-3 py-2 font-bold ${
                  msg.type === "ok"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-rose-50 border-rose-200 text-rose-700"
                }`}
              >
                {msg.text}
              </div>
            )}

            {/* جدول ثبت سریع اعضای کلاس */}
            {loadingRoster ? (
              <div className="flex items-center justify-center gap-2 py-8 text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>در حال دریافت لیست اعضای کلاس...</span>
              </div>
            ) : roster.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-5 text-center text-slate-500 font-bold">
                ورزشکار فعالی در این کلاس ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="max-h-[420px] overflow-y-auto space-y-1.5 pl-1">
                  {roster.map((athlete, idx) => {
                    const row = drafts[athlete.athlete_id] ?? {
                      value: "",
                      attempt: String(defaultAttempt),
                      note: "",
                      status: "idle",
                    };
                    return (
                      <div
                        key={athlete.athlete_id}
                        className={`rounded-xl border p-2.5 flex flex-wrap items-center gap-2 transition ${
                          row.status === "saved"
                            ? "bg-emerald-50/70 border-emerald-300"
                            : row.status === "error"
                            ? "bg-rose-50/70 border-rose-300"
                            : "bg-white border-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-[150px] flex-1">
                          <span className="h-6 w-6 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-black flex items-center justify-center shrink-0">
                            {(idx + 1).toLocaleString("fa-IR")}
                          </span>
                          <span className="font-black text-slate-900 truncate">
                            {athlete.full_name}
                          </span>
                          {row.status === "saved" && (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          )}
                        </div>

                        <div className="flex items-center gap-1.5" dir="ltr">
                          <input
                            type="number"
                            min={0}
                            step={
                              mode === "conditioning" &&
                              activeCondMeta.unit === "seconds"
                                ? "0.5"
                                : "1"
                            }
                            placeholder={
                              mode === "conditioning"
                                ? activeCondMeta.unitLabel
                                : "گل"
                            }
                            value={row.value}
                            onChange={(e) =>
                              updateRow(athlete.athlete_id, {
                                value: e.target.value,
                              })
                            }
                            className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center font-black"
                          />
                          {mode === "shooting" && !isMikanTimed && (
                            <>
                              <span className="text-slate-400 font-bold">/</span>
                              <input
                                type="number"
                                min={1}
                                max={500}
                                value={row.attempt}
                                onChange={(e) =>
                                  updateRow(athlete.athlete_id, {
                                    attempt: e.target.value,
                                  })
                                }
                                className="w-16 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-center font-bold text-slate-700"
                              />
                            </>
                          )}
                        </div>

                        <input
                          type="text"
                          placeholder="یادداشت کوتاه (اختیاری)"
                          value={row.note}
                          onChange={(e) =>
                            updateRow(athlete.athlete_id, {
                              note: e.target.value,
                            })
                          }
                          className="w-full sm:w-40 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px]"
                        />

                        {row.error && (
                          <div className="w-full text-[10px] font-bold text-rose-700">
                            {row.error}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* دکمه ذخیره یکجا */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <span className="text-[11px] font-bold text-slate-500">
                    {filledCount > 0
                      ? `${filledCount.toLocaleString("fa-IR")} ردیف آماده ثبت است (ردیف‌های خالی ذخیره نمی‌شوند).`
                      : "برای ثبت، عدد مربوط به یک یا چند ورزشکار را وارد کنید."}
                  </span>
                  <button
                    type="button"
                    disabled={submitting || filledCount === 0}
                    onClick={() => void handleSaveAll()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-5 py-2.5 text-xs font-black transition disabled:opacity-50"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>
                      {submitting
                        ? "در حال ثبت گروهی..."
                        : `ثبت گروهی (${filledCount.toLocaleString("fa-IR")})`}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
