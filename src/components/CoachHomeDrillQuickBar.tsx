"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { CheckCircle2, ClipboardList, RotateCcw } from "lucide-react";

const WINTER_1405_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface DrillOption {
  id: string;
  title: string;
  xp_reward: number;
}

interface SubmissionRow {
  id: string;
  athlete_id: string;
  drill_id: string;
  status: string;
  athlete_note?: string | null;
  completed_at?: string | null;
}

interface Props {
  selectedClassCode: string;
  classIdMap?: Record<string, string>;
  actorProfileId?: string | null;
}

function formatTehranDate(iso?: string | null): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export default function CoachHomeDrillQuickBar({
  selectedClassCode,
  classIdMap,
  actorProfileId,
}: Props) {
  const [dueDate, setDueDate] = useState<string>(() =>
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );
  const [resolvedClassMap, setResolvedClassMap] = useState<Record<string, string>>(
    classIdMap || {}
  );
  const [drills, setDrills] = useState<DrillOption[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [athleteNames, setAthleteNames] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(null);

  const resolvedCoachId = useMemo(() => {
    if (actorProfileId && UUID_REGEX.test(actorProfileId)) return actorProfileId;
    if (typeof window === "undefined") return null;
    try {
      const raw = localStorage.getItem("kasra_user");
      const parsed = raw ? JSON.parse(raw) : null;
      return typeof parsed?.id === "string" && UUID_REGEX.test(parsed.id)
        ? parsed.id
        : null;
    } catch {
      return null;
    }
  }, [actorProfileId]);

  useEffect(() => {
    if (classIdMap && classIdMap[selectedClassCode]) {
      setResolvedClassMap((prev) => ({ ...prev, ...classIdMap }));
      return;
    }
    supabase
      .from("classes")
      .select("id, class_code")
      .eq("term_id", WINTER_1405_TERM_ID)
      .then(({ data }) => {
        if (!data) return;
        const map: Record<string, string> = {};
        for (const c of data as Array<{ id: string; class_code: string }>) {
          map[String(c.class_code).trim()] = c.id;
        }
        setResolvedClassMap(map);
      });
  }, [classIdMap, selectedClassCode]);

  const classId = resolvedClassMap[String(selectedClassCode).trim()] || "";

  const drillTitleMap = useMemo(
    () => new Map(drills.map((d) => [d.id, d.title])),
    [drills]
  );

  const loadDrillsAndPending = useCallback(async () => {
    const [drillRes, subRes] = await Promise.all([
      supabase
        .from("home_drills")
        .select("id, title, xp_reward")
        .order("title", { ascending: true })
        .limit(20),
      supabase
        .from("athlete_drill_submissions")
        .select("id, athlete_id, drill_id, status, athlete_note, completed_at")
        .eq("status", "completed_by_athlete")
        .order("completed_at", { ascending: false })
        .limit(30),
    ]);

    if (drillRes.data) setDrills(drillRes.data as DrillOption[]);

    if (subRes.error) {
      setMsg({ text: "خطا در خواندن ارسال‌ها: " + subRes.error.message, type: "err" });
      return;
    }

    if (subRes.data) {
      const rows = subRes.data as SubmissionRow[];
      setSubmissions(rows);
      const ids = Array.from(new Set(rows.map((r) => r.athlete_id))).filter(Boolean);
      if (ids.length > 0) {
        const { data: profilesData } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", ids);
        if (profilesData) {
          const map: Record<string, string> = {};
          for (const p of profilesData as Array<{ id: string; full_name: string }>) {
            map[p.id] = p.full_name;
          }
          setAthleteNames(map);
        }
      }
    }
  }, []);

  useEffect(() => {
    loadDrillsAndPending();
  }, [selectedClassCode, loadDrillsAndPending]);

  async function assignDrill(drill: DrillOption) {
    if (!classId) {
      setMsg({ text: `UUID کلاس ${selectedClassCode} یافت نشد.`, type: "err" });
      return;
    }
    setBusyId(drill.id);
    setMsg(null);

    const { error } = await supabase.from("home_drill_assignments").upsert(
      {
        term_id: WINTER_1405_TERM_ID,
        class_id: classId,
        drill_id: drill.id,
        coach_id: resolvedCoachId,
        target_reps: 25,
        due_date: dueDate || null,
        is_active: true,
      },
      { onConflict: "term_id,class_id,drill_id" }
    );

    setBusyId(null);
    if (error) {
      setMsg({ text: "خطا در تخصیص تمرین: " + error.message, type: "err" });
      return;
    }
    setMsg({ text: `«${drill.title}» برای کد ${selectedClassCode} ثبت شد.`, type: "ok" });
  }

  async function reviewSubmission(
    id: string,
    status: "approved_by_coach" | "assigned"
  ) {
    setBusyId(id);
    setMsg(null);

    const { error } = await supabase
      .from("athlete_drill_submissions")
      .update({
        status,
        approved_at: status === "approved_by_coach" ? new Date().toISOString() : null,
      })
      .eq("id", id);

    setBusyId(null);
    if (error) {
      setMsg({ text: "خطا در بروزرسانی وضعیت: " + error.message, type: "err" });
      return;
    }

    setSubmissions((prev) => prev.filter((s) => s.id !== id));
    setMsg({
      text:
        status === "approved_by_coach"
          ? "تمرین تایید شد و XP در xp_ledger ثبت می‌شود."
          : "تمرین به وضعیت نیاز به انجام مجدد برگردانده شد.",
      type: "ok",
    });
  }

  return (
    <div
      dir="rtl"
      className="rounded-2xl bg-white border border-slate-200 p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 text-sm font-black text-[#262B30]">
          <ClipboardList className="h-4 w-4 text-[#E12626]" />
          <span>تمرین خانه سریع — کد {selectedClassCode}</span>
        </div>
        <label className="flex items-center gap-2 text-xs font-bold text-slate-600">
          <span>مهلت:</span>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
          />
        </label>
      </div>

      {drills.length === 0 ? (
        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-3 text-xs text-slate-500">
          تمرینی در جدول <code>home_drills</code> یافت نشد.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {drills.slice(0, 3).map((d) => (
            <button
              key={d.id}
              type="button"
              disabled={busyId === d.id}
              onClick={() => assignDrill(d)}
              className="rounded-xl bg-[#262B30] hover:bg-[#E12626] text-white p-3 text-right transition disabled:opacity-50"
            >
              <div className="text-xs font-black">{d.title}</div>
              <div className="text-[11px] text-slate-200 mt-1">{d.xp_reward} XP</div>
            </button>
          ))}
        </div>
      )}

      {msg && (
        <div
          className={`text-xs font-bold ${
            msg.type === "ok" ? "text-emerald-700" : "text-rose-600"
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="space-y-2">
        <div className="text-xs font-black text-slate-700">
          ارسال‌های در انتظار بررسی ({submissions.length})
        </div>
        {submissions.map((sub) => {
          const name = athleteNames[sub.athlete_id] || `${sub.athlete_id.slice(0, 8)}…`;
          const drillLabel = drillTitleMap.get(sub.drill_id) || "تمرین خانه";
          const completedLabel = formatTehranDate(sub.completed_at);
          return (
            <div
              key={sub.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <span className="font-black text-[#262B30]">{name}</span>
                <span className="text-slate-600 mr-2">— {drillLabel}</span>
                {completedLabel && (
                  <span className="text-[11px] text-slate-400 mr-2">({completedLabel})</span>
                )}
                {sub.athlete_note && (
                  <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {sub.athlete_note}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={busyId === sub.id}
                  onClick={() => reviewSubmission(sub.id, "approved_by_coach")}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 font-bold disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>تایید</span>
                </button>
                <button
                  type="button"
                  disabled={busyId === sub.id}
                  onClick={() => reviewSubmission(sub.id, "assigned")}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 px-2.5 py-1 font-bold disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>برگشت</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
