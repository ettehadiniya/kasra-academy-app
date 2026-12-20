"use client";

import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FolderKanban,
  Award,
  Video,
  Headphones,
  Home,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

interface Props {
  athleteId?: string;
}

interface SessionPlanItem {
  id: string;
  term_code: string;
  level_number: number;
  session_number: number;
  title: string;
  skill_codes: string[];
  warmup_plan: string | null;
  main_drills: string | null;
  game_application: string | null;
  homework: string | null;
}

interface SkillItem {
  id: string;
  level_number: number;
  skill_code: string;
  category: string;
  title_fa: string;
  execution_guide: string;
}

interface MediaItem {
  id: string;
  level_number: number;
  skill_code: string | null;
  category: string;
  media_type: "audio" | "video";
  title: string;
  description: string | null;
  media_url: string;
}

interface ExamItem {
  id: string;
  level_number: number;
  exam_type: "midterm" | "final";
  station_name: string;
  skill_code: string;
  skill_title: string;
  rubric_guide: string;
  max_score: number;
}

const LEVEL_META: Record<number, { title: string; passPct: number }> = {
  1: { title: "سطح ۱ – مقدماتی", passPct: 70 },
  2: { title: "سطح ۲ – بنیادی", passPct: 75 },
  3: { title: "سطح ۳ – متوسط", passPct: 80 },
  4: { title: "سطح ۴ – پیشرفته", passPct: 85 },
  5: { title: "سطح ۵ – حرفه‌ای", passPct: 90 },
};

export default function AthleteCurriculumView({ athleteId }: Props) {
  const [resolvedAthleteId, setResolvedAthleteId] = useState<string>(athleteId || "");
  const [levelNumber, setLevelNumber] = useState<number>(1);
  const [termCode, setTermCode] = useState<string>("ترم زمستان ۱۴۰۵");
  const [activeTab, setActiveTab] = useState<"sessions" | "skills" | "library" | "exams">("sessions");
  const [examType, setExamType] = useState<"midterm" | "final">("midterm");
  const [selectedSession, setSelectedSession] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);

  const [sessions, setSessions] = useState<SessionPlanItem[]>([]);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [mediaList, setMediaList] = useState<MediaItem[]>([]);
  const [examItems, setExamItems] = useState<ExamItem[]>([]);
  const [scores, setScores] = useState<Record<string, number>>({});

  useEffect(() => {
    if (athleteId) {
      setResolvedAthleteId(athleteId);
      return;
    }
    try {
      const raw = localStorage.getItem("kasra_user");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.id) setResolvedAthleteId(parsed.id);
      }
    } catch {
      // ignore parse error
    }
  }, [athleteId]);

  useEffect(() => {
    async function loadAthleteCurriculum() {
      if (!resolvedAthleteId) return;
      setLoading(true);

      let detectedLevel = 1;
      let detectedTerm = "ترم زمستان ۱۴۰۵";

      // ۱. تشخیص سطح و ترم از آخرین ثبت‌نام
      const { data: enrollData } = await supabase
        .from("enrollments")
        .select("class_id, term_id, classes(level_id), terms(title)")
        .eq("athlete_id", resolvedAthleteId)
        .order("enrolled_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const enrollRow = enrollData as any;
      if (enrollRow?.classes?.level_id) {
        detectedLevel = Number(enrollRow.classes.level_id);
      }
      if (enrollRow?.terms?.title) {
        detectedTerm = String(enrollRow.terms.title).trim();
      }

      // ۲. در صورت نبود ثبت‌نام، خواندن سطح از پروفایل ورزشکار
      if (!enrollRow?.classes?.level_id) {
        const { data: profData } = await supabase
          .from("athlete_profiles")
          .select("current_level_id")
          .eq("athlete_id", resolvedAthleteId)
          .maybeSingle();
        if (profData?.current_level_id) {
          detectedLevel = Number(profData.current_level_id);
        }
      }

      setLevelNumber(detectedLevel);
      setTermCode(detectedTerm);

      // ۳. بارگذاری همزمان محتوای آموزشی سطح و ترم ورزشکار
      const [spRes, skRes, mdRes, exRes, scRes] = await Promise.all([
        supabase
          .from("term_level_session_plans")
          .select("id, term_code, level_number, session_number, title, skill_codes, warmup_plan, main_drills, game_application, homework")
          .eq("term_code", detectedTerm)
          .eq("level_number", detectedLevel)
          .order("session_number", { ascending: true }),
        supabase
          .from("level_curriculum_skills")
          .select("id, level_number, skill_code, category, title_fa, execution_guide")
          .eq("level_number", detectedLevel)
          .order("sort_order", { ascending: true }),
        supabase
          .from("media_library")
          .select("id, level_number, skill_code, category, media_type, title, description, media_url")
          .eq("level_number", detectedLevel)
          .order("created_at", { ascending: false }),
        supabase
          .from("level_exam_items")
          .select("id, level_number, exam_type, station_name, skill_code, skill_title, rubric_guide, max_score")
          .eq("level_number", detectedLevel)
          .order("sort_order", { ascending: true }),
        supabase
          .from("athlete_exam_scores")
          .select("exam_item_id, score")
          .eq("athlete_id", resolvedAthleteId),
      ]);

      if (spRes.data) setSessions(spRes.data as SessionPlanItem[]);
      if (skRes.data) setSkills(skRes.data as SkillItem[]);
      if (mdRes.data) setMediaList(mdRes.data as MediaItem[]);
      if (exRes.data) setExamItems(exRes.data as ExamItem[]);
      if (scRes.data) {
        const map: Record<string, number> = {};
        for (const r of scRes.data as { exam_item_id: string; score: number }[]) {
          map[r.exam_item_id] = r.score;
        }
        setScores(map);
      }

      setLoading(false);
    }

    loadAthleteCurriculum();
  }, [resolvedAthleteId]);

  const currentSessionPlan = useMemo(
    () => sessions.find((s) => s.session_number === selectedSession) || null,
    [sessions, selectedSession]
  );

  const currentExams = useMemo(
    () => examItems.filter((e) => e.exam_type === examType),
    [examItems, examType]
  );

  const earnedScore = useMemo(
    () => currentExams.reduce((sum, item) => sum + Number(scores[item.id] || 0), 0),
    [currentExams, scores]
  );
  const maxScore = useMemo(
    () => currentExams.reduce((sum, item) => sum + Number(item.max_score || 5), 0),
    [currentExams]
  );
  const scorePct = maxScore > 0 ? Math.round((earnedScore / maxScore) * 100) : 0;
  const passPct = LEVEL_META[levelNumber]?.passPct || 70;
  const isPassed = scorePct >= passPct;

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-6 text-center text-xs font-bold text-slate-500 border border-slate-200">
        در حال بارگذاری برنامه آموزشی و کارنامه سطح شما...
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-4">
      {/* هدر خلاصه سطح و ترم ورزشکار */}
      <section className="rounded-3xl bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 p-5 text-white shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="rounded-full bg-amber-400/20 border border-amber-300/40 px-3 py-0.5 text-[11px] font-bold text-amber-200">
              مسیر آموزشی من • {termCode}
            </span>
            <h2 className="mt-1.5 text-lg font-black">
              {LEVEL_META[levelNumber]?.title || `سطح ${levelNumber}`}
            </h2>
          </div>
          <div className="rounded-xl bg-white/10 px-3 py-2 text-xs font-bold text-amber-200">
            حدنصاب قبولی ارتقا: {passPct}٪
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: "sessions", label: "مسیر ۲۴ جلسه ترم", icon: CalendarDays },
            { id: "skills", label: `سرفصل مهارت‌ها (${skills.length})`, icon: BookOpen },
            { id: "library", label: `کتابخانه آموزشی (${mediaList.length})`, icon: FolderKanban },
            { id: "exams", label: "کارنامه و آزمون‌ها", icon: ClipboardCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                  activeTab === tab.id
                    ? "bg-white text-slate-950"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* تب ۱: مسیر ۲۴ جلسه */}
      {activeTab === "sessions" && (
        <section className="rounded-2xl bg-white p-5 border border-slate-200 space-y-4">
          <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-12 gap-1.5">
            {Array.from({ length: 24 }, (_, i) => i + 1).map((num) => {
              const exists = sessions.some((s) => s.session_number === num);
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => setSelectedSession(num)}
                  className={`rounded-xl py-2 text-xs font-black border transition ${
                    selectedSession === num
                      ? "bg-slate-900 text-amber-300 border-slate-900"
                      : exists
                      ? "bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100"
                      : "bg-slate-50 text-slate-400 border-slate-200"
                  }`}
                >
                  {num}
                </button>
              );
            })}
          </div>

          {currentSessionPlan ? (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-rose-900 text-white px-2.5 py-1 text-xs font-black">
                  جلسه {currentSessionPlan.session_number}
                </span>
                <h3 className="text-sm font-black text-slate-900">
                  {currentSessionPlan.title}
                </h3>
              </div>

              {currentSessionPlan.skill_codes?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {currentSessionPlan.skill_codes.map((code) => (
                    <span
                      key={code}
                      className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-black"
                    >
                      {code}
                    </span>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {currentSessionPlan.warmup_plan && (
                  <div className="rounded-xl bg-white p-3 border border-slate-200">
                    <div className="font-black text-slate-800 mb-1">گرم‌کردن</div>
                    <p className="text-slate-600 leading-5">{currentSessionPlan.warmup_plan}</p>
                  </div>
                )}
                {currentSessionPlan.main_drills && (
                  <div className="rounded-xl bg-white p-3 border border-slate-200">
                    <div className="font-black text-slate-800 mb-1">تمرینات اصلی</div>
                    <p className="text-slate-600 leading-5">{currentSessionPlan.main_drills}</p>
                  </div>
                )}
                {currentSessionPlan.game_application && (
                  <div className="rounded-xl bg-white p-3 border border-slate-200">
                    <div className="font-black text-slate-800 mb-1">بازی کاربردی</div>
                    <p className="text-slate-600 leading-5">{currentSessionPlan.game_application}</p>
                  </div>
                )}
                {currentSessionPlan.homework && (
                  <div className="rounded-xl bg-amber-50 p-3 border border-amber-200">
                    <div className="flex items-center gap-1.5 font-black text-amber-900 mb-1">
                      <Home className="h-3.5 w-3.5" />
                      <span>تکلیف خانگی من</span>
                    </div>
                    <p className="text-amber-950 leading-5">{currentSessionPlan.homework}</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="text-center text-xs text-slate-500 py-4">
              برای جلسه {selectedSession} در {termCode} محتوایی ثبت نشده است.
            </p>
          )}
        </section>
      )}

      {/* تب ۲: سرفصل مهارت‌ها */}
      {activeTab === "skills" && (
        <section className="rounded-2xl bg-white p-5 border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {skills.map((sk) => (
            <div key={sk.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-black">
                  {sk.skill_code}
                </span>
                <span className="rounded-md bg-rose-100 text-rose-900 px-2 py-0.5 text-[10px] font-bold">
                  {sk.category}
                </span>
                <span className="text-xs font-black text-slate-900">{sk.title_fa}</span>
              </div>
              <p className="text-[11px] text-slate-600">{sk.execution_guide}</p>
            </div>
          ))}
        </section>
      )}

      {/* تب ۳: کتابخانه صوتی و تصویری */}
      {activeTab === "library" && (
        <section className="rounded-2xl bg-white p-5 border border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-3">
          {mediaList.length === 0 ? (
            <p className="col-span-full text-center text-xs text-slate-500 py-4">
              هنوز محتوای صوتی یا تصویری برای این سطح ثبت نشده است.
            </p>
          ) : (
            mediaList.map((m) => (
              <div key={m.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                    {m.media_type === "video" ? <Video className="h-3 w-3" /> : <Headphones className="h-3 w-3" />}
                    {m.media_type === "video" ? "ویدیو" : "صوتی"}
                  </span>
                  <span className="text-xs font-black text-slate-900">{m.title}</span>
                </div>
                {m.description && <p className="text-[11px] text-slate-600">{m.description}</p>}
                <a
                  href={m.media_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block rounded-lg bg-rose-900 text-white px-3 py-1.5 text-[11px] font-bold"
                >
                  مشاهده / پخش محتوا
                </a>
              </div>
            ))
          )}
        </section>
      )}

      {/* تب ۴: کارنامه و آزمون‌ها */}
      {activeTab === "exams" && (
        <section className="rounded-2xl bg-white p-5 border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setExamType("midterm")}
                className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                  examType === "midterm" ? "bg-slate-900 text-amber-300" : "text-slate-600"
                }`}
              >
                آزمون میان‌ترم
              </button>
              <button
                type="button"
                onClick={() => setExamType("final")}
                className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                  examType === "final" ? "bg-rose-900 text-amber-200" : "text-slate-600"
                }`}
              >
                آزمون پایان‌ترم
              </button>
            </div>

            <div
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-black border ${
                isPassed
                  ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                  : "bg-amber-50 text-amber-950 border-amber-200"
              }`}
            >
              {isPassed ? <Award className="h-4 w-4 text-emerald-600" /> : <AlertTriangle className="h-4 w-4 text-amber-600" />}
              <span>
                نمره من: {earnedScore} از {maxScore} ({scorePct}٪)
              </span>
            </div>
          </div>

          <div className="space-y-2">
            {currentExams.map((item) => {
              const val = scores[item.id];
              return (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-black">
                        {item.skill_code}
                      </span>
                      <span className="text-xs font-black text-slate-900">{item.skill_title}</span>
                      <span className="rounded-md bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold">
                        {item.station_name}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">{item.rubric_guide}</p>
                  </div>

                  <div className="shrink-0">
                    {val !== undefined ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 text-emerald-900 px-3 py-1 text-xs font-black">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {val} / {item.max_score}
                      </span>
                    ) : (
                      <span className="rounded-lg bg-slate-200 text-slate-600 px-3 py-1 text-[11px] font-bold">
                        ثبت نشده
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
