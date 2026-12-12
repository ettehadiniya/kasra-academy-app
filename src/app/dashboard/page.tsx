"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  LogOut,
  Users,
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Wallet,
  Award,
} from "lucide-react";

type UserSession = {
  id: string;
  full_name: string;
  role: "admin" | "coach" | "athlete" | "parent";
  phone: string;
  is_demo?: boolean;
};

type ClassFinanceRow = {
  class_id: string;
  class_code: string;
  class_title: string;
  capacity: number;
  enrolled_count: number;
  total_collected_tuition: number;
  total_outstanding_tuition: number;
};

type PlacementRow = {
  id: string;
  applicant_name: string;
  parent_phone: string;
  age: number | null;
  status: string;
};

type BriefingRow = {
  athlete_id: string;
  full_name: string;
  class_id: string;
  class_code: string;
  current_overall_rating: number;
  readiness_status: string;
  recent_absences_14d: number;
};

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);
  const [classSummary, setClassSummary] = useState<ClassFinanceRow[]>([]);
  const [placements, setPlacements] = useState<PlacementRow[]>([]);
  const [briefing, setBriefing] = useState<BriefingRow[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem("kasra_user");
    if (!raw) {
      router.push("/login");
      return;
    }
    const parsed: UserSession = JSON.parse(raw);
    setUser(parsed);
    loadRoleData(parsed.role);
  }, [router]);

  async function loadRoleData(role: string) {
    if (role === "admin") {
      const [finRes, plRes] = await Promise.all([
        supabase.from("class_financial_summary_view").select("*").order("class_code"),
        supabase
          .from("placement_requests")
          .select("id, applicant_name, parent_phone, age, status")
          .order("created_at", { ascending: false })
          .limit(10),
      ]);
      if (finRes.data) setClassSummary(finRes.data);
      if (plRes.data) setPlacements(plRes.data);
    } else if (role === "coach") {
      const { data } = await supabase
        .from("coach_court_briefing_view")
        .select("*")
        .order("class_code");
      if (data) setBriefing(data);
    }
  }

  async function recordAttendance(
    row: BriefingRow,
    status: "present" | "absent" | "late"
  ) {
    setStatusMsg(null);
    const { error } = await supabase.from("attendance").upsert(
      {
        class_id: row.class_id,
        athlete_id: row.athlete_id,
        session_number: 1,
        status,
        recorded_by: user?.is_demo ? null : user?.id,
      },
      { onConflict: "class_id,athlete_id,session_number" }
    );

    if (error) {
      setStatusMsg("خطا در ثبت حضور و غیاب: " + error.message);
    } else {
      setStatusMsg(
        `وضعیت ${row.full_name} (${
          status === "present" ? "حاضر +15 XP" : status === "late" ? "تأخیر +5 XP" : "غایب"
        }) در دیتابیس ثبت شد.`
      );
    }
  }

  function handleLogout() {
    localStorage.removeItem("kasra_user");
    router.push("/");
  }

  if (!user) return null;

  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      <header className="kasra-gradient flex items-center justify-between p-5 text-white shadow">
        <div>
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
            {user.role === "admin"
              ? "پنل مدیر آکادمی"
              : user.role === "coach"
              ? "پنل مربی سالن"
              : user.role === "athlete"
              ? "پنل ورزشکار"
              : "پنل ولی / والدین"}
          </span>
          <h1 className="mt-1.5 text-lg font-black">{user.full_name}</h1>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-1 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold hover:bg-white/25"
        >
          <LogOut className="h-4 w-4" />
          خروج
        </button>
      </header>

      <div className="space-y-5 p-4">
        {statusMsg && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-bold text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* نمای مدیر آکادمی */}
        {user.role === "admin" && (
          <>
            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-kasra-navy">
                <Wallet className="h-4 w-4 text-kasra-crimson" />
                وضعیت ظرفیت و مالی کلاس‌ها (زنده از دیتابیس)
              </h2>
              {classSummary.length === 0 ? (
                <p className="text-xs text-slate-500">
                  داده‌ای یافت نشد. مطمئن شوید فایل SQL در Supabase اجرا شده است.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {classSummary.map((c) => (
                    <div
                      key={c.class_id}
                      className="rounded-xl bg-slate-50 p-3 border border-slate-100"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-kasra-navy">
                          {c.class_title}
                        </span>
                        <span className="rounded-lg bg-kasra-navy/10 px-2 py-0.5 text-xs font-bold text-kasra-navy">
                          {c.enrolled_count} / {c.capacity} نفر
                        </span>
                      </div>
                      <div className="mt-2 flex justify-between text-[11px] text-slate-600">
                        <span>
                          دریافتی:{" "}
                          <strong className="text-emerald-700">
                            {Number(c.total_collected_tuition).toLocaleString("fa-IR")}
                          </strong>
                        </span>
                        <span>
                          مانده:{" "}
                          <strong className="text-kasra-crimson">
                            {Number(c.total_outstanding_tuition).toLocaleString("fa-IR")}
                          </strong>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-kasra-navy">
                <Users className="h-4 w-4 text-amber-500" />
                درخواست‌های تعیین سطح (از صفحه عمومی)
              </h2>
              {placements.length === 0 ? (
                <p className="text-xs text-slate-500">
                  هنوز درخواستی از صفحه اول ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-2">
                  {placements.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl bg-amber-50/60 p-3 text-xs border border-amber-200/60"
                    >
                      <div>
                        <div className="font-bold text-slate-800">
                          {p.applicant_name} {p.age ? `(${p.age} ساله)` : ""}
                        </div>
                        <div className="text-slate-500">{p.parent_phone}</div>
                      </div>
                      <span className="rounded-lg bg-amber-500 px-2 py-1 font-bold text-white">
                        جدید
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* نمای مربی سالن */}
        {user.role === "coach" && (
          <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-kasra-navy">
              <ClipboardCheck className="h-4 w-4 text-kasra-crimson" />
              بریفینگ و حضور و غیاب تک‌لمسی سالن
            </h2>
            {briefing.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
                هنوز ورزشکار فعالی در جدول enrollments ثبت نشده است. پس از ثبت‌نام
                اولین ورزشکار (از پنل یا ربات تلگرام)، لیست حضور و غیاب و هشدارهای
                خستگی (ACWR) اینجا ظاهر می‌شوند.
              </p>
            ) : (
              <div className="space-y-3">
                {briefing.map((b) => (
                  <div
                    key={b.athlete_id}
                    className="rounded-xl border border-slate-200 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-bold text-kasra-navy">
                          {b.full_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          کد {b.class_code} | امتیاز کل: {b.current_overall_rating}
                        </div>
                      </div>
                      {b.readiness_status !== "optimal" && (
                        <span className="flex items-center gap-1 rounded-lg bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800">
                          <AlertCircle className="h-3 w-3" />
                          هشدار فشار تمرینی
                        </span>
                      )}
                    </div>
                    <div className="mt-2.5 grid grid-cols-3 gap-2">
                      <button
                        onClick={() => recordAttendance(b, "present")}
                        className="rounded-lg bg-emerald-600 py-1.5 text-xs font-bold text-white"
                      >
                        حاضر
                      </button>
                      <button
                        onClick={() => recordAttendance(b, "late")}
                        className="rounded-lg bg-amber-500 py-1.5 text-xs font-bold text-white"
                      >
                        تأخیر
                      </button>
                      <button
                        onClick={() => recordAttendance(b, "absent")}
                        className="rounded-lg bg-rose-600 py-1.5 text-xs font-bold text-white"
                      >
                        غایب
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* نمای ورزشکار و ولی */}
        {(user.role === "athlete" || user.role === "parent") && (
          <section className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200 text-center">
            <Award className="mx-auto h-10 w-10 text-amber-500" />
            <h2 className="mt-2 text-base font-extrabold text-kasra-navy">
              پروفایل و کارنامه متصل به Supabase آماده است
            </h2>
            <p className="mt-1.5 text-xs leading-6 text-slate-600">
              به محض ثبت حضور و غیاب، آزمون‌های ماهانه یا تکالیف خانگی توسط مربی در
              سالن وکیلی ۹۹، کارت بازیکن، نمودار پیشرفت، XP و وضعیت شهریه در این بخش
              به‌صورت زنده نمایش داده می‌شوند.
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
