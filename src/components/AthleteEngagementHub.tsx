"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Flame,
  Trophy,
  Medal,"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Flame,
  Trophy,
  Medal,
  MessageSquareHeart,
  BookA,
  Apple,
  ChevronDown,
  Star,
  Sparkles,
} from "lucide-react";

interface EvaluationItem {
  session_number: number;
  eval_date: string | null;
  learning_score: number | null;
  xp_awarded: number | null;
  note?: string | null;
}

interface BehaviorItem {
  log_type: string;
  tag: string;
  note?: string | null;
  created_at: string;
}

interface DynamicContentItem {
  id: string;
  title: string;
  subtitle: string | null;
  body: string;
}

interface BadgeItem {
  id: string;
  title: string;
  desc: string;
  current: number;
  target: number;
  unlocked: boolean;
  awarded_at: string | null;
  awarded_xp: number;
}

interface EngagementSettings {
  show_streak: boolean;
  show_rank: boolean;
  show_badges: boolean;
  show_feedback: boolean;
  show_weekly_term: boolean;
  show_nutrition_tips: boolean;
  show_daily_quote: boolean;
}

interface FeedbackPayload {
  class_code: string | null;
  coach_name: string | null;
  streak: number;
  present_total: number;
  class_rank: number | null;
  class_total: number;
  xp_to_next_rank: number | null;
  settings?: EngagementSettings;
  weekly_term?: DynamicContentItem | null;
  nutrition_tips?: DynamicContentItem[];
  daily_quote?: DynamicContentItem | null;
  badges?: BadgeItem[];
  evaluations: EvaluationItem[];
  behaviors: BehaviorItem[];
}

const DEFAULT_SETTINGS: EngagementSettings = {
  show_streak: true,
  show_rank: true,
  show_badges: true,
  show_feedback: true,
  show_weekly_term: true,
  show_nutrition_tips: true,
  show_daily_quote: true,
};

const FALLBACK_TERM: DynamicContentItem = {
  id: "fb-term",
  title: "Triple Threat",
  subtitle: "وضعیت تهدید سه‌گانه",
  body: "حالت ایستادن بعد از گرفتن توپ که بازیکن هم‌زمان می‌تواند شوت بزند، پاس بدهد یا دریبل را شروع کند.",
};

const FALLBACK_TIPS: DynamicContentItem[] = [
  {
    id: "fb-tip-1",
    title: "قبل تمرین",
    subtitle: null,
    body: "۹۰ دقیقه قبل از تمرین: یک میان‌وعده سبک و پرانرژی مثل موز، نان و عسل یا خرما بخورید.",
  },
  {
    id: "fb-tip-2",
    title: "حین تمرین",
    subtitle: null,
    body: "حین تمرین: هر ۱۵ تا ۲۰ دقیقه چند جرعه آب بنوشید تا تمرکز و سرعت واکنش شما افت نکند.",
  },
  {
    id: "fb-tip-3",
    title: "بعد تمرین",
    subtitle: null,
    body: "تا ۴۵ دقیقه بعد از تمرین: برای ریکاوری عضلات، پروتئین و کربوهیدرات (مثل شیرکاکائو، تخم‌مرغ یا ساندویچ مرغ) مصرف کنید.",
  },
  {
    id: "fb-tip-4",
    title: "خواب شبانه",
    subtitle: null,
    body: "حداقل ۸ تا ۹ ساعت خواب باکیفیت، مهم‌ترین عامل رشد قدی و تثبیت مهارت‌های جدید در مغز است.",
  },
];

function formatJalaliShort(input?: string | null): string {
  if (!input) return "";
  try {
    const normalized =
      input.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(input)
        ? `${input}T12:00:00Z`
        : input;
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return input.slice(0, 10);
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return input.slice(0, 10);
  }
}

export default function AthleteEngagementHub({
  athleteId,
}: {
  athleteId: string;
}) {
  const [data, setData] = useState<FeedbackPayload | null>(null);
  const [openSection, setOpenSection] = useState<
    "badges" | "feedback" | "term" | "nutrition" | null
  >(null);

  useEffect(() => {
    if (!athleteId) return;
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(
          `/api/athlete/session-feedback?athleteId=${encodeURIComponent(
            athleteId
          )}`,
          { cache: "no-store" }
        );
        const json = await res.json().catch(() => null);
        if (!cancelled && res.ok && json?.ok) {
          setData(json as FeedbackPayload);
        }
      } catch {
        // ignore
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [athleteId]);

  const settings = data?.settings ?? DEFAULT_SETTINGS;
  const currentTerm = data?.weekly_term ?? FALLBACK_TERM;
  const nutritionTips =
    data?.nutrition_tips && data.nutrition_tips.length > 0
      ? data.nutrition_tips
      : FALLBACK_TIPS;
  const dailyQuote = data?.daily_quote ?? null;

  const badges = useMemo<BadgeItem[]>(() => {
    if (data?.badges && data.badges.length > 0) return data.badges;
    const streak = data?.streak ?? 0;
    const present = data?.present_total ?? 0;
    const highScores = (data?.evaluations ?? []).filter(
      (e) => (e.learning_score ?? 0) >= 4
    ).length;

    return [
      {
        id: "streak",
        title: "نظم آهنین",
        desc: "۳ جلسه حضور متوالی بدون غیبت",
        current: streak,
        target: 3,
        unlocked: streak >= 3,
        awarded_at: null,
        awarded_xp: 0,
      },
      {
        id: "star",
        title: "ستاره یادگیری",
        desc: "کسب نمره ۴ یا ۵ در حداقل ۲ جلسه",
        current: highScores,
        target: 2,
        unlocked: highScores >= 2,
        awarded_at: null,
        awarded_xp: 0,
      },
      {
        id: "active",
        title: "بازیکن ثابت‌قدم",
        desc: "حضور در ۵ جلسه از ترم",
        current: present,
        target: 5,
        unlocked: present >= 5,
        awarded_at: null,
        awarded_xp: 0,
      },
    ];
  }, [data]);

  const unlockedCount = badges.filter((b) => b.unlocked).length;

  const activeKpiCount =
    (settings.show_streak ? 1 : 0) +
    (settings.show_rank ? 1 : 0) +
    (settings.show_badges ? 1 : 0);

  const kpiGridCls =
    activeKpiCount === 3
      ? "grid-cols-3"
      : activeKpiCount === 2
      ? "grid-cols-2"
      : "grid-cols-1";

  const bottomGridCls =
    settings.show_weekly_term && settings.show_nutrition_tips
      ? "grid-cols-1 sm:grid-cols-2"
      : "grid-cols-1";

  function toggle(sec: "badges" | "feedback" | "term" | "nutrition") {
    setOpenSection((prev) => (prev === sec ? null : sec));
  }

  return (
    <div dir="rtl" className="space-y-2.5">
      {/* نوار آیکنی فشرده انگیزشی */}
      {activeKpiCount > 0 && (
        <div className={`grid ${kpiGridCls} gap-2`}>
          {settings.show_streak && (
            <div className="rounded-2xl bg-slate-900 text-white p-3 flex items-center gap-2.5 shadow-sm">
              <div className="h-9 w-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                <Flame className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black truncate">
                  {(data?.streak ?? 0).toLocaleString("fa-IR")} جلسه
                </div>
                <div className="text-[10px] text-slate-300 truncate">
                  حضور متوالی
                </div>
              </div>
            </div>
          )}

          {settings.show_rank && (
            <div className="rounded-2xl bg-slate-900 text-white p-3 flex items-center gap-2.5 shadow-sm">
              <div className="h-9 w-9 rounded-xl bg-rose-500/25 text-amber-300 flex items-center justify-center shrink-0">
                <Trophy className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black truncate">
                  {data?.class_rank
                    ? `رتبه ${data.class_rank.toLocaleString("fa-IR")}`
                    : "—"}
                </div>
                <div className="text-[10px] text-slate-300 truncate">
                  {data?.xp_to_next_rank === 0
                    ? "صدرنشین کلاس!"
                    : data?.xp_to_next_rank
                    ? `${data.xp_to_next_rank.toLocaleString("fa-IR")} XP تا بعدی`
                    : "رتبه در کلاس"}
                </div>
              </div>
            </div>
          )}

          {settings.show_badges && (
            <button
              type="button"
              onClick={() => toggle("badges")}
              className="rounded-2xl bg-slate-900 hover:bg-rose-950 text-white p-3 flex items-center gap-2.5 shadow-sm text-right transition"
            >
              <div className="h-9 w-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <Medal className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black truncate">
                  {unlockedCount.toLocaleString("fa-IR")} از{" "}
                  {badges.length.toLocaleString("fa-IR")}
                </div>
                <div className="text-[10px] text-amber-300 truncate">
                  مدال‌های من
                </div>
              </div>
            </button>
          )}
        </div>
      )}

      {/* جمله انگیزشی روزانه (مدیریت‌شده توسط مدیر) */}
      {settings.show_daily_quote && dailyQuote && (
        <div className="rounded-2xl bg-gradient-to-l from-amber-50 to-rose-50 border border-amber-200 px-3.5 py-2.5 flex items-center gap-2.5 text-xs">
          <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
          <div className="min-w-0">
            <span className="font-bold text-slate-800">{dailyQuote.body}</span>
            {dailyQuote.title && (
              <span className="text-[10px] font-black text-rose-800 mr-2">
                — {dailyQuote.title}
              </span>
            )}
          </div>
        </div>
      )}

      {/* پنل بازشونده مدال‌ها با نوار پیشرفت */}
      {settings.show_badges && openSection === "badges" && (
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2 shadow-sm">
          {badges.map((b) => {
            const pct = Math.min(
              100,
              Math.round((b.current / Math.max(1, b.target)) * 100)
            );
            return (
              <div
                key={b.id}
                className={`rounded-xl p-3 border text-xs space-y-1.5 ${
                  b.unlocked
                    ? "bg-amber-50 border-amber-300 text-slate-900"
                    : "bg-slate-50 border-slate-200 text-slate-500"
                }`}
              >
                <div className="font-black flex items-center justify-between gap-1.5">
                  <span className="flex items-center gap-1.5">
                    <Medal
                      className={`h-4 w-4 shrink-0 ${
                        b.unlocked ? "text-amber-600" : "text-slate-400"
                      }`}
                    />
                    <span>{b.title}</span>
                  </span>
                  {b.unlocked && b.awarded_xp > 0 && (
                    <span className="rounded-md bg-slate-900 text-amber-300 px-1.5 py-0.5 text-[9px] font-black">
                      +{b.awarded_xp.toLocaleString("fa-IR")} XP
                    </span>
                  )}
                </div>
                <div className="text-[10px]">{b.desc}</div>
                <div className="space-y-1 pt-0.5">
                  <div className="h-1.5 w-full rounded-full bg-black/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        b.unlocked ? "bg-amber-500" : "bg-slate-400"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span>
                      {b.current.toLocaleString("fa-IR")} /{" "}
                      {b.target.toLocaleString("fa-IR")}
                    </span>
                    {b.awarded_at && (
                      <span className="text-emerald-700">
                        کسب‌شده: {formatJalaliShort(b.awarded_at)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* دکمه بازشونده ۱: بازخورد ارزیابی جلسات مربیان */}
      {settings.show_feedback && (
        <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => toggle("feedback")}
            className="w-full flex items-center justify-between gap-3 p-3.5 text-right hover:bg-slate-50 transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-rose-950/10 text-rose-900 flex items-center justify-center shrink-0">
                <MessageSquareHeart className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black text-slate-900 truncate">
                  بازخورد ارزیابی جلسات مربیان
                  {data?.coach_name ? ` (${data.coach_name})` : ""}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {data?.evaluations?.length
                    ? `${data.evaluations.length.toLocaleString("fa-IR")} جلسه ارزیابی‌شده • مشاهده نمرات و تگ‌ها`
                    : "مشاهده نمره یادگیری هر جلسه و نکات مربی"}
                </div>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${
                openSection === "feedback" ? "rotate-180" : ""
              }`}
            />
          </button>

          {openSection === "feedback" && (
            <div className="border-t border-slate-100 p-3.5 space-y-3 bg-slate-50/60">
              {data?.behaviors && data.behaviors.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {data.behaviors.map((b, i) => (
                    <span
                      key={i}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        b.log_type === "positive"
                          ? "bg-emerald-100 text-emerald-900"
                          : b.log_type === "attention"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-sky-100 text-sky-900"
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      {b.tag}
                    </span>
                  ))}
                </div>
              )}

              {!data?.evaluations || data.evaluations.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-3">
                  هنوز ارزیابی جلسه‌ای توسط مربی ثبت نشده است.
                </div>
              ) : (
                <div className="space-y-2">
                  {data.evaluations.map((ev, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-black text-slate-900">
                          جلسه {ev.session_number.toLocaleString("fa-IR")}
                          {ev.eval_date && (
                            <span className="text-[10px] font-bold text-slate-400 mr-2">
                              ({formatJalaliShort(ev.eval_date)})
                            </span>
                          )}
                        </div>
                        {ev.note && (
                          <p className="text-[11px] text-slate-700 mt-1">
                            {ev.note}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {typeof ev.learning_score === "number" &&
                          ev.learning_score > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 text-amber-950 px-2 py-1 text-xs font-black">
                              <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                              {ev.learning_score.toLocaleString("fa-IR")} از ۵
                            </span>
                          )}
                        {typeof ev.xp_awarded === "number" &&
                          ev.xp_awarded > 0 && (
                            <span className="rounded-lg bg-slate-900 text-amber-300 px-2 py-1 text-[11px] font-black">
                              +{ev.xp_awarded.toLocaleString("fa-IR")} XP
                            </span>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ردیف اصطلاح هفته + تغذیه */}
      {(settings.show_weekly_term || settings.show_nutrition_tips) && (
        <div className={`grid ${bottomGridCls} gap-2.5`}>
          {settings.show_weekly_term && (
            <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => toggle("term")}
                className="w-full flex items-center justify-between gap-2 p-3 text-right hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="h-8 w-8 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center shrink-0">
                    <BookA className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 truncate">
                      اصطلاح بسکتبالی هفته
                    </div>
                    <div className="text-[10px] font-bold text-sky-700 truncate">
                      {currentTerm.title}
                    </div>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                    openSection === "term" ? "rotate-180" : ""
                  }`}
                />
              </button>
              {openSection === "term" && (
                <div className="border-t border-slate-100 p-3 text-xs space-y-1 bg-slate-50/60">
                  <div className="font-black text-slate-900">
                    {currentTerm.title}
                    {currentTerm.subtitle ? ` — ${currentTerm.subtitle}` : ""}
                  </div>
                  <p className="text-[11px] leading-5 text-slate-600">
                    {currentTerm.body}
                  </p>
                </div>
              )}
            </section>
          )}

          {settings.show_nutrition_tips && (
            <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
              <button
                type="button"
                onClick={() => toggle("nutrition")}
                className="w-full flex items-center justify-between gap-2 p-3 text-right hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div className="h-8 w-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                    <Apple className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 truncate">
                      تغذیه و ریکاوری روز تمرین
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {nutritionTips.length.toLocaleString("fa-IR")} نکته طلایی
                      قبل و بعد سالن
                    </div>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                    openSection === "nutrition" ? "rotate-180" : ""
                  }`}
                />
              </button>
              {openSection === "nutrition" && (
                <ul className="border-t border-slate-100 p-3 space-y-1.5 text-[11px] leading-5 text-slate-700 bg-slate-50/60 list-disc pr-4">
                  {nutritionTips.map((tip) => (
                    <li key={tip.id}>
                      {tip.title ? (
                        <strong className="text-slate-900">
                          {tip.title}:{" "}
                        </strong>
                      ) : null}
                      {tip.body}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
  MessageSquareHeart,
  BookA,
  Apple,
  ChevronDown,
  Star,
  Sparkles,
} from "lucide-react";

interface EvaluationItem {
  session_number: number;
  eval_date: string | null;
  learning_score: number;
  xp_awarded: number | null;
  note?: string | null;
}

interface BehaviorItem {
  log_type: string;
  tag: string;
  created_at: string;
}

interface FeedbackPayload {
  class_code: string | null;
  streak: number;
  present_total: number;
  class_rank: number | null;
  class_total: number;
  xp_to_next_rank: number | null;
  evaluations: EvaluationItem[];
  behaviors: BehaviorItem[];
}

const WEEKLY_TERMS = [
  {
    en: "Triple Threat",
    fa: "وضعیت تهدید سه‌گانه",
    desc: "حالت ایستادن بعد از گرفتن توپ که بازیکن هم‌زمان می‌تواند شوت بزند، پاس بدهد یا دریبل را شروع کند.",
  },
  {
    en: "Box Out",
    fa: "باکس‌اوت (بستن مسیر ریباند)",
    desc: "قرار گرفتن بین حریف و سبد هنگام پرتاب شوت تا حریف نتواند به توپ ریباند برسد.",
  },
  {
    en: "Rip & Rock",
    fa: "ریپ اند راک",
    desc: "حرکت سریع و محکم جابه‌جایی توپ از یک سمت بدن به سمت دیگر برای عبور از مدافع در لحظه شروع دریبل.",
  },
  {
    en: "Give & Go",
    fa: "پاس و برش (بده و برو)",
    desc: "پاس دادن به هم‌تیمی و برش سریع به سمت سبد برای دریافت مجدد توپ و اجرای لی‌آپ.",
  },
  {
    en: "Closeout",
    fa: "کلوزآوت (نزدیک شدن کنترلی)",
    desc: "دویدن سریع به سمت شوت‌زن حریف و سپس کوتاه کردن گام‌ها برای جلوگیری از شوت و نفوذ هم‌زمان.",
  },
];

const NUTRITION_TIPS = [
  "۹۰ دقیقه قبل از تمرین: یک میان‌وعده سبک و پرانرژی مثل موز، نان و عسل یا خرما بخورید.",
  "حین تمرین: هر ۱۵ تا ۲۰ دقیقه چند جرعه آب بنوشید تا تمرکز و سرعت واکنش شما افت نکند.",
  "تا ۴۵ دقیقه بعد از تمرین: برای ریکاوری عضلات، پروتئین و کربوهیدرات (مثل شیرکاکائو، تخم‌مرغ یا ساندویچ مرغ) مصرف کنید.",
  "خواب شبانه: حداقل ۸ تا ۹ ساعت خواب باکیفیت، مهم‌ترین عامل رشد قدی و تثبیت مهارت‌های جدید در مغز است.",
];

export default function AthleteEngagementHub({
  athleteId,
}: {
  athleteId: string;
}) {
  const [data, setData] = useState<FeedbackPayload | null>(null);
  const [openSection, setOpenSection] = useState<
    "badges" | "feedback" | "term" | "nutrition" | null
  >(null);

  useEffect(() => {
    if (!athleteId) return;
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(
          `/api/athlete/session-feedback?athleteId=${encodeURIComponent(
            athleteId
          )}`,
          { cache: "no-store" }
        );
        const json = await res.json().catch(() => null);
        if (!cancelled && res.ok && json?.ok) {
          setData(json as FeedbackPayload);
        }
      } catch {
        // ignore
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [athleteId]);

  const currentTerm = useMemo(() => {
    const weekIndex = Math.floor(Date.now() / (7 * 24 * 60 * 60 * 1000));
    return WEEKLY_TERMS[weekIndex % WEEKLY_TERMS.length];
  }, []);

  const badges = useMemo(() => {
    const streak = data?.streak ?? 0;
    const present = data?.present_total ?? 0;
    const highScores = (data?.evaluations ?? []).filter(
      (e) => e.learning_score >= 4
    ).length;

    return [
      {
        id: "streak",
        title: "نظم آهنین",
        desc: "۳ جلسه حضور متوالی بدون غیبت",
        unlocked: streak >= 3,
      },
      {
        id: "star",
        title: "ستاره یادگیری",
        desc: "کسب نمره ۴ یا ۵ در حداقل ۲ جلسه",
        unlocked: highScores >= 2,
      },
      {
        id: "active",
        title: "بازیکن ثابت‌قدم",
        desc: "حضور در ۵ جلسه از ترم",
        unlocked: present >= 5,
      },
    ];
  }, [data]);

  const unlockedCount = badges.filter((b) => b.unlocked).length;

  function toggle(sec: "badges" | "feedback" | "term" | "nutrition") {
    setOpenSection((prev) => (prev === sec ? null : sec));
  }

  return (
    <div dir="rtl" className="space-y-2.5">
      {/* نوار آیکنی فشرده انگیزشی (بدون شلوغی) */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-slate-900 text-white p-3 flex items-center gap-2.5 shadow-sm">
          <div className="h-9 w-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
            <Flame className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-black truncate">
              {(data?.streak ?? 0).toLocaleString("fa-IR")} جلسه
            </div>
            <div className="text-[10px] text-slate-300 truncate">
              حضور متوالی
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-900 text-white p-3 flex items-center gap-2.5 shadow-sm">
          <div className="h-9 w-9 rounded-xl bg-rose-500/25 text-amber-300 flex items-center justify-center shrink-0">
            <Trophy className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-black truncate">
              {data?.class_rank
                ? `رتبه ${data.class_rank.toLocaleString("fa-IR")}`
                : "—"}
            </div>
            <div className="text-[10px] text-slate-300 truncate">
              {data?.xp_to_next_rank === 0
                ? "صدرنشین کلاس!"
                : data?.xp_to_next_rank
                ? `${data.xp_to_next_rank.toLocaleString("fa-IR")} XP تا بعدی`
                : "رتبه در کلاس"}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => toggle("badges")}
          className="rounded-2xl bg-slate-900 hover:bg-rose-950 text-white p-3 flex items-center gap-2.5 shadow-sm text-right transition"
        >
          <div className="h-9 w-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
            <Medal className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-black truncate">
              {unlockedCount.toLocaleString("fa-IR")} از{" "}
              {badges.length.toLocaleString("fa-IR")}
            </div>
            <div className="text-[10px] text-amber-300 truncate">
              مدال‌های من
            </div>
          </div>
        </button>
      </div>

      {/* پنل بازشونده مدال‌ها */}
      {openSection === "badges" && (
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2 shadow-sm">
          {badges.map((b) => (
            <div
              key={b.id}
              className={`rounded-xl p-3 border text-xs ${
                b.unlocked
                  ? "bg-amber-50 border-amber-300 text-slate-900"
                  : "bg-slate-50 border-slate-200 text-slate-400"
              }`}
            >
              <div className="font-black flex items-center gap-1.5">
                <Medal
                  className={`h-4 w-4 ${
                    b.unlocked ? "text-amber-600" : "text-slate-400"
                  }`}
                />
                <span>{b.title}</span>
              </div>
              <div className="text-[10px] mt-1">{b.desc}</div>
            </div>
          ))}
        </div>
      )}

      {/* دکمه بازشونده ۱: بازخورد ارزیابی جلسات مربیان */}
      <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => toggle("feedback")}
          className="w-full flex items-center justify-between gap-3 p-3.5 text-right hover:bg-slate-50 transition"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-rose-950/10 text-rose-900 flex items-center justify-center shrink-0">
              <MessageSquareHeart className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black text-slate-900 truncate">
                بازخورد ارزیابی جلسات مربیان
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {data?.evaluations?.length
                  ? `${data.evaluations.length.toLocaleString("fa-IR")} جلسه ارزیابی‌شده • مشاهده نمرات و تگ‌ها`
                  : "مشاهده نمره یادگیری هر جلسه و نکات مربی"}
              </div>
            </div>
          </div>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${
              openSection === "feedback" ? "rotate-180" : ""
            }`}
          />
        </button>

        {openSection === "feedback" && (
          <div className="border-t border-slate-100 p-3.5 space-y-3 bg-slate-50/60">
            {data?.behaviors && data.behaviors.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {data.behaviors.map((b, i) => (
                  <span
                    key={i}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      b.log_type === "positive"
                        ? "bg-emerald-100 text-emerald-900"
                        : b.log_type === "attention"
                        ? "bg-amber-100 text-amber-900"
                        : "bg-sky-100 text-sky-900"
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                    {b.tag}
                  </span>
                ))}
              </div>
            )}

            {!data?.evaluations || data.evaluations.length === 0 ? (
              <div className="text-xs text-slate-500 text-center py-3">
                هنوز ارزیابی جلسه‌ای توسط مربی ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-2">
                {data.evaluations.map((ev, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-white border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-black text-slate-900">
                        جلسه {ev.session_number.toLocaleString("fa-IR")}
                        {ev.eval_date && (
                          <span className="text-[10px] font-bold text-slate-400 mr-2">
                            ({ev.eval_date.slice(0, 10)})
                          </span>
                        )}
                      </div>
                      {ev.note && (
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {ev.note}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 text-amber-950 px-2 py-1 text-xs font-black">
                        <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                        {ev.learning_score.toLocaleString("fa-IR")} از ۵
                      </span>
                      {typeof ev.xp_awarded === "number" && (
                        <span className="rounded-lg bg-slate-900 text-amber-300 px-2 py-1 text-[11px] font-black">
                          +{ev.xp_awarded.toLocaleString("fa-IR")} XP
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ردیف ۲ دکمه بازشونده کنار هم: اصطلاح هفته + تغذیه */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => toggle("term")}
            className="w-full flex items-center justify-between gap-2 p-3 text-right hover:bg-slate-50 transition"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center shrink-0">
                <BookA className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-slate-900 truncate">
                  اصطلاح بسکتبالی هفته
                </div>
                <div className="text-[10px] font-bold text-sky-700 truncate">
                  {currentTerm.en}
                </div>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                openSection === "term" ? "rotate-180" : ""
              }`}
            />
          </button>
          {openSection === "term" && (
            <div className="border-t border-slate-100 p-3 text-xs space-y-1 bg-slate-50/60">
              <div className="font-black text-slate-900">
                {currentTerm.en} — {currentTerm.fa}
              </div>
              <p className="text-[11px] leading-5 text-slate-600">
                {currentTerm.desc}
              </p>
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => toggle("nutrition")}
            className="w-full flex items-center justify-between gap-2 p-3 text-right hover:bg-slate-50 transition"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                <Apple className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-slate-900 truncate">
                  تغذیه و ریکاوری روز تمرین
                </div>
                <div className="text-[10px] text-slate-500 truncate">
                  ۴ نکته طلایی قبل و بعد سالن
                </div>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                openSection === "nutrition" ? "rotate-180" : ""
              }`}
            />
          </button>
          {openSection === "nutrition" && (
            <ul className="border-t border-slate-100 p-3 space-y-1.5 text-[11px] leading-5 text-slate-700 bg-slate-50/60 list-disc pr-4">
              {NUTRITION_TIPS.map((tip, i) => (
                <li key={i}>{tip}</li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
