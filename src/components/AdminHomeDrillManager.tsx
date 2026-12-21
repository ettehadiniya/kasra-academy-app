"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, RotateCcw, Loader2, Plus, Trash2 } from "lucide-react";

const WINTER_1405_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const WEEK_DAYS = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
];

interface ClassOption {
  id: string;
  class_code: string;
  title: string;
}

interface DrillCatalogOption {
  id: string;
  title: string;
  xp_reward: number;
  day_of_week?: string | null;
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

interface PendingSubmissionRow {
  id: string;
  athlete_id: string;
  drill_id: string;
  status: string;
  athlete_note?: string | null;
  completed_at?: string | null;
}

export default function AdminHomeDrillManager() {
  const [termId, setTermId] = useState<string>(WINTER_1405_TERM_ID);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [drills, setDrills] = useState<DrillCatalogOption[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [pendingSubmissions, setPendingSubmissions] = useState<
    PendingSubmissionRow[]
  >([]);
  const [athleteNames, setAthleteNames] = useState<Record<string, string>>({});
  const [classId, setClassId] = useState<string>("");
  const [selectedDrillId, setSelectedDrillId] = useState<string>("");
  const [reps, setReps] = useState<number>(25);
  const [dueDate, setDueDate] = useState<string>(() =>
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    text: string;
    type: "ok" | "err";
  } | null>(null);
  const [counts, setCounts] = useState({
    assigned: 0,
    completed: 0,
    approved: 0,
  });

  // فرم ایجاد تمرین جدید در کاتالوگ
  const [showNewDrillForm, setShowNewDrillForm] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState<string>("");
  const [newXp, setNewXp] = useState<number>(20);
  const [newDay, setNewDay] = useState<string>("شنبه");
  const [newInstructions, setNewInstructions] = useState<string>("");
  const [newVideoUrl, setNewVideoUrl] = useState<string>("");
  const [assignNewToClass, setAssignNewToClass] = useState<boolean>(true);

  const actorProfileId = useMemo(() => {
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
  }, []);

  const loadAll = useCallback(async () => {
    if (!actorProfileId) {
      setLoading(false);
      setFeedback({
        text: "شناسه مدیر یافت نشد. لطفاً مجدداً وارد شوید.",
        type: "err",
      });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(
        `/api/drills?actorProfileId=${encodeURIComponent(
          actorProfileId
        )}&term_id=${encodeURIComponent(termId)}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `خطا در دریافت تکالیف (کد ${res.status})`);
      }

      if (data.term_id) setTermId(String(data.term_id));

      const clsList = (data.classes ?? []) as ClassOption[];
      setClasses(clsList);
      setClassId((prev) =>
        prev && clsList.some((c) => c.id === prev) ? prev : clsList[0]?.id || ""
      );

      const drillList = (data.drills ?? []) as DrillCatalogOption[];
      setDrills(drillList);
      setSelectedDrillId((prev) =>
        prev && drillList.some((d) => d.id === prev)
          ? prev
          : drillList[0]?.id || ""
      );

      setAssignments((data.assignments ?? []) as AssignmentRow[]);
      setPendingSubmissions(
        (data.pendingSubmissions ?? []) as PendingSubmissionRow[]
      );
      setAthleteNames((data.athleteNames ?? {}) as Record<string, string>);
      if (data.counts) {
        setCounts({
          assigned: Number(data.counts.assigned || 0),
          completed: Number(data.counts.completed || 0),
          approved: Number(data.counts.approved || 0),
        });
      }
    } catch (err: unknown) {
      setFeedback({
        text:
          err instanceof Error ? err.message : "خطا در بارگذاری تکالیف خانگی.",
        type: "err",
      });
    } finally {
      setLoading(false);
    }
  }, [actorProfileId, termId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function createNewDrill(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!actorProfileId || !newTitle.trim()) {
      setFeedback({ text: "عنوان تمرین جدید الزامی است.", type: "err" });
      return;
    }

    setBusyId("create_drill");
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "create_drill",
          title: newTitle.trim(),
          xp_reward: Math.max(5, Number(newXp) || 20),
          day_of_week: newDay.trim() || null,
          instructions: newInstructions.trim() || null,
          video_url: newVideoUrl.trim() || null,
          term_id: termId,
          class_id: assignNewToClass ? classId || null : null,
          target_reps: Math.max(1, Number(reps) || 25),
          due_date: dueDate || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "خطا در ساخت تمرین جدید.");
      }

      setNewTitle("");
      setNewInstructions("");
      setNewVideoUrl("");
      setShowNewDrillForm(false);
      setFeedback({
        text: data?.assigned
          ? "تمرین جدید ساخته شد و به کلاس انتخابی تخصیص یافت."
          : "تمرین جدید به کاتالوگ اضافه شد.",
        type: "ok",
      });

      if (data?.drill?.id) {
        setSelectedDrillId(String(data.drill.id));
      }
      await loadAll();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در ساخت تمرین جدید.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function createAssignment(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!actorProfileId || !classId || !selectedDrillId) {
      setFeedback({ text: "کلاس و تمرین را انتخاب کنید.", type: "err" });
      return;
    }

    setBusyId("assign");
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "assign",
          term_id: termId,
          class_id: classId,
          drill_id: selectedDrillId,
          target_reps: Math.max(1, Number(reps) || 25),
          due_date: dueDate || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "خطا در ثبت تخصیص تمرین.");
      }

      setFeedback({ text: "تخصیص تمرین با موفقیت ذخیره شد.", type: "ok" });
      await loadAll();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در ثبت تخصیص تمرین.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function toggleActive(row: AssignmentRow) {
    if (!actorProfileId) return;
    setBusyId(row.id);
    setFeedback(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "toggle",
          id: row.id,
          is_active: !row.is_active,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "خطا در تغییر وضعیت تمرین.");
      }

      setAssignments((prev) =>
        prev.map((item) =>
          item.id === row.id ? { ...item, is_active: !item.is_active } : item
        )
      );
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در تغییر وضعیت.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function deleteAssignment(row: AssignmentRow) {
    if (!actorProfileId) return;
    if (!window.confirm("آیا این تخصیص تمرین حذف شود؟")) return;

    setBusyId(row.id);
    setFeedback(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "delete_assignment",
          id: row.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در حذف تخصیص.");

      setAssignments((prev) => prev.filter((item) => item.id !== row.id));
      setFeedback({ text: "تخصیص تمرین حذف شد.", type: "ok" });
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در حذف تخصیص.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function deleteDrillFromCatalog(drillId: string, title: string) {
    if (!actorProfileId) return;
    if (!window.confirm(`آیا تمرین «${title}» به همراه تخصیص‌هایش حذف شود؟`))
      return;

    setBusyId(`del_${drillId}`);
    setFeedback(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "delete_drill",
          drill_id: drillId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در حذف تمرین.");

      setFeedback({
        text: data?.softDeleted
          ? "تمرین به دلیل داشتن سوابق ثبت‌شده غیرفعال (بایگانی) شد."
          : "تمرین با موفقیت حذف شد.",
        type: "ok",
      });
      await loadAll();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در حذف تمرین.",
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
    if (!actorProfileId) return;
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "review",
          id,
          status,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "خطا در بررسی ارسال.");
      }

      setFeedback({
        text:
          status === "approved_by_coach"
            ? "تمرین تأیید شد و XP در xp_ledger ثبت می‌شود."
            : "تمرین به وضعیت انجام مجدد برگردانده شد.",
        type: "ok",
      });
      await loadAll();
    } catch (err: unknown) {
      setFeedback({
        text: err instanceof Error ? err.message : "خطا در بررسی ارسال.",
        type: "err",
      });
    } finally {
      setBusyId(null);
    }
  }

  const classMap = new Map(classes.map((c) => [c.id, c.class_code]));
  const drillMap = new Map(drills.map((d) => [d.id, d.title]));

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-6 text-xs font-bold text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>در حال بارگذاری مدیریت تکالیف خانگی...</span>
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-xs text-slate-700 font-bold">تخصیص‌داده‌شده</div>
          <div className="text-xl font-black text-slate-900">
            {counts.assigned.toLocaleString("fa-IR")}
          </div>
        </div>
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3">
          <div className="text-xs text-amber-800 font-bold">در انتظار بررسی</div>
          <div className="text-xl font-black text-amber-950">
            {counts.completed.toLocaleString("fa-IR")}
          </div>
        </div>
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-xs text-emerald-800 font-bold">تاییدشده</div>
          <div className="text-xl font-black text-emerald-950">
            {counts.approved.toLocaleString("fa-IR")}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-black text-slate-700">
          تخصیص تمرین موجود یا ساخت تمرین جدید
        </span>
        <button
          type="button"
          onClick={() => setShowNewDrillForm((v) => !v)}
          className="inline-flex items-center gap-1 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3.5 py-1.5 text-xs font-black transition"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{showNewDrillForm ? "بستن فرم تمرین جدید" : "ساخت تمرین جدید"}</span>
        </button>
      </div>

      {showNewDrillForm && (
        <form
          onSubmit={createNewDrill}
          className="rounded-2xl bg-rose-50/50 border border-rose-200 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              placeholder="عنوان تمرین جدید *"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="number"
              min={5}
              max={500}
              value={newXp}
              onChange={(e) => setNewXp(Number(e.target.value))}
              placeholder="امتیاز XP"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={newDay}
              onChange={(e) => setNewDay(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              {WEEK_DAYS.map((day) => (
                <option key={day} value={day}>
                  روز هفته: {day}
                </option>
              ))}
            </select>
            <input
              type="url"
              value={newVideoUrl}
              onChange={(e) => setNewVideoUrl(e.target.value)}
              placeholder="لینک ویدیو آموزشی (اختیاری)"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            />
          </div>

          <input
            type="text"
            value={newInstructions}
            onChange={(e) => setNewInstructions(e.target.value)}
            placeholder="توضیحات یا نحوه اجرای تمرین در خانه..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={assignNewToClass}
                onChange={(e) => setAssignNewToClass(e.target.checked)}
                className="h-4 w-4 accent-rose-800"
              />
              <span>هم‌زمان به کلاس انتخاب‌شده تخصیص داده شود</span>
            </label>

            <button
              type="submit"
              disabled={busyId === "create_drill"}
              className="rounded-xl bg-[#262B30] hover:bg-[#E12626] text-white px-4 py-2 text-xs font-black transition disabled:opacity-50"
            >
              {busyId === "create_drill" ? "در حال ساخت..." : "ذخیره تمرین جدید"}
            </button>
          </div>
        </form>
      )}

      <form
        onSubmit={createAssignment}
        className="rounded-2xl bg-slate-50 border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-5 gap-3"
      >
        <select
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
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
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
        >
          {drills.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title} {d.day_of_week ? `(${d.day_of_week})` : ""} — {d.xp_reward} XP
            </option>
          ))}
        </select>

        <input
          type="number"
          min={1}
          value={reps}
          onChange={(e) => setReps(Number(e.target.value))}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          aria-label="تعداد تکرار"
          placeholder="تعداد تکرار"
        />

        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
          aria-label="تاریخ مهلت"
        />

        <button
          type="submit"
          disabled={busyId === "assign" || drills.length === 0}
          className="rounded-xl bg-[#262B30] hover:bg-[#E12626] text-white text-xs font-black py-2 transition disabled:opacity-50"
        >
          {busyId === "assign" ? "در حال ثبت..." : "ثبت تخصیص"}
        </button>
      </form>

      {drills.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-50 border border-slate-200 p-2.5">
          <span className="text-[11px] font-bold text-slate-600 ml-1">
            کاتالوگ تمرین‌ها:
          </span>
          {drills.map((d) => (
            <span
              key={d.id}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-800"
            >
              <span>
                {d.title}
                {d.day_of_week ? ` (${d.day_of_week})` : ""}
              </span>
              <button
                type="button"
                disabled={busyId === `del_${d.id}`}
                onClick={() => deleteDrillFromCatalog(d.id, d.title)}
                className="text-rose-600 hover:text-rose-800 font-black"
                title="حذف تمرین"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {drills.length === 0 && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-bold text-amber-900">
          هنوز تمرینی در جدول <code>home_drills</code> ثبت نشده است. از دکمه «ساخت تمرین جدید» تمرین اول را اضافه کنید.
        </div>
      )}

      {feedback && (
        <div
          className={`text-xs font-bold ${
            feedback.type === "ok" ? "text-emerald-700" : "text-rose-600"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {pendingSubmissions.length > 0 && (
        <div className="space-y-2 rounded-2xl bg-amber-50/60 border border-amber-200 p-3.5">
          <div className="text-xs font-black text-amber-950">
            تمرین‌های در انتظار تأیید ({pendingSubmissions.length.toLocaleString("fa-IR")})
          </div>
          {pendingSubmissions.map((sub) => (
            <div
              key={sub.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-amber-200 px-3 py-2 text-xs"
            >
              <div>
                <span className="font-black text-slate-900">
                  {athleteNames[sub.athlete_id] || "ورزشکار"}
                </span>
                <span className="text-slate-600 mr-2">
                  — {drillMap.get(sub.drill_id) || "تمرین خانه"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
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
          ))}
        </div>
      )}

      <div className="rounded-2xl bg-white border border-slate-200 overflow-x-auto">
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
            {assignments.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-4 text-center text-slate-500">
                  هنوز تکلیف خانگی برای این ترم تخصیص داده نشده است.
                </td>
              </tr>
            ) : (
              assignments.map((row) => (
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
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === row.id}
                        onClick={() => toggleActive(row)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 font-bold hover:bg-slate-50 disabled:opacity-50"
                      >
                        {row.is_active ? "غیرفعال کن" : "فعال کن"}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === row.id}
                        onClick={() => deleteAssignment(row)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 px-2.5 py-1 font-bold hover:bg-rose-100 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
