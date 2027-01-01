"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import MotionAngleCanvas from "@/components/MotionAngleCanvas";
import {
  Activity,
  SlidersHorizontal,
  Send,
  Archive,
  Save,
  CheckCircle2,
  AlertTriangle,
  Video,
  UserCheck,
  Sparkles,
  Loader2,
  Trash2,
  Crosshair,
} from "lucide-react";

interface AthleteOption {
  id: string;
  full_name: string;
}

interface MotionStandardRow {
  id: string;
  skill_type: string;
  metric_key: string;
  label_fa: string;
  unit: string;
  min_optimal: number;
  max_optimal: number;
  coach_tip_low: string | null;
  coach_tip_high: string | null;
  parent_tip_low: string | null;
  parent_tip_high: string | null;
}

interface MotionAnalysisRow {
  id: string;
  athlete_id: string;
  coach_id: string | null;
  analysis_type: string;
  title: string;
  video_url: string | null;
  snapshot_url: string | null;
  metrics: Record<string, number>;
  overall_score: number | null;
  coach_report: string | null;
  parent_report: string | null;
  status: "draft" | "sent" | "archived";
  record_date_jalali: string | null;
  created_at: string;
}

const SKILL_TYPES = [
  { value: "jump_shot", label: "مکانیک شوت (Jump Shot)" },
  { value: "landing", label: "فرود و پیشگیری از آسیب (Landing)" },
  { value: "defensive_stance", label: "گارد دفاعی (Defensive Stance)" },
];

function getTodayJalali(): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export default function MotionAnalysisManager({
  actorProfileId,
  athletes,
}: {
  actorProfileId: string;
  athletes: AthleteOption[];
}) {
  const [activeTab, setActiveTab] = useState<"analyze" | "standards" | "archive">(
    "analyze"
  );
  const [standards, setStandards] = useState<MotionStandardRow[]>([]);
  const [analyses, setAnalyses] = useState<MotionAnalysisRow[]>([]);
  const [loading, setLoading] = useState(true);

  // فرم ثبت آنالیز
  const [selectedAthleteId, setSelectedAthleteId] = useState(
    athletes[0]?.id || ""
  );
  const [skillType, setSkillType] = useState("jump_shot");
  const [title, setTitle] = useState("ارزیابی بیومکانیک شوت");
  const [videoUrl, setVideoUrl] = useState("");
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [metricValues, setMetricValues] = useState<Record<string, string>>({});
  const [extraCoachNote, setExtraCoachNote] = useState("");

  // ابزار بوم Canvas
  const [showCanvas, setShowCanvas] = useState(true);
  const [targetMetricKey, setTargetMetricKey] = useState<string>("");

  // پیام وضعیت
  const [saving, setSaving] = useState(false);
  const [savingStdId, setSavingStdId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(
    null
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [stdRes, anRes] = await Promise.all([
      supabase
        .from("motion_biomechanics_standards")
        .select("*")
        .order("skill_type")
        .order("metric_key"),
      supabase
        .from("athlete_motion_analyses")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    if (!stdRes.error && stdRes.data) {
      setStandards(stdRes.data as MotionStandardRow[]);
    }
    if (!anRes.error && anRes.data) {
      setAnalyses(anRes.data as MotionAnalysisRow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeStandards = useMemo(
    () => standards.filter((s) => s.skill_type === skillType),
    [standards, skillType]
  );

  useEffect(() => {
    if (
      activeStandards.length > 0 &&
      !activeStandards.some((s) => s.metric_key === targetMetricKey)
    ) {
      setTargetMetricKey(activeStandards[0].metric_key);
    }
  }, [activeStandards, targetMetricKey]);

  // تولید خودکار تحلیل دوگانه (تخصصی مربی + ساده و انگیزشی والدین) بر اساس زوایای کالیبره‌شده
  const generatedAnalysis = useMemo(() => {
    const coachLines: string[] = [];
    const parentLines: string[] = [];
    let scoreSum = 0;
    let count = 0;
    const numericMetrics: Record<string, number> = {};

    for (const st of activeStandards) {
      const raw = metricValues[st.metric_key];
      if (raw === undefined || raw.trim() === "") continue;
      const val = Number(raw);
      if (!Number.isFinite(val)) continue;

      numericMetrics[st.metric_key] = val;
      count += 1;

      if (val >= st.min_optimal && val <= st.max_optimal) {
        scoreSum += 5;
        coachLines.push(
          `✅ ${st.label_fa}: ${val}° (در محدوده مرجع ${st.min_optimal}°–${st.max_optimal}°)`
        );
        parentLines.push(`• ${st.label_fa}: عملکرد عالی و متعادل.`);
      } else if (val < st.min_optimal) {
        const diff = st.min_optimal - val;
        scoreSum += Math.max(1, Math.round((5 - diff / 10) * 10) / 10);
        coachLines.push(
          `⚠️ ${st.label_fa}: ${val}° (${diff.toFixed(1)}° کمتر از حداقل مرجع ${st.min_optimal}°). ${st.coach_tip_low || ""}`
        );
        if (st.parent_tip_low) parentLines.push(`• ${st.parent_tip_low}`);
      } else {
        const diff = val - st.max_optimal;
        scoreSum += Math.max(1, Math.round((5 - diff / 10) * 10) / 10);
        coachLines.push(
          `⚠️ ${st.label_fa}: ${val}° (${diff.toFixed(1)}° بیشتر از حداکثر مرجع ${st.max_optimal}°). ${st.coach_tip_high || ""}`
        );
        if (st.parent_tip_high) parentLines.push(`• ${st.parent_tip_high}`);
      }
    }

    if (extraCoachNote.trim()) {
      coachLines.push(`📌 یادداشت مربی: ${extraCoachNote.trim()}`);
      parentLines.push(`• نکته مربی: ${extraCoachNote.trim()}`);
    }

    const overallScore =
      count > 0 ? Number((scoreSum / count).toFixed(1)) : null;

    return {
      numericMetrics,
      overallScore,
      coachReport: coachLines.join("\n"),
      parentReport: parentLines.join("\n"),
      hasData: count > 0,
    };
  }, [activeStandards, metricValues, extraCoachNote]);

  async function handleSaveAnalysis(targetStatus: "draft" | "sent") {
    if (!selectedAthleteId) {
      setMsg({ text: "لطفاً یک ورزشکار انتخاب کنید.", type: "err" });
      return;
    }
    if (!generatedAnalysis.hasData) {
      setMsg({
        text: "حداقل یک زاویه را برای محاسبه تحلیل وارد کنید.",
        type: "err",
      });
      return;
    }

    setSaving(true);
    setMsg(null);
    const { error } = await supabase.from("athlete_motion_analyses").insert({
      athlete_id: selectedAthleteId,
      coach_id: actorProfileId || null,
      analysis_type: skillType,
      title: title.trim() || "گزارش آنالیز حرکتی",
      video_url: videoUrl.trim() || null,
      snapshot_url: snapshotUrl || null,
      metrics: generatedAnalysis.numericMetrics,
      overall_score: generatedAnalysis.overallScore,
      coach_report: generatedAnalysis.coachReport,
      parent_report: generatedAnalysis.parentReport,
      status: targetStatus,
      record_date_jalali: getTodayJalali(),
      sent_at: targetStatus === "sent" ? new Date().toISOString() : null,
    });

    if (error) {
      setMsg({ text: "خطا در ذخیره گزارش: " + error.message, type: "err" });
    } else {
      setMsg({
        text:
          targetStatus === "sent"
            ? "گزارش بیومکانیکی ذخیره و برای والدین/ورزشکار ارسال شد."
            : "پیش‌نویس آنالیز حرکتی ذخیره شد.",
        type: "ok",
      });
      setMetricValues({});
      setVideoUrl("");
      setSnapshotUrl(null);
      setExtraCoachNote("");
      await loadAll();
    }
    setSaving(false);
  }

  async function handleUpdateStandard(row: MotionStandardRow) {
    setSavingStdId(row.id);
    setMsg(null);
    const { error } = await supabase
      .from("motion_biomechanics_standards")
      .update({
        min_optimal: Number(row.min_optimal),
        max_optimal: Number(row.max_optimal),
        updated_by: actorProfileId || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id);

    if (error) {
      setMsg({ text: "خطا در ذخیره استاندارد: " + error.message, type: "err" });
    } else {
      setMsg({
        text: `دامنه مرجع «${row.label_fa}» با موفقیت به‌روزرسانی شد.`,
        type: "ok",
      });
    }
    setSavingStdId(null);
  }

  async function handleStatusChange(
    id: string,
    newStatus: "sent" | "archived"
  ) {
    const payload: Record<string, unknown> = {
      status: newStatus,
      updated_at: new Date().toISOString(),
    };
    if (newStatus === "sent") payload.sent_at = new Date().toISOString();
    if (newStatus === "archived") payload.archived_at = new Date().toISOString();

    const { error } = await supabase
      .from("athlete_motion_analyses")
      .update(payload)
      .eq("id", id);

    if (!error) await loadAll();
  }

  async function handleDelete(id: string) {
    const { error } = await supabase
      .from("athlete_motion_analyses")
      .delete()
      .eq("id", id);
    if (!error) setAnalyses((prev) => prev.filter((a) => a.id !== id));
  }

  const athleteNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of athletes) m.set(a.id, a.full_name);
    return m;
  }, [athletes]);

  return (
    <div
      dir="rtl"
      className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-4 text-xs"
    >
      {/* هدر */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="h-9 w-9 rounded-xl bg-rose-950/10 text-rose-900 flex items-center justify-center shrink-0">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900">
              تحلیلگر بیومکانیکی و آنالیز حرکتی آکادمی کسری
            </h3>
            <p className="text-[11px] text-slate-500">
              سنجش زوایا روی فریم ویدیو/عکس بر اساس دامنه‌های مرجع قابل تنظیم
              توسط مربی
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("analyze")}
            className={`rounded-xl px-3 py-1.5 font-black transition ${
              activeTab === "analyze"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            ثبت آنالیز جدید
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("standards")}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-black transition ${
              activeTab === "standards"
                ? "bg-rose-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>تنظیم زوایای مرجع</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("archive")}
            className={`rounded-xl px-3 py-1.5 font-black transition ${
              activeTab === "archive"
                ? "bg-emerald-800 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            گزارش‌ها و آرشیو ({analyses.length.toLocaleString("fa-IR")})
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 font-bold ${
            msg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {msg.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-slate-500 font-bold">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بارگذاری استانداردهای بیومکانیکی...</span>
        </div>
      ) : activeTab === "analyze" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="space-y-1 block">
              <span className="font-bold text-slate-600">ورزشکار</span>
              <select
                value={selectedAthleteId}
                onChange={(e) => setSelectedAthleteId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
              >
                {athletes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-600">مهارت هدف</span>
              <select
                value={skillType}
                onChange={(e) => {
                  const val = e.target.value;
                  setSkillType(val);
                  setMetricValues({});
                  const found = SKILL_TYPES.find((t) => t.value === val);
                  if (found) setTitle(`ارزیابی ${found.label}`);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
              >
                {SKILL_TYPES.map((st) => (
                  <option key={st.value} value={st.value}>
                    {st.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-600 inline-flex items-center gap-1">
                <Video className="h-3.5 w-3.5" /> لینک ویدیو (اختیاری)
              </span>
              <input
                type="url"
                dir="ltr"
                placeholder="https://..."
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-left"
              />
            </label>
          </div>

          {/* بخش بازشونده ابزار بوم رسم زاویه Canvas */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowCanvas((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 px-3 py-1.5 font-black transition"
              >
                <Crosshair className="h-4 w-4" />
                <span>
                  {showCanvas
                    ? "مخفی کردن ابزار زاویه‌سنج ویدیو/عکس"
                    : "باز کردن ابزار زاویه‌سنج ویدیو/عکس (Canvas)"}
                </span>
              </button>

              {showCanvas && activeStandards.length > 0 && (
                <label className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                  <span>ثبت زاویه در:</span>
                  <select
                    value={targetMetricKey}
                    onChange={(e) => setTargetMetricKey(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-xs font-black"
                  >
                    {activeStandards.map((st) => (
                      <option key={st.metric_key} value={st.metric_key}>
                        {st.label_fa}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            {showCanvas && (
              <MotionAngleCanvas
                label={
                  activeStandards.find((s) => s.metric_key === targetMetricKey)
                    ?.label_fa || "اندازه‌گیری زاویه مفصل با ۳ نقطه"
                }
                onAngleCalculated={(angle, dataUrl) => {
                  const keyToSet =
                    targetMetricKey || activeStandards[0]?.metric_key;
                  if (keyToSet) {
                    setMetricValues((prev) => ({
                      ...prev,
                      [keyToSet]: String(angle),
                    }));
                    setSnapshotUrl(dataUrl);
                    setMsg({
                      text: `زاویه ${angle}° با موفقیت در معیار انتخاب‌شده ثبت شد.`,
                      type: "ok",
                    });
                  }
                }}
              />
            )}
          </div>

          {/* ورودی زوایا با نمایش بازه مرجع فعلی */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
            <div className="font-black text-slate-800">
              مقادیر زوایای اندازه‌گیری‌شده (درجه):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {activeStandards.map((st) => (
                <label
                  key={st.id}
                  className={`rounded-xl bg-white border p-2.5 space-y-1 block transition ${
                    targetMetricKey === st.metric_key && showCanvas
                      ? "border-amber-400 ring-1 ring-amber-200"
                      : "border-slate-200"
                  }`}
                >
                  <span className="block font-bold text-slate-900">
                    {st.label_fa}
                  </span>
                  <span className="block text-[10px] text-emerald-700 font-bold">
                    بازه مرجع فعلی: {st.min_optimal}° تا {st.max_optimal}°
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    placeholder={`مثلاً ${Math.round(
                      (st.min_optimal + st.max_optimal) / 2
                    )}`}
                    value={metricValues[st.metric_key] ?? ""}
                    onChange={(e) =>
                      setMetricValues((prev) => ({
                        ...prev,
                        [st.metric_key]: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-black outline-none focus:border-rose-800"
                  />
                </label>
              ))}
            </div>
            <input
              type="text"
              placeholder="یادداشت تکمیلی مربی (اختیاری)..."
              value={extraCoachNote}
              onChange={(e) => setExtraCoachNote(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
            />
          </div>

          {/* پیش‌نمایش زنده تحلیل دوگانه */}
          {generatedAnalysis.hasData && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-900 text-slate-100 p-3 space-y-1.5">
                <div className="flex items-center justify-between text-amber-300 font-black">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" /> گزارش تخصصی مربی
                  </span>
                  <span>نمره کلی: {generatedAnalysis.overallScore} از ۵</span>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-[11px] leading-6 text-slate-200">
                  {generatedAnalysis.coachReport}
                </pre>
              </div>

              <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 p-3 space-y-1.5">
                <div className="inline-flex items-center gap-1 font-black text-emerald-900">
                  <UserCheck className="h-3.5 w-3.5" /> گزارش ساده و انگیزشی والدین
                </div>
                <pre className="whitespace-pre-wrap font-sans text-[11px] leading-6">
                  {generatedAnalysis.parentReport}
                </pre>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveAnalysis("sent")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 font-black transition disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>ذخیره و ارسال برای والدین/ورزشکار</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveAnalysis("draft")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 font-black transition disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>ذخیره به‌عنوان پیش‌نویس</span>
            </button>
          </div>
        </div>
      ) : activeTab === "standards" ? (
        <div className="space-y-2.5">
          <p className="text-[11px] text-slate-600">
            می‌توانید حداقل و حداکثر هر زاویه را بر اساس رده سنی یا پروتکل تمرینی
            آکادمی کسری تنظیم کنید. تمام تحلیل‌های بعدی فوراً با این اعداد
            محاسبه می‌شوند.
          </p>
          {standards.map((st) => (
            <div
              key={st.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3"
            >
              <div className="min-w-[180px]">
                <div className="font-black text-slate-900">{st.label_fa}</div>
                <div className="text-[10px] text-slate-500">
                  مهارت: {st.skill_type}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1 font-bold">
                  <span>حداقل:</span>
                  <input
                    type="number"
                    value={st.min_optimal}
                    onChange={(e) =>
                      setStandards((prev) =>
                        prev.map((x) =>
                          x.id === st.id
                            ? { ...x, min_optimal: Number(e.target.value) }
                            : x
                        )
                      )
                    }
                    className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-black"
                  />
                </label>
                <label className="inline-flex items-center gap-1 font-bold">
                  <span>حداکثر:</span>
                  <input
                    type="number"
                    value={st.max_optimal}
                    onChange={(e) =>
                      setStandards((prev) =>
                        prev.map((x) =>
                          x.id === st.id
                            ? { ...x, max_optimal: Number(e.target.value) }
                            : x
                        )
                      )
                    }
                    className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center font-black"
                  />
                </label>
                <button
                  type="button"
                  disabled={savingStdId === st.id}
                  onClick={() => void handleUpdateStandard(st)}
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3 py-1.5 font-black disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingStdId === st.id ? "..." : "ذخیره"}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2.5 max-h-96 overflow-y-auto pl-1">
          {analyses.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 py-8 text-center text-slate-500 font-bold">
              هنوز گزارشی ثبت نشده است.
            </div>
          ) : (
            analyses.map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-slate-200 bg-white p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-black text-slate-900">
                      {athleteNameMap.get(a.athlete_id) || "ورزشکار"} —{" "}
                      {a.title}
                    </span>
                    <span className="mr-2 text-[10px] text-slate-400">
                      {a.record_date_jalali || ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-black ${
                        a.status === "sent"
                          ? "bg-emerald-100 text-emerald-800"
                          : a.status === "archived"
                          ? "bg-slate-200 text-slate-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {a.status === "sent"
                        ? "ارسال‌شده"
                        : a.status === "archived"
                        ? "آرشیوشده"
                        : "پیش‌نویس"}
                    </span>
                    {a.overall_score !== null && (
                      <span className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 text-[10px] font-black">
                        {a.overall_score} / ۵
                      </span>
                    )}
                  </div>
                </div>
                {a.coach_report && (
                  <pre className="whitespace-pre-wrap font-sans text-[11px] bg-slate-50 rounded-lg p-2 text-slate-700 leading-5">
                    {a.coach_report}
                  </pre>
                )}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {a.status === "draft" && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(a.id, "sent")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 text-white px-2.5 py-1 text-[10px] font-black"
                    >
                      <Send className="h-3 w-3" /> ارسال برای والدین
                    </button>
                  )}
                  {a.status !== "archived" && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(a.id, "archived")}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-200 text-slate-800 px-2.5 py-1 text-[10px] font-black"
                    >
                      <Archive className="h-3 w-3" /> آرشیو
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDelete(a.id)}
                    className="inline-flex items-center gap-1 rounded-lg text-rose-700 hover:bg-rose-50 px-2 py-1 text-[10px] font-bold"
                  >
                    <Trash2 className="h-3 w-3" /> حذف
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
