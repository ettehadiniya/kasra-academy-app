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

const CLASS_CODES = ["541", "542", "543", "544", "545", "546"] as const;
const WINTER_1405_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";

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
      const [attRes, skillRes] = await Promise.all([
        supabase
          .from("attendance")
          .select("athlete_id, status")
          .eq("session_number", sessionNumber),
        supabase
          .from("athlete_curriculum_assessments")
          .select("athlete_id, skill_key, score")
          .eq("session_number", sessionNumber)
          .eq("term_id", WINTER_1405_TERM_ID),
      ]);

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

      if (skillRes.data) {
        const nextSkills: Record<string, number> = {};
        for (const row of skillRes.data as Array<{
          athlete_id: string;
          skill_key: string;
          score: number;
        }>) {
          nextSkills[`${row.athlete_id}-${row.skill_key}`] = row.score;
        }
        setSkillScores(nextSkills);
      }
    }

    loadSessionData();
    return () => {
      active = false;
    };
  }, [sessionNumber]);

  async function markAttendance(athleteId: string, status: AttendanceStatus) {
    const prevStatus = attendanceMap[athleteId];
    setAttendanceMap((prev) => ({ ...prev, [athleteId]: status }));

    const { error } = await supabase.from("attendance").upsert(
      {
        athlete_id: athleteId,
        session_number: sessionNumber,
        class_code: selectedClass,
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
    const compositeKey = `${athleteId}-${skillKey}`;
    const prevVal = skillScores[compositeKey];

    setSkillScores((prev) => ({ ...prev, [compositeKey]: nextVal }));

    const { error } = await supabase
      .from("athlete_curriculum_assessments")
      .upsert(
        {
          athlete_id: athleteId,
          class_code: selectedClass,
          term_id: WINTER_1405_TERM_ID,
          session_number: sessionNumber,
          skill_key: skillKey,
          score: nextVal,
          max_score: 5,
        },
        { onConflict: "athlete_id,term_id,session_number,skill_key" }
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
          <span className="text-xs font-bold text-amber-300">جلسه:</span>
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
                  const nextVal = currentVal >= 5 ? 1 : currentVal + 1;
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
                        {currentVal > 0 ? `${currentVal}/۵` : "—"}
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
