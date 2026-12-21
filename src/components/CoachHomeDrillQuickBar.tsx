"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, ClipboardList, RotateCcw, Loader2, Plus } from "lucide-react";

const WINTER_1405_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface ClassOption {
  id: string;
  class_code: string;
  title: string;
}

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
  selectedClassCode?: string;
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
  const [termId, setTermId] = useState<string>(WINTER_1405_TERM_ID);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [activeClassCode, setActiveClassCode] = useState<string>(
    selectedClassCode || ""
  );
  const [dueDate, setDueDate] = useState<string>(() =>
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );
  const [drills, setDrills] = useState<DrillOption[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [athleteNames, setAthleteNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(
    null
  );

  // فرم ایجاد تمرین جدید توسط مربی
  const [showCreate, setShowCreate] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState<string>("");
  const [newXp, setNewXp] = useState<number>(20);
  const [newInstructions, setNewInstructions] = useState<string>("");

  useEffect(() => {
    if (selectedClassCode) setActiveClassCode(selectedClassCode);
  }, [selectedClassCode]);

  const resolvedCoachId = useMemo(() => {
    if (actorProfileId && UUID_REGEX.test(actorProfileId)) return actorProfileId;
    if (typeof window === "undefined") return "";
    try {
      const raw = localStorage.getItem("kasra_user");
      const parsed = raw ? JSON.parse(raw) : null;
      return typeof parsed?.id === "string" && UUID_REGEX.test(parsed.id)
        ? parsed.id
        : "";
    } catch {
      return "";
    }
  }, [actorProfileId]);

  const loadData = useCallback(async () => {
    if (!resolvedCoachId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/drills?actorProfileId=${encodeURIComponent(resolvedCoachId)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `خطا در دریافت تکالیف (کد ${res.status})`);
      }

      if (data.term_id) setTermId(String(data.term_id));
      const clsList = (data.classes ?? []) as ClassOption[];
      setClasses(clsList);
      setActiveClassCode((prev) =>
        prev && clsList.some((c) => c.class_code === prev)
          ? prev
          : selectedClassCode || clsList[0]?.class_code || ""
      );
      setDrills((data.drills ?? []) as DrillOption[]);
      setSubmissions((data.pendingSubmissions ?? []) as SubmissionRow[]);
      setAthleteNames((data.athleteNames ?? {}) as Record<string, string>);
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در بارگذاری تکالیف.",
        type: "err",
      });
    } finally {
      setLoading(false);
    }
  }, [resolvedCoachId, selectedClassCode]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resolvedClassId = useMemo(() => {
    const code = String(activeClassCode).trim();
    if (classIdMap && classIdMap[code]) return classIdMap[code];
    return classes.find((c) => String(c.class_code).trim() === code)?.id || "";
  }, [activeClassCode, classIdMap, classes]);

  const drillTitleMap = useMemo(
    () => new Map(drills.map((d) => [d.id, d.title])),
    [drills]
  );

  async function handleCreateDrill(e: React.FormEvent) {
    e.preventDefault();
    if (!resolvedCoachId || !newTitle.trim()) return;
    setBusyId("create_drill");
    setMsg(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: resolvedCoachId,
          action: "create_drill",
          title: newTitle.trim(),
          xp_reward: Math.max(5, Number(newXp) || 20),
          instructions: newInstructions.trim() || null,
          term_id: termId,
          class_id: resolvedClassId || null,
          target_reps: 25,
          due_date: dueDate || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ساخت تمرین جدید.");

      setNewTitle("");
      setNewInstructions("");
      setShowCreate(false);
      setMsg({
        text: data?.assigned
          ? `تمرین جدید ساخته و به کد ${activeClassCode} تخصیص یافت.`
          : "تمرین جدید به لیست اضافه شد.",
        type: "ok",
      });
      await loadData();
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در ساخت تمرین جدید.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function assignDrill(drill: DrillOption) {
    if (!resolvedClassId || !resolvedCoachId) {
      setMsg({ text: "کلاس انتخاب‌شده معتبر نیست.", type: "err" });
      return;
    }
    setBusyId(drill.id);
    setMsg(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: resolvedCoachId,
          action: "assign",
          term_id: termId,
          class_id: resolvedClassId,
          drill_id: drill.id,
          target_reps: 25,
          due_date: dueDate || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در تخصیص تمرین.");

      setMsg({
        text: `«${drill.title}» برای کد ${activeClassCode} ثبت شد.`,
        type: "ok",
      });
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در تخصیص تمرین.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function reviewSubmission(
    id: string,
    status: "approved_by_coach" | "assigned"
  ) {
    if (!resolvedCoachId) return;
    setBusyId(id);
    setMsg(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId: resolvedCoachId,
          action: "review",
          id,
          status,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در بررسی ارسال.");

      setSubmissions((prev) => prev.filter((s) => s.id !== id));
      setMsg({
        text:
          status === "approved_by_coach"
            ? "تمرین تأیید شد و XP در xp_ledger ثبت می‌شود."
            : "تمرین به وضعیت انجام مجدد برگردانده شد.",
        type: "ok",
      });
    } catch (err: unknown) {
      setMsg({
        text: err instanceof Error ? err.message : "خطا در بروزرسانی وضعیت.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      dir="rtl"
      className="rounded-2xl bg-white border border-slate-200 p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 text-sm font-black text-[#262B30]">
          <ClipboardList className="h-4 w-4 text-[#E12626]" />
          <span>تمرین خانه سریع</span>
          {classes.length > 0 && (
            <select
              value={activeClassCode}
              onChange={(e) => setActiveClassCode(e.target.value)}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-bold"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.class_code}>
                  کد {c.class_code}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
            <span>مهلت:</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-900 hover:bg-rose-800 text-white px-2.5 py-1 text-xs font-bold transition"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showCreate ? "بستن" : "تمرین جدید"}</span>
          </button>
        </div>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreateDrill}
          className="rounded-xl bg-rose-50/50 border border-rose-200 p-3 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              placeholder="عنوان تمرین جدید *"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              min={5}
              max={500}
              value={newXp}
              onChange={(e) => setNewXp(Number(e.target.value))}
              placeholder="XP"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="توضیح کوتاه (اختیاری)"
              value={newInstructions}
              onChange={(e) => setNewInstructions(e.target.value)}
              className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={busyId === "create_drill"}
              className="rounded-lg bg-[#262B30] hover:bg-[#E12626] text-white px-3.5 py-1.5 text-xs font-black transition disabled:opacity-50"
            >
              {busyId === "create_drill" ? "در حال ثبت..." : "ساخت و تخصیص"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بارگذاری...</span>
        </div>
      ) : drills.length === 0 ? (
        <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-3 text-xs text-slate-500">
          تمرینی در جدول <code>home_drills</code> یافت نشد. از دکمه «تمرین جدید» اضافه کنید.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {drills.slice(0, 6).map((d) => (
            <button
              key={d.id}
              type="button"
              disabled={busyId === d.id || !resolvedClassId}
              onClick={() => assignDrill(d)}
              className="rounded-xl bg-[#262B30] hover:bg-[#E12626] text-white p-3 text-right transition disabled:opacity-50"
            >
              <div className="text-xs font-black">{d.title}</div>
              <div className="text-[11px] text-slate-200 mt-1">
                {d.xp_reward} XP
              </div>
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
          ارسال‌های در انتظار بررسی ({submissions.length.toLocaleString("fa-IR")})
        </div>
        {submissions.map((sub) => {
          const name =
            athleteNames[sub.athlete_id] || `${sub.athlete_id.slice(0, 8)}…`;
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
                  <span className="text-[11px] text-slate-400 mr-2">
                    ({completedLabel})
                  </span>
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
