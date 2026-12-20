"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const WINTER_1405_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";

interface ClassOption {
  id: string;
  class_code: string;
  title: string;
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
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [classId, setClassId] = useState<string>("");
  const [title, setTitle] = useState<string>("");
  const [reps, setReps] = useState<number>(25);
  const [dueDate, setDueDate] = useState<string>("");
  const [counts, setCounts] = useState({ submitted: 0, approved: 0, rejected: 0 });

  async function loadAll() {
    const [clsRes, asgRes, subRes] = await Promise.all([
      supabase
        .from("classes")
        .select("id, class_code, title")
        .eq("term_id", WINTER_1405_TERM_ID)
        .order("class_code"),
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
      if (!classId && list[0]) setClassId(list[0].id);
    }
    if (asgRes.data) setAssignments(asgRes.data as AssignmentRow[]);
    if (subRes.data) {
      const next = { submitted: 0, approved: 0, rejected: 0 };
      for (const r of subRes.data as Array<{ status: string }>) {
        if (r.status === "approved") next.approved += 1;
        else if (r.status === "rejected") next.rejected += 1;
        else next.submitted += 1;
      }
      setCounts(next);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function createAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!classId || !title.trim()) return;

    const drillId = crypto.randomUUID();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error } = await supabase.from("home_drill_assignments").insert({
      term_id: WINTER_1405_TERM_ID,
      class_id: classId,
      drill_id: drillId,
      title: title.trim(),
      target_reps: Math.max(1, reps),
      due_date: dueDate || null,
      assigned_by: user?.id ?? null,
      is_active: true,
    });

    if (!error) {
      setTitle("");
      setDueDate("");
      await loadAll();
    }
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
          <div className="text-xl font-black text-amber-950">{counts.submitted}</div>
        </div>
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-xs text-emerald-800 font-bold">تاییدشده</div>
          <div className="text-xl font-black text-emerald-950">{counts.approved}</div>
        </div>
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
          <div className="text-xs text-rose-800 font-bold">ردشده</div>
          <div className="text-xl font-black text-rose-950">{counts.rejected}</div>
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

        <input
          type="text"
          placeholder="عنوان تمرین خانه"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="md:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-xs"
        />

        <input
          type="number"
          min={1}
          value={reps}
          onChange={(e) => setReps(Number(e.target.value))}
          className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
        />

        <button
          type="submit"
          className="rounded-xl bg-[#262B30] hover:bg-[#E12626] text-white text-xs font-black py-2 transition"
        >
          ثبت تخصیص
        </button>
      </form>

      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        <table className="w-full text-right text-xs">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              <th className="p-3">کلاس</th>
              <th className="p-3">تمرین</th>
              <th className="p-3">تکرار</th>
              <th className="p-3">وضعیت</th>
              <th className="p-3">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {assignments.map((row) => (
              <tr key={row.id} className="border-t border-slate-100">
                <td className="p-3 font-bold">{classMap.get(row.class_id) ?? "—"}</td>
                <td className="p-3">{row.title}</td>
                <td className="p-3">{row.target_reps}</td>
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
