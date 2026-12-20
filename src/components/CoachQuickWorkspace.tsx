"use client";

import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Check, Clock, X, Sparkles } from "lucide-react";

interface AthleteRow {
  id: string;
  full_name: string;
  class_code?: string | null;
}

type AttendanceStatus = "present" | "late" | "absent";
type SkillKey = "dribble" | "shoot" | "footwork" | "defense";
type EvalPeriod = "baseline" | "midterm" | "final";

const CLASS_CODES = ["541", "542", "543", "544", "545", "546"] as const;
const WINTER_1405_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";

// UUIDهای واقعی جدول classes برای ترم زمستان ۱۴۰۵ را جایگزین کنید
const CLASS_ID_MAP: Record<string, string> = {
  "541": "",
  "542": "",
  "543": "",
  "544": "",
  "545": "",
  "546": "",
};

const CURRICULUM_ITEM_MAP: Record<SkillKey, string> = {
  dribble: "9f0ad41b-4484-4d80-885a-6a0ef3f5fee8",
  shoot: "5ea9a5d3-a5b4-4ac7-a7b1-95b6c6007f0d",
  footwork: "8ccd0b12-6b26-44fb-90b0-96f6f998853e",
  defense: "4fba84c3-c1f5-4de0-9083-2676fdf86696",
};

const SKILLS: ReadonlyArray<{ key: SkillKey; label: string }> = [
  { key: "dribble", label: "دریبل" },
  { key: "shoot", label: "شوت" },
  { key: "footwork", label: "پای‌کار" },
  { key: "defense", label: "دفاع" },
];

function normalizeDigits(value?: string | null): string {
  if (!value) return "";
  return value
    .trim()
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
}

function toEvalPeriod(sessionNumber: number): EvalPeriod {
  if (sessionNumber <= 4) return "baseline";
  if (sessionNumber <= 16) return "midterm";
  return "final";
}

export default function CoachQuickWorkspace() {
  const [selectedClass, setSelectedClass] = useState<string>("541");
  const [sessionNumber, setSessionNumber] = useState<number>(1);
  const [athletes, setAthletes] = useState<AthleteRow[]>([]);
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, AttendanceStatus>
  >({});
  const [skillScores, setSkillScores] = useState<Record<string, number>>({});
  const [toast, setToast] = useState<{
    text: string;
    type: "ok" | "err";
  } | null>(null);

  const evalPeriod = useMemo(() => toEvalPeriod(sessionNumber), [sessionNumber]);
  const selectedClassId = CLASS_ID_MAP[selectedClass] || "";

  function showToast(text: string, type: "ok" | "err" = "ok") {
    setToast({ text, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 1800);
  }

  useEffect(() => {
    let active = true;

    async function loadAthletes() {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, class_code")
        .eq("role", "athlete")
        .eq("is_active", true)
        .order("full_name", { ascending: true });

      if (!active) return;
      if (error) {
        showToast("خطا در دریافت لیست بازیکنان", "err");
        return;
      }
      if (data) setAthletes(data as AthleteRow[]);
    }

    loadAthletes();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function loadSessionData() {
      const itemIds = Object.values(CURRICULUM_ITEM_MAP).filter(Boolean);

      const attPromise = supabase
        .from("attendance")
        .select("athlete_id, status")
        .eq("session_number", sessionNumber);

      const skillPromise =
        selectedClassId && itemIds.length > 0
          ? supabase
              .from("athlete_curriculum_assessments")
              .select("athlete_id, curriculum_item_id, mastery_score")
              .eq("class_id", selectedClassId)
              .eq("eval_period", evalPeriod)
              .in("curriculum_item_id", itemIds)
          : Promise.resolve({ data: [], error: null });

      const [attRes, skillRes] = await Promise.all([attPromise, skillPromise]);
      if (!active) return;

      if (attRes.data) {
        const nextAtt: Record<string, AttendanceStatus> = {};
        for (const row of attRes.data as Array<{
          athlete_id: string;
          status: AttendanceStatus;
        }>) {
          nextAtt[row.athlete_id] = row.status;
        }
        setAttendanceMap(nextAtt);
      }

      const reverseItemMap = new Map<string, SkillKey>();
      (Object.keys(CURRICULUM_ITEM_MAP) as SkillKey[]).forEach((k) => {
        const id = CURRICULUM_ITEM_MAP[k];
        if (id) reverseItemMap.set(id, k);
      });

      const nextSkills: Record<string, number> = {};
      if (skillRes.data) {
        for (const row of skillRes.data as Array<{
          athlete_id: string;
          curriculum_item_id: string;
          mastery_score: number;
        }>) {
          const skillKey = reverseItemMap.get(row.curriculum_item_id);
          if (skillKey) {
            nextSkills[`${row.athlete_id}-${skillKey}`] = row.mastery_score;
          }
        }
      }
      setSkillScores(nextSkills);
    }

    loadSessionData();
    return () => {
      active = false;
    };
  }, [sessionNumber, evalPeriod, selectedClassId]);

  async function markAttendance(athleteId: string, status: AttendanceStatus) {
    const prevStatus = attendanceMap[athleteId];
    setAttendanceMap((prev) => ({ ...prev, [athleteId]: status }));

    const { error } = await supabase.from("attendance").upsert(
      {
        athlete_id: athleteId,
        session_number: sessionNumber,
        class_code: selectedClass,
        term_id: WINTER_1405_TERM_ID,
        status,
      },
      { onConflict: "athlete_id,session_number" }
    );

    if (error) {
      setAttendanceMap((prev) => {
        const copy = { ...prev };
        if (prevStatus) copy[athleteId] = prevStatus;
        else delete copy[athleteId];
        return copy;
      });
      showToast("خطا در ثبت حضور و غیاب", "err");
      return;
    }

    showToast("ثبت شد", "ok");
  }

  async function setQuickSkill(
    athleteId: string,
    skillKey: SkillKey,
    nextVal: number
  ) {
    const curriculumItemId = CURRICULUM_ITEM_MAP[skillKey];
    if (!selectedClassId || !curriculumItemId) {
      showToast("UUID کلاس تنظیم نشده است", "err");
      return;
    }

    const clampedScore = Math.min(4, Math.max(1, nextVal));
    const compositeKey = `${athleteId}-${skillKey}`;
    const prevVal = skillScores[compositeKey];

    setSkillScores((prev) => ({ ...prev, [compositeKey]: clampedScore }));

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { error } = await supabase
      .from("athlete_curriculum_assessments")
      .upsert(
        {
          athlete_id: athleteId,
          class_id: selectedClassId,
          curriculum_item_id: curriculumItemId,
          coach_id: user?.id ?? null,
          eval_period: evalPeriod,
          mastery_score: clampedScore,
          eval_date: new Date().toISOString().slice(0, 10),
        },
        { onConflict: "athlete_id,class_id,curriculum_item_id,eval_period" }
      );

    if (error) {
      setSkillScores((prev) => {
        const copy = { ...prev };
        if (typeof prevVal === "number") copy[compositeKey] = prevVal;
        else delete copy[compositeKey];
        return copy;
      });
      showToast("خطا در ذخیره نمره", "err");
      return;
    }

    showToast("نمره ثبت شد", "ok");
  }

  const visibleAthletes = useMemo(() => {
    const targetCode = normalizeDigits(selectedClass);
    return athletes.filter(
      (a) => normalizeDigits(a.class_code) === targetCode
    );
  }, [athletes, selectedClass]);

  return (
    <div dir="rtl" className="space-y-4">
      <div className="rounded-2xl bg-[#262B30] text-white p-3.5 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#E12626]">
        <div className="flex flex-wrap items-center gap-1.5">
          {CLASS_CODES.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setSelectedClass(code)}
              className={`rounded-xl px-3 py-1.5 text-xs font-black transition ${
                selectedClass === code
                  ? "bg-[#E12626] text-white shadow"
                  : "bg-white/10 text-slate-300 hover:bg-white/20"
              }`}
            >
              کد {code}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-amber-300">
            جلسه ({evalPeriod}):
          </span>
          <select
            value={sessionNumber}
            onChange={(e) => setSessionNumber(Number(e.target.value))}
            className="rounded-xl bg-white text-[#262B30] px-3 py-1.5 text-xs font-black outline-none"
          >
            {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                جلسه {n}
              </option>
            ))}
          </select>

          {toast && (
            <span
              className={`inline-flex items-center gap-1 rounded-lg text-white px-2.5 py-1 text-[11px] font-black ${
                toast.type === "ok" ? "bg-emerald-500" : "bg-rose-600"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              {toast.text}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {visibleAthletes.map((ath) => {
          const st = attendanceMap[ath.id];
          return (
            <div
              key={ath.id}
              className="rounded-2xl bg-white p-3.5 border border-slate-200 shadow-xs space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-black text-[#262B30]">
                  {ath.full_name}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => markAttendance(ath.id, "present")}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-black transition ${
                      st === "present"
                        ? "bg-emerald-600 text-white shadow"
                        : "bg-slate-100 text-slate-600 hover:bg-emerald-50"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>حاضر</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => markAttendance(ath.id, "late")}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-black transition ${
                      st === "late"
                        ? "bg-amber-500 text-slate-950 shadow"
                        : "bg-slate-100 text-slate-600 hover:bg-amber-50"
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>تأخیر</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => markAttendance(ath.id, "absent")}
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-black transition ${
                      st === "absent"
                        ? "bg-[#E12626] text-white shadow"
                        : "bg-slate-100 text-slate-600 hover:bg-red-50"
                    }`}
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>غایب</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5 pt-1 border-t border-slate-100">
                {SKILLS.map((sk) => {
                  const currentVal = skillScores[`${ath.id}-${sk.key}`] || 0;
                  const nextVal = currentVal >= 4 ? 1 : currentVal + 1;
                  return (
                    <button
                      key={sk.key}
                      type="button"
                      onClick={() => setQuickSkill(ath.id, sk.key, nextVal)}
                      className="rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 py-1.5 px-2 text-center transition"
                    >
                      <div className="text-[10px] font-bold text-slate-500">
                        {sk.label}
                      </div>
                      <div className="text-xs font-black text-[#262B30]">
                        {currentVal > 0 ? `${currentVal}/۴` : "—"}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
