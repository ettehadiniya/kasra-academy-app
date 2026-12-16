"use client";

import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  BookOpen,
  FolderKanban,
  ClipboardCheck,
  Plus,
  Trash2,
  Video,
  Headphones,
  CheckCircle2,
  UserPlus,
  Award,
  AlertTriangle,
} from "lucide-react";

interface SkillItem {
  id: string;
  level_number: number;
  skill_code: string;
  category: string;
  title_fa: string;
  title_en: string | null;
  execution_guide: string;
}

interface MediaLibraryItem {
  id: string;
  level_number: number;
  skill_code: string | null;
  category: string;
  media_type: "audio" | "video";
  title: string;
  description: string | null;
  media_url: string;
  cover_url: string | null;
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

interface AthleteOption {
  id: string;
  full_name: string;
}

const LEVEL_META: Record<
  number,
  { title: string; midtermPassPct: number; finalPassPct: number }
> = {
  1: { title: "سطح ۱ – مقدماتی", midtermPassPct: 70, finalPassPct: 70 },
  2: { title: "سطح ۲ – بنیادی", midtermPassPct: 75, finalPassPct: 75 },
  3: { title: "سطح ۳ – متوسط", midtermPassPct: 80, finalPassPct: 80 },
  4: { title: "سطح ۴ – پیشرفته", midtermPassPct: 85, finalPassPct: 85 },
  5: { title: "سطح ۵ – حرفه‌ای", midtermPassPct: 90, finalPassPct: 90 },
};

const SKILL_CATEGORIES = [
  "دریبل",
  "پاس",
  "شوت",
  "حرکت پا",
  "دفاع",
  "ترکیبی و بازی",
  "آمادگی جسمانی",
];

const MEDIA_CATEGORIES = [
  "دریبل و کنترل توپ",
  "شوت‌زنی و فینیشینگ",
  "پای‌کار و حرکت پا",
  "پاس و هوش بازی",
  "دفاع فردی و تیمی",
  "بدنسازی و چابکی",
  "ذهنیت و ریکاوری (صوتی)",
];

const DEFAULT_SKILLS_BY_LEVEL: Record<
  number,
  Array<Omit<SkillItem, "id">>
> = {
  1: [
    { level_number: 1, skill_code: "D1", category: "دریبل", title_fa: "دریبل ایستاده (دست راست)", title_en: "Stationary Dribble (Right)", execution_guide: "زانوها خم، توپ تا ارتفاع کمر، چشم به جلو" },
    { level_number: 1, skill_code: "D2", category: "دریبل", title_fa: "دریبل ایستاده (دست چپ)", title_en: "Stationary Dribble (Left)", execution_guide: "زانوها خم، توپ تا ارتفاع کمر، چشم به جلو" },
    { level_number: 1, skill_code: "P1", category: "پاس", title_fa: "پاس سینه", title_en: "Chest Pass", execution_guide: "توپ در سطح سینه، یک قدم به جلو، چرخش مچ" },
    { level_number: 1, skill_code: "S1", category: "شوت", title_fa: "شوت فرم", title_en: "Form Shooting", execution_guide: "نزدیک حلقه، تمرکز روی فرم BEEF" },
    { level_number: 1, skill_code: "S11", category: "شوت", title_fa: "لی آپ دست راست", title_en: "Right Hand Lay Up", execution_guide: "گام راست-چپ-پرش، ضربه به گوشه مربع تخته" },
    { level_number: 1, skill_code: "F1", category: "حرکت پا", title_fa: "حالت ورزشکاری", title_en: "Athletic Stance", execution_guide: "پاها به اندازه عرض شانه، زانوها خم، پشت صاف" },
    { level_number: 1, skill_code: "R1", category: "دفاع", title_fa: "حالت دفاعی (ساده)", title_en: "Defensive Stance (Basic)", execution_guide: "پاها بازتر از شانه، زانوها خم، باسن پایین، دست‌ها باز" },
  ],
  2: [
    { level_number: 2, skill_code: "D13", category: "دریبل", title_fa: "دریبل ضربدری (ساده)", title_en: "Crossover Dribble (Basic)", execution_guide: "انتقال توپ از مقابل بدن به دست دیگر با ارتفاع پایین" },
    { level_number: 2, skill_code: "D15", category: "دریبل", title_fa: "دریبل بین پاها (ساده)", title_en: "Between the Legs (Basic)", execution_guide: "زانوها خم، انتقال توپ از بین پاها" },
    { level_number: 2, skill_code: "S7", category: "شوت", title_fa: "شوت پرشی (ساده)", title_en: "Jump Shot (Basic)", execution_guide: "پرش و رهاسازی توپ در اوج پرش" },
    { level_number: 2, skill_code: "S22", category: "شوت", title_fa: "پرتاب آزاد", title_en: "Free Throw", execution_guide: "روال ثابت، فرم BEEF، چشم به جلوی حلقه" },
    { level_number: 2, skill_code: "F17", category: "حرکت پا", title_fa: "گام فریب کوتاه", title_en: "Short Jab Step", execution_guide: "گام کوتاه ۱۵-۲۰ سانتی‌متری به سمت دفاع" },
    { level_number: 2, skill_code: "R5", category: "دفاع", title_fa: "بستن فضا (ساده)", title_en: "Closeout (Basic)", execution_guide: "دویدن به سمت مهاجم و گرفتن حالت دفاعی در یک قدمی" },
  ],
  3: [
    { level_number: 3, skill_code: "D14", category: "دریبل", title_fa: "دریبل ضربدری (پیشرفته)", title_en: "Crossover (Advanced)", execution_guide: "تردید و تغییر ارتفاع همراه با ضربدری سریع" },
    { level_number: 3, skill_code: "P12", category: "پاس", title_fa: "پاس بدون نگاه", title_en: "No-Look Pass", execution_guide: "نگاه به یک سمت و پاس دقیق به سمت دیگر" },
    { level_number: 3, skill_code: "S11", category: "شوت", title_fa: "شوت پول آپ", title_en: "Pull-up Jump Shot", execution_guide: "دریبل، توقف و پرش شوت در یک حرکت پیوسته" },
    { level_number: 3, skill_code: "S46", category: "شوت", title_fa: "لی آپ گام اروپایی", title_en: "Euro Step Lay Up", execution_guide: "فریب گام راست، گام چپ و لی‌آپ" },
    { level_number: 3, skill_code: "R19", category: "دفاع", title_fa: "دفاع از اسکرین (رد شدن از رو)", title_en: "Defending a Screen (Fight Over)", execution_guide: "عبور از روی اسکرین شانه به شانه با اسکرین‌زننده" },
  ],
  4: [
    { level_number: 4, skill_code: "D20", category: "دریبل", title_fa: "دریبل ضربدری قاتل", title_en: "Killer Crossover", execution_guide: "تردید و ضربدری سریع برای فریب کامل مدافع" },
    { level_number: 4, skill_code: "D21", category: "دریبل", title_fa: "دریبل شامگاد", title_en: "Shamgod", execution_guide: "فریب ضربدری با برگشت توپ به همان دست" },
    { level_number: 4, skill_code: "S13", category: "شوت", title_fa: "شوت گام به عقب (پیشرفته)", title_en: "Step Back Shot (Advanced)", execution_guide: "تردید، گام بزرگ به عقب و شوت سه‌امتیازی" },
    { level_number: 4, skill_code: "F32", category: "حرکت پا", title_fa: "برش شعله‌ای", title_en: "Flare Cut", execution_guide: "حرکت مایل به بیرون پس از اسکرین" },
    { level_number: 4, skill_code: "R22", category: "دفاع", title_fa: "دفاع از اسکرین (هدج و برگشت)", title_en: "Defending a Screen (Hedge & Recover)", execution_guide: "یک قدم جلو آمدن و برگشت سریع به یار خود" },
  ],
  5: [
    { level_number: 5, skill_code: "E1", category: "ترکیبی و بازی", title_fa: "کل مجموعه دریبل", title_en: "Full Combo Dribble", execution_guide: "۱۰ حرکت ترکیبی در ۳۰ ثانیه" },
    { level_number: 5, skill_code: "E4", category: "ترکیبی و بازی", title_fa: "شیک رویایی", title_en: "Dream Shake", execution_guide: "پمپ‌فیک، چرخش، پمپ‌فیک دوم و فیداوی" },
    { level_number: 5, skill_code: "E7", category: "ترکیبی و بازی", title_fa: "خواندن پیک اند رول", title_en: "Pick and Roll Read", execution_guide: "تشخیص پوشش دفاعی و تصمیم‌گیری صحیح" },
    { level_number: 5, skill_code: "E14", category: "آمادگی جسمانی", title_fa: "بیپ تست", title_en: "Beep Test", execution_guide: "دویدن ۲۰ متر شاتل برای ارزیابی استقامت هوازی" },
    { level_number: 5, skill_code: "E15", category: "آمادگی جسمانی", title_fa: "پرش عمودی حداکثر", title_en: "Max Vertical Jump", execution_guide: "پرش با دو قدم برای ارزیابی توان انفجاری" },
  ],
};

export default function AcademyCurriculumExamHub() {
  const [selectedLevel, setSelectedLevel] = useState<number>(1);
  const [activeTab, setActiveTab] = useState<"curriculum" | "library" | "exams">(
    "curriculum"
  );
  const [examType, setExamType] = useState<"midterm" | "final">("midterm");

  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [mediaList, setMediaList] = useState<MediaLibraryItem[]>([]);
  const [examItems, setExamItems] = useState<ExamItem[]>([]);
  const [athletes, setAthletes] = useState<AthleteOption[]>([]);
  const [selectedAthleteId, setSelectedAthleteId] = useState<string>("");
  const [examScores, setExamScores] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  // فرم افزودن مهارت به سرفصل
  const [newSkill, setNewSkill] = useState({
    skill_code: "",
    category: "دریبل",
    title_fa: "",
    title_en: "",
    execution_guide: "",
  });

  // فرم افزودن آیتم به کتابخانه صوتی و تصویری
  const [newMedia, setNewMedia] = useState({
    skill_code: "",
    category: "دریبل و کنترل توپ",
    media_type: "video" as "audio" | "video",
    title: "",
    description: "",
    media_url: "",
    cover_url: "",
  });

  // فرم افزودن آیتم به آزمون میان‌ترم / پایان‌ترم
  const [newExamItem, setNewExamItem] = useState({
    station_name: "ایستگاه ۱: دریبل",
    skill_code: "",
    skill_title: "",
    rubric_guide: "۵=عالی، ۴=خوب، ۳=متوسط، ۲=ضعیف، ۱=نیاز به بازآموزی",
    max_score: 5,
  });

  async function loadAllData() {
    const [skRes, mdRes, exRes, athRes] = await Promise.all([
      supabase
        .from("level_curriculum_skills")
        .select("*")
        .order("sort_order", { ascending: true }),
      supabase
        .from("media_library")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase
        .from("level_exam_items")
        .select("*")
        .order("sort_order", { ascending: true }),
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("role", "athlete")
        .eq("is_active", true)
        .order("full_name", { ascending: true }),
    ]);

    if (!skRes.error && skRes.data) setSkills(skRes.data as SkillItem[]);
    if (!mdRes.error && mdRes.data) setMediaList(mdRes.data as MediaLibraryItem[]);
    if (!exRes.error && exRes.data) setExamItems(exRes.data as ExamItem[]);
    if (!athRes.error && athRes.data) {
      const list = athRes.data as AthleteOption[];
      setAthletes(list);
      if (list.length > 0 && !selectedAthleteId) {
        setSelectedAthleteId(list[0].id);
      }
    }
  }

  useEffect(() => {
    loadAllData();
  }, []);

  useEffect(() => {
    async function loadScores() {
      if (!selectedAthleteId) return;
      const { data } = await supabase
        .from("athlete_exam_scores")
        .select("exam_item_id, score")
        .eq("athlete_id", selectedAthleteId);

      if (data) {
        const map: Record<string, number> = {};
        for (const r of data as { exam_item_id: string; score: number }[]) {
          map[r.exam_item_id] = r.score;
        }
        setExamScores(map);
      }
    }
    loadScores();
  }, [selectedAthleteId, selectedLevel, examType]);

  const currentLevelSkills = useMemo(() => {
    const dbSkills = skills.filter((s) => s.level_number === selectedLevel);
    if (dbSkills.length > 0) return dbSkills;
    return (DEFAULT_SKILLS_BY_LEVEL[selectedLevel] || []).map((item, idx) => ({
      ...item,
      id: `default-${selectedLevel}-${idx}`,
    }));
  }, [skills, selectedLevel]);

  const currentLevelMedia = useMemo(
    () => mediaList.filter((m) => m.level_number === selectedLevel),
    [mediaList, selectedLevel]
  );

  const currentExams = useMemo(
    () =>
      examItems.filter(
        (e) => e.level_number === selectedLevel && e.exam_type === examType
      ),
    [examItems, selectedLevel, examType]
  );

  async function handleSeedDefaultSkills() {
    const defaults = DEFAULT_SKILLS_BY_LEVEL[selectedLevel] || [];
    if (defaults.length === 0) return;
    const { error } = await supabase.from("level_curriculum_skills").insert(
      defaults.map((d, idx) => ({
        ...d,
        sort_order: idx + 1,
      }))
    );
    if (!error) {
      setFeedback(`سرفصل‌های پایه ${LEVEL_META[selectedLevel].title} بارگذاری شدند.`);
      await loadAllData();
    }
  }

  async function handleAddSkill(e: React.FormEvent) {
    e.preventDefault();
    if (!newSkill.skill_code.trim() || !newSkill.title_fa.trim()) return;
    const { error } = await supabase.from("level_curriculum_skills").insert({
      level_number: selectedLevel,
      skill_code: newSkill.skill_code.trim(),
      category: newSkill.category,
      title_fa: newSkill.title_fa.trim(),
      title_en: newSkill.title_en.trim() || null,
      execution_guide:
        newSkill.execution_guide.trim() || "اجرای استاندارد طبق دستورالعمل مربی",
      sort_order: currentLevelSkills.length + 1,
    });
    if (!error) {
      setNewSkill({
        skill_code: "",
        category: "دریبل",
        title_fa: "",
        title_en: "",
        execution_guide: "",
      });
      setFeedback("مهارت جدید به سرفصل سطح اضافه شد.");
      await loadAllData();
    }
  }

  async function handleDeleteSkill(id: string) {
    if (id.startsWith("default-")) return;
    const { error } = await supabase
      .from("level_curriculum_skills")
      .delete()
      .eq("id", id);
    if (!error) {
      setFeedback("مهارت از سرفصل سطح حذف شد.");
      await loadAllData();
    }
  }

  async function handleAddMedia(e: React.FormEvent) {
    e.preventDefault();
    if (!newMedia.title.trim() || !newMedia.media_url.trim()) return;
    const { error } = await supabase.from("media_library").insert({
      level_number: selectedLevel,
      skill_code: newMedia.skill_code.trim() || null,
      category: newMedia.category,
      media_type: newMedia.media_type,
      title: newMedia.title.trim(),
      description: newMedia.description.trim() || null,
      media_url: newMedia.media_url.trim(),
      cover_url: newMedia.cover_url.trim() || null,
      is_active: true,
    });
    if (!error) {
      setNewMedia({
        skill_code: "",
        category: "دریبل و کنترل توپ",
        media_type: "video",
        title: "",
        description: "",
        media_url: "",
        cover_url: "",
      });
      setFeedback("محتوای جدید به کتابخانه سطح اضافه شد.");
      await loadAllData();
    }
  }

  async function handleDeleteMedia(id: string) {
    const { error } = await supabase.from("media_library").delete().eq("id", id);
    if (!error) {
      setFeedback("آیتم از کتابخانه حذف شد.");
      await loadAllData();
    }
  }

  async function handleAssignMediaToAthlete(mediaId: string) {
    if (!selectedAthleteId) return;
    const { error } = await supabase.from("athlete_media_assignments").upsert(
      {
        athlete_id: selectedAthleteId,
        media_id: mediaId,
        is_completed: false,
      },
      { onConflict: "athlete_id,media_id" }
    );
    if (!error) {
      setFeedback("محتوا در پروفایل بازیکن انتخابی فعال شد.");
    }
  }

  async function handleAddExamItem(e: React.FormEvent) {
    e.preventDefault();
    if (!newExamItem.skill_code.trim() || !newExamItem.skill_title.trim()) return;
    const { error } = await supabase.from("level_exam_items").insert({
      level_number: selectedLevel,
      exam_type: examType,
      station_name: newExamItem.station_name.trim() || "ایستگاه عمومی",
      skill_code: newExamItem.skill_code.trim(),
      skill_title: newExamItem.skill_title.trim(),
      rubric_guide: newExamItem.rubric_guide.trim(),
      max_score: Number(newExamItem.max_score) || 5,
      sort_order: currentExams.length + 1,
    });
    if (!error) {
      setNewExamItem({
        station_name: "ایستگاه ۱: دریبل",
        skill_code: "",
        skill_title: "",
        rubric_guide: "۵=عالی، ۴=خوب، ۳=متوسط، ۲=ضعیف، ۱=نیاز به بازآموزی",
        max_score: 5,
      });
      setFeedback("آیتم آزمون جدید اضافه شد.");
      await loadAllData();
    }
  }

  async function handleDeleteExamItem(id: string) {
    const { error } = await supabase.from("level_exam_items").delete().eq("id", id);
    if (!error) {
      setFeedback("آیتم آزمون حذف شد.");
      await loadAllData();
    }
  }

  async function handleSaveScore(itemId: string, scoreVal: number) {
    setExamScores((prev) => ({ ...prev, [itemId]: scoreVal }));
    if (!selectedAthleteId) return;
    await supabase.from("athlete_exam_scores").upsert(
      {
        athlete_id: selectedAthleteId,
        exam_item_id: itemId,
        score: scoreVal,
      },
      { onConflict: "athlete_id,exam_item_id" }
    );
  }

  const totalEarnedScore = useMemo(
    () =>
      currentExams.reduce((sum, item) => sum + Number(examScores[item.id] || 0), 0),
    [currentExams, examScores]
  );

  const totalMaxScore = useMemo(
    () => currentExams.reduce((sum, item) => sum + Number(item.max_score || 5), 0),
    [currentExams]
  );

  const scorePercent =
    totalMaxScore > 0 ? Math.round((totalEarnedScore / totalMaxScore) * 100) : 0;

  const requiredPassPct =
    examType === "midterm"
      ? LEVEL_META[selectedLevel].midtermPassPct
      : LEVEL_META[selectedLevel].finalPassPct;

  const isPassed = scorePercent >= requiredPassPct;

  return (
    <div className="space-y-5">
      {/* هدر گرافیکی و انتخاب سطح (۱ تا ۵) */}
      <section className="rounded-3xl bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 p-5 text-white shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="rounded-full bg-amber-400/20 border border-amber-300/40 px-3 py-0.5 text-[11px] font-bold text-amber-200">
              سیستم استاندارد سطوح، کتابخانه و آزمون‌های آکادمی کسری
            </span>
            <h2 className="mt-1.5 text-lg font-black">
              {LEVEL_META[selectedLevel].title}
            </h2>
          </div>

          {athletes.length > 0 && (
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-amber-300 shrink-0" />
              <select
                value={selectedAthleteId}
                onChange={(e) => setSelectedAthleteId(e.target.value)}
                className="rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-xs font-bold text-white outline-none"
              >
                {athletes.map((a) => (
                  <option key={a.id} value={a.id} className="text-slate-900">
                    بازیکن هدف: {a.full_name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* دکمه‌های انتخاب سطح ۱ تا ۵ */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setSelectedLevel(lvl)}
              className={`rounded-xl py-2.5 px-3 text-xs font-black transition border ${
                selectedLevel === lvl
                  ? "bg-amber-400 text-slate-950 border-amber-300 shadow"
                  : "bg-white/10 text-slate-200 border-white/10 hover:bg-white/15"
              }`}
            >
              {LEVEL_META[lvl].title}
            </button>
          ))}
        </div>

        {/* تب‌های اصلی */}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => setActiveTab("curriculum")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === "curriculum"
                ? "bg-white text-slate-950"
                : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>سرفصل مهارت‌های سطح</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("library")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === "library"
                ? "bg-white text-slate-950"
                : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            <FolderKanban className="h-4 w-4" />
            <span>کتابخانه صوتی و تصویری سطح</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("exams")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === "exams"
                ? "bg-white text-slate-950"
                : "bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>آزمون میان‌ترم و پایان‌ترم</span>
          </button>
        </div>
      </section>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* تب ۱: سرفصل مهارت‌های سطح با قابلیت افزودن و حذف */}
      {activeTab === "curriculum" && (
        <section className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-900">
              مهارت‌های مصوب {LEVEL_META[selectedLevel].title} ({currentLevelSkills.length} مهارت)
            </h3>
            {skills.filter((s) => s.level_number === selectedLevel).length === 0 && (
              <button
                type="button"
                onClick={handleSeedDefaultSkills}
                className="rounded-xl bg-rose-900 text-white px-3 py-1.5 text-xs font-bold"
              >
                ثبت مهارت‌های پیش‌فرض این سطح در دیتابیس
              </button>
            )}
          </div>

          <form
            onSubmit={handleAddSkill}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 rounded-2xl bg-slate-50 p-3.5 border border-slate-200"
          >
            <input
              type="text"
              placeholder="کد (مثلاً D13)"
              value={newSkill.skill_code}
              onChange={(e) =>
                setNewSkill((s) => ({ ...s, skill_code: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <select
              value={newSkill.category}
              onChange={(e) =>
                setNewSkill((s) => ({ ...s, category: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              {SKILL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="نام مهارت (فارسی)"
              value={newSkill.title_fa}
              onChange={(e) =>
                setNewSkill((s) => ({ ...s, title_fa: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="توضیح نحوه اجرا"
              value={newSkill.execution_guide}
              onChange={(e) =>
                setNewSkill((s) => ({ ...s, execution_guide: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 hover:bg-rose-900 text-white px-3 py-2 text-xs font-bold transition"
            >
              <Plus className="h-4 w-4" />
              <span>افزودن مهارت</span>
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {currentLevelSkills.map((sk) => (
              <div
                key={sk.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-black">
                      {sk.skill_code}
                    </span>
                    <span className="rounded-md bg-rose-100 text-rose-900 px-2 py-0.5 text-[10px] font-bold">
                      {sk.category}
                    </span>
                    <span className="text-xs font-black text-slate-900">
                      {sk.title_fa}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">{sk.execution_guide}</p>
                </div>

                {!sk.id.startsWith("default-") && (
                  <button
                    type="button"
                    onClick={() => handleDeleteSkill(sk.id)}
                    title="حذف مهارت"
                    className="rounded-lg bg-rose-100 hover:bg-rose-200 p-1.5 text-rose-800 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* تب ۲: کتابخانه صوتی و تصویری منطبق با سطح + فعال‌سازی در پروفایل بازیکن */}
      {activeTab === "library" && (
        <section className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200 space-y-4">
          <h3 className="text-sm font-black text-slate-900">
            کتابخانه صوتی و تصویری {LEVEL_META[selectedLevel].title}
          </h3>

          <form
            onSubmit={handleAddMedia}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 rounded-2xl bg-slate-50 p-4 border border-slate-200"
          >
            <select
              value={newMedia.media_type}
              onChange={(e) =>
                setNewMedia((m) => ({
                  ...m,
                  media_type: e.target.value as "audio" | "video",
                }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              <option value="video">محتوای تصویری (ویدیو/لینک)</option>
              <option value="audio">محتوای صوتی (پادکست/MP3)</option>
            </select>

            <select
              value={newMedia.category}
              onChange={(e) =>
                setNewMedia((m) => ({ ...m, category: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              {MEDIA_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <input
              type="text"
              placeholder="کد مهارت مرتبط (اختیاری، مثلاً D13)"
              value={newMedia.skill_code}
              onChange={(e) =>
                setNewMedia((m) => ({ ...m, skill_code: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />

            <input
              type="text"
              required
              placeholder="عنوان محتوا *"
              value={newMedia.title}
              onChange={(e) =>
                setNewMedia((m) => ({ ...m, title: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />

            <input
              type="text"
              required
              placeholder="آدرس فایل صوتی یا لینک ویدیو *"
              value={newMedia.media_url}
              onChange={(e) =>
                setNewMedia((m) => ({ ...m, media_url: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />

            <input
              type="text"
              placeholder="توضیحات کوتاه برای بازیکن"
              value={newMedia.description}
              onChange={(e) =>
                setNewMedia((m) => ({ ...m, description: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />

            <button
              type="submit"
              className="sm:col-span-2 lg:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white py-2.5 text-xs font-bold transition"
            >
              <Plus className="h-4 w-4" />
              <span>افزودن به کتابخانه این سطح</span>
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {currentLevelMedia.map((m) => (
              <div
                key={m.id}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                        {m.media_type === "video" ? (
                          <>
                            <Video className="h-3 w-3" />
                            تصویری
                          </>
                        ) : (
                          <>
                            <Headphones className="h-3 w-3" />
                            صوتی
                          </>
                        )}
                      </span>
                      <span className="rounded-md bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold">
                        {m.category}
                      </span>
                      {m.skill_code && (
                        <span className="rounded-md bg-rose-100 text-rose-900 px-2 py-0.5 text-[10px] font-black">
                          {m.skill_code}
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1 text-xs font-black text-slate-900">
                      {m.title}
                    </h4>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteMedia(m.id)}
                    title="حذف از کتابخانه"
                    className="rounded-lg bg-rose-100 hover:bg-rose-200 p-1.5 text-rose-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {m.description && (
                  <p className="text-[11px] text-slate-600">{m.description}</p>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleAssignMediaToAthlete(m.id)}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-[11px] font-bold transition"
                  >
                    فعال‌سازی در پروفایل بازیکن انتخابی
                  </button>
                  <a
                    href={m.media_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-bold text-rose-800 hover:underline"
                  >
                    باز کردن فایل
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* تب ۳: آزمون‌های میان‌ترم (جلسه ۲۴) و پایان‌ترم (جلسه ۴۸) با افزودن/حذف آیتم و نمره‌دهی */}
      {activeTab === "exams" && (
        <section className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setExamType("midterm")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition ${
                  examType === "midterm"
                    ? "bg-slate-900 text-amber-300"
                    : "text-slate-600"
                }`}
              >
                آزمون میان‌ترم (جلسه ۲۴ – حدنصاب {LEVEL_META[selectedLevel].midtermPassPct}٪)
              </button>
              <button
                type="button"
                onClick={() => setExamType("final")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-extrabold transition ${
                  examType === "final"
                    ? "bg-rose-900 text-amber-200"
                    : "text-slate-600"
                }`}
              >
                آزمون پایان‌ترم (جلسه ۴۸ – حدنصاب {LEVEL_META[selectedLevel].finalPassPct}٪)
              </button>
            </div>

            {currentExams.length > 0 && (
              <div
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-black border ${
                  isPassed
                    ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                    : "bg-amber-50 text-amber-950 border-amber-200"
                }`}
              >
                {isPassed ? (
                  <Award className="h-4 w-4 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                )}
                <span>
                  نمره: {totalEarnedScore} از {totalMaxScore} ({scorePercent}٪) —{" "}
                  {isPassed ? "قبول / آماده ارتقا" : "نیاز به تمرین بیشتر"}
                </span>
              </div>
            )}
          </div>

          {/* فرم افزودن آیتم جدید به آزمون میان‌ترم یا پایان‌ترم */}
          <form
            onSubmit={handleAddExamItem}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 rounded-2xl bg-slate-50 p-3.5 border border-slate-200"
          >
            <input
              type="text"
              placeholder="ایستگاه (مثلاً ایستگاه ۱: دریبل)"
              value={newExamItem.station_name}
              onChange={(e) =>
                setNewExamItem((x) => ({ ...x, station_name: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              placeholder="کد مهارت *"
              value={newExamItem.skill_code}
              onChange={(e) =>
                setNewExamItem((x) => ({ ...x, skill_code: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              placeholder="عنوان مهارت آزمون *"
              value={newExamItem.skill_title}
              onChange={(e) =>
                setNewExamItem((x) => ({ ...x, skill_title: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="معیار نمره‌دهی"
              value={newExamItem.rubric_guide}
              onChange={(e) =>
                setNewExamItem((x) => ({ ...x, rubric_guide: e.target.value }))
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 hover:bg-rose-900 text-white px-3 py-2 text-xs font-bold transition"
            >
              <Plus className="h-4 w-4" />
              <span>افزودن آیتم آزمون</span>
            </button>
          </form>

          {currentExams.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500 text-center">
              هنوز آیتمی برای این آزمون ثبت نشده است. از فرم بالا مهارت‌های آزمون را اضافه کنید.
            </p>
          ) : (
            <div className="space-y-2.5">
              {currentExams.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-black">
                        {item.skill_code}
                      </span>
                      <span className="text-xs font-black text-slate-900">
                        {item.skill_title}
                      </span>
                      <span className="rounded-md bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold">
                        {item.station_name}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">{item.rubric_guide}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label className="text-[11px] font-bold text-slate-600">
                      نمره:
                    </label>
                    <select
                      value={examScores[item.id] ?? 0}
                      onChange={(e) =>
                        handleSaveScore(item.id, Number(e.target.value))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-black text-slate-900"
                    >
                      {Array.from({ length: item.max_score + 1 }, (_, n) => (
                        <option key={n} value={n}>
                          {n} / {item.max_score}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => handleDeleteExamItem(item.id)}
                      title="حذف آیتم آزمون"
                      className="rounded-lg bg-rose-100 hover:bg-rose-200 p-1.5 text-rose-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
