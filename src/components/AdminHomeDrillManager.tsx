"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

const WINTER_1405_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface ClassOption {
  id: string;
  class_code: string;
  title: string;
}

interface DrillCatalogOption {
  id: string;
  title: string;
  xp_reward: number;
}

interface AssignmentRow {
  id: string;
  class_id: string;
  drill_id: string;
  coach_id: string | null;
  target_reps: number | null;
  due_date: string | null;
  is_active: boolean;
}

export default function AdminHomeDrillManager() {
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [drills, setDrills] = useState<DrillCatalogOption[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [classId, setClassId] = useState<string>("");
  const [selectedDrillId, setSelectedDrillId] = useState<string>("");
  const [reps, setReps] = useState<number>(25);
  const [dueDate, setDueDate] = useState<string>("");
  const [feedback, setFeedback] = useState<{
    text: string;
    type: "ok" | "err";
  } | null>(null);
  const [counts, setCounts] = useState({
    assigned: 0,
    completed: 0,
    approved: 0,
  });

  const actorCoachId = useMemo(() => {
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
  }, []);

  const loadAll = useCallback(async () => {
    const [clsRes, drillRes, asgRes, subRes] = await Promise.all([
      supabase
        .from("classes")
        .select("id, class_code, title")
        .eq("term_id", WINTER_1405_TERM_ID)
        .order("class_code"),
      supabase
        .from("home_drills")
        .select("id, title, xp_reward")
        .order("title", { ascending: true }),
      supabase
        .from("home_drill_assignments")
        .select("id, class_id, drill_id, coach_id, target_reps, due_date, is_active")
        .eq("term_id", WINTER_1405_TERM_ID)
        .order("created_at", { ascending: false }),
      supabase.from("athlete_drill_submissions").select("status"),
    ]);

    if (clsRes.data) {
      const list = clsRes.data as ClassOption[];
      setClasses(list);
      setClassId((prev) => prev || list[0]?.id || "");
    }

    if (drillRes.data) {
      const drillList = drillRes.data as DrillCatalogOption[];
      setDrills(drillList);
      setSelectedDrillId((prev) => prev || drillList[0]?.id || "");
    }

    if (asgRes.error) {
      setFeedback({
        text: "خطا در دریافت لیست تخصیص‌ها: " + asgRes.error.message,
        type: "err",
      });
    } else if (asgRes.data) {
      setAssignments(asgRes.data as AssignmentRow[]);
    }

    if (subRes.data) {
      const next = { assigned: 0, completed: 0, approved: 0 };
      for (const r of subRes.data as Array<{ status: string }>) {
        if (r.status === "approved_by_coach") next.approved += 1;
        else if (r.status === "completed_by_athlete") next.completed += 1;
        else next.assigned += 1;
      }
      setCounts(next);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function createAssignment(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!classId || !selectedDrillId) {
      setFeedback({ text: "کلاس و تمرین را انتخاب کنید.", type: "err" });
      return;
    }

    const { error } = await supabase.from("home_drill_assignments").upsert(
      {
        term_id: WINTER_1405_TERM_ID,
        class_id: classId,
        drill_id: selectedDrillId,
        coach_id: actorCoachId,
        target_reps: Math.max(1, reps),
        due_date: dueDate || null,
        is_active: true,
      },
      { onConflict: "term_id,class_id,drill_id" }
    );

    if (error) {
      setFeedback({
        text: "خطا در ثبت تخصیص تمرین: " + error.message,
        type: "err",
      });
      return;
    }

    setFeedback({ text: "تخصیص تمرین با موفقیت ذخیره شد.", type: "ok" });
    await loadAll();
  }

  async function toggleActive(row: AssignmentRow) {
    setFeedback(null);
    const { error } = await supabase
      .from("home_drill_assignments")
      .update({ is_active: !row.is_active })
      .eq("id", row.id);

    if (error) {
      setFeedback({
        text: "خطا در تغییر وضعیت تمرین: " + error.message,
        type: "err",
      });
      return;
    }

    setAssignments((prev) =>
      prev.map((item) =>
        item.id === row.id ? { ...item, is_active: !item.is_active } : item
      )
    );
  }

  const classMap = new Map(classes.map((c) => [c.id, c.class_code]));
  const drillMap = new Map(drills.map((d) => [d.id, d.title]));

  return (
    <div dir="rtl" className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-xs text-slate-700 font-bold">تخصیص‌داده‌شده</div>
          <div className="text-xl font-black text-slate-900">
            {counts.assigned}
          </div>
        </div>
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3">
          <div className="text-xs text-amber-800 font-bold">در انتظار بررسی</div>
          <div className="text-xl font-black text-amber-950">
            {counts.completed}
          </div>
        </div>
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-xs text-emerald-800 font-bold">تاییدشده</div>
          <div className="text-xl font-black text-emerald-950">
            {counts.approved}
          </div>
        </div>
      </div>

      <form
        onSubmit={createAssignment}
        className="rounded-2xl bg-white border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-5 gap-3"
      >
        <select
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              کد {c.class_code} — {c.title}
            </option>
          ))}
        </select>

        <select
          value={selectedDrillId}
          onChange={(e) => setSelectedDrillId(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
        >
          {drills.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title} ({d.xp_reward} XP)
            </option>
          ))}
        </select>

        <input
          type="number"
          min={1}
          value={reps}
          onChange={(e) => setReps(Number(e.target.value))}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          aria-label="تعداد تکرار"
        />

        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
          aria-label="تاریخ مهلت"
        />

        <button
          type="submit"
          className="rounded-xl bg-[#262B30] hover:bg-[#E12626] text-white text-xs font-black py-2 transition"
        >
          ثبت تخصیص
        </button>
      </form>

      {feedback && (
        <div
          className={`text-xs font-bold ${
            feedback.type === "ok" ? "text-emerald-700" : "text-rose-600"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <table className="w-full text-right text-xs">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              <th className="p-3">کلاس</th>
              <th className="p-3">تمرین</th>
              <th className="p-3">تکرار</th>
              <th className="p-3">مهلت</th>
              <th className="p-3">وضعیت</th>
              <th className="p-3">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {assignments.map((row) => (
              <tr key={row.id} className="border-t border-slate-100">
                <td className="p-3 font-bold">
                  {classMap.get(row.class_id) ?? "—"}
                </td>
                <td className="p-3">
                  {drillMap.get(row.drill_id) ?? "تمرین خانه"}
                </td>
                <td className="p-3">{row.target_reps ?? "—"}</td>
                <td className="p-3">{row.due_date || "—"}</td>
                <td className="p-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      row.is_active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {row.is_active ? "فعال" : "غیرفعال"}
                  </span>
                </td>
                <td className="p-3">
                  <button
                    type="button"
                    onClick={() => toggleActive(row)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 font-bold hover:bg-slate-50"
                  >
                    {row.is_active ? "غیرفعال کن" : "فعال کن"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
