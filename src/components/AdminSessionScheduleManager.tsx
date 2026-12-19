"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Loader2,
  Save,
  Sparkles,
  AlertTriangle,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

type TermSeason = "spring" | "summer" | "autumn" | "winter";

type SchedulePatternKey =
  | "sat_wed"
  | "sun_thu"
  | "mon_thu"
  | "even_days"
  | "odd_days";

interface AdminSessionScheduleManagerProps {
  classCodes?: string[];
  defaultClassCode?: string;
  defaultTerm?: TermSeason;
  defaultTotalSessions?: number;
}

interface ScheduleRow {
  session_number: number;
  session_date_jalali: string;
  topic_hint: string;
}

interface PatternOption {
  key: SchedulePatternKey;
  label: string;
  sessionsPerWeek: 2 | 3;
  stepPattern: number[];
  startWeekdayFa: string;
  seasonGroup: "non_summer" | "summer";
}

const SCHEDULE_PATTERNS: Record<SchedulePatternKey, PatternOption> = {
  sat_wed: {
    key: "sat_wed",
    label: "شنبه / چهارشنبه (۲×/هفته)",
    sessionsPerWeek: 2,
    stepPattern: [4, 3],
    startWeekdayFa: "شنبه",
    seasonGroup: "non_summer",
  },
  sun_thu: {
    key: "sun_thu",
    label: "یکشنبه / پنج‌شنبه (۲×/هفته)",
    sessionsPerWeek: 2,
    stepPattern: [4, 3],
    startWeekdayFa: "یکشنبه",
    seasonGroup: "non_summer",
  },
  mon_thu: {
    key: "mon_thu",
    label: "دوشنبه / پنج‌شنبه (۲×/هفته)",
    sessionsPerWeek: 2,
    stepPattern: [3, 4],
    startWeekdayFa: "دوشنبه",
    seasonGroup: "non_summer",
  },
  even_days: {
    key: "even_days",
    label: "روزهای زوج: ش/د/چ (۳×/هفته)",
    sessionsPerWeek: 3,
    stepPattern: [2, 2, 3],
    startWeekdayFa: "شنبه",
    seasonGroup: "summer",
  },
  odd_days: {
    key: "odd_days",
    label: "روزهای فرد: ی/س/پ (۳×/هفته)",
    sessionsPerWeek: 3,
    stepPattern: [2, 2, 3],
    startWeekdayFa: "یکشنبه",
    seasonGroup: "summer",
  },
};

const TERM_LABELS: Record<TermSeason, string> = {
  spring: "بهار",
  summer: "تابستان",
  autumn: "پاییز",
  winter: "زمستان",
};

const WEEKDAY_FA_BY_UTC_DAY: Record<number, string> = {
  0: "یکشنبه",
  1: "دوشنبه",
  2: "سه‌شنبه",
  3: "چهارشنبه",
  4: "پنج‌شنبه",
  5: "جمعه",
  6: "شنبه",
};

const EXPECTED_START_UTC_DAY: Record<SchedulePatternKey, number[]> = {
  sat_wed: [6], // شنبه
  sun_thu: [0], // یکشنبه
  mon_thu: [1], // دوشنبه
  even_days: [6, 1, 3], // شنبه، دوشنبه، چهارشنبه
  odd_days: [0, 2, 4], // یکشنبه، سه‌شنبه، پنج‌شنبه
};

const JALALI_MONTH_LENGTHS = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29];

function isJalaliLeap(jy: number): boolean {
  const breaks = [
    -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097,
    2192, 2262, 2324, 2394, 2456, 3178,
  ];
  let jp = breaks[0];
  let jump = 0;
  for (let i = 1; i < breaks.length; i++) {
    const jm = breaks[i];
    jump = jm - jp;
    if (jy < jm) break;
    jp = jm;
  }
  const n = jy - jp;
  if (n < jump) {
    let adj = n;
    if (jump - adj < 6) adj = adj - jump + Math.floor((jump + 4) / 33) * 33;
    let leap = (((adj + 1) % 33) - 1) % 4;
    if (leap === -1) leap = 4;
    return leap === 0;
  }
  return false;
}

function gregorianToJalali(gy: number, gm: number, gd: number) {
  const gDaysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    gDaysInMonth.slice(0, gm - 1).reduce((a, b) => a + b, 0);
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let jm = 0;
  let jd = 0;
  if (days < 186) {
    jm = 1 + Math.floor(days / 31);
    jd = 1 + (days % 31);
  } else {
    jm = 7 + Math.floor((days - 186) / 30);
    jd = 1 + ((days - 186) % 30);
  }
  return { jy, jm, jd };
}

function jalaliToGregorian(jy: number, jm: number, jd: number): Date {
  const jyAdj = jy + 1595;
  let days =
    -355668 +
    365 * jyAdj +
    Math.floor(jyAdj / 33) * 8 +
    Math.floor(((jyAdj % 33) + 3) / 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    days--;
    gy += 100 * Math.floor(days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const gd = days + 1;
  const salA = [
    0,
    31,
    (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  let gm = 0;
  let rem = gd;
  for (gm = 1; gm <= 12 && rem > salA[gm]; gm++) {
    rem -= salA[gm];
  }
  return new Date(Date.UTC(gy, gm - 1, rem));
}

function normalizeDigits(input: string): string {
  const persian = "۰۱۲۳۴۵۶۷۸۹";
  const arabic = "٠١٢٣٤٥٦٧٨٩";
  return input
    .replace(/[۰-۹]/g, (d) => String(persian.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arabic.indexOf(d)))
    .trim();
}

function parseJalaliDate(
  value: string
): { jy: number; jm: number; jd: number } | null {
  const clean = normalizeDigits(value).replace(/-/g, "/");
  const parts = clean.split("/").map((p) => Number(p));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [jy, jm, jd] = parts;
  if (jy < 1300 || jy > 1500 || jm < 1 || jm > 12) return null;
  const maxDay =
    jm === 12 && !isJalaliLeap(jy) ? 29 : JALALI_MONTH_LENGTHS[jm - 1];
  if (jd < 1 || jd > maxDay) return null;
  return { jy, jm, jd };
}

function formatJalali(jy: number, jm: number, jd: number): string {
  return `${jy}/${String(jm).padStart(2, "0")}/${String(jd).padStart(2, "0")}`;
}

function getTodayJalali(): string {
  const now = new Date();
  const { jy, jm, jd } = gregorianToJalali(
    now.getFullYear(),
    now.getMonth() + 1,
    now.getDate()
  );
  return formatJalali(jy, jm, jd);
}

export default function AdminSessionScheduleManager({
  classCodes = ["541", "542"],
  defaultClassCode,
  defaultTerm = "winter",
  defaultTotalSessions = 24,
}: AdminSessionScheduleManagerProps) {
  const availableClasses = useMemo(() => {
    const base = classCodes.length > 0 ? classCodes : ["541", "542"];
    return Array.from(
      new Set(base.map((c) => String(c).trim()).filter(Boolean))
    );
  }, [classCodes]);

  const [selectedClass, setSelectedClass] = useState<string>(
    defaultClassCode || availableClasses[0] || "541"
  );
  const [term, setTerm] = useState<TermSeason>(defaultTerm);
  const [patternKey, setPatternKey] = useState<SchedulePatternKey>(
    defaultTerm === "summer" ? "even_days" : "sat_wed"
  );
  const [totalSessions, setTotalSessions] = useState<number>(defaultTotalSessions);
  const [startDateJalali, setStartDateJalali] = useState<string>(getTodayJalali);

  const activePattern = SCHEDULE_PATTERNS[patternKey];

  const [rows, setRows] = useState<ScheduleRow[]>(() =>
    Array.from({ length: defaultTotalSessions }, (_, i) => ({
      session_number: i + 1,
      session_date_jalali: "",
      topic_hint: "",
    }))
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (
      availableClasses.length > 0 &&
      !availableClasses.includes(selectedClass)
    ) {
      setSelectedClass(availableClasses[0]);
    }
  }, [availableClasses, selectedClass]);

  const fetchSchedule = useCallback(async (classCode: string, count: number) => {
    setLoading(true);
    setFeedback(null);

    const emptyRows: ScheduleRow[] = Array.from({ length: count }, (_, i) => ({
      session_number: i + 1,
      session_date_jalali: "",
      topic_hint: "",
    }));

    try {
      const { data, error } = await supabase
        .from("class_session_schedules")
        .select("session_number, session_date_jalali, topic_hint")
        .eq("class_code", classCode)
        .order("session_number", { ascending: true });

      if (error) throw error;

      const byNumber = new Map<
        number,
        { session_date_jalali: string; topic_hint: string }
      >();
      for (const item of data || []) {
        byNumber.set(Number(item.session_number), {
          session_date_jalali: item.session_date_jalali || "",
          topic_hint: item.topic_hint || "",
        });
      }

      setRows(
        emptyRows.map((r) => ({
          ...r,
          session_date_jalali:
            byNumber.get(r.session_number)?.session_date_jalali ?? "",
          topic_hint: byNumber.get(r.session_number)?.topic_hint ?? "",
        }))
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "خطا در دریافت تقویم کلاس";
      setRows(emptyRows);
      setFeedback({ type: "error", text: message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedClass) {
      void fetchSchedule(selectedClass, totalSessions);
    }
  }, [selectedClass, totalSessions, fetchSchedule]);

  const handleTermChange = (nextTerm: TermSeason) => {
    setTerm(nextTerm);
    setPatternKey(nextTerm === "summer" ? "even_days" : "sat_wed");
    setFeedback(null);
  };

  const handleAutoFill = () => {
    const parsed = parseJalaliDate(startDateJalali);
    if (!parsed) {
      setFeedback({
        type: "error",
        text: "تاریخ شروع نامعتبر است. فرمت صحیح را مثل 1405/10/01 وارد کنید.",
      });
      return;
    }

    const baseGregorian = jalaliToGregorian(parsed.jy, parsed.jm, parsed.jd);
    const startUtcDay = baseGregorian.getUTCDay();
    const allowedStartDays = EXPECTED_START_UTC_DAY[patternKey];

    if (!allowedStartDays.includes(startUtcDay)) {
      const actualWeekday = WEEKDAY_FA_BY_UTC_DAY[startUtcDay] ?? "نامشخص";
      setFeedback({
        type: "error",
        text: `تاریخ شروع (${formatJalali(parsed.jy, parsed.jm, parsed.jd)}) مصادف با «${actualWeekday}» است و با الگوی «${activePattern.label}» هم‌خوانی ندارد. تاریخ شروع را روی «${activePattern.startWeekdayFa}» تنظیم کنید.`,
      });
      return;
    }

    const pattern = activePattern.stepPattern;
    const offsets: number[] = [0];

    for (let i = 1; i < totalSessions; i++) {
      const step = pattern[(i - 1) % pattern.length];
      offsets.push(offsets[i - 1] + step);
    }

    setRows((prevRows) =>
      Array.from({ length: totalSessions }, (_, idx) => {
        const nextDate = new Date(baseGregorian.getTime());
        nextDate.setUTCDate(baseGregorian.getUTCDate() + offsets[idx]);

        const j = gregorianToJalali(
          nextDate.getUTCFullYear(),
          nextDate.getUTCMonth() + 1,
          nextDate.getUTCDate()
        );

        return {
          session_number: idx + 1,
          session_date_jalali: formatJalali(j.jy, j.jm, j.jd),
          topic_hint: prevRows[idx]?.topic_hint ?? "",
        };
      })
    );

    setFeedback({
      type: "success",
      text: `تقویم ${totalSessions} جلسه برای کلاس ${selectedClass} با الگوی «${activePattern.label}» ساخته شد. برای ثبت نهایی «ذخیره تقویم» را بزنید.`,
    });
  };

  const handleRowChange = (
    sessionNumber: number,
    field: "session_date_jalali" | "topic_hint",
    value: string
  ) => {
    setRows((prev) =>
      prev.map((r) =>
        r.session_number === sessionNumber ? { ...r, [field]: value } : r
      )
    );
  };

  const handleSave = async () => {
    if (!selectedClass.trim()) {
      setFeedback({ type: "error", text: "کد کلاس انتخاب نشده است." });
      return;
    }

    const normalizedItems = rows
      .map((r) => ({
        class_code: selectedClass.trim(),
        session_number: Number(r.session_number),
        session_date_jalali: normalizeDigits(r.session_date_jalali),
        topic_hint: r.topic_hint.trim() || null,
      }))
      .filter(
        (item) =>
          Number.isInteger(item.session_number) &&
          item.session_number >= 1 &&
          item.session_number <= 60 &&
          item.session_date_jalali.length > 0
      );

    if (normalizedItems.length === 0) {
      setFeedback({
        type: "error",
        text: "حداقل برای یک جلسه تاریخ شمسی وارد کنید.",
      });
      return;
    }

    let actorProfileId = "e64ccfe5-5145-4ba1-a441-888760198e84";
    try {
      const rawUser = localStorage.getItem("kasra_user");
      if (rawUser) {
        const parsed = JSON.parse(rawUser);
        if (parsed?.id && typeof parsed.id === "string") {
          actorProfileId = parsed.id;
        }
      }
    } catch {
      // در صورت نامعتبر بودن JSON در localStorage از شناسه مدیر پیش‌فرض استفاده می‌شود
    }

    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/session-schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          items: normalizedItems,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          data?.error || `خطا در ذخیره‌سازی تقویم (کد ${res.status})`
        );
      }

      const savedCount = Number(data?.savedCount ?? normalizedItems.length);
      setFeedback({
        type: "success",
        text: `تقویم ${savedCount} جلسه (${TERM_LABELS[term]} — ${activePattern.label}) برای کلاس ${selectedClass} ذخیره شد.`,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "خطا در ذخیره‌سازی تقویم";
      setFeedback({ type: "error", text: message });
    } finally {
      setSaving(false);
    }
  };

  const estimatedWeeks = Math.ceil(
    totalSessions / activePattern.sessionsPerWeek
  );

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-white p-4 sm:p-5 shadow-sm border border-slate-200 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-rose-950 p-2 text-amber-300">
            <CalendarDays className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900">
              تقویم رسمی جلسات ترم (۱ تا {totalSessions})
            </h3>
            <p className="text-[11px] text-slate-500">
              {activePattern.sessionsPerWeek} جلسه در هفته • حدود{" "}
              {estimatedWeeks} هفته • بدون تداخل بین کلاس‌ها
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {availableClasses.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setSelectedClass(code)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                selectedClass === code
                  ? "bg-slate-900 text-amber-300"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              کلاس {code}
            </button>
          ))}
        </div>
      </div>

      {/* انتخاب ترم آموزشی */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(Object.keys(TERM_LABELS) as TermSeason[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => handleTermChange(key)}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
              term === key
                ? "bg-rose-800 text-white border-rose-800"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
            }`}
          >
            {TERM_LABELS[key]}{" "}
            {key === "summer" ? "(۳×/هفته)" : "(۲×/هفته)"}
          </button>
        ))}
      </div>

      {/* انتخاب الگوی روزهای هفته */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(Object.keys(SCHEDULE_PATTERNS) as SchedulePatternKey[])
          .filter((key) =>
            term === "summer"
              ? SCHEDULE_PATTERNS[key].seasonGroup === "summer"
              : SCHEDULE_PATTERNS[key].seasonGroup === "non_summer"
          )
          .map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPatternKey(key)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
                patternKey === key
                  ? "bg-slate-900 text-amber-300 border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {SCHEDULE_PATTERNS[key].label}
            </button>
          ))}
      </div>

      {/* ابزار پر کردن خودکار */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 p-3 border border-slate-200 items-end">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            تاریخ شروع جلسه ۱ (شمسی)
          </label>
          <input
            type="text"
            dir="ltr"
            value={startDateJalali}
            onChange={(e) => setStartDateJalali(e.target.value)}
            placeholder="1405/10/01"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-center text-slate-900"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            تعداد کل جلسات ترم
          </label>
          <input
            type="number"
            min={1}
            max={60}
            value={totalSessions}
            onChange={(e) =>
              setTotalSessions(
                Math.max(1, Math.min(60, Number(e.target.value) || 24))
              )
            }
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-center text-slate-900"
          />
        </div>

        <button
          type="button"
          onClick={handleAutoFill}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 px-3 py-2 text-xs font-black transition"
        >
          <Sparkles className="h-4 w-4" />
          پر کردن خودکار ({activePattern.sessionsPerWeek}×/هفته)
        </button>

        <button
          type="button"
          disabled={saving || loading}
          onClick={handleSave}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-800 hover:bg-rose-900 disabled:opacity-60 text-white px-3 py-2 text-xs font-black transition"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          ذخیره تقویم کلاس {selectedClass}
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold border ${
            feedback.type === "success"
              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
              : "bg-rose-50 text-rose-800 border-rose-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-10 text-xs text-slate-500 gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          در حال بارگذاری تقویم کلاس {selectedClass}...
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[480px] overflow-y-auto pr-1">
          {rows.map((row) => (
            <div
              key={`${selectedClass}-${row.session_number}`}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-lg bg-slate-900 px-2 py-0.5 text-[11px] font-black text-amber-300">
                  جلسه {row.session_number}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  value={row.session_date_jalali}
                  onChange={(e) =>
                    handleRowChange(
                      row.session_number,
                      "session_date_jalali",
                      e.target.value
                    )
                  }
                  placeholder="1405/10/01"
                  className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-center text-slate-900"
                />
              </div>
              <input
                type="text"
                value={row.topic_hint}
                onChange={(e) =>
                  handleRowChange(
                    row.session_number,
                    "topic_hint",
                    e.target.value
                  )
                }
                placeholder="عنوان/موضوع پیشنهادی جلسه (اختیاری)"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700"
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
