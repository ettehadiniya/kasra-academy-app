"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  ArrowRight,
  BarChart3,
  AlertTriangle,
  CheckCircle2,
  Award,
  BookOpen,
  UserX,
  Dumbbell,
  Wallet,
  Brain,
} from "lucide-react";

type ClassRow = { id: string; class_code: string; title: string };

type CoverageRow = {
  class_id: string | null;
  level_id: number;
  curriculum_item_id: string;
  category: string;
  title: string;
  times_taught: number;
  last_session_taught: number | null;
};

type SkillGapRow = {
  class_id: string;
  curriculum_item_id: string;
  level_id: number;
  skill_title: string;
  assessed_athletes: number;
  avg_mastery_score: number;
  is_weakness: boolean;
};

type MissedSkillRow = {
  athlete_id: string;
  athlete_name: string;
  session_number: number;
  missed_skill_title: string;
};

type PromotionRow = {
  athlete_id: string;
  class_id: string;
  level_id: number;
  eval_period: string;
  mastery_percent: number;
  promotion_status: string;
};

type DrillSubmissionRow = {
  id: string;
  status: string;
  athlete_id: string;
  drill_id: string;
  profiles?: { full_name: string } | null;
  home_drills?: { title: string; xp_reward: number } | null;
};

type FinanceRow = {
  class_id: string;
  class_title: string;
  capacity: number;
  enrolled_count: number;
  total_collected_tuition: number;
  total_outstanding_tuition: number;
};

type ConversionRow = {
  total_requests: number;
  contacted_count: number;
  completed_count: number;
  conversion_percent: number;
};

export default function AnalyticsHubPage() {
  const [role, setRole] = useState<string>("admin");
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [levelFilter, setLevelFilter] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // داده‌های تحلیلی
  const [coverage, setCoverage] = useState<CoverageRow[]>([]);
  const [skillGaps, setSkillGaps] = useState<SkillGapRow[]>([]);
  const [missedSkills, setMissedSkills] = useState<MissedSkillRow[]>([]);
  const [promotions, setPromotions] = useState<PromotionRow[]>([]);
  const [athleteNames, setAthleteNames] = useState<Record<string, string>>({});
  const [pendingDrills, setPendingDrills] = useState<DrillSubmissionRow[]>([]);
  const [finance, setFinance] = useState<FinanceRow[]>([]);
  const [conversion, setConversion] = useState<ConversionRow | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem("kasra_user");
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.role) setRole(parsed.role);
      } catch {}
    }

    async function loadBase() {
      const [clsRes, profRes, finRes, convRes, drillRes] = await Promise.all([
        supabase.from("classes").select("id, class_code, title").order("class_code"),
        supabase.from("profiles").select("id, full_name").eq("role", "athlete"),
        supabase.from("class_financial_summary_view").select("*").order("class_code"),
        supabase.from("admin_placement_conversion_view").select("*").maybeSingle(),
        supabase
          .from("athlete_drill_submissions")
          .select("id, status, athlete_id, drill_id, profiles:athlete_id(full_name), home_drills:drill_id(title, xp_reward)")
          .eq("status", "completed_by_athlete")
          .limit(20),
      ]);

      if (clsRes.data && clsRes.data.length > 0) {
        setClasses(clsRes.data);
        setSelectedClassId(clsRes.data[0].id);
      }
      if (profRes.data) {
        const map: Record<string, string> = {};
        profRes.data.forEach((p: any) => (map[p.id] = p.full_name));
        setAthleteNames(map);
      }
      if (finRes.data) setFinance(finRes.data as FinanceRow[]);
      if (convRes.data) setConversion(convRes.data as ConversionRow);
      if (drillRes.data) setPendingDrills(drillRes.data as any);
    }

    loadBase();
  }, []);

  useEffect(() => {
    if (!selectedClassId) return;

    async function loadClassAnalytics() {
      setLoading(true);
      const [covRes, gapRes, missRes, promRes] = await Promise.all([
        supabase
          .from("class_curriculum_coverage_view")
          .select("*")
          .eq("class_id", selectedClassId),
        supabase
          .from("class_skill_gap_view")
          .select("*")
          .eq("class_id", selectedClassId)
          .order("avg_mastery_score", { ascending: true }),
        supabase
          .from("athlete_missed_skills_view")
          .select("athlete_id, athlete_name, session_number, missed_skill_title")
          .eq("class_id", selectedClassId)
          .order("session_number", { ascending: false })
          .limit(30),
        supabase
          .from("athlete_level_readiness_view")
          .select("athlete_id, class_id, level_id, eval_period, mastery_percent, promotion_status")
          .eq("class_id", selectedClassId)
          .order("mastery_percent", { ascending: false }),
      ]);

      if (covRes.data) setCoverage(covRes.data as CoverageRow[]);
      if (gapRes.data) setSkillGaps(gapRes.data as SkillGapRow[]);
      if (missRes.data) setMissedSkills(missRes.data as MissedSkillRow[]);
      if (promRes.data) setPromotions(promRes.data as PromotionRow[]);
      setLoading(false);
    }

    loadClassAnalytics();
  }, [selectedClassId]);

  async function handleApproveDrill(subId: string) {
    const { error } = await supabase
      .from("athlete_drill_submissions")
      .update({ status: "approved_by_coach", approved_at: new Date().toISOString() })
      .eq("id", subId);

    if (!error) {
      setPendingDrills((prev) => prev.filter((d) => d.id !== subId));
      setToast("تکلیف خانگی تأیید شد.");
      setTimeout(() => setToast(null), 3000);
    }
  }

  const filteredCoverage = coverage.filter((c) => c.level_id === levelFilter);
  const weakSkills = skillGaps.filter((s) => s.is_weakness);
  const readyForPromotion = promotions.filter((p) => p.promotion_status === "ready_for_promotion");

  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      {/* هدر */}
      <header className="bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 text-white px-4 py-5 shadow-md">
        <div className="mx-auto max-w-5xl flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-black flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-amber-300" />
              مرکز تحلیل و گزارش‌های هوشمند
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              پوشش سرفصل‌ها، نقاط ضعف کلاس، سرفصل‌های از دست‌رفته، لیست ارتقا و تحلیل مالی
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard/intelligence"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3 py-2 text-xs font-black transition shadow-sm"
            >
              <Brain className="h-4 w-4" />
              <span>هوشمندی کلاس‌ها و پروفایل ۳۶۰</span>
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold transition"
            >
              <ArrowRight className="h-4 w-4" />
              <span>داشبورد</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 mt-5 space-y-5">
        {toast && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-800">
            {toast}
          </div>
        )}

        {/* فیلتر کلاس و سطح */}
        <div className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[220px]">
            <span className="text-xs font-extrabold text-slate-700">کلاس:</span>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  کد {c.class_code} — {c.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-slate-700">سطح سرفصل:</span>
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
            >
              <option value={1}>سطح ۱</option>
              <option value={2}>سطح ۲</option>
              <option value={3}>سطح ۳</option>
              <option value={4}>سطح ۴</option>
            </select>
          </div>
        </div>

        {/* ۱. نقاط ضعف کلاس (Skill Gap) */}
        <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-rose-600" />
              نقشه نقاط ضعف کلاس (میانگین زیر ۲.۵ از ۴)
            </h2>
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
              {weakSkills.length} مهارت نیازمند تمرین جبرانی
            </span>
          </div>

          {loading ? (
            <p className="text-xs text-slate-400">در حال تحلیل...</p>
          ) : skillGaps.length === 0 ? (
            <p className="text-xs text-slate-400">هنوز ارزیابی فنی برای این کلاس ثبت نشده است.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {skillGaps.map((s) => (
                <div
                  key={s.curriculum_item_id}
                  className={`rounded-xl border p-3 flex items-center justify-between ${
                    s.is_weakness
                      ? "bg-rose-50/70 border-rose-200"
                      : "bg-emerald-50/50 border-emerald-200"
                  }`}
                >
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">{s.skill_title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      سطح {s.level_id} | ارزیابی‌شده برای {s.assessed_athletes} بازیکن
                    </div>
                  </div>
                  <div className="text-left">
                    <span
                      className={`text-sm font-black ${
                        s.is_weakness ? "text-rose-700" : "text-emerald-700"
                      }`}
                    >
                      {s.avg_mastery_score} / 4
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ۲. پوشش سرفصل‌های تدریس‌شده در کلاس */}
        <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
          <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
            <BookOpen className="h-4 w-4 text-slate-800" />
            پوشش سرفصل‌های تدریس‌شده در جلسات (سطح {levelFilter})
          </h2>
          {filteredCoverage.length === 0 ? (
            <p className="text-xs text-slate-400">
              هنوز جلسه‌ای با سرفصل‌های سطح {levelFilter} برای این کلاس ثبت نشده است.
            </p>
          ) : (
            <div className="space-y-2">
              {filteredCoverage.map((c) => (
                <div
                  key={c.curriculum_item_id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs"
                >
                  <span className="font-bold text-slate-800">{c.title}</span>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-slate-900 text-amber-300 px-2 py-0.5 font-bold">
                      {c.times_taught} بار تدریس
                    </span>
                    {c.last_session_taught && (
                      <span className="text-slate-500">آخرین: جلسه {c.last_session_taught}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ۳. سرفصل‌های از دست‌رفته بازیکنان غایب + لیست آماده ارتقا */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* غایبین و سرفصل‌های از دست‌رفته */}
          <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <UserX className="h-4 w-4 text-amber-600" />
              هشدار سرفصل‌های از دست‌رفته (غایبین)
            </h2>
            {missedSkills.length === 0 ? (
              <p className="text-xs text-slate-400">موردی برای غیبت در سرفصل‌ها ثبت نشده است.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {missedSkills.map((m, idx) => (
                  <div
                    key={`${m.athlete_id}-${m.session_number}-${idx}`}
                    className="rounded-xl bg-amber-50/70 border border-amber-200/70 p-2.5 text-xs"
                  >
                    <div className="flex justify-between font-bold text-slate-900">
                      <span>{m.athlete_name}</span>
                      <span className="text-amber-800">جلسه {m.session_number}</span>
                    </div>
                    <div className="text-[11px] text-slate-600 mt-1">
                      مبحث از دست‌رفته: <b>{m.missed_skill_title}</b>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* لیست آماده ارتقا */}
          <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Award className="h-4 w-4 text-emerald-600" />
              لیست بازیکنان آماده ارتقا به سطح بعد
            </h2>
            {readyForPromotion.length === 0 ? (
              <p className="text-xs text-slate-400">
                هنوز بازیکنی در این کلاس به حد نصاب ارتقا نرسیده است.
              </p>
            ) : (
              <div className="space-y-2">
                {readyForPromotion.map((p, idx) => (
                  <div
                    key={`${p.athlete_id}-${idx}`}
                    className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs"
                  >
                    <div>
                      <div className="font-extrabold text-slate-900">
                        {athleteNames[p.athlete_id] || "ورزشکار"}
                      </div>
                      <div className="text-[11px] text-slate-500">سطح فعلی: {p.level_id}</div>
                    </div>
                    <span className="rounded-lg bg-emerald-600 px-2.5 py-1 font-black text-white">
                      {p.mastery_percent}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* ۴. تأیید تکالیف خانگی انجام‌شده توسط بچه‌ها */}
        <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
          <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
            <Dumbbell className="h-4 w-4 text-amber-500" />
            تکالیف خانگی در انتظار تأیید مربی ({pendingDrills.length})
          </h2>
          {pendingDrills.length === 0 ? (
            <p className="text-xs text-slate-400">تکلیف جدیدی در انتظار تأیید نیست.</p>
          ) : (
            <div className="space-y-2">
              {pendingDrills.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <span className="font-extrabold text-slate-900">
                      {d.profiles?.full_name || "ورزشکار"}
                    </span>
                    <span className="text-slate-500 mx-1.5">—</span>
                    <span className="font-bold text-slate-700">{d.home_drills?.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApproveDrill(d.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 font-bold text-white transition"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>تأیید (+{d.home_drills?.xp_reward || 20} XP)</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ۵. تحلیل مدیریتی و مالی (فقط برای مدیر) */}
        {role === "admin" && (
          <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-4">
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <Wallet className="h-4 w-4 text-rose-800" />
              تحلیل مدیریتی: نرخ وصول شهریه و تبدیل تعیین سطح
            </h2>

            {conversion && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div className="text-lg font-black text-slate-900">{conversion.total_requests}</div>
                  <div className="text-[11px] text-slate-500">کل درخواست‌های تعیین سطح</div>
                </div>
                <div className="rounded-xl bg-sky-50 p-3 border border-sky-100">
                  <div className="text-lg font-black text-sky-800">{conversion.contacted_count}</div>
                  <div className="text-[11px] text-slate-600">تماس گرفته‌شده</div>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-100">
                  <div className="text-lg font-black text-emerald-800">{conversion.completed_count}</div>
                  <div className="text-[11px] text-slate-600">تعیین سطح کامل‌شده</div>
                </div>
                <div className="rounded-xl bg-amber-50 p-3 border border-amber-100">
                  <div className="text-lg font-black text-amber-800">{conversion.conversion_percent}%</div>
                  <div className="text-[11px] text-slate-600">نرخ تبدیل موفق</div>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {finance.map((f) => {
                const total = Number(f.total_collected_tuition) + Number(f.total_outstanding_tuition);
                const collectPct = total > 0 ? Math.round((Number(f.total_collected_tuition) / total) * 100) : 0;
                const fillPct = f.capacity > 0 ? Math.round((f.enrolled_count / f.capacity) * 100) : 0;
                return (
                  <div key={f.class_id} className="rounded-xl bg-slate-50 p-3 border border-slate-100 space-y-2">
                    <div className="flex justify-between text-xs font-bold text-slate-900">
                      <span>{f.class_title}</span>
                      <span className="text-slate-600">
                        تکمیل ظرفیت: {fillPct}% ({f.enrolled_count}/{f.capacity}) | وصول شهریه: {collectPct}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full"
                        style={{ width: `${collectPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
