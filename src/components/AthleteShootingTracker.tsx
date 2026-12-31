"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Target,
  Plus,
  Trash2,
  Loader2,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  BarChart3,
} from "lucide-react";

interface AthleteShootingTrackerProps {
  athleteId: string;
  actorProfileId: string;
  athleteName?: string;
  termId?: string | null;
  classId?: string | null;
}

interface ShootingLogRow {
  id: string;
  athlete_id: string;
  shot_type: string;
  variant: string | null;
  made_count: number;
  attempt_count: number;
  accuracy_pct: number | null;
  phase: string | null;
  is_official: boolean;
  record_date: string | null;
  record_date_jalali: string | null;
  note: string | null;
  created_at: string;
}

const SHOT_TYPES = [
  "پرتاب آزاد (Free Throw)",
  "شوت میدانی (Mid-Range)",
  "سه‌امتیازی (3-Point)",
  "لی‌آپ (Layup)",
  "شوت از روی دریبل",
];

const PHASES = [
  { value: "practice", label: "تمرین شخصی در خانه" },
  { value: "pre_test", label: "پیش‌آزمون رسمی" },
  { value: "mid_test", label: "میان‌ترم رسمی" },
  { value: "post_test", label: "پس‌آزمون رسمی" },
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

function getPhaseLabel(phase?: string | null, isOfficial?: boolean): string {
  switch (phase) {
    case "pre_test":
      return "پیش‌آزمون";
    case "mid_test":
      return "میان‌ترم";
    case "post_test":
      return "پس‌آزمون";
    case "practice":
      return "تمرین شخصی";
    default:
      return isOfficial ? "رسمی" : "شخصی";
  }
}

export default function AthleteShootingTracker({
  athleteId,
  actorProfileId,
  athleteName = "ورزشکار",
  termId = null,
  classId = null,
}: AthleteShootingTrackerProps) {
  const [logs, setLogs] = useState<ShootingLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState<"all" | "official" | "personal">(
    "all"
  );

  const [shotType, setShotType] = useState(SHOT_TYPES[0]);
  const [phase, setPhase] = useState("practice");
  const [madeCount, setMadeCount] = useState("");
  const [attemptCount, setAttemptCount] = useState("");
  const [isOfficial, setIsOfficial] = useState(false);
  const [note, setNote] = useState("");

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(
    null
  );

  const loadLogs = useCallback(async () => {
    if (!athleteId) {
      setLogs([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("athlete_shooting_logs")
      .select(
        "id, athlete_id, shot_type, variant, made_count, attempt_count, accuracy_pct, phase, is_official, record_date, record_date_jalali, note, created_at"
      )
      .eq("athlete_id", athleteId)
      .order("record_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      setMsg({
        text: "خطا در دریافت رکوردهای شوت: " + error.message,
        type: "err",
      });
      setLogs([]);
    } else {
      setLogs((data || []) as ShootingLogRow[]);
    }
    setLoading(false);
  }, [athleteId]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const filteredLogs = useMemo(() => {
    if (filterMode === "official") return logs.filter((l) => l.is_official);
    if (filterMode === "personal") return logs.filter((l) => !l.is_official);
    return logs;
  }, [logs, filterMode]);

  const stats = useMemo(() => {
    let totalMade = 0;
    let totalAttempts = 0;
    let officialCount = 0;
    let personalCount = 0;

    for (const l of logs) {
      totalMade += Number(l.made_count || 0);
      totalAttempts += Number(l.attempt_count || 0);
      if (l.is_official) officialCount += 1;
      else personalCount += 1;
    }

    const avgPct =
      totalAttempts > 0 ? Math.round((totalMade / totalAttempts) * 100) : 0;

    return { totalMade, totalAttempts, avgPct, officialCount, personalCount };
  }, [logs]);

  const chartLogs = useMemo(
    () => filteredLogs.slice(0, 8).reverse(),
    [filteredLogs]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);

    const made = Number(madeCount);
    const attempts = Number(attemptCount);

    if (
      !Number.isFinite(attempts) ||
      attempts <= 0 ||
      !Number.isFinite(made) ||
      made < 0
    ) {
      setMsg({
        text: "تعداد کل شوت‌ها باید بزرگ‌تر از صفر و تعداد موفق غیرمنفی باشد.",
        type: "err",
      });
      return;
    }

    if (made > attempts) {
      setMsg({
        text: "تعداد شوت‌های موفق نمی‌تواند بیشتر از تعداد کل پرتاب‌ها باشد.",
        type: "err",
      });
      return;
    }

    const accuracyPct = Number(((made / attempts) * 100).toFixed(1));
    const todayIso = new Date().toISOString().slice(0, 10);
    const todayJalali = getTodayJalali();

    setSaving(true);
    const { error } = await supabase.from("athlete_shooting_logs").insert({
      athlete_id: athleteId,
      term_id: termId,
      class_id: classId,
      shot_type: shotType,
      made_count: made,
      attempt_count: attempts,
      accuracy_pct: accuracyPct,
      phase,
      is_official: isOfficial,
      record_date: todayIso,
      record_date_jalali: todayJalali,
      note: note.trim() || null,
      recorded_by: actorProfileId || null,
    });

    if (error) {
      setMsg({
        text: "خطا در ثبت رکورد شوت: " + error.message,
        type: "err",
      });
    } else {
      setMsg({
        text: `رکورد شوت با دقت ${accuracyPct.toLocaleString("fa-IR")}٪ ثبت شد.`,
        type: "ok",
      });
      setMadeCount("");
      setAttemptCount("");
      setNote("");
      await loadLogs();
    }
    setSaving(false);
  }

  async function handleDelete(id: string) {
    const { error } = await supabase
      .from("athlete_shooting_logs")
      .delete()
      .eq("id", id);

    if (error) {
      setMsg({ text: "خطا در حذف رکورد: " + error.message, type: "err" });
    } else {
      setLogs((prev) => prev.filter((item) => item.id !== id));
    }
  }

  return (
    <div
      dir="rtl"
      className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-4"
    >
      {/* هدر و آمار خلاصه */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-xl bg-rose-950/10 text-rose-900 flex items-center justify-center shrink-0">
            <Target className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-black text-slate-900">
              رکوردهای شوت — {athleteName}
            </h4>
            <p className="text-[11px] text-slate-500">
              تفکیک رکوردهای رسمی مربی از تمرینات شخصی در خانه
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
          <span className="rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 px-2.5 py-1">
            میانگین دقت: {stats.avgPct.toLocaleString("fa-IR")}٪
          </span>
          <span className="rounded-lg bg-slate-100 text-slate-700 px-2.5 py-1">
            {stats.totalMade.toLocaleString("fa-IR")} از{" "}
            {stats.totalAttempts.toLocaleString("fa-IR")}
          </span>
        </div>
      </div>

      {/* پیام وضعیت */}
      {msg && (
        <div
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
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

      {/* فرم ثبت رکورد جدید */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              نوع شوت
            </label>
            <select
              value={shotType}
              onChange={(e) => setShotType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              {SHOT_TYPES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              مرحله / نوع ارزیابی
            </label>
            <select
              value={phase}
              onChange={(e) => {
                const val = e.target.value;
                setPhase(val);
                setIsOfficial(val !== "practice");
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              {PHASES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              تعداد شوت موفق
            </label>
            <input
              type="number"
              min={0}
              placeholder="مثلاً 7"
              value={madeCount}
              onChange={(e) => setMadeCount(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-rose-800"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              کل پرتاب‌ها
            </label>
            <input
              type="number"
              min={1}
              placeholder="مثلاً 10"
              value={attemptCount}
              onChange={(e) => setAttemptCount(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-rose-800"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder="یادداشت کوتاه (اختیاری)..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="flex-1 min-w-[180px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-rose-800"
          />

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-black transition disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            <span>{saving ? "در حال ثبت..." : "ثبت رکورد شوت"}</span>
          </button>
        </div>
      </form>

      {/* فیلتر نمایش رکوردها */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFilterMode("all")}
          className={`rounded-xl px-3 py-1.5 text-[11px] font-black transition ${
            filterMode === "all"
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          همه ({logs.length.toLocaleString("fa-IR")})
        </button>
        <button
          type="button"
          onClick={() => setFilterMode("official")}
          className={`rounded-xl px-3 py-1.5 text-[11px] font-black transition ${
            filterMode === "official"
              ? "bg-rose-900 text-white"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          رسمی مربی ({stats.officialCount.toLocaleString("fa-IR")})
        </button>
        <button
          type="button"
          onClick={() => setFilterMode("personal")}
          className={`rounded-xl px-3 py-1.5 text-[11px] font-black transition ${
            filterMode === "personal"
              ? "bg-amber-600 text-white"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
          }`}
        >
          شخصی ({stats.personalCount.toLocaleString("fa-IR")})
        </button>
      </div>

      {/* نمودار میله‌ای پیشرفت */}
      {chartLogs.length > 0 && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
            <TrendingUp className="h-4 w-4 text-emerald-600" />
            <span>نمودار دقت شوت در رکوردهای اخیر</span>
          </div>
          <div className="h-24 flex items-end justify-around gap-2 px-1 border-b border-slate-200 pb-1">
            {chartLogs.map((l) => {
              const pct =
                l.accuracy_pct !== null
                  ? Number(l.accuracy_pct)
                  : l.attempt_count > 0
                  ? Math.round((l.made_count / l.attempt_count) * 100)
                  : 0;
              const barH = Math.max(12, Math.min(100, pct));
              const barCls = l.is_official
                ? "bg-gradient-to-t from-rose-700 to-rose-500"
                : "bg-gradient-to-t from-emerald-600 to-emerald-400";

              return (
                <div
                  key={l.id}
                  className="flex-1 max-w-[44px] h-full flex flex-col items-center justify-end gap-1"
                  title={`${l.shot_type} — ${l.made_count}/${l.attempt_count} (${pct}٪)`}
                >
                  <span className="text-[10px] font-black text-slate-700">
                    {pct.toLocaleString("fa-IR")}٪
                  </span>
                  <div
                    className={`w-full rounded-t-lg transition-all ${barCls}`}
                    style={{ height: `${barH}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-around gap-2 px-1">
            {chartLogs.map((l) => (
              <span
                key={l.id}
                className="flex-1 max-w-[44px] truncate text-center text-[9px] font-bold text-slate-500"
              >
                {l.record_date_jalali?.slice(5) || l.record_date?.slice(5) || "—"}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* لیست رکوردها */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs font-bold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بارگذاری رکوردهای شوت...</span>
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-200 py-8 text-center space-y-1">
          <BarChart3 className="mx-auto h-7 w-7 text-slate-300" />
          <p className="text-xs font-bold text-slate-500">
            هنوز رکورد شوتی در این بخش ثبت نشده است.
          </p>
        </div>
      ) : (
        <div className="space-y-2 max-h-80 overflow-y-auto pl-1">
          {filteredLogs.map((l) => {
            const pct =
              l.accuracy_pct !== null
                ? Number(l.accuracy_pct)
                : l.attempt_count > 0
                ? Math.round((l.made_count / l.attempt_count) * 100)
                : 0;
            return (
              <div
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-slate-200 px-3 py-2.5 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-black text-slate-900">
                      {l.shot_type}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-black ${
                        l.is_official
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {getPhaseLabel(l.phase, l.is_official)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {l.record_date_jalali || l.record_date || "—"}
                    {l.note ? ` • ${l.note}` : ""}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-left">
                    <div className="font-black text-emerald-700">
                      {pct.toLocaleString("fa-IR")}٪
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {l.made_count.toLocaleString("fa-IR")} /{" "}
                      {l.attempt_count.toLocaleString("fa-IR")}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(l.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700 transition"
                    title="حذف رکورد"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
