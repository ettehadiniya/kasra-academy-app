"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Activity,
  Archive,
  ChevronDown,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  UserCheck,
  Video,
} from "lucide-react";

interface AthleteMotionReportsViewProps {
  athleteId: string;
  viewerRole?: "parent" | "athlete";
  title?: string;
  defaultCollapsed?: boolean;
}

interface MotionReportRow {
  id: string;
  analysis_type: string;
  title: string;
  video_url: string | null;
  snapshot_url: string | null;
  metrics: Record<string, number> | null;
  overall_score: number | null;
  parent_report: string | null;
  coach_report: string | null;
  status: "draft" | "sent" | "archived";
  record_date_jalali: string | null;
  sent_at: string | null;
  archived_at: string | null;
  created_at: string;
}

const SKILL_LABELS: Record<string, string> = {
  jump_shot: "مکانیک شوت",
  landing: "فرود و پیشگیری از آسیب",
  defensive_stance: "گارد دفاعی",
};

export default function AthleteMotionReportsView({
  athleteId,
  viewerRole = "parent",
  title = "گزارش‌های آنالیز حرکتی و بیومکانیک",
  defaultCollapsed = true,
}: AthleteMotionReportsViewProps) {
  const [open, setOpen] = useState(!defaultCollapsed);
  const [showArchive, setShowArchive] = useState(false);
  const [reports, setReports] = useState<MotionReportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadedOnce, setLoadedOnce] = useState(false);

  const loadReports = useCallback(async () => {
    if (!athleteId) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("athlete_motion_analyses")
        .select(
          "id, analysis_type, title, video_url, snapshot_url, metrics, overall_score, parent_report, coach_report, status, record_date_jalali, sent_at, archived_at, created_at"
        )
        .eq("athlete_id", athleteId)
        .in("status", ["sent", "archived"])
        .order("created_at", { ascending: false })
        .limit(40);

      if (!error && data) {
        setReports(data as MotionReportRow[]);
      }
    } finally {
      setLoading(false);
      setLoadedOnce(true);
    }
  }, [athleteId]);

  useEffect(() => {
    if (open && !loadedOnce) {
      void loadReports();
    }
  }, [open, loadedOnce, loadReports]);

  const activeReports = reports.filter((r) => r.status === "sent");
  const archivedReports = reports.filter((r) => r.status === "archived");

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden print:hidden"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-rose-950/10 text-rose-900 flex items-center justify-center shrink-0">
            <Activity className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-slate-900 truncate">
              {title}
            </h3>
            <p className="text-[11px] text-slate-500 truncate">
              تحلیل زوایا، فریم‌های علامت‌گذاری‌شده و بازخورد مربی
              {loadedOnce && activeReports.length > 0
                ? ` (${activeReports.length.toLocaleString("fa-IR")} گزارش فعال)`
                : ""}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 text-slate-500 transition-transform shrink-0 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="border-t border-slate-100 p-3 sm:p-4 bg-slate-50/60 space-y-3 text-xs">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-slate-500 font-bold">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>در حال دریافت گزارش‌های آنالیز حرکتی...</span>
            </div>
          ) : activeReports.length === 0 && archivedReports.length === 0 ? (
            <div className="rounded-xl bg-white border border-dashed border-slate-300 p-5 text-center text-slate-500 font-bold">
              هنوز گزارش آنالیز حرکتی برای شما ارسال نشده است.
            </div>
          ) : (
            <>
              {/* گزارش‌های ارسال‌شده فعال */}
              {activeReports.length > 0 && (
                <div className="space-y-3">
                  {activeReports.map((r) => (
                    <ReportCard
                      key={r.id}
                      report={r}
                      viewerRole={viewerRole}
                    />
                  ))}
                </div>
              )}

              {/* آرشیو جمع‌شونده */}
              {archivedReports.length > 0 && (
                <div className="pt-2 border-t border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => setShowArchive((v) => !v)}
                    className="w-full flex items-center justify-between gap-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 px-3 py-2 font-black text-slate-700 transition"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Archive className="h-3.5 w-3.5 text-slate-500" />
                      <span>
                        آرشیو گزارش‌های قبلی (
                        {archivedReports.length.toLocaleString("fa-IR")})
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        showArchive ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {showArchive && (
                    <div className="mt-2.5 space-y-2.5">
                      {archivedReports.map((r) => (
                        <ReportCard
                          key={r.id}
                          report={r}
                          viewerRole={viewerRole}
                          isArchived
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

function ReportCard({
  report,
  viewerRole,
  isArchived = false,
}: {
  report: MotionReportRow;
  viewerRole: "parent" | "athlete";
  isArchived?: boolean;
}) {
  const reportText =
    report.parent_report?.trim() ||
    report.coach_report?.trim() ||
    "بازخورد متنی برای این گزارش ثبت نشده است.";

  return (
    <article
      className={`rounded-2xl border p-3.5 space-y-2.5 ${
        isArchived
          ? "bg-slate-50 border-slate-200"
          : "bg-white border-emerald-200 shadow-sm"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <h4 className="font-black text-slate-900">{report.title}</h4>
            <span className="rounded-md bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-bold">
              {SKILL_LABELS[report.analysis_type] || report.analysis_type}
            </span>
            {isArchived && (
              <span className="rounded-md bg-slate-200 text-slate-600 px-2 py-0.5 text-[10px] font-bold">
                آرشیوشده
              </span>
            )}
          </div>
          {report.record_date_jalali && (
            <div className="text-[10px] text-slate-400 font-bold">
              تاریخ ثبت: {report.record_date_jalali}
            </div>
          )}
        </div>

        {report.overall_score !== null && (
          <span className="inline-flex items-center gap-1 rounded-xl bg-slate-900 text-amber-300 px-2.5 py-1 text-[11px] font-black shrink-0">
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {Number(report.overall_score).toLocaleString("fa-IR")} از ۵
            </span>
          </span>
        )}
      </div>

      {/* تصویر فریم علامت‌گذاری‌شده (Canvas Snapshot) */}
      {report.snapshot_url && (
        <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900 text-[10px] font-bold text-amber-300">
            <ImageIcon className="h-3.5 w-3.5" />
            <span>تصویر زوایای بررسی‌شده توسط مربی</span>
          </div>
          <img
            src={report.snapshot_url}
            alt={report.title}
            className="w-full max-h-72 object-contain mx-auto"
          />
        </div>
      )}

      {/* متن گزارش ساده و انگیزشی */}
      <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 p-3 space-y-1">
        <div className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-900">
          <UserCheck className="h-3.5 w-3.5" />
          <span>
            {viewerRole === "parent"
              ? "خلاصه وضعیت و هدف تمرینی این هفته"
              : "نکات مربی برای تمرین بعدی"}
          </span>
        </div>
        <pre className="whitespace-pre-wrap font-sans text-[11px] leading-6 text-emerald-950">
          {reportText}
        </pre>
      </div>

      {/* لینک ویدیو در صورت ثبت */}
      {report.video_url && (
        <a
          href={report.video_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3 py-1.5 text-[11px] font-black transition"
        >
          <Video className="h-3.5 w-3.5" />
          <span>مشاهده ویدیوی حرکت</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      )}
    </article>
  );
}
