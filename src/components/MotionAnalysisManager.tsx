"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Activity,
  Camera,
  Upload,
  Play,
  Pause,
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
  RotateCcw,
  Crosshair,
} from "lucide-react";

interface AthleteOption {
  id: string;
  full_name: string;
  age_group?: string;
  dominant_hand?: "right" | "left";
}

type PhaseKey = "load" | "drive" | "release" | "landing";

interface CapturedPhase {
  measured: number;
  timeMs: number;
  lockedByCoach: boolean;
}

interface PhaseResult {
  key: PhaseKey;
  name: string;
  jointLabel: string;
  measured: number;
  min: number;
  max: number;
  band: string;
  ms: number;
  score: number;
  status: "استاندارد" | "نیازمند توجه" | "اصلاح فوری";
  direction: "ok" | "low" | "high";
  color: string;
  lockedByCoach: boolean;
}

interface MotionAnalysisRow {
  id: string;
  athlete_id: string;
  coach_id: string | null;
  analysis_type: string;
  title: string;
  video_url: string | null;
  snapshot_url: string | null;
  metrics: Record<string, unknown>;
  overall_score: number | null;
  coach_report: string | null;
  parent_report: string | null;
  status: "draft" | "sent" | "archived";
  record_date_jalali: string | null;
  created_at: string;
}

interface Point {
  x: number;
  y: number;
  visibility?: number;
}

// قرارداد علمی: زاویه داخلی مفصل (۱۸۰ درجه = اکستنشن کامل / کاملاً صاف)
const AGE_BANDS: Record<
  string,
  {
    loadKnee: [number, number];
    driveHip: [number, number];
    releaseElbow: [number, number];
    landKnee: [number, number];
  }
> = {
  U10: {
    loadKnee: [110, 138],
    driveHip: [128, 160],
    releaseElbow: [145, 174],
    landKnee: [115, 142],
  },
  "U12-U14": {
    loadKnee: [108, 134],
    driveHip: [132, 165],
    releaseElbow: [150, 176],
    landKnee: [112, 138],
  },
  "U15-U17": {
    loadKnee: [105, 130],
    driveHip: [136, 170],
    releaseElbow: [154, 178],
    landKnee: [110, 135],
  },
  Pro: {
    loadKnee: [105, 128],
    driveHip: [140, 174],
    releaseElbow: [158, 180],
    landKnee: [110, 132],
  },
};

const SKILL_NAMES: Record<string, string> = {
  shooting: "شوت ایستاده (Jump Shot)",
  layup: "لی‌آپ (Layup & Finishing)",
  dribble: "دریبل و تغییر جهت (Rip & Rock)",
  defense: "فرود و دفاع (Landing & Defense)",
};

const DEMO_4_PHASES = [
  {
    label: "۱. آماده‌سازی و بارگذاری (Load / Dip)",
    H: { x: 0.45, y: 0.62 },
    K: { x: 0.51, y: 0.77 },
    A: { x: 0.45, y: 0.9 },
    S: { x: 0.47, y: 0.42 },
    E: { x: 0.54, y: 0.49 },
    W: { x: 0.58, y: 0.39 },
    hd: { x: 0.48, y: 0.32 },
    bl: { x: 0.6, y: 0.35 },
  },
  {
    label: "۲. انتقال نیرو (Drive / Ascent)",
    H: { x: 0.46, y: 0.55 },
    K: { x: 0.49, y: 0.71 },
    A: { x: 0.46, y: 0.87 },
    S: { x: 0.48, y: 0.35 },
    E: { x: 0.55, y: 0.28 },
    W: { x: 0.59, y: 0.2 },
    hd: { x: 0.49, y: 0.25 },
    bl: { x: 0.62, y: 0.16 },
  },
  {
    label: "۳. اوج و رهاسازی (Release Extension)",
    H: { x: 0.48, y: 0.49 },
    K: { x: 0.5, y: 0.67 },
    A: { x: 0.48, y: 0.83 },
    S: { x: 0.5, y: 0.29 },
    E: { x: 0.57, y: 0.18 },
    W: { x: 0.62, y: 0.1 },
    hd: { x: 0.5, y: 0.19 },
    bl: { x: 0.73, y: 0.08 },
  },
  {
    label: "۴. پیگیری و فرود (Follow-Through & Landing)",
    H: { x: 0.45, y: 0.61 },
    K: { x: 0.5, y: 0.76 },
    A: { x: 0.46, y: 0.9 },
    S: { x: 0.47, y: 0.41 },
    E: { x: 0.56, y: 0.29 },
    W: { x: 0.62, y: 0.21 },
    hd: { x: 0.48, y: 0.31 },
    bl: { x: 0.86, y: 0.14 },
  },
];

function lerp4(tVal: number, ox = 0, oy = 0) {
  const i = Math.floor(tVal) % 4;
  const n = (i + 1) % 4;
  const f = tVal - Math.floor(tVal);
  const a = DEMO_4_PHASES[i];
  const b = DEMO_4_PHASES[n];
  const mp = (k: "H" | "K" | "A" | "S" | "E" | "W" | "hd" | "bl") => ({
    x: a[k].x + (b[k].x - a[k].x) * f + ox,
    y: a[k].y + (b[k].y - a[k].y) * f + oy,
  });
  return {
    label: a.label,
    H: mp("H"),
    K: mp("K"),
    A: mp("A"),
    S: mp("S"),
    E: mp("E"),
    W: mp("W"),
    hd: mp("hd"),
    bl: mp("bl"),
  };
}

function computePixelAngle(
  a: Point,
  b: Point,
  c: Point,
  w: number,
  h: number
): number {
  const ax = a.x * w,
    ay = a.y * h;
  const bx = b.x * w,
    by = b.y * h;
  const cx = c.x * w,
    cy = c.y * h;
  const v1x = ax - bx,
    v1y = ay - by;
  const v2x = cx - bx,
    v2y = cy - by;
  const dot = v1x * v2x + v1y * v2y;
  const m1 = Math.hypot(v1x, v1y),
    m2 = Math.hypot(v2x, v2y);
  if (m1 === 0 || m2 === 0) return 0;
  const cosT = Math.max(-1, Math.min(1, dot / (m1 * m2)));
  return (Math.acos(cosT) * 180) / Math.PI;
}

function evalScoreAndStatus(val: number, min: number, max: number) {
  if (val >= min && val <= max) {
    const center = (min + max) / 2;
    const dist = Math.abs(val - center);
    const half = Math.max(1, (max - min) / 2);
    const score = Math.round(98 - (dist / half) * 12);
    return {
      score,
      status: "استاندارد" as const,
      direction: "ok" as const,
      color: "#10b981",
    };
  }
  const direction = val < min ? ("low" as const) : ("high" as const);
  const gap = val < min ? min - val : val - max;
  if (gap <= 12) {
    return {
      score: Math.max(68, Math.round(83 - gap * 1.1)),
      status: "نیازمند توجه" as const,
      direction,
      color: "#f59e0b",
    };
  }
  return {
    score: Math.max(45, Math.round(67 - gap * 0.65)),
    status: "اصلاح فوری" as const,
    direction,
    color: "#e11d48",
  };
}

function buildDynamicFeedback(
  skill: string,
  phases: PhaseResult[],
  ageGroup: string
) {
  const sorted = [...phases].sort((a, b) => a.score - b.score);
  const weakest = sorted[0];
  const strongest = sorted[sorted.length - 1];
  const skillTitle = SKILL_NAMES[skill] || skill;

  const isAllGood = weakest.direction === "ok";

  let coachSpecific = "";
  let playerSpecific = "";
  let parentSpecific = "";
  let drill = "";

  if (isAllGood) {
    coachSpecific = `تمامی ۴ فاز در بازه استاندارد رده ${ageGroup} قرار دارند. بیشترین هماهنگی در «${strongest.name}» (${strongest.measured}°) ثبت شد؛ می‌توان روی افزایش سرعت رهاسازی تحت فشار دفاعی کار کرد.`;
    playerSpecific = `عالی بود قهرمان! فرم حرکتت در «${skillTitle}» خیلی تمیز و متعادل شده. همین ریتم رو توی تمرین‌های سرعتی هم حفظ کن!`;
    parentSpecific = `نتیجه ارزیابی حرکتی فرزند شما در مهارت «${skillTitle}» بسیار مطلوب و در محدوده ایمن و استاندارد رده سنی ${ageGroup} است.`;
    drill =
      "تکرار مهارت در شرایط شبیه‌سازی مسابقه (Catch & Shoot یا حرکت با تغییر ریتم): ۳ ست ۸تایی با تمرکز بر حفظ همین زاویه و تعادل.";
  } else if (weakest.key === "load") {
    if (weakest.direction === "low") {
      coachSpecific = `در فاز بارگذاری (Load)، فلکشن زانو بیش‌ازحد عمیق است (${weakest.measured}° در برابر مرجع ${weakest.band}) که زمان رهاسازی را افزایش می‌دهد و فشار اضافه به تاندون کشکک وارد می‌کند.`;
      playerSpecific =
        "پاهات خیلی قویه، فقط موقع آماده‌سازی کمی کمتر زانوت رو خم کن تا سریع‌تر و سبک‌تر بپری!";
      parentSpecific =
        "تمرکز این هفته روی تنظیم میزان خم شدن زانو پیش از پرش است تا حرکت سریع‌تر و با انرژی کمتر انجام شود.";
      drill =
        "تمرین Quick-Dip (آماده‌سازی سریع روی سینه پا) با ریتم ۱-۲ بدون مکث اضافی: ۴ ست ۶تایی.";
    } else {
      coachSpecific = `در فاز بارگذاری (Load)، زاویه زانو بیش‌ازحد باز است (${weakest.measured}° در برابر مرجع ${weakest.band})؛ نیروی کافی از پایین‌تنه تولید نمی‌شود و فشار جبرانی روی بالاتنه و شانه می‌افتد.`;
      playerSpecific =
        "برای اینکه شوت و حرکتت خیلی راحت‌تر و دقیق‌تر بشه، قبل از پرش کمی بیشتر زانوهات رو خم کن و از قدرت پاهات کمک بگیر!";
      parentSpecific =
        "در این ارزیابی مشخص شد فرزندتان بیشتر از نیروی دست استفاده می‌کند؛ با تمرین نشستن بهتر روی پاها، حرکت نرم‌تر و ایمن‌تر خواهد شد.";
      drill =
        "اسکوات نیمه تعادلی + شروع حرکت انفجاری (Load to Rise) از فاصله نزدیک: ۴ ست ۶تایی.";
    }
  } else if (weakest.key === "drive") {
    coachSpecific =
      weakest.direction === "low"
        ? `در فاز انتقال نیرو (Drive)، باز شدن لگن ناقص است (${weakest.measured}° در برابر ${weakest.band})؛ زنجیره حرکتی پا-به-دست کامل منتقل نمی‌شود.`
        : `در فاز انتقال نیرو (Drive)، اکستنشن زودهنگام لگن (${weakest.measured}°) باعث از دست رفتن هم‌زمانی بالاتنه و پایین‌تنه شده است.`;
    playerSpecific =
      "قدرت پاهات عالیه! سعی کن مثل یک فنر از پا تا نوک انگشت‌هات یک‌تکه به سمت بالا باز بشی.";
    parentSpecific =
      "هدف تمرین این هفته هماهنگی بهتر میان حرکت پاها و بالاتنه است تا انتقال نیرو روان‌تر و بدون خستگی انجام شود.";
    drill =
      "تمرین Rhythm Drive (شمارش ۱-بارگذاری، ۲-بالا آمدن یک‌تکه) روبه‌روی آینه یا مربی: ۳ ست ۸تایی.";
  } else if (weakest.key === "release") {
    coachSpecific =
      weakest.direction === "low"
        ? `اکستنشن آرنج در لحظه رهاسازی (Release) ناقص است (${weakest.measured}° در برابر مرجع ${weakest.band}) که باعث پرتاب کوتاه یا قوس تخت می‌شود.`
        : `باز شدن بیش‌ازحد یا قفل سخت آرنج در رهاسازی (${weakest.measured}°) مشاهده شد؛ کنترل نرمی مچ (Follow-Through) بررسی شود.`;
    playerSpecific =
      "تعادل پاهات خیلی خوبه! در لحظه رها کردن توپ، دستت رو کامل به سمت سقف بکش و ۲ ثانیه مچت رو قفل نگه دار.";
    parentSpecific =
      "الگوی حرکتی فرزند شما رو به پیشرفت است؛ این هفته روی کامل کردن حرکت دست در لحظه رهاسازی توپ کار می‌کنیم تا دقت بالاتر برود.";
    drill =
      "Form Shooting یک‌دست از فاصله ۱.۵ متری تخته با مکث ۲ ثانیه‌ای مچ پس از رهاسازی: ۴ ست ۶تایی.";
  } else {
    // landing
    coachSpecific =
      weakest.direction === "high"
        ? `فرود نسبتاً خشک و با زانوی باز ثبت شد (${weakest.measured}° در برابر مرجع ${weakest.band})؛ برای پیشگیری از آسیب رباط صلیبی (ACL) و زانو، جذب شوک با خم کردن کنترل‌شده زانو ضروری است.`
        : `خم شدن بیش‌ازحد زانو هنگام فرود (${weakest.measured}°) نشان‌دهنده نیاز به تقویت ثبات مرکزی و عضلات ران برای کنترل فرود است.`;
    playerSpecific =
      "پرش و سرعتت عالیه! فقط یادت باشه مثل یک گربه بی‌صدا و با زانوهای نرم روی زمین فرود بیای.";
    parentSpecific =
      "برای حفظ سلامت و ایمنی مفاصل زانو و مچ پا، تمرکز اصلی این هفته روی فرود نرم، بی‌صدا و متعادل پس از پرش است.";
    drill =
      "تمرین فرود نرم دوپا (Soft Landing) از استپ کوتاه با تمرکز بر هم‌راستایی زانو و پنجه پا: ۴ ست ۵تایی.";
  }

  return {
    weakestName: weakest.name,
    coachFeedback: coachSpecific,
    playerFeedback: playerSpecific,
    parentFeedback: parentSpecific,
    drill,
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
  const [selectedAthleteId, setSelectedAthleteId] = useState(
    athletes[0]?.id || ""
  );
  const [ageGroup, setAgeGroup] = useState("U12-U14");
  const [dominantHand, setDominantHand] = useState<"right" | "left">("right");
  const [skill, setSkill] = useState("shooting");
  const [cameraAngle, setCameraAngle] = useState("sagittal");
  const [emaAlpha, setEmaAlpha] = useState(0.35);
  const [showGhost, setShowGhost] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [isDemoMode, setIsDemoMode] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [mpStatus, setMpStatus] = useState<"loading" | "ready" | "offline">(
    "loading"
  );
  const [confidence, setConfidence] = useState(96);
  const [currentPhaseLabel, setCurrentPhaseLabel] = useState(
    "آماده‌سازی و بارگذاری"
  );
  const [displayTime, setDisplayTime] = useState("0.00s");
  const [totalTime, setTotalTime] = useState("4.00s");
  const [scrubberVal, setScrubberVal] = useState(0);
  const [scrubberMax, setScrubberMax] = useState(4);

  const [liveAngles, setLiveAngles] = useState({
    knee: 118,
    hip: 148,
    elbow: 162,
    trunk: 12,
  });

  // مقادیر واقعی ثبت‌شده برای هر ۴ فاز (ردیابی خودکار قله‌ها + قفل دستی مربی)
  const [capturedPhases, setCapturedPhases] = useState<
    Record<PhaseKey, CapturedPhase>
  >({
    load: { measured: 116, timeMs: 350, lockedByCoach: false },
    drive: { measured: 152, timeMs: 1250, lockedByCoach: false },
    release: { measured: 164, timeMs: 2200, lockedByCoach: false },
    landing: { measured: 124, timeMs: 3200, lockedByCoach: false },
  });

  const [analyses, setAnalyses] = useState<MotionAnalysisRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(
    null
  );

  // Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const kinRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoObjUrlRef = useRef<string | null>(null);
  const poseRef = useRef<InstanceType<NonNullable<Window["Pose"]>> | null>(
    null
  );
  const mpBusyRef = useRef(false);
  const demoTimeRef = useRef(0);
  const smoothRef = useRef({ knee: 118, hip: 148, elbow: 162, trunk: 12 });
  const historyRef = useRef<Array<{ knee: number; hip: number; elbow: number }>>(
    []
  );
  const autoPeaksRef = useRef<{
    load: CapturedPhase;
    drive: CapturedPhase;
    release: CapturedPhase;
    landing: CapturedPhase;
    hasRealTracking: boolean;
  }>({
    load: { measured: 180, timeMs: 0, lockedByCoach: false },
    drive: { measured: 0, timeMs: 0, lockedByCoach: false },
    release: { measured: 0, timeMs: 0, lockedByCoach: false },
    landing: { measured: 180, timeMs: 0, lockedByCoach: false },
    hasRealTracking: false,
  });

  const stateRef = useRef({
    isDemoMode: true,
    isPlaying: true,
    showGhost: true,
    playbackSpeed: 1,
    emaAlpha: 0.35,
    dominantHand: "right" as "right" | "left",
  });

  useEffect(() => {
    stateRef.current = {
      isDemoMode,
      isPlaying,
      showGhost,
      playbackSpeed,
      emaAlpha,
      dominantHand,
    };
  }, [isDemoMode, isPlaying, showGhost, playbackSpeed, emaAlpha, dominantHand]);

  useEffect(() => {
    return () => {
      if (videoObjUrlRef.current) URL.revokeObjectURL(videoObjUrlRef.current);
    };
  }, []);

  const loadAnalyses = useCallback(async () => {
    const { data, error } = await supabase
      .from("athlete_motion_analyses")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (!error && data) {
      setAnalyses(data as MotionAnalysisRow[]);
    }
  }, []);

  useEffect(() => {
    void loadAnalyses();
  }, [loadAnalyses]);

  function resetPhasePeaks() {
    autoPeaksRef.current = {
      load: { measured: 180, timeMs: 0, lockedByCoach: false },
      drive: { measured: 0, timeMs: 0, lockedByCoach: false },
      release: { measured: 0, timeMs: 0, lockedByCoach: false },
      landing: { measured: 180, timeMs: 0, lockedByCoach: false },
      hasRealTracking: false,
    };
  }

  function updateAutoPeaks(
    timeSec: number,
    durationSec: number,
    knee: number,
    hip: number,
    elbow: number
  ) {
    const peaks = autoPeaksRef.current;
    const ms = Math.round(timeSec * 1000);
    const halfDur = durationSec > 0 ? durationSec * 0.55 : 2;
    peaks.hasRealTracking = true;

    // فاز ۱ (نیمه اول حرکت): کمترین زاویه زانو = بیشترین عمق بارگذاری
    if (!peaks.load.lockedByCoach && timeSec <= halfDur && knee < peaks.load.measured && knee > 40) {
      peaks.load = { measured: Math.round(knee), timeMs: ms, lockedByCoach: false };
    }
    // فاز ۲: بیشترین اکستنشن لگن در انتقال نیرو
    if (!peaks.drive.lockedByCoach && hip > peaks.drive.measured && hip <= 180) {
      peaks.drive = { measured: Math.round(hip), timeMs: ms, lockedByCoach: false };
    }
    // فاز ۳: بیشترین اکستنشن آرنج در لحظه رهاسازی
    if (!peaks.release.lockedByCoach && elbow > peaks.release.measured && elbow <= 180) {
      peaks.release = { measured: Math.round(elbow), timeMs: ms, lockedByCoach: false };
    }
    // فاز ۴ (نیمه دوم حرکت): زاویه زانو در جذب فرود
    if (!peaks.landing.lockedByCoach && timeSec > halfDur && knee < peaks.landing.measured && knee > 40) {
      peaks.landing = { measured: Math.round(knee), timeMs: ms, lockedByCoach: false };
    }
  }

  function lockCurrentFrameForPhase(key: PhaseKey) {
    const tSec = isDemoMode
      ? demoTimeRef.current
      : videoRef.current?.currentTime || 0;
    const ms = Math.round(tSec * 1000);
    const val =
      key === "load" || key === "landing"
        ? liveAngles.knee
        : key === "drive"
        ? liveAngles.hip
        : liveAngles.elbow;

    const locked: CapturedPhase = {
      measured: val,
      timeMs: ms,
      lockedByCoach: true,
    };
    autoPeaksRef.current[key] = locked;
    setCapturedPhases((prev) => ({ ...prev, [key]: locked }));
    setMsg({
      text: `فریم لحظه ${(tSec).toFixed(2)}s با زاویه ${val}° برای این فاز قفل شد.`,
      type: "ok",
    });
  }

  // بارگذاری MediaPipe Pose
  useEffect(() => {
    let cancelled = false;
    function setupPose() {
      if (!window.Pose || cancelled) return;
      try {
        const pose = new window.Pose({
          locateFile: (file) =>
            `https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/${file}`,
        });
        pose.setOptions({
          modelComplexity: 1,
          smoothLandmarks: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
        pose.onResults((results) => {
          mpBusyRef.current = false;
          if (stateRef.current.isDemoMode) return;
          const canvas = overlayRef.current;
          const video = videoRef.current;
          if (!canvas || !video) return;
          const ctx = canvas.getContext("2d");
          if (!ctx) return;

          const cw = canvas.width;
          const ch = canvas.height;
          const vw = video.videoWidth || cw;
          const vh = video.videoHeight || ch;

          // رسم با حفظ نسبت تصویر (Letterbox) برای جلوگیری از کشیدگی ویدیوهای عمودی موبایل
          const scale = Math.min(cw / vw, ch / vh);
          const dw = vw * scale;
          const dh = vh * scale;
          const dx = (cw - dw) / 2;
          const dy = (ch - dh) / 2;

          ctx.fillStyle = "#070b14";
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(results.image, dx, dy, dw, dh);

          if (stateRef.current.showGhost) {
            drawGhostOnCtx(ctx, dx, dy, dw, dh, video.currentTime % 4);
          }

          if (!results.poseLandmarks) return;
          const lm = results.poseLandmarks;
          const isRight = stateRef.current.dominantHand === "right";
          const idx = isRight
            ? { s: 12, e: 14, w: 16, h: 24, k: 26, a: 28 }
            : { s: 11, e: 13, w: 15, h: 23, k: 25, a: 27 };
          const S = lm[idx.s],
            E = lm[idx.e],
            W = lm[idx.w],
            H = lm[idx.h],
            K = lm[idx.k],
            A = lm[idx.a];
          if (!S || !E || !W || !H || !K || !A) return;

          const avgVis =
            [S, E, W, H, K, A].reduce((s, p) => s + (p.visibility || 0), 0) / 6;
          setConfidence(Math.round(avgVis * 100));

          // محاسبه زاویه دقیق روی ابعاد پیکسلی واقعی ویدیو (بدون اعوجاج)
          const rawKnee = computePixelAngle(H, K, A, vw, vh);
          const rawHip = computePixelAngle(S, H, K, vw, vh);
          const rawElbow = computePixelAngle(S, E, W, vw, vh);
          const rawTrunk = Math.abs(
            Math.atan2((S.x - H.x) * vw, (H.y - S.y) * vh) * (180 / Math.PI)
          );

          const alpha = stateRef.current.emaAlpha;
          smoothRef.current.knee += alpha * (rawKnee - smoothRef.current.knee);
          smoothRef.current.hip += alpha * (rawHip - smoothRef.current.hip);
          smoothRef.current.elbow +=
            alpha * (rawElbow - smoothRef.current.elbow);
          smoothRef.current.trunk +=
            alpha * (rawTrunk - smoothRef.current.trunk);

          if (avgVis >= 0.55) {
            updateAutoPeaks(
              video.currentTime || 0,
              video.duration || 4,
              smoothRef.current.knee,
              smoothRef.current.hip,
              smoothRef.current.elbow
            );
          }

          historyRef.current.push({
            knee: smoothRef.current.knee,
            hip: smoothRef.current.hip,
            elbow: smoothRef.current.elbow,
          });
          if (historyRef.current.length > 130) historyRef.current.shift();

          const px = (p: Point) => ({ x: dx + p.x * dw, y: dy + p.y * dh });
          const drawSeg = (
            p1: { x: number; y: number },
            p2: { x: number; y: number },
            col: string
          ) => {
            ctx.strokeStyle = col;
            ctx.lineWidth = 4.5;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
          };
          const pS = px(S),
            pE = px(E),
            pW = px(W),
            pH = px(H),
            pK = px(K),
            pA = px(A);
          drawSeg(pA, pK, "#10b981");
          drawSeg(pK, pH, "#38bdf8");
          drawSeg(pH, pS, "#38bdf8");
          drawSeg(pS, pE, "#fbbf24");
          drawSeg(pE, pW, "#fbbf24");
          [pS, pE, pW, pH, pK, pA].forEach((pt) => {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = "#fbbf24";
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = "#0b1120";
            ctx.stroke();
          });
        });
        poseRef.current = pose;
        setMpStatus("ready");
      } catch {
        setMpStatus("offline");
      }
    }

    if (window.Pose) {
      setupPose();
    } else {
      const script = document.createElement("script");
      script.src =
        "https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5.1675469404/pose.js";
      script.crossOrigin = "anonymous";
      script.async = true;
      script.onload = () => setupPose();
      script.onerror = () => {
        if (!cancelled) setMpStatus("offline");
      };
      document.body.appendChild(script);
    }

    return () => {
      cancelled = true;
    };
  }, []);

  function drawGhostOnCtx(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    tVal: number
  ) {
    const g = lerp4(tVal, -0.025, -0.01);
    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = "rgba(148,163,184,0.55)";
    ctx.lineWidth = 3.5;
    const seg = (a: Point, b: Point) => {
      ctx.beginPath();
      ctx.moveTo(dx + a.x * dw, dy + a.y * dh);
      ctx.lineTo(dx + b.x * dw, dy + b.y * dh);
      ctx.stroke();
    };
    seg(g.A, g.K);
    seg(g.K, g.H);
    seg(g.H, g.S);
    seg(g.S, g.E);
    seg(g.E, g.W);
    ctx.beginPath();
    ctx.arc(
      dx + g.hd.x * dw,
      dy + g.hd.y * dh,
      Math.min(dw, dh) * 0.04,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.restore();
  }

  // حلقه اصلی رندر
  useEffect(() => {
    let rafId = 0;
    let lastTs = 0;
    let uiTick = 0;

    async function loop(ts: number) {
      if (!lastTs) lastTs = ts;
      const dt = (ts - lastTs) / 1000;
      lastTs = ts;

      const s = stateRef.current;
      const canvas = overlayRef.current;
      const video = videoRef.current;

      if (s.isDemoMode && canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          if (s.isPlaying) {
            demoTimeRef.current =
              (demoTimeRef.current + dt * s.playbackSpeed) % 4;
          }
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);
          const bg = ctx.createLinearGradient(0, 0, 0, h);
          bg.addColorStop(0, "#070b14");
          bg.addColorStop(0.8, "#0b1120");
          bg.addColorStop(1, "#152136");
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);

          ctx.strokeStyle = "rgba(36, 52, 77, 0.45)";
          ctx.lineWidth = 1;
          for (let x = 0; x < w; x += 48) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();
          }
          for (let y = 0; y < h; y += 48) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
          }

          ctx.strokeStyle = "rgba(251, 191, 36, 0.45)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(w * 0.05, h * 0.91);
          ctx.lineTo(w * 0.95, h * 0.91);
          ctx.stroke();

          ctx.strokeStyle = "#64748b";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(w * 0.9, h * 0.11);
          ctx.lineTo(w * 0.9, h * 0.27);
          ctx.stroke();
          ctx.strokeStyle = "#9f1239";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(w * 0.83, h * 0.22);
          ctx.lineTo(w * 0.9, h * 0.22);
          ctx.stroke();

          if (s.showGhost) {
            drawGhostOnCtx(ctx, 0, 0, w, h, demoTimeRef.current);
          }

          const p = lerp4(demoTimeRef.current);
          const rawKnee = computePixelAngle(p.H, p.K, p.A, w, h);
          const rawHip = computePixelAngle(p.S, p.H, p.K, w, h);
          const rawElbow = computePixelAngle(p.S, p.E, p.W, w, h);
          const rawTrunk = Math.abs(
            Math.atan2((p.S.x - p.H.x) * w, (p.H.y - p.S.y) * h) * (180 / Math.PI)
          );

          smoothRef.current.knee +=
            s.emaAlpha * (rawKnee - smoothRef.current.knee);
          smoothRef.current.hip += s.emaAlpha * (rawHip - smoothRef.current.hip);
          smoothRef.current.elbow +=
            s.emaAlpha * (rawElbow - smoothRef.current.elbow);
          smoothRef.current.trunk +=
            s.emaAlpha * (rawTrunk - smoothRef.current.trunk);

          updateAutoPeaks(
            demoTimeRef.current,
            4,
            smoothRef.current.knee,
            smoothRef.current.hip,
            smoothRef.current.elbow
          );

          historyRef.current.push({
            knee: smoothRef.current.knee,
            hip: smoothRef.current.hip,
            elbow: smoothRef.current.elbow,
          });
          if (historyRef.current.length > 130) historyRef.current.shift();

          const px = (pt: Point) => ({ x: pt.x * w, y: pt.y * h });
          const A = px(p.A),
            K = px(p.K),
            H = px(p.H),
            S = px(p.S),
            E = px(p.E),
            W = px(p.W),
            hd = px(p.hd),
            bl = px(p.bl);
          const seg = (
            a: { x: number; y: number },
            b: { x: number; y: number },
            col: string
          ) => {
            ctx.strokeStyle = col;
            ctx.lineWidth = 5;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          };
          seg(A, K, "#10b981");
          seg(K, H, "#38bdf8");
          seg(H, S, "#38bdf8");
          seg(S, E, "#fbbf24");
          seg(E, W, "#fbbf24");

          ctx.beginPath();
          ctx.arc(hd.x, hd.y, Math.min(w, h) * 0.042, 0, Math.PI * 2);
          ctx.fillStyle = "#152136";
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#fbbf24";
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(bl.x, bl.y, Math.min(w, h) * 0.036, 0, Math.PI * 2);
          ctx.fillStyle = "#ea580c";
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#0b1120";
          ctx.stroke();

          [A, K, H, S, E, W].forEach((pt) => {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = "#fbbf24";
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = "#0b1120";
            ctx.stroke();
          });

          if (uiTick % 8 === 0) {
            setCurrentPhaseLabel(p.label);
            setDisplayTime(`${demoTimeRef.current.toFixed(2)}s`);
            setScrubberVal(Number(demoTimeRef.current.toFixed(2)));
          }
        }
      } else if (!s.isDemoMode && video && canvas) {
        if (uiTick % 6 === 0) {
          setDisplayTime(`${(video.currentTime || 0).toFixed(2)}s`);
          if (!video.paused) {
            setScrubberVal(Number((video.currentTime || 0).toFixed(2)));
          }
        }
        if (poseRef.current && !mpBusyRef.current && video.readyState >= 2) {
          mpBusyRef.current = true;
          try {
            await poseRef.current.send({ image: video });
          } catch {
            mpBusyRef.current = false;
          }
        }
      }

      // نمودار کینماتیک زنده
      const kc = kinRef.current;
      if (kc) {
        const kctx = kc.getContext("2d");
        if (kctx) {
          const w = kc.width;
          const h = kc.height;
          kctx.clearRect(0, 0, w, h);
          kctx.strokeStyle = "rgba(36, 52, 77, 0.5)";
          kctx.lineWidth = 1;
          [0.25, 0.5, 0.75].forEach((f) => {
            kctx.beginPath();
            kctx.moveTo(0, h * f);
            kctx.lineTo(w, h * f);
            kctx.stroke();
          });
          const mapY = (d: number) =>
            h - ((Math.min(185, Math.max(40, d)) - 40) / 145) * (h - 12) - 6;
          const plot = (key: "knee" | "hip" | "elbow", color: string) => {
            const arr = historyRef.current;
            if (arr.length < 2) return;
            kctx.strokeStyle = color;
            kctx.lineWidth = 2;
            kctx.beginPath();
            arr.forEach((pt, i) => {
              const x = (i / Math.max(1, arr.length - 1)) * w;
              const y = mapY(pt[key]);
              if (i === 0) kctx.moveTo(x, y);
              else kctx.lineTo(x, y);
            });
            kctx.stroke();
          };
          plot("knee", "#10b981");
          plot("hip", "#38bdf8");
          plot("elbow", "#fbbf24");
        }
      }

      uiTick++;
      if (uiTick % 10 === 0) {
        setLiveAngles({
          knee: Math.round(smoothRef.current.knee),
          hip: Math.round(smoothRef.current.hip),
          elbow: Math.round(smoothRef.current.elbow),
          trunk: Math.round(smoothRef.current.trunk),
        });

        const pk = autoPeaksRef.current;
        if (pk.hasRealTracking) {
          setCapturedPhases((prev) => ({
            load:
              prev.load.lockedByCoach || pk.load.measured >= 180
                ? prev.load
                : pk.load,
            drive:
              prev.drive.lockedByCoach || pk.drive.measured <= 0
                ? prev.drive
                : pk.drive,
            release:
              prev.release.lockedByCoach || pk.release.measured <= 0
                ? prev.release
                : pk.release,
            landing:
              prev.landing.lockedByCoach || pk.landing.measured >= 180
                ? prev.landing
                : pk.landing,
          }));
        }
      }

      rafId = requestAnimationFrame(loop);
    }

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // محاسبه جدول ۴ فاز بر اساس داده‌های واقعی ثبت‌شده (بدون دستکاری مصنوعی)
  const phases: PhaseResult[] = useMemo(() => {
    const band = AGE_BANDS[ageGroup] || AGE_BANDS["U12-U14"];
    return [
      {
        key: "load",
        name: "۱. آماده‌سازی و بارگذاری (Load / Dip)",
        jointLabel: "زانو",
        measured: capturedPhases.load.measured,
        min: band.loadKnee[0],
        max: band.loadKnee[1],
        band: `${band.loadKnee[0]}°–${band.loadKnee[1]}°`,
        ms: capturedPhases.load.timeMs,
        lockedByCoach: capturedPhases.load.lockedByCoach,
        ...evalScoreAndStatus(
          capturedPhases.load.measured,
          band.loadKnee[0],
          band.loadKnee[1]
        ),
      },
      {
        key: "drive",
        name: "۲. انتقال نیرو (Drive / Ascent)",
        jointLabel: "لگن",
        measured: capturedPhases.drive.measured,
        min: band.driveHip[0],
        max: band.driveHip[1],
        band: `${band.driveHip[0]}°–${band.driveHip[1]}°`,
        ms: capturedPhases.drive.timeMs,
        lockedByCoach: capturedPhases.drive.lockedByCoach,
        ...evalScoreAndStatus(
          capturedPhases.drive.measured,
          band.driveHip[0],
          band.driveHip[1]
        ),
      },
      {
        key: "release",
        name: "۳. اوج و رهاسازی (Release Extension)",
        jointLabel: "آرنج",
        measured: capturedPhases.release.measured,
        min: band.releaseElbow[0],
        max: band.releaseElbow[1],
        band: `${band.releaseElbow[0]}°–${band.releaseElbow[1]}°`,
        ms: capturedPhases.release.timeMs,
        lockedByCoach: capturedPhases.release.lockedByCoach,
        ...evalScoreAndStatus(
          capturedPhases.release.measured,
          band.releaseElbow[0],
          band.releaseElbow[1]
        ),
      },
      {
        key: "landing",
        name: "۴. پیگیری و فرود (Landing Absorption)",
        jointLabel: "زانو",
        measured: capturedPhases.landing.measured,
        min: band.landKnee[0],
        max: band.landKnee[1],
        band: `${band.landKnee[0]}°–${band.landKnee[1]}°`,
        ms: capturedPhases.landing.timeMs,
        lockedByCoach: capturedPhases.landing.lockedByCoach,
        ...evalScoreAndStatus(
          capturedPhases.landing.measured,
          band.landKnee[0],
          band.landKnee[1]
        ),
      },
    ];
  }, [ageGroup, capturedPhases]);

  const compositeScore = useMemo(() => {
    const avg = phases.reduce((s, p) => s + p.score, 0) / phases.length;
    return Math.round(avg);
  }, [phases]);

  const dynamicFeedback = useMemo(
    () => buildDynamicFeedback(skill, phases, ageGroup),
    [skill, phases, ageGroup]
  );

  function handleVideoFile(file: File | undefined) {
    if (!file || !videoRef.current) return;
    if (videoObjUrlRef.current) URL.revokeObjectURL(videoObjUrlRef.current);
    const url = URL.createObjectURL(file);
    videoObjUrlRef.current = url;

    setIsDemoMode(false);
    historyRef.current = [];
    resetPhasePeaks();
    setCapturedPhases({
      load: { measured: 118, timeMs: 0, lockedByCoach: false },
      drive: { measured: 148, timeMs: 0, lockedByCoach: false },
      release: { measured: 160, timeMs: 0, lockedByCoach: false },
      landing: { measured: 125, timeMs: 0, lockedByCoach: false },
    });

    videoRef.current.src = url;
    videoRef.current.playbackRate = playbackSpeed;
    videoRef.current.onloadedmetadata = () => {
      const dur = videoRef.current?.duration || 4;
      setScrubberMax(Number(dur.toFixed(2)));
      setTotalTime(`${dur.toFixed(2)}s`);
    };
    void videoRef.current.play().catch(() => {});
    setIsPlaying(true);
    setMsg({
      text: "ویدیو بارگذاری شد. در حین پخش، قله‌های ۴ فاز خودکار ثبت می‌شوند.",
      type: "ok",
    });
  }

  async function handleSaveEvaluation(targetStatus: "draft" | "sent") {
    if (!selectedAthleteId) {
      setMsg({ text: "لطفاً یک بازیکن انتخاب کنید.", type: "err" });
      return;
    }
    setSaving(true);
    setMsg(null);

    const skillTitle = SKILL_NAMES[skill] || skill;
    const scoreOutOf5 = Number((compositeScore / 20).toFixed(1));

    // ثبت اسنپ‌شات فشرده از فریم فعلی بوم (برای نمایش در پنل والدین)
    let snapshotDataUrl: string | null = null;
    try {
      if (overlayRef.current) {
        snapshotDataUrl = overlayRef.current.toDataURL("image/jpeg", 0.72);
      }
    } catch {
      snapshotDataUrl = null;
    }

    const coachReport = [
      `امتیاز کل: ${compositeScore}/100 (${scoreOutOf5} از ۵) | اطمینان تشخیص: ${confidence}%`,
      `رده سنی: ${ageGroup} | دست غالب: ${dominantHand === "right" ? "راست" : "چپ"} | نما: ${cameraAngle}`,
      ...phases.map(
        (p) =>
          `• ${p.name}: ${p.measured}° (مرجع ${p.band} | زمان ${p.ms}ms) — ${p.status}`
      ),
      `تحلیل فنی: ${dynamicFeedback.coachFeedback}`,
      `تمرین اصلاحی: ${dynamicFeedback.drill}`,
    ].join("\n");

    const parentReport = [
      `خلاصه ارزیابی مهارت «${skillTitle}» (امتیاز ${scoreOutOf5} از ۵):`,
      dynamicFeedback.parentFeedback,
      `پیام انگیزشی برای بازیکن: ${dynamicFeedback.playerFeedback}`,
      `تمرین پیشنهادی این هفته: ${dynamicFeedback.drill}`,
    ].join("\n");

    const { error } = await supabase.from("athlete_motion_analyses").insert({
      athlete_id: selectedAthleteId,
      coach_id: actorProfileId || null,
      analysis_type: skill,
      title: `ارزیابی بیومکانیک — ${skillTitle}`,
      snapshot_url: snapshotDataUrl,
      metrics: {
        age_group: ageGroup,
        dominant_hand: dominantHand,
        camera_angle: cameraAngle,
        confidence_pct: confidence,
        composite_score: compositeScore,
        phases,
      },
      overall_score: scoreOutOf5,
      coach_report: coachReport,
      parent_report: parentReport,
      status: targetStatus,
      record_date_jalali: getTodayJalali(),
      sent_at: targetStatus === "sent" ? new Date().toISOString() : null,
    });

    if (error) {
      setMsg({ text: "خطا در ذخیره ارزیابی: " + error.message, type: "err" });
    } else {
      setMsg({
        text:
          targetStatus === "sent"
            ? "گزارش بیومکانیک همراه با اسنپ‌شات ذخیره و برای والدین/ورزشکار ارسال شد."
            : "پیش‌نویس ارزیابی ذخیره شد.",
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
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#9f1239] to-[#881337] border border-[#fbbf24]/50 flex items-center justify-center text-[#fbbf24] shrink-0">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-[#fbbf24]">
              پلتفرم آنالیز بیومکانیک و پیشرفت بازیکن
            </h3>
            <p className="text-[11px] text-slate-300">
              آکادمی بسکتبال کسری | MediaPipe Pose + EMA + پایش واقعی ۴ فاز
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
                  : "bg-orange-400"
              }`}
            />
            <span className="text-slate-200">
              {mpStatus === "ready"
                ? "MediaPipe Pose آماده"
                : mpStatus === "loading"
                ? "بارگذاری Pose..."
                : "حالت شبیه‌ساز آفلاین"}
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
            ۱. آنالیز زنده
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
            ۲. گزارش ۳ لایه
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

      {!isDemoMode && confidence < 65 && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/50 bg-amber-950/50 px-3 py-2 text-[11px] font-bold text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            اطمینان تشخیص مفاصل پایین است ({confidence}%). برای پایایی علمی،
            مطمئن شوید کل بدن در کادر و نور محیط کافی باشد (زاویه ۹۰ درجه
            نیم‌رخ).
          </span>
        </div>
      )}

      {activeTab === "analyzer" ? (
        <div className="space-y-4">
          {/* تنظیمات */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 bg-[#152136] border border-[#24344d] rounded-2xl p-3">
            <label className="space-y-1 block">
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
              <span className="font-bold text-slate-300">رده سنی</span>
              <select
                value={ageGroup}
                onChange={(e) => setAgeGroup(e.target.value)}
                className="w-full bg-[#0b1120] border border-[#24344d] rounded-xl px-2.5 py-1.5 font-bold"
              >
                <option value="U10">U10</option>
                <option value="U12-U14">U12-U14</option>
                <option value="U15-U17">U15-U17</option>
                <option value="Pro">Pro</option>
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-300">مهارت</span>
              <select
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                className="w-full bg-[#0b1120] border border-[#24344d] rounded-xl px-2.5 py-1.5 font-bold"
              >
                <option value="shooting">شوت ایستاده</option>
                <option value="layup">لی‌آپ</option>
                <option value="dribble">دریبل و Rip &amp; Rock</option>
                <option value="defense">فرود و دفاع</option>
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
              <span className="font-bold text-slate-300">زاویه دوربین</span>
              <select
                value={cameraAngle}
                onChange={(e) => setCameraAngle(e.target.value)}
                className="w-full bg-[#0b1120] border border-[#24344d] rounded-xl px-2.5 py-1.5 font-bold"
              >
                <option value="sagittal">ساژیتال / نیم‌رخ ۹۰°</option>
                <option value="frontal">فرانتال / روبه‌رو ۰°</option>
                <option value="angle45">زاویه ۴۵° لی‌آپ</option>
              </select>
            </label>
          </div>

          {/* نوار فیلم‌برداری مستقیم، آپلود و شبیه‌ساز */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#152136] border border-[#24344d] rounded-2xl p-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#881337] hover:bg-[#9f1239] border border-[#fbbf24]/40 px-3.5 py-2 font-black text-white transition"
              >
                <Camera className="h-4 w-4 text-[#fbbf24]" />
                <span>فیلم‌برداری مستقیم</span>
              </button>
              <input
                ref={cameraInputRef}
                type="file"
                accept="video/*"
                capture="environment"
                onChange={(e) => handleVideoFile(e.target.files?.[0])}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b1120] hover:bg-slate-800 border border-[#24344d] px-3.5 py-2 font-bold transition"
              >
                <Upload className="h-4 w-4 text-[#fbbf24]" />
                <span>آپلود فیلم واقعی</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                onChange={(e) => handleVideoFile(e.target.files?.[0])}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => {
                  setIsDemoMode(true);
                  videoRef.current?.pause();
                  resetPhasePeaks();
                  setScrubberMax(4);
                  setTotalTime("4.00s");
                  setIsPlaying(true);
                }}
                className="px-3 py-2 rounded-xl bg-[#0b1120] border border-[#fbbf24]/50 text-[#fbbf24] font-bold"
              >
                حالت شبیه‌ساز
              </button>
            </div>

            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
              <span className="text-slate-300">هموارسازی EMA:</span>
              <input
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                value={emaAlpha}
                onChange={(e) => setEmaAlpha(Number(e.target.value))}
                className="w-20 accent-[#fbbf24]"
              />
              <span className="font-mono text-[#fbbf24]" dir="ltr">
                {emaAlpha.toFixed(2)}
              </span>
            </div>
          </div>

          {/* نمایشگر اصلی + زوایای لحظه‌ای و نمودار کینماتیک */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 bg-[#152136] border border-[#24344d] rounded-2xl p-3 space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#fbbf24]">
                  {isDemoMode ? `فاز شبیه‌ساز: ${currentPhaseLabel}` : "پایش زنده ویدیوی واقعی"}
                </span>
                <span
                  className={`font-bold ${
                    confidence >= 65 ? "text-emerald-400" : "text-amber-400"
                  }`}
                  dir="ltr"
                >
                  Confidence: {confidence}%
                </span>
              </div>

              <div className="relative w-full aspect-video bg-[#070b14] rounded-xl border border-[#24344d] overflow-hidden">
                <video
                  ref={videoRef}
                  className="hidden"
                  playsInline
                  muted
                  loop
                  crossOrigin="anonymous"
                />
                <canvas
                  ref={overlayRef}
                  width={768}
                  height={432}
                  className="w-full h-full block"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono text-[#fbbf24] w-11 text-center" dir="ltr">
                  {displayTime}
                </span>
                <input
                  type="range"
                  min={0}
                  max={scrubberMax}
                  step={0.01}
                  value={scrubberVal}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setScrubberVal(v);
                    if (isDemoMode) demoTimeRef.current = v;
                    else if (videoRef.current) videoRef.current.currentTime = v;
                  }}
                  className="flex-1 accent-[#fbbf24]"
                />
                <span className="font-mono text-slate-400 w-11 text-center" dir="ltr">
                  {totalTime}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      const f = 1 / 30;
                      if (isDemoMode)
                        demoTimeRef.current = Math.max(0, demoTimeRef.current - f);
                      else if (videoRef.current) {
                        videoRef.current.pause();
                        videoRef.current.currentTime = Math.max(
                          0,
                          videoRef.current.currentTime - f
                        );
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-[#0b1120] border border-[#24344d] font-bold text-slate-200"
                  >
                    1- فریم
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !isPlaying;
                      setIsPlaying(next);
                      if (!isDemoMode && videoRef.current) {
                        if (next) void videoRef.current.play().catch(() => {});
                        else videoRef.current.pause();
                      }
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#881337] text-[#fbbf24] font-black"
                  >
                    {isPlaying ? (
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
                      setIsPlaying(false);
                      const f = 1 / 30;
                      if (isDemoMode)
                        demoTimeRef.current = (demoTimeRef.current + f) % 4;
                      else if (videoRef.current) {
                        videoRef.current.pause();
                        videoRef.current.currentTime = Math.min(
                          videoRef.current.duration || 4,
                          videoRef.current.currentTime + f
                        );
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-[#0b1120] border border-[#24344d] font-bold text-slate-200"
                  >
                    1+ فریم
                  </button>

                  {[0.1, 0.25, 0.5, 1].map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => {
                        setPlaybackSpeed(sp);
                        if (!isDemoMode && videoRef.current) {
                          videoRef.current.playbackRate = sp;
                        }
                      }}
                      className={`px-2 py-1 rounded-lg font-bold ${
                        playbackSpeed === sp
                          ? "bg-[#fbbf24] text-[#0b1120]"
                          : "bg-[#0b1120] text-slate-300"
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>

                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showGhost}
                    onChange={(e) => setShowGhost(e.target.checked)}
                    className="accent-[#fbbf24]"
                  />
                  <span>اسکلت مرجع (Ghost)</span>
                </label>
              </div>
            </div>

            <div className="lg:col-span-4 bg-[#152136] border border-[#24344d] rounded-2xl p-3 flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: "زانو (Knee)", val: liveAngles.knee, color: "#10b981" },
                  { label: "لگن (Hip)", val: liveAngles.hip, color: "#38bdf8" },
                  { label: "آرنج (Elbow)", val: liveAngles.elbow, color: "#fbbf24" },
                  { label: "تنه (Trunk)", val: liveAngles.trunk, color: "#f59e0b" },
                ].map((c) => (
                  <div
                    key={c.label}
                    className="bg-[#0b1120] border border-[#24344d] rounded-xl p-2.5"
                  >
                    <div className="text-[10px] text-slate-400">{c.label}</div>
                    <div
                      className="text-lg font-black mt-0.5"
                      style={{ color: c.color }}
                      dir="ltr"
                    >
                      {c.val}°
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex-1 bg-[#0b1120] border border-[#24344d] rounded-xl p-2 flex flex-col gap-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-slate-200">
                    نمودار کینماتیک زنده
                  </span>
                  <span className="text-slate-400">زانو / لگن / آرنج</span>
                </div>
                <canvas
                  ref={kinRef}
                  width={320}
                  height={160}
                  className="w-full h-36 block"
                />
              </div>
            </div>
          </div>

          {/* جدول ۴ فاز حرکتی با ردیابی خودکار + قفل فریم دستی */}
          <div className="bg-[#152136] border border-[#24344d] rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-black text-[#fbbf24]">
                  تحلیل تفکیکی ۴ فاز حرکتی (امتیاز کل: {compositeScore}/100)
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  زاویه داخلی مفصل (۱۸۰° = کاملاً صاف) • ابزار غربالگری دوبعدی
                  میدانی
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetPhasePeaks();
                    setCapturedPhases((prev) => ({
                      load: { ...prev.load, lockedByCoach: false },
                      drive: { ...prev.drive, lockedByCoach: false },
                      release: { ...prev.release, lockedByCoach: false },
                      landing: { ...prev.landing, lockedByCoach: false },
                    }));
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#0b1120] border border-[#24344d] text-slate-300 px-3 py-2 font-bold"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>پایش مجدد</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveEvaluation("sent")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 font-black disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>ذخیره و ارسال برای والدین/ورزشکار</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveEvaluation("draft")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b1120] border border-[#fbbf24]/40 text-[#fbbf24] px-4 py-2 font-black disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span>پیش‌نویس</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#24344d]">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0b1120] text-[#fbbf24]">
                  <tr>
                    <th className="p-2.5">فاز حرکتی</th>
                    <th className="p-2.5">زاویه ثبت‌شده</th>
                    <th className="p-2.5">مرجع {ageGroup}</th>
                    <th className="p-2.5">زمان (ms)</th>
                    <th className="p-2.5">امتیاز</th>
                    <th className="p-2.5">وضعیت</th>
                    <th className="p-2.5">دقت دستی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e293b]">
                  {phases.map((p) => (
                    <tr key={p.key}>
                      <td className="p-2.5 font-bold">{p.name}</td>
                      <td className="p-2.5 font-black text-[#fbbf24]" dir="ltr">
                        {p.measured}°
                      </td>
                      <td className="p-2.5 text-slate-300" dir="ltr">
                        {p.band}
                      </td>
                      <td className="p-2.5 font-mono text-slate-300" dir="ltr">
                        {p.ms} ms
                      </td>
                      <td
                        className="p-2.5 font-black"
                        style={{ color: p.color }}
                        dir="ltr"
                      >
                        {p.score}/100
                      </td>
                      <td className="p-2.5">
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                          style={{
                            background: `${p.color}22`,
                            color: p.color,
                            border: `1px solid ${p.color}66`,
                          }}
                        >
                          {p.status}
                        </span>
                      </td>
                      <td className="p-2.5">
                        <button
                          type="button"
                          onClick={() => lockCurrentFrameForPhase(p.key)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                            p.lockedByCoach
                              ? "bg-emerald-900/70 text-emerald-200 border border-emerald-500/50"
                              : "bg-[#0b1120] hover:bg-slate-800 text-slate-300 border border-[#24344d]"
                          }`}
                        >
                          <Crosshair className="h-3 w-3" />
                          <span>
                            {p.lockedByCoach ? "قفل‌شده ✓" : "ثبت این فریم"}
                          </span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : activeTab === "report" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-black text-[#fbbf24]">
                گزارش هوشمند ۳ لایه ({SKILL_NAMES[skill] || skill})
              </h4>
              <p className="text-[11px] text-slate-400">
                تولیدشده به‌صورت پویا بر اساس ضعیف‌ترین فاز: {dynamicFeedback.weakestName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#881337] text-[#fbbf24] px-3 py-1.5 font-black"
            >
              <Printer className="h-4 w-4" /> چاپ / PDF
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#152136] border border-[#881337]/70 p-4 space-y-1.5">
              <div className="font-black text-[#fbbf24] inline-flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5" /> ۱. تحلیل فنی مربی
              </div>
              <p className="text-slate-200 leading-6">
                {dynamicFeedback.coachFeedback}
              </p>
            </div>
            <div className="rounded-xl bg-[#152136] border border-emerald-500/50 p-4 space-y-1.5">
              <div className="font-black text-emerald-400">
                ۲. پیام انگیزشی بازیکن
              </div>
              <p className="text-slate-200 leading-6">
                {dynamicFeedback.playerFeedback}
              </p>
            </div>
            <div className="rounded-xl bg-[#152136] border border-sky-500/50 p-4 space-y-1.5">
              <div className="font-black text-sky-400 inline-flex items-center gap-1">
                <UserCheck className="h-3.5 w-3.5" /> ۳. گزارش شفاف والدین
              </div>
              <p className="text-slate-200 leading-6">
                {dynamicFeedback.parentFeedback}
              </p>
            </div>
          </div>
          <div className="rounded-xl bg-[#152136] border-r-4 border-[#fbbf24] p-4 space-y-1">
            <div className="font-black text-[#fbbf24]">
              تمرین اصلاحی پیشنهادی (Corrective Drill)
            </div>
            <p className="text-slate-200 leading-6">{dynamicFeedback.drill}</p>
          </div>
        </div>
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
