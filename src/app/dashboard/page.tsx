"use client";

import AdminSiteAssetsManager from "@/components/AdminSiteAssetsManager";
import AthleteMediaLibrary from "@/components/AthleteMediaLibrary";
import AthleteExtrasPanel from "@/components/AthleteExtrasPanel";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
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

interface AthleteReportCardProps {
  athleteId: string;
  athleteName?: string;
  isAthleteView?: boolean;
}

interface AttendanceRow {
  session_number: number;
  status: "present" | "late" | "absent";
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

interface GenericRecordRow {
  id: string;
  title?: string;
  metric_name?: string;
  score?: number | string | null;
  value?: number | string | null;
  notes?: string | null;
  created_at?: string | null;
  recorded_at?: string | null;
}

function toJalali(dateInput?: string | null): string {
  if (!dateInput) return "—";
  try {
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return dateInput;
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return dateInput;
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

export default function AthleteReportCard({
  athleteId,
  athleteName = "ورزشکار",
  isAthleteView = false,
}: AthleteReportCardProps) {
  const [loading, setLoading] = useState(true);
  const [attendance, setAttendance] = useState<AttendanceRow[]>([]);
  const [drills, setDrills] = useState<DrillRow[]>([]);
  const [submissions, setSubmissions] = useState<DrillSubmissionRow[]>([]);
  const [measurements, setMeasurements] = useState<MeasurementRow[]>([]);
  const [fitnessRecords, setFitnessRecords] = useState<GenericRecordRow[]>([]);
  const [behaviorLogs, setBehaviorLogs] = useState<GenericRecordRow[]>([]);
  const [memberCode, setMemberCode] = useState<string>("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const safeName = (athleteName || "ورزشکار").trim() || "ورزشکار";
  const safeInitial = safeName.charAt(0) || "ک";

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
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submittingDrillId, setSubmittingDrillId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!athleteId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const results = await Promise.allSettled([
        supabase
          .from("profiles")
          .select(
            "birth_date, height_cm, weight_kg, dominant_hand, jersey_size, experience_years, medical_notes, member_code, avatar_url"
          )
          .eq("id", athleteId)
          .maybeSingle(),
        supabase
          .from("attendance")
          .select("session_number, status, created_at")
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
          .from("fitness_records")
          .select("*")
          .eq("athlete_id", athleteId)
          .order("created_at", { ascending: false })
          .limit(10),
        supabase
          .from("athlete_behavior_logs")
          .select("*")
          .eq("athlete_id", athleteId)
          .order("created_at", { ascending: false })
          .limit(10),
      ]);

      const [
        profSettled,
        attSettled,
        drlSettled,
        subSettled,
        measSettled,
        fitSettled,
        behSettled,
      ] = results;

      if (profSettled.status === "fulfilled") {
        const { data, error } = profSettled.value;
        if (error) console.error("profiles error:", error);
        const p = (data as ProfileInfo | null) ?? null;
        setMemberCode(
          p?.member_code || `KSR-${athleteId.slice(0, 6).toUpperCase()}`
        );
        setAvatarUrl(p?.avatar_url || null);
        setInfoForm({
          birth_date: p?.birth_date || "",
          height_cm: p?.height_cm ? String(p.height_cm) : "",
          weight_kg: p?.weight_kg ? String(p.weight_kg) : "",
          dominant_hand: p?.dominant_hand || "راست‌دست",
          jersey_size: p?.jersey_size || "M",
          experience_years: p?.experience_years ? String(p.experience_years) : "",
          medical_notes: p?.medical_notes || "",
        });
      }

      if (attSettled.status === "fulfilled") {
        if (attSettled.value.error)
          console.error("attendance error:", attSettled.value.error);
        setAttendance((attSettled.value.data as AttendanceRow[]) || []);
      }

      if (drlSettled.status === "fulfilled") {
        if (drlSettled.value.error)
          console.error("home_drills error:", drlSettled.value.error);
        setDrills((drlSettled.value.data as DrillRow[]) || []);
      }

      if (subSettled.status === "fulfilled") {
        if (subSettled.value.error)
          console.error("athlete_drill_submissions error:", subSettled.value.error);
        setSubmissions((subSettled.value.data as DrillSubmissionRow[]) || []);
      }

      if (measSettled.status === "fulfilled") {
        if (measSettled.value.error)
          console.error("athlete_measurements error:", measSettled.value.error);
        setMeasurements((measSettled.value.data as MeasurementRow[]) || []);
      }

      if (fitSettled.status === "fulfilled") {
        if (fitSettled.value.error)
          console.error("fitness_records error:", fitSettled.value.error);
        setFitnessRecords((fitSettled.value.data as GenericRecordRow[]) || []);
      }

      if (behSettled.status === "fulfilled") {
        if (behSettled.value.error)
          console.error("athlete_behavior_logs error:", behSettled.value.error);
        setBehaviorLogs((behSettled.value.data as GenericRecordRow[]) || []);
      }
    } catch (err) {
      console.error("loadAll unexpected error:", err);
    } finally {
      setLoading(false);
    }
  }, [athleteId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const totalXp = useMemo(() => {
    const attXp = attendance.reduce((sum, a) => {
      if (a.status === "present") return sum + 15;
      if (a.status === "late") return sum + 5;
      return sum;
    }, 0);

    const doneDrillIds = new Set(
      submissions.filter((s) => s.status !== "assigned").map((s) => s.drill_id)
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

  const attendanceBySession = useMemo(() => {
    const map: Record<number, AttendanceRow> = {};
    for (const row of attendance) {
      map[row.session_number] = row;
    }
    return map;
  }, [attendance]);

  const presentCount = attendance.filter((a) => a.status === "present").length;
  const lateCount = attendance.filter((a) => a.status === "late").length;
  const absentCount = attendance.filter((a) => a.status === "absent").length;

  async function handleSavePersonalInfo(e: React.FormEvent) {
    e.preventDefault();
    setSavingInfo(true);
    setInfoMsg(null);

    const h = infoForm.height_cm
      ? Number(toEnglishDigits(infoForm.height_cm))
      : null;
    const w = infoForm.weight_kg
      ? Number(toEnglishDigits(infoForm.weight_kg))
      : null;
    const exp = infoForm.experience_years
      ? Number(toEnglishDigits(infoForm.experience_years))
      : null;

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
      setInfoMsg("خطا در ذخیره مشخصات: " + error.message);
      setSavingInfo(false);
      return;
    }

    if (h || w) {
      const bmi =
        h && w && h > 0 ? Number((w / ((h / 100) * (h / 100))).toFixed(1)) : null;
      await supabase.from("athlete_measurements").insert({
        athlete_id: athleteId,
        height_cm: h,
        weight_kg: w,
        bmi,
        recorded_date_jalali: getTodayJalali(),
      });
    }

    setInfoMsg("مشخصات فردی و رکورد قد/وزن با موفقیت ذخیره شد.");
    setSavingInfo(false);
    await loadAll();
  }

  async function handleCompleteDrill(drillId: string) {
    setSubmittingDrillId(drillId);
    await supabase.from("athlete_drill_submissions").insert({
      athlete_id: athleteId,
      drill_id: drillId,
      status: "completed",
    });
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

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-gradient-to-l from-[#1E2226] via-[#262B30] to-[#991B1B] p-5 text-white shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={safeName}
                className="h-16 w-16 rounded-2xl object-cover border-2 border-amber-300 shadow"
              />
            ) : (
              <div className="h-16 w-16 rounded-2xl bg-white/10 border border-amber-300/50 flex items-center justify-center text-2xl font-black text-amber-300">
                {safeInitial}
              </div>
            )}
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/40 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
                <IdCard className="h-3.5 w-3.5" />
                <span>کد عضویت: {memberCode}</span>
              </div>
              <h3 className="mt-1 text-base font-black">{safeName}</h3>
              <p className="text-[11px] text-slate-300">{currentRank.title}</p>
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
              className="h-full rounded-full bg-gradient-to-l from-amber-400 to-[#E12626] transition-all duration-500"
              style={{ width: `${xpProgress}%` }}
            />
          </div>
        </div>
      </section>

      <AthleteExtrasPanel
        athleteId={athleteId}
        athleteName={safeName}
        memberCode={memberCode}
        avatarUrl={avatarUrl}
        levelTitle={currentRank.title}
      />

      <AthleteMediaLibrary athleteId={athleteId} />

      <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
            <CalendarDays className="h-4 w-4 text-[#E12626]" />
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
            const colorCls =
              rec?.status === "present"
                ? "bg-emerald-500 text-white border-emerald-600"
                : rec?.status === "late"
                ? "bg-amber-400 text-slate-950 border-amber-500"
                : rec?.status === "absent"
                ? "bg-[#E12626] text-white border-red-700"
                : "bg-slate-100 text-slate-400 border-slate-200";

            const titleText = rec
              ? `جلسه ${sessionNum}: ${
                  rec.status === "present"
                    ? "حاضر"
                    : rec.status === "late"
                    ? "تأخیر"
                    : "غایب"
                } (${toJalali(rec.created_at)})`
              : `جلسه ${sessionNum}: ثبت نشده`;

            return (
              <div
                key={sessionNum}
                title={titleText}
                className={`flex flex-col items-center justify-center rounded-xl border py-2 text-xs font-black transition ${colorCls}`}
              >
                <span>{sessionNum}</span>
                {rec?.created_at && (
                  <span className="text-[9px] font-normal opacity-90 mt-0.5">
                    {toJalali(rec.created_at).slice(5)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
        <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
          <Ruler className="h-4 w-4 text-[#E12626]" />
          مشخصات فردی و فیزیکی ورزشکار
        </h4>

        {infoMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800">
            {infoMsg}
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
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#E12626]"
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
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#E12626]"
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
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#E12626]"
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
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#E12626]"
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
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-[#E12626]"
            />
          </div>

          <button
            type="submit"
            disabled={savingInfo}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#262B30] hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold transition disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>
              {savingInfo
                ? "در حال ذخیره..."
                : "ذخیره مشخصات فردی و ثبت قد/وزن"}
            </span>
          </button>
        </form>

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

      <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
        <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
          <Dumbbell className="h-4 w-4 text-amber-500" />
          تکالیف و تمرین‌های خانگی هفتگی
        </h4>

        {drills.length === 0 ? (
          <p className="text-xs text-slate-400">
            در حال حاضر تکلیف خانگی فعالی ثبت نشده است.
          </p>
        ) : (
          <div className="space-y-2">
            {drills.map((d) => {
              const done = submissions.some(
                (s) => s.drill_id === d.id && s.status !== "assigned"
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
                        <span className="rounded-md bg-[#262B30] text-white px-2 py-0.5 text-[10px] font-bold">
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
                      <p className="text-[11px] text-slate-600">{d.instructions}</p>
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
                        className="rounded-xl bg-[#E12626] hover:bg-red-700 text-white px-3 py-1.5 text-xs font-bold transition disabled:opacity-50"
                      >
                        {submittingDrillId === d.id ? "در حال ثبت..." : "انجام دادم"}
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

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
                className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 text-xs"
              >
                <span className="font-bold text-slate-800">
                  {r.metric_name || r.title || "رکورد جسمانی"}:{" "}
                  <strong className="text-[#E12626]">
                    {r.value ?? r.score ?? "—"}
                  </strong>
                </span>
                <span className="text-[11px] text-slate-500">
                  {toJalali(r.recorded_at || r.created_at)}
                </span>
              </div>
            ))}
            {behaviorLogs.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-xl bg-amber-50/60 border border-amber-100 px-3 py-2 text-xs"
              >
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-amber-600" />
                  {b.notes || b.title || "گزارش مربی"}
                </span>
                <span className="text-[11px] text-slate-500">
                  {toJalali(b.created_at)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
