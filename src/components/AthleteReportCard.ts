"use client";

import AthleteMediaLibrary from "@/components/AthleteMediaLibrary";
import AthleteExtrasPanel from "@/components/AthleteExtrasPanel";
import AthleteAdvancedProfile from "@/components/AthleteAdvancedProfile";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { resolveMediaUrl } from "@/lib/media";
import {
  Trophy,
  CalendarDays,
  UserCheck,
  Ruler,
  Dumbbell,
  Save,
  CheckCircle2,
  Activity,
  Award,
  IdCard,
  Clock,
} from "lucide-react";

type ViewerRole = "coach" | "parent" | "athlete";

interface AthleteReportCardProps {
  athleteId: string;
  athleteName?: string;
  classCode?: string | null;
  levelTitle?: string | null;
  isAthleteView?: boolean;
  viewerRole?: ViewerRole;
  topSlot?: React.ReactNode;
}

interface AttendanceRow {
  session_number: number;
  session_date?: string | null;
  session_date_jalali?: string | null;
  status: string;
  note?: string | null;
  created_at?: string | null;
}

interface ProfileInfo {
  birth_date: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  dominant_hand: string | null;
  jersey_size: string | null;
  experience_years: number | null;
  medical_notes: string | null;
  member_code: string | null;
  avatar_url: string | null;
}

interface MeasurementRow {
  id: string;
  height_cm: number | null;
  weight_kg: number | null;
  bmi: number | null;
  recorded_date_jalali: string | null;
  recorded_at: string;
}

interface DrillRow {
  id: string;
  title: string;
  instructions: string | null;
  video_url: string | null;
  xp_reward: number;
  day_of_week: string | null;
  due_date_jalali: string | null;
  is_active: boolean;
}

interface DrillSubmissionRow {
  drill_id: string;
  status: string;
  created_at?: string | null;
}

interface FitnessRecordRow {
  id: string;
  test_title: string;
  unit: string;
  result_value: string | number | null;
  note: string | null;
  date_raw: string | null;
}

interface BehaviorLogRow {
  id: string;
  tag: string | null;
  note: string | null;
  date_raw: string | null;
}

function toJalali(dateInput?: string | null): string {
  if (!dateInput) return "—";
  const trimmed = String(dateInput).trim();
  if (!trimmed) return "—";
  // اگر تاریخ از قبل شمسی باشد، همان را برگردان
  if (/^1[34]\d{2}[\/\-]\d{1,2}[\/\-]\d{1,2}/.test(trimmed)) {
    return trimmed;
  }
  try {
    const d = new Date(trimmed);
    if (Number.isNaN(d.getTime())) return trimmed;
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return trimmed;
  }
}

function getTodayJalali(): string {
  return toJalali(new Date().toISOString());
}

function toEnglishDigits(str: string): string {
  return str
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .trim();
}

function parseOptionalNumber(raw: string): number | null {
  const cleaned = toEnglishDigits(raw);
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function normalizeAttendanceStatus(
  statusRaw?: string | null
): "present" | "late" | "absent" {
  const s = String(statusRaw || "").trim().toLowerCase();
  if (["present", "حاضر", "on_time"].includes(s)) return "present";
  if (["late", "تأخیر", "تاخیر"].includes(s)) return "late";
  return "absent";
}

export default function AthleteReportCard({
  athleteId,
  athleteName = "ورزشکار",
  classCode = null,
  levelTitle = null,
  isAthleteView = false,
  viewerRole = "athlete",
  topSlot,
}: AthleteReportCardProps) {
  const [loading, setLoading] = useState(true);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [drills, setDrills] = useState<DrillRow[]>([]);
  const [submissions, setSubmissions] = useState<DrillSubmissionRow[]>([]);
  const [measurements, setMeasurements] = useState<MeasurementRow[]>([]);
  const [fitnessRecords, setFitnessRecords] = useState<FitnessRecordRow[]>([]);
  const [behaviorLogs, setBehaviorLogs] = useState<BehaviorLogRow[]>([]);
  const [memberCode, setMemberCode] = useState<string>("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const safeName = (athleteName || "ورزشکار").trim() || "ورزشکار";
  const safeInitial = safeName.charAt(0) || "ک";
  const resolvedAvatarUrl = resolveMediaUrl(avatarUrl);

  useEffect(() => {
    setAvatarFailed(false);
  }, [resolvedAvatarUrl]);

  // فرم اطلاعات فردی
  const [infoForm, setInfoForm] = useState({
    birth_date: "",
    height_cm: "",
    weight_kg: "",
    dominant_hand: "راست‌دست",
    jersey_size: "M",
    experience_years: "",
    medical_notes: "",
  });
  const [savingInfo, setSavingInfo] = useState(false);
  const [infoMsg, setInfoMsg] = useState<{
    text: string;
    type: "ok" | "err";
  } | null>(null);
  const [drillMsg, setDrillMsg] = useState<string | null>(null);
  const [submittingDrillId, setSubmittingDrillId] = useState<string | null>(
    null
  );

  const loadAll = useCallback(async () => {
    if (!athleteId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [profRes, attRes, drlRes, subRes, measRes, fitRes, behRes] =
        await Promise.all([
          supabase
            .from("profiles")
            .select(
              "birth_date, height_cm, weight_kg, dominant_hand, jersey_size, experience_years, medical_notes, member_code, avatar_url"
            )
            .eq("id", athleteId)
            .maybeSingle(),
          supabase
            .from("attendance")
            .select(
              "session_number, session_date, session_date_jalali, status, note, created_at"
            )
            .eq("athlete_id", athleteId)
            .order("session_number", { ascending: true }),
          supabase
            .from("home_drills")
            .select(
              "id, title, instructions, video_url, xp_reward, day_of_week, due_date_jalali, is_active"
            )
            .eq("is_active", true)
            .order("created_at", { ascending: false }),
          supabase
            .from("athlete_drill_submissions")
            .select("drill_id, status, created_at")
            .eq("athlete_id", athleteId),
          supabase
            .from("athlete_measurements")
            .select(
              "id, height_cm, weight_kg, bmi, recorded_date_jalali, recorded_at"
            )
            .eq("athlete_id", athleteId)
            .order("recorded_at", { ascending: false })
            .limit(8),
          supabase
            .from("athlete_fitness_results")
            .select(
              "id, eval_period, result_value, test_date, note, created_at, fitness_test_definitions(title, unit)"
            )
            .eq("athlete_id", athleteId)
            .order("created_at", { ascending: false })
            .limit(10),
          supabase
            .from("athlete_behavior_logs")
            .select("id, log_type, tag, note, log_date, created_at")
            .eq("athlete_id", athleteId)
            .order("created_at", { ascending: false })
            .limit(10),
        ]);

      if (!profRes.error && profRes.data) {
        const p = profRes.data as ProfileInfo;
        setMemberCode(
          p.member_code || `KSR-${athleteId.slice(0, 6).toUpperCase()}`
        );
        setAvatarUrl(p.avatar_url || null);
        setInfoForm({
          birth_date: p.birth_date || "",
          height_cm: p.height_cm != null ? String(p.height_cm) : "",
          weight_kg: p.weight_kg != null ? String(p.weight_kg) : "",
          dominant_hand: p.dominant_hand || "راست‌دست",
          jersey_size: p.jersey_size || "M",
          experience_years:
            p.experience_years != null ? String(p.experience_years) : "",
          medical_notes: p.medical_notes || "",
        });
      }

      if (!attRes.error && attRes.data) {
        setAttendance(attRes.data as AttendanceRow[]);
      }
      if (!drlRes.error && drlRes.data) {
        setDrills(drlRes.data as DrillRow[]);
      }
      if (!subRes.error && subRes.data) {
        setSubmissions(subRes.data as DrillSubmissionRow[]);
      }
      if (!measRes.error && measRes.data) {
        setMeasurements(measRes.data as MeasurementRow[]);
      }

      if (!fitRes.error && fitRes.data) {
        const normalizedFitness: FitnessRecordRow[] = (
          fitRes.data as Record<string, unknown>[]
        ).map((row, idx) => {
          const rawDef = row.fitness_test_definitions as
            | { title?: string | null; unit?: string | null }
            | Array<{ title?: string | null; unit?: string | null }>
            | null
            | undefined;
          const def = Array.isArray(rawDef) ? rawDef[0] : rawDef;
          return {
            id: String(row.id ?? idx),
            test_title: String(def?.title || "آزمون جسمانی"),
            unit: String(def?.unit || ""),
            result_value:
              (row.result_value as string | number | null | undefined) ?? null,
            note: typeof row.note === "string" ? row.note : null,
            date_raw:
              (typeof row.test_date === "string" && row.test_date) ||
              (typeof row.created_at === "string" && row.created_at) ||
              null,
          };
        });
        setFitnessRecords(normalizedFitness);
      } else if (fitRes.error) {
        // fallback بدون join در صورت محدودیت RLS روی fitness_test_definitions
        const fallbackFit = await supabase
          .from("athlete_fitness_results")
          .select("id, eval_period, result_value, test_date, note, created_at")
          .eq("athlete_id", athleteId)
          .order("created_at", { ascending: false })
          .limit(10);

        if (!fallbackFit.error && fallbackFit.data) {
          setFitnessRecords(
            (fallbackFit.data as Record<string, unknown>[]).map((row, idx) => ({
              id: String(row.id ?? idx),
              test_title: "آزمون جسمانی",
              unit: "",
              result_value:
                (row.result_value as string | number | null | undefined) ?? null,
              note: typeof row.note === "string" ? row.note : null,
              date_raw:
                (typeof row.test_date === "string" && row.test_date) ||
                (typeof row.created_at === "string" && row.created_at) ||
                null,
            }))
          );
        }
      }

      if (!behRes.error && behRes.data) {
        const normalizedBehaviors: BehaviorLogRow[] = (
          behRes.data as Record<string, unknown>[]
        ).map((row, idx) => ({
          id: String(row.id ?? idx),
          tag: typeof row.tag === "string" ? row.tag : null,
          note: typeof row.note === "string" ? row.note : null,
          date_raw:
            (typeof row.log_date === "string" && row.log_date) ||
            (typeof row.created_at === "string" && row.created_at) ||
            null,
        }));
        setBehaviorLogs(normalizedBehaviors);
      }
    } finally {
      setLoading(false);
    }
  }, [athleteId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // محاسبه مجموع XP
  const totalXp = useMemo(() => {
    const attXp = attendance.reduce((sum, a) => {
      const normalized = normalizeAttendanceStatus(a.status);
      if (normalized === "present") return sum + 15;
      if (normalized === "late") return sum + 5;
      return sum;
    }, 0);

    const doneDrillIds = new Set(
      submissions
        .filter((s) => s.status !== "assigned" && s.status !== "rejected")
        .map((s) => s.drill_id)
    );
    const drillXp = drills
      .filter((d) => doneDrillIds.has(d.id))
      .reduce((sum, d) => sum + (d.xp_reward || 0), 0);

    return attXp + drillXp;
  }, [attendance, drills, submissions]);

  const currentRank = useMemo(() => {
    if (totalXp >= 600) return { title: "ستاره طلایی کسری", next: 1000 };
    if (totalXp >= 300) return { title: "بازیکن پیشرفته", next: 600 };
    if (totalXp >= 120) return { title: "بازیکن رو به رشد", next: 300 };
    return { title: "استعداد نوظهور", next: 120 };
  }, [totalXp]);

  const xpProgress = Math.min(
    100,
    Math.round((totalXp / currentRank.next) * 100)
  );

  // نقشه ۲۴ جلسه حضور و غیاب
  const attendanceBySession = useMemo(() => {
    const map: Record<number, AttendanceRow> = {};
    for (const row of attendance) {
      map[row.session_number] = row;
    }
    return map;
  }, [attendance]);

  const presentCount = attendance.filter(
    (a) => normalizeAttendanceStatus(a.status) === "present"
  ).length;
  const lateCount = attendance.filter(
    (a) => normalizeAttendanceStatus(a.status) === "late"
  ).length;
  const absentCount = attendance.filter(
    (a) => normalizeAttendanceStatus(a.status) === "absent"
  ).length;

  async function handleSavePersonalInfo(e: React.FormEvent) {
    e.preventDefault();
    setSavingInfo(true);
    setInfoMsg(null);

    const h = parseOptionalNumber(infoForm.height_cm);
    const w = parseOptionalNumber(infoForm.weight_kg);
    const exp = parseOptionalNumber(infoForm.experience_years);

    if (
      (infoForm.height_cm.trim() && h === null) ||
      (infoForm.weight_kg.trim() && w === null) ||
      (infoForm.experience_years.trim() && exp === null)
    ) {
      setInfoMsg({
        text: "لطفاً قد، وزن و سابقه را به‌صورت عدد معتبر وارد کنید.",
        type: "err",
      });
      setSavingInfo(false);
      return;
    }

    const { error } = await supabase
      .from("profiles")
      .update({
        birth_date: infoForm.birth_date.trim() || null,
        height_cm: h,
        weight_kg: w,
        dominant_hand: infoForm.dominant_hand || null,
        jersey_size: infoForm.jersey_size || null,
        experience_years: exp,
        medical_notes: infoForm.medical_notes.trim() || null,
      })
      .eq("id", athleteId);

    if (error) {
      setInfoMsg({
        text: "خطا در ذخیره مشخصات: " + error.message,
        type: "err",
      });
      setSavingInfo(false);
      return;
    }

    // ثبت در تاریخچه رشد قد و وزن (BMI) در صورت وارد شدن قد یا وزن
    if (h || w) {
      const bmi =
        h && w && h > 0
          ? Number((w / ((h / 100) * (h / 100))).toFixed(1))
          : null;
      const { error: measErr } = await supabase
        .from("athlete_measurements")
        .insert({
          athlete_id: athleteId,
          height_cm: h,
          weight_kg: w,
          bmi,
          recorded_date_jalali: getTodayJalali(),
        });

      if (measErr) {
        setInfoMsg({
          text:
            "مشخصات ذخیره شد، اما ثبت رکورد رشد در تاریخچه انجام نشد: " +
            measErr.message,
          type: "err",
        });
        setSavingInfo(false);
        await loadAll();
        return;
      }
    }

    setInfoMsg({
      text: "مشخصات فردی و رکورد قد/وزن با موفقیت ذخیره شد.",
      type: "ok",
    });
    setSavingInfo(false);
    await loadAll();
  }

  async function handleCompleteDrill(drillId: string) {
    setSubmittingDrillId(drillId);
    setDrillMsg(null);
    const { error } = await supabase.from("athlete_drill_submissions").insert({
      athlete_id: athleteId,
      drill_id: drillId,
      status: "completed_by_athlete",
    });

    if (error) {
      setDrillMsg("خطا در ثبت انجام تمرین: " + error.message);
    }
    setSubmittingDrillId(null);
    await loadAll();
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-5 border border-slate-200 text-xs font-bold text-slate-500 text-center">
        در حال بارگذاری کارنامه ۳۶۰ درجه {safeName}...
      </div>
    );
  }

  const displayLevelLabel = levelTitle
    ? `${levelTitle} • ${currentRank.title}`
    : currentRank.title;

  return (
    <div className="space-y-4">
      {/* ۱. کارت گرافیکی XP + کد عضویت */}
      <section className="rounded-2xl bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 p-5 text-white shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {resolvedAvatarUrl && !avatarFailed ? (
              <img
                src={resolvedAvatarUrl}
                alt={safeName}
                onError={() => setAvatarFailed(true)}
                className="h-16 w-16 rounded-2xl object-cover border-2 border-amber-300 shadow"
              />
            ) : (
              <div className="h-16 w-16 rounded-2xl bg-white/10 border border-amber-300/50 flex items-center justify-center text-2xl font-black text-amber-300">
                {safeInitial}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/40 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                  <IdCard className="h-3.5 w-3.5" />
                  <span>کد عضویت: {memberCode}</span>
                </div>
                {classCode && (
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-slate-100">
                    کلاس {classCode}
                  </span>
                )}
              </div>
              <h3 className="mt-1 text-base font-black">{safeName}</h3>
              <p className="text-[11px] text-slate-300">{displayLevelLabel}</p>
            </div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/15 px-5 py-3 text-center sm:min-w-[180px]">
            <div className="flex items-center justify-center gap-1.5 text-amber-300 text-xs font-bold">
              <Trophy className="h-4 w-4" />
              <span>امتیاز کل مهارتی</span>
            </div>
            <div className="mt-1 text-3xl sm:text-4xl font-black tracking-tight text-amber-300">
              {totalXp.toLocaleString("fa-IR")}
              <span className="text-sm font-bold text-amber-100 mr-1">XP</span>
            </div>
          </div>
        </div>

        {/* نوار پیشرفت سطح */}
        <div className="mt-4 space-y-1.5">
          <div className="flex justify-between text-[11px] text-slate-300 font-bold">
            <span>پیشرفت تا سطح بعدی</span>
            <span>
              {totalXp.toLocaleString("fa-IR")} /{" "}
              {currentRank.next.toLocaleString("fa-IR")} XP
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-l from-amber-400 to-rose-500 transition-all duration-500"
              style={{ width: `${xpProgress}%` }}
            />
          </div>
        </div>
      </section>

      {/* اسلات بالایی (تکالیف هفتگی، بیمه و سرفصل‌های ارسالی از dashboard/page.tsx) */}
      {topSlot}

      {/* ۱.۵ کارت عضویت دیجیتال با QR، نمودار رشد قد/وزن و گزارش غیبت/آسیب‌دیدگی */}
      <AthleteExtrasPanel
        athleteId={athleteId}
        athleteName={safeName}
        memberCode={memberCode}
        avatarUrl={resolvedAvatarUrl || avatarUrl}
        levelTitle={levelTitle || currentRank.title}
      />

      {/* ۱.۶ کتابخانه صوتی و تصویری اختصاصی بازیکن */}
      <AthleteMediaLibrary athleteId={athleteId} />

      {/* ۲. شبکه ۲۴ خانه‌ای حضور و غیاب ترم */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
            <CalendarDays className="h-4 w-4 text-rose-800" />
            جدول حضور و غیاب ترم (۲۴ جلسه)
          </h4>
          <div className="flex items-center gap-2 text-[11px] font-bold">
            <span className="rounded-md bg-emerald-100 text-emerald-800 px-2 py-0.5">
              حاضر: {presentCount}
            </span>
            <span className="rounded-md bg-amber-100 text-amber-800 px-2 py-0.5">
              تأخیر: {lateCount}
            </span>
            <span className="rounded-md bg-rose-100 text-rose-800 px-2 py-0.5">
              غایب: {absentCount}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-12 gap-2">
          {Array.from({ length: 24 }, (_, idx) => {
            const sessionNum = idx + 1;
            const rec = attendanceBySession[sessionNum];
            const st = rec ? normalizeAttendanceStatus(rec.status) : null;
            const colorCls =
              st === "present"
                ? "bg-emerald-500 text-white border-emerald-600"
                : st === "late"
                ? "bg-amber-400 text-slate-950 border-amber-500"
                : st === "absent"
                ? "bg-rose-600 text-white border-rose-700"
                : "bg-slate-100 text-slate-400 border-slate-200";

            const dateLabel = rec
              ? rec.session_date_jalali ||
                toJalali(rec.session_date || rec.created_at)
              : "";

            const titleText = rec
              ? `جلسه ${sessionNum}: ${
                  st === "present" ? "حاضر" : st === "late" ? "تأخیر" : "غایب"
                } (${dateLabel})${rec.note ? ` — ${rec.note}` : ""}`
              : `جلسه ${sessionNum}: ثبت نشده`;

            return (
              <div
                key={sessionNum}
                title={titleText}
                className={`flex flex-col items-center justify-center rounded-xl border py-2 text-xs font-black transition ${colorCls}`}
              >
                <span>{sessionNum}</span>
                {dateLabel && dateLabel !== "—" && (
                  <span className="text-[9px] font-normal opacity-90 mt-0.5">
                    {dateLabel.length >= 6 ? dateLabel.slice(5) : dateLabel}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ۳. مشخصات فردی، فیزیکی و تاریخچه رشد قد و وزن (BMI) */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
        <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
          <Ruler className="h-4 w-4 text-rose-800" />
          مشخصات فردی و فیزیکی ورزشکار
        </h4>

        {infoMsg && (
          <div
            className={`rounded-xl border px-3 py-2 text-xs font-bold ${
              infoMsg.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            {infoMsg.text}
          </div>
        )}

        <form onSubmit={handleSavePersonalInfo} className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                تاریخ تولد (شمسی)
              </label>
              <input
                type="text"
                placeholder="مثلاً 1394/05/12"
                value={infoForm.birth_date}
                onChange={(e) =>
                  setInfoForm((f) => ({ ...f, birth_date: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                قد (سانتی‌متر)
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="مثلاً 158"
                value={infoForm.height_cm}
                onChange={(e) =>
                  setInfoForm((f) => ({ ...f, height_cm: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                وزن (کیلوگرم)
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="مثلاً 46"
                value={infoForm.weight_kg}
                onChange={(e) =>
                  setInfoForm((f) => ({ ...f, weight_kg: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                دست برتر
              </label>
              <select
                value={infoForm.dominant_hand}
                onChange={(e) =>
                  setInfoForm((f) => ({ ...f, dominant_hand: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="راست‌دست">راست‌دست</option>
                <option value="چپ‌دست">چپ‌دست</option>
                <option value="هر دو دست">هر دو دست</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                سایز لباس
              </label>
              <select
                value={infoForm.jersey_size}
                onChange={(e) =>
                  setInfoForm((f) => ({ ...f, jersey_size: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="XS">XS</option>
                <option value="S">S</option>
                <option value="M">M</option>
                <option value="L">L</option>
                <option value="XL">XL</option>
                <option value="XXL">XXL</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                سابقه بسکتبال (سال)
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="مثلاً 1.5"
                value={infoForm.experience_years}
                onChange={(e) =>
                  setInfoForm((f) => ({
                    ...f,
                    experience_years: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              نکات پزشکی یا آسیب‌دیدگی قبلی (اختیاری)
            </label>
            <input
              type="text"
              placeholder="در صورت وجود حساسیت یا آسیب‌دیدگی بنویسید..."
              value={infoForm.medical_notes}
              onChange={(e) =>
                setInfoForm((f) => ({ ...f, medical_notes: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
            />
          </div>

          <button
            type="submit"
            disabled={savingInfo}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold transition disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>
              {savingInfo
                ? "در حال ذخیره..."
                : "ذخیره مشخصات فردی و ثبت قد/وزن"}
            </span>
          </button>
        </form>

        {/* تاریخچه رشد قد و وزن */}
        {measurements.length > 0 && (
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-emerald-600" />
              تاریخچه رشد فیزیکی و BMI
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {measurements.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 text-[11px]"
                >
                  <span className="font-bold text-slate-800">
                    قد: {m.height_cm ?? "—"} سم | وزن: {m.weight_kg ?? "—"} کگ
                    {m.bmi ? ` | BMI: ${m.bmi}` : ""}
                  </span>
                  <span className="text-slate-500">
                    {m.recorded_date_jalali || toJalali(m.recorded_at)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ۴. تکالیف خانگی هفتگی با تاریخ */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
        <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
          <Dumbbell className="h-4 w-4 text-amber-500" />
          تکالیف و تمرین‌های خانگی هفتگی
        </h4>

        {drillMsg && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-800">
            {drillMsg}
          </div>
        )}

        {drills.length === 0 ? (
          <p className="text-xs text-slate-400">
            در حال حاضر تکلیف خانگی فعالی ثبت نشده است.
          </p>
        ) : (
          <div className="space-y-2">
            {drills.map((d) => {
              const done = submissions.some(
                (s) =>
                  s.drill_id === d.id &&
                  s.status !== "assigned" &&
                  s.status !== "rejected"
              );
              return (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-black text-slate-900">
                        {d.title}
                      </span>
                      <span className="rounded-md bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold">
                        +{d.xp_reward} XP
                      </span>
                      {d.day_of_week && (
                        <span className="rounded-md bg-slate-900 text-white px-2 py-0.5 text-[10px] font-bold">
                          {d.day_of_week}
                        </span>
                      )}
                      {d.due_date_jalali && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                          <Clock className="h-3 w-3" />
                          {d.due_date_jalali}
                        </span>
                      )}
                    </div>
                    {d.instructions && (
                      <p className="text-[11px] text-slate-600">
                        {d.instructions}
                      </p>
                    )}
                  </div>

                  {done ? (
                    <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-100 text-emerald-800 px-3 py-1.5 text-xs font-bold">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      انجام شد
                    </span>
                  ) : (
                    isAthleteView && (
                      <button
                        type="button"
                        disabled={submittingDrillId === d.id}
                        onClick={() => handleCompleteDrill(d.id)}
                        className="rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3 py-1.5 text-xs font-bold transition disabled:opacity-50"
                      >
                        {submittingDrillId === d.id
                          ? "در حال ثبت..."
                          : "انجام دادم"}
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ۵. رکوردهای آمادگی جسمانی و گزارش‌های رفتاری با تاریخ شمسی */}
      {(fitnessRecords.length > 0 || behaviorLogs.length > 0) && (
        <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
          <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
            <Award className="h-4 w-4 text-emerald-600" />
            گزارش‌ها و رکوردهای ثبت‌شده (با تاریخ شمسی)
          </h4>
          <div className="space-y-2">
            {fitnessRecords.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 text-xs"
              >
                <span className="font-bold text-slate-800">
                  {r.test_title}:{" "}
                  <strong className="text-rose-800">
                    {r.result_value ?? "—"} {r.unit}
                  </strong>
                  {r.note ? (
                    <span className="font-normal text-slate-500">
                      {" "}
                      — {r.note}
                    </span>
                  ) : null}
                </span>
                <span className="text-[11px] text-slate-500 shrink-0">
                  {toJalali(r.date_raw)}
                </span>
              </div>
            ))}
            {behaviorLogs.map((b) => {
              const label =
                [b.tag, b.note].filter(Boolean).join(" — ") || "گزارش مربی";
              return (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-amber-50/60 border border-amber-100 px-3 py-2 text-xs"
                >
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                    <span>{label}</span>
                  </span>
                  <span className="text-[11px] text-slate-500 shrink-0">
                    {toJalali(b.date_raw)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* پرونده جامع و استاندارد بازیکن (منوهای بازشونده بر اساس دسترسی نقش) */}
      <AthleteAdvancedProfile
        athleteId={athleteId}
        viewerRole={viewerRole}
      />
    </div>
  );
}
