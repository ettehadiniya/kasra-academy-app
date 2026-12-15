"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Award,
  Activity,
  Dumbbell,
  HeartPulse,
  TrendingUp,
  CheckCircle2,
  Sparkles,
  ExternalLink,
  AlertTriangle,
  BookOpen,
  CalendarCheck,
} from "lucide-react";

type ReadinessRow = {
  level_id: number;
  eval_period: string;
  evaluated_items_count: number;
  mastery_percent: number;
  promotion_status: "ready_for_promotion" | "in_progress";
};

type FitnessRow = {
  test_id: string;
  test_title: string;
  unit: string;
  latest_value: number;
  previous_value: number | null;
  is_improved: boolean;
};

type BehaviorRow = {
  id: string;
  log_type: "positive" | "attention" | "health_readiness";
  tag: string;
  log_date: string;
};

type DrillRow = {
  id: string;
  title: string;
  instructions: string | null;
  video_url: string | null;
  xp_reward: number;
};

type MissedSkillRow = {
  session_number: number;
  missed_skill_title: string;
};

type RecentSessionRow = {
  session_log_id: string;
  session_number: number;
  coach_note: string | null;
  taught_skills: string[];
};

type AttendanceHistoryRow = {
  session_number: number;
  status: "present" | "late" | "absent";
};

export default function AthleteReportCard({
  athleteId,
  athleteName,
  isAthleteView = false,
}: {
  athleteId: string;
  athleteName?: string;
  isAthleteView?: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [readiness, setReadiness] = useState<ReadinessRow[]>([]);
  const [fitness, setFitness] = useState<FitnessRow[]>([]);
  const [behaviors, setBehaviors] = useState<BehaviorRow[]>([]);
  const [drills, setDrills] = useState<DrillRow[]>([]);
  const [doneDrills, setDoneDrills] = useState<Record<string, boolean>>({});
  const [missedSkills, setMissedSkills] = useState<MissedSkillRow[]>([]);
  const [recentSessions, setRecentSessions] = useState<RecentSessionRow[]>([]);
  const [attendanceHistory, setAttendanceHistory] = useState<AttendanceHistoryRow[]>([]);

  useEffect(() => {
    if (!athleteId) return;

    async function fetchReport() {
      setLoading(true);

      // فراخوانی موازی و سبک از ویوهای آماده Supabase
      const [readRes, fitRes, behRes, drlRes, subRes, missRes, attRes, enrRes] =
        await Promise.all([
          supabase
            .from("athlete_level_readiness_view")
            .select("level_id, eval_period, evaluated_items_count, mastery_percent, promotion_status")
            .eq("athlete_id", athleteId),
          supabase
            .from("athlete_fitness_progress_view")
            .select("test_id, test_title, unit, latest_value, previous_value, is_improved")
            .eq("athlete_id", athleteId),
          supabase
            .from("athlete_behavior_logs")
            .select("id, log_type, tag, log_date")
            .eq("athlete_id", athleteId)
            .order("log_date", { ascending: false })
            .limit(6),
          supabase
            .from("home_drills")
            .select("id, title, instructions, video_url, xp_reward")
            .eq("is_active", true)
            .order("created_at", { ascending: false })
            .limit(5),
          supabase
            .from("athlete_drill_submissions")
            .select("drill_id, status")
            .eq("athlete_id", athleteId),
          supabase
            .from("athlete_missed_skills_view")
            .select("session_number, missed_skill_title")
            .eq("athlete_id", athleteId)
            .order("session_number", { ascending: false })
            .limit(6),
          supabase
            .from("attendance")
            .select("session_number, status")
            .eq("athlete_id", athleteId)
            .order("session_number", { ascending: false })
            .limit(8),
          supabase
            .from("enrollments")
            .select("class_id")
            .eq("athlete_id", athleteId)
            .limit(1)
            .maybeSingle(),
        ]);

      if (readRes.data) setReadiness(readRes.data as ReadinessRow[]);
      if (fitRes.data) setFitness(fitRes.data as FitnessRow[]);
      if (behRes.data) setBehaviors(behRes.data as BehaviorRow[]);
      if (drlRes.data) setDrills(drlRes.data as DrillRow[]);
      if (missRes.data) setMissedSkills(missRes.data as MissedSkillRow[]);
      if (attRes.data) setAttendanceHistory(attRes.data as AttendanceHistoryRow[]);

      if (subRes.data) {
        const map: Record<string, boolean> = {};
        subRes.data.forEach((s: any) => {
          if (s.status !== "assigned") map[s.drill_id] = true;
        });
        setDoneDrills(map);
      }

      // دریافت محتوای ۳ جلسه اخیر کلاسِ این ورزشکار
      if (enrRes.data?.class_id) {
        const { data: sessData } = await supabase
          .from("class_recent_sessions_view")
          .select("session_log_id, session_number, coach_note, taught_skills")
          .eq("class_id", enrRes.data.class_id)
          .order("session_number", { ascending: false })
          .limit(3);

        if (sessData) setRecentSessions(sessData as RecentSessionRow[]);
      }

      setLoading(false);
    }

    fetchReport();
  }, [athleteId]);

  async function handleCompleteDrill(drillId: string) {
    setDoneDrills((prev) => ({ ...prev, [drillId]: true }));
    await supabase.from("athlete_drill_submissions").upsert(
      {
        drill_id: drillId,
        athlete_id: athleteId,
        status: "completed_by_athlete",
        completed_at: new Date().toISOString(),
      },
      { onConflict: "drill_id,athlete_id" }
    );
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-6 text-center text-xs text-slate-400 border border-slate-200">
        در حال بارگذاری کارنامه تحلیلی...
      </div>
    );
  }

  const latestReadiness = readiness[0];

  return (
    <div className="space-y-4">
      {/* ۱. کارت وضعیت فنی و آمادگی ارتقا */}
      <section className="rounded-2xl bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 p-5 text-white shadow-md">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
              <Award className="h-3.5 w-3.5" />
              کارنامه فنی ۳۶۰ درجه
            </span>
            {athleteName && (
              <h2 className="mt-1.5 text-lg font-black">{athleteName}</h2>
            )}
          </div>
          {latestReadiness && (
            <div className="text-left">
              <div className="text-2xl font-black text-amber-300">
                {latestReadiness.mastery_percent}%
              </div>
              <div className="text-[11px] text-slate-300">
                تسلط بر سطح {latestReadiness.level_id}
              </div>
            </div>
          )}
        </div>

        {latestReadiness ? (
          <div className="mt-4 space-y-2">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-gradient-to-l from-amber-400 to-emerald-400 transition-all"
                style={{ width: `${Math.min(100, latestReadiness.mastery_percent)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">
                تعداد ریزمهارت‌های ارزیابی‌شده: {latestReadiness.evaluated_items_count}
              </span>
              <span
                className={`rounded-lg px-2 py-0.5 font-bold ${
                  latestReadiness.promotion_status === "ready_for_promotion"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-500/20 text-amber-200"
                }`}
              >
                {latestReadiness.promotion_status === "ready_for_promotion"
                  ? "آماده ارتقا به سطح بعدی"
                  : "در حال تکمیل مهارت‌های سطح"}
              </span>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-300">
            هنوز ارزیابی فنی برای این ترم ثبت نشده است.
          </p>
        )}
      </section>

      {/* ۲. هشدار سرفصل‌های از دست‌رفته (در صورت غیبت) */}
      {missedSkills.length > 0 && (
        <section className="rounded-2xl bg-amber-50 p-4 border border-amber-200 space-y-2.5">
          <h3 className="text-xs font-black text-amber-900 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            سرفصل‌های از دست‌رفته (نیازمند مرور در خانه)
          </h3>
          <div className="flex flex-wrap gap-2">
            {missedSkills.map((m, idx) => (
              <span
                key={`${m.session_number}-${idx}`}
                className="rounded-xl bg-white border border-amber-200 px-3 py-1.5 text-[11px] font-bold text-slate-800"
              >
                جلسه {m.session_number}: {m.missed_skill_title}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* ۳. تاریخچه حضور و غیاب اخیر */}
      {attendanceHistory.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-2.5">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
            <CalendarCheck className="h-4 w-4 text-emerald-600" />
            روند حضور در جلسات اخیر
          </h3>
          <div className="flex flex-wrap gap-2">
            {attendanceHistory.map((a) => (
              <span
                key={a.session_number}
                className={`rounded-xl px-2.5 py-1 text-[11px] font-bold border ${
                  a.status === "present"
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : a.status === "late"
                    ? "bg-amber-50 text-amber-800 border-amber-200"
                    : "bg-rose-50 text-rose-800 border-rose-200"
                }`}
              >
                جلسه {a.session_number}:{" "}
                {a.status === "present" ? "حاضر" : a.status === "late" ? "تأخیر" : "غایب"}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* ۴. محتوای جلسات اخیر کلاس */}
      {recentSessions.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
            <BookOpen className="h-4 w-4 text-slate-800" />
            سرفصل‌های آموزش داده‌شده در جلسات اخیر
          </h3>
          <div className="space-y-2.5">
            {recentSessions.map((s) => (
              <div
                key={s.session_log_id}
                className="rounded-xl bg-slate-50 border border-slate-100 p-3 space-y-1.5"
              >
                <div className="text-xs font-extrabold text-slate-900">
                  جلسه {s.session_number}
                </div>
                {s.taught_skills && s.taught_skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {s.taught_skills.map((skill, idx) => (
                      <span
                        key={idx}
                        className="rounded-lg bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-bold"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                )}
                {s.coach_note && (
                  <p className="text-[11px] text-slate-600">{s.coach_note}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ۵. رکوردهای آمادگی جسمانی */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
        <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
          <Activity className="h-4 w-4 text-rose-800" />
          رکوردهای آمادگی جسمانی
        </h3>
        {fitness.length === 0 ? (
          <p className="text-xs text-slate-400">هنوز رکورد جسمانی ثبت نشده است.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {fitness.map((f) => (
              <div
                key={f.test_id}
                className="rounded-xl border border-slate-100 bg-slate-50 p-3"
              >
                <div className="text-[11px] font-bold text-slate-500">{f.test_title}</div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="text-lg font-black text-slate-900">{f.latest_value}</span>
                  <span className="text-[11px] text-slate-500">{f.unit}</span>
                </div>
                {f.is_improved && (
                  <span className="mt-1 inline-flex items-center gap-0.5 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                    <TrendingUp className="h-3 w-3" />
                    رکورد جدید (PR)
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ۶. مأموریت‌ها و تکالیف خانگی */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
        <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
          <Dumbbell className="h-4 w-4 text-amber-500" />
          تکالیف و تمرین‌های خانگی
        </h3>
        {drills.length === 0 ? (
          <p className="text-xs text-slate-400">تکلیف فعالی ثبت نشده است.</p>
        ) : (
          <div className="space-y-2">
            {drills.map((d) => {
              const isDone = !!doneDrills[d.id];
              return (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-900">{d.title}</span>
                      <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        +{d.xp_reward} XP
                      </span>
                    </div>
                    {d.instructions && (
                      <p className="mt-0.5 text-[11px] text-slate-500">{d.instructions}</p>
                    )}
                    {d.video_url && (
                      <a
                        href={d.video_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-rose-800 hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        مشاهده ویدیو
                      </a>
                    )}
                  </div>
                  {isAthleteView && (
                    <button
                      type="button"
                      disabled={isDone}
                      onClick={() => handleCompleteDrill(d.id)}
                      className={`shrink-0 inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        isDone
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-900 hover:bg-slate-800 text-white"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{isDone ? "انجام شد" : "انجام دادم"}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ۷. گزارش رفتاری، انضباطی و سلامت */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
        <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
          <HeartPulse className="h-4 w-4 text-emerald-600" />
          گزارش رفتاری و آمادگی بدنی
        </h3>
        {behaviors.length === 0 ? (
          <p className="text-xs text-slate-400">هنوز گزارشی ثبت نشده است.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {behaviors.map((b) => (
              <span
                key={b.id}
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold border ${
                  b.log_type === "positive"
                    ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                    : b.log_type === "attention"
                    ? "bg-amber-50 text-amber-900 border-amber-200"
                    : "bg-sky-50 text-sky-900 border-sky-200"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {b.tag}
              </span>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
