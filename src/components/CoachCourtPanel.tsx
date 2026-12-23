"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { resolveMediaUrl } from "@/lib/media";
import {
  CheckCircle2,
  Lock,
  Unlock,
  ChevronDown,
  Save,
  UserCheck,
  AlertTriangle,
  Star,
  Calendar,
  ArrowLeft,
} from "lucide-react";

export interface CoachClassItem {
  id: string;
  class_code: string;
  title: string;
}

export interface BriefingItem {
  athlete_id: string;
  full_name: string;
  class_id: string;
  class_code: string;
  current_overall_rating: number;
  readiness_status: string;
  recent_absences_14d: number;
}

export interface CoachCourtPanelProps {
  coachClasses: CoachClassItem[];
  briefing: BriefingItem[];
  avatarsById: Record<string, string | null>;
  recordedBy: string | null;
  onOpenAthlete: (athlete: { id: string; name: string }) => void;
}

type AttendanceStatus = "present" | "late" | "absent";

interface SessionClosure {
  session_number: number;
  is_locked: boolean;
  summary_note: string | null;
  closed_at: string;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function CoachCourtPanel({
  coachClasses,
  briefing,
  avatarsById,
  recordedBy,
  onOpenAthlete,
}: CoachCourtPanelProps) {
  const [selectedClassId, setSelectedClassId] = useState<string>(
    coachClasses[0]?.id || ""
  );
  const [sessionNumber, setSessionNumber] = useState<number>(1);
  const [sessionDate, setSessionDate] = useState<string>(getTodayIso());
  const [summaryNote, setSummaryNote] = useState<string>("");

  // منوی جمع‌شونده برای موارد غیرضروری
  const [showExtraTools, setShowExtraTools] = useState<boolean>(false);

  // استیت حضور و غیاب و ارزیابی فنی
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, AttendanceStatus>
  >({});
  const [evalScoreMap, setEvalScoreMap] = useState<Record<string, number>>({});
  const [evalNoteMap, setEvalNoteMap] = useState<Record<string, string>>({});

  // وضعیت قفل جلسات
  const [closures, setClosures] = useState<SessionClosure[]>([]);
  const [loadingSession, setLoadingSession] = useState<boolean>(false);
  const [savingAttendance, setSavingAttendance] = useState<boolean>(false);
  const [savingEval, setSavingEval] = useState<boolean>(false);
  const [closingSession, setClosingSession] = useState<boolean>(false);

  // پیام‌ها و هشدار بستن پرونده
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err" | "warn";
    text: string;
  } | null>(null);
  const [pendingForceWarnings, setPendingForceWarnings] = useState<string[]>(
    []
  );

  useEffect(() => {
    if (!selectedClassId && coachClasses.length > 0) {
      setSelectedClassId(coachClasses[0].id);
    }
  }, [coachClasses, selectedClassId]);

  const roster = useMemo(
    () => briefing.filter((b) => b.class_id === selectedClassId),
    [briefing, selectedClassId]
  );

  const lockedSessionsSet = useMemo(
    () =>
      new Set(
        closures.filter((c) => c.is_locked).map((c) => c.session_number)
      ),
    [closures]
  );

  const isCurrentLocked = lockedSessionsSet.has(sessionNumber);

  // لود سریع و موازی فقط برای کلاس و جلسه جاری
  const loadSessionData = useCallback(async () => {
    if (!selectedClassId) return;
    setLoadingSession(true);
    setFeedback(null);
    setPendingForceWarnings([]);

    try {
      const attPromise = supabase
        .from("attendance")
        .select("athlete_id, status, session_date")
        .eq("class_id", selectedClassId)
        .eq("session_number", sessionNumber);

      const evalPromise = supabase
        .from("athlete_curriculum_assessments")
        .select("athlete_id, mastery_score, note")
        .eq("class_id", selectedClassId)
        .eq("eval_date", sessionDate);

      const closurePromise = recordedBy
        ? fetch(
            `/api/coach/sessions/close?actorProfileId=${encodeURIComponent(
              recordedBy
            )}&classId=${encodeURIComponent(selectedClassId)}`
          ).then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null);

      const [attRes, evalRes, closureData] = await Promise.all([
        attPromise,
        evalPromise,
        closurePromise,
      ]);

      const nextAtt: Record<string, AttendanceStatus> = {};
      if (!attRes.error && attRes.data) {
        for (const row of attRes.data as Array<{
          athlete_id: string;
          status: AttendanceStatus;
          session_date?: string | null;
        }>) {
          nextAtt[row.athlete_id] = row.status;
        }
      }
      setAttendanceMap(nextAtt);

      const nextScores: Record<string, number> = {};
      const nextNotes: Record<string, string> = {};
      if (!evalRes.error && evalRes.data) {
        for (const row of evalRes.data as Array<{
          athlete_id: string;
          mastery_score: number | null;
          note: string | null;
        }>) {
          if (row.mastery_score) nextScores[row.athlete_id] = row.mastery_score;
          if (row.note) nextNotes[row.athlete_id] = row.note;
        }
      }
      setEvalScoreMap(nextScores);
      setEvalNoteMap(nextNotes);

      if (closureData?.closures && Array.isArray(closureData.closures)) {
        setClosures(closureData.closures as SessionClosure[]);
      }
    } catch {
      setFeedback({ type: "err", text: "خطا در بارگذاری اطلاعات جلسه." });
    } finally {
      setLoadingSession(false);
    }
  }, [selectedClassId, sessionNumber, sessionDate, recordedBy]);

  useEffect(() => {
    void loadSessionData();
  }, [loadSessionData]);

  function markAllPresent() {
    if (isCurrentLocked) return;
    const next: Record<string, AttendanceStatus> = {};
    for (const a of roster) next[a.athlete_id] = "present";
    setAttendanceMap(next);
  }

  async function handleSaveAttendance() {
    if (!selectedClassId || isCurrentLocked || roster.length === 0) return;
    setSavingAttendance(true);
    setFeedback(null);

    try {
      const rows = roster.map((a) => ({
        class_id: selectedClassId,
        athlete_id: a.athlete_id,
        session_number: sessionNumber,
        session_date: sessionDate,
        status: attendanceMap[a.athlete_id] || "present",
        recorded_by: recordedBy,
      }));

      // حذف رکوردهای قبلی همین جلسه و درج یکجا برای جلوگیری از تکرار
      await supabase
        .from("attendance")
        .delete()
        .eq("class_id", selectedClassId)
        .eq("session_number", sessionNumber);

      const { error } = await supabase.from("attendance").insert(rows);
      if (error) {
        setFeedback({
          type: "err",
          text: `خطا در ذخیره حضور و غیاب: ${error.message}`,
        });
      } else {
        setFeedback({
          type: "ok",
          text: `حضور و غیاب جلسه ${sessionNumber.toLocaleString("fa-IR")} با موفقیت ذخیره شد.`,
        });
      }
    } finally {
      setSavingAttendance(false);
    }
  }

  async function handleSaveAssessments() {
    if (!selectedClassId || isCurrentLocked) return;
    const scoredAthletes = roster.filter((a) => (evalScoreMap[a.athlete_id] || 0) > 0);
    if (scoredAthletes.length === 0) {
      setFeedback({
        type: "warn",
        text: "ابتدا حداقل برای یک ورزشکار امتیاز فنی (۱ تا ۵) انتخاب کنید.",
      });
      return;
    }

    setSavingEval(true);
    setFeedback(null);

    try {
      const rows = scoredAthletes.map((a) => ({
        athlete_id: a.athlete_id,
        class_id: selectedClassId,
        coach_id: recordedBy,
        eval_period: `session_${sessionNumber}`,
        mastery_score: evalScoreMap[a.athlete_id],
        eval_date: sessionDate,
        note: evalNoteMap[a.athlete_id]?.trim() || null,
      }));

      const { error } = await supabase
        .from("athlete_curriculum_assessments")
        .insert(rows);

      if (error) {
        setFeedback({
          type: "err",
          text: `خطا در ذخیره ارزیابی فنی: ${error.message}`,
        });
      } else {
        setFeedback({
          type: "ok",
          text: `ارزیابی فنی ${scoredAthletes.length.toLocaleString("fa-IR")} ورزشکار ذخیره شد.`,
        });
      }
    } finally {
      setSavingEval(false);
    }
  }

  async function handleCloseSession(force = false) {
    if (!selectedClassId || !recordedBy || isCurrentLocked) return;
    setClosingSession(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/coach/sessions/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: recordedBy,
          classId: selectedClassId,
          sessionNumber,
          sessionDate,
          summaryNote: summaryNote.trim() || null,
          force,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 422 && data.requiresConfirmation) {
        setPendingForceWarnings(data.warnings || [data.error]);
        setFeedback({
          type: "warn",
          text: data.error || "برخی اطلاعات جلسه هنوز ثبت نشده است.",
        });
        return;
      }

      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data.error || "خطا در بستن پرونده جلسه.",
        });
        return;
      }

      setPendingForceWarnings([]);
      setSummaryNote("");
      if (data.closure) {
        setClosures((prev) => [
          ...prev.filter((c) => c.session_number !== sessionNumber),
          data.closure as SessionClosure,
        ]);
      }

      const nextNum = Number(data.nextSessionNumber || sessionNumber + 1);
      setFeedback({
        type: "ok",
        text: `پرونده جلسه ${sessionNumber.toLocaleString("fa-IR")} بسته و قفل شد. آماده ورود به جلسه ${nextNum.toLocaleString("fa-IR")}.`,
      });
      setSessionNumber(nextNum);
    } catch {
      setFeedback({ type: "err", text: "خطا در ارتباط با سرور." });
    } finally {
      setClosingSession(false);
    }
  }

  if (coachClasses.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-xs text-slate-500">
        هنوز کلاسی به حساب مربیگری شما اختصاص داده نشده است.
      </div>
    );
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4"
    >
      {/* هدر اصلی: انتخاب کلاس و شماره جلسه */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value);
              setSessionNumber(1);
            }}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-extrabold text-slate-900"
          >
            {coachClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs">
            <span className="font-bold text-slate-600">جلسه:</span>
            <select
              value={sessionNumber}
              onChange={(e) => setSessionNumber(Number(e.target.value))}
              className="bg-transparent font-black text-slate-900 focus:outline-none"
            >
              {Array.from({ length: 24 }, (_, i) => i + 1).map((num) => (
                <option key={num} value={num}>
                  {num.toLocaleString("fa-IR")}{" "}
                  {lockedSessionsSet.has(num) ? "🔒" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isCurrentLocked ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-[11px] font-bold text-rose-800">
              <Lock className="h-3.5 w-3.5" />
              پرونده جلسه بسته و قفل است
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-bold text-emerald-800">
              <Unlock className="h-3.5 w-3.5" />
              جلسه باز و قابل ثبت
            </span>
          )}
        </div>
      </div>

      {/* پیام‌های وضعیت */}
      {feedback && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : feedback.type === "warn"
              ? "border-amber-200 bg-amber-50 text-amber-900"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-1.5">
            {feedback.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>

          {pendingForceWarnings.length > 0 && !isCurrentLocked && (
            <button
              type="button"
              onClick={() => handleCloseSession(true)}
              disabled={closingSession}
              className="rounded-lg bg-amber-700 px-3 py-1 text-[11px] font-bold text-white hover:bg-amber-800"
            >
              با این حال پرونده بسته شود
            </button>
          )}
        </div>
      )}

      {/* نوار اقدام سریع */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isCurrentLocked || loadingSession}
            onClick={markAllPresent}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
            همه حاضر
          </button>

          <button
            type="button"
            disabled={isCurrentLocked || savingAttendance || loadingSession}
            onClick={handleSaveAttendance}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingAttendance ? "در حال ذخیره..." : "ذخیره حضور و غیاب"}
          </button>

          <button
            type="button"
            disabled={isCurrentLocked || savingEval || loadingSession}
            onClick={handleSaveAssessments}
            className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            <Star className="h-3.5 w-3.5" />
            {savingEval ? "در حال ذخیره..." : "ذخیره ارزیابی فنی"}
          </button>
        </div>

        <button
          type="button"
          disabled={isCurrentLocked || closingSession || !recordedBy}
          onClick={() => handleCloseSession(false)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-rose-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
        >
          <Lock className="h-3.5 w-3.5" />
          <span>
            {closingSession
              ? "در حال بستن پرونده..."
              : "ثبت نهایی و بستن پرونده جلسه"}
          </span>
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* لیست ورزشکاران کلاس: حضورغیاب + ارزیابی سریع */}
      {loadingSession ? (
        <p className="py-6 text-center text-xs text-slate-400">
          در حال بارگذاری لیست کلاس...
        </p>
      ) : roster.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-400">
          ورزشکار فعالی در این کلاس ثبت نشده است.
        </p>
      ) : (
        <div className="space-y-2">
          {roster.map((athlete) => {
            const st = attendanceMap[athlete.athlete_id] || "present";
            const score = evalScoreMap[athlete.athlete_id] || 0;
            const avatar = resolveMediaUrl(avatarsById[athlete.athlete_id]);

            return (
              <div
                key={athlete.athlete_id}
                className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <button
                  type="button"
                  onClick={() =>
                    onOpenAthlete({
                      id: athlete.athlete_id,
                      name: athlete.full_name,
                    })
                  }
                  className="flex items-center gap-2.5 text-right hover:opacity-80"
                >
                  {avatar ? (
                    <img
                      src={avatar}
                      alt={athlete.full_name}
                      className="h-9 w-9 rounded-full object-cover border border-slate-300"
                    />
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-xs font-black text-amber-300">
                      {athlete.full_name.charAt(0)}
                    </div>
                  )}
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">
                      {athlete.full_name}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      امتیاز کل: {athlete.current_overall_rating || 0} • غیبت
                      ۱۴ روزه: {athlete.recent_absences_14d || 0}
                    </div>
                  </div>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {/* دکمه‌های حضور و غیاب */}
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
                    {(
                      [
                        { k: "present", l: "حاضر", c: "bg-emerald-600 text-white" },
                        { k: "late", l: "تأخیر", c: "bg-amber-500 text-white" },
                        { k: "absent", l: "غایب", c: "bg-rose-600 text-white" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.k}
                        type="button"
                        disabled={isCurrentLocked}
                        onClick={() =>
                          setAttendanceMap((prev) => ({
                            ...prev,
                            [athlete.athlete_id]: opt.k,
                          }))
                        }
                        className={`rounded-md px-2.5 py-1 transition ${
                          st === opt.k
                            ? opt.c
                            : "text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {opt.l}
                      </button>
                    ))}
                  </div>

                  {/* امتیاز سریع ارزیابی فنی ۱ تا ۵ */}
                  <select
                    disabled={isCurrentLocked}
                    value={score}
                    onChange={(e) =>
                      setEvalScoreMap((prev) => ({
                        ...prev,
                        [athlete.athlete_id]: Number(e.target.value),
                      }))
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 disabled:opacity-50"
                  >
                    <option value={0}>ارزیابی فنی —</option>
                    <option value={1}>۱ (نیاز به تمرین)</option>
                    <option value={2}>۲ (متوسط)</option>
                    <option value={3}>۳ (خوب)</option>
                    <option value={4}>۴ (خیلی خوب)</option>
                    <option value={5}>۵ (عالی)</option>
                  </select>

                  <input
                    type="text"
                    disabled={isCurrentLocked}
                    value={evalNoteMap[athlete.athlete_id] || ""}
                    onChange={(e) =>
                      setEvalNoteMap((prev) => ({
                        ...prev,
                        [athlete.athlete_id]: e.target.value,
                      }))
                    }
                    placeholder="نکته فنی..."
                    className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] disabled:opacity-50"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* منوی جمع‌شونده برای موارد غیرضروری و سوابق */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50">
        <button
          type="button"
          onClick={() => setShowExtraTools((prev) => !prev)}
          className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
        >
          <span className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-slate-500" />
            ابزارهای تکمیلی کلاس (تاریخ، یادداشت جلسه و سوابق جلسات بسته‌شده)
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform ${
              showExtraTools ? "rotate-180" : ""
            }`}
          />
        </button>

        {showExtraTools && (
          <div className="border-t border-slate-200 p-3.5 space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  تاریخ جلسه (میلادی برای ثبت دیتابیس)
                </label>
                <input
                  type="date"
                  disabled={isCurrentLocked}
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600">
                  خلاصه و گزارش جلسه (هنگام بستن پرونده ذخیره می‌شود)
                </label>
                <input
                  type="text"
                  disabled={isCurrentLocked}
                  value={summaryNote}
                  onChange={(e) => setSummaryNote(e.target.value)}
                  placeholder="مثلاً: مرور دریبل دست چپ و لی‌آپ..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            {closures.length > 0 && (
              <div>
                <div className="mb-1.5 text-[11px] font-bold text-slate-600">
                  جلسات بسته‌شده این کلاس:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {closures.map((c) => (
                    <span
                      key={c.session_number}
                      className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800"
                    >
                      <Lock className="h-3 w-3 text-rose-700" />
                      جلسه {c.session_number.toLocaleString("fa-IR")}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
