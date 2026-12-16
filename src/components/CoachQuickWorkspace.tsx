"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Check, Clock, X, Sparkles } from "lucide-react";

interface AthleteRow {
  id: string;
  full_name: string;
  class_code?: string | null;
}

const CLASS_CODES = ["۵۳۱", "۵۳۲", "۵۳۳", "۵۳۴", "۵۳۵", "۵۳۶"];

export default function CoachQuickWorkspace() {
  const [selectedClass, setSelectedClass] = useState<string>("۵۳۱");
  const [sessionNumber, setSessionNumber] = useState<number>(1);
  const [athletes, setAthletes] = useState<AthleteRow[]>([]);
  const [attendanceMap, setAttendanceMap] = useState<
    Record<string, "present" | "late" | "absent">
  >({});
  const [skillScores, setSkillScores] = useState<Record<string, number>>({});
  const [savedToast, setSavedToast] = useState<string | null>(null);

  useEffect(() => {
    async function loadAthletes() {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, class_code")
        .eq("role", "athlete")
        .eq("is_active", true)
        .order("full_name", { ascending: true });

      if (data) setAthletes(data as AthleteRow[]);
    }
    loadAthletes();
  }, []);

  useEffect(() => {
    async function loadSessionAttendance() {
      const { data } = await supabase
        .from("attendance")
        .select("athlete_id, status")
        .eq("session_number", sessionNumber);

      if (data) {
        const map: Record<string, "present" | "late" | "absent"> = {};
        for (const row of data as Array<{
          athlete_id: string;
          status: "present" | "late" | "absent";
        }>) {
          map[row.athlete_id] = row.status;
        }
        setAttendanceMap(map);
      }
    }
    loadSessionAttendance();
  }, [sessionNumber]);

  async function markAttendance(
    athleteId: string,
    status: "present" | "late" | "absent"
  ) {
    setAttendanceMap((prev) => ({ ...prev, [athleteId]: status }));
    await supabase.from("attendance").upsert(
      {
        athlete_id: athleteId,
        session_number: sessionNumber,
        status,
      },
      { onConflict: "athlete_id,session_number" }
    );
    setSavedToast("ثبت شد");
    setTimeout(() => setSavedToast(null), 1200);
  }

  function setQuickSkill(athleteId: string, skillKey: string, val: number) {
    setSkillScores((prev) => ({ ...prev, [`${athleteId}-${skillKey}`]: val }));
    setSavedToast("نمره ثبت شد");
    setTimeout(() => setSavedToast(null), 1000);
  }

  const visibleAthletes = athletes.filter(
    (a) => !a.class_code || a.class_code === selectedClass
  );

  return (
    <div dir="rtl" className="space-y-4">
      {/* نوار انتخاب سریع کلاس و جلسه بدون هیچ حاشیه‌ای */}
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

          {savedToast && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 text-white px-2.5 py-1 text-[11px] font-black">
              <Sparkles className="h-3 w-3" />
              {savedToast}
            </span>
          )}
        </div>
      </div>

      {/* کارت‌های لمسی سریع بازیکنان */}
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

                {/* ۳ دکمه لمسی سریع حضور و غیاب */}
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

              {/* نمره‌دهی تک‌کلیکی ۴ مهارت اصلی */}
              <div className="grid grid-cols-4 gap-1.5 pt-1 border-t border-slate-100">
                {[
                  { key: "dribble", label: "دریبل" },
                  { key: "shoot", label: "شوت" },
                  { key: "footwork", label: "پای‌کار" },
                  { key: "defense", label: "دفاع" },
                ].map((sk) => {
                  const currentVal = skillScores[`${ath.id}-${sk.key}`] || 0;
                  return (
                    <button
                      key={sk.key}
                      type="button"
                      onClick={() =>
                        setQuickSkill(ath.id, sk.key, currentVal >= 5 ? 1 : currentVal + 1)
                      }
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
