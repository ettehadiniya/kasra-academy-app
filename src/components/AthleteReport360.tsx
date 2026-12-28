"use client";

import React, { useEffect, useState } from "react";
import {
  Printer,
  CalendarCheck2,
  Award,
  Activity,
  MessageSquareHeart,
  GraduationCap,
} from "lucide-react";

interface AthleteReport360Props {
  athleteId: string;
  athleteName?: string;
}

interface ExamReportRow {
  id: string;
  exam_item_id: string;
  skill_title: string;
  level_number: number;
  exam_type: "midterm" | "final" | string;
  score: number;
  max_score: number;
  notes?: string | null;
  updated_at?: string | null;
}

interface ReportData {
  profile: { id: string; full_name?: string; username?: string } | null;
  attendance: any[];
  assessments: any[];
  fitness: any[];
  behaviors: any[];
  exams?: ExamReportRow[];
}

function getActorProfileId(): string {
  if (typeof window === "undefined") return "";
  try {
    const raw = localStorage.getItem("kasra_user");
    const parsed = raw ? JSON.parse(raw) : null;
    return typeof parsed?.id === "string" ? parsed.id.trim() : "";
  } catch {
    return "";
  }
}

function formatDate(d?: string | null): string {
  if (!d) return "—";
  const trimmed = String(d).trim();
  if (!trimmed) return "—";
  if (/^1[34]\d{2}[\/\-]\d{1,2}[\/\-]\d{1,2}/.test(trimmed)) {
    return trimmed;
  }
  try {
    const normalized =
      trimmed.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
        ? `${trimmed}T12:00:00Z`
        : trimmed;
    const parsed = new Date(normalized);
    if (Number.isNaN(parsed.getTime())) return trimmed;
    return parsed.toLocaleDateString("fa-IR");
  } catch {
    return trimmed;
  }
}

function getAttendanceStatusMeta(statusRaw?: string | null): {
  label: string;
  type: "present" | "late" | "absent";
} {
  const s = String(statusRaw || "").trim().toLowerCase();
  if (["present", "حاضر", "on_time"].includes(s)) {
    return { label: "حاضر", type: "present" };
  }
  if (["late", "تأخیر", "تاخیر"].includes(s)) {
    return { label: "تأخیر", type: "late" };
  }
  return { label: "غایب", type: "absent" };
}

export default function AthleteReport360({
  athleteId,
  athleteName,
}: AthleteReport360Props) {
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!athleteId) return;
    let active = true;

    async function fetchReport() {
      setLoading(true);
      setError(null);
      try {
        const actorId = getActorProfileId();
        if (!actorId) {
          throw new Error(
            "اطلاعات ورود یافت نشد. لطفاً مجدداً وارد حساب خود شوید."
          );
        }

        const qs = new URLSearchParams({
          athleteId,
          actorProfileId: actorId,
        });

        const res = await fetch(`/api/reports/athlete-360?${qs.toString()}`, {
          cache: "no-store",
          headers: {
            "x-actor-id": actorId,
          },
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json?.error || "خطا در بارگذاری گزارش");
        }
        if (active) setData(json);
      } catch (e: unknown) {
        if (active) {
          setError(e instanceof Error ? e.message : "خطای ارتباط با سرور");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void fetchReport();
    return () => {
      active = false;
    };
  }, [athleteId]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs font-bold text-slate-500">
        در حال آماده‌سازی گزارش جامع ۳۶۰ درجه...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-rose-700 font-bold text-sm">
        {error || "اطلاعاتی برای نمایش یافت نشد."}
      </div>
    );
  }

  const totalSessions = data.attendance.length;
  const presentCount = data.attendance.filter(
    (a) => getAttendanceStatusMeta(a.status).type === "present"
  ).length;
  const lateCount = data.attendance.filter(
    (a) => getAttendanceStatusMeta(a.status).type === "late"
  ).length;
  const absentCount = data.attendance.filter(
    (a) => getAttendanceStatusMeta(a.status).type === "absent"
  ).length;
  const attendanceRate =
    totalSessions > 0
      ? Math.round(((presentCount + lateCount) / totalSessions) * 100)
      : 0;

  const numericScores = data.assessments
    .map((x) => Number(x.score ?? x.mastery_score ?? x.rating ?? x.grade))
    .filter((n) => !Number.isNaN(n) && n > 0);
  const avgScore =
    numericScores.length > 0
      ? Number(
          (
            numericScores.reduce((a, b) => a + b, 0) / numericScores.length
          ).toFixed(1)
        )
      : null;

  const examsList = Array.isArray(data.exams) ? data.exams : [];

  const displayName =
    athleteName ||
    data.profile?.full_name ||
    data.profile?.username ||
    "ورزشکار";

  const emptySections: string[] = [];
  if (data.assessments.length === 0) emptySections.push("ارزیابی‌های فنی");
  if (data.fitness.length === 0) emptySections.push("رکوردهای آمادگی جسمانی");
  if (data.behaviors.length === 0) emptySections.push("بازخوردهای رفتاری");
  if (examsList.length === 0) emptySections.push("آزمون‌های میان‌ترم و پایان‌ترم");

  return (
    <div
      dir="rtl"
      className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm print:border-0 print:shadow-none"
    >
      {/* هدر گزارش */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <span className="inline-block rounded-full bg-rose-100 px-3 py-0.5 text-[11px] font-bold text-rose-800">
            آکادمی بسکتبال کسری
          </span>
          <h2 className="mt-1.5 text-lg sm:text-xl font-extrabold text-slate-900">
            گزارش جامع ۳۶۰ درجه — {displayName}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            تاریخ تهیه گزارش: {formatDate(new Date().toISOString())}
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs sm:text-sm font-bold text-white transition hover:bg-slate-800 print:hidden"
        >
          <Printer className="h-4 w-4" />
          <span>چاپ / ذخیره PDF</span>
        </button>
      </div>

      {/* کارت‌های خلاصه شاخص‌ها همراه با نوار پیشرفت گرافیکی */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
          <div className="text-[11px] font-bold text-slate-500">درصد حضور</div>
          <div className="text-2xl font-black text-slate-900">
            {attendanceRate.toLocaleString("fa-IR")}٪
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${attendanceRate}%` }}
            />
          </div>
          <div className="text-[10px] text-slate-500">
            {presentCount.toLocaleString("fa-IR")} حاضر
            {lateCount > 0 ? ` / ${lateCount.toLocaleString("fa-IR")} تأخیر` : ""} /{" "}
            {absentCount.toLocaleString("fa-IR")} غایب
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
          <div className="text-[11px] font-bold text-slate-500">
            میانگین ارزیابی فنی
          </div>
          <div className="text-2xl font-black text-rose-700">
            {avgScore !== null ? avgScore.toLocaleString("fa-IR") : "—"}
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-rose-600"
              style={{
                width:
                  avgScore !== null
                    ? `${Math.min(100, Math.round((avgScore / (avgScore <= 5 ? 5 : 100)) * 100))}%`
                    : "0%",
              }}
            />
          </div>
          <div className="text-[10px] text-slate-500">
            از {data.assessments.length.toLocaleString("fa-IR")} ارزیابی ثبت‌شده
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
          <div className="text-[11px] font-bold text-slate-500">
            رکوردهای جسمانی
          </div>
          <div className="text-2xl font-black text-emerald-700">
            {data.fitness.length.toLocaleString("fa-IR")}
          </div>
          <div className="text-[10px] text-slate-500">آزمون ثبت‌شده</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
          <div className="text-[11px] font-bold text-slate-500">
            بازخوردهای رفتاری
          </div>
          <div className="text-2xl font-black text-amber-700">
            {data.behaviors.length.toLocaleString("fa-IR")}
          </div>
          <div className="text-[10px] text-slate-500">تگ و یادداشت مربی</div>
        </div>
      </div>

      {/* بخش ۱: نوار گرافیکی حضور و غیاب اخیر */}
      {data.attendance.length > 0 && (
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900">
            <CalendarCheck2 className="h-4 w-4 text-emerald-600" />
            <span>سوابق حضور و غیاب (۱۰ جلسه اخیر)</span>
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {data.attendance.slice(0, 10).map((item, idx) => {
              const meta = getAttendanceStatusMeta(item.status);
              const dateLabel =
                item.session_date_jalali ||
                formatDate(item.session_date || item.created_at);
              const badgeClass =
                meta.type === "present"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : meta.type === "late"
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-rose-200 bg-rose-50 text-rose-800";

              return (
                <div
                  key={item.id || idx}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${badgeClass}`}
                >
                  جلسه {item.session_number ?? "—"} ({dateLabel}):{" "}
                  <strong>{meta.label}</strong>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* بخش ۲: ارزیابی فنی با نمایش نموداری امتیاز */}
      {data.assessments.length > 0 && (
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900">
            <Award className="h-4 w-4 text-rose-700" />
            <span>ارزیابی‌های فنی و سرفصل‌ها</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {data.assessments.slice(0, 12).map((row, idx) => {
              const rawVal =
                row.score ?? row.mastery_score ?? row.rating ?? row.level;
              const numVal = Number(rawVal);
              const hasNum =
                rawVal !== null &&
                rawVal !== undefined &&
                rawVal !== "" &&
                Number.isFinite(numVal) &&
                numVal > 0;
              const pct = hasNum
                ? Math.min(
                    100,
                    Math.round((numVal / (numVal <= 5 ? 5 : 100)) * 100)
                  )
                : 0;

              return (
                <div
                  key={row.id || idx}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-black text-slate-900">
                      {row.skill_title ||
                        row.stage ||
                        row.curriculum_item_id ||
                        "سرفصل فنی"}
                    </span>
                    <span className="font-black text-rose-700 shrink-0">
                      {rawVal ?? "ثبت‌شده"}
                    </span>
                  </div>
                  {hasNum && (
                    <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-rose-700"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="truncate">
                      {row.note || row.notes || "بدون یادداشت اضافه"}
                    </span>
                    <span className="shrink-0">
                      {formatDate(
                        row.eval_date || row.assessed_at || row.created_at
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* بخش ۳: رکوردهای جسمانی */}
      {data.fitness.length > 0 && (
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900">
            <Activity className="h-4 w-4 text-emerald-700" />
            <span>رکوردهای آمادگی جسمانی</span>
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {data.fitness.slice(0, 8).map((f, idx) => (
              <div
                key={f.id || idx}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3"
              >
                <div>
                  <div className="text-xs sm:text-sm font-bold text-slate-800">
                    {f.test_name || f.test_title || "آزمون جسمانی"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {formatDate(f.test_date || f.recorded_at || f.created_at)}
                  </div>
                </div>
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs sm:text-sm font-black text-emerald-800">
                  {f.result_value ?? f.value ?? f.score ?? "—"} {f.unit || ""}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* بخش ۴: رفتار و انضباط */}
      {data.behaviors.length > 0 && (
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900">
            <MessageSquareHeart className="h-4 w-4 text-amber-600" />
            <span>بازخوردهای رفتاری و انضباطی</span>
          </h3>
          <div className="space-y-2">
            {data.behaviors.slice(0, 8).map((b, idx) => (
              <div
                key={b.id || idx}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs sm:text-sm"
              >
                <div className="font-bold text-slate-800">
                  {b.tag || b.behavior_tag || b.title || "بازخورد رفتاری"}
                  {b.note ? ` — ${b.note}` : ""}
                </div>
                <span className="text-[11px] text-slate-500">
                  {formatDate(b.log_date || b.created_at)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* بخش ۵: نتایج آزمون‌های میان‌ترم و پایان‌ترم با نوار درصد */}
      {examsList.length > 0 && (
        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900">
            <GraduationCap className="h-4 w-4 text-indigo-700" />
            <span>نتایج آزمون‌های میان‌ترم و پایان‌ترم</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {examsList.map((ex, idx) => {
              const max = Number(ex.max_score || 0);
              const pct =
                max > 0
                  ? Math.min(100, Math.round((Number(ex.score || 0) / max) * 100))
                  : 0;
              return (
                <div
                  key={ex.id || idx}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-black text-slate-900">
                      {ex.skill_title}
                      <span className="mr-1.5 text-[10px] font-bold text-slate-400">
                        (سطح {ex.level_number} •{" "}
                        {ex.exam_type === "final" ? "پایان‌ترم" : "میان‌ترم"})
                      </span>
                    </span>
                    <span className="font-black text-rose-700 shrink-0">
                      {ex.score} از {ex.max_score}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {ex.notes && (
                    <p className="text-[11px] text-slate-600">{ex.notes}</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* خلاصه فشرده بخش‌های بدون رکورد (به‌جای تیترهای خالی متعدد) */}
      {emptySections.length > 0 && (
        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 px-3.5 py-2.5 text-[11px] text-slate-500">
          بخش‌هایی که تا این تاریخ رکوردی برای آن‌ها ثبت نشده است:{" "}
          <strong className="text-slate-700">{emptySections.join(" • ")}</strong>
        </div>
      )}
    </div>
  );
}
