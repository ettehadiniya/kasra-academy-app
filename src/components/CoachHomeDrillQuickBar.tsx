"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { CheckCircle2, ClipboardList, XCircle } from "lucide-react";

const WINTER_1405_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";

const QUICK_DRILLS = [
  { id: "11111111-1111-4111-8111-111111111101", title: "دریبل ایستاده دو دست", reps: 30 },
  { id: "11111111-1111-4111-8111-111111111102", title: "فرم شوت نزدیک سبد", reps: 25 },
  { id: "11111111-1111-4111-8111-111111111103", title: "اسلاید دفاعی و باکس‌اوت", reps: 20 },
] as const;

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
  classIdMap: Record<string, string>;
}

export default function CoachHomeDrillQuickBar({
  selectedClassCode,
  classIdMap,
}: Props) {
  const [dueDate, setDueDate] = useState<string>(() =>
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string>("");

  const classId = classIdMap[selectedClassCode] || "";

  async function loadPending() {
    const { data } = await supabase
      .from("athlete_drill_submissions")
      .select("id, athlete_id, drill_id, status, athlete_note, completed_at")
      .in("status", ["submitted", "pending"])
      .order("completed_at", { ascending: false })
      .limit(20);

    if (data) setSubmissions(data as SubmissionRow[]);
  }

  useEffect(() => {
    loadPending();
  }, [selectedClassCode]);

  async function assignDrill(drill: (typeof QUICK_DRILLS)[number]) {
    if (!classId) {
      setMsg("UUID کلاس انتخاب‌شده تنظیم نشده است.");
      return;
    }

    setBusyId(drill.id);
    setMsg("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error } = await supabase.from("home_drill_assignments").upsert(
      {
        term_id: WINTER_1405_TERM_ID,
        class_id: classId,
        drill_id: drill.id,
        title: drill.title,
        target_reps: drill.reps,
        due_date: dueDate,
        assigned_by: user?.id ?? null,
        is_active: true,
      },
      { onConflict: "term_id,class_id,drill_id" }
    );

    setBusyId(null);
    setMsg(error ? "خطا در تخصیص تمرین" : `«${drill.title}» برای کد ${selectedClassCode} ثبت شد.`);
  }

  async function reviewSubmission(id: string, status: "approved" | "rejected") {
    setBusyId(id);
    const { error } = await supabase
      .from("athlete_drill_submissions")
      .update({
        status,
        approved_at: status === "approved" ? new Date().toISOString() : null,
      })
      .eq("id", id);

    setBusyId(null);
    if (!error) {
      setSubmissions((prev) => prev.filter((s) => s.id !== id));
      setMsg(status === "approved" ? "تمرین تایید شد." : "تمرین رد شد.");
    }
  }

  return (
    <div dir="rtl" className="rounded-2xl bg-white border border-slate-200 p-4 space-y-4">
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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {QUICK_DRILLS.map((d) => (
          <button
            key={d.id}
            type="button"
            disabled={busyId === d.id}
            onClick={() => assignDrill(d)}
            className="rounded-xl bg-[#262B30] hover:bg-[#E12626] text-white p-3 text-right transition disabled:opacity-50"
          >
            <div className="text-xs font-black">{d.title}</div>
            <div className="text-[11px] text-slate-200 mt-1">{d.reps} تکرار</div>
          </button>
        ))}
      </div>

      {msg && <div className="text-xs font-bold text-emerald-700">{msg}</div>}

      <div className="space-y-2">
        <div className="text-xs font-black text-slate-700">
          ارسال‌های در انتظار بررسی ({submissions.length})
        </div>
        {submissions.map((sub) => (
          <div
            key={sub.id}
            className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs"
          >
            <div className="truncate">
              <span className="font-bold text-[#262B30]">{sub.athlete_id.slice(0, 8)}…</span>
              {sub.athlete_note && (
                <span className="text-slate-500 mr-2">{sub.athlete_note}</span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={busyId === sub.id}
                onClick={() => reviewSubmission(sub.id, "approved")}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1 font-bold"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>تایید</span>
              </button>
              <button
                type="button"
                disabled={busyId === sub.id}
                onClick={() => reviewSubmission(sub.id, "rejected")}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 text-white px-2.5 py-1 font-bold"
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>رد</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
