"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Activity,
  Camera,
  Upload,
  Play,
  Pause,
  RotateCcw,
  Send,
  Save,
  Archive,
  Trash2,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  UserCheck,
  SlidersHorizontal,
  FileJson,
  FileSpreadsheet,
  FlaskConical,
} from "lucide-react";

interface AthleteOption {
  id: string;
  full_name: string;
}

interface Point {
  x: number;
  y: number;
  visibility?: number;
}

interface SagSample {
  tMs: number;
  t: number;
  knee: number;
  hip: number;
  elbow: number;
  wrist: number;
  neck: number;
  headSwayCm: number;
  vKnee: number;
  vHip: number;
  vElbow: number;
  vWrist: number;
  wrY: number;
  elY: number;
  shY: number;
}

interface FrSample {
  t: number;
  flare: number;
  shoulderTilt: number;
}

interface MetricItem {
  key:
    | "kneeLoad"
    | "kineticChain"
    | "elbowFlare"
    | "wristSnap"
    | "headNeck"
    | "tempo";
  label: string;
  weight: number;
  value: string;
  num: number;
  range: string;
  delta: number;
  score: number;
  active: boolean;
}

interface PhaseItem {
  name: string;
  startMs: number;
  endMs: number;
  durationMs: number;
  key: string;
  status: string;
  color: string;
}

interface ProtocolReport {
  protocolVersion: "v1.0";
  date: string;
  isSynthetic: boolean;
  metadata: {
    playerName: string;
    heightCm: number;
    ageGroup: string;
    dominantHand: "right" | "left";
    distance: "FT" | "2PT" | "3PT";
    fatigue: "Fresh" | "Mid" | "Fatigued";
  };
  coveragePct: number;
  coverageLabel: string;
  confidencePct: number;
  totalScore: number;
  metrics: MetricItem[];
  phases: PhaseItem[];
  priorityIssues: Array<MetricItem & { weightedDrop: number }>;
  correctiveDrill: { name: string; sets: string; target: string } | null;
}

interface MotionAnalysisRow {
  id: string;
  athlete_id: string;
  coach_id: string | null;
  analysis_type: string;
  title: string;
  snapshot_url: string | null;
  overall_score: number | null;
  coach_report: string | null;
  parent_report: string | null;
  status: "draft" | "sent" | "archived";
  record_date_jalali: string | null;
  created_at: string;
}

const AGE_ADJUST: Record<
  string,
  {
    kneePad: number;
    wristPad: number;
    neckMax: number;
    swayMax: number;
    tempoMaxPad: number;
  }
> = {
  U10: { kneePad: 10, wristPad: 10, neckMax: 18, swayMax: 7.5, tempoMaxPad: 0.25 },
  U12: { kneePad: 8, wristPad: 8, neckMax: 16, swayMax: 6.5, tempoMaxPad: 0.2 },
  U14: { kneePad: 5, wristPad: 5, neckMax: 15, swayMax: 5.5, tempoMaxPad: 0.15 },
  U17: { kneePad: 2, wristPad: 2, neckMax: 14, swayMax: 5.0, tempoMaxPad: 0.08 },
  PRO: { kneePad: 0, wristPad: 0, neckMax: 13, swayMax: 4.5, tempoMaxPad: 0.0 },
};

const DIST_ADJUST: Record<
  "FT" | "2PT" | "3PT",
  { kneeDelta: number; tempoPad: number }
> = {
  FT: { kneeDelta: 3, tempoPad: 0.05 },
  "2PT": { kneeDelta: 0, tempoPad: 0.0 },
  "3PT": { kneeDelta: -4, tempoPad: 0.08 },
};

const CORRECTIVE_DRILLS: Record<
  MetricItem["key"],
  { name: string; sets: string; target: string; parentSummary: string }
> = {
  kneeLoad: {
    name: "Pause-Dip Energy Load (مکث کنترل‌شده در بارگذاری زانو)",
    sets: "۴ ست × ۶ تکرار",
    target:
      "تثبیت زاویه داخلی زانو دقیقاً در بازه مرجع پیش از آغاز باز شدن لگن و آرنج.",
    parentSummary:
      "تمرکز این هفته روی تنظیم میزان خم شدن زانو پیش از پرش است تا شوت نرم‌تر و کم‌زحمت‌تر شود.",
  },
  kineticChain: {
    name: "One-Motion Rhythm Flow (توالی پیوسته پا ← لگن ← آرنج ← مچ)",
    sets: "۴ ست × ۸ تکرار (بدون مکث در Set Point)",
    target:
      "برقراری ترتیب زمانی صحیح اوج سرعت زاویه‌ای (زانو ← لگن ← آرنج ← مچ).",
    parentSummary:
      "هدف تمرین این هفته هماهنگی بهتر میان حرکت پاها و دست‌ها است تا انتقال نیرو در شوت یک‌تکه و روان شود.",
  },
  elbowFlare: {
    name: "Wall-Aligned Form Shooting (هم‌راستایی محور شانه-آرنج)",
    sets: "۳ ست × ۱۰ تکرار با فاصله ۱.۵ متری",
    target: "کاهش انحراف جانبی آرنج در نمای فرانتال به زیر ۱۰ درجه.",
    parentSummary:
      "روی قرارگیری مستقیم آرنج زیر توپ کار می‌کنیم تا شوت‌ها دقیق‌تر و مستقیم‌تر به سمت حلقه بروند.",
  },
  wristSnap: {
    name: "Quick-Release Wall Wrist Snap (بارگذاری و اسنپ مچ)",
    sets: "۴ ست × ۱۰ تکرار",
    target:
      "رساندن اکستنشن بارگذاری مچ به بازه مرجع و حفظ فلکشن فالو-ترو تا ۰.۳ ثانیه.",
    parentSummary:
      "این هفته روی ضربه نرم و کامل مچ دست در لحظه رهاسازی توپ تمرکز می‌کنیم تا قوس شوت بهتر شود.",
  },
  headNeck: {
    name: "Quiet-Eye Anchor Shot (تثبیت سر و خط دید)",
    sets: "۳ ست × ۸ تکرار",
    target:
      "حفظ زاویه گردن در محدوده ایمن و کاهش جابه‌جایی افقی سر هنگام پرش و رهاسازی.",
    parentSummary:
      "تمرین این هفته روی حفظ تعادل سر و نگاه ثابت به حلقه است تا تمرکز و دقت شوت بالاتر برود.",
  },
  tempo: {
    name: "Catch-to-Release Metronome (زمان‌بندی سریع و یکنواخت)",
    sets: "۳ ست × ۱۰ تکرار با کرنومتر مربی",
    target: "تثبیت مدت زمان Load → Release درون بازه استاندارد رده سنی.",
    parentSummary:
      "روی ریتم منظم و یکنواخت شوت از لحظه شروع تا رهاسازی کار می‌کنیم تا در شرایط مسابقه سریع‌تر عمل کند.",
  },
};

function anglePx(
  a: Point,
  b: Point,
  c: Point,
  w: number,
  h: number
): number | null {
  const v1x = (a.x - b.x) * w,
    v1y = (a.y - b.y) * h;
  const v2x = (c.x - b.x) * w,
    v2y = (c.y - b.y) * h;
  const m1 = Math.hypot(v1x, v1y),
    m2 = Math.hypot(v2x, v2y);
  if (m1 === 0 || m2 === 0) return null;
  const cosT = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (m1 * m2)));
  return (Math.acos(cosT) * 180) / Math.PI;
}

function scoreMetricRange(val: number, min: number, max: number) {
  if (val >= min && val <= max) return { score: 100, delta: 0 };
  const span = Math.max(1, max - min);
  const dist = val < min ? min - val : val - max;
  const signedDelta = val < min ? val - min : val - max;
  const pct = dist / span;
  if (pct <= 0.1) {
    return {
      score: Math.round(95 - (pct / 0.1) * 20),
      delta: Number(signedDelta.toFixed(2)),
    };
  }
  if (pct <= 0.25) {
    return {
      score: Math.round(74 - ((pct - 0.1) / 0.15) * 29),
      delta: Number(signedDelta.toFixed(2)),
    };
  }
  return {
    score: Math.max(10, Math.round(44 - (pct - 0.25) * 40)),
    delta: Number(signedDelta.toFixed(2)),
  };
}

function getTodayJalali(): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

declare global {
  interface Window {
    Pose?: new (config: { locateFile: (file: string) => string }) => {
      setOptions: (opts: Record<string, unknown>) => void;
      onResults: (
        cb: (results: {
          image: CanvasImageSource;
          poseLandmarks?: Point[];
        }) => void
      ) => void;
      send: (input: { image: HTMLVideoElement }) => Promise<void>;
    };
  }
}

type VideoWithVFC = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number;
};

export default function MotionAnalysisManager({
  actorProfileId,
  athletes,
}: {
  actorProfileId: string;
  athletes: AthleteOption[];
}) {
  const [activeTab, setActiveTab] = useState<"analyzer" | "report" | "archive">(
    "analyzer"
  );

  // متادیتای پروتکل v1.0
  const [selectedAthleteId, setSelectedAthleteId] = useState(
    athletes[0]?.id || ""
  );
  const [heightCm, setHeightCm] = useState(170);
  const [ageGroup, setAgeGroup] = useState("U14");
  const [dominantHand, setDominantHand] = useState<"right" | "left">("right");
  const [distance, setDistance] = useState<"FT" | "2PT" | "3PT">("2PT");
  const [fatigue, setFatigue] = useState<"Fresh" | "Mid" | "Fatigued">("Fresh");
  const [emaAlpha, setEmaAlpha] = useState(0.35);

  // وضعیت موتور و ویدیو
  const [mpStatus, setMpStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [mpError, setMpError] = useState<string | null>(null);
  const [sagLoaded, setSagLoaded] = useState(false);
  const [frLoaded, setFrLoaded] = useState(false);
  const [sagPlaying, setSagPlaying] = useState(false);
  const [sagConf, setSagConf] = useState<number | null>(null);
  const [sagTime, setSagTime] = useState("0.00s");
  const [sagLowVis, setSagLowVis] = useState(false);
  const [frFlareText, setFrFlareText] = useState("—");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showFrontalSlot, setShowFrontalSlot] = useState(false);

  const [report, setReport] = useState<ProtocolReport | null>(null);
  const [analyses, setAnalyses] = useState<MotionAnalysisRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(
    null
  );

  // Refs
  const sagVideoRef = useRef<VideoWithVFC | null>(null);
  const sagCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frVideoRef = useRef<VideoWithVFC | null>(null);
  const frCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sagCameraInputRef = useRef<HTMLInputElement | null>(null);
  const sagFileInputRef = useRef<HTMLInputElement | null>(null);
  const frFileInputRef = useRef<HTMLInputElement | null>(null);

  const poseSagRef = useRef<InstanceType<NonNullable<Window["Pose"]>> | null>(
    null
  );
  const poseFrRef = useRef<InstanceType<NonNullable<Window["Pose"]>> | null>(
    null
  );
  const urlsRef = useRef<{ sag?: string; fr?: string }>({});

  const metaRef = useRef({
    heightCm: 170,
    ageGroup: "U14",
    dominantHand: "right" as "right" | "left",
    distance: "2PT" as "FT" | "2PT" | "3PT",
    fatigue: "Fresh" as "Fresh" | "Mid" | "Fatigued",
    emaAlpha: 0.35,
    playerName: athletes[0]?.full_name || "بازیکن",
  });

  useEffect(() => {
    const found = athletes.find((a) => a.id === selectedAthleteId);
    metaRef.current = {
      heightCm,
      ageGroup,
      dominantHand,
      distance,
      fatigue,
      emaAlpha,
      playerName: found?.full_name || "بازیکن",
    };
  }, [
    athletes,
    selectedAthleteId,
    heightCm,
    ageGroup,
    dominantHand,
    distance,
    fatigue,
    emaAlpha,
  ]);

  // داده‌های جمع‌آوری‌شده در طول پخش ویدیو
  const sagDataRef = useRef({
    busy: false,
    lastTime: -1,
    baselineKnee: null as number | null,
    baselineHeadX: null as number | null,
    pxToCm: null as number | null,
    ema: {
      knee: null as number | null,
      hip: null as number | null,
      elbow: null as number | null,
      wrist: null as number | null,
      neck: null as number | null,
      headX: null as number | null,
    },
    prev: {
      t: null as number | null,
      knee: 0,
      hip: 0,
      elbow: 0,
      wrist: 0,
    },
    samples: [] as SagSample[],
    visSum: 0,
    visCount: 0,
    isSynthetic: false,
  });

  const frDataRef = useRef({
    busy: false,
    lastTime: -1,
    samples: [] as FrSample[],
    visSum: 0,
    visCount: 0,
  });

  const loadAnalyses = useCallback(async () => {
    const { data, error } = await supabase
      .from("athlete_motion_analyses")
      .select(
        "id, athlete_id, coach_id, analysis_type, title, snapshot_url, overall_score, coach_report, parent_report, status, record_date_jalali, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(50);
    if (!error && data) {
      setAnalyses(data as MotionAnalysisRow[]);
    }
  }, []);

  useEffect(() => {
    void loadAnalyses();
    return () => {
      if (urlsRef.current.sag) URL.revokeObjectURL(urlsRef.current.sag);
      if (urlsRef.current.fr) URL.revokeObjectURL(urlsRef.current.fr);
    };
  }, [loadAnalyses]);

  // محاسبه گزارش رسمی پروتکل v1.0 از روی نمونه‌های جمع‌آوری‌شده
  const computeProtocolReport = useCallback((): ProtocolReport | null => {
    const s = sagDataRef.current.samples;
    if (s.length < 3) return null;

    const m = metaRef.current;
    const baseKnee = sagDataRef.current.baselineKnee ?? s[0].knee;

    // ۱. تشخیص خودکار ۴ فاز حرکتی
    let loadStartIdx = s.findIndex((x) => x.knee <= baseKnee - 6);
    if (loadStartIdx < 0) loadStartIdx = 0;

    let peakKneeIdx = loadStartIdx;
    for (let i = loadStartIdx; i < s.length; i++) {
      if (s[i].knee < s[peakKneeIdx].knee) peakKneeIdx = i;
    }

    let setPointIdx = s.findIndex(
      (x, i) => i >= peakKneeIdx && x.elY <= x.shY + 0.04
    );
    if (setPointIdx < 0) {
      setPointIdx = Math.min(
        s.length - 1,
        peakKneeIdx + Math.floor((s.length - peakKneeIdx) * 0.45)
      );
    }

    let releaseIdx = setPointIdx;
    for (let i = setPointIdx; i < s.length; i++) {
      if (s[i].vWrist > s[releaseIdx].vWrist) releaseIdx = i;
    }

    const loadStartMs = s[loadStartIdx].tMs;
    const peakKneeMs = s[peakKneeIdx].tMs;
    const setPointMs = s[setPointIdx].tMs;
    const releaseMs = s[releaseIdx].tMs;
    const endMs = s[s.length - 1].tMs;

    // ۲. توالی زنجیره حرکتی Proximal-to-Distal
    let tPeakKnee = 0,
      tPeakHip = 0,
      tPeakElbow = 0,
      tPeakWrist = 0;
    let mK = -1,
      mH = -1,
      mE = -1,
      mW = -1;
    for (const x of s) {
      if (x.vKnee > mK) {
        mK = x.vKnee;
        tPeakKnee = x.tMs;
      }
      if (x.vHip > mH) {
        mH = x.vHip;
        tPeakHip = x.tMs;
      }
      if (x.vElbow > mE) {
        mE = x.vElbow;
        tPeakElbow = x.tMs;
      }
      if (x.vWrist > mW) {
        mW = x.vWrist;
        tPeakWrist = x.tMs;
      }
    }

    let chainScore = 100;
    if (tPeakKnee > tPeakHip) chainScore -= 18;
    if (tPeakHip > tPeakElbow) chainScore -= 18;
    if (tPeakElbow > tPeakWrist) chainScore -= 24;
    chainScore = Math.max(25, chainScore);

    // ۳. بازه‌های مرجع بر اساس رده سنی و فاصله شوت
    const adj = AGE_ADJUST[m.ageGroup] || AGE_ADJUST.U14;
    const dj = DIST_ADJUST[m.distance] || DIST_ADJUST["2PT"];
    const ranges = {
      kneeLoad: [
        110 + dj.kneeDelta - adj.kneePad,
        125 + dj.kneeDelta + adj.kneePad,
      ] as [number, number],
      wristExt: [55 - adj.wristPad, 70 + adj.wristPad] as [number, number],
      elbowFlareMax: 10 + (m.ageGroup === "U10" || m.ageGroup === "U12" ? 4 : 0),
      neckTiltMax: adj.neckMax,
      swayCmMax: adj.swayMax,
      tempo: [0.55, 0.85 + adj.tempoMaxPad + dj.tempoPad] as [number, number],
    };

    const loadKneeVal = Number(s[peakKneeIdx].knee.toFixed(1));
    const wristSlice = s.slice(
      peakKneeIdx,
      Math.max(peakKneeIdx + 1, releaseIdx + 1)
    );
    const wristExtVal = Number(
      Math.max(...wristSlice.map((x) => x.wrist)).toFixed(1)
    );
    const neckMaxVal = Number(Math.max(...s.map((x) => x.neck)).toFixed(1));
    const swayMaxVal = Number(
      Math.max(...s.map((x) => x.headSwayCm)).toFixed(1)
    );
    const tempoSec = Math.max(0.1, (releaseMs - loadStartMs) / 1000);

    const hasFrontal = frDataRef.current.samples.length > 0;
    const flareAvg = hasFrontal
      ? Number(
          (
            frDataRef.current.samples.reduce((a, b) => a + b.flare, 0) /
            frDataRef.current.samples.length
          ).toFixed(1)
        )
      : null;

    const kRes = scoreMetricRange(
      loadKneeVal,
      ranges.kneeLoad[0],
      ranges.kneeLoad[1]
    );
    const wRes = scoreMetricRange(
      wristExtVal,
      ranges.wristExt[0],
      ranges.wristExt[1]
    );
    const nRes = scoreMetricRange(neckMaxVal, 0, ranges.neckTiltMax);
    const swRes = scoreMetricRange(swayMaxVal, 0, ranges.swayCmMax);
    const hnScore = Math.round((nRes.score + swRes.score) / 2);
    const tRes = scoreMetricRange(tempoSec, ranges.tempo[0], ranges.tempo[1]);
    const fRes =
      hasFrontal && flareAvg !== null
        ? scoreMetricRange(flareAvg, 0, ranges.elbowFlareMax)
        : null;

    const metrics: MetricItem[] = [
      {
        key: "kneeLoad",
        label: "زاویه داخلی زانو در Load",
        weight: 0.15,
        value: `${loadKneeVal}°`,
        num: loadKneeVal,
        range: `${ranges.kneeLoad[0]}°–${ranges.kneeLoad[1]}°`,
        delta: kRes.delta,
        score: kRes.score,
        active: true,
      },
      {
        key: "kineticChain",
        label: "توالی زنجیره حرکتی",
        weight: 0.2,
        value: `K:${tPeakKnee}→H:${tPeakHip}→E:${tPeakElbow}→W:${tPeakWrist}ms`,
        num: chainScore,
        range: "توالی منظم پا→لگن→آرنج→مچ",
        delta: chainScore - 100,
        score: chainScore,
        active: true,
      },
      {
        key: "elbowFlare",
        label: "انحراف جانبی آرنج (فرانتال)",
        weight: 0.15,
        value: hasFrontal && flareAvg !== null ? `${flareAvg}°` : "ثبت نشده",
        num: flareAvg ?? 0,
        range: `≤ ${ranges.elbowFlareMax}°`,
        delta: fRes ? fRes.delta : 0,
        score: fRes ? fRes.score : 0,
        active: hasFrontal,
      },
      {
        key: "wristSnap",
        label: "اکستنشن و اسنپ مچ",
        weight: 0.2,
        value: `${wristExtVal}° (${Math.round(mW)}°/s)`,
        num: wristExtVal,
        range: `${ranges.wristExt[0]}°–${ranges.wristExt[1]}°`,
        delta: wRes.delta,
        score: wRes.score,
        active: true,
      },
      {
        key: "headNeck",
        label: "ثبات سر و گردن",
        weight: 0.15,
        value: `گردن ${neckMaxVal}° | سر ${swayMaxVal}cm`,
        num: neckMaxVal,
        range: `≤ ${ranges.neckTiltMax}° | ≤ ${ranges.swayCmMax}cm`,
        delta: nRes.delta,
        score: hnScore,
        active: true,
      },
      {
        key: "tempo",
        label: "زمان‌بندی Load→Release",
        weight: 0.15,
        value: `${tempoSec.toFixed(2)}s`,
        num: tempoSec,
        range: `${ranges.tempo[0].toFixed(2)}s–${ranges.tempo[1].toFixed(2)}s`,
        delta: tRes.delta,
        score: tRes.score,
        active: true,
      },
    ];

    const activeWeight = metrics
      .filter((x) => x.active)
      .reduce((a, b) => a + b.weight, 0);
    const totalScore = Math.round(
      metrics
        .filter((x) => x.active)
        .reduce((a, b) => a + b.score * b.weight, 0) / activeWeight
    );
    const coveragePct = Math.round(activeWeight * 100);
    const confidencePct = sagDataRef.current.visCount
      ? Math.round(
          (sagDataRef.current.visSum / sagDataRef.current.visCount) * 100
        )
      : 95;

    const phases: PhaseItem[] = [
      {
        name: "فاز ۱: بارگذاری (Load / Dip)",
        startMs: loadStartMs,
        endMs: peakKneeMs,
        durationMs: Math.max(0, peakKneeMs - loadStartMs),
        key: `زانو: ${loadKneeVal}°`,
        status: kRes.score >= 85 ? "استاندارد" : "نیازمند اصلاح",
        color: "#10b981",
      },
      {
        name: "فاز ۲: انتقال نیرو (Drive)",
        startMs: peakKneeMs,
        endMs: setPointMs,
        durationMs: Math.max(0, setPointMs - peakKneeMs),
        key: `زنجیره: ${chainScore}/100`,
        status: chainScore >= 85 ? "پیوسته" : "تأخیر انتقال",
        color: "#38bdf8",
      },
      {
        name: "فاز ۳: رهاسازی (Release)",
        startMs: setPointMs,
        endMs: releaseMs,
        durationMs: Math.max(0, releaseMs - setPointMs),
        key: `مچ: ${wristExtVal}° | ${Math.round(mW)}°/s`,
        status: wRes.score >= 85 ? "مطلوب" : "افت اسنپ",
        color: "#fbbf24",
      },
      {
        name: "فاز ۴: پیگیری و فرود",
        startMs: releaseMs,
        endMs,
        durationMs: Math.max(0, endMs - releaseMs),
        key: `انحراف سر: ${swayMaxVal}cm`,
        status: swRes.score >= 85 ? "پایدار" : "ناپایداری فرود",
        color: "#9f1239",
      },
    ];

    const priorityIssues = metrics
      .filter((x) => x.active && x.score < 95)
      .map((x) => ({ ...x, weightedDrop: (100 - x.score) * x.weight }))
      .sort((a, b) => b.weightedDrop - a.weightedDrop)
      .slice(0, 2);

    const firstDrill =
      priorityIssues.length > 0
        ? CORRECTIVE_DRILLS[priorityIssues[0].key]
        : null;

    return {
      protocolVersion: "v1.0",
      date: new Date().toISOString().slice(0, 10),
      isSynthetic: sagDataRef.current.isSynthetic,
      metadata: {
        playerName: m.playerName,
        heightCm: m.heightCm,
        ageGroup: m.ageGroup,
        dominantHand: m.dominantHand,
        distance: m.distance,
        fatigue: m.fatigue,
      },
      coveragePct,
      coverageLabel: hasFrontal
        ? "دوزاویه کامل (ساژیتال + فرانتال) — پوشش ۱۰۰٪ پروتکل"
        : "تک‌زاویه ساژیتال — پوشش ۸۵٪ پروتکل (وزن‌ها روی ۵ شاخص بازتنظیم شدند)",
      confidencePct,
      totalScore,
      metrics,
      phases,
      priorityIssues,
      correctiveDrill: firstDrill
        ? {
            name: firstDrill.name,
            sets: firstDrill.sets,
            target: firstDrill.target,
          }
        : null,
    };
  }, []);

  // راه‌اندازی MediaPipe Pose
  useEffect(() => {
    let cancelled = false;
    const cdnBase = "https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/";

    function setupPose() {
      if (!window.Pose || cancelled) return;
      try {
        const pSag = new window.Pose({ locateFile: (f) => cdnBase + f });
        pSag.setOptions({
          modelComplexity: 1,
          smoothLandmarks: true,
          minDetectionConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
        pSag.onResults((res) => {
          sagDataRef.current.busy = false;
          const vid = sagVideoRef.current;
          const canvas = sagCanvasRef.current;
          if (!vid || !canvas) return;
          const ctx = canvas.getContext("2d");
          if (!ctx) return;

          const cw = canvas.width;
          const ch = canvas.height;
          const vw = vid.videoWidth || cw;
          const vh = vid.videoHeight || ch;

          // رسم با حفظ نسبت تصویر (جلوگیری از کشیدگی ویدیوی عمودی موبایل)
          const scale = Math.min(cw / vw, ch / vh);
          const dw = vw * scale;
          const dh = vh * scale;
          const dx = (cw - dw) / 2;
          const dy = (ch - dh) / 2;

          ctx.fillStyle = "#070b14";
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(res.image, dx, dy, dw, dh);

          if (!res.poseLandmarks) return;
          const lm = res.poseLandmarks;
          const m = metaRef.current;
          const isRight = m.dominantHand === "right";
          const idx = isRight
            ? { sh: 12, el: 14, wr: 16, ix: 20, ear: 8, hip: 24, kn: 26, an: 28 }
            : { sh: 11, el: 13, wr: 15, ix: 19, ear: 7, hip: 23, kn: 25, an: 27 };

          const nose = lm[0];
          const sh = lm[idx.sh],
            el = lm[idx.el],
            wr = lm[idx.wr],
            ix = lm[idx.ix],
            ear = lm[idx.ear],
            hip = lm[idx.hip],
            kn = lm[idx.kn],
            an = lm[idx.an];
          if (!nose || !sh || !el || !wr || !ix || !ear || !hip || !kn || !an) {
            return;
          }

          const midHipX = ((lm[23]?.x ?? hip.x) + (lm[24]?.x ?? hip.x)) / 2;
          const keyPts = [sh, el, wr, ix, ear, hip, kn, an, nose];
          const frameVis =
            keyPts.reduce((s, p) => s + (p.visibility ?? 0), 0) / keyPts.length;

          const sd = sagDataRef.current;
          sd.visSum += frameVis;
          sd.visCount += 1;
          setSagConf(Math.round((sd.visSum / sd.visCount) * 100));
          setSagLowVis(frameVis < 0.55);

          if (sd.pxToCm === null) {
            const bodyPx = Math.hypot(
              (nose.x - an.x) * vw,
              (nose.y - an.y) * vh
            );
            if (bodyPx > 80) sd.pxToCm = m.heightCm / bodyPx;
          }

          const rawKnee = anglePx(hip, kn, an, vw, vh);
          const rawHip = anglePx(sh, hip, kn, vw, vh);
          const rawElbow = anglePx(sh, el, wr, vw, vh);
          const rawWrist = anglePx(el, wr, ix, vw, vh);
          const rawNeck = Math.abs(
            Math.atan2((ear.x - sh.x) * vw, (sh.y - ear.y) * vh) *
              (180 / Math.PI)
          );

          const a = m.emaAlpha;
          const emaVal = (
            key: keyof typeof sd.ema,
            val: number | null
          ): number => {
            if (val === null || Number.isNaN(val)) return sd.ema[key] ?? 0;
            sd.ema[key] =
              sd.ema[key] === null ? val : a * val + (1 - a) * sd.ema[key]!;
            return sd.ema[key]!;
          };

          const knee = emaVal("knee", rawKnee);
          const hipA = emaVal("hip", rawHip);
          const elbow = emaVal("elbow", rawElbow);
          const wrist = emaVal("wrist", rawWrist);
          const neck = emaVal("neck", rawNeck);
          const headX = emaVal("headX", nose.x * vw);

          if (sd.baselineKnee === null) sd.baselineKnee = knee;
          if (sd.baselineHeadX === null) sd.baselineHeadX = midHipX * vw;

          const t = vid.currentTime;
          let vKnee = 0,
            vHip = 0,
            vElbow = 0,
            vWrist = 0;
          if (sd.prev.t !== null) {
            const dt = t - sd.prev.t;
            if (dt >= 0.005 && dt <= 0.25) {
              vKnee = Math.abs((knee - sd.prev.knee) / dt);
              vHip = Math.abs((hipA - sd.prev.hip) / dt);
              vElbow = Math.abs((elbow - sd.prev.elbow) / dt);
              vWrist = Math.abs((wrist - sd.prev.wrist) / dt);
            }
          }
          sd.prev = { t, knee, hip: hipA, elbow, wrist };

          const headSwayCm = sd.pxToCm
            ? Math.abs(headX - sd.baselineHeadX) * sd.pxToCm
            : 0;

          sd.samples.push({
            tMs: Math.round(t * 1000),
            t,
            knee,
            hip: hipA,
            elbow,
            wrist,
            neck,
            headSwayCm,
            vKnee,
            vHip,
            vElbow,
            vWrist,
            wrY: wr.y,
            elY: el.y,
            shY: sh.y,
          });

          // رسم اسکلت روی بوم
          const pt = (p: Point) => ({ x: dx + p.x * dw, y: dy + p.y * dh });
          const seg = (
            p1: { x: number; y: number },
            p2: { x: number; y: number },
            col: string,
            lw = 4
          ) => {
            ctx.strokeStyle = col;
            ctx.lineWidth = lw;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
          };

          const pAn = pt(an),
            pKn = pt(kn),
            pHi = pt(hip),
            pSh = pt(sh),
            pEl = pt(el),
            pWr = pt(wr),
            pIx = pt(ix),
            pEar = pt(ear);
          seg(pAn, pKn, "#10b981");
          seg(pKn, pHi, "#38bdf8");
          seg(pHi, pSh, "#38bdf8");
          seg(pSh, pEl, "#fbbf24");
          seg(pEl, pWr, "#fbbf24");
          seg(pWr, pIx, "#f59e0b", 3);
          seg(pSh, pEar, "#a78bfa", 2.5);

          [pAn, pKn, pHi, pSh, pEl, pWr, pIx].forEach((dot) => {
            ctx.beginPath();
            ctx.arc(dot.x, dot.y, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = "#fbbf24";
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = "#0b1120";
            ctx.stroke();
          });

          setSagTime(`${t.toFixed(2)}s`);
          if (sd.samples.length % 5 === 0) {
            const rep = computeProtocolReport();
            if (rep) setReport(rep);
          }
        });

        const pFr = new window.Pose({ locateFile: (f) => cdnBase + f });
        pFr.setOptions({
          modelComplexity: 1,
          smoothLandmarks: true,
          minDetectionConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
        pFr.onResults((res) => {
          frDataRef.current.busy = false;
          const vid = frVideoRef.current;
          const canvas = frCanvasRef.current;
          if (!vid || !canvas) return;
          const ctx = canvas.getContext("2d");
          if (!ctx) return;

          const cw = canvas.width;
          const ch = canvas.height;
          const vw = vid.videoWidth || cw;
          const vh = vid.videoHeight || ch;
          const scale = Math.min(cw / vw, ch / vh);
          const dw = vw * scale;
          const dh = vh * scale;
          const dx = (cw - dw) / 2;
          const dy = (ch - dh) / 2;

          ctx.fillStyle = "#070b14";
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(res.image, dx, dy, dw, dh);
          if (!res.poseLandmarks) return;

          const lm = res.poseLandmarks;
          const isRight = metaRef.current.dominantHand === "right";
          const sh = lm[isRight ? 12 : 11],
            el = lm[isRight ? 14 : 13],
            wr = lm[isRight ? 16 : 15],
            shO = lm[isRight ? 11 : 12];
          if (!sh || !el || !wr || !shO) return;

          const flare = Math.abs(
            Math.atan2((el.x - sh.x) * vw, (el.y - sh.y) * vh) * (180 / Math.PI)
          );
          const cleanFlare = Math.min(45, flare > 90 ? 180 - flare : flare);
          const shoulderTilt = Math.abs(
            Math.atan2((sh.y - shO.y) * vh, (sh.x - shO.x) * vw) *
              (180 / Math.PI)
          );

          frDataRef.current.samples.push({
            t: vid.currentTime,
            flare: cleanFlare,
            shoulderTilt,
          });
          setFrFlareText(`${cleanFlare.toFixed(1)}°`);

          ctx.strokeStyle = cleanFlare > 12 ? "#ef4444" : "#fbbf24";
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(dx + sh.x * dw, dy + sh.y * dh);
          ctx.lineTo(dx + el.x * dw, dy + el.y * dh);
          ctx.lineTo(dx + wr.x * dw, dy + wr.y * dh);
          ctx.stroke();

          if (frDataRef.current.samples.length % 5 === 0) {
            const rep = computeProtocolReport();
            if (rep) setReport(rep);
          }
        });

        poseSagRef.current = pSag;
        poseFrRef.current = pFr;
        setMpStatus("ready");
      } catch (e) {
        setMpStatus("error");
        setMpError(e instanceof Error ? e.message : "خطا در راه‌اندازی Pose");
      }
    }

    if (window.Pose) {
      setupPose();
    } else {
      const script = document.createElement("script");
      script.src = cdnBase + "pose.js";
      script.crossOrigin = "anonymous";
      script.async = true;
      script.onload = () => setupPose();
      script.onerror = () => {
        if (!cancelled) {
          setMpStatus("error");
          setMpError(
            "عدم دسترسی به CDN مدیاپایپ؛ اینترنت یا فیلترشکن را بررسی کنید."
          );
        }
      };
      document.body.appendChild(script);
    }

    return () => {
      cancelled = true;
    };
  }, [computeProtocolReport]);

  function resetSagittal() {
    sagDataRef.current = {
      busy: false,
      lastTime: -1,
      baselineKnee: null,
      baselineHeadX: null,
      pxToCm: null,
      ema: {
        knee: null,
        hip: null,
        elbow: null,
        wrist: null,
        neck: null,
        headX: null,
      },
      prev: { t: null, knee: 0, hip: 0, elbow: 0, wrist: 0 },
      samples: [],
      visSum: 0,
      visCount: 0,
      isSynthetic: false,
    };
  }

  function startLoop(slot: "sag" | "fr") {
    const vid = slot === "sag" ? sagVideoRef.current : frVideoRef.current;
    const poseObj = slot === "sag" ? poseSagRef.current : poseFrRef.current;
    const dataRef = slot === "sag" ? sagDataRef : frDataRef;
    if (!vid) return;

    const tick = async () => {
      if (vid.paused || vid.ended) {
        if (slot === "sag") {
          setSagPlaying(false);
          setIsAnalyzing(false);
          const finalRep = computeProtocolReport();
          if (finalRep) {
            setReport(finalRep);
            setMsg({
              text: `تحلیل خودکار کامل شد! امتیاز کل: ${finalRep.totalScore}/100 — گزارش آماده ارسال است.`,
              type: "ok",
            });
          }
        }
        return;
      }

      const vt = vid.currentTime;
      if (
        vt !== dataRef.current.lastTime &&
        poseObj &&
        !dataRef.current.busy &&
        vid.readyState >= 2
      ) {
        dataRef.current.lastTime = vt;
        dataRef.current.busy = true;
        try {
          await poseObj.send({ image: vid });
        } catch {
          dataRef.current.busy = false;
        }
      }

      if (typeof vid.requestVideoFrameCallback === "function") {
        vid.requestVideoFrameCallback(tick);
      } else {
        requestAnimationFrame(tick);
      }
    };

    if (typeof vid.requestVideoFrameCallback === "function") {
      vid.requestVideoFrameCallback(tick);
    } else {
      requestAnimationFrame(tick);
    }
  }

  function handleSagVideoUpload(file: File | undefined) {
    if (!file || !sagVideoRef.current) return;
    if (urlsRef.current.sag) URL.revokeObjectURL(urlsRef.current.sag);
    const url = URL.createObjectURL(file);
    urlsRef.current.sag = url;

    resetSagittal();
    setSagLoaded(true);
    setIsAnalyzing(true);
    setMsg({
      text: "ویدیو بارگذاری شد؛ در حال تحلیل خودکار مراحل و زوایا...",
      type: "ok",
    });

    const vid = sagVideoRef.current;
    vid.src = url;
    vid.playbackRate = 1;
    void vid
      .play()
      .then(() => {
        setSagPlaying(true);
        startLoop("sag");
      })
      .catch(() => {
        setSagPlaying(false);
        setIsAnalyzing(false);
      });
  }

  function handleFrVideoUpload(file: File | undefined) {
    if (!file || !frVideoRef.current) return;
    if (urlsRef.current.fr) URL.revokeObjectURL(urlsRef.current.fr);
    const url = URL.createObjectURL(file);
    urlsRef.current.fr = url;

    frDataRef.current = {
      busy: false,
      lastTime: -1,
      samples: [],
      visSum: 0,
      visCount: 0,
    };
    setFrLoaded(true);
    const vid = frVideoRef.current;
    vid.src = url;
    void vid
      .play()
      .then(() => startLoop("fr"))
      .catch(() => {});
  }

  // آزمون سریع موتور امتیازدهی با داده مرجع (غیرواقعی)
  function runSyntheticTest() {
    resetSagittal();
    sagDataRef.current.isSynthetic = true;
    const totalFrames = 45;
    for (let i = 0; i < totalFrames; i++) {
      const t = i * (1 / 60);
      const phase = i / (totalFrames - 1);
      const knee =
        phase < 0.35
          ? 165 - (phase / 0.35) * 52
          : 113 + ((phase - 0.35) / 0.65) * 58;
      const hip = 165 - Math.sin(phase * Math.PI) * 38;
      const elbow = 95 + phase * 76;
      const wrist =
        phase < 0.7 ? 52 + phase * 14 : 62 - (phase - 0.7) * 80;
      const neck = 8 + Math.sin(phase * Math.PI) * 5;
      const headSwayCm = 1.2 + phase * 2.6;
      const vKnee = i > 10 && i < 20 ? 310 : 80;
      const vHip = i > 16 && i < 25 ? 360 : 90;
      const vElbow = i > 22 && i < 31 ? 520 : 110;
      const vWrist = i > 29 && i < 37 ? 840 : 140;
      const elY = phase > 0.55 ? 0.25 : 0.55;
      sagDataRef.current.samples.push({
        tMs: Math.round(t * 1000),
        t,
        knee,
        hip,
        elbow,
        wrist,
        neck,
        headSwayCm,
        vKnee,
        vHip,
        vElbow,
        vWrist,
        wrY: 0.2,
        elY,
        shY: 0.32,
      });
    }
    sagDataRef.current.visSum = 0.96 * totalFrames;
    sagDataRef.current.visCount = totalFrames;
    sagDataRef.current.baselineKnee = 165;

    const rep = computeProtocolReport();
    if (rep) {
      setReport(rep);
      setActiveTab("report");
      setMsg({
        text: "داده آزمایشی مرجع (غیرواقعی) برای بررسی گزارش پروتکل v1.0 اجرا شد.",
        type: "ok",
      });
    }
  }

  async function handleSaveToSupabase(targetStatus: "draft" | "sent") {
    if (!selectedAthleteId) {
      setMsg({ text: "لطفاً یک بازیکن انتخاب کنید.", type: "err" });
      return;
    }
    if (!report) {
      setMsg({
        text: "ابتدا یک ویدیو تحلیل کنید تا گزارش ساخته شود.",
        type: "err",
      });
      return;
    }

    setSaving(true);
    setMsg(null);

    let snapshotDataUrl: string | null = null;
    try {
      if (sagLoaded && sagCanvasRef.current) {
        snapshotDataUrl = sagCanvasRef.current.toDataURL("image/jpeg", 0.72);
      }
    } catch {
      snapshotDataUrl = null;
    }

    const scoreOutOf5 = Number((report.totalScore / 20).toFixed(1));
    const coachLines = [
      `پروتکل استاندارد شوت v1.0 | امتیاز کل: ${report.totalScore}/100 (${scoreOutOf5} از ۵) | اطمینان: ${report.confidencePct}%`,
      `رده: ${report.metadata.ageGroup} | قد: ${report.metadata.heightCm}cm | فاصله: ${report.metadata.distance} | خستگی: ${report.metadata.fatigue}`,
      `پوشش: ${report.coverageLabel}`,
      "",
      "--- ۶ شاخص استاندارد ---",
      ...report.metrics
        .filter((x) => x.active)
        .map(
          (x) =>
            `• ${x.label}: ${x.value} (مرجع ${x.range}) ← امتیاز ${x.score}/100`
        ),
      "",
      "--- ۴ فاز حرکتی ---",
      ...report.phases.map(
        (p) => `• ${p.name}: ${p.durationMs}ms | ${p.key} (${p.status})`
      ),
    ];
    if (report.correctiveDrill) {
      coachLines.push(
        "",
        `تمرین اصلاحی اولویت ۱: ${report.correctiveDrill.name} (${report.correctiveDrill.sets})`
      );
    }

    const primaryIssueKey = report.priorityIssues[0]?.key;
    const parentFriendlyTip = primaryIssueKey
      ? CORRECTIVE_DRILLS[primaryIssueKey].parentSummary
      : "عملکرد شوت فرزند شما در تمامی شاخص‌های رده سنی در محدوده استاندارد و ایمن قرار دارد.";

    const parentLines = [
      `گزارش ارزیابی بیومکانیک شوت (${report.metadata.distance} — رده ${report.metadata.ageGroup})`,
      `امتیاز کل: ${scoreOutOf5} از ۵ (${report.totalScore} از ۱۰۰)`,
      "",
      `جمع‌بندی مربی: ${parentFriendlyTip}`,
      report.correctiveDrill
        ? `تمرین پیشنهادی این هفته: ${report.correctiveDrill.name} — ${report.correctiveDrill.sets}`
        : "تداوم تمرین‌های نگهداری فرم در جلسات آکادمی.",
    ];

    const { error } = await supabase.from("athlete_motion_analyses").insert({
      athlete_id: selectedAthleteId,
      coach_id: actorProfileId || null,
      analysis_type: "shooting",
      title: `آنالیز شوت v1.0 (${report.metadata.distance})`,
      snapshot_url: snapshotDataUrl,
      metrics: report as unknown as Record<string, unknown>,
      overall_score: scoreOutOf5,
      coach_report: coachLines.join("\n"),
      parent_report: parentLines.join("\n"),
      status: targetStatus,
      record_date_jalali: getTodayJalali(),
      sent_at: targetStatus === "sent" ? new Date().toISOString() : null,
    });

    if (error) {
      setMsg({ text: "خطا در ذخیره گزارش: " + error.message, type: "err" });
    } else {
      setMsg({
        text:
          targetStatus === "sent"
            ? "گزارش رسمی v1.0 ذخیره و برای پنل والدین و ورزشکار ارسال شد."
            : "پیش‌نویس گزارش ذخیره شد.",
        type: "ok",
      });
      await loadAnalyses();
    }
    setSaving(false);
  }

  async function handleStatusChange(
    id: string,
    newStatus: "sent" | "archived"
  ) {
    const payload: Record<string, unknown> = {
      status: newStatus,
      updated_at: new Date().toISOString(),
    };
    if (newStatus === "sent") payload.sent_at = new Date().toISOString();
    if (newStatus === "archived") payload.archived_at = new Date().toISOString();
    await supabase.from("athlete_motion_analyses").update(payload).eq("id", id);
    await loadAnalyses();
  }

  async function handleDelete(id: string) {
    await supabase.from("athlete_motion_analyses").delete().eq("id", id);
    setAnalyses((prev) => prev.filter((a) => a.id !== id));
  }

  function downloadFile(name: string, content: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  const athleteNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of athletes) m.set(a.id, a.full_name);
    return m;
  }, [athletes]);

  return (
    <div
      dir="rtl"
      className="rounded-2xl bg-[#0b1120] text-slate-100 border border-[#24344d] p-4 sm:p-5 shadow-2xl space-y-4 text-xs"
    >
      {/* هدر */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#24344d] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#9f1239] to-[#881337] border border-[#fbbf24]/60 flex items-center justify-center text-[#fbbf24] shrink-0">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-[#fbbf24]">
              آنالیز بیومکانیک شوت — پروتکل استاندارد v1.0
            </h3>
            <p className="text-[11px] text-slate-300">
              تحلیل خودکار ۴ فاز و ۶ شاخص وزنی با فیلم‌برداری مستقیم یا آپلود
              ویدیو
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#152136] border border-[#24344d] text-[11px]">
            <span
              className={`w-2 h-2 rounded-full ${
                mpStatus === "ready"
                  ? "bg-emerald-400"
                  : mpStatus === "loading"
                  ? "bg-amber-400 animate-pulse"
                  : "bg-rose-500"
              }`}
            />
            <span>
              {mpStatus === "ready"
                ? "موتور Pose آماده"
                : mpStatus === "loading"
                ? "در حال اتصال..."
                : "خطای اتصال Pose"}
            </span>
          </span>

          <button
            type="button"
            onClick={() => setActiveTab("analyzer")}
            className={`px-3 py-1.5 rounded-xl font-black transition ${
              activeTab === "analyzer"
                ? "bg-[#881337] text-[#fbbf24] border border-[#fbbf24]/60"
                : "bg-[#152136] text-slate-300 border border-[#24344d]"
            }`}
          >
            ۱. ضبط و تحلیل خودکار
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("report")}
            className={`px-3 py-1.5 rounded-xl font-black transition ${
              activeTab === "report"
                ? "bg-[#881337] text-[#fbbf24] border border-[#fbbf24]/60"
                : "bg-[#152136] text-slate-300 border border-[#24344d]"
            }`}
          >
            ۲. گزارش رسمی v1.0 {report ? `(${report.totalScore})` : ""}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("archive")}
            className={`px-3 py-1.5 rounded-xl font-black transition ${
              activeTab === "archive"
                ? "bg-[#881337] text-[#fbbf24] border border-[#fbbf24]/60"
                : "bg-[#152136] text-slate-300 border border-[#24344d]"
            }`}
          >
            ۳. آرشیو ({analyses.length.toLocaleString("fa-IR")})
          </button>
        </div>
      </div>

      {mpError && (
        <div className="rounded-xl bg-rose-950/70 border border-rose-500/60 p-3 text-rose-200 font-bold">
          {mpError}
        </div>
      )}

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 font-bold ${
            msg.type === "ok"
              ? "bg-emerald-950/60 border-emerald-500/50 text-emerald-200"
              : "bg-rose-950/60 border-rose-500/50 text-rose-200"
          }`}
        >
          {msg.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {activeTab === "analyzer" ? (
        <div className="space-y-4">
          {/* متادیتای تست */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 bg-[#152136] border border-[#24344d] rounded-2xl p-3">
            <label className="space-y-1 block col-span-2 sm:col-span-1">
              <span className="font-bold text-slate-300">بازیکن</span>
              <select
                value={selectedAthleteId}
                onChange={(e) => setSelectedAthleteId(e.target.value)}
                className="w-full bg-[#0b1120] border border-[#24344d] rounded-xl px-2.5 py-1.5 text-[#fbbf24] font-bold"
              >
                {athletes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-300">قد (cm)</span>
              <input
                type="number"
                min={110}
                max={230}
                value={heightCm}
                onChange={(e) => setHeightCm(Number(e.target.value || 170))}
                dir="ltr"
                className="w-full bg-[#0b1120] border border-[#24344d] rounded-xl px-2.5 py-1.5 font-bold text-center"
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-300">رده سنی</span>
              <select
                value={ageGroup}
                onChange={(e) => setAgeGroup(e.target.value)}
                className="w-full bg-[#0b1120] border border-[#24344d] rounded-xl px-2.5 py-1.5 font-bold"
              >
                <option value="U10">U10</option>
                <option value="U12">U12</option>
                <option value="U14">U14</option>
                <option value="U17">U17</option>
                <option value="PRO">PRO</option>
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-300">دست غالب</span>
              <select
                value={dominantHand}
                onChange={(e) =>
                  setDominantHand(e.target.value as "right" | "left")
                }
                className="w-full bg-[#0b1120] border border-[#24344d] rounded-xl px-2.5 py-1.5 font-bold"
              >
                <option value="right">راست (Right)</option>
                <option value="left">چپ (Left)</option>
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-300">فاصله شوت</span>
              <select
                value={distance}
                onChange={(e) =>
                  setDistance(e.target.value as "FT" | "2PT" | "3PT")
                }
                className="w-full bg-[#0b1120] border border-[#24344d] rounded-xl px-2.5 py-1.5 font-bold"
              >
                <option value="FT">پرتاب آزاد (FT)</option>
                <option value="2PT">دوامتیازی (2PT)</option>
                <option value="3PT">سه‌امتیازی (3PT)</option>
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-300">خستگی</span>
              <select
                value={fatigue}
                onChange={(e) =>
                  setFatigue(e.target.value as "Fresh" | "Mid" | "Fatigued")
                }
                className="w-full bg-[#0b1120] border border-[#24344d] rounded-xl px-2.5 py-1.5 font-bold"
              >
                <option value="Fresh">تازه (Fresh)</option>
                <option value="Mid">میانه تمرین (Mid)</option>
                <option value="Fatigued">خسته (Fatigued)</option>
              </select>
            </label>
          </div>

          {/* چک‌لیست کوتاه فیلم‌برداری استاندارد */}
          <details className="bg-[#152136] border border-[#24344d] rounded-xl px-3.5 py-2.5 text-[11px] text-slate-300">
            <summary className="cursor-pointer font-black text-[#fbbf24]">
              استاندارد فیلم‌برداری (SOP) برای دقت حداکثری — کلیک کنید
            </summary>
            <ul className="mt-2 space-y-1 list-disc list-inside">
              <li>دوربین هم‌سطح <strong>لگن بازیکن</strong> و در فاصله <strong>۴ تا ۶ متر</strong> (تمام بدن + اوج پرش داخل کادر).</li>
              <li><strong>نمای اصلی (ساژیتال):</strong> دقیقاً ۹۰° عمود بر سمت دست شوت.</li>
              <li>نرخ فریم ترجیحاً <strong>60fps</strong> و نور یکنواخت.</li>
            </ul>
          </details>

          {/* بخش اصلی ضبط/آپلود و تحلیل خودکار (ساژیتال) */}
          <div className="bg-[#152136] border border-[#24344d] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => sagCameraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#881337] hover:bg-[#9f1239] border border-[#fbbf24]/50 px-4 py-2 font-black text-white transition"
                >
                  <Camera className="h-4 w-4 text-[#fbbf24]" />
                  <span>فیلم‌برداری مستقیم شوت</span>
                </button>
                <input
                  ref={sagCameraInputRef}
                  type="file"
                  accept="video/*"
                  capture="environment"
                  onChange={(e) => handleSagVideoUpload(e.target.files?.[0])}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => sagFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b1120] hover:bg-slate-800 border border-[#24344d] px-3.5 py-2 font-bold transition"
                >
                  <Upload className="h-4 w-4 text-[#fbbf24]" />
                  <span>آپلود فیلم از گالری</span>
                </button>
                <input
                  ref={sagFileInputRef}
                  type="file"
                  accept="video/*"
                  onChange={(e) => handleSagVideoUpload(e.target.files?.[0])}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => setShowFrontalSlot((v) => !v)}
                  className="px-3 py-2 rounded-xl bg-[#0b1120] border border-[#24344d] text-slate-300 hover:text-[#fbbf24] font-bold"
                >
                  {showFrontalSlot
                    ? "بستن نمای روبه‌رو"
                    : "+ افزودن نمای روبه‌رو (اختیاری)"}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={runSyntheticTest}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-[#fbbf24]/30 text-[#fbbf24] text-[11px] font-bold"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span>تست نمونه</span>
                </button>
                <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-300">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>EMA:</span>
                  <input
                    type="range"
                    min="0.15"
                    max="0.8"
                    step="0.05"
                    value={emaAlpha}
                    onChange={(e) => setEmaAlpha(Number(e.target.value))}
                    className="w-16 accent-[#fbbf24]"
                  />
                </div>
              </div>
            </div>

            <div className="relative w-full aspect-video bg-[#070b14] rounded-xl border border-[#24344d] overflow-hidden">
              <video
                ref={sagVideoRef}
                className="hidden"
                playsInline
                muted
                crossOrigin="anonymous"
              />
              <canvas
                ref={sagCanvasRef}
                width={768}
                height={432}
                className="w-full h-full block"
              />
              {!sagLoaded && (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 text-center p-4 pointer-events-none">
                  <Camera className="h-8 w-8 text-[#fbbf24]/60 mb-2" />
                  <span className="font-bold text-slate-200">
                    فیلم شوت را ضبط یا آپلود کنید تا تحلیل خودکار آغاز شود
                  </span>
                </div>
              )}
            </div>

            {sagLoaded && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const vid = sagVideoRef.current;
                      if (!vid) return;
                      if (vid.paused) {
                        void vid.play().then(() => {
                          setSagPlaying(true);
                          startLoop("sag");
                        });
                      } else {
                        vid.pause();
                        setSagPlaying(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#881337] text-[#fbbf24] font-black"
                  >
                    {sagPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" /> مکث
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" /> پخش
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const vid = sagVideoRef.current;
                      if (!vid) return;
                      resetSagittal();
                      vid.currentTime = 0;
                      setIsAnalyzing(true);
                      void vid.play().then(() => {
                        setSagPlaying(true);
                        startLoop("sag");
                      });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0b1120] border border-[#24344d] text-slate-200 font-bold"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> تحلیل مجدد
                  </button>
                </div>

                <div className="flex items-center gap-3 font-mono">
                  <span className="text-[#fbbf24]" dir="ltr">
                    t = {sagTime}
                  </span>
                  {sagConf !== null && (
                    <span
                      className={
                        sagConf >= 65 ? "text-emerald-400" : "text-amber-400"
                      }
                      dir="ltr"
                    >
                      Confidence: {sagConf}%
                    </span>
                  )}
                  {sagLowVis && (
                    <span className="text-rose-400 font-sans font-bold">
                      افت دید مفصل
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* اسلات اختیاری فرانتال */}
          {showFrontalSlot && (
            <div className="bg-[#152136] border border-[#24344d] rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-black text-[#fbbf24]">
                    نمای فرانتال (۰° روبه‌رو — اختیاری برای انحراف آرنج)
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    Elbow Flare: <strong className="text-white">{frFlareText}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => frFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b1120] border border-[#24344d] px-3 py-1.5 font-bold"
                >
                  <Upload className="h-3.5 w-3.5 text-[#fbbf24]" /> آپلود روبه‌رو
                </button>
                <input
                  ref={frFileInputRef}
                  type="file"
                  accept="video/*"
                  onChange={(e) => handleFrVideoUpload(e.target.files?.[0])}
                  className="hidden"
                />
              </div>
              <div className="relative w-full aspect-video max-h-60 bg-[#070b14] rounded-xl border border-[#24344d] overflow-hidden">
                <video
                  ref={frVideoRef}
                  className="hidden"
                  playsInline
                  muted
                  crossOrigin="anonymous"
                />
                <canvas
                  ref={frCanvasRef}
                  width={640}
                  height={360}
                  className="w-full h-full block"
                />
                {!frLoaded && (
                  <div className="absolute inset-0 flex items-center justify-center text-slate-500 text-[11px]">
                    در صورت آپلود، پوشش پروتکل از ۸۵٪ به ۱۰۰٪ افزایش می‌یابد.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* کارت خلاصه فوری پس از تحلیل */}
          {report && (
            <div className="bg-emerald-950/35 border border-emerald-500/40 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-black text-emerald-300 text-sm">
                  {isAnalyzing
                    ? "در حال محاسبه لحظه‌ای..."
                    : `تحلیل خودکار آماده است — امتیاز کل: ${report.totalScore} از ۱۰۰`}
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  {report.coverageLabel} • اطمینان ردیابی: {report.confidencePct}%
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("report")}
                  className="px-3.5 py-2 rounded-xl bg-[#0b1120] border border-[#fbbf24]/50 text-[#fbbf24] font-black"
                >
                  مشاهده جزئیات گزارش
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveToSupabase("sent")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 font-black disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>ارسال فوری برای والدین و ورزشکار</span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : activeTab === "report" ? (
        !report ? (
          <div className="rounded-2xl bg-[#152136] border border-dashed border-[#24344d] p-8 text-center text-slate-400 font-bold">
            هنوز ویدیویی تحلیل نشده است. در تب «۱. ضبط و تحلیل خودکار» فیلم شوت را
            آپلود کنید یا دکمه «تست نمونه» را بزنید.
          </div>
        ) : (
          <div className="space-y-4">
            {/* سربرگ گزارش */}
            <div className="bg-[#152136] border border-[#24344d] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold text-[#fbbf24]">
                  آکادمی بسکتبال کسری | گزارش رسمی پروتکل v1.0
                </div>
                <h4 className="text-base font-black text-white mt-0.5">
                  {report.metadata.playerName} ({report.metadata.ageGroup} —{" "}
                  {report.metadata.distance})
                </h4>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  {report.coverageLabel}
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="bg-[#0b1120] border border-[#24344d] rounded-xl px-4 py-2 text-center">
                  <div className="text-[10px] text-slate-400">امتیاز کل</div>
                  <div className="text-2xl font-black text-[#fbbf24]" dir="ltr">
                    {report.totalScore}
                  </div>
                </div>
                <div className="bg-[#0b1120] border border-[#24344d] rounded-xl px-3.5 py-2 text-center">
                  <div className="text-[10px] text-slate-400">اطمینان</div>
                  <div
                    className="text-xl font-black text-emerald-400"
                    dir="ltr"
                  >
                    {report.confidencePct}%
                  </div>
                </div>
              </div>
            </div>

            {/* دکمه‌های عملیات گزارش */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveToSupabase("sent")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 font-black disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span>ذخیره و ارسال برای والدین/ورزشکار</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveToSupabase("draft")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#152136] border border-[#fbbf24]/40 text-[#fbbf24] px-3.5 py-2 font-black disabled:opacity-50"
              >
                <Save className="h-4 w-4" /> پیش‌نویس
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    `kasra_v1_${report.date}.json`,
                    JSON.stringify(report, null, 2),
                    "application/json"
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl bg-[#152136] border border-[#24344d] px-3 py-2 font-bold"
              >
                <FileJson className="h-3.5 w-3.5 text-[#fbbf24]" /> JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  const h =
                    "tMs,knee,hip,elbow,wrist,neck,headSwayCm,vKnee,vElbow,vWrist\n";
                  const rows = sagDataRef.current.samples
                    .map(
                      (x) =>
                        `${x.tMs},${x.knee.toFixed(1)},${x.hip.toFixed(1)},${x.elbow.toFixed(1)},${x.wrist.toFixed(1)},${x.neck.toFixed(1)},${x.headSwayCm.toFixed(2)},${Math.round(x.vKnee)},${Math.round(x.vElbow)},${Math.round(x.vWrist)}`
                    )
                    .join("\n");
                  downloadFile(
                    `kasra_frames_${report.date}.csv`,
                    h + rows,
                    "text/csv;charset=utf-8;"
                  );
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-[#152136] border border-[#24344d] px-3 py-2 font-bold"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" /> CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-xl bg-[#881337] text-[#fbbf24] px-3 py-2 font-black"
              >
                <Printer className="h-3.5 w-3.5" /> چاپ / PDF
              </button>
            </div>

            {/* جدول ۶ شاخص استاندارد */}
            <div className="bg-[#152136] border border-[#24344d] rounded-2xl p-4 space-y-2">
              <h4 className="font-black text-[#fbbf24]">
                ۶ شاخص استاندارد پروتکل v1.0
              </h4>
              <div className="overflow-x-auto rounded-xl border border-[#24344d]">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#0b1120] text-[#fbbf24]">
                    <tr>
                      <th className="p-2.5">شاخص</th>
                      <th className="p-2.5">وزن</th>
                      <th className="p-2.5">اندازه‌گیری</th>
                      <th className="p-2.5">بازه مرجع</th>
                      <th className="p-2.5">امتیاز</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e293b]">
                    {report.metrics.map((m) => (
                      <tr key={m.key} className={m.active ? "" : "opacity-45"}>
                        <td className="p-2.5 font-bold">{m.label}</td>
                        <td className="p-2.5" dir="ltr">
                          {Math.round(m.weight * 100)}%
                        </td>
                        <td
                          className="p-2.5 font-black text-[#fbbf24]"
                          dir="ltr"
                        >
                          {m.value}
                        </td>
                        <td className="p-2.5 text-slate-300" dir="ltr">
                          {m.range}
                        </td>
                        <td
                          className="p-2.5 font-black"
                          style={{
                            color: !m.active
                              ? "#94a3b8"
                              : m.score >= 85
                              ? "#10b981"
                              : m.score >= 65
                              ? "#f59e0b"
                              : "#ef4444",
                          }}
                          dir="ltr"
                        >
                          {m.active ? `${m.score}/100` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ایرادات اولویت‌دار + تمرین اصلاحی */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-[#152136] border border-[#24344d] border-r-4 border-r-rose-500 rounded-xl p-4 space-y-2">
                <div className="font-black text-[#fbbf24] inline-flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5" /> ایرادات اولویت‌دار (حداکثر
                  ۲ مورد)
                </div>
                {report.priorityIssues.length === 0 ? (
                  <div className="text-emerald-400 font-bold">
                    بدون ایراد خارج از بازه مرجع!
                  </div>
                ) : (
                  report.priorityIssues.map((it, idx) => (
                    <div
                      key={it.key}
                      className="rounded-lg bg-[#0b1120] p-2.5 space-y-0.5"
                    >
                      <div className="font-black text-white">
                        {idx + 1}. {it.label} ({it.score}/100)
                      </div>
                      <div className="text-[11px] text-slate-300">
                        اندازه‌گیری: <strong dir="ltr">{it.value}</strong> |
                        مرجع: <strong dir="ltr">{it.range}</strong>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="bg-[#152136] border border-[#24344d] border-r-4 border-r-emerald-500 rounded-xl p-4 space-y-2">
                <div className="font-black text-emerald-400 inline-flex items-center gap-1">
                  <UserCheck className="h-3.5 w-3.5" /> تمرین اصلاحی هدفمند
                </div>
                {report.correctiveDrill ? (
                  <div className="space-y-1 text-slate-200 leading-6">
                    <div className="font-black text-[#fbbf24]">
                      {report.correctiveDrill.name}
                    </div>
                    <div>
                      حجم اجرا: <strong>{report.correctiveDrill.sets}</strong>
                    </div>
                    <div>هدف: {report.correctiveDrill.target}</div>
                  </div>
                ) : (
                  <div className="text-emerald-300">
                    تداوم تمرین‌های نگهداری فرم و شوت تحت فشار دفاعی.
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-2.5 max-h-96 overflow-y-auto pl-1">
          {analyses.length === 0 ? (
            <div className="rounded-xl bg-[#152136] border border-dashed border-[#24344d] py-8 text-center text-slate-400 font-bold">
              هنوز گزارشی ثبت نشده است.
            </div>
          ) : (
            analyses.map((a) => (
              <div
                key={a.id}
                className="rounded-xl bg-[#152136] border border-[#24344d] p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-black text-white">
                      {athleteNameMap.get(a.athlete_id) || "ورزشکار"} —{" "}
                      {a.title}
                    </span>
                    <span className="mr-2 text-[10px] text-slate-400">
                      {a.record_date_jalali || ""}
                    </span>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-black ${
                      a.status === "sent"
                        ? "bg-emerald-900/60 text-emerald-300"
                        : a.status === "archived"
                        ? "bg-slate-700 text-slate-300"
                        : "bg-amber-900/60 text-amber-300"
                    }`}
                  >
                    {a.status === "sent"
                      ? "ارسال‌شده"
                      : a.status === "archived"
                      ? "آرشیوشده"
                      : "پیش‌نویس"}
                  </span>
                </div>
                {a.coach_report && (
                  <pre className="whitespace-pre-wrap font-sans text-[11px] bg-[#0b1120] rounded-lg p-2.5 text-slate-300 leading-5">
                    {a.coach_report}
                  </pre>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  {a.status === "draft" && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(a.id, "sent")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 text-white px-2.5 py-1 text-[10px] font-black"
                    >
                      <Send className="h-3 w-3" /> ارسال برای والدین
                    </button>
                  )}
                  {a.status !== "archived" && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(a.id, "archived")}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-700 text-slate-200 px-2.5 py-1 text-[10px] font-black"
                    >
                      <Archive className="h-3 w-3" /> آرشیو
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(a.id)}
                    className="inline-flex items-center gap-1 rounded-lg text-rose-400 hover:bg-rose-950/60 px-2 py-1 text-[10px] font-bold"
                  >
                    <Trash2 className="h-3 w-3" /> حذف
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
