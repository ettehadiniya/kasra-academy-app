"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Award,
  BarChart3,
  ChevronDown,
  Clock,
  Info,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scale,
  ShieldCheck,
  Trash2,
  TrendingUp,
  UserCheck,
} from "lucide-react";

type TestType =
  | "wall_sit"
  | "forearm_plank"
  | "push_up"
  | "bodyweight_squat"
  | "single_leg_balance";

type TestPhase = "baseline" | "midterm" | "final" | "practice";

interface ConditioningTestsTrackerProps {
  athleteId: string;
  actorProfileId: string;
  athleteName?: string;
  termId?: string | null;
  classId?: string | null;
  readOnly?: boolean;
}

interface TestRecord {
  id: string;
  athlete_id: string;
  term_id: string | null;
  class_id: string | null;
  test_type: TestType;
  variant: string;
  metric_unit: "seconds" | "reps";
  metric_value: number;
  phase: TestPhase;
  is_official: boolean;
  record_date: string;
  record_date_jalali: string;
  note: string | null;
  recorded_by: string | null;
  created_at: string;
}

interface TestSummary {
  key: string;
  test_type: TestType;
  variant: string;
  metric_unit: "seconds" | "reps";
  official_count: number;
  practice_count: number;
  official_baseline: {
    value: number;
    record_date: string;
    record_date_jalali: string;
  } | null;
  official_midterm: {
    value: number;
    record_date: string;
    record_date_jalali: string;
  } | null;
  official_final: {
    value: number;
    record_date: string;
    record_date_jalali: string;
  } | null;
  official_latest: {
    value: number;
    record_date: string;
    record_date_jalali: string;
    phase: TestPhase;
  } | null;
  official_best: {
    value: number;
    record_date: string;
    record_date_jalali: string;
    phase: TestPhase;
  } | null;
  practice_best: {
    value: number;
    record_date: string;
    record_date_jalali: string;
  } | null;
  abs_change: number | null;
  growth_pct: number | null;
}

interface BalanceAsymmetry {
  rightValue: number;
  leftValue: number;
  diffSeconds: number;
  diffPct: number;
  weakerSide: "right_leg" | "left_leg" | "balanced";
  source: "official" | "practice";
}

interface TestMeta {
  type: TestType;
  title: string;
  shortTitle: string;
  unit: "seconds" | "reps";
  unitLabel: string;
  timerMode: "stopwatch" | "countdown60";
  variants: Array<{ value: string; label: string }>;
  defaultVariant: string;
  formRule: string;
  safetyNote: string;
}

const TEST_CATALOG: TestMeta[] = [
  {
    type: "wall_sit",
    title: "اسکوات دیوار (Wall Sit)",
    shortTitle: "اسکوات دیوار",
    unit: "seconds",
    unitLabel: "ثانیه",
    timerMode: "stopwatch",
    variants: [{ value: "standard", label: "استاندارد" }],
    defaultVariant: "standard",
    formRule:
      "پشت و سر کامل به دیوار، ران موازی زمین (زاویه حدود ۹۰ درجه زانو و لگن)، دست‌ها جدا از ران‌ها. با بلند شدن لگن یا تکیه دست روی پا تایمر متوقف می‌شود.",
    safetyNote: "نفس را حبس نکنید؛ در صورت درد زانو بلافاصله متوقف شوید.",
  },
  {
    type: "forearm_plank",
    title: "پلانک ساعد (Forearm Plank)",
    shortTitle: "پلانک ساعد",
    unit: "seconds",
    unitLabel: "ثانیه",
    timerMode: "stopwatch",
    variants: [{ value: "standard", label: "استاندارد" }],
    defaultVariant: "standard",
    formRule:
      "بدن در یک خط صاف از سر تا پاشنه، آرنج زیر شانه، بدون گود شدن یا بالا آمدن کمر. پس از اولین تذکر اصلاح فرم، در صورت افت مجدد تست پایان می‌یابد.",
    safetyNote: "دم و بازدم آرام و منظم داشته باشید.",
  },
  {
    type: "push_up",
    title: "شنا سوئدی در ۶۰ ثانیه",
    shortTitle: "شنا ۶۰ ثانیه",
    unit: "reps",
    unitLabel: "تکرار",
    timerMode: "countdown60",
    variants: [
      { value: "wall", label: "روی دیوار / سطح مرتفع" },
      { value: "knee", label: "روی زانو" },
      { value: "standard", label: "استاندارد" },
    ],
    defaultVariant: "knee",
    formRule:
      "کمر صاف، خم شدن آرنج تا پایین آمدن سینه نزدیک زمین و باز شدن کامل دست در بالا. برای مقایسه دقیق، پیشرفت هر نوع اجرا جداگانه سنجیده می‌شود.",
    safetyNote: "تکرارهای ناقص یا با گود شدن کمر شمارش نمی‌شوند.",
  },
  {
    type: "bodyweight_squat",
    title: "اسکوات وزن بدن در ۶۰ ثانیه",
    shortTitle: "اسکوات ۶۰ ثانیه",
    unit: "reps",
    unitLabel: "تکرار",
    timerMode: "countdown60",
    variants: [{ value: "standard", label: "استاندارد" }],
    defaultVariant: "standard",
    formRule:
      "پایین آمدن کنترل‌شده (حدود زاویه ۹۰ درجه زانو)، زانو در راستای پنجه بدون جمع شدن به داخل، ایستادن کامل در هر تکرار.",
    safetyNote: "روی ریتم کنترل‌شده و کیفیت فرود تمرکز کنید نه صرفاً عجله.",
  },
  {
    type: "single_leg_balance",
    title: "تعادل تک‌پا (راست و چپ)",
    shortTitle: "تعادل تک‌پا",
    unit: "seconds",
    unitLabel: "ثانیه",
    timerMode: "stopwatch",
    variants: [
      { value: "right_leg", label: "پای راست" },
      { value: "left_leg", label: "پای چپ" },
    ],
    defaultVariant: "right_leg",
    formRule:
      "ایستادن روی یک پا بدون تماس پای دیگر با زمین یا تکیه به دیوار؛ دست‌ها آزاد یا روی کمر. رکورد پای راست و چپ جداگانه ثبت شود.",
    safetyNote: "در سطح صاف و بدون مانع انجام دهید تا احتمال پیچ‌خوردگی کاهش یابد.",
  },
];

const TEST_META_MAP = new Map<TestType, TestMeta>(
  TEST_CATALOG.map((item) => [item.type, item])
);

const PHASE_LABELS: Record<TestPhase, string> = {
  baseline: "پیش‌آزمون",
  midterm: "میان‌ترم",
  final: "پس‌آزمون",
  practice: "تمرینی",
};

const VARIANT_LABEL_MAP = new Map<string, string>([
  ["standard", "استاندارد"],
  ["wall", "روی دیوار"],
  ["knee", "روی زانو"],
  ["right_leg", "پای راست"],
  ["left_leg", "پای چپ"],
]);

function formatNum(value: number, unit: "seconds" | "reps"): string {
  if (unit === "reps") return Math.round(value).toLocaleString("fa-IR");
  return Number.isInteger(value)
    ? value.toLocaleString("fa-IR")
    : value.toLocaleString("fa-IR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      });
}

function formatShortJalali(ymd: string): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(`${ymd}T12:00:00Z`));
  } catch {
    return ymd.slice(5);
  }
}

export default function ConditioningTestsTracker({
  athleteId,
  actorProfileId,
  athleteName,
  termId,
  classId,
  readOnly = false,
}: ConditioningTestsTrackerProps) {
  const [tests, setTests] = useState<TestRecord[]>([]);
  const [summaries, setSummaries] = useState<TestSummary[]>([]);
  const [asymmetry, setAsymmetry] = useState<BalanceAsymmetry | null>(null);
  const [recorderNames, setRecorderNames] = useState<Record<string, string>>({});
  const [todayTehran, setTodayTehran] = useState<string>("");
  const [canRecordOfficial, setCanRecordOfficial] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isCoach, setIsCoach] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(
    null
  );

  const [selectedType, setSelectedType] = useState<TestType>("wall_sit");
  const [selectedVariant, setSelectedVariant] = useState<string>("standard");
  const [sourceFilter, setSourceFilter] = useState<
    "all" | "official" | "practice"
  >("all");
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showForm, setShowForm] = useState(false);

  // فیلدهای فرم ثبت رکورد
  const [formValue, setFormValue] = useState<string>("");
  const [formDate, setFormDate] = useState<string>("");
  const [formPhase, setFormPhase] = useState<TestPhase>("practice");
  const [formIsOfficial, setFormIsOfficial] = useState<boolean>(false);
  const [formNote, setFormNote] = useState<string>("");

  // کرنومتر / تایمر داخلی
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerElapsedMs, setTimerElapsedMs] = useState(0);
  const timerStartRef = useRef<number | null>(null);
  const timerBaseMsRef = useRef<number>(0);

  const activeMeta = TEST_META_MAP.get(selectedType) || TEST_CATALOG[0];

  const resetTimer = useCallback(() => {
    setTimerRunning(false);
    setTimerElapsedMs(0);
    timerStartRef.current = null;
    timerBaseMsRef.current = 0;
  }, []);

  // هنگام تغییر نوع تست، زیرنسخه و تایمر را هماهنگ کن
  const handleSelectTestType = (type: TestType) => {
    const meta = TEST_META_MAP.get(type)!;
    setSelectedType(type);
    setSelectedVariant(meta.defaultVariant);
    setSelectedPointId(null);
    setFormValue("");
    resetTimer();
  };

  useEffect(() => {
    if (!timerRunning) return;
    const isCountdown = activeMeta.timerMode === "countdown60";
    const intervalId = window.setInterval(() => {
      if (timerStartRef.current === null) return;
      const elapsed =
        timerBaseMsRef.current + (Date.now() - timerStartRef.current);
      if (isCountdown && elapsed >= 60000) {
        setTimerElapsedMs(60000);
        setTimerRunning(false);
        timerStartRef.current = null;
        timerBaseMsRef.current = 60000;
        return;
      }
      setTimerElapsedMs(elapsed);
    }, 100);
    return () => window.clearInterval(intervalId);
  }, [timerRunning, activeMeta.timerMode]);

  const toggleTimer = () => {
    if (timerRunning) {
      const elapsed =
        timerBaseMsRef.current +
        (timerStartRef.current ? Date.now() - timerStartRef.current : 0);
      timerBaseMsRef.current = elapsed;
      timerStartRef.current = null;
      setTimerElapsedMs(elapsed);
      setTimerRunning(false);
    } else {
      if (activeMeta.timerMode === "countdown60" && timerElapsedMs >= 60000) {
        timerBaseMsRef.current = 0;
        setTimerElapsedMs(0);
      }
      timerStartRef.current = Date.now();
      setTimerRunning(true);
    }
  };

  const applyStopwatchToForm = () => {
    const seconds = Math.round((timerElapsedMs / 1000) * 10) / 10;
    if (seconds > 0) {
      setFormValue(String(seconds));
    }
  };

  const loadData = useCallback(
    async (silent = false) => {
      if (!athleteId || !actorProfileId) return;
      if (!silent) setLoading(true);
      try {
        const params = new URLSearchParams({
          actorProfileId,
          athleteId,
        });
        if (termId) params.set("termId", termId);
        const res = await fetch(`/api/conditioning-tests?${params.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || "خطا در دریافت رکوردهای بدنسازی.");
        }

        setTests((data.tests ?? []) as TestRecord[]);
        setSummaries((data.summaries ?? []) as TestSummary[]);
        setAsymmetry((data.balanceAsymmetry ?? null) as BalanceAsymmetry | null);
        setRecorderNames((data.recorderNames ?? {}) as Record<string, string>);

        const tehranDate = String(data.today?.tehranDate || "");
        if (tehranDate) {
          setTodayTehran(tehranDate);
          setFormDate((prev) => prev || tehranDate);
        }

        const officialAllowed = Boolean(data.access?.canRecordOfficial);
        setCanRecordOfficial(officialAllowed);
        setIsAdmin(Boolean(data.access?.isAdmin));
        setIsCoach(Boolean(data.access?.isCoach));
        if (!silent && officialAllowed) {
          setFormIsOfficial(true);
          setFormPhase("baseline");
        }
      } catch (err: unknown) {
        setMsg({
          text: err instanceof Error ? err.message : "خطا در بارگذاری اطلاعات.",
          type: "err",
        });
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [athleteId, actorProfileId, termId]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const summaryMap = useMemo(
    () => new Map(summaries.map((s) => [s.key, s])),
    [summaries]
  );

  const activeSummary =
    summaryMap.get(`${selectedType}::${selectedVariant}`) || null;

  // تمام رکوردهای مربوط به تست + زیرنسخه انتخاب‌شده (قدیم به جدید برای نمودار)
  const variantRecordsAsc = useMemo(
    () =>
      tests
        .filter(
          (r) => r.test_type === selectedType && r.variant === selectedVariant
        )
        .sort(
          (a, b) =>
            a.record_date.localeCompare(b.record_date) ||
            a.created_at.localeCompare(b.created_at)
        ),
    [tests, selectedType, selectedVariant]
  );

  const chartPoints = useMemo(() => {
    if (sourceFilter === "official") {
      return variantRecordsAsc.filter((r) => r.is_official);
    }
    if (sourceFilter === "practice") {
      return variantRecordsAsc.filter((r) => !r.is_official);
    }
    return variantRecordsAsc;
  }, [variantRecordsAsc, sourceFilter]);

  const tableRecordsDesc = useMemo(
    () => [...chartPoints].reverse(),
    [chartPoints]
  );

  const selectedPoint = useMemo(
    () =>
      selectedPointId
        ? chartPoints.find((p) => p.id === selectedPointId) ||
          chartPoints[chartPoints.length - 1] ||
          null
        : chartPoints[chartPoints.length - 1] || null,
    [chartPoints, selectedPointId]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!formValue.trim()) return;
    setBusyId("create");
    setMsg(null);
    try {
      const effectiveOfficial = canRecordOfficial && formIsOfficial;
      const effectivePhase: TestPhase = effectiveOfficial
        ? formPhase === "practice"
          ? "baseline"
          : formPhase
        : "practice";

      const res = await fetch("/api/conditioning-tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          actorProfileId,
          athleteId,
          term_id: termId || undefined,
          class_id: classId || undefined,
          test_type: selectedType,
          variant: selectedVariant,
          metric_value: Number(formValue),
          phase: effectivePhase,
          is_official: effectiveOfficial,
          record_date: formDate || todayTehran,
          note: formNote.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ثبت رکورد.");

      setFormValue("");
      setFormNote("");
      resetTimer();
      setShowForm(false);
      setMsg({
        text: effectiveOfficial
          ? `رکورد رسمی (${PHASE_LABELS[effectivePhase]}) ثبت شد.`
          : "رکورد تمرینی شخصی ثبت شد.",
        type: "ok",
      });
      await loadData(true);
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در ثبت رکورد.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(record: TestRecord) {
    if (
      typeof window !== "undefined" &&
      !window.confirm("این رکورد از تاریخچه ارزیابی حذف شود؟")
    ) {
      return;
    }
    setBusyId(record.id);
    setMsg(null);
    try {
      const res = await fetch("/api/conditioning-tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete",
          actorProfileId,
          athleteId,
          id: record.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در حذف رکورد.");

      if (selectedPointId === record.id) setSelectedPointId(null);
      setMsg({ text: "رکورد با موفقیت حذف شد.", type: "ok" });
      await loadData(true);
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در حذف رکورد.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  // محاسبات هندسی نمودار SVG
  const chartGeometry = useMemo(() => {
    const width = 560;
    const height = 190;
    const padX = 42;
    const padTop = 22;
    const padBottom = 34;
    const plotW = width - padX * 2;
    const plotH = height - padTop - padBottom;

    if (chartPoints.length === 0) {
      return { width, height, padX, padTop, plotW, plotH, points: [], yTicks: [] };
    }

    const vals = chartPoints.map((p) => Number(p.metric_value));
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const minY = Math.max(0, Math.floor(rawMin * 0.8));
    const maxY = Math.max(minY + 5, Math.ceil(rawMax * 1.15));
    const span = maxY - minY;

    const mapped = chartPoints.map((rec, idx) => {
      const x =
        chartPoints.length === 1
          ? padX + plotW / 2
          : padX + (idx / (chartPoints.length - 1)) * plotW;
      const y = padTop + plotH - ((Number(rec.metric_value) - minY) / span) * plotH;
      return { rec, x, y };
    });

    const yTicks = [0, 0.5, 1].map((ratio) => ({
      val: Math.round(minY + span * ratio),
      y: padTop + plotH - ratio * plotH,
    }));

    const officialLine = mapped
      .filter((m) => m.rec.is_official)
      .map((m) => `${m.x},${m.y}`)
      .join(" ");

    const practiceLine = mapped
      .filter((m) => !m.rec.is_official)
      .map((m) => `${m.x},${m.y}`)
      .join(" ");

    const baselineVal = activeSummary?.official_baseline?.value ?? null;
    const baselineY =
      baselineVal !== null && baselineVal >= minY && baselineVal <= maxY
        ? padTop + plotH - ((baselineVal - minY) / span) * plotH
        : null;

    return {
      width,
      height,
      padX,
      padTop,
      plotW,
      plotH,
      points: mapped,
      yTicks,
      officialLine,
      practiceLine,
      baselineY,
      baselineVal,
    };
  }, [chartPoints, activeSummary]);

  const timerDisplay = useMemo(() => {
    const ms =
      activeMeta.timerMode === "countdown60"
        ? Math.max(0, 60000 - timerElapsedMs)
        : timerElapsedMs;
    const totalSec = ms / 1000;
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${secs.toFixed(1).padStart(4, "0")}`;
  }, [activeMeta.timerMode, timerElapsedMs]);

  const canDeleteRow = (rec: TestRecord) => {
    if (readOnly) return false;
    if (isAdmin) return true;
    if (isCoach) return rec.is_official || rec.recorded_by === actorProfileId;
    return !rec.is_official;
  };

  // مقایسه مرحله‌ای پیش‌آزمون ← میان‌ترم ← پس‌آزمون
  const phaseBars = useMemo(() => {
    const items = [
      {
        label: "پیش‌آزمون",
        data: activeSummary?.official_baseline ?? null,
        cls: "bg-slate-500",
      },
      {
        label: "میان‌ترم",
        data: activeSummary?.official_midterm ?? null,
        cls: "bg-amber-500",
      },
      {
        label: "پس‌آزمون",
        data: activeSummary?.official_final ?? null,
        cls: "bg-emerald-500",
      },
    ];
    const maxVal = Math.max(
      1,
      ...items.map((it) => (it.data ? it.data.value : 0))
    );
    return { items, maxVal, hasAny: items.some((i) => i.data !== null) };
  }, [activeSummary]);

  const pbDisplay = activeSummary?.official_best
    ? {
        value: activeSummary.official_best.value,
        label: "بهترین رسمی (PB)",
        sub: activeSummary.official_best.record_date_jalali,
        official: true,
      }
    : activeSummary?.practice_best
    ? {
        value: activeSummary.practice_best.value,
        label: "بهترین تمرینی",
        sub: activeSummary.practice_best.record_date_jalali,
        official: false,
      }
    : null;

  return (
    <section
      dir="rtl"
      className="rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm"
    >
      {/* هدر */}
      <div className="bg-gradient-to-l from-slate-950 via-rose-950 to-slate-900 px-4 sm:px-5 py-3.5 text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center text-amber-300 shrink-0">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-black">
              ارزیابی ۵ تست استاندارد بدنسازی
              {athleteName ? ` — ${athleteName}` : ""}
            </h3>
            <p className="text-[11px] text-slate-300 mt-0.5">
              تفکیک رکوردهای رسمی مربی (پیش‌آزمون، میان‌ترم، پس‌آزمون) از تمرین شخصی در خانه
            </p>
          </div>
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3.5 py-2 text-xs font-black transition"
          >
            <Plus className="h-4 w-4" />
            <span>{showForm ? "بستن فرم" : "ثبت رکورد جدید"}</span>
          </button>
        )}
      </div>

      <div className="p-4 space-y-4">
        {msg && (
          <div
            className={`rounded-xl border px-3 py-2 text-xs font-bold ${
              msg.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-700"
            }`}
          >
            {msg.text}
          </div>
        )}

        {/* تب انتخاب یکی از ۵ تست استاندارد */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {TEST_CATALOG.map((meta) => {
            const isSelected = selectedType === meta.type;
            const defaultSum = summaryMap.get(
              `${meta.type}::${meta.defaultVariant}`
            );
            const anySum =
              defaultSum || summaries.find((s) => s.test_type === meta.type);
            return (
              <button
                key={meta.type}
                type="button"
                onClick={() => handleSelectTestType(meta.type)}
                className={`rounded-xl border px-2.5 py-2 text-right transition ${
                  isSelected
                    ? "bg-slate-900 text-white border-slate-900 shadow-sm"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:border-rose-300"
                }`}
              >
                <div className="text-[11px] font-black truncate">
                  {meta.shortTitle}
                </div>
                <div
                  className={`mt-0.5 text-[10px] font-bold flex items-center justify-between gap-1 ${
                    isSelected ? "text-amber-300" : "text-slate-500"
                  }`}
                >
                  <span>
                    {anySum?.official_best
                      ? `${formatNum(anySum.official_best.value, meta.unit)} ${meta.unitLabel}`
                      : anySum?.practice_best
                      ? `${formatNum(anySum.practice_best.value, meta.unit)} ${meta.unitLabel}*`
                      : "ثبت نشده"}
                  </span>
                  {anySum?.growth_pct !== null &&
                    anySum?.growth_pct !== undefined && (
                      <span
                        className={`rounded px-1 text-[9px] font-black ${
                          anySum.growth_pct >= 0
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-rose-500/20 text-rose-300"
                        }`}
                      >
                        {anySum.growth_pct >= 0 ? "+" : ""}
                        {anySum.growth_pct.toLocaleString("fa-IR")}٪
                      </span>
                    )}
                </div>
              </button>
            );
          })}
        </div>

        {/* انتخاب زیرنسخه (برای شنا و تعادل تک‌پا) + راهنمای فرم */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {activeMeta.variants.length > 1 &&
              activeMeta.variants.map((v) => {
                const active = selectedVariant === v.value;
                return (
                  <button
                    key={v.value}
                    type="button"
                    onClick={() => {
                      setSelectedVariant(v.value);
                      setSelectedPointId(null);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-black border transition ${
                      active
                        ? "bg-rose-900 text-white border-rose-900"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    {v.label}
                  </button>
                );
              })}
            {selectedType === "push_up" && (
              <span className="text-[10px] font-bold text-slate-500">
                (مقایسه رشد فقط درون همان نوع اجرا انجام می‌شود)
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700 transition"
          >
            <Info className="h-3.5 w-3.5 text-rose-800" />
            <span>پروتکل اجرای استاندارد</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${
                showGuide ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>

        {showGuide && (
          <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3 text-xs space-y-1">
            <div className="font-black text-amber-950">{activeMeta.title}</div>
            <p className="text-slate-700 leading-5">{activeMeta.formRule}</p>
            <p className="text-[11px] font-bold text-rose-800">
              نکته ایمنی: {activeMeta.safetyNote}
            </p>
          </div>
        )}

        {/* کارت عدم تقارن مخصوص تعادل تک‌پا */}
        {selectedType === "single_leg_balance" && asymmetry && (
          <div
            className={`rounded-xl border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
              asymmetry.weakerSide === "balanced"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-amber-50 border-amber-200 text-amber-950"
            }`}
          >
            <div className="flex items-center gap-2 font-black">
              <Scale className="h-4 w-4 shrink-0" />
              <span>
                تقارن تعادل تک‌پا (
                {asymmetry.source === "official" ? "رسمی" : "تمرینی"}): راست{" "}
                {formatNum(asymmetry.rightValue, "seconds")}ث — چپ{" "}
                {formatNum(asymmetry.leftValue, "seconds")}ث
              </span>
            </div>
            <span className="font-bold text-[11px]">
              {asymmetry.weakerSide === "balanced"
                ? `تقارن مطلوب ✓ (اختلاف ${asymmetry.diffPct.toLocaleString("fa-IR")}٪)`
                : `اختلاف ${asymmetry.diffPct.toLocaleString("fa-IR")}٪ — ${
                    asymmetry.weakerSide === "right_leg"
                      ? "پای راست نیاز به تمرکز بیشتر دارد"
                      : "پای چپ نیاز به تمرکز بیشتر دارد"
                  }`}
            </span>
          </div>
        )}

        {/* فرم ثبت رکورد جدید + کرنومتر/تایمر داخلی */}
        {showForm && !readOnly && (
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-slate-50 border border-slate-300 p-4 space-y-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-black text-slate-900">
                ثبت رکورد برای: {activeMeta.title} (
                {VARIANT_LABEL_MAP.get(selectedVariant) || selectedVariant})
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black border ${
                  canRecordOfficial && formIsOfficial
                    ? "bg-amber-100 text-amber-950 border-amber-300"
                    : "bg-sky-50 text-sky-900 border-sky-200"
                }`}
              >
                {canRecordOfficial && formIsOfficial ? (
                  <>
                    <ShieldCheck className="h-3 w-3" />
                    <span>تست رسمی مربی</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="h-3 w-3" />
                    <span>تمرین شخصی</span>
                  </>
                )}
              </span>
            </div>

            {/* تایمر / کرنومتر کمکی */}
            <div className="rounded-xl bg-white border border-slate-200 p-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-rose-800" />
                <span className="font-bold text-slate-700">
                  {activeMeta.timerMode === "countdown60"
                    ? "تایمر ۶۰ ثانیه‌ای:"
                    : "کرنومتر اجرا:"}
                </span>
                <span
                  dir="ltr"
                  className={`font-mono text-sm font-black px-2 py-0.5 rounded-lg ${
                    activeMeta.timerMode === "countdown60" &&
                    timerElapsedMs >= 60000
                      ? "bg-rose-100 text-rose-800"
                      : "bg-slate-100 text-slate-900"
                  }`}
                >
                  {timerDisplay}
                </span>
                {activeMeta.timerMode === "countdown60" &&
                  timerElapsedMs >= 60000 && (
                    <span className="text-[11px] font-black text-rose-700">
                      زمان تمام شد! تعداد را وارد کنید.
                    </span>
                  )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleTimer}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-2.5 py-1 text-[11px] font-bold"
                >
                  {timerRunning ? (
                    <>
                      <Pause className="h-3 w-3" />
                      <span>توقف</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3" />
                      <span>شروع</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={resetTimer}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 text-[11px] font-bold"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
                {activeMeta.timerMode === "stopwatch" && timerElapsedMs > 0 && (
                  <button
                    type="button"
                    onClick={applyStopwatchToForm}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-black"
                  >
                    درج در فرم
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <label className="space-y-1">
                <span className="font-bold text-slate-700">
                  مقدار ({activeMeta.unitLabel}) *
                </span>
                <input
                  type="number"
                  dir="ltr"
                  required
                  min={activeMeta.unit === "reps" ? 1 : 0.5}
                  max={activeMeta.unit === "reps" ? 300 : 1800}
                  step={activeMeta.unit === "reps" ? "1" : "0.5"}
                  placeholder={activeMeta.unit === "reps" ? "مثلاً 18" : "مثلاً 35.5"}
                  value={formValue}
                  onChange={(e) => setFormValue(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-black text-left"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700">تاریخ ثبت *</span>
                <input
                  type="date"
                  required
                  max={todayTehran || undefined}
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                />
              </label>

              {canRecordOfficial ? (
                <>
                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">نوع ثبت</span>
                    <select
                      value={formIsOfficial ? "official" : "practice"}
                      onChange={(e) => {
                        const off = e.target.value === "official";
                        setFormIsOfficial(off);
                        setFormPhase(off ? "baseline" : "practice");
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                    >
                      <option value="official">رسمی (زیر نظر مربی)</option>
                      <option value="practice">تمرینی (غیررسمی)</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-bold text-slate-700">مرحله ارزیابی</span>
                    <select
                      disabled={!formIsOfficial}
                      value={formIsOfficial ? formPhase : "practice"}
                      onChange={(e) => setFormPhase(e.target.value as TestPhase)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold disabled:bg-slate-100 disabled:text-slate-500"
                    >
                      {formIsOfficial ? (
                        <>
                          <option value="baseline">پیش‌آزمون (جلسه ۱)</option>
                          <option value="midterm">میان‌ترم (جلسه ۱۲)</option>
                          <option value="final">پس‌آزمون (جلسه ۲۴)</option>
                        </>
                      ) : (
                        <option value="practice">تمرین شخصی</option>
                      )}
                    </select>
                  </label>
                </>
              ) : (
                <div className="sm:col-span-2 flex items-end">
                  <div className="w-full rounded-lg bg-sky-50 border border-sky-200 px-3 py-1.5 text-[11px] font-bold text-sky-900">
                    این رکورد به‌عنوان «تمرین شخصی» ثبت می‌شود و در نمودار کنار رکوردهای رسمی مربی نمایش داده خواهد شد.
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                maxLength={300}
                placeholder="یادداشت کوتاه (مثلاً کیفیت فرم، توقف به‌دلیل لرزش پا و...)"
                value={formNote}
                onChange={(e) => setFormNote(e.target.value)}
                className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                disabled={busyId === "create"}
                className="rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-black transition disabled:opacity-50"
              >
                {busyId === "create" ? "در حال ذخیره..." : "ذخیره رکورد"}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>در حال بارگذاری رکوردهای بدنسازی...</span>
          </div>
        ) : (
          <>
            {/* ۳ کارت KPI خلاصه */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold text-amber-800">
                    {pbDisplay ? pbDisplay.label : "بهترین رکورد (PB)"}
                  </div>
                  <div className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
                    {pbDisplay
                      ? `${formatNum(pbDisplay.value, activeMeta.unit)} ${activeMeta.unitLabel}`
                      : "—"}
                  </div>
                  {pbDisplay && (
                    <div className="text-[10px] text-slate-500">
                      {pbDisplay.sub}
                    </div>
                  )}
                </div>
                <Award className="h-7 w-7 text-amber-500 shrink-0" />
              </div>

              <div className="rounded-xl bg-emerald-50/60 border border-emerald-200 p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold text-emerald-800">
                    رشد رسمی نسبت به پیش‌آزمون
                  </div>
                  <div className="text-base sm:text-lg font-black mt-0.5 flex items-baseline gap-1.5">
                    {activeSummary?.growth_pct !== null &&
                    activeSummary?.growth_pct !== undefined ? (
                      <>
                        <span
                          className={
                            activeSummary.growth_pct >= 0
                              ? "text-emerald-700"
                              : "text-rose-700"
                          }
                        >
                          {activeSummary.growth_pct >= 0 ? "+" : ""}
                          {activeSummary.growth_pct.toLocaleString("fa-IR")}٪
                        </span>
                        <span className="text-[11px] font-bold text-slate-600">
                          (
                          {activeSummary.abs_change !== null &&
                          activeSummary.abs_change >= 0
                            ? "+"
                            : ""}
                          {activeSummary.abs_change !== null
                            ? formatNum(
                                activeSummary.abs_change,
                                activeMeta.unit
                              )
                            : ""}
                          )
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-500 text-sm">
                        نیاز به حداقل ۲ تست رسمی
                      </span>
                    )}
                  </div>
                  {activeSummary?.official_baseline &&
                    activeSummary?.official_latest && (
                      <div className="text-[10px] text-slate-500">
                        از{" "}
                        {formatNum(
                          activeSummary.official_baseline.value,
                          activeMeta.unit
                        )}{" "}
                        به{" "}
                        {formatNum(
                          activeSummary.official_latest.value,
                          activeMeta.unit
                        )}{" "}
                        {activeMeta.unitLabel}
                      </div>
                    )}
                </div>
                <TrendingUp className="h-7 w-7 text-emerald-600 shrink-0" />
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold text-slate-600">
                    تعداد ثبت‌های این تست
                  </div>
                  <div className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
                    {(
                      (activeSummary?.official_count ?? 0) +
                      (activeSummary?.practice_count ?? 0)
                    ).toLocaleString("fa-IR")}{" "}
                    <span className="text-xs font-bold text-slate-500">ثبت</span>
                  </div>
                  <div className="text-[10px] text-slate-500">
                    رسمی:{" "}
                    {(activeSummary?.official_count ?? 0).toLocaleString("fa-IR")}{" "}
                    • تمرینی:{" "}
                    {(activeSummary?.practice_count ?? 0).toLocaleString("fa-IR")}
                  </div>
                </div>
                <BarChart3 className="h-7 w-7 text-rose-800 shrink-0" />
              </div>
            </div>

            {/* نمودار خطی روند پیشرفت (SVG سبک و بدون کتابخانه خارجی) */}
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-black text-slate-900">
                  <BarChart3 className="h-4 w-4 text-rose-800" />
                  <span>
                    نمودار پیشرفت — {activeMeta.shortTitle} (
                    {VARIANT_LABEL_MAP.get(selectedVariant) || selectedVariant})
                  </span>
                </div>

                <div className="flex items-center gap-1 rounded-xl bg-white border border-slate-200 p-0.5 text-[10px] font-black">
                  {(
                    [
                      { k: "all", label: "همه" },
                      { k: "official", label: "فقط رسمی" },
                      { k: "practice", label: "فقط تمرینی" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.k}
                      type="button"
                      onClick={() => {
                        setSourceFilter(f.k);
                        setSelectedPointId(null);
                      }}
                      className={`rounded-lg px-2.5 py-1 transition ${
                        sourceFilter === f.k
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {chartPoints.length === 0 ? (
                <div className="rounded-xl bg-white border border-dashed border-slate-300 py-8 text-center text-xs font-bold text-slate-500">
                  هنوز رکوردی برای نمایش نمودار در این بخش ثبت نشده است.
                </div>
              ) : (
                <>
                  <div dir="ltr" className="w-full overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                      className="w-full min-w-[340px] h-auto"
                    >
                      {/* خطوط راهنمای محور Y */}
                      {chartGeometry.yTicks.map((t, i) => (
                        <g key={i}>
                          <line
                            x1={chartGeometry.padX}
                            x2={chartGeometry.width - chartGeometry.padX}
                            y1={t.y}
                            y2={t.y}
                            stroke="#e2e8f0"
                            strokeWidth="1"
                          />
                          <text
                            x={chartGeometry.padX - 8}
                            y={t.y + 4}
                            textAnchor="end"
                            fontSize="10"
                            fill="#64748b"
                            fontWeight="700"
                          >
                            {t.val.toLocaleString("fa-IR")}
                          </text>
                        </g>
                      ))}

                      {/* خط مبنای پیش‌آزمون */}
                      {chartGeometry.baselineY !== null && (
                        <line
                          x1={chartGeometry.padX}
                          x2={chartGeometry.width - chartGeometry.padX}
                          y1={chartGeometry.baselineY}
                          y2={chartGeometry.baselineY}
                          stroke="#94a3b8"
                          strokeWidth="1"
                          strokeDasharray="4 4"
                        />
                      )}

                      {/* مسیر نقاط تمرینی (خط‌چین آبی) */}
                      {chartGeometry.practiceLine &&
                        chartPoints.filter((p) => !p.is_official).length >= 2 && (
                          <polyline
                            fill="none"
                            stroke="#38bdf8"
                            strokeWidth="2"
                            strokeDasharray="4 4"
                            points={chartGeometry.practiceLine}
                          />
                        )}

                      {/* مسیر نقاط رسمی (خط پیوسته طلایی/کهربایی) */}
                      {chartGeometry.officialLine &&
                        chartPoints.filter((p) => p.is_official).length >= 2 && (
                          <polyline
                            fill="none"
                            stroke="#d97706"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            points={chartGeometry.officialLine}
                          />
                        )}

                      {/* نقاط قابل لمس/کلیک */}
                      {chartGeometry.points.map(({ rec, x, y }) => {
                        const isSel = selectedPoint?.id === rec.id;
                        return (
                          <g
                            key={rec.id}
                            className="cursor-pointer"
                            onClick={() => setSelectedPointId(rec.id)}
                          >
                            <circle cx={x} cy={y} r="14" fill="transparent" />
                            <circle
                              cx={x}
                              cy={y}
                              r={isSel ? 7 : 5}
                              fill={rec.is_official ? "#f59e0b" : "#ffffff"}
                              stroke={rec.is_official ? "#92400e" : "#0284c7"}
                              strokeWidth={isSel ? 3 : 2}
                            />
                            <text
                              x={x}
                              y={y - 11}
                              textAnchor="middle"
                              fontSize="10"
                              fontWeight="800"
                              fill={rec.is_official ? "#92400e" : "#0369a1"}
                            >
                              {formatNum(rec.metric_value, rec.metric_unit)}
                            </text>
                            <text
                              x={x}
                              y={chartGeometry.height - 10}
                              textAnchor="middle"
                              fontSize="9"
                              fontWeight="700"
                              fill="#475569"
                            >
                              {formatShortJalali(rec.record_date)}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  {/* راهنمای رنگ + جزئیات نقطه انتخاب‌شده */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 text-[11px]">
                    <div className="flex items-center gap-3 font-bold text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full bg-amber-500 border border-amber-800" />
                        رسمی مربی
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2.5 w-2.5 rounded-full bg-white border-2 border-sky-600" />
                        تمرینی شخصی
                      </span>
                    </div>

                    {selectedPoint && (
                      <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-1 font-bold text-slate-800">
                        {selectedPoint.record_date_jalali} •{" "}
                        <span className="font-black text-rose-900">
                          {formatNum(
                            selectedPoint.metric_value,
                            selectedPoint.metric_unit
                          )}{" "}
                          {activeMeta.unitLabel}
                        </span>{" "}
                        ({PHASE_LABELS[selectedPoint.phase]})
                        {selectedPoint.note ? ` — ${selectedPoint.note}` : ""}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* نمودار میله‌ای مقایسه ۳ مقطع رسمی ترم */}
            {phaseBars.hasAny && (
              <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-2">
                <div className="text-xs font-black text-slate-800">
                  مقایسه رسمی مراحل ترم ({VARIANT_LABEL_MAP.get(selectedVariant)})
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {phaseBars.items.map((item) => {
                    const pct = item.data
                      ? Math.max(12, Math.round((item.data.value / phaseBars.maxVal) * 100))
                      : 0;
                    return (
                      <div key={item.label} className="space-y-1 text-center">
                        <div className="h-16 flex items-end justify-center bg-slate-50 rounded-lg border border-slate-100 p-1">
                          {item.data ? (
                            <div
                              className={`w-full max-w-[52px] rounded-t-md transition-all duration-500 ${item.cls}`}
                              style={{ height: `${pct}%` }}
                            />
                          ) : (
                            <span className="text-[10px] text-slate-300 self-center">
                              —
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-black text-slate-700">
                          {item.label}
                        </div>
                        <div className="text-[11px] font-black text-slate-900">
                          {item.data
                            ? `${formatNum(item.data.value, activeMeta.unit)} ${activeMeta.unitLabel}`
                            : "ثبت نشده"}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* لیست تاریخچه ثبت‌های این تست */}
            {tableRecordsDesc.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-black text-slate-700">
                  تاریخچه ثبت‌ها ({tableRecordsDesc.length.toLocaleString("fa-IR")})
                </div>
                <div className="space-y-1.5 max-h-60 overflow-y-auto pl-1">
                  {tableRecordsDesc.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${
                              rec.is_official
                                ? "bg-amber-100 text-amber-950 border border-amber-300"
                                : "bg-sky-50 text-sky-900 border border-sky-200"
                            }`}
                          >
                            {PHASE_LABELS[rec.phase]}
                          </span>
                          <span className="font-black text-slate-900">
                            {formatNum(rec.metric_value, rec.metric_unit)}{" "}
                            {activeMeta.unitLabel}
                          </span>
                          <span className="text-[11px] font-bold text-slate-500">
                            • {rec.record_date_jalali}
                          </span>
                          {rec.recorded_by && recorderNames[rec.recorded_by] && (
                            <span className="text-[10px] text-slate-400">
                              (ثبت: {recorderNames[rec.recorded_by]})
                            </span>
                          )}
                        </div>
                        {rec.note && (
                          <div className="text-[11px] text-slate-600 truncate">
                            {rec.note}
                          </div>
                        )}
                      </div>

                      {canDeleteRow(rec) && (
                        <button
                          type="button"
                          disabled={busyId === rec.id}
                          onClick={() => void handleDelete(rec)}
                          title="حذف رکورد"
                          className="rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-500 hover:text-rose-700 p-1.5 transition disabled:opacity-50"
                        >
                          {busyId === rec.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
