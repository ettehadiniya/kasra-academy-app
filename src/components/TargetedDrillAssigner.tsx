"use client";

import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Dumbbell,
  Send,
  CheckCircle2,
  AlertTriangle,
  Search,
  Users,
  Layers,
  UserCheck,
  Sparkles,
} from "lucide-react";

export interface TargetedDrillAssignerProps {
  actorProfileId: string;
  role: "admin" | "manager" | "coach" | "instructor";
  onAssigned?: () => void;
}

type ScopeType = "all" | "classes" | "athletes" | "mixed";

interface DrillOption {
  id: string;
  title: string;
  xp_reward: number | null;
}

interface ClassOption {
  id: string;
  class_code: string;
  title: string;
}

interface AthleteOption {
  id: string;
  full_name: string;
  class_title: string;
}

export default function TargetedDrillAssigner({
  actorProfileId,
  role,
  onAssigned,
}: TargetedDrillAssignerProps) {
  const isAdmin = role === "admin" || role === "manager";

  const [drills, setDrills] = useState<DrillOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [athletes, setAthletes] = useState<AthleteOption[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [selectedDrillId, setSelectedDrillId] = useState<string>("");
  const [scope, setScope] = useState<ScopeType>("classes");
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [selectedAthleteIds, setSelectedAthleteIds] = useState<string[]>([]);
  const [athleteSearch, setAthleteSearch] = useState<string>("");
  const [targetReps, setTargetReps] = useState<string>("25");
  const [dueDate, setDueDate] = useState<string>("");

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    if (!actorProfileId) return;

    async function loadOptions() {
      setLoading(true);
      try {
        let clsQuery = supabase
          .from("classes")
          .select("id, class_code, title")
          .order("class_code", { ascending: true });

        if (!isAdmin) {
          clsQuery = clsQuery.or(
            `coach_id.eq.${actorProfileId},assistant_coach_id.eq.${actorProfileId}`
          );
        }

        const [drillsRes, clsRes] = await Promise.all([
          supabase
            .from("home_drills")
            .select("id, title, xp_reward")
            .eq("is_active", true)
            .order("created_at", { ascending: false }),
          clsQuery,
        ]);

        if (!active) return;

        const drillList = (drillsRes.data ?? []) as DrillOption[];
        const classList = (clsRes.data ?? []) as ClassOption[];
        setDrills(drillList);
        setClasses(classList);
        if (drillList.length > 0) {
          setSelectedDrillId((prev) => prev || drillList[0].id);
        }

        // دریافت ورزشکاران فعال کلاس‌های مجاز
        const allowedClassIds = classList.map((c) => c.id);
        if (allowedClassIds.length > 0) {
          const { data: enrRows } = await supabase
            .from("enrollments")
            .select("athlete_id, class_id")
            .in("class_id", allowedClassIds)
            .eq("enrollment_status", "active");

          const athleteIds = Array.from(
            new Set((enrRows ?? []).map((e) => e.athlete_id))
          );

          if (athleteIds.length > 0) {
            const { data: profRows } = await supabase
              .from("profiles")
              .select("id, full_name")
              .in("id", athleteIds)
              .order("full_name", { ascending: true });

            if (!active) return;

            const classTitleById = new Map(
              classList.map((c) => [c.id, c.title])
            );
            const athleteClassMap = new Map<string, string>();
            for (const e of enrRows ?? []) {
              if (!athleteClassMap.has(e.athlete_id)) {
                athleteClassMap.set(
                  e.athlete_id,
                  classTitleById.get(e.class_id) || "—"
                );
              }
            }

            const mappedAthletes: AthleteOption[] = (profRows ?? []).map(
              (p: { id: string; full_name: string | null }) => ({
                id: p.id,
                full_name: p.full_name || "ورزشکار",
                class_title: athleteClassMap.get(p.id) || "—",
              })
            );
            setAthletes(mappedAthletes);
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadOptions();
    return () => {
      active = false;
    };
  }, [actorProfileId, isAdmin]);

  const filteredAthletes = useMemo(() => {
    const q = athleteSearch.trim().toLowerCase();
    if (!q) return athletes;
    return athletes.filter(
      (a) =>
        a.full_name.toLowerCase().includes(q) ||
        a.class_title.toLowerCase().includes(q)
    );
  }, [athletes, athleteSearch]);

  function toggleClass(id: string) {
    setSelectedClassIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleAthlete(id: string) {
    setSelectedAthleteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!selectedDrillId) {
      setFeedback({ type: "err", text: "لطفاً یک تمرین انتخاب کنید." });
      return;
    }

    if (scope === "classes" && selectedClassIds.length === 0) {
      setFeedback({ type: "err", text: "حداقل یک کلاس انتخاب کنید." });
      return;
    }

    if (scope === "athletes" && selectedAthleteIds.length === 0) {
      setFeedback({ type: "err", text: "حداقل یک ورزشکار انتخاب کنید." });
      return;
    }

    if (
      scope === "mixed" &&
      selectedClassIds.length === 0 &&
      selectedAthleteIds.length === 0
    ) {
      setFeedback({
        type: "err",
        text: "در حالت ترکیبی حداقل یک کلاس یا یک ورزشکار انتخاب کنید.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/drills/assign-targeted", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          drillId: selectedDrillId,
          scope,
          class_ids:
            scope === "classes" || scope === "mixed" ? selectedClassIds : [],
          athlete_ids:
            scope === "athletes" || scope === "mixed" ? selectedAthleteIds : [],
          target_reps: Number(targetReps) || 25,
          due_date: dueDate || null,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data.error || "خطا در تخصیص تمرین.",
        });
        return;
      }

      const clsCount = Number(data.assignedClassesCount || 0);
      const athCount = Number(data.assignedAthletesCount || 0);
      setFeedback({
        type: "ok",
        text: `تمرین با موفقیت ثبت شد (${clsCount.toLocaleString("fa-IR")} کلاس و ${athCount.toLocaleString("fa-IR")} ورزشکار اختصاصی).`,
      });
      onAssigned?.();
    } catch {
      setFeedback({ type: "err", text: "خطا در ارتباط با سرور." });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-400">
        در حال بارگذاری تمرین‌ها و کلاس‌ها...
      </div>
    );
  }

  return (
    <form
      dir="rtl"
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4"
    >
      <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
        <Dumbbell className="h-4 w-4 text-rose-800" />
        <h3 className="text-sm font-extrabold text-slate-900">
          تخصیص هدفمند تمرین خانگی
        </h3>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* انتخاب تمرین، تعداد تکرار و مهلت */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="sm:col-span-1">
          <label className="mb-1 block text-[11px] font-bold text-slate-600">
            انتخاب تمرین
          </label>
          <select
            value={selectedDrillId}
            onChange={(e) => setSelectedDrillId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
          >
            {drills.length === 0 ? (
              <option value="">تمرین فعالی یافت نشد</option>
            ) : (
              drills.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.xp_reward ?? 20} XP)
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-bold text-slate-600">
            تعداد تکرار هدف
          </label>
          <input
            type="number"
            min={1}
            max={1000}
            value={targetReps}
            onChange={(e) => setTargetReps(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-bold text-slate-600">
            مهلت انجام (اختیاری)
          </label>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          />
        </div>
      </div>

      {/* انتخاب محدوده هدف (Scope) */}
      <div>
        <label className="mb-1.5 block text-[11px] font-bold text-slate-600">
          مخاطبان تمرین
        </label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(
            [
              { key: "all", label: "همه کلاس‌ها", icon: Sparkles },
              { key: "classes", label: "کلاس‌های انتخابی", icon: Layers },
              { key: "athletes", label: "افراد خاص", icon: UserCheck },
              { key: "mixed", label: "ترکیبی (کلاس + فرد)", icon: Users },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = scope === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setScope(item.key)}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  active
                    ? "border-slate-900 bg-slate-900 text-amber-300"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* انتخاب کلاس‌ها */}
      {(scope === "classes" || scope === "mixed") && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
            <span>
              انتخاب کلاس‌ها ({selectedClassIds.length.toLocaleString("fa-IR")}{" "}
              مورد)
            </span>
            {classes.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedClassIds(
                    selectedClassIds.length === classes.length
                      ? []
                      : classes.map((c) => c.id)
                  )
                }
                className="text-rose-800 hover:underline"
              >
                {selectedClassIds.length === classes.length
                  ? "لغو انتخاب همه"
                  : "انتخاب همه"}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {classes.map((c) => {
              const checked = selectedClassIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleClass(c.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                    checked
                      ? "border-rose-800 bg-rose-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {c.title}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* انتخاب افراد خاص */}
      {(scope === "athletes" || scope === "mixed") && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-700">
              انتخاب ورزشکاران (
              {selectedAthleteIds.length.toLocaleString("fa-IR")} نفر)
            </span>
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={athleteSearch}
                onChange={(e) => setAthleteSearch(e.target.value)}
                placeholder="جست‌وجوی نام یا کلاس..."
                className="w-full rounded-lg border border-slate-300 bg-white pr-8 pl-2.5 py-1.5 text-[11px]"
              />
            </div>
          </div>

          <div className="max-h-44 overflow-y-auto grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {filteredAthletes.map((a) => {
              const checked = selectedAthleteIds.includes(a.id);
              return (
                <label
                  key={a.id}
                  className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs transition ${
                    checked
                      ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAthlete(a.id)}
                      className="rounded border-slate-300 text-slate-900"
                    />
                    <span className="font-bold">{a.full_name}</span>
                  </div>
                  <span className="text-[10px] text-slate-500">
                    {a.class_title}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting || drills.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-900 transition disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          <span>{submitting ? "در حال ثبت..." : "ثبت و ارسال تمرین"}</span>
        </button>
      </div>
    </form>
  );
}
