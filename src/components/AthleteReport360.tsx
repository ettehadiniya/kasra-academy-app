"use client";

import React, { useEffect, useState } from "react";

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
  // اگر تاریخ از قبل شمسی باشد (مثلاً 1405/10/01) همان را برگردان
  if (/^1[34]\d{2}[\/\-]\d{1,2}[\/\-]\d{1,2}/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new Date(trimmed);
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
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-500">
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

  // محاسبه خلاصه حضورغیاب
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

  // محاسبه میانگین نمره فنی (در صورت عددی بودن)
  const numericScores = data.assessments
    .map((x) => Number(x.score ?? x.mastery_score ?? x.rating ?? x.grade))
    .filter((n) => !Number.isNaN(n) && n > 0);
  const avgScore =
    numericScores.length > 0
      ? (
          numericScores.reduce((a, b) => a + b, 0) / numericScores.length
        ).toFixed(1)
      : "—";

  const examsList = Array.isArray(data.exams) ? data.exams : [];

  const displayName =
    athleteName ||
    data.profile?.full_name ||
    data.profile?.username ||
    "ورزشکار";

  return (
    <div
      dir="rtl"
      className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:border-0 print:shadow-none"
    >
      {/* هدر گزارش */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <span className="inline-block rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800">
            آکادمی بسکتبال کسری
          </span>
          <h2 className="mt-2 text-xl font-extrabold text-slate-900">
            گزارش جامع ۳۶۰ درجه — {displayName}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            تاریخ تهیه گزارش: {formatDate(new Date().toISOString())}
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-xl bg-[#0f172a] px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 print:hidden"
        >
          چاپ / ذخیره PDF
        </button>
      </div>

      {/* کارت‌های خلاصه شاخص‌ها (KPI) */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs text-slate-500">درصد حضور</div>
          <div className="mt-1 text-2xl font-extrabold text-[#0f172a]">
            {attendanceRate}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {presentCount} حاضر{lateCount > 0 ? ` / ${lateCount} تأخیر` : ""} /{" "}
            {absentCount} غایب
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs text-slate-500">میانگین ارزیابی فنی</div>
          <div className="mt-1 text-2xl font-extrabold text-rose-700">
            {avgScore}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            از {data.assessments.length} ارزیابی ثبت‌شده
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs text-slate-500">رکوردهای جسمانی</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-700">
            {data.fitness.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">آزمون ثبت‌شده</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="text-xs text-slate-500">بازخوردهای رفتاری</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-700">
            {data.behaviors.length}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">تگ و یادداشت مربی</div>
        </div>
      </div>

      {/* بخش ۱: حضور و غیاب */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-[#0f172a]">
          ۱. سوابق حضور و غیاب (۱۰ جلسه اخیر)
        </h3>
        {data.attendance.length === 0 ? (
          <p className="text-sm text-slate-400">
            هنوز سابقه حضورغیابی ثبت نشده است.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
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
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${badgeClass}`}
                >
                  جلسه {item.session_number ?? "—"} ({dateLabel}):{" "}
                  <strong>{meta.label}</strong>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* بخش ۲: ارزیابی فنی */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-[#0f172a]">
          ۲. ارزیابی‌های فنی و سرفصل‌ها
        </h3>
        {data.assessments.length === 0 ? (
          <p className="text-sm text-slate-400">هنوز ارزیابی فنی ثبت نشده است.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="p-3">مهارت / مرحله</th>
                  <th className="p-3">نمره / سطح</th>
                  <th className="p-3">یادداشت مربی</th>
                  <th className="p-3">تاریخ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.assessments.slice(0, 12).map((row, idx) => (
                  <tr key={row.id || idx}>
                    <td className="p-3 font-medium text-slate-800">
                      {row.skill_title ||
                        row.stage ||
                        row.curriculum_item_id ||
                        "سرفصل فنی"}
                    </td>
                    <td className="p-3 font-bold text-rose-700">
                      {row.score ??
                        row.mastery_score ??
                        row.rating ??
                        row.level ??
                        "—"}
                    </td>
                    <td className="p-3 text-slate-600">
                      {row.note || row.notes || "—"}
                    </td>
                    <td className="p-3 text-xs text-slate-500">
                      {formatDate(
                        row.eval_date || row.assessed_at || row.created_at
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* بخش ۳: رکوردهای جسمانی */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-[#0f172a]">
          ۳. رکوردهای آمادگی جسمانی
        </h3>
        {data.fitness.length === 0 ? (
          <p className="text-sm text-slate-400">
            هنوز رکورد جسمانی ثبت نشده است.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {data.fitness.slice(0, 8).map((f, idx) => (
              <div
                key={f.id || idx}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-800">
                    {f.test_name || f.test_title || "آزمون جسمانی"}
                  </div>
                  <div className="text-xs text-slate-500">
                    {formatDate(f.test_date || f.recorded_at || f.created_at)}
                  </div>
                </div>
                <div className="rounded-lg bg-emerald-50 px-3 py-1 text-sm font-bold text-emerald-800">
                  {f.result_value ?? f.value ?? f.score ?? "—"} {f.unit || ""}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* بخش ۴: رفتار و انضباط */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-[#0f172a]">
          ۴. بازخوردهای رفتاری و انضباطی
        </h3>
        {data.behaviors.length === 0 ? (
          <p className="text-sm text-slate-400">
            هنوز بازخورد رفتاری ثبت نشده است.
          </p>
        ) : (
          <div className="space-y-2">
            {data.behaviors.slice(0, 8).map((b, idx) => (
              <div
                key={b.id || idx}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-sm"
              >
                <div className="font-medium text-slate-800">
                  {b.tag || b.behavior_tag || b.title || "بازخورد رفتاری"}
                  {b.note ? ` — ${b.note}` : ""}
                </div>
                <span className="text-xs text-slate-500">
                  {formatDate(b.log_date || b.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* بخش ۵: نتایج آزمون‌های میان‌ترم و پایان‌ترم */}
      <section className="space-y-2">
        <h3 className="text-base font-bold text-[#0f172a]">
          ۵. نتایج آزمون‌های میان‌ترم و پایان‌ترم
        </h3>
        {examsList.length === 0 ? (
          <p className="text-sm text-slate-400">
            هنوز نمرهٔ آزمونی ثبت نشده است.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="p-3">مهارت آزمون</th>
                  <th className="p-3">نوع آزمون</th>
                  <th className="p-3">نمره</th>
                  <th className="p-3">یادداشت مربی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {examsList.map((ex, idx) => (
                  <tr key={ex.id || idx}>
                    <td className="p-3 font-medium text-slate-800">
                      {ex.skill_title}
                      <span className="mr-1.5 text-[11px] text-slate-400">
                        (سطح {ex.level_number})
                      </span>
                    </td>
                    <td className="p-3 text-xs font-bold text-slate-600">
                      {ex.exam_type === "final" ? "پایان‌ترم" : "میان‌ترم"}
                    </td>
                    <td className="p-3 font-bold text-rose-700">
                      {ex.score} از {ex.max_score}
                    </td>
                    <td className="p-3 text-slate-600">{ex.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
