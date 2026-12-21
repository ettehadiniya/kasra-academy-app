"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { resolveMediaUrl } from "@/lib/media";
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Check,
  Clock,
  X,
  AlertCircle,
  Loader2,
  BookOpen,
  BarChart3,
  UserCheck,
  User,
  CalendarDays,
} from "lucide-react";

export interface CoachClassItem {
  id: string;
  class_code: string;
  title: string;
}

export interface CoachBriefingRow {
  athlete_id: string;
  full_name: string;
  class_id: string;
  class_code: string;
  current_overall_rating: number;
  readiness_status: string;
  recent_absences_14d: number;
}

type AttendanceStatus = "present" | "late" | "absent";

interface CoachCourtPanelProps {
  coachClasses: CoachClassItem[];
  briefing: CoachBriefingRow[];
  avatarsById: Record<string, string | null>;
  recordedBy: string | null;
  onOpenAthlete: (athlete: { id: string; name: string }) => void;
}

function getTodayIso(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function toJalaliReadable(isoDate: string): string {
  if (!isoDate) return "—";
  try {
    const d = new Date(`${isoDate}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) return isoDate;
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(d);
  } catch {
    return isoDate;
  }
}

function toJalaliNumeric(isoDate: string): string {
  if (!isoDate) return "";
  try {
    const d = new Date(`${isoDate}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("en-US-u-ca-persian", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .format(d)
      .replace(/\s*AP$/i, "");
  } catch {
    return "";
  }
}

function PlayerAvatar({
  name,
  avatarUrl,
}: {
  name: string;
  avatarUrl?: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const resolvedUrl = resolveMediaUrl(avatarUrl);

  useEffect(() => {
    setFailed(false);
  }, [resolvedUrl]);

  if (resolvedUrl && !failed) {
    return (
      <img
        src={resolvedUrl}
        alt={name}
        onError={() => setFailed(true)}
        className="h-11 w-11 shrink-0 rounded-full object-cover object-top border border-slate-200 bg-slate-100"
      />
    );
  }

  return (
    <div className="h-11 w-11 shrink-0 rounded-full bg-slate-900 text-amber-300 text-sm font-black flex items-center justify-center">
      {name.trim().charAt(0) || "ب"}
    </div>
  );
}

export default function CoachCourtPanel({
  coachClasses,
  briefing,
  avatarsById,
  recordedBy,
  onOpenAthlete,
}: CoachCourtPanelProps) {
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [sessionNumber, setSessionNumber] = useState<number>(1);
  const [sessionDate, setSessionDate] = useState<string>(() => getTodayIso());
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, AttendanceStatus>
  >({});
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [savingMap, setSavingMap] = useState<Record<string, boolean>>({});
  const [bulkSaving, setBulkSaving] = useState(false);
  const [showOnlyUnmarked, setShowOnlyUnmarked] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const contextKeyRef = useRef<string>("");

  useEffect(() => {
    if (coachClasses.length === 1 && !selectedClassId) {
      setSelectedClassId(coachClasses[0].id);
    } else if (
      selectedClassId &&
      !coachClasses.some((c) => c.id === selectedClassId)
    ) {
      setSelectedClassId("");
    }
  }, [coachClasses, selectedClassId]);

  const selectedClass = useMemo(
    () => coachClasses.find((c) => c.id === selectedClassId) || null,
    [coachClasses, selectedClassId]
  );

  useEffect(() => {
    const currentKey = selectedClassId
      ? `${selectedClassId}::${sessionNumber}::${recordedBy ?? ""}`
      : "";
    contextKeyRef.current = currentKey;
    return () => {
      if (contextKeyRef.current === currentKey) {
        contextKeyRef.current = "";
      }
    };
  }, [selectedClassId, sessionNumber, recordedBy]);

  useEffect(() => {
    const actorId = recordedBy;
    if (!selectedClassId || !actorId) {
      setAttendanceMap({});
      setSavingMap({});
      setBulkSaving(false);
      setAttendanceLoading(false);
      setErrorMsg(null);
      setInfoMsg(null);
      setShowOnlyUnmarked(false);
      return;
    }

    let mounted = true;
    const controller = new AbortController();

    async function loadSessionAttendance() {
      setAttendanceLoading(true);
      setAttendanceMap({});
      setSavingMap({});
      setBulkSaving(false);
      setErrorMsg(null);
      setInfoMsg(null);
      setShowOnlyUnmarked(false);

      try {
        const res = await fetch(
          `/api/coach/session-records?actorProfileId=${encodeURIComponent(
            actorId
          )}&class_id=${encodeURIComponent(
            selectedClassId
          )}&session_number=${encodeURIComponent(String(sessionNumber))}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data?.error || `خطا در دریافت حضوروغیاب قبلی (کد ${res.status})`
          );
        }

        if (!mounted || controller.signal.aborted) return;

        const nextMap: Record<string, AttendanceStatus> = {};
        let existingDate: string | null = null;
        const rows = Array.isArray(data?.attendance) ? data.attendance : [];
        for (const row of rows as {
          athlete_id?: string;
          status?: string;
          session_date?: string | null;
        }[]) {
          if (
            row.athlete_id &&
            (row.status === "present" ||
              row.status === "late" ||
              row.status === "absent")
          ) {
            nextMap[row.athlete_id] = row.status;
          }
          if (!existingDate && row.session_date) {
            existingDate = String(row.session_date).slice(0, 10);
          }
        }
        setAttendanceMap(nextMap);
        setSessionDate(existingDate || getTodayIso());
      } catch (err: unknown) {
        if (!mounted || controller.signal.aborted) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "خطا در دریافت حضوروغیاب قبلی."
        );
      } finally {
        if (mounted && !controller.signal.aborted) {
          setAttendanceLoading(false);
        }
      }
    }

    void loadSessionAttendance();
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [selectedClassId, sessionNumber, recordedBy]);

  const classAthletes = useMemo(() => {
    if (!selectedClassId) return [];
    const deduped = new Map<string, CoachBriefingRow>();
    for (const row of briefing) {
      if (row.class_id === selectedClassId && !deduped.has(row.athlete_id)) {
        deduped.set(row.athlete_id, row);
      }
    }
    return Array.from(deduped.values()).sort((a, b) =>
      a.full_name.localeCompare(b.full_name, "fa")
    );
  }, [briefing, selectedClassId]);

  const visibleAthletes = useMemo(() => {
    if (!showOnlyUnmarked) return classAthletes;
    return classAthletes.filter((a) => !attendanceMap[a.athlete_id]);
  }, [classAthletes, attendanceMap, showOnlyUnmarked]);

  const stats = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    for (const a of classAthletes) {
      const st = attendanceMap[a.athlete_id];
      if (st === "present") present += 1;
      else if (st === "late") late += 1;
      else if (st === "absent") absent += 1;
    }
    const unmarked = Math.max(0, classAthletes.length - (present + late + absent));
    return { present, late, absent, unmarked };
  }, [classAthletes, attendanceMap]);

  async function handleSetAttendance(
    row: CoachBriefingRow,
    status: AttendanceStatus
  ) {
    if (!selectedClassId || savingMap[row.athlete_id] || bulkSaving) return;

    const actorId = recordedBy;
    if (!actorId) {
      setErrorMsg(
        "شناسه مربی یافت نشد یا در حالت دمو هستید. لطفاً با حساب واقعی مربی وارد شوید."
      );
      return;
    }

    const previousStatus = attendanceMap[row.athlete_id];
    if (previousStatus === status) return;

    const requestKey = `${selectedClassId}::${sessionNumber}::${actorId}`;
    setErrorMsg(null);
    setInfoMsg(null);
    setAttendanceMap((prev) => ({
      ...prev,
      [row.athlete_id]: status,
    }));
    setSavingMap((prev) => ({
      ...prev,
      [row.athlete_id]: true,
    }));

    try {
      const res = await fetch("/api/coach/session-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "attendance",
          actorProfileId: actorId,
          class_id: selectedClassId,
          athlete_id: row.athlete_id,
          session_number: sessionNumber,
          session_date: sessionDate || getTodayIso(),
          session_date_jalali: toJalaliNumeric(sessionDate || getTodayIso()),
          status,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error ||
            `خطا در ثبت وضعیت ${row.full_name} (کد ${res.status})`
        );
      }
    } catch (err: unknown) {
      if (contextKeyRef.current === requestKey) {
        setAttendanceMap((prev) => {
          const next = { ...prev };
          if (previousStatus) next[row.athlete_id] = previousStatus;
          else delete next[row.athlete_id];
          return next;
        });
        setErrorMsg(
          err instanceof Error
            ? err.message
            : `خطا در ثبت وضعیت ${row.full_name}.`
        );
      }
    } finally {
      if (contextKeyRef.current === requestKey) {
        setSavingMap((prev) => {
          const next = { ...prev };
          delete next[row.athlete_id];
          return next;
        });
      }
    }
  }

  async function handleMarkUnmarkedPresent() {
    if (!selectedClassId || bulkSaving || attendanceLoading) return;

    const actorId = recordedBy;
    if (!actorId) {
      setErrorMsg(
        "شناسه مربی یافت نشد یا در حالت دمو هستید. لطفاً با حساب واقعی مربی وارد شوید."
      );
      return;
    }

    const unmarkedRows = classAthletes.filter(
      (a) => !attendanceMap[a.athlete_id]
    );
    if (unmarkedRows.length === 0) return;

    const ok = window.confirm(
      `آیا همهٔ ${unmarkedRows.length.toLocaleString("fa-IR")} بازیکن ثبت‌نشده در جلسه ${sessionNumber.toLocaleString("fa-IR")} (${toJalaliReadable(sessionDate)}) به‌عنوان «حاضر» ثبت شوند؟`
    );
    if (!ok) return;

    const requestKey = `${selectedClassId}::${sessionNumber}::${actorId}`;
    setErrorMsg(null);
    setInfoMsg(null);
    setBulkSaving(true);

    try {
      const res = await fetch("/api/coach/session-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "attendance_bulk",
          actorProfileId: actorId,
          class_id: selectedClassId,
          session_number: sessionNumber,
          session_date: sessionDate || getTodayIso(),
          session_date_jalali: toJalaliNumeric(sessionDate || getTodayIso()),
          records: unmarkedRows.map((a) => ({
            athlete_id: a.athlete_id,
            status: "present",
          })),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data?.error || `خطا در ثبت دسته‌جمعی حضور (کد ${res.status})`
        );
      }

      if (contextKeyRef.current !== requestKey) return;

      const savedIds: string[] = Array.isArray(data?.savedAthleteIds)
        ? data.savedAthleteIds
        : unmarkedRows.map((a) => a.athlete_id);

      setAttendanceMap((prev) => {
        const next = { ...prev };
        for (const id of savedIds) {
          next[id] = "present";
        }
        return next;
      });
      setShowOnlyUnmarked(false);
      setInfoMsg(
        `${savedIds.length.toLocaleString("fa-IR")} بازیکن ثبت‌نشده با وضعیت «حاضر» ذخیره شدند.`
      );
    } catch (err: unknown) {
      if (contextKeyRef.current === requestKey) {
        setErrorMsg(
          err instanceof Error ? err.message : "خطا در ثبت دسته‌جمعی حضور."
        );
      }
    } finally {
      if (contextKeyRef.current === requestKey) {
        setBulkSaving(false);
      }
    }
  }

  if (!selectedClass) {
    return (
      <div dir="rtl" className="space-y-4">
        <section className="rounded-2xl bg-white p-4 sm:p-5 shadow-sm border border-slate-200 space-y-3.5">
          <div>
            <h2 className="text-base font-black text-slate-900">
              انتخاب کلاس برای شروع جلسه
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ابتدا کلاس مورد نظر را لمس کنید تا فقط بازیکنان همان کلاس با دکمه‌های بزرگ نمایش داده شوند.
            </p>
          </div>

          {coachClasses.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600 text-center">
              هنوز کلاسی به حساب مربیگری شما اختصاص داده نشده است.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {coachClasses.map((cls) => {
                const uniqueIds = new Set(
                  briefing
                    .filter((b) => b.class_id === cls.id)
                    .map((b) => b.athlete_id)
                );
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => setSelectedClassId(cls.id)}
                    className="min-h-[82px] rounded-2xl bg-slate-900 hover:bg-rose-900 active:scale-[0.99] text-white p-4 flex items-center justify-between gap-3 text-right shadow-sm transition"
                  >
                    <div className="space-y-1">
                      <div className="text-sm sm:text-base font-black">
                        {cls.title}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-amber-300 font-bold">
                        <span>کد {cls.class_code}</span>
                        <span className="text-white/40">•</span>
                        <span className="text-slate-200">
                          {uniqueIds.size.toLocaleString("fa-IR")} بازیکن
                        </span>
                      </div>
                    </div>
                    <ChevronLeft className="h-6 w-6 shrink-0 text-amber-300" />
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Link
            href="/dashboard/coach"
            className="min-h-[56px] rounded-2xl bg-white hover:border-rose-300 border border-slate-200 px-4 py-3 flex items-center justify-between gap-2 text-slate-900 shadow-sm transition"
          >
            <div className="flex items-center gap-2.5">
              <BookOpen className="h-5 w-5 text-rose-800 shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold">
                ثبت محتوای جلسه و ارزیابی فنی
              </span>
            </div>
            <ChevronLeft className="h-4 w-4 text-slate-400 shrink-0" />
          </Link>

          <Link
            href="/dashboard/analytics"
            className="min-h-[56px] rounded-2xl bg-white hover:border-rose-300 border border-slate-200 px-4 py-3 flex items-center justify-between gap-2 text-slate-900 shadow-sm transition"
          >
            <div className="flex items-center gap-2.5">
              <BarChart3 className="h-5 w-5 text-slate-700 shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold">
                تحلیل کلاس و تأیید تکالیف
              </span>
            </div>
            <ChevronLeft className="h-4 w-4 text-slate-400 shrink-0" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-3.5">
      <section className="rounded-2xl bg-slate-900 text-white p-4 shadow-md space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-amber-300">
              کد کلاس {selectedClass.class_code} •{" "}
              {classAthletes.length.toLocaleString("fa-IR")} بازیکن
            </div>
            <h2 className="text-base sm:text-lg font-black truncate">
              {selectedClass.title}
            </h2>
          </div>

          {coachClasses.length > 1 && (
            <button
              type="button"
              onClick={() => setSelectedClassId("")}
              className="min-h-[44px] shrink-0 inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 px-3.5 text-xs font-black text-white transition"
            >
              <ChevronRight className="h-4 w-4" />
              <span>تغییر کلاس</span>
            </button>
          )}
        </div>

        {/* انتخاب شماره جلسه */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="جلسه قبلی"
            disabled={sessionNumber <= 1}
            onClick={() => setSessionNumber((s) => Math.max(1, s - 1))}
            className="h-12 w-12 shrink-0 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-35 flex items-center justify-center transition"
          >
            <Minus className="h-5 w-5" />
          </button>

          <select
            value={sessionNumber}
            onChange={(e) => setSessionNumber(Number(e.target.value))}
            className="h-12 flex-1 rounded-xl bg-white text-slate-900 text-center text-sm sm:text-base font-black outline-none"
          >
            {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                جلسه {n.toLocaleString("fa-IR")} از ۲۴
              </option>
            ))}
          </select>

          <button
            type="button"
            aria-label="جلسه بعدی"
            disabled={sessionNumber >= 24}
            onClick={() => setSessionNumber((s) => Math.min(24, s + 1))}
            className="h-12 w-12 shrink-0 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-35 flex items-center justify-center transition"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>

        {/* انتخاب تاریخ جلسه */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/10 border border-white/15 px-3 py-2">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
            <CalendarDays className="h-4 w-4 shrink-0" />
            <span>تاریخ جلسه:</span>
            <span className="text-white">{toJalaliReadable(sessionDate)}</span>
          </div>
          <input
            type="date"
            value={sessionDate}
            onChange={(e) => setSessionDate(e.target.value || getTodayIso())}
            className="rounded-lg bg-white text-slate-900 px-2.5 py-1.5 text-xs font-bold outline-none"
            aria-label="تاریخ برگزاری جلسه"
          />
        </div>

        <Link
          href={`/dashboard/coach?classId=${selectedClass.id}&session=${sessionNumber}&date=${encodeURIComponent(
            sessionDate
          )}`}
          className="min-h-[48px] w-full rounded-xl bg-rose-700 hover:bg-rose-600 text-white px-4 flex items-center justify-between gap-2 text-xs sm:text-sm font-black transition"
        >
          <span className="inline-flex items-center gap-2">
            <BookOpen className="h-4 w-4 shrink-0 text-amber-300" />
            <span>
              ثبت محتوای جلسه {sessionNumber.toLocaleString("fa-IR")} و ارزیابی
              فنی
            </span>
          </span>
          <ChevronLeft className="h-5 w-5 shrink-0" />
        </Link>
      </section>

      {!recordedBy && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-bold text-amber-900 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>
            در حالت دمو یا بدون شناسه کاربری، امکان ثبت حضوروغیاب وجود ندارد.
          </span>
        </div>
      )}

      <section className="rounded-2xl bg-white p-3.5 shadow-sm border border-slate-200 space-y-3">
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="rounded-xl bg-emerald-50 border border-emerald-100 py-2">
            <div className="text-base font-black text-emerald-700">
              {stats.present.toLocaleString("fa-IR")}
            </div>
            <div className="text-[10px] font-bold text-emerald-800">حاضر</div>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-100 py-2">
            <div className="text-base font-black text-amber-700">
              {stats.late.toLocaleString("fa-IR")}
            </div>
            <div className="text-[10px] font-bold text-amber-800">تأخیر</div>
          </div>
          <div className="rounded-xl bg-rose-50 border border-rose-100 py-2">
            <div className="text-base font-black text-rose-700">
              {stats.absent.toLocaleString("fa-IR")}
            </div>
            <div className="text-[10px] font-bold text-rose-800">غایب</div>
          </div>
          <div className="rounded-xl bg-slate-100 border border-slate-200 py-2">
            <div className="text-base font-black text-slate-800">
              {stats.unmarked.toLocaleString("fa-IR")}
            </div>
            <div className="text-[10px] font-bold text-slate-600">مانده</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowOnlyUnmarked(false)}
            className={`min-h-[44px] flex-1 rounded-xl text-xs font-black border transition ${
              !showOnlyUnmarked
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-slate-50 text-slate-700 border-slate-200"
            }`}
          >
            همه ({classAthletes.length.toLocaleString("fa-IR")})
          </button>

          <button
            type="button"
            onClick={() => setShowOnlyUnmarked(true)}
            className={`min-h-[44px] flex-1 rounded-xl text-xs font-black border transition ${
              showOnlyUnmarked
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-slate-50 text-slate-700 border-slate-200"
            }`}
          >
            ثبت‌نشده ({stats.unmarked.toLocaleString("fa-IR")})
          </button>

          {stats.unmarked > 0 && (
            <button
              type="button"
              disabled={bulkSaving || attendanceLoading}
              onClick={handleMarkUnmarkedPresent}
              className="min-h-[44px] w-full sm:w-auto sm:px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 transition"
            >
              {bulkSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserCheck className="h-4 w-4" />
              )}
              <span>ثبت «حاضر» برای همهٔ ثبت‌نشده‌ها</span>
            </button>
          )}
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-800 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {infoMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <Check className="h-4 w-4 shrink-0" />
          <span>{infoMsg}</span>
        </div>
      )}

      {attendanceLoading ? (
        <div className="rounded-2xl bg-white border border-slate-200 py-10 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>در حال بارگذاری لیست حضوروغیاب جلسه...</span>
        </div>
      ) : classAthletes.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center text-xs font-bold text-slate-500">
          هنوز ورزشکاری در این کلاس ثبت نشده است.
        </div>
      ) : visibleAthletes.length === 0 ? (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2">
          <div className="text-sm font-black text-emerald-900">
            حضوروغیاب همهٔ بازیکنان این جلسه ثبت شده است.
          </div>
          <button
            type="button"
            onClick={() => setShowOnlyUnmarked(false)}
            className="text-xs font-bold text-emerald-800 underline"
          >
            نمایش دوبارهٔ همهٔ بازیکنان
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleAthletes.map((row) => {
            const currentStatus = attendanceMap[row.athlete_id];
            const isSaving = Boolean(savingMap[row.athlete_id]);

            return (
              <div
                key={row.athlete_id}
                className={`rounded-2xl bg-white p-3.5 border shadow-sm space-y-3 transition ${
                  currentStatus === "present"
                    ? "border-emerald-300"
                    : currentStatus === "late"
                    ? "border-amber-300"
                    : currentStatus === "absent"
                    ? "border-rose-300"
                    : "border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAthlete({
                        id: row.athlete_id,
                        name: row.full_name,
                      })
                    }
                    className="flex items-center gap-3 min-w-0 text-right"
                  >
                    <PlayerAvatar
                      name={row.full_name}
                      avatarUrl={avatarsById[row.athlete_id]}
                    />
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-black text-slate-900 truncate">
                        {row.full_name}
                      </div>
                      {row.readiness_status !== "optimal" && (
                        <span className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span>احتیاط فشار تمرینی</span>
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isSaving && (
                      <Loader2 className="h-4 w-4 animate-spin text-slate-400 shrink-0" />
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onOpenAthlete({
                          id: row.athlete_id,
                          name: row.full_name,
                        })
                      }
                      className="min-h-[42px] inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 text-xs font-bold text-slate-700 transition"
                    >
                      <User className="h-3.5 w-3.5" />
                      <span>پرونده</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    disabled={isSaving || bulkSaving}
                    onClick={() => handleSetAttendance(row, "present")}
                    className={`min-h-[54px] rounded-xl text-sm font-black inline-flex items-center justify-center gap-1.5 border transition active:scale-[0.98] disabled:opacity-60 ${
                      currentStatus === "present"
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                        : "bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                    }`}
                  >
                    <Check className="h-4 w-4 shrink-0" />
                    <span>حاضر</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving || bulkSaving}
                    onClick={() => handleSetAttendance(row, "late")}
                    className={`min-h-[54px] rounded-xl text-sm font-black inline-flex items-center justify-center gap-1.5 border transition active:scale-[0.98] disabled:opacity-60 ${
                      currentStatus === "late"
                        ? "bg-amber-500 text-white border-amber-500 shadow-sm"
                        : "bg-amber-50/70 text-amber-800 border-amber-200 hover:bg-amber-100"
                    }`}
                  >
                    <Clock className="h-4 w-4 shrink-0" />
                    <span>تأخیر</span>
                  </button>

                  <button
                    type="button"
                    disabled={isSaving || bulkSaving}
                    onClick={() => handleSetAttendance(row, "absent")}
                    className={`min-h-[54px] rounded-xl text-sm font-black inline-flex items-center justify-center gap-1.5 border transition active:scale-[0.98] disabled:opacity-60 ${
                      currentStatus === "absent"
                        ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                        : "bg-rose-50/70 text-rose-800 border-rose-200 hover:bg-rose-100"
                    }`}
                  >
                    <X className="h-4 w-4 shrink-0" />
                    <span>غایب</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Link
        href="/dashboard/analytics"
        className="min-h-[50px] rounded-2xl bg-white border border-slate-200 hover:border-rose-300 px-4 flex items-center justify-between text-xs font-extrabold text-slate-700 transition"
      >
        <span className="inline-flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-rose-800" />
          <span>گزارش تحلیلی کلاس و تأیید تکالیف</span>
        </span>
        <ChevronLeft className="h-4 w-4 text-slate-400" />
      </Link>
    </div>
  );
}
