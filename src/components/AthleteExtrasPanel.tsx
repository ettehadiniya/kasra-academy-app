"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { resolveMediaUrl } from "@/lib/media";
import {
  QrCode,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  X,
  Send,
} from "lucide-react";

interface AthleteExtrasPanelProps {
  athleteId: string;
  athleteName?: string;
  memberCode?: string;
  avatarUrl?: string | null;
  classCode?: string;
  levelTitle?: string;
  hideCard?: boolean;
}

interface MeasurementRow {
  id: string;
  height_cm: number | null;
  weight_kg: number | null;
  bmi: number | null;
  recorded_date_jalali: string | null;
  recorded_at: string;
}

interface AbsenceReportRow {
  id: string;
  report_type: "absence" | "injury" | string;
  session_date_jalali: string | null;
  reason: string;
  created_at: string;
}

function getTodayJalali(): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return "";
  }
}

export default function AthleteExtrasPanel({
  athleteId,
  athleteName = "ورزشکار",
  memberCode = "—",
  avatarUrl = null,
  classCode = "کد کلاس ثبت نشده",
  levelTitle = "بازیکن آکادمی کسری",
  hideCard = false,
}: AthleteExtrasPanelProps) {
  const [measurements, setMeasurements] = useState<MeasurementRow[]>([]);
  const [reports, setReports] = useState<AbsenceReportRow[]>([]);
  const [cardBgUrl, setCardBgUrl] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [reportType, setReportType] = useState<"absence" | "injury">("absence");
  const [sessionDate, setSessionDate] = useState(getTodayJalali());
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const safeName = (athleteName || "ورزشکار").trim() || "ورزشکار";
  const safeInitial = safeName.charAt(0) || "ک";
  const safeMemberCode = memberCode || "—";
  const resolvedAvatarUrl = resolveMediaUrl(avatarUrl);

  async function loadExtras() {
    if (!athleteId) return;
    const [measRes, repRes, settingsRes] = await Promise.all([
      supabase
        .from("athlete_measurements")
        .select("id, height_cm, weight_kg, bmi, recorded_date_jalali, recorded_at")
        .eq("athlete_id", athleteId)
        .order("recorded_at", { ascending: true })
        .limit(8),
      supabase
        .from("absence_reports")
        .select("id, report_type, session_date_jalali, reason, created_at")
        .eq("athlete_id", athleteId)
        .order("created_at", { ascending: false })
        .limit(5),
      hideCard
        ? Promise.resolve({
            data: null as { member_card_bg_url?: string | null } | null,
            error: null,
          })
        : supabase
            .from("site_settings")
            .select("member_card_bg_url")
            .eq("id", 1)
            .maybeSingle(),
    ]);

    if (measRes.data) setMeasurements(measRes.data as MeasurementRow[]);
    if (repRes.data) setReports(repRes.data as AbsenceReportRow[]);
    if (
      !hideCard &&
      !settingsRes.error &&
      settingsRes.data?.member_card_bg_url
    ) {
      setCardBgUrl(resolveMediaUrl(settingsRes.data.member_card_bg_url));
    } else {
      setCardBgUrl(null);
    }
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!reason.trim() || !athleteId) return;

    setSubmitting(true);
    setFeedback(null);

    const { error } = await supabase.from("absence_reports").insert({
      athlete_id: athleteId,
      report_type: reportType,
      session_date_jalali: sessionDate.trim() || getTodayJalali(),
      reason: reason.trim(),
    });

    setSubmitting(false);

    if (error) {
      setFeedback("خطا در ثبت گزارش: " + error.message);
      return;
    }

    setReason("");
    setShowModal(false);
    setFeedback("گزارش شما با موفقیت برای مربی ثبت شد.");
    await loadExtras();
  }

  useEffect(() => {
    if (athleteId) {
      void loadExtras();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [athleteId, hideCard]);

  const maxHeight = Math.max(
    180,
    ...measurements.map((m) => Number(m.height_cm || 0))
  );
  const maxWeight = Math.max(
    80,
    ...measurements.map((m) => Number(m.weight_kg || 0))
  );

  const qrPayload = encodeURIComponent(
    `KASRA-ACADEMY|${safeMemberCode}|${safeName}|${classCode}`
  );

  return (
    <div className="space-y-4">
      {/* کارت عضویت رسمی با QR و بک‌گراند داینامیک */}
      {!hideCard && (
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-bl from-slate-950 via-rose-950 to-slate-900 p-5 text-white shadow-lg border border-amber-400/30">
          {cardBgUrl && (
            <>
              <img
                src={cardBgUrl}
                alt="بک‌گراند کارت عضویت"
                className="absolute inset-0 h-full w-full object-cover z-0"
              />
              <div className="absolute inset-0 bg-slate-950/65 z-0" />
            </>
          )}

          <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {resolvedAvatarUrl ? (
                <img
                  src={resolvedAvatarUrl}
                  alt={safeName}
                  className="h-16 w-16 rounded-2xl object-cover border-2 border-amber-400 shadow-md"
                />
              ) : (
                <div className="h-16 w-16 rounded-2xl bg-white/10 border-2 border-amber-400 flex items-center justify-center text-2xl font-black text-amber-300">
                  {safeInitial}
                </div>
              )}
              <div className="space-y-1">
                <div className="text-[10px] font-bold text-amber-300 tracking-wide">
                  کارت عضویت رسمی آکادمی بسکتبال کسری
                </div>
                <div className="text-base font-black">{safeName}</div>
                <div className="flex flex-wrap gap-2 text-[11px] text-slate-200">
                  <span className="rounded-md bg-white/10 px-2 py-0.5">
                    کد عضویت: <strong>{safeMemberCode}</strong>
                  </span>
                  <span className="rounded-md bg-white/10 px-2 py-0.5">
                    کلاس: <strong>{classCode}</strong>
                  </span>
                  <span className="rounded-md bg-amber-400/20 text-amber-200 px-2 py-0.5 font-bold">
                    {levelTitle}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-center rounded-xl bg-white p-2 shadow-md shrink-0">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=110x110&margin=4&data=${qrPayload}`}
                alt="QR کد عضویت ورزشکار"
                className="h-20 w-20 object-contain"
              />
              <span className="mt-1 inline-flex items-center gap-1 text-[9px] font-black text-slate-900">
                <QrCode className="h-3 w-3 text-rose-800" />
                اسکن حضور و غیاب
              </span>
            </div>
          </div>
        </section>
      )}

      {/* نمودار رشد قد، وزن و BMI */}
      {measurements.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              نمودار رشد قد، وزن و BMI در طول ترم
            </h4>
            <div className="flex items-center gap-3 text-[10px] font-bold">
              <span className="flex items-center gap-1 text-slate-700">
                <span className="h-2.5 w-2.5 rounded-sm bg-slate-900 inline-block" />
                قد (سم)
              </span>
              <span className="flex items-center gap-1 text-rose-800">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-700 inline-block" />
                وزن (کگ)
              </span>
            </div>
          </div>

          <div className="flex items-end gap-3 overflow-x-auto pt-4 pb-2 px-1">
            {measurements.map((m) => {
              const hPercent = Math.min(
                100,
                Math.max(12, Math.round(((m.height_cm || 0) / maxHeight) * 100))
              );
              const wPercent = Math.min(
                100,
                Math.max(12, Math.round(((m.weight_kg || 0) / maxWeight) * 100))
              );

              return (
                <div
                  key={m.id}
                  className="flex flex-col items-center gap-1.5 min-w-[68px]"
                >
                  <div className="flex items-end gap-1.5 h-28">
                    <div className="flex flex-col items-center justify-end h-full">
                      <span className="text-[9px] font-bold text-slate-700 mb-0.5">
                        {m.height_cm ?? "—"}
                      </span>
                      <div
                        className="w-5 rounded-t-md bg-slate-900 transition-all"
                        style={{ height: `${hPercent}%` }}
                      />
                    </div>
                    <div className="flex flex-col items-center justify-end h-full">
                      <span className="text-[9px] font-bold text-rose-800 mb-0.5">
                        {m.weight_kg ?? "—"}
                      </span>
                      <div
                        className="w-5 rounded-t-md bg-rose-700 transition-all"
                        style={{ height: `${wPercent}%` }}
                      />
                    </div>
                  </div>
                  <div className="text-[10px] font-bold text-slate-500">
                    {m.recorded_date_jalali || "—"}
                  </div>
                  {m.bmi && (
                    <span className="rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 text-[9px] font-black">
                      BMI: {m.bmi}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* اطلاع‌رسانی غیبت موجه یا آسیب‌دیدگی */}
      <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
              <AlertTriangle className="h-4 w-4 text-rose-800" />
              اطلاع‌رسانی غیبت موجه یا آسیب‌دیدگی به مربی
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              پیش از شروع جلسه، در صورت غیبت یا آسیب جزئی فرزندتان به مربی اطلاع دهید.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3.5 py-2 text-xs font-bold transition"
          >
            + ثبت غیبت / آسیب‌دیدگی
          </button>
        </div>

        {feedback && (
          <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {reports.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 text-xs"
              >
                <div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-black ml-2 ${
                      rep.report_type === "injury"
                        ? "bg-rose-100 text-rose-800"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {rep.report_type === "injury" ? "آسیب‌دیدگی" : "غیبت موجه"}
                  </span>
                  <span className="text-slate-700 font-bold">{rep.reason}</span>
                </div>
                <span className="text-[10px] text-slate-500 shrink-0">
                  {rep.session_date_jalali}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* مودال ثبت گزارش */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setShowModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h5 className="text-sm font-black text-slate-900">
                ثبت اطلاع‌رسانی برای مربی
              </h5>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg bg-slate-100 p-1 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReport} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReportType("absence")}
                  className={`rounded-xl py-2 text-xs font-black border ${
                    reportType === "absence"
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-50 text-slate-600 border-slate-200"
                  }`}
                >
                  غیبت موجه
                </button>
                <button
                  type="button"
                  onClick={() => setReportType("injury")}
                  className={`rounded-xl py-2 text-xs font-black border ${
                    reportType === "injury"
                      ? "bg-rose-900 text-white border-rose-900"
                      : "bg-slate-50 text-slate-600 border-slate-200"
                  }`}
                >
                  آسیب‌دیدگی جزئی
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  تاریخ جلسه (شمسی)
                </label>
                <input
                  type="text"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  توضیحات برای مربی *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="مثلاً: امروز به دلیل سرماخوردگی در جلسه حضور ندارد / مچ پای چپ کمی درد دارد..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white py-2.5 text-xs font-bold"
              >
                <Send className="h-3.5 w-3.5" />
                {submitting ? "در حال ارسال..." : "ارسال به مربی"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
