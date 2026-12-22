"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  ShieldAlert,
  Dribbble,
  GraduationCap,
  Ruler,
  HeartPulse,
  Timer,
  Target,
  FileSignature,"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  ShieldAlert,
  Dribbble,
  GraduationCap,
  Ruler,
  HeartPulse,
  Timer,
  Target,
  FileSignature,
  ChevronDown,
  Save,
  Plus,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

export type ViewerRole =
  | "admin"
  | "manager"
  | "coach"
  | "instructor"
  | "parent"
  | "athlete";

interface AthleteAdvancedProfileProps {
  athleteId: string;
  viewerRole: ViewerRole;
}

interface ModuleSetting {
  module_key: string;
  title: string;
  description: string | null;
  sort_order: number;
  enabled_for_athlete: boolean;
  enabled_for_parent: boolean;
  enabled_for_coach: boolean;
}

interface WellnessLog {
  id: string;
  sleep_score: number | null;
  fatigue_score: number | null;
  soreness_score: number | null;
  stress_score: number | null;
  session_rpe: number | null;
  notes: string | null;
  log_date_jalali: string | null;
  created_at: string;
}

interface InjuryLog {
  id: string;
  body_part: string;
  injury_type: string | null;
  status: "recovering" | "light_training" | "cleared";
  start_date_jalali: string | null;
  expected_return_jalali: string | null;
  notes: string | null;
}

interface CombineTest {
  id: string;
  test_date_jalali: string | null;
  vertical_jump_standing_cm: number | null;
  vertical_jump_approach_cm: number | null;
  lane_agility_sec: number | null;
  sprint_three_quarter_sec: number | null;
  pushups_count: number | null;
  plank_seconds: number | null;
  medicine_ball_throw_m: number | null;
  notes: string | null;
}

interface IdpRecord {
  id?: string;
  term_title: string;
  superpower_1: string;
  superpower_2: string;
  priority_1: string;
  priority_2: string;
  discipline_score: number;
  coachability_score: number;
  teamwork_score: number;
  leadership_score: number;
  resilience_score: number;
  coach_notes: string;
}

function getTodayJalali(): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return "";
  }
}

function toNum(val: string): number | null {
  const cleaned = val
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseCheckedNumber(
  raw: string,
  label: string
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (!raw.trim()) return { ok: true, value: null };
  const n = toNum(raw);
  if (n === null) {
    return { ok: false, error: `مقدار «${label}» باید عدد معتبر باشد.` };
  }
  return { ok: true, value: n };
}

function clampScore(raw: string, min: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n)));
}

const MODULE_ICONS: Record<string, React.ReactNode> = {
  safety_admin: <ShieldAlert className="h-4 w-4 text-rose-700" />,
  basketball_anthro: <Dribbble className="h-4 w-4 text-amber-600" />,
  academic_goals: <GraduationCap className="h-4 w-4 text-sky-700" />,
  bio_maturity: <Ruler className="h-4 w-4 text-indigo-700" />,
  wellness_load: <HeartPulse className="h-4 w-4 text-emerald-700" />,
  combine_tests: <Timer className="h-4 w-4 text-orange-600" />,
  idp_plan: <Target className="h-4 w-4 text-purple-700" />,
  digital_waivers: <FileSignature className="h-4 w-4 text-slate-700" />,
};

export default function AthleteAdvancedProfile({
  athleteId,
  viewerRole,
}: AthleteAdvancedProfileProps) {
  const [loading, setLoading] = useState(true);
  const [modules, setModules] = useState<ModuleSetting[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; type: "ok" | "err" } | null>(
    null
  );
  const [saving, setSaving] = useState(false);

  // فیلدهای ذخیره شده در profiles
  const [profileForm, setProfileForm] = useState({
    national_id: "",
    blood_type: "",
    emergency_phone: "",
    insurance_status: "unknown",
    insurance_expiry_jalali: "",
    playing_position: "در حال استعدادیابی",
    jersey_number: "",
    shoe_size: "",
    wingspan_cm: "",
    standing_reach_cm: "",
    sitting_height_cm: "",
    father_height_cm: "",
    mother_height_cm: "",
    school_name: "",
    school_grade: "",
    term_goal: "",
    training_waiver_signed: false,
    media_consent_signed: false,
  });

  // Wellness & Injury
  const [wellnessLogs, setWellnessLogs] = useState<WellnessLog[]>([]);
  const [wellnessForm, setWellnessForm] = useState({
    sleep_score: 4,
    fatigue_score: 3,
    soreness_score: 2,
    stress_score: 2,
    session_rpe: 6,
    notes: "",
  });

  const [injuryLogs, setInjuryLogs] = useState<InjuryLog[]>([]);
  const [injuryForm, setInjuryForm] = useState({
    body_part: "",
    injury_type: "",
    status: "recovering" as "recovering" | "light_training" | "cleared",
    start_date_jalali: getTodayJalali(),
    expected_return_jalali: "",
    notes: "",
  });

  // Combine Tests
  const [combineTests, setCombineTests] = useState<CombineTest[]>([]);
  const [combineForm, setCombineForm] = useState({
    test_date_jalali: getTodayJalali(),
    vertical_jump_standing_cm: "",
    vertical_jump_approach_cm: "",
    lane_agility_sec: "",
    sprint_three_quarter_sec: "",
    pushups_count: "",
    plank_seconds: "",
    medicine_ball_throw_m: "",
    notes: "",
  });

  // IDP
  const [idp, setIdp] = useState<IdpRecord>({
    term_title: "ترم جاری",
    superpower_1: "",
    superpower_2: "",
    priority_1: "",
    priority_2: "",
    discipline_score: 4,
    coachability_score: 4,
    teamwork_score: 4,
    leadership_score: 3,
    resilience_score: 4,
    coach_notes: "",
  });

  const isStaff =
    viewerRole === "admin" ||
    viewerRole === "manager" ||
    viewerRole === "coach" ||
    viewerRole === "instructor";

  const canEditSafety = isStaff || viewerRole === "parent";
  const canSignWaivers =
    viewerRole === "parent" ||
    viewerRole === "admin" ||
    viewerRole === "manager";

  const loadData = useCallback(async () => {
    if (!athleteId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [modRes, profRes, wellRes, injRes, combRes, idpRes] =
        await Promise.all([
          supabase
            .from("profile_module_settings")
            .select("*")
            .order("sort_order", { ascending: true }),
          supabase
            .from("profiles")
            .select(
              "national_id, blood_type, emergency_phone, insurance_status, insurance_expiry_jalali, playing_position, jersey_number, shoe_size, wingspan_cm, standing_reach_cm, sitting_height_cm, father_height_cm, mother_height_cm, school_name, school_grade, term_goal, training_waiver_signed, media_consent_signed"
            )
            .eq("id", athleteId)
            .maybeSingle(),
          supabase
            .from("athlete_wellness_logs")
            .select("*")
            .eq("athlete_id", athleteId)
            .order("created_at", { ascending: false })
            .limit(5),
          supabase
            .from("athlete_injury_logs")
            .select("*")
            .eq("athlete_id", athleteId)
            .order("created_at", { ascending: false })
            .limit(8),
          supabase
            .from("athlete_combine_tests")
            .select("*")
            .eq("athlete_id", athleteId)
            .order("created_at", { ascending: false })
            .limit(5),
          supabase
            .from("athlete_idp")
            .select("*")
            .eq("athlete_id", athleteId)
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

      if (!modRes.error && modRes.data) {
        setModules(modRes.data as ModuleSetting[]);
      }

      if (!profRes.error && profRes.data) {
        const p = profRes.data;
        setProfileForm({
          national_id: p.national_id || "",
          blood_type: p.blood_type || "",
          emergency_phone: p.emergency_phone || "",
          insurance_status: p.insurance_status || "unknown",
          insurance_expiry_jalali: p.insurance_expiry_jalali || "",
          playing_position: p.playing_position || "در حال استعدادیابی",
          jersey_number: p.jersey_number != null ? String(p.jersey_number) : "",
          shoe_size: p.shoe_size != null ? String(p.shoe_size) : "",
          wingspan_cm: p.wingspan_cm != null ? String(p.wingspan_cm) : "",
          standing_reach_cm:
            p.standing_reach_cm != null ? String(p.standing_reach_cm) : "",
          sitting_height_cm:
            p.sitting_height_cm != null ? String(p.sitting_height_cm) : "",
          father_height_cm:
            p.father_height_cm != null ? String(p.father_height_cm) : "",
          mother_height_cm:
            p.mother_height_cm != null ? String(p.mother_height_cm) : "",
          school_name: p.school_name || "",
          school_grade: p.school_grade || "",
          term_goal: p.term_goal || "",
          training_waiver_signed: Boolean(p.training_waiver_signed),
          media_consent_signed: Boolean(p.media_consent_signed),
        });
      }

      if (!wellRes.error && wellRes.data) {
        setWellnessLogs(wellRes.data as WellnessLog[]);
      }
      if (!injRes.error && injRes.data) {
        setInjuryLogs(injRes.data as InjuryLog[]);
      }
      if (!combRes.error && combRes.data) {
        setCombineTests(combRes.data as CombineTest[]);
      }
      if (!idpRes.error && idpRes.data) {
        const d = idpRes.data;
        setIdp({
          id: d.id,
          term_title: d.term_title || "ترم جاری",
          superpower_1: d.superpower_1 || "",
          superpower_2: d.superpower_2 || "",
          priority_1: d.priority_1 || "",
          priority_2: d.priority_2 || "",
          discipline_score: d.discipline_score ?? 4,
          coachability_score: d.coachability_score ?? 4,
          teamwork_score: d.teamwork_score ?? 4,
          leadership_score: d.leadership_score ?? 3,
          resilience_score: d.resilience_score ?? 4,
          coach_notes: d.coach_notes || "",
        });
      }
    } finally {
      setLoading(false);
    }
  }, [athleteId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // فیلتر کردن ماژول‌های مجاز بر اساس نقش کاربر
  const visibleModules = useMemo(() => {
    if (viewerRole === "admin" || viewerRole === "manager") return modules;
    return modules.filter((m) => {
      if (viewerRole === "athlete") return m.enabled_for_athlete;
      if (viewerRole === "parent") return m.enabled_for_parent;
      if (viewerRole === "coach" || viewerRole === "instructor") {
        return m.enabled_for_coach;
      }
      return false;
    });
  }, [modules, viewerRole]);

  // تخمین قد نهایی (فرمول Mid-Parental Height برای پسران)
  const estimatedAdultHeight = useMemo(() => {
    const f = toNum(profileForm.father_height_cm);
    const m = toNum(profileForm.mother_height_cm);
    if (!f || !m || f <= 0 || m <= 0) return null;
    return ((f + m + 13) / 2).toFixed(1);
  }, [profileForm.father_height_cm, profileForm.mother_height_cm]);

  const activeInjuryCount = useMemo(
    () => injuryLogs.filter((i) => i.status !== "cleared").length,
    [injuryLogs]
  );

  async function saveProfileFields(
    payload: Record<string, string | number | boolean | null>,
    successText: string
  ) {
    if (!athleteId) return;
    setSaving(true);
    setMsg(null);
    const { error } = await supabase
      .from("profiles")
      .update(payload)
      .eq("id", athleteId);

    if (error) {
      setMsg({ text: "خطا در ذخیره اطلاعات: " + error.message, type: "err" });
    } else {
      setMsg({ text: successText, type: "ok" });
    }
    setSaving(false);
  }

  async function handleAddWellness(e: React.FormEvent) {
    e.preventDefault();
    if (!athleteId) return;
    setSaving(true);
    setMsg(null);
    const { error } = await supabase.from("athlete_wellness_logs").insert({
      athlete_id: athleteId,
      sleep_score: wellnessForm.sleep_score,
      fatigue_score: wellnessForm.fatigue_score,
      soreness_score: wellnessForm.soreness_score,
      stress_score: wellnessForm.stress_score,
      session_rpe: wellnessForm.session_rpe,
      notes: wellnessForm.notes.trim() || null,
      log_date_jalali: getTodayJalali(),
    });
    if (error) {
      setMsg({
        text: "خطا در ثبت چک‌این آمادگی: " + error.message,
        type: "err",
      });
    } else {
      setMsg({ text: "چک‌این آمادگی و فشار تمرین ثبت شد.", type: "ok" });
      setWellnessForm((f) => ({ ...f, notes: "" }));
      await loadData();
    }
    setSaving(false);
  }

  async function handleAddInjury(e: React.FormEvent) {
    e.preventDefault();
    if (!athleteId || !injuryForm.body_part.trim()) return;
    setSaving(true);
    setMsg(null);
    const { error } = await supabase.from("athlete_injury_logs").insert({
      athlete_id: athleteId,
      body_part: injuryForm.body_part.trim(),
      injury_type: injuryForm.injury_type.trim() || null,
      status: injuryForm.status,
      start_date_jalali:
        injuryForm.start_date_jalali.trim() || getTodayJalali(),
      expected_return_jalali: injuryForm.expected_return_jalali.trim() || null,
      notes: injuryForm.notes.trim() || null,
    });
    if (error) {
      setMsg({
        text: "خطا در ثبت آسیب‌دیدگی: " + error.message,
        type: "err",
      });
    } else {
      setMsg({ text: "گزارش آسیب‌دیدگی ثبت شد.", type: "ok" });
      setInjuryForm({
        body_part: "",
        injury_type: "",
        status: "recovering",
        start_date_jalali: getTodayJalali(),
        expected_return_jalali: "",
        notes: "",
      });
      await loadData();
    }
    setSaving(false);
  }

  async function handleUpdateInjuryStatus(
    id: string,
    status: "recovering" | "light_training" | "cleared"
  ) {
    setSaving(true);
    setMsg(null);
    const { error } = await supabase
      .from("athlete_injury_logs")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) {
      setMsg({
        text: "خطا در تغییر وضعیت مصدومیت: " + error.message,
        type: "err",
      });
    } else {
      setMsg({ text: "وضعیت مصدومیت به‌روزرسانی شد.", type: "ok" });
      await loadData();
    }
    setSaving(false);
  }

  async function handleAddCombine(e: React.FormEvent) {
    e.preventDefault();
    if (!athleteId) return;

    const standing = parseCheckedNumber(
      combineForm.vertical_jump_standing_cm,
      "پرش عمودی درجا"
    );
    const approach = parseCheckedNumber(
      combineForm.vertical_jump_approach_cm,
      "پرش با گام"
    );
    const agility = parseCheckedNumber(
      combineForm.lane_agility_sec,
      "چابکی Lane Agility"
    );
    const sprint = parseCheckedNumber(
      combineForm.sprint_three_quarter_sec,
      "اسپرینت ۳/۴ زمین"
    );
    const pushups = parseCheckedNumber(combineForm.pushups_count, "تعداد شنا");
    const plank = parseCheckedNumber(combineForm.plank_seconds, "پلانک");
    const medBall = parseCheckedNumber(
      combineForm.medicine_ball_throw_m,
      "پرتاب مدیسن‌بال"
    );

    const invalid = [
      standing,
      approach,
      agility,
      sprint,
      pushups,
      plank,
      medBall,
    ].find((r) => !r.ok);

    if (invalid && !invalid.ok) {
      setMsg({ text: invalid.error, type: "err" });
      return;
    }

    setSaving(true);
    setMsg(null);
    const { error } = await supabase.from("athlete_combine_tests").insert({
      athlete_id: athleteId,
      test_date_jalali:
        combineForm.test_date_jalali.trim() || getTodayJalali(),
      vertical_jump_standing_cm: standing.ok ? standing.value : null,
      vertical_jump_approach_cm: approach.ok ? approach.value : null,
      lane_agility_sec: agility.ok ? agility.value : null,
      sprint_three_quarter_sec: sprint.ok ? sprint.value : null,
      pushups_count: pushups.ok ? pushups.value : null,
      plank_seconds: plank.ok ? plank.value : null,
      medicine_ball_throw_m: medBall.ok ? medBall.value : null,
      notes: combineForm.notes.trim() || null,
    });
    if (error) {
      setMsg({
        text: "خطا در ثبت تست کومباین: " + error.message,
        type: "err",
      });
    } else {
      setMsg({ text: "رکورد تست کومباین با موفقیت ثبت شد.", type: "ok" });
      setCombineForm({
        test_date_jalali: getTodayJalali(),
        vertical_jump_standing_cm: "",
        vertical_jump_approach_cm: "",
        lane_agility_sec: "",
        sprint_three_quarter_sec: "",
        pushups_count: "",
        plank_seconds: "",
        medicine_ball_throw_m: "",
        notes: "",
      });
      await loadData();
    }
    setSaving(false);
  }

  async function handleSaveIdp(e: React.FormEvent) {
    e.preventDefault();
    if (!athleteId) return;
    setSaving(true);
    setMsg(null);
    const payload = {
      athlete_id: athleteId,
      term_title: idp.term_title.trim() || "ترم جاری",
      superpower_1: idp.superpower_1.trim() || null,
      superpower_2: idp.superpower_2.trim() || null,
      priority_1: idp.priority_1.trim() || null,
      priority_2: idp.priority_2.trim() || null,
      discipline_score: idp.discipline_score,
      coachability_score: idp.coachability_score,
      teamwork_score: idp.teamwork_score,
      leadership_score: idp.leadership_score,
      resilience_score: idp.resilience_score,
      coach_notes: idp.coach_notes.trim() || null,
      updated_at: new Date().toISOString(),
    };

    const res = idp.id
      ? await supabase.from("athlete_idp").update(payload).eq("id", idp.id)
      : await supabase.from("athlete_idp").insert(payload);

    if (res.error) {
      setMsg({
        text: "خطا در ذخیره برنامه توسعه فردی: " + res.error.message,
        type: "err",
      });
    } else {
      setMsg({ text: "برنامه توسعه فردی (IDP) ذخیره شد.", type: "ok" });
      await loadData();
    }
    setSaving(false);
  }

  if (loading || visibleModules.length === 0) return null;

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-black text-slate-900">
          پرونده جامع و استاندارد بازیکن
        </h4>
        <span className="text-[11px] font-bold text-slate-500">
          برای مشاهده یا ویرایش، روی هر بخش کلیک کنید
        </span>
      </div>

      {msg && (
        <div
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
            msg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {msg.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      <div className="space-y-2">
        {visibleModules.map((mod) => {
          const isOpen = openKey === mod.module_key;
          const insuranceWarning =
            mod.module_key === "safety_admin" &&
            (profileForm.insurance_status === "expired" ||
              profileForm.insurance_status === "none");

          return (
            <div
              key={mod.module_key}
              className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50/40"
            >
              <button
                type="button"
                onClick={() => {
                  setOpenKey(isOpen ? null : mod.module_key);
                  setMsg(null);
                }}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-3 text-right bg-white hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-2.5 flex-wrap">
                  {MODULE_ICONS[mod.module_key]}
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                    {mod.title}
                  </span>
                  {insuranceWarning && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-black">
                      <AlertTriangle className="h-3 w-3" />
                      نیاز به تمدید بیمه
                    </span>
                  )}
                  {mod.module_key === "wellness_load" &&
                    activeInjuryCount > 0 && (
                      <span className="rounded-md bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-black">
                        {activeInjuryCount} مصدومیت فعال
                      </span>
                    )}
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-slate-500 transition-transform ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {isOpen && (
                <div className="p-3.5 border-t border-slate-200 bg-white space-y-3 text-xs">
                  {/* ۱. اطلاعات ایمنی و اداری */}
                  {mod.module_key === "safety_admin" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            وضعیت بیمه ورزشی
                          </label>
                          <select
                            disabled={!canEditSafety}
                            value={profileForm.insurance_status}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                insurance_status: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold disabled:bg-slate-50 disabled:text-slate-500"
                          >
                            <option value="valid">دارای بیمه معتبر</option>
                            <option value="expired">منقضی شده</option>
                            <option value="none">فاقد بیمه ورزشی</option>
                            <option value="unknown">نامشخص</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            تاریخ انقضای بیمه (شمسی)
                          </label>
                          <input
                            type="text"
                            disabled={!canEditSafety}
                            placeholder="مثلاً 1405/09/15"
                            value={profileForm.insurance_expiry_jalali}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                insurance_expiry_jalali: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50 disabled:text-slate-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            کد ملی بازیکن
                          </label>
                          <input
                            type="text"
                            disabled={!canEditSafety}
                            value={profileForm.national_id}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                national_id: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50 disabled:text-slate-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            شماره تماس اضطراری دوم
                          </label>
                          <input
                            type="text"
                            disabled={!canEditSafety}
                            placeholder="0915..."
                            value={profileForm.emergency_phone}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                emergency_phone: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50 disabled:text-slate-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            گروه خونی
                          </label>
                          <select
                            disabled={!canEditSafety}
                            value={profileForm.blood_type}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                blood_type: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold disabled:bg-slate-50 disabled:text-slate-500"
                          >
                            <option value="">انتخاب کنید</option>
                            {[
                              "A+",
                              "A-",
                              "B+",
                              "B-",
                              "AB+",
                              "AB-",
                              "O+",
                              "O-",
                            ].map((bt) => (
                              <option key={bt} value={bt}>
                                {bt}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {canEditSafety && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            saveProfileFields(
                              {
                                national_id:
                                  profileForm.national_id.trim() || null,
                                blood_type: profileForm.blood_type || null,
                                emergency_phone:
                                  profileForm.emergency_phone.trim() || null,
                                insurance_status: profileForm.insurance_status,
                                insurance_expiry_jalali:
                                  profileForm.insurance_expiry_jalali.trim() ||
                                  null,
                              },
                              "اطلاعات ایمنی و بیمه ورزشی ذخیره شد."
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold disabled:opacity-50"
                        >
                          <Save className="h-3.5 w-3.5" />
                          ذخیره اطلاعات ایمنی و اداری
                        </button>
                      )}
                    </div>
                  )}

                  {/* ۲. اطلاعات تخصصی بسکتبال و آنتروپومتری */}
                  {mod.module_key === "basketball_anthro" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            پست بازی / پیشنهادی
                          </label>
                          <select
                            value={profileForm.playing_position}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                playing_position: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                          >
                            <option value="در حال استعدادیابی">
                              در حال استعدادیابی
                            </option>
                            <option value="گارد رأس (PG)">گارد رأس (PG)</option>
                            <option value="شوتینگ گارد (SG)">
                              شوتینگ گارد (SG)
                            </option>
                            <option value="اسمال فوروارد (SF)">
                              اسمال فوروارد (SF)
                            </option>
                            <option value="پاور فوروارد (PF)">
                              پاور فوروارد (PF)
                            </option>
                            <option value="سنتر (C)">سنتر (C)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            شماره پیراهن
                          </label>
                          <input
                            type="text"
                            placeholder="مثلاً 23"
                            value={profileForm.jersey_number}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                jersey_number: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            سایز کفش ورزشی
                          </label>
                          <input
                            type="text"
                            placeholder="مثلاً 40"
                            value={profileForm.shoe_size}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                shoe_size: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            طول بال دست‌ها Wingspan (سم)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="مثلاً 165"
                            value={profileForm.wingspan_cm}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                wingspan_cm: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          const wingspan = parseCheckedNumber(
                            profileForm.wingspan_cm,
                            "طول بال دست‌ها"
                          );
                          if (!wingspan.ok) {
                            setMsg({ text: wingspan.error, type: "err" });
                            return;
                          }
                          void saveProfileFields(
                            {
                              playing_position: profileForm.playing_position,
                              jersey_number:
                                profileForm.jersey_number.trim() || null,
                              shoe_size: profileForm.shoe_size.trim() || null,
                              wingspan_cm: wingspan.value,
                            },
                            "اطلاعات بسکتبالی و آنتروپومتری ذخیره شد."
                          );
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        ذخیره اطلاعات بسکتبالی
                      </button>
                    </div>
                  )}

                  {/* ۳. اطلاعات تحصیلی و هدف ترم */}
                  {mod.module_key === "academic_goals" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            پایه تحصیلی
                          </label>
                          <input
                            type="text"
                            placeholder="مثلاً پنجم ابتدایی"
                            value={profileForm.school_grade}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                school_grade: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            نام مدرسه
                          </label>
                          <input
                            type="text"
                            value={profileForm.school_name}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                school_name: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 mb-1">
                          هدف شخصی بازیکن در این ترم
                        </label>
                        <input
                          type="text"
                          placeholder="مثلاً افزایش دقت شوت منطقه‌ای و سرعت دریبل دست چپ"
                          value={profileForm.term_goal}
                          onChange={(e) =>
                            setProfileForm((f) => ({
                              ...f,
                              term_goal: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          saveProfileFields(
                            {
                              school_grade:
                                profileForm.school_grade.trim() || null,
                              school_name:
                                profileForm.school_name.trim() || null,
                              term_goal: profileForm.term_goal.trim() || null,
                            },
                            "اطلاعات تحصیلی و هدف ترم ذخیره شد."
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        ذخیره اطلاعات تحصیلی
                      </button>
                    </div>
                  )}

                  {/* ۴. بلوغ بیولوژیکی و آنتروپومتری پیشرفته */}
                  {mod.module_key === "bio_maturity" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            قد نشسته (سم) - PHV
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={profileForm.sitting_height_cm}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                sitting_height_cm: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            Standing Reach (سم)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={profileForm.standing_reach_cm}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                standing_reach_cm: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            قد پدر (سم)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={profileForm.father_height_cm}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                father_height_cm: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            قد مادر (سم)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={profileForm.mother_height_cm}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                mother_height_cm: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                      </div>

                      {estimatedAdultHeight && (
                        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-2 text-xs font-bold text-indigo-900">
                          تخمین قد بزرگسالی (فرمول پسران بر اساس قد والدین):{" "}
                          <span className="text-sm font-black">
                            {estimatedAdultHeight} سانتی‌متر
                          </span>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          const sitting = parseCheckedNumber(
                            profileForm.sitting_height_cm,
                            "قد نشسته"
                          );
                          const reach = parseCheckedNumber(
                            profileForm.standing_reach_cm,
                            "Standing Reach"
                          );
                          const father = parseCheckedNumber(
                            profileForm.father_height_cm,
                            "قد پدر"
                          );
                          const mother = parseCheckedNumber(
                            profileForm.mother_height_cm,
                            "قد مادر"
                          );
                          const invalid = [
                            sitting,
                            reach,
                            father,
                            mother,
                          ].find((r) => !r.ok);
                          if (invalid && !invalid.ok) {
                            setMsg({ text: invalid.error, type: "err" });
                            return;
                          }
                          void saveProfileFields(
                            {
                              sitting_height_cm: sitting.ok
                                ? sitting.value
                                : null,
                              standing_reach_cm: reach.ok ? reach.value : null,
                              father_height_cm: father.ok ? father.value : null,
                              mother_height_cm: mother.ok ? mother.value : null,
                            },
                            "شاخص‌های بلوغ بیولوژیکی ذخیره شد."
                          );
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        ذخیره اطلاعات بلوغ و رشد
                      </button>
                    </div>
                  )}

                  {/* ۵. پایش آمادگی روزانه و آسیب‌دیدگی */}
                  {mod.module_key === "wellness_load" && (
                    <div className="space-y-4">
                      <form
                        onSubmit={handleAddWellness}
                        className="rounded-xl bg-slate-50 p-3 border border-slate-200 space-y-2.5"
                      >
                        <div className="font-extrabold text-slate-800">
                          ثبت چک‌این آمادگی (۱ تا ۵) و فشار تمرین RPE (۱ تا ۱۰)
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          {(
                            [
                              ["sleep_score", "کیفیت خواب (1-5)", 5],
                              ["fatigue_score", "خستگی (1-5)", 5],
                              ["soreness_score", "کوفتگی (1-5)", 5],
                              ["stress_score", "استرس (1-5)", 5],
                              ["session_rpe", "فشار RPE (1-10)", 10],
                            ] as const
                          ).map(([key, label, max]) => (
                            <div key={key}>
                              <label className="block text-[10px] font-bold text-slate-500 mb-1">
                                {label}
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={max}
                                value={wellnessForm[key]}
                                onChange={(e) =>
                                  setWellnessForm((f) => ({
                                    ...f,
                                    [key]: clampScore(e.target.value, 1, max),
                                  }))
                                }
                                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                              />
                            </div>
                          ))}
                        </div>
                        <input
                          type="text"
                          placeholder="یادداشت وضعیت امروز (اختیاری)"
                          value={wellnessForm.notes}
                          onChange={(e) =>
                            setWellnessForm((f) => ({
                              ...f,
                              notes: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          ثبت وضعیت امروز
                        </button>
                      </form>

                      {wellnessLogs.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-slate-600">
                            آخرین چک‌این‌های ثبت‌شده:
                          </div>
                          {wellnessLogs.map((w) => (
                            <div
                              key={w.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px]"
                            >
                              <span>
                                خواب: <strong>{w.sleep_score ?? "—"}</strong> |
                                خستگی: <strong>{w.fatigue_score ?? "—"}</strong>{" "}
                                | کوفتگی:{" "}
                                <strong>{w.soreness_score ?? "—"}</strong> |
                                استرس: <strong>{w.stress_score ?? "—"}</strong>{" "}
                                | RPE:{" "}
                                <strong className="text-rose-700">
                                  {w.session_rpe ?? "—"}/10
                                </strong>
                                {w.notes ? (
                                  <span className="text-slate-500">
                                    {" "}
                                    • {w.notes}
                                  </span>
                                ) : null}
                              </span>
                              <span className="text-slate-500">
                                {w.log_date_jalali || "—"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* ثبت و تاریخچه آسیب‌دیدگی */}
                      <form
                        onSubmit={handleAddInjury}
                        className="rounded-xl bg-rose-50/50 p-3 border border-rose-200/70 space-y-2.5"
                      >
                        <div className="font-extrabold text-rose-900">
                          ثبت آسیب‌دیدگی جدید (Injury Log)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                          <input
                            type="text"
                            required
                            placeholder="ناحیه (مثلاً مچ پای راست)"
                            value={injuryForm.body_part}
                            onChange={(e) =>
                              setInjuryForm((f) => ({
                                ...f,
                                body_part: e.target.value,
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="نوع آسیب (مثلاً پیچ‌خوردگی)"
                            value={injuryForm.injury_type}
                            onChange={(e) =>
                              setInjuryForm((f) => ({
                                ...f,
                                injury_type: e.target.value,
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <select
                            value={injuryForm.status}
                            onChange={(e) =>
                              setInjuryForm((f) => ({
                                ...f,
                                status: e.target.value as InjuryLog["status"],
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                          >
                            <option value="recovering">در حال ریکاوری</option>
                            <option value="light_training">تمرین سبک</option>
                            <option value="cleared">آماده مسابقه</option>
                          </select>
                          <input
                            type="text"
                            placeholder="تاریخ بازگشت احتمالی"
                            value={injuryForm.expected_return_jalali}
                            onChange={(e) =>
                              setInjuryForm((f) => ({
                                ...f,
                                expected_return_jalali: e.target.value,
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <input
                          type="text"
                          placeholder="توضیحات آسیب‌دیدگی یا توصیه پزشک (اختیاری)"
                          value={injuryForm.notes}
                          onChange={(e) =>
                            setInjuryForm((f) => ({
                              ...f,
                              notes: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex items-center gap-1 rounded-xl bg-rose-700 hover:bg-rose-800 text-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          ثبت آسیب‌دیدگی
                        </button>
                      </form>

                      {injuryLogs.length > 0 && (
                        <div className="space-y-1.5">
                          {injuryLogs.map((inj) => (
                            <div
                              key={inj.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-[11px]"
                            >
                              <div className="space-y-0.5">
                                <div>
                                  <strong className="text-slate-900">
                                    {inj.body_part}
                                  </strong>{" "}
                                  {inj.injury_type ? `(${inj.injury_type})` : ""}{" "}
                                  •{" "}
                                  <span className="text-slate-500">
                                    شروع: {inj.start_date_jalali || "—"}
                                  </span>
                                  {inj.expected_return_jalali ? (
                                    <span className="text-slate-500">
                                      {" "}
                                      • بازگشت احتمالی:{" "}
                                      {inj.expected_return_jalali}
                                    </span>
                                  ) : null}
                                </div>
                                {inj.notes && (
                                  <div className="text-slate-500">
                                    {inj.notes}
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                {isStaff ? (
                                  <select
                                    disabled={saving}
                                    value={inj.status}
                                    onChange={(e) =>
                                      void handleUpdateInjuryStatus(
                                        inj.id,
                                        e.target.value as InjuryLog["status"]
                                      )
                                    }
                                    className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-bold disabled:opacity-50"
                                  >
                                    <option value="recovering">
                                      در حال ریکاوری
                                    </option>
                                    <option value="light_training">
                                      تمرین سبک
                                    </option>
                                    <option value="cleared">آماده مسابقه</option>
                                  </select>
                                ) : (
                                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold">
                                    {inj.status === "cleared"
                                      ? "آماده مسابقه"
                                      : inj.status === "light_training"
                                      ? "تمرین سبک"
                                      : "در حال ریکاوری"}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ۶. تست‌های استاندارد کومباین بسکتبال */}
                  {mod.module_key === "combine_tests" && (
                    <div className="space-y-3">
                      {isStaff && (
                        <form
                          onSubmit={handleAddCombine}
                          className="rounded-xl bg-slate-50 p-3 border border-slate-200 space-y-2.5"
                        >
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <input
                              type="text"
                              placeholder="تاریخ تست (شمسی)"
                              value={combineForm.test_date_jalali}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  test_date_jalali: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="پرش عمودی درجا (سم)"
                              value={combineForm.vertical_jump_standing_cm}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  vertical_jump_standing_cm: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="پرش با گام (سم)"
                              value={combineForm.vertical_jump_approach_cm}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  vertical_jump_approach_cm: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="چابکی Lane Agility (ثانیه)"
                              value={combineForm.lane_agility_sec}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  lane_agility_sec: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="اسپرینت ۳/۴ زمین (ثانیه)"
                              value={combineForm.sprint_three_quarter_sec}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  sprint_three_quarter_sec: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              inputMode="numeric"
                              placeholder="تعداد شنا"
                              value={combineForm.pushups_count}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  pushups_count: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              inputMode="numeric"
                              placeholder="پلانک (ثانیه)"
                              value={combineForm.plank_seconds}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  plank_seconds: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="پرتاب مدیسن‌بال (متر)"
                              value={combineForm.medicine_ball_throw_m}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  medicine_ball_throw_m: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <input
                            type="text"
                            placeholder="یادداشت تست کومباین (اختیاری)"
                            value={combineForm.notes}
                            onChange={(e) =>
                              setCombineForm((f) => ({
                                ...f,
                                notes: e.target.value,
                              }))
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            ثبت رکورد تست کومباین
                          </button>
                        </form>
                      )}

                      {combineTests.length === 0 ? (
                        <p className="text-slate-400">
                          هنوز رکورد تست کومباینی ثبت نشده است.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {combineTests.map((t) => (
                            <div
                              key={t.id}
                              className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-[11px] flex flex-wrap gap-x-4 gap-y-1"
                            >
                              <strong className="text-slate-900">
                                {t.test_date_jalali || "—"}
                              </strong>
                              <span>
                                پرش درجا: {t.vertical_jump_standing_cm ?? "—"}{" "}
                                سم
                              </span>
                              <span>
                                پرش گام: {t.vertical_jump_approach_cm ?? "—"}{" "}
                                سم
                              </span>
                              <span>
                                چابکی: {t.lane_agility_sec ?? "—"} ث
                              </span>
                              <span>
                                اسپرینت: {t.sprint_three_quarter_sec ?? "—"} ث
                              </span>
                              <span>شنا: {t.pushups_count ?? "—"}</span>
                              <span>پلانک: {t.plank_seconds ?? "—"} ث</span>
                              <span>
                                مدیسن‌بال: {t.medicine_ball_throw_m ?? "—"} متر
                              </span>
                              {t.notes && (
                                <span className="w-full text-slate-500">
                                  یادداشت: {t.notes}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ۷. برنامه توسعه فردی (IDP) */}
                  {mod.module_key === "idp_plan" && (
                    <form onSubmit={handleSaveIdp} className="space-y-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 mb-1">
                          عنوان ترم
                        </label>
                        <input
                          type="text"
                          disabled={!isStaff}
                          placeholder="مثلاً ترم پاییز ۱۴۰۵"
                          value={idp.term_title}
                          onChange={(e) =>
                            setIdp((d) => ({ ...d, term_title: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          disabled={!isStaff}
                          placeholder="نقطه قوت ۱ (Superpower)"
                          value={idp.superpower_1}
                          onChange={(e) =>
                            setIdp((d) => ({
                              ...d,
                              superpower_1: e.target.value,
                            }))
                          }
                          className="rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50"
                        />
                        <input
                          type="text"
                          disabled={!isStaff}
                          placeholder="نقطه قوت ۲ (Superpower)"
                          value={idp.superpower_2}
                          onChange={(e) =>
                            setIdp((d) => ({
                              ...d,
                              superpower_2: e.target.value,
                            }))
                          }
                          className="rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50"
                        />
                        <input
                          type="text"
                          disabled={!isStaff}
                          placeholder="اولویت بهبود ۱ در این ترم"
                          value={idp.priority_1}
                          onChange={(e) =>
                            setIdp((d) => ({ ...d, priority_1: e.target.value }))
                          }
                          className="rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50"
                        />
                        <input
                          type="text"
                          disabled={!isStaff}
                          placeholder="اولویت بهبود ۲ در این ترم"
                          value={idp.priority_2}
                          onChange={(e) =>
                            setIdp((d) => ({ ...d, priority_2: e.target.value }))
                          }
                          className="rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50"
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {(
                          [
                            ["discipline_score", "انضباط"],
                            ["coachability_score", "مربی‌پذیری"],
                            ["teamwork_score", "کار تیمی"],
                            ["leadership_score", "رهبری"],
                            ["resilience_score", "واکنش به اشتباه"],
                          ] as const
                        ).map(([key, label]) => (
                          <div key={key}>
                            <label className="block text-[10px] font-bold text-slate-500 mb-1">
                              {label} (1-5)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={5}
                              disabled={!isStaff}
                              value={idp[key]}
                              onChange={(e) =>
                                setIdp((d) => ({
                                  ...d,
                                  [key]: clampScore(e.target.value, 1, 5),
                                }))
                              }
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold disabled:bg-slate-50"
                            />
                          </div>
                        ))}
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 mb-1">
                          یادداشت و جمع‌بندی مربی
                        </label>
                        <textarea
                          rows={2}
                          disabled={!isStaff}
                          placeholder="توصیه‌های فنی و رفتاری مربی برای این ترم..."
                          value={idp.coach_notes}
                          onChange={(e) =>
                            setIdp((d) => ({
                              ...d,
                              coach_notes: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50"
                        />
                      </div>

                      {isStaff && (
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold disabled:opacity-50"
                        >
                          <Save className="h-3.5 w-3.5" />
                          ذخیره برنامه توسعه فردی (IDP)
                        </button>
                      )}
                    </form>
                  )}

                  {/* ۸. مدارک قانونی و رضایت‌نامه‌های دیجیتال */}
                  {mod.module_key === "digital_waivers" && (
                    <div className="space-y-3">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!canSignWaivers}
                          checked={profileForm.training_waiver_signed}
                          onChange={(e) =>
                            setProfileForm((f) => ({
                              ...f,
                              training_waiver_signed: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-rose-700 disabled:opacity-50"
                        />
                        <span className="font-bold text-slate-800">
                          رضایت‌نامه ولی جهت حضور در تمرینات و مسابقات آکادمی
                          تأیید می‌شود.
                        </span>
                      </label>

                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!canSignWaivers}
                          checked={profileForm.media_consent_signed}
                          onChange={(e) =>
                            setProfileForm((f) => ({
                              ...f,
                              media_consent_signed: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-rose-700 disabled:opacity-50"
                        />
                        <span className="font-bold text-slate-800">
                          رضایت‌نامه انتشار عکس و ویدیوهای آموزشی/مسابقه‌ای در
                          صفحات رسمی باشگاه تأیید می‌شود.
                        </span>
                      </label>

                      {canSignWaivers ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            saveProfileFields(
                              {
                                training_waiver_signed:
                                  profileForm.training_waiver_signed,
                                media_consent_signed:
                                  profileForm.media_consent_signed,
                                waiver_signed_at: new Date().toISOString(),
                              },
                              "وضعیت رضایت‌نامه‌های دیجیتال ثبت شد."
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold disabled:opacity-50"
                        >
                          <Save className="h-3.5 w-3.5" />
                          ثبت رضایت‌نامه‌ها
                        </button>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          تأیید و ثبت رضایت‌نامه‌ها فقط توسط ولی یا مدیر آکادمی
                          امکان‌پذیر است.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
  ChevronDown,
  Save,
  Plus,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

export type ViewerRole = "admin" | "manager" | "coach" | "parent" | "athlete";

interface AthleteAdvancedProfileProps {
  athleteId: string;
  viewerRole: ViewerRole;
}

interface ModuleSetting {
  module_key: string;
  title: string;
  description: string | null;
  sort_order: number;
  enabled_for_athlete: boolean;
  enabled_for_parent: boolean;
  enabled_for_coach: boolean;
}

interface WellnessLog {
  id: string;
  sleep_score: number | null;
  fatigue_score: number | null;
  soreness_score: number | null;
  stress_score: number | null;
  session_rpe: number | null;
  notes: string | null;
  log_date_jalali: string | null;
  created_at: string;
}

interface InjuryLog {
  id: string;
  body_part: string;
  injury_type: string | null;
  status: "recovering" | "light_training" | "cleared";
  start_date_jalali: string | null;
  expected_return_jalali: string | null;
  notes: string | null;
}

interface CombineTest {
  id: string;
  test_date_jalali: string | null;
  vertical_jump_standing_cm: number | null;
  vertical_jump_approach_cm: number | null;
  lane_agility_sec: number | null;
  sprint_three_quarter_sec: number | null;
  pushups_count: number | null;
  plank_seconds: number | null;
  medicine_ball_throw_m: number | null;
  notes: string | null;
}

interface IdpRecord {
  id?: string;
  term_title: string;
  superpower_1: string;
  superpower_2: string;
  priority_1: string;
  priority_2: string;
  discipline_score: number;
  coachability_score: number;
  teamwork_score: number;
  leadership_score: number;
  resilience_score: number;
  coach_notes: string;
}

function getTodayJalali(): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return "";
  }
}

function toNum(val: string): number | null {
  const cleaned = val
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isNaN(n) ? null : n;
}

const MODULE_ICONS: Record<string, React.ReactNode> = {
  safety_admin: <ShieldAlert className="h-4 w-4 text-rose-700" />,
  basketball_anthro: <Dribbble className="h-4 w-4 text-amber-600" />,
  academic_goals: <GraduationCap className="h-4 w-4 text-sky-700" />,
  bio_maturity: <Ruler className="h-4 w-4 text-indigo-700" />,
  wellness_load: <HeartPulse className="h-4 w-4 text-emerald-700" />,
  combine_tests: <Timer className="h-4 w-4 text-orange-600" />,
  idp_plan: <Target className="h-4 w-4 text-purple-700" />,
  digital_waivers: <FileSignature className="h-4 w-4 text-slate-700" />,
};

export default function AthleteAdvancedProfile({
  athleteId,
  viewerRole,
}: AthleteAdvancedProfileProps) {
  const [loading, setLoading] = useState(true);
  const [modules, setModules] = useState<ModuleSetting[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // فیلدهای ذخیره شده در profiles
  const [profileForm, setProfileForm] = useState({
    national_id: "",
    blood_type: "",
    emergency_phone: "",
    insurance_status: "unknown",
    insurance_expiry_jalali: "",
    playing_position: "در حال استعدادیابی",
    jersey_number: "",
    shoe_size: "",
    wingspan_cm: "",
    standing_reach_cm: "",
    sitting_height_cm: "",
    father_height_cm: "",
    mother_height_cm: "",
    school_name: "",
    school_grade: "",
    term_goal: "",
    training_waiver_signed: false,
    media_consent_signed: false,
  });

  // Wellness & Injury
  const [wellnessLogs, setWellnessLogs] = useState<WellnessLog[]>([]);
  const [wellnessForm, setWellnessForm] = useState({
    sleep_score: 4,
    fatigue_score: 3,
    soreness_score: 2,
    stress_score: 2,
    session_rpe: 6,
    notes: "",
  });

  const [injuryLogs, setInjuryLogs] = useState<InjuryLog[]>([]);
  const [injuryForm, setInjuryForm] = useState({
    body_part: "",
    injury_type: "",
    status: "recovering" as "recovering" | "light_training" | "cleared",
    start_date_jalali: getTodayJalali(),
    expected_return_jalali: "",
    notes: "",
  });

  // Combine Tests
  const [combineTests, setCombineTests] = useState<CombineTest[]>([]);
  const [combineForm, setCombineForm] = useState({
    test_date_jalali: getTodayJalali(),
    vertical_jump_standing_cm: "",
    vertical_jump_approach_cm: "",
    lane_agility_sec: "",
    sprint_three_quarter_sec: "",
    pushups_count: "",
    plank_seconds: "",
    medicine_ball_throw_m: "",
    notes: "",
  });

  // IDP
  const [idp, setIdp] = useState<IdpRecord>({
    term_title: "ترم جاری",
    superpower_1: "",
    superpower_2: "",
    priority_1: "",
    priority_2: "",
    discipline_score: 4,
    coachability_score: 4,
    teamwork_score: 4,
    leadership_score: 3,
    resilience_score: 4,
    coach_notes: "",
  });

  const isStaff =
    viewerRole === "admin" ||
    viewerRole === "manager" ||
    viewerRole === "coach";

  const loadData = useCallback(async () => {
    if (!athleteId) return;
    setLoading(true);
    try {
      const [modRes, profRes, wellRes, injRes, combRes, idpRes] =
        await Promise.all([
          supabase
            .from("profile_module_settings")
            .select("*")
            .order("sort_order", { ascending: true }),
          supabase
            .from("profiles")
            .select(
              "national_id, blood_type, emergency_phone, insurance_status, insurance_expiry_jalali, playing_position, jersey_number, shoe_size, wingspan_cm, standing_reach_cm, sitting_height_cm, father_height_cm, mother_height_cm, school_name, school_grade, term_goal, training_waiver_signed, media_consent_signed"
            )
            .eq("id", athleteId)
            .maybeSingle(),
          supabase
            .from("athlete_wellness_logs")
            .select("*")
            .eq("athlete_id", athleteId)
            .order("created_at", { ascending: false })
            .limit(5),
          supabase
            .from("athlete_injury_logs")
            .select("*")
            .eq("athlete_id", athleteId)
            .order("created_at", { ascending: false })
            .limit(8),
          supabase
            .from("athlete_combine_tests")
            .select("*")
            .eq("athlete_id", athleteId)
            .order("created_at", { ascending: false })
            .limit(5),
          supabase
            .from("athlete_idp")
            .select("*")
            .eq("athlete_id", athleteId)
            .order("updated_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

      if (!modRes.error && modRes.data) {
        setModules(modRes.data as ModuleSetting[]);
      }

      if (!profRes.error && profRes.data) {
        const p = profRes.data;
        setProfileForm({
          national_id: p.national_id || "",
          blood_type: p.blood_type || "",
          emergency_phone: p.emergency_phone || "",
          insurance_status: p.insurance_status || "unknown",
          insurance_expiry_jalali: p.insurance_expiry_jalali || "",
          playing_position: p.playing_position || "در حال استعدادیابی",
          jersey_number: p.jersey_number || "",
          shoe_size: p.shoe_size || "",
          wingspan_cm: p.wingspan_cm ? String(p.wingspan_cm) : "",
          standing_reach_cm: p.standing_reach_cm ? String(p.standing_reach_cm) : "",
          sitting_height_cm: p.sitting_height_cm ? String(p.sitting_height_cm) : "",
          father_height_cm: p.father_height_cm ? String(p.father_height_cm) : "",
          mother_height_cm: p.mother_height_cm ? String(p.mother_height_cm) : "",
          school_name: p.school_name || "",
          school_grade: p.school_grade || "",
          term_goal: p.term_goal || "",
          training_waiver_signed: Boolean(p.training_waiver_signed),
          media_consent_signed: Boolean(p.media_consent_signed),
        });
      }

      if (!wellRes.error && wellRes.data) {
        setWellnessLogs(wellRes.data as WellnessLog[]);
      }
      if (!injRes.error && injRes.data) {
        setInjuryLogs(injRes.data as InjuryLog[]);
      }
      if (!combRes.error && combRes.data) {
        setCombineTests(combRes.data as CombineTest[]);
      }
      if (!idpRes.error && idpRes.data) {
        const d = idpRes.data;
        setIdp({
          id: d.id,
          term_title: d.term_title || "ترم جاری",
          superpower_1: d.superpower_1 || "",
          superpower_2: d.superpower_2 || "",
          priority_1: d.priority_1 || "",
          priority_2: d.priority_2 || "",
          discipline_score: d.discipline_score ?? 4,
          coachability_score: d.coachability_score ?? 4,
          teamwork_score: d.teamwork_score ?? 4,
          leadership_score: d.leadership_score ?? 3,
          resilience_score: d.resilience_score ?? 4,
          coach_notes: d.coach_notes || "",
        });
      }
    } finally {
      setLoading(false);
    }
  }, [athleteId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // فیلتر کردن ماژول‌های مجاز بر اساس نقش کاربر
  const visibleModules = useMemo(() => {
    if (viewerRole === "admin" || viewerRole === "manager") return modules;
    return modules.filter((m) => {
      if (viewerRole === "athlete") return m.enabled_for_athlete;
      if (viewerRole === "parent") return m.enabled_for_parent;
      if (viewerRole === "coach") return m.enabled_for_coach;
      return false;
    });
  }, [modules, viewerRole]);

  // تخمین قد نهایی (فرمول Mid-Parental Height برای پسران)
  const estimatedAdultHeight = useMemo(() => {
    const f = toNum(profileForm.father_height_cm);
    const m = toNum(profileForm.mother_height_cm);
    if (!f || !m) return null;
    return ((f + m + 13) / 2).toFixed(1);
  }, [profileForm.father_height_cm, profileForm.mother_height_cm]);

  const activeInjuryCount = useMemo(
    () => injuryLogs.filter((i) => i.status !== "cleared").length,
    [injuryLogs]
  );

  async function saveProfileFields(
    payload: Record<string, string | number | boolean | null>,
    successText: string
  ) {
    setSaving(true);
    setMsg(null);
    const { error } = await supabase
      .from("profiles")
      .update(payload)
      .eq("id", athleteId);

    if (error) {
      setMsg("خطا در ذخیره اطلاعات: " + error.message);
    } else {
      setMsg(successText);
    }
    setSaving(false);
  }

  async function handleAddWellness(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const { error } = await supabase.from("athlete_wellness_logs").insert({
      athlete_id: athleteId,
      sleep_score: wellnessForm.sleep_score,
      fatigue_score: wellnessForm.fatigue_score,
      soreness_score: wellnessForm.soreness_score,
      stress_score: wellnessForm.stress_score,
      session_rpe: wellnessForm.session_rpe,
      notes: wellnessForm.notes.trim() || null,
      log_date_jalali: getTodayJalali(),
    });
    if (error) {
      setMsg("خطا در ثبت چک‌این آمادگی: " + error.message);
    } else {
      setMsg("چک‌این آمادگی و فشار تمرین ثبت شد.");
      setWellnessForm((f) => ({ ...f, notes: "" }));
      await loadData();
    }
    setSaving(false);
  }

  async function handleAddInjury(e: React.FormEvent) {
    e.preventDefault();
    if (!injuryForm.body_part.trim()) return;
    setSaving(true);
    setMsg(null);
    const { error } = await supabase.from("athlete_injury_logs").insert({
      athlete_id: athleteId,
      body_part: injuryForm.body_part.trim(),
      injury_type: injuryForm.injury_type.trim() || null,
      status: injuryForm.status,
      start_date_jalali: injuryForm.start_date_jalali.trim() || getTodayJalali(),
      expected_return_jalali: injuryForm.expected_return_jalali.trim() || null,
      notes: injuryForm.notes.trim() || null,
    });
    if (error) {
      setMsg("خطا در ثبت آسیب‌دیدگی: " + error.message);
    } else {
      setMsg("گزارش آسیب‌دیدگی ثبت شد.");
      setInjuryForm({
        body_part: "",
        injury_type: "",
        status: "recovering",
        start_date_jalali: getTodayJalali(),
        expected_return_jalali: "",
        notes: "",
      });
      await loadData();
    }
    setSaving(false);
  }

  async function handleUpdateInjuryStatus(
    id: string,
    status: "recovering" | "light_training" | "cleared"
  ) {
    await supabase
      .from("athlete_injury_logs")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);
    await loadData();
  }

  async function handleAddCombine(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const { error } = await supabase.from("athlete_combine_tests").insert({
      athlete_id: athleteId,
      test_date_jalali: combineForm.test_date_jalali.trim() || getTodayJalali(),
      vertical_jump_standing_cm: toNum(combineForm.vertical_jump_standing_cm),
      vertical_jump_approach_cm: toNum(combineForm.vertical_jump_approach_cm),
      lane_agility_sec: toNum(combineForm.lane_agility_sec),
      sprint_three_quarter_sec: toNum(combineForm.sprint_three_quarter_sec),
      pushups_count: toNum(combineForm.pushups_count),
      plank_seconds: toNum(combineForm.plank_seconds),
      medicine_ball_throw_m: toNum(combineForm.medicine_ball_throw_m),
      notes: combineForm.notes.trim() || null,
    });
    if (error) {
      setMsg("خطا در ثبت تست کومباین: " + error.message);
    } else {
      setMsg("رکورد تست کومباین با موفقیت ثبت شد.");
      setCombineForm({
        test_date_jalali: getTodayJalali(),
        vertical_jump_standing_cm: "",
        vertical_jump_approach_cm: "",
        lane_agility_sec: "",
        sprint_three_quarter_sec: "",
        pushups_count: "",
        plank_seconds: "",
        medicine_ball_throw_m: "",
        notes: "",
      });
      await loadData();
    }
    setSaving(false);
  }

  async function handleSaveIdp(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const payload = {
      athlete_id: athleteId,
      term_title: idp.term_title.trim() || "ترم جاری",
      superpower_1: idp.superpower_1.trim() || null,
      superpower_2: idp.superpower_2.trim() || null,
      priority_1: idp.priority_1.trim() || null,
      priority_2: idp.priority_2.trim() || null,
      discipline_score: idp.discipline_score,
      coachability_score: idp.coachability_score,
      teamwork_score: idp.teamwork_score,
      leadership_score: idp.leadership_score,
      resilience_score: idp.resilience_score,
      coach_notes: idp.coach_notes.trim() || null,
      updated_at: new Date().toISOString(),
    };

    const res = idp.id
      ? await supabase.from("athlete_idp").update(payload).eq("id", idp.id)
      : await supabase.from("athlete_idp").insert(payload);

    if (res.error) {
      setMsg("خطا در ذخیره برنامه توسعه فردی: " + res.error.message);
    } else {
      setMsg("برنامه توسعه فردی (IDP) ذخیره شد.");
      await loadData();
    }
    setSaving(false);
  }

  if (loading || visibleModules.length === 0) return null;

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-black text-slate-900">
          پرونده جامع و استاندارد بازیکن
        </h4>
        <span className="text-[11px] font-bold text-slate-500">
          برای مشاهده یا ویرایش، روی هر بخش کلیک کنید
        </span>
      </div>

      {msg && (
        <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      <div className="space-y-2">
        {visibleModules.map((mod) => {
          const isOpen = openKey === mod.module_key;
          const insuranceWarning =
            mod.module_key === "safety_admin" &&
            (profileForm.insurance_status === "expired" ||
              profileForm.insurance_status === "none");

          return (
            <div
              key={mod.module_key}
              className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50/40"
            >
              <button
                type="button"
                onClick={() =>
                  setOpenKey(isOpen ? null : mod.module_key)
                }
                className="w-full flex items-center justify-between gap-2 px-3.5 py-3 text-right bg-white hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-2.5 flex-wrap">
                  {MODULE_ICONS[mod.module_key]}
                  <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                    {mod.title}
                  </span>
                  {insuranceWarning && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-black">
                      <AlertTriangle className="h-3 w-3" />
                      نیاز به تمدید بیمه
                    </span>
                  )}
                  {mod.module_key === "wellness_load" && activeInjuryCount > 0 && (
                    <span className="rounded-md bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-black">
                      {activeInjuryCount} مصدومیت فعال
                    </span>
                  )}
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-slate-500 transition-transform ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {isOpen && (
                <div className="p-3.5 border-t border-slate-200 bg-white space-y-3 text-xs">
                  {/* ۱. اطلاعات ایمنی و اداری */}
                  {mod.module_key === "safety_admin" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            وضعیت بیمه ورزشی
                          </label>
                          <select
                            value={profileForm.insurance_status}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                insurance_status: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                          >
                            <option value="valid">دارای بیمه معتبر</option>
                            <option value="expired">منقضی شده</option>
                            <option value="none">فاقد بیمه ورزشی</option>
                            <option value="unknown">نامشخص</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            تاریخ انقضای بیمه (شمسی)
                          </label>
                          <input
                            type="text"
                            placeholder="مثلاً 1405/09/15"
                            value={profileForm.insurance_expiry_jalali}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                insurance_expiry_jalali: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            کد ملی بازیکن
                          </label>
                          <input
                            type="text"
                            value={profileForm.national_id}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                national_id: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            شماره تماس اضطراری دوم
                          </label>
                          <input
                            type="text"
                            placeholder="0915..."
                            value={profileForm.emergency_phone}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                emergency_phone: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            گروه خونی
                          </label>
                          <select
                            value={profileForm.blood_type}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                blood_type: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                          >
                            <option value="">انتخاب کنید</option>
                            {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(
                              (bt) => (
                                <option key={bt} value={bt}>
                                  {bt}
                                </option>
                              )
                            )}
                          </select>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          saveProfileFields(
                            {
                              national_id: profileForm.national_id.trim() || null,
                              blood_type: profileForm.blood_type || null,
                              emergency_phone:
                                profileForm.emergency_phone.trim() || null,
                              insurance_status: profileForm.insurance_status,
                              insurance_expiry_jalali:
                                profileForm.insurance_expiry_jalali.trim() || null,
                            },
                            "اطلاعات ایمنی و بیمه ورزشی ذخیره شد."
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold"
                      >
                        <Save className="h-3.5 w-3.5" />
                        ذخیره اطلاعات ایمنی و اداری
                      </button>
                    </div>
                  )}

                  {/* ۲. اطلاعات تخصصی بسکتبال و آنتروپومتری */}
                  {mod.module_key === "basketball_anthro" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            پست بازی / پیشنهادی
                          </label>
                          <select
                            value={profileForm.playing_position}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                playing_position: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                          >
                            <option value="در حال استعدادیابی">در حال استعدادیابی</option>
                            <option value="گارد رأس (PG)">گارد رأس (PG)</option>
                            <option value="شوتینگ گارد (SG)">شوتینگ گارد (SG)</option>
                            <option value="اسمال فوروارد (SF)">اسمال فوروارد (SF)</option>
                            <option value="پاور فوروارد (PF)">پاور فوروارد (PF)</option>
                            <option value="سنتر (C)">سنتر (C)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            شماره پیراهن
                          </label>
                          <input
                            type="text"
                            placeholder="مثلاً 23"
                            value={profileForm.jersey_number}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                jersey_number: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            سایز کفش ورزشی
                          </label>
                          <input
                            type="text"
                            placeholder="مثلاً 40"
                            value={profileForm.shoe_size}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                shoe_size: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            طول بال دست‌ها Wingspan (سم)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            placeholder="مثلاً 165"
                            value={profileForm.wingspan_cm}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                wingspan_cm: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          saveProfileFields(
                            {
                              playing_position: profileForm.playing_position,
                              jersey_number: profileForm.jersey_number.trim() || null,
                              shoe_size: profileForm.shoe_size.trim() || null,
                              wingspan_cm: toNum(profileForm.wingspan_cm),
                            },
                            "اطلاعات بسکتبالی و آنتروپومتری ذخیره شد."
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold"
                      >
                        <Save className="h-3.5 w-3.5" />
                        ذخیره اطلاعات بسکتبالی
                      </button>
                    </div>
                  )}

                  {/* ۳. اطلاعات تحصیلی و هدف ترم */}
                  {mod.module_key === "academic_goals" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            پایه تحصیلی
                          </label>
                          <input
                            type="text"
                            placeholder="مثلاً پنجم ابتدایی"
                            value={profileForm.school_grade}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                school_grade: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            نام مدرسه
                          </label>
                          <input
                            type="text"
                            value={profileForm.school_name}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                school_name: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-500 mb-1">
                          هدف شخصی بازیکن در این ترم
                        </label>
                        <input
                          type="text"
                          placeholder="مثلاً افزایش دقت شوت منطقه‌ای و سرعت دریبل دست چپ"
                          value={profileForm.term_goal}
                          onChange={(e) =>
                            setProfileForm((f) => ({
                              ...f,
                              term_goal: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          saveProfileFields(
                            {
                              school_grade: profileForm.school_grade.trim() || null,
                              school_name: profileForm.school_name.trim() || null,
                              term_goal: profileForm.term_goal.trim() || null,
                            },
                            "اطلاعات تحصیلی و هدف ترم ذخیره شد."
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold"
                      >
                        <Save className="h-3.5 w-3.5" />
                        ذخیره اطلاعات تحصیلی
                      </button>
                    </div>
                  )}

                  {/* ۴. بلوغ بیولوژیکی و آنتروپومتری پیشرفته */}
                  {mod.module_key === "bio_maturity" && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            قد نشسته (سم) - PHV
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={profileForm.sitting_height_cm}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                sitting_height_cm: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            Standing Reach (سم)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={profileForm.standing_reach_cm}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                standing_reach_cm: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            قد پدر (سم)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={profileForm.father_height_cm}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                father_height_cm: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">
                            قد مادر (سم)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={profileForm.mother_height_cm}
                            onChange={(e) =>
                              setProfileForm((f) => ({
                                ...f,
                                mother_height_cm: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                          />
                        </div>
                      </div>

                      {estimatedAdultHeight && (
                        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-2 text-xs font-bold text-indigo-900">
                          تخمین علمی قد بزرگسالی (بر اساس قد والدین):{" "}
                          <span className="text-sm font-black">
                            {estimatedAdultHeight} سانتی‌متر
                          </span>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          saveProfileFields(
                            {
                              sitting_height_cm: toNum(profileForm.sitting_height_cm),
                              standing_reach_cm: toNum(profileForm.standing_reach_cm),
                              father_height_cm: toNum(profileForm.father_height_cm),
                              mother_height_cm: toNum(profileForm.mother_height_cm),
                            },
                            "شاخص‌های بلوغ بیولوژیکی ذخیره شد."
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold"
                      >
                        <Save className="h-3.5 w-3.5" />
                        ذخیره اطلاعات بلوغ و رشد
                      </button>
                    </div>
                  )}

                  {/* ۵. پایش آمادگی روزانه و آسیب‌دیدگی */}
                  {mod.module_key === "wellness_load" && (
                    <div className="space-y-4">
                      <form
                        onSubmit={handleAddWellness}
                        className="rounded-xl bg-slate-50 p-3 border border-slate-200 space-y-2.5"
                      >
                        <div className="font-extrabold text-slate-800">
                          ثبت چک‌این آمادگی (۱ تا ۵) و فشار تمرین RPE (۱ تا ۱۰)
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          {(
                            [
                              ["sleep_score", "کیفیت خواب (1-5)", 5],
                              ["fatigue_score", "خستگی (1-5)", 5],
                              ["soreness_score", "کوفتگی (1-5)", 5],
                              ["stress_score", "استرس (1-5)", 5],
                              ["session_rpe", "فشار RPE (1-10)", 10],
                            ] as const
                          ).map(([key, label, max]) => (
                            <div key={key}>
                              <label className="block text-[10px] font-bold text-slate-500 mb-1">
                                {label}
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={max}
                                value={wellnessForm[key]}
                                onChange={(e) =>
                                  setWellnessForm((f) => ({
                                    ...f,
                                    [key]: Number(e.target.value),
                                  }))
                                }
                                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                              />
                            </div>
                          ))}
                        </div>
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-1.5 text-xs font-bold"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          ثبت وضعیت امروز
                        </button>
                      </form>

                      {wellnessLogs.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-slate-600">
                            آخرین چک‌این‌های ثبت‌شده:
                          </div>
                          {wellnessLogs.map((w) => (
                            <div
                              key={w.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px]"
                            >
                              <span>
                                خواب: <strong>{w.sleep_score}</strong> | خستگی:{" "}
                                <strong>{w.fatigue_score}</strong> | کوفتگی:{" "}
                                <strong>{w.soreness_score}</strong> | RPE:{" "}
                                <strong className="text-rose-700">
                                  {w.session_rpe}/10
                                </strong>
                              </span>
                              <span className="text-slate-500">
                                {w.log_date_jalali || "—"}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* ثبت و تاریخچه آسیب‌دیدگی */}
                      <form
                        onSubmit={handleAddInjury}
                        className="rounded-xl bg-rose-50/50 p-3 border border-rose-200/70 space-y-2.5"
                      >
                        <div className="font-extrabold text-rose-900">
                          ثبت آسیب‌دیدگی جدید (Injury Log)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                          <input
                            type="text"
                            required
                            placeholder="ناحیه (مثلاً مچ پای راست)"
                            value={injuryForm.body_part}
                            onChange={(e) =>
                              setInjuryForm((f) => ({
                                ...f,
                                body_part: e.target.value,
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <input
                            type="text"
                            placeholder="نوع آسیب (مثلاً پیچ‌خوردگی)"
                            value={injuryForm.injury_type}
                            onChange={(e) =>
                              setInjuryForm((f) => ({
                                ...f,
                                injury_type: e.target.value,
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <select
                            value={injuryForm.status}
                            onChange={(e) =>
                              setInjuryForm((f) => ({
                                ...f,
                                status: e.target.value as InjuryLog["status"],
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                          >
                            <option value="recovering">در حال ریکاوری</option>
                            <option value="light_training">تمرین سبک</option>
                            <option value="cleared">آماده مسابقه</option>
                          </select>
                          <input
                            type="text"
                            placeholder="تاریخ بازگشت احتمالی"
                            value={injuryForm.expected_return_jalali}
                            onChange={(e) =>
                              setInjuryForm((f) => ({
                                ...f,
                                expected_return_jalali: e.target.value,
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex items-center gap-1 rounded-xl bg-rose-700 hover:bg-rose-800 text-white px-3.5 py-1.5 text-xs font-bold"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          ثبت آسیب‌دیدگی
                        </button>
                      </form>

                      {injuryLogs.length > 0 && (
                        <div className="space-y-1.5">
                          {injuryLogs.map((inj) => (
                            <div
                              key={inj.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-[11px]"
                            >
                              <div>
                                <strong className="text-slate-900">
                                  {inj.body_part}
                                </strong>{" "}
                                {inj.injury_type ? `(${inj.injury_type})` : ""} •{" "}
                                <span className="text-slate-500">
                                  شروع: {inj.start_date_jalali || "—"}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {isStaff ? (
                                  <select
                                    value={inj.status}
                                    onChange={(e) =>
                                      handleUpdateInjuryStatus(
                                        inj.id,
                                        e.target.value as InjuryLog["status"]
                                      )
                                    }
                                    className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-bold"
                                  >
                                    <option value="recovering">در حال ریکاوری</option>
                                    <option value="light_training">تمرین سبک</option>
                                    <option value="cleared">آماده مسابقه</option>
                                  </select>
                                ) : (
                                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold">
                                    {inj.status === "cleared"
                                      ? "آماده مسابقه"
                                      : inj.status === "light_training"
                                      ? "تمرین سبک"
                                      : "در حال ریکاوری"}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ۶. تست‌های استاندارد کومباین بسکتبال */}
                  {mod.module_key === "combine_tests" && (
                    <div className="space-y-3">
                      {isStaff && (
                        <form
                          onSubmit={handleAddCombine}
                          className="rounded-xl bg-slate-50 p-3 border border-slate-200 space-y-2.5"
                        >
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <input
                              type="text"
                              placeholder="تاریخ تست (شمسی)"
                              value={combineForm.test_date_jalali}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  test_date_jalali: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              placeholder="پرش عمودی درجا (سم)"
                              value={combineForm.vertical_jump_standing_cm}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  vertical_jump_standing_cm: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              placeholder="پرش با گام (سم)"
                              value={combineForm.vertical_jump_approach_cm}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  vertical_jump_approach_cm: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              placeholder="چابکی Lane Agility (ثانیه)"
                              value={combineForm.lane_agility_sec}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  lane_agility_sec: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              placeholder="اسپرینت ۳/۴ زمین (ثانیه)"
                              value={combineForm.sprint_three_quarter_sec}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  sprint_three_quarter_sec: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              placeholder="تعداد شنا"
                              value={combineForm.pushups_count}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  pushups_count: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              placeholder="پلانک (ثانیه)"
                              value={combineForm.plank_seconds}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  plank_seconds: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              placeholder="پرتاب مدیسن‌بال (متر)"
                              value={combineForm.medicine_ball_throw_m}
                              onChange={(e) =>
                                setCombineForm((f) => ({
                                  ...f,
                                  medicine_ball_throw_m: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-1.5 text-xs font-bold"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            ثبت رکورد تست کومباین
                          </button>
                        </form>
                      )}

                      {combineTests.length === 0 ? (
                        <p className="text-slate-400">
                          هنوز رکورد تست کومباینی ثبت نشده است.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {combineTests.map((t) => (
                            <div
                              key={t.id}
                              className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-[11px] flex flex-wrap gap-x-4 gap-y-1"
                            >
                              <strong className="text-slate-900">
                                {t.test_date_jalali || "—"}
                              </strong>
                              <span>پرش درجا: {t.vertical_jump_standing_cm ?? "—"} سم</span>
                              <span>پرش گام: {t.vertical_jump_approach_cm ?? "—"} سم</span>
                              <span>چابکی: {t.lane_agility_sec ?? "—"} ث</span>
                              <span>اسپرینت: {t.sprint_three_quarter_sec ?? "—"} ث</span>
                              <span>شنا: {t.pushups_count ?? "—"}</span>
                              <span>پلانک: {t.plank_seconds ?? "—"} ث</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ۷. برنامه توسعه فردی (IDP) */}
                  {mod.module_key === "idp_plan" && (
                    <form onSubmit={handleSaveIdp} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          disabled={!isStaff}
                          placeholder="نقطه قوت ۱ (Superpower)"
                          value={idp.superpower_1}
                          onChange={(e) =>
                            setIdp((d) => ({ ...d, superpower_1: e.target.value }))
                          }
                          className="rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50"
                        />
                        <input
                          type="text"
                          disabled={!isStaff}
                          placeholder="نقطه قوت ۲ (Superpower)"
                          value={idp.superpower_2}
                          onChange={(e) =>
                            setIdp((d) => ({ ...d, superpower_2: e.target.value }))
                          }
                          className="rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50"
                        />
                        <input
                          type="text"
                          disabled={!isStaff}
                          placeholder="اولویت بهبود ۱ در این ترم"
                          value={idp.priority_1}
                          onChange={(e) =>
                            setIdp((d) => ({ ...d, priority_1: e.target.value }))
                          }
                          className="rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50"
                        />
                        <input
                          type="text"
                          disabled={!isStaff}
                          placeholder="اولویت بهبود ۲ در این ترم"
                          value={idp.priority_2}
                          onChange={(e) =>
                            setIdp((d) => ({ ...d, priority_2: e.target.value }))
                          }
                          className="rounded-xl border border-slate-300 px-3 py-2 text-xs disabled:bg-slate-50"
                        />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {(
                          [
                            ["discipline_score", "انضباط"],
                            ["coachability_score", "مربی‌پذیری"],
                            ["teamwork_score", "کار تیمی"],
                            ["leadership_score", "رهبری"],
                            ["resilience_score", "واکنش به اشتباه"],
                          ] as const
                        ).map(([key, label]) => (
                          <div key={key}>
                            <label className="block text-[10px] font-bold text-slate-500 mb-1">
                              {label} (1-5)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={5}
                              disabled={!isStaff}
                              value={idp[key]}
                              onChange={(e) =>
                                setIdp((d) => ({
                                  ...d,
                                  [key]: Number(e.target.value),
                                }))
                              }
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold disabled:bg-slate-50"
                            />
                          </div>
                        ))}
                      </div>

                      {isStaff && (
                        <button
                          type="submit"
                          disabled={saving}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold"
                        >
                          <Save className="h-3.5 w-3.5" />
                          ذخیره برنامه توسعه فردی (IDP)
                        </button>
                      )}
                    </form>
                  )}

                  {/* ۸. مدارک قانونی و رضایت‌نامه‌های دیجیتال */}
                  {mod.module_key === "digital_waivers" && (
                    <div className="space-y-3">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={profileForm.training_waiver_signed}
                          onChange={(e) =>
                            setProfileForm((f) => ({
                              ...f,
                              training_waiver_signed: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-rose-700"
                        />
                        <span className="font-bold text-slate-800">
                          رضایت‌نامه ولی جهت حضور در تمرینات و مسابقات آکادمی تأیید می‌شود.
                        </span>
                      </label>

                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={profileForm.media_consent_signed}
                          onChange={(e) =>
                            setProfileForm((f) => ({
                              ...f,
                              media_consent_signed: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-rose-700"
                        />
                        <span className="font-bold text-slate-800">
                          رضایت‌نامه انتشار عکس و ویدیوهای آموزشی/مسابقه‌ای در صفحات رسمی باشگاه تأیید می‌شود.
                        </span>
                      </label>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          saveProfileFields(
                            {
                              training_waiver_signed:
                                profileForm.training_waiver_signed,
                              media_consent_signed:
                                profileForm.media_consent_signed,
                              waiver_signed_at: new Date().toISOString(),
                            },
                            "وضعیت رضایت‌نامه‌های دیجیتال ثبت شد."
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-xs font-bold"
                      >
                        <Save className="h-3.5 w-3.5" />
                        ثبت رضایت‌نامه‌ها
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
