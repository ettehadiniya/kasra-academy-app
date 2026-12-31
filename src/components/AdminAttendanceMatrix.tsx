"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  AlertTriangle,
  CalendarCheck2,
  Download,
  Loader2,
  Search,
  Users,
  X,
} from "lucide-react";

interface AdminAttendanceMatrixProps {
  actorProfileId?: string;
  initialClassId?: string;
}

interface ClassOption {
  id: string;
  class_code: string;
  title: string;
  level_id: number | null;
}

interface AthleteItem {
  id: string;
  full_name: string;
}

interface AttendanceRecord {
  id: string;
  athlete_id: string;
  class_id: string | null;
  session_number: number;
  status: string;
  session_date?: string | null;
  session_date_jalali?: string | null;
  note?: string | null;
}

type NormalizedStatus = "present" | "late" | "absent";
type FilterMode = "all" | "alerts" | "high_absent" | "high_late";

function normalizeStatus(raw?: string | null): NormalizedStatus {
  const s = String(raw || "").trim().toLowerCase();
  if (["present", "حاضر", "on_time"].includes(s)) return "present";
  if (["late", "تأخیر", "تاخیر"].includes(s)) return "late";
  return "absent";
}

function toJalaliShort(row?: AttendanceRecord): string {
  if (row?.session_date_jalali) return row.session_date_jalali;
  if (!row?.session_date) return "";
  try {
    const dt = new Date(`${row.session_date.slice(0, 10)}T12:00:00Z`);
    if (Number.isNaN(dt.getTime())) return row.session_date.slice(0, 10);
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      month: "2-digit",
      day: "2-digit",
    }).format(dt);
  } catch {
    return row.session_date.slice(0, 10);
  }
}

export default function AdminAttendanceMatrix({
  initialClassId,
}: AdminAttendanceMatrixProps) {
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>(
    initialClassId || ""
  );
  const [athletes, setAthletes] = useState<AthleteItem[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [maxSession, setMaxSession] = useState<number>(24);

  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingMatrix, setLoadingMatrix] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [selectedSession, setSelectedSession] = useState<number | null>(null);
  const [selectedCell, setSelectedCell] = useState<{
    athleteName: string;
    sessionNumber: number;
    record?: AttendanceRecord;
  } | null>(null);

  // بارگذاری لیست کلاس‌ها
  useEffect(() => {
    let cancelled = false;
    async function loadClasses() {
      setLoadingClasses(true);
      try {
        const { data, error } = await supabase
          .from("classes")
          .select("id, class_code, title, level_id")
          .order("class_code");

        if (cancelled) return;
        if (error) {
          setErrorMsg(`خطا در دریافت کلاس‌ها: ${error.message}`);
          return;
        }

        const list = ((data ?? []) as ClassOption[]).sort((a, b) =>
          String(a.class_code || "").localeCompare(
            String(b.class_code || ""),
            "fa",
            { numeric: true }
          )
        );
        setClasses(list);

        if (list.length > 0) {
          setSelectedClassId((prev) => {
            if (prev && list.some((c) => c.id === prev)) return prev;
            if (initialClassId && list.some((c) => c.id === initialClassId)) {
              return initialClassId;
            }
            return list[0].id;
          });
        }
      } finally {
        if (!cancelled) setLoadingClasses(false);
      }
    }
    void loadClasses();
    return () => {
      cancelled = true;
    };
  }, [initialClassId]);

  // بارگذاری اعضای فعال و رکوردهای حضور/غیاب کلاس انتخاب‌شده
  const loadClassAttendance = useCallback(async (classId: string) => {
    if (!classId) {
      setAthletes([]);
      setRecords([]);
      return;
    }
    setLoadingMatrix(true);
    setErrorMsg(null);
    setSelectedSession(null);
    setSelectedCell(null);

    try {
      const [enrRes, attRes] = await Promise.all([
        supabase
          .from("enrollments")
          .select("athlete_id, profiles:athlete_id (id, full_name, is_active)")
          .eq("class_id", classId)
          .eq("enrollment_status", "active"),
        supabase
          .from("attendance")
          .select(
            "id, athlete_id, class_id, session_number, status, session_date, session_date_jalali, note"
          )
          .eq("class_id", classId)
          .order("session_number", { ascending: true }),
      ]);

      if (enrRes.error) throw new Error(enrRes.error.message);
      if (attRes.error) throw new Error(attRes.error.message);

      const mapAthletes = new Map<string, AthleteItem>();
      for (const row of (enrRes.data ?? []) as Array<{
        athlete_id: string;
        profiles?:
          | { id?: string; full_name?: string | null; is_active?: boolean | null }
          | Array<{
              id?: string;
              full_name?: string | null;
              is_active?: boolean | null;
            }>
          | null;
      }>) {
        const prof = Array.isArray(row.profiles)
          ? row.profiles[0]
          : row.profiles;
        const id = prof?.id || row.athlete_id;
        if (id && prof?.is_active !== false) {
          mapAthletes.set(id, {
            id,
            full_name: prof?.full_name || "ورزشکار",
          });
        }
      }

      const list = Array.from(mapAthletes.values()).sort((a, b) =>
        a.full_name.localeCompare(b.full_name, "fa")
      );
      setAthletes(list);

      const rows = (attRes.data ?? []) as AttendanceRecord[];
      setRecords(rows);

      const highestSession = rows.reduce(
        (m, r) => Math.max(m, Number(r.session_number || 0)),
        0
      );
      setMaxSession(highestSession > 24 ? highestSession : 24);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "خطا در بارگذاری ماتریس حضورغیاب."
      );
    } finally {
      setLoadingMatrix(false);
    }
  }, []);

  useEffect(() => {
    void loadClassAttendance(selectedClassId);
  }, [selectedClassId, loadClassAttendance]);

  const sessions = useMemo(
    () => Array.from({ length: maxSession }, (_, i) => i + 1),
    [maxSession]
  );

  // نگاشت سریع [athleteId][sessionNumber] -> record
  const recordGrid = useMemo(() => {
    const grid = new Map<string, Map<number, AttendanceRecord>>();
    for (const r of records) {
      if (!grid.has(r.athlete_id)) {
        grid.set(r.athlete_id, new Map());
      }
      grid.get(r.athlete_id)!.set(Number(r.session_number), r);
    }
    return grid;
  }, [records]);

  // آمار هر ورزشکار (حضور، تأخیر، غیبت، بیشترین غیبت متوالی و نرخ حضور)
  const athleteMetrics = useMemo(() => {
    const result = new Map<
      string,
      {
        present: number;
        late: number;
        absent: number;
        recordedTotal: number;
        maxConsecutiveAbsent: number;
        attendanceRate: number;
        hasAlert: boolean;
      }
    >();

    for (const ath of athletes) {
      const bySess = recordGrid.get(ath.id);
      let present = 0;
      let late = 0;
      let absent = 0;
      let streak = 0;
      let maxStreak = 0;

      const orderedSessions = bySess
        ? Array.from(bySess.entries()).sort((a, b) => a[0] - b[0])
        : [];

      for (const [, rec] of orderedSessions) {
        const st = normalizeStatus(rec.status);
        if (st === "present") {
          present += 1;
          streak = 0;
        } else if (st === "late") {
          late += 1;
          streak = 0;
        } else {
          absent += 1;
          streak += 1;
          if (streak > maxStreak) maxStreak = streak;
        }
      }

      const recordedTotal = present + late + absent;
      const attendanceRate =
        recordedTotal > 0
          ? Math.round(((present + late) / recordedTotal) * 100)
          : 0;
      const hasAlert = maxStreak >= 2 || absent >= 3 || late >= 3;

      result.set(ath.id, {
        present,
        late,
        absent,
        recordedTotal,
        maxConsecutiveAbsent: maxStreak,
        attendanceRate,
        hasAlert,
      });
    }

    return result;
  }, [athletes, recordGrid]);

  // آمار کلی کلاس و هر جلسه
  const classSummary = useMemo(() => {
    let totalPresent = 0;
    let totalLate = 0;
    let totalAbsent = 0;
    let alertAthletes = 0;

    const perSession = new Map<
      number,
      { present: number; late: number; absent: number; dateLabel: string }
    >();

    for (const s of sessions) {
      perSession.set(s, { present: 0, late: 0, absent: 0, dateLabel: "" });
    }

    for (const r of records) {
      const st = normalizeStatus(r.status);
      if (st === "present") totalPresent += 1;
      else if (st === "late") totalLate += 1;
      else totalAbsent += 1;

      const bucket = perSession.get(Number(r.session_number));
      if (bucket) {
        if (st === "present") bucket.present += 1;
        else if (st === "late") bucket.late += 1;
        else bucket.absent += 1;
        if (!bucket.dateLabel) {
          bucket.dateLabel = toJalaliShort(r);
        }
      }
    }

    for (const ath of athletes) {
      if (athleteMetrics.get(ath.id)?.hasAlert) alertAthletes += 1;
    }

    const totalEntries = totalPresent + totalLate + totalAbsent;
    const avgRate =
      totalEntries > 0
        ? Math.round(((totalPresent + totalLate) / totalEntries) * 100)
        : 0;

    return {
      totalPresent,
      totalLate,
      totalAbsent,
      alertAthletes,
      avgRate,
      perSession,
    };
  }, [records, sessions, athletes, athleteMetrics]);

  // فیلتر لیست ورزشکاران در ماتریس
  const filteredAthletes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return athletes.filter((ath) => {
      if (q && !ath.full_name.toLowerCase().includes(q)) return false;
      const m = athleteMetrics.get(ath.id);
      if (!m) return true;
      if (filterMode === "alerts") return m.hasAlert;
      if (filterMode === "high_absent")
        return m.absent >= 2 || m.maxConsecutiveAbsent >= 2;
      if (filterMode === "high_late") return m.late >= 2;
      return true;
    });
  }, [athletes, athleteMetrics, searchQuery, filterMode]);

  // جزئیات جلسه انتخاب‌شده برای نمایش سریع زیر ماتریس
  const selectedSessionDetails = useMemo(() => {
    if (selectedSession === null) return null;
    const absentees: string[] = [];
    const lates: Array<{ name: string; note?: string | null }> = [];
    const presents: string[] = [];

    for (const ath of athletes) {
      const rec = recordGrid.get(ath.id)?.get(selectedSession);
      if (!rec) continue;
      const st = normalizeStatus(rec.status);
      if (st === "absent") absentees.push(ath.full_name);
      else if (st === "late") lates.push({ name: ath.full_name, note: rec.note });
      else presents.push(ath.full_name);
    }

    return { absentees, lates, presents };
  }, [selectedSession, athletes, recordGrid]);

  function handleExportCsv() {
    const activeCls = classes.find((c) => c.id === selectedClassId);
    const headers = [
      "نام ورزشکار",
      "حاضر",
      "تأخیر",
      "غیبت",
      "بیشترین غیبت متوالی",
      "نرخ حضور (%)",
      ...sessions.map((s) => `جلسه ${s}`),
    ];

    const lines = filteredAthletes.map((ath) => {
      const m = athleteMetrics.get(ath.id);
      const bySess = recordGrid.get(ath.id);
      const sessionCells = sessions.map((s) => {
        const rec = bySess?.get(s);
        if (!rec) return "-";
        const st = normalizeStatus(rec.status);
        if (st === "present") return "حاضر";
        if (st === "late") return "تأخیر";
        return "غایب";
      });

      return [
        ath.full_name,
        String(m?.present ?? 0),
        String(m?.late ?? 0),
        String(m?.absent ?? 0),
        String(m?.maxConsecutiveAbsent ?? 0),
        String(m?.attendanceRate ?? 0),
        ...sessionCells,
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(",");
    });

    const csv = "\uFEFF" + [headers.join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-class-${activeCls?.class_code || "report"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4"
    >
      {/* هدر و انتخاب کلاس */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-rose-900 text-amber-300 flex items-center justify-center shrink-0">
            <CalendarCheck2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900">
              ماتریس تجمیعی حضور، غیبت و تأخیر کلاس
            </h3>
            <p className="text-[11px] text-slate-500">
              نمای یک‌نگاهی ۲۴ جلسه، تشخیص غیبت متوالی و خروجی اکسل
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {loadingClasses ? (
            <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
          ) : (
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-black text-slate-900"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  کد {c.class_code} — {c.title}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            disabled={filteredAthletes.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-amber-300 px-3 py-2 text-xs font-black transition"
          >
            <Download className="h-3.5 w-3.5" />
            <span>خروجی CSV</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* ۴ کارت KPI خلاصه کلاس */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
            <Users className="h-3.5 w-3.5 text-slate-700" />
            <span>میانگین نرخ حضور</span>
          </div>
          <div className="text-lg font-black text-slate-900 mt-1">
            {classSummary.avgRate.toLocaleString("fa-IR")}٪
          </div>
        </div>

        <div className="rounded-xl bg-rose-50/70 border border-rose-200 p-3">
          <div className="text-[10px] font-bold text-rose-800">
            مجموع غیبت‌ها
          </div>
          <div className="text-lg font-black text-rose-900 mt-1">
            {classSummary.totalAbsent.toLocaleString("fa-IR")}
          </div>
        </div>

        <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3">
          <div className="text-[10px] font-bold text-amber-800">
            مجموع تأخیرها
          </div>
          <div className="text-lg font-black text-amber-900 mt-1">
            {classSummary.totalLate.toLocaleString("fa-IR")}
          </div>
        </div>

        <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3">
          <div className="text-[10px] font-bold text-indigo-900 flex items-center gap-1">
            <AlertTriangle className="h-3.5 w-3.5 text-rose-700" />
            <span>نیازمند پیگیری</span>
          </div>
          <div className="text-lg font-black text-indigo-950 mt-1">
            {classSummary.alertAthletes.toLocaleString("fa-IR")} نفر
          </div>
        </div>
      </div>

      {/* نوار جستجو و فیلتر وضعیت */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی نام ورزشکار..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50 pr-9 pl-3 py-2 text-xs font-bold outline-none focus:border-rose-800"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black">
          {(
            [
              { id: "all", label: `همه (${athletes.length.toLocaleString("fa-IR")})` },
              {
                id: "alerts",
                label: `هشداردار (${classSummary.alertAthletes.toLocaleString("fa-IR")})`,
              },
              { id: "high_absent", label: "غیبت زیاد / متوالی" },
              { id: "high_late", label: "تأخیر پرتکرار" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterMode(f.id)}
              className={`rounded-xl px-3 py-1.5 border transition ${
                filterMode === f.id
                  ? "bg-rose-900 text-white border-rose-900"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* ماتریس اصلی ورزشکار × جلسه */}
      {loadingMatrix ? (
        <div className="py-12 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>در حال محاسبه ماتریس حضور و غیاب...</span>
        </div>
      ) : filteredAthletes.length === 0 ? (
        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 py-8 text-center text-xs font-bold text-slate-500">
          ورزشکاری با این فیلتر یافت نشد.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="sticky right-0 z-20 bg-slate-900 px-3 py-2.5 text-right font-black min-w-[165px] border-l border-white/10">
                  ورزشکار
                </th>
                <th className="px-2 py-2.5 text-center font-black whitespace-nowrap border-l border-white/10">
                  ح/ت/غ
                </th>
                <th className="px-2 py-2.5 text-center font-black whitespace-nowrap border-l border-white/10">
                  نرخ
                </th>
                {sessions.map((s) => {
                  const isSel = selectedSession === s;
                  const bucket = classSummary.perSession.get(s);
                  return (
                    <th
                      key={s}
                      className={`px-1.5 py-2 text-center font-black min-w-[38px] border-l border-white/10 ${
                        isSel ? "bg-amber-500 text-slate-950" : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedSession((prev) => (prev === s ? null : s))
                        }
                        title={
                          bucket?.dateLabel
                            ? `جلسه ${s} (${bucket.dateLabel}) — غیبت: ${bucket.absent}، تأخیر: ${bucket.late}`
                            : `جلسه ${s}`
                        }
                        className="w-full flex flex-col items-center leading-tight"
                      >
                        <span>{s.toLocaleString("fa-IR")}</span>
                        {bucket && (bucket.absent > 0 || bucket.late > 0) && (
                          <span
                            className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                              bucket.absent > 0 ? "bg-rose-400" : "bg-amber-300"
                            }`}
                          />
                        )}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAthletes.map((ath) => {
                const m = athleteMetrics.get(ath.id);
                const bySess = recordGrid.get(ath.id);
                return (
                  <tr key={ath.id} className="hover:bg-slate-50/80">
                    <td className="sticky right-0 z-10 bg-white px-3 py-2 font-black text-slate-900 border-l border-slate-200 whitespace-nowrap">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate max-w-[125px]">
                          {ath.full_name}
                        </span>
                        {(m?.maxConsecutiveAbsent ?? 0) >= 2 && (
                          <span
                            title={`${m!.maxConsecutiveAbsent} غیبت متوالی`}
                            className="rounded bg-rose-100 text-rose-800 px-1.5 py-0.5 text-[9px] font-black shrink-0"
                          >
                            {m!.maxConsecutiveAbsent.toLocaleString("fa-IR")}×غ
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-2 py-2 text-center whitespace-nowrap border-l border-slate-100 font-bold text-[11px]">
                      <span className="text-emerald-700">
                        {(m?.present ?? 0).toLocaleString("fa-IR")}
                      </span>
                      <span className="text-slate-300 mx-0.5">/</span>
                      <span className="text-amber-600">
                        {(m?.late ?? 0).toLocaleString("fa-IR")}
                      </span>
                      <span className="text-slate-300 mx-0.5">/</span>
                      <span className="text-rose-700 font-black">
                        {(m?.absent ?? 0).toLocaleString("fa-IR")}
                      </span>
                    </td>

                    <td className="px-2 py-2 text-center whitespace-nowrap border-l border-slate-100 font-black">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                          (m?.attendanceRate ?? 0) >= 85
                            ? "bg-emerald-100 text-emerald-800"
                            : (m?.attendanceRate ?? 0) >= 65
                            ? "bg-amber-100 text-amber-900"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {(m?.attendanceRate ?? 0).toLocaleString("fa-IR")}٪
                      </span>
                    </td>

                    {sessions.map((s) => {
                      const rec = bySess?.get(s);
                      const st = rec ? normalizeStatus(rec.status) : null;
                      const cellCls =
                        st === "present"
                          ? "bg-emerald-500/15 text-emerald-800 font-bold"
                          : st === "late"
                          ? "bg-amber-400/30 text-amber-950 font-black"
                          : st === "absent"
                          ? "bg-rose-600 text-white font-black"
                          : "text-slate-300";

                      return (
                        <td
                          key={s}
                          className={`p-0.5 text-center border-l border-slate-100 ${
                            selectedSession === s ? "bg-amber-50/70" : ""
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedCell({
                                athleteName: ath.full_name,
                                sessionNumber: s,
                                record: rec,
                              })
                            }
                            className={`h-7 w-7 rounded-lg text-[10px] flex items-center justify-center mx-auto transition hover:ring-2 hover:ring-slate-400 ${cellCls}`}
                          >
                            {st === "present"
                              ? "ح"
                              : st === "late"
                              ? "ت"
                              : st === "absent"
                              ? "غ"
                              : "·"}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* راهنمای نمادها */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-bold text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-5 w-5 rounded bg-emerald-500/15 text-emerald-800 flex items-center justify-center text-[10px] font-black">
            ح
          </span>
          حاضر
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-5 w-5 rounded bg-amber-400/30 text-amber-950 flex items-center justify-center text-[10px] font-black">
            ت
          </span>
          تأخیر
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-5 w-5 rounded bg-rose-600 text-white flex items-center justify-center text-[10px] font-black">
            غ
          </span>
          غایب
        </span>
        <span className="text-slate-400">
          • روی شماره هر جلسه یا هر خانه کلیک کنید تا جزئیات را ببینید.
        </span>
      </div>

      {/* جزئیات جلسه انتخاب‌شده */}
      {selectedSession !== null && selectedSessionDetails && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-black text-slate-900">
              گزارش جلسه {selectedSession.toLocaleString("fa-IR")}
            </span>
            <button
              type="button"
              onClick={() => setSelectedSession(null)}
              className="text-slate-500 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5">
              <div className="font-black text-rose-900 mb-1">
                غایبان ({selectedSessionDetails.absentees.length.toLocaleString("fa-IR")})
              </div>
              <div className="text-[11px] text-rose-800">
                {selectedSessionDetails.absentees.length > 0
                  ? selectedSessionDetails.absentees.join("، ")
                  : "بدون غایب"}
              </div>
            </div>
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-2.5">
              <div className="font-black text-amber-950 mb-1">
                تأخیرها ({selectedSessionDetails.lates.length.toLocaleString("fa-IR")})
              </div>
              <div className="text-[11px] text-amber-900">
                {selectedSessionDetails.lates.length > 0
                  ? selectedSessionDetails.lates
                      .map((l) => (l.note ? `${l.name} (${l.note})` : l.name))
                      .join("، ")
                  : "بدون تأخیر"}
              </div>
            </div>
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5">
              <div className="font-black text-emerald-900 mb-1">
                حاضران ({selectedSessionDetails.presents.length.toLocaleString("fa-IR")})
              </div>
              <div className="text-[11px] text-emerald-800">
                {selectedSessionDetails.presents.length > 0
                  ? selectedSessionDetails.presents.join("، ")
                  : "ثبت نشده"}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* جزئیات خانه انتخاب‌شده */}
      {selectedCell && (
        <div className="rounded-xl bg-amber-50/70 border border-amber-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <div>
            <strong className="text-slate-900">{selectedCell.athleteName}</strong>{" "}
            — جلسه {selectedCell.sessionNumber.toLocaleString("fa-IR")}:{" "}
            <strong className="text-rose-900">
              {!selectedCell.record
                ? "ثبت نشده"
                : normalizeStatus(selectedCell.record.status) === "present"
                ? "حاضر"
                : normalizeStatus(selectedCell.record.status) === "late"
                ? "تأخیر"
                : "غایب"}
            </strong>
            {selectedCell.record && (
              <span className="text-slate-600 mr-2">
                ({toJalaliShort(selectedCell.record)})
              </span>
            )}
            {selectedCell.record?.note && (
              <span className="text-slate-700 mr-2">
                — یادداشت: {selectedCell.record.note}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSelectedCell(null)}
            className="text-slate-500 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </section>
  );
}
