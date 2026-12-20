"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const WINTER_1405_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";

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
  title: string;
  target_reps: number;
  due_date: string | null;
  is_active: boolean;
}

export default function AdminHomeDrillManager() {
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [drills, setDrills] = useState<DrillCatalogOption[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [classId, setClassId] = useState<string>("");
  const [selectedDrillId, setSelectedDrillId] = useState<string>("");
  const [customTitle, setCustomTitle] = useState<string>("");
  const [reps, setReps] = useState<number>(25);
  const [dueDate, setDueDate] = useState<string>("");
  const [feedback, setFeedback] = useState<{
    text: string;
    type: "ok" | "err";
  } | null>(null);
  const [counts, setCounts] = useState({
    submitted: 0,
    approved: 0,
    rejected: 0,
  });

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
        .select("id, class_id, drill_id, title, target_reps, due_date, is_active")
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

    if (asgRes.data) {
      setAssignments(asgRes.data as AssignmentRow[]);
    }

    if (subRes.data) {
      const next = { submitted: 0, approved: 0, rejected: 0 };
      for (const r of subRes.data as Array<{ status: string }>) {
        if (r.status === "approved") next.approved += 1;
        else if (r.status === "rejected") next.rejected += 1;
        else next.submitted += 1;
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

    const catalogDrill = drills.find((d) => d.id === selectedDrillId);
    const finalTitle = (customTitle.trim() || catalogDrill?.title || "").trim();
    if (!finalTitle) {
      setFeedback({ text: "عنوان تمرین معتبر نیست.", type: "err" });
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error } = await supabase.from("home_drill_assignments").upsert(
      {
        term_id: WINTER_1405_TERM_ID,
        class_id: classId,
        drill_id: selectedDrillId,
        title: finalTitle,
        target_reps: Math.max(1, reps),
        due_date: dueDate || null,
        assigned_by: user?.id ?? null,
        is_active: true,
      },
      { onConflict: "term_id,class_id,drill_id" }
    );

    if (error) {
      setFeedback({ text: "خطا در ثبت تخصیص تمرین.", type: "err" });
      return;
    }

    setCustomTitle("");
    setFeedback({ text: "تخصیص تمرین با موفقیت ذخیره شد.", type: "ok" });
    await loadAll();
  }

  async function toggleActive(row: AssignmentRow) {
    const { error } = await supabase
      .from("home_drill_assignments")
      .update({ is_active: !row.is_active })
      .eq("id", row.id);

    if (!error) {
      setAssignments((prev) =>
        prev.map((item) =>
          item.id === row.id ? { ...item, is_active: !item.is_active } : item
        )
      );
    }
  }

  const classMap = new Map(classes.map((c) => [c.id, c.class_code]));

  return (
    <div dir="rtl" className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3">
          <div className="text-xs text-amber-800 font-bold">در انتظار بررسی</div>
          <div className="text-xl font-black text-amber-950">
            {counts.submitted}
          </div>
        </div>
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-xs text-emerald-800 font-bold">تاییدشده</div>
          <div className="text-xl font-black text-emerald-950">
            {counts.approved}
          </div>
        </div>
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
          <div className="text-xs text-rose-800 font-bold">ردشده</div>
          <div className="text-xl font-black text-rose-950">
            {counts.rejected}
          </div>
        </div>
      </div>

      <form
        onSubmit={createAssignment}
        className="rounded-2xl bg-white border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-6 gap-3"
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
          type="text"
          placeholder="عنوان سفارشی (اختیاری)"
          value={customTitle}
          onChange={(e) => setCustomTitle(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
        />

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
                <td className="p-3">{row.title}</td>
                <td className="p-3">{row.target_reps}</td>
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
