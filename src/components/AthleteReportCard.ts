"use client";

import AthleteMediaLibrary from "@/components/AthleteMediaLibrary";
import AthleteExtrasPanel from "@/components/AthleteExtrasPanel";
import AthleteAdvancedProfile, {
  type ViewerRole,
} from "@/components/AthleteAdvancedProfile";
import ConditioningTestsTracker from "@/components/ConditioningTestsTracker";
import AthleteShootingTracker from "@/components/AthleteShootingTracker";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { resolveMediaUrl } from "@/lib/media";
import {
  Trophy,
  CalendarDays,
  UserCheck,
  Ruler,
  Save,
  Award,
  IdCard,
  QrCode,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Star,
  Sparkles,
  User,
  Activity,
  Target,
} from "lucide-react";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface AthleteReportCardProps {
  athleteId: string;
  athleteName?: string;
  isAthleteView?: boolean;
  viewerRole?: ViewerRole;
  actorProfileId?: string | null;
  classCode?: string | null;
  levelTitle?: string | null;
  topSlot?: React.ReactNode;
}

interface AttendanceRow {
  class_id?: string | null;
  session_number: number;
  status: string;
  session_date?: string | null;
  session_date_jalali?: string | null;
  note?: string | null;
  created_at?: string | null;
}

interface SessionEvalRow {
  session_number: number;
  learning_score: number | null;
  xp_awarded: number | null;
  note?: string | null;
  eval_date?: string | null;
}

interface SessionFeedbackApiResponse {
  ok?: boolean;
  evaluations?: SessionEvalRow[];
}

interface WalletApiResponse {
  ok?: boolean;
  xpStatus?: {
    totalXp?: number | null;
  } | null;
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

interface FitnessResultRow {
  id: string;
  result_value: number | string | null;
  eval_period: string | null;
  test_date: string | null;
  note?: string | null;
  created_at?: string | null;
  fitness_test_definitions?:
    | { title?: string | null; unit?: string | null }
    | Array<{ title?: string | null; unit?: string | null }>
    | null;
}

interface BehaviorLogRow {
  id: string;
  log_type: string | null;
  tag: string | null;
  note: string | null;
  log_date: string | null;
  created_at?: string | null;
}

const EMPTY_INFO_FORM = {
  birth_date: "",
  height_cm: "",
  weight_kg: "",
  dominant_hand: "راست‌دست",
  jersey_size: "M",
  experience_years: "",
  medical_notes: "",
};

function toEnglishDigits(str: string): string {
  return str
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .trim();
}

function toJalali(dateInput?: string | null): string {
  if (!dateInput) return "—";
  const trimmed = String(dateInput).trim();
  if (!trimmed) return "—";
  if (/^1[34]\d{2}[\/\-]\d{1,2}[\/\-]\d{1,2}/.test(toEnglishDigits(trimmed))) {
    return trimmed;
  }
  try {
    const normalized =
      trimmed.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
        ? `${trimmed}T12:00:00Z`
        : trimmed;
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return trimmed;
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return trimmed;
  }
}

function getShortJalaliDate(dateLabel: string): string {
  if (!dateLabel || dateLabel === "—") return "";
  const parts = dateLabel
    .split(/[\/\-]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 3) {
    return `${parts[1]}/${parts[2]}`;
  }
  return dateLabel.length >= 6 ? dateLabel.slice(5) : dateLabel;
}

function getTodayJalali(): string {
  return toJalali(new Date().toISOString());
}

function parseCheckedNumber(
  raw: string,
  label: string
): { ok: true; value: number | null } | { ok: false; error: string } {
  const cleaned = toEnglishDigits(raw).replace(/[٫,]/g, ".");
  if (!cleaned) return { ok: true, value: null };
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) {
    return {
      ok: false,
      error: `مقدار «${label}» باید یک عدد معتبر و غیرمنفی باشد.`,
    };
  }
  return { ok: true, value: num };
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
  isAthleteView = false,
  viewerRole = "athlete",
  actorProfileId = null,
  classCode = null,
  levelTitle = null,
  topSlot = null,
}: AthleteReportCardProps) {
  const requestIdRef = useRef(0);

  const [activeTab, setActiveTab] = useState<"training" | "profile">("training");
  const [selectedSessionNum, setSelectedSessionNum] = useState<number | null>(
    null
  );
  const [personalFormOpen, setPersonalFormOpen] = useState(false);
  const [showConditioning, setShowConditioning] = useState(false);
  const [showShooting, setShowShooting] = useState(false);
  const [resolvedActorId, setResolvedActorId] = useState<string>("");

  const [loading, setLoading] = useState(true);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [sessionEvals, setSessionEvals] = useState<SessionEvalRow[]>([]);
  const [totalXp, setTotalXp] = useState(0);
  const [fitnessRecords, setFitnessRecords] = useState<FitnessResultRow[]>([]);
  const [behaviorLogs, setBehaviorLogs] = useState<BehaviorLogRow[]>([]);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [memberCode, setMemberCode] = useState<string>("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [cardBgUrl, setCardBgUrl] = useState<string | null>(null);
  const [cardBgFailed, setCardBgFailed] = useState(false);
  const [resolvedClassId, setResolvedClassId] = useState<string | null>(null);
  const [resolvedTermId, setResolvedTermId] = useState<string | null>(null);
  const [resolvedClassCode, setResolvedClassCode] = useState<string | null>(
    null
  );
  const [resolvedLevelTitle, setResolvedLevelTitle] = useState<string | null>(
    null
  );

  const [infoForm, setInfoForm] = useState(EMPTY_INFO_FORM);
  const [savingInfo, setSavingInfo] = useState(false);
  const [infoMsg, setInfoMsg] = useState<{
    text: string;
    type: "ok" | "err";
  } | null>(null);

  const safeName = (athleteName || "ورزشکار").trim() || "ورزشکار";
  const safeInitial = safeName.charAt(0) || "ک";
  const displayClassCode = classCode || resolvedClassCode || "ثبت نشده";
  const displayLevelTitle =
    levelTitle || resolvedLevelTitle || "بازیکن آکادمی کسری";

  useEffect(() => {
    if (actorProfileId && UUID_REGEX.test(actorProfileId)) {
      setResolvedActorId(actorProfileId);
      return;
    }
    if (typeof window === "undefined") {
      setResolvedActorId("");
      return;
    }
    try {
      const raw = localStorage.getItem("kasra_user");
      const parsed = raw ? JSON.parse(raw) : null;
      if (typeof parsed?.id === "string" && UUID_REGEX.test(parsed.id)) {
        setResolvedActorId(parsed.id);
        return;
      }
    } catch {
      // نادیده گرفتن خطای خواندن localStorage
    }
    if (
      (isAthleteView || viewerRole === "athlete") &&
      athleteId &&
      UUID_REGEX.test(athleteId)
    ) {
      setResolvedActorId(athleteId);
    } else {
      setResolvedActorId("");
    }
  }, [actorProfileId, athleteId, isAthleteView, viewerRole]);

  const loadAll = useCallback(async () => {
    const reqId = ++requestIdRef.current;

    if (!athleteId) {
      setAttendance([]);
      setSessionEvals([]);
      setTotalXp(0);
      setFitnessRecords([]);
      setBehaviorLogs([]);
      setMemberCode("");
      setAvatarUrl(null);
      setResolvedClassId(null);
      setResolvedTermId(null);
      setResolvedClassCode(null);
      setResolvedLevelTitle(null);
      setInfoForm(EMPTY_INFO_FORM);
      setLoading(false);
      return;
    }

    setLoading(true);
    setAvatarFailed(false);
    setCardBgFailed(false);

    try {
      const [
        profRes,
        enrRes,
        attRes,
        evalRes,
        walletRes,
        fitRes,
        behRes,
        siteRes,
      ] = await Promise.all([
        supabase
          .from("profiles")
          .select(
            "birth_date, height_cm, weight_kg, dominant_hand, jersey_size, experience_years, medical_notes, member_code, avatar_url"
          )
          .eq("id", athleteId)
          .maybeSingle(),
        supabase
          .from("enrollments")
          .select("class_id, classes(class_code, level_id, term_id)")
          .eq("athlete_id", athleteId)
          .eq("enrollment_status", "active")
          .order("enrolled_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("attendance")
          .select(
            "class_id, session_number, status, session_date, session_date_jalali, note, created_at"
          )
          .eq("athlete_id", athleteId)
          .order("session_number", { ascending: true }),
        fetch(
          `/api/athlete/session-feedback?athleteId=${encodeURIComponent(
            athleteId
          )}`,
          { cache: "no-store" }
        )
          .then((r) =>
            r.ok ? (r.json() as Promise<SessionFeedbackApiResponse>) : null
          )
          .catch(() => null),
        fetch(
          `/api/referrals?action=wallet&profileId=${encodeURIComponent(
            athleteId
          )}`,
          { cache: "no-store" }
        )
          .then((r) => (r.ok ? (r.json() as Promise<WalletApiResponse>) : null))
          .catch(() => null),
        supabase
          .from("athlete_fitness_results")
          .select(
            "id, result_value, eval_period, test_date, note, created_at, fitness_test_definitions(title, unit)"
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
        supabase
          .from("site_settings")
          .select("member_card_bg_url")
          .eq("id", 1)
          .maybeSingle(),
      ]);

      if (reqId !== requestIdRef.current) return;

      if (!profRes.error && profRes.data) {
        const p = profRes.data as ProfileInfo;
        setMemberCode(
          p.member_code || `KSR-${athleteId.slice(0, 6).toUpperCase()}`
        );
        setAvatarUrl(resolveMediaUrl(p.avatar_url));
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
      } else {
        setMemberCode(`KSR-${athleteId.slice(0, 6).toUpperCase()}`);
        setAvatarUrl(null);
        setInfoForm(EMPTY_INFO_FORM);
      }

      const activeClassId =
        !enrRes.error && enrRes.data
          ? (enrRes.data as { class_id?: string | null }).class_id || null
          : null;

      if (!enrRes.error && enrRes.data) {
        const enrRow = enrRes.data as {
          class_id?: string | null;
          classes?:
            | {
                class_code?: string | null;
                level_id?: number | null;
                term_id?: string | null;
              }
            | Array<{
                class_code?: string | null;
                level_id?: number | null;
                term_id?: string | null;
              }>
            | null;
        };
        const cls = Array.isArray(enrRow.classes)
          ? enrRow.classes[0]
          : enrRow.classes;
        setResolvedClassId(activeClassId);
        setResolvedTermId(cls?.term_id ?? null);
        setResolvedClassCode(cls?.class_code ?? null);
        setResolvedLevelTitle(cls?.level_id ? `سطح ${cls.level_id}` : null);
      } else {
        setResolvedClassId(null);
        setResolvedTermId(null);
        setResolvedClassCode(null);
        setResolvedLevelTitle(null);
      }

      if (!attRes.error && attRes.data) {
        const allAtt = attRes.data as AttendanceRow[];
        const classAtt = activeClassId
          ? allAtt.filter((a) => !a.class_id || a.class_id === activeClassId)
          : allAtt;
        setAttendance(classAtt.length > 0 ? classAtt : allAtt);
      } else {
        setAttendance([]);
      }

      if (evalRes && Array.isArray(evalRes.evaluations)) {
        setSessionEvals(evalRes.evaluations);
      } else {
        setSessionEvals([]);
      }

      const walletXpRaw = walletRes?.xpStatus?.totalXp;
      const walletXp = Number(walletXpRaw);
      if (walletXpRaw != null && Number.isFinite(walletXp)) {
        setTotalXp(Math.max(0, walletXp));
      } else {
        const { data: ledgerData, error: ledgerErr } = await supabase
          .from("xp_ledger")
          .select("points")
          .eq("athlete_id", athleteId);
        if (reqId !== requestIdRef.current) return;
        if (!ledgerErr && ledgerData) {
          const ledgerSum = (
            ledgerData as Array<{ points: number | null }>
          ).reduce((sum, row) => sum + Number(row.points || 0), 0);
          setTotalXp(Math.max(0, ledgerSum));
        } else {
          setTotalXp(0);
        }
      }

      if (!fitRes.error && fitRes.data) {
        setFitnessRecords(fitRes.data as FitnessResultRow[]);
      } else if (fitRes.error) {
        const fallbackFit = await supabase
          .from("athlete_fitness_results")
          .select("id, result_value, eval_period, test_date, note, created_at")
          .eq("athlete_id", athleteId)
          .order("created_at", { ascending: false })
          .limit(10);

        if (reqId !== requestIdRef.current) return;
        setFitnessRecords(
          !fallbackFit.error && fallbackFit.data
            ? (fallbackFit.data as FitnessResultRow[])
            : []
        );
      } else {
        setFitnessRecords([]);
      }

      if (!behRes.error && behRes.data) {
        setBehaviorLogs(behRes.data as BehaviorLogRow[]);
      } else {
        setBehaviorLogs([]);
      }

      if (!siteRes.error && siteRes.data?.member_card_bg_url) {
        setCardBgUrl(resolveMediaUrl(siteRes.data.member_card_bg_url));
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [athleteId]);

  useEffect(() => {
    setInfoMsg(null);
    setReportsOpen(false);
    setSelectedSessionNum(null);
    void loadAll();
  }, [loadAll]);

  const currentRank = useMemo(() => {
    if (totalXp >= 600) return { title: "ستاره طلایی کسری", next: 1000 };
    if (totalXp >= 300) return { title: "بازیکن پیشرفته", next: 600 };
    if (totalXp >= 120) return { title: "بازیکن رو به رشد", next: 300 };
    return { title: "استعداد نوظهور", next: 120 };
  }, [totalXp]);

  const xpProgress = Math.max(
    0,
    Math.min(100, Math.round((totalXp / currentRank.next) * 100))
  );

  const attendanceBySession = useMemo(() => {
    const map: Record<number, AttendanceRow> = {};
    for (const row of attendance) {
      map[row.session_number] = row;
    }
    return map;
  }, [attendance]);

  const evalBySession = useMemo(() => {
    const map: Record<number, SessionEvalRow> = {};
    for (const row of sessionEvals) {
      map[row.session_number] = row;
    }
    return map;
  }, [sessionEvals]);

  const presentCount = attendance.filter(
    (a) => normalizeAttendanceStatus(a.status) === "present"
  ).length;
  const lateCount = attendance.filter(
    (a) => normalizeAttendanceStatus(a.status) === "late"
  ).length;
  const absentCount = attendance.filter(
    (a) => normalizeAttendanceStatus(a.status) === "absent"
  ).length;

  const totalReportsCount = fitnessRecords.length + behaviorLogs.length;

  async function handleSavePersonalInfo(e: React.FormEvent) {
    e.preventDefault();
    if (!athleteId) return;

    const hRes = parseCheckedNumber(infoForm.height_cm, "قد");
    const wRes = parseCheckedNumber(infoForm.weight_kg, "وزن");
    const expRes = parseCheckedNumber(
      infoForm.experience_years,
      "سابقه بسکتبال"
    );

    const invalid = [hRes, wRes, expRes].find((r) => !r.ok);
    if (invalid && !invalid.ok) {
      setInfoMsg({ text: invalid.error, type: "err" });
      return;
    }

    const h = hRes.ok ? hRes.value : null;
    const w = wRes.ok ? wRes.value : null;
    const exp = expRes.ok ? expRes.value : null;

    setSavingInfo(true);
    setInfoMsg(null);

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

    if (h != null || w != null) {
      const bmi =
        h != null && w != null && h > 0
          ? Number((w / ((h / 100) * (h / 100))).toFixed(1))
          : null;
      await supabase.from("athlete_measurements").insert({
        athlete_id: athleteId,
        height_cm: h,
        weight_kg: w,
        bmi,
        recorded_date_jalali: getTodayJalali(),
      });
    }

    setInfoMsg({
      text: "مشخصات فردی و رکورد قد/وزن ذخیره شد.",
      type: "ok",
    });
    setSavingInfo(false);
    await loadAll();
  }

  const qrPayload = encodeURIComponent(
    `KASRA-ACADEMY|${memberCode || "—"}|${safeName}|${displayClassCode}`
  );

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-5 border border-slate-200 text-xs font-bold text-slate-500 text-center">
        در حال بارگذاری کارت عضویت و کارنامه {safeName}...
      </div>
    );
  }

  const activeSessionAtt =
    selectedSessionNum != null ? attendanceBySession[selectedSessionNum] : null;
  const activeSessionEval =
    selectedSessionNum != null ? evalBySession[selectedSessionNum] : null;

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-bl from-slate-950 via-rose-950 to-slate-900 p-4 sm:p-5 text-white shadow-lg border border-amber-400/30">
        {cardBgUrl && !cardBgFailed && (
          <>
            <img
              src={cardBgUrl}
              alt="پس‌زمینه کارت عضویت"
              onError={() => setCardBgFailed(true)}
              className="absolute inset-0 h-full w-full object-cover z-0"
            />
            <div className="absolute inset-0 bg-slate-950/70 z-0" />
          </>
        )}

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {avatarUrl && !avatarFailed ? (
              <img
                src={avatarUrl}
                alt={safeName}
                onError={() => setAvatarFailed(true)}
                className="h-16 w-16 rounded-2xl object-cover border-2 border-amber-300 shadow-md shrink-0 bg-slate-900"
              />
            ) : (
              <div className="h-16 w-16 rounded-2xl bg-white/10 border-2 border-amber-300 flex items-center justify-center text-2xl font-black text-amber-300 shrink-0">
                {safeInitial}
              </div>
            )}

            <div className="space-y-1 min-w-0">
              <div className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                <IdCard className="h-3.5 w-3.5 shrink-0" />
                <span>کارت عضویت رسمی آکادمی کسری</span>
              </div>
              <h3 className="text-base font-black truncate">{safeName}</h3>
              <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-200">
                <span className="rounded-md bg-white/10 px-2 py-0.5">
                  کد: <strong className="font-mono">{memberCode || "—"}</strong>
                </span>
                <span className="rounded-md bg-white/10 px-2 py-0.5">
                  کلاس: <strong>{displayClassCode}</strong>
                </span>
                <span className="rounded-md bg-amber-400/20 text-amber-200 px-2 py-0.5 font-bold">
                  {displayLevelTitle} • {currentRank.title}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 self-center sm:self-auto">
            <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-2.5 text-center min-w-[106px]">
              <div className="flex items-center justify-center gap-1 text-amber-300 text-[10px] font-bold">
                <Trophy className="h-3.5 w-3.5" />
                <span>امتیاز کل</span>
              </div>
              <div className="mt-0.5 text-2xl font-black tracking-tight text-amber-300 leading-none">
                {totalXp.toLocaleString("fa-IR")}
                <span className="text-[11px] font-bold text-amber-100 mr-1">
                  XP
                </span>
              </div>
            </div>

            <div className="flex flex-col items-center rounded-xl bg-white p-1.5 shadow-md">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=96x96&margin=2&data=${qrPayload}`}
                alt="QR کد عضویت"
                className="h-16 w-16 object-contain"
              />
              <span className="mt-0.5 inline-flex items-center gap-0.5 text-[8px] font-black text-slate-900">
                <QrCode className="h-2.5 w-2.5 text-rose-800" />
                اسکن عضویت
              </span>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-3.5 space-y-1">
          <div className="flex justify-between text-[10px] text-slate-300 font-bold">
            <span>پیشرفت تا رتبه بعدی</span>
            <span>
              {totalXp.toLocaleString("fa-IR")} /{" "}
              {currentRank.next.toLocaleString("fa-IR")} XP
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-l from-amber-400 to-rose-500 transition-all duration-500"
              style={{ width: `${xpProgress}%` }}
            />
          </div>
        </div>
      </section>

      <nav className="grid grid-cols-2 gap-1.5 rounded-2xl bg-white p-1.5 shadow-sm border border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("training")}
          className={`min-h-[46px] flex items-center justify-center gap-1.5 rounded-xl text-xs font-black transition ${
            activeTab === "training"
              ? "bg-rose-900 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>تمرین، حضور و بازخورد</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("profile")}
          className={`min-h-[46px] flex items-center justify-center gap-1.5 rounded-xl text-xs font-black transition ${
            activeTab === "profile"
              ? "bg-rose-900 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          <User className="h-4 w-4 shrink-0" />
          <span>پرونده و رشد فیزیکی</span>
        </button>
      </nav>

      {activeTab === "training" && (
        <div className="space-y-4">
          {topSlot}

          <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
                  <CalendarDays className="h-4 w-4 text-rose-800" />
                  جدول حضور و بازخورد جلسات (۲۴ جلسه)
                </h4>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  برای مشاهده بازخورد و نمره مربی، روی هر جلسه کلیک کنید
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold">
                <span className="rounded-md bg-emerald-100 text-emerald-800 px-2 py-0.5">
                  حاضر: {presentCount.toLocaleString("fa-IR")}
                </span>
                <span className="rounded-md bg-amber-100 text-amber-800 px-2 py-0.5">
                  تأخیر: {lateCount.toLocaleString("fa-IR")}
                </span>
                <span className="rounded-md bg-rose-100 text-rose-800 px-2 py-0.5">
                  غایب: {absentCount.toLocaleString("fa-IR")}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-12 gap-2">
              {Array.from({ length: 24 }, (_, idx) => {
                const sessionNum = idx + 1;
                const rec = attendanceBySession[sessionNum];
                const ev = evalBySession[sessionNum];
                const st = rec ? normalizeAttendanceStatus(rec.status) : null;
                const isSelected = selectedSessionNum === sessionNum;
                const hasScore =
                  typeof ev?.learning_score === "number" &&
                  ev.learning_score > 0;
                const hasNote = Boolean(ev?.note?.trim());

                const colorCls =
                  st === "present"
                    ? "bg-emerald-500 text-white border-emerald-600"
                    : st === "late"
                    ? "bg-amber-400 text-slate-950 border-amber-500"
                    : st === "absent"
                    ? "bg-rose-600 text-white border-rose-700"
                    : hasScore || hasNote
                    ? "bg-slate-800 text-amber-300 border-slate-900"
                    : "bg-slate-100 text-slate-400 border-slate-200";

                const dateLabel = rec
                  ? rec.session_date_jalali ||
                    toJalali(rec.session_date || rec.created_at)
                  : "";
                const shortDate = getShortJalaliDate(dateLabel);

                return (
                  <button
                    key={sessionNum}
                    type="button"
                    onClick={() =>
                      setSelectedSessionNum(isSelected ? null : sessionNum)
                    }
                    className={`flex flex-col items-center justify-center rounded-xl border py-2 text-xs font-black transition ${colorCls} ${
                      isSelected ? "ring-2 ring-slate-900 ring-offset-1" : ""
                    }`}
                  >
                    <span>{sessionNum}</span>
                    {hasScore ? (
                      <span className="inline-flex items-center gap-0.5 text-[9px] font-black mt-0.5 bg-black/20 rounded px-1">
                        ★{ev!.learning_score}
                      </span>
                    ) : hasNote ? (
                      <span className="text-[9px] font-black mt-0.5 bg-black/20 rounded px-1">
                        نکته
                      </span>
                    ) : shortDate ? (
                      <span className="text-[9px] font-normal opacity-90 mt-0.5">
                        {shortDate}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {selectedSessionNum !== null && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-slate-900">
                    جزئیات جلسه {selectedSessionNum.toLocaleString("fa-IR")}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {typeof activeSessionEval?.learning_score === "number" &&
                      activeSessionEval.learning_score > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 text-amber-950 px-2 py-0.5 text-[11px] font-black">
                          <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                          نمره یادگیری:{" "}
                          {activeSessionEval.learning_score.toLocaleString(
                            "fa-IR"
                          )}{" "}
                          از ۵
                        </span>
                      )}
                    {typeof activeSessionEval?.xp_awarded === "number" &&
                      activeSessionEval.xp_awarded > 0 && (
                        <span className="rounded-lg bg-slate-900 text-amber-300 px-2 py-0.5 text-[11px] font-black">
                          +{activeSessionEval.xp_awarded.toLocaleString("fa-IR")}{" "}
                          XP
                        </span>
                      )}
                  </div>
                </div>

                {!activeSessionAtt && !activeSessionEval ? (
                  <p className="text-[11px] text-slate-500">
                    هنوز اطلاعاتی برای این جلسه ثبت نشده است.
                  </p>
                ) : (
                  <div className="text-[11px] text-slate-700 space-y-1">
                    {activeSessionAtt ? (
                      <div>
                        وضعیت حضور:{" "}
                        <strong>
                          {normalizeAttendanceStatus(activeSessionAtt.status) ===
                          "present"
                            ? "حاضر"
                            : normalizeAttendanceStatus(
                                activeSessionAtt.status
                              ) === "late"
                            ? "تأخیر"
                            : "غایب"}
                        </strong>
                        {" • "}
                        تاریخ:{" "}
                        {activeSessionAtt.session_date_jalali ||
                          toJalali(
                            activeSessionAtt.session_date ||
                              activeSessionAtt.created_at
                          )}
                      </div>
                    ) : activeSessionEval?.eval_date ? (
                      <div>
                        تاریخ ثبت ارزیابی:{" "}
                        <strong>{toJalali(activeSessionEval.eval_date)}</strong>
                      </div>
                    ) : null}

                    {(activeSessionEval?.note || activeSessionAtt?.note) && (
                      <div className="rounded-lg bg-white border border-slate-200 px-2.5 py-1.5 text-slate-800">
                        یادداشت مربی:{" "}
                        <strong>
                          {activeSessionEval?.note || activeSessionAtt?.note}
                        </strong>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* بخش جمع‌شونده ارزیابی ۵ تست استاندارد بدنسازی و نمودار پیشرفت */}
          <section className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowConditioning((prev) => !prev)}
              aria-expanded={showConditioning}
              className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
            >
              <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
                <Activity className="h-4 w-4 text-rose-800 shrink-0" />
                <span>ارزیابی ۵ تست استاندارد بدنسازی و نمودار پیشرفت</span>
              </h4>
              <ChevronDown
                className={`h-4 w-4 text-slate-500 transition-transform duration-200 shrink-0 ${
                  showConditioning ? "rotate-180" : ""
                }`}
              />
            </button>

            {showConditioning && (
              <div className="p-3 sm:p-4 pt-2 border-t border-slate-100">
                {resolvedActorId ? (
                  <ConditioningTestsTracker
                    athleteId={athleteId}
                    actorProfileId={resolvedActorId}
                    athleteName={safeName}
                    termId={resolvedTermId}
                    classId={resolvedClassId}
                  />
                ) : (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs font-bold text-amber-900">
                    شناسه کاربر واردشده در مرورگر یافت نشد. لطفاً یک‌بار خارج شده و دوباره وارد شوید.
                  </div>
                )}
              </div>
            )}
          </section>

          {/* بخش جمع‌شونده ثبت رکورد انواع شوت و نمودار پیشرفت */}
          <section className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowShooting((prev) => !prev)}
              aria-expanded={showShooting}
              className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
            >
              <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
                <Target className="h-4 w-4 text-rose-800 shrink-0" />
                <span>ثبت رکوردهای شوت و نمودار پیشرفت</span>
              </h4>
              <ChevronDown
                className={`h-4 w-4 text-slate-500 transition-transform duration-200 shrink-0 ${
                  showShooting ? "rotate-180" : ""
                }`}
              />
            </button>

            {showShooting && (
              <div className="p-3 sm:p-4 pt-2 border-t border-slate-100">
                {resolvedActorId ? (
                  <AthleteShootingTracker
                    athleteId={athleteId}
                    actorProfileId={resolvedActorId}
                    athleteName={safeName}
                    termId={resolvedTermId}
                    classId={resolvedClassId}
                  />
                ) : (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs font-bold text-amber-900">
                    شناسه کاربر واردشده در مرورگر یافت نشد. لطفاً یک‌بار خارج شده و دوباره وارد شوید.
                  </div>
                )}
              </div>
            )}
          </section>

          <AthleteMediaLibrary athleteId={athleteId} />

          {totalReportsCount > 0 && (
            <section className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
              <button
                type="button"
                onClick={() => setReportsOpen((prev) => !prev)}
                aria-expanded={reportsOpen}
                className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
              >
                <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
                  <Award className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>گزارش‌ها و رکوردهای ثبت‌شده</span>
                  <span className="rounded-full bg-emerald-100 text-emerald-900 px-2.5 py-0.5 text-[11px] font-black">
                    {totalReportsCount.toLocaleString("fa-IR")}
                  </span>
                </h4>
                <ChevronDown
                  className={`h-4 w-4 text-slate-500 transition-transform duration-200 shrink-0 ${
                    reportsOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {reportsOpen && (
                <div className="px-4 pb-4 pt-1 border-t border-slate-100 space-y-2">
                  {fitnessRecords.map((r) => {
                    const def = Array.isArray(r.fitness_test_definitions)
                      ? r.fitness_test_definitions[0]
                      : r.fitness_test_definitions;
                    return (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 text-xs"
                      >
                        <span className="font-bold text-slate-800">
                          {def?.title || "آزمون جسمانی"}:{" "}
                          <strong className="text-rose-800">
                            {r.result_value ?? "—"} {def?.unit || ""}
                          </strong>
                          {r.note ? (
                            <span className="font-normal text-slate-500">
                              {" "}
                              — {r.note}
                            </span>
                          ) : null}
                        </span>
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {toJalali(r.test_date || r.created_at)}
                        </span>
                      </div>
                    );
                  })}
                  {behaviorLogs.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-amber-50/60 border border-amber-100 px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-slate-800 flex items-center gap-1.5">
                        <UserCheck className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                        <span>
                          {b.tag || b.note || "گزارش مربی"}
                          {b.tag && b.note ? ` — ${b.note}` : ""}
                        </span>
                      </span>
                      <span className="text-[11px] text-slate-500 shrink-0">
                        {toJalali(b.log_date || b.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {activeTab === "profile" && (
        <div className="space-y-4">
          <AthleteExtrasPanel
            athleteId={athleteId}
            athleteName={safeName}
            memberCode={memberCode}
            avatarUrl={avatarUrl}
            classCode={displayClassCode}
            levelTitle={displayLevelTitle}
            hideCard={true}
          />

          <section className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setPersonalFormOpen((prev) => !prev)}
              aria-expanded={personalFormOpen}
              className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
            >
              <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
                <Ruler className="h-4 w-4 text-rose-800" />
                <span>ویرایش مشخصات فردی، قد، وزن و نکات پزشکی</span>
              </h4>
              <ChevronDown
                className={`h-4 w-4 text-slate-500 transition-transform duration-200 shrink-0 ${
                  personalFormOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {personalFormOpen && (
              <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-3">
                {infoMsg && (
                  <div
                    className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
                      infoMsg.type === "ok"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : "bg-rose-50 border-rose-200 text-rose-800"
                    }`}
                  >
                    {infoMsg.type === "ok" ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                    )}
                    <span>{infoMsg.text}</span>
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
                          setInfoForm((f) => ({
                            ...f,
                            birth_date: e.target.value,
                          }))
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
                          setInfoForm((f) => ({
                            ...f,
                            height_cm: e.target.value,
                          }))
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
                          setInfoForm((f) => ({
                            ...f,
                            weight_kg: e.target.value,
                          }))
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
                          setInfoForm((f) => ({
                            ...f,
                            dominant_hand: e.target.value,
                          }))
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
                          setInfoForm((f) => ({
                            ...f,
                            jersey_size: e.target.value,
                          }))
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
                        setInfoForm((f) => ({
                          ...f,
                          medical_notes: e.target.value,
                        }))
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
              </div>
            )}
          </section>

          <AthleteAdvancedProfile athleteId={athleteId} viewerRole={viewerRole} />
        </div>
      )}
    </div>
  );
}
