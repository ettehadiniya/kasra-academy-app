"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  LogOut,
  Users,
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Wallet,
  Award,
  Layers,
  ChevronLeft,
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

type ParentChildRow = {
  athlete_id: string;
  athlete_name: string;
  current_level_id: number | null;
  level_title: string | null;
  class_code: string | null;
  class_title: string | null;
  remaining_tuition: number | null;
  payment_status: string | null;
  last_attendance_status: string | null;
  total_xp: number | null;
};

function formatPaymentStatus(status: string | null): string {
  switch (status) {
    case "paid":
      return "تسویه کامل";
    case "partial":
      return "پرداخت ناقص";
    case "pending":
      return "در انتظار پرداخت";
    case "exempt":
      return "معاف";
    case "refunded":
      return "عودت داده‌شده";
    default:
      return "ثبت نشده";
  }
}

function formatAttendanceStatus(status: string | null): string {
  switch (status) {
    case "present":
      return "حاضر";
    case "late":
      return "تأخیر";
    case "absent":
      return "غایب";
    default:
      return "ثبت نشده";
  }
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserSession | null>(null);
  const [classSummary, setClassSummary] = useState<ClassFinanceRow[]>([]);
  const [placements, setPlacements] = useState<PlacementRow[]>([]);
  const [briefing, setBriefing] = useState<BriefingRow[]>([]);
  const [parentChildren, setParentChildren] = useState<ParentChildRow[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem("kasra_user");
    if (!raw) {
      router.push("/login");
      return;
    }
    const parsed: UserSession = JSON.parse(raw);
    setUser(parsed);
    loadRoleData(parsed);
  }, [router]);

  async function loadRoleData(session: UserSession) {
    if (session.role === "admin") {
      const [finRes, plRes] = await Promise.all([
        supabase
          .from("class_financial_summary_view")
          .select("*")
          .order("class_code"),
        supabase
          .from("placement_requests")
          .select("id, applicant_name, parent_phone, age, status")
          .order("created_at", { ascending: false })
          .limit(10),
      ]);
      if (finRes.data) setClassSummary(finRes.data as ClassFinanceRow[]);
      if (plRes.data) setPlacements(plRes.data as PlacementRow[]);
    } else if (session.role === "coach") {
      const { data } = await supabase
        .from("coach_court_briefing_view")
        .select("*")
        .order("class_code");
      if (data) setBriefing(data as BriefingRow[]);
    } else if (session.role === "parent") {
      const [viewRes, childrenRes] = await Promise.all([
        supabase
          .from("parent_athlete_dashboard_view")
          .select(
            "athlete_id, athlete_name, current_level_id, level_title, class_code, class_title, remaining_tuition, payment_status, last_attendance_status, total_xp"
          )
          .eq("parent_id", session.id),
        supabase
          .from("profiles")
          .select("id, full_name")
          .eq("parent_id", session.id)
          .eq("is_active", true)
          .order("full_name", { ascending: true }),
      ]);

      const merged = new Map<string, ParentChildRow>();
      if (viewRes.data) {
        for (const row of viewRes.data as ParentChildRow[]) {
          merged.set(row.athlete_id, row);
        }
      }
      if (childrenRes.data) {
        for (const child of childrenRes.data as { id: string; full_name: string }[]) {
          if (!merged.has(child.id)) {
            merged.set(child.id, {
              athlete_id: child.id,
              athlete_name: child.full_name,
              current_level_id: null,
              level_title: null,
              class_code: null,
              class_title: null,
              remaining_tuition: null,
              payment_status: null,
              last_attendance_status: null,
              total_xp: 0,
            });
          }
        }
      }
      setParentChildren(Array.from(merged.values()));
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
      const statusLabel =
        status === "present"
          ? "حاضر +15 XP"
          : status === "late"
          ? "تأخیر +5 XP"
          : "غایب";
      setStatusMsg(
        "وضعیت " + row.full_name + " (" + statusLabel + ") در دیتابیس ثبت شد."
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
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Link
                href="/dashboard/members"
                className="flex items-center justify-between rounded-2xl bg-kasra-navy p-4 text-white shadow-sm hover:opacity-95 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-white/15 p-2.5">
                    <Users className="h-5 w-5 text-amber-300" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold">مدیریت اعضا</div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      ثبت عضو جدید، غیرفعال‌سازی خروج، سطح و والدین
                    </div>
                  </div>
                </div>
                <ChevronLeft className="h-5 w-5 text-slate-300 shrink-0" />
              </Link>

              <Link
                href="/dashboard/classes"
                className="flex items-center justify-between rounded-2xl bg-kasra-crimson p-4 text-white shadow-sm hover:opacity-95 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-white/15 p-2.5">
                    <Layers className="h-5 w-5 text-amber-200" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold">
                      مدیریت کلاس‌بندی و ورزشکاران
                    </div>
                    <div className="text-[11px] text-rose-100 mt-0.5">
                      تخصیص به کلاس ۵۳۱ تا ۵۳۶، انتقال، ظرفیت و شهریه
                    </div>
                  </div>
                </div>
                <ChevronLeft className="h-5 w-5 text-rose-100 shrink-0" />
              </Link>
            </section>

            <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-kasra-navy">
                  <Wallet className="h-4 w-4 text-kasra-crimson" />
                  وضعیت ظرفیت و مالی کلاس‌ها (زنده از دیتابیس)
                </h2>
                <Link
                  href="/dashboard/classes"
                  className="text-xs font-bold text-kasra-crimson hover:underline"
                >
                  ویرایش کلاس‌ها
                </Link>
              </div>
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
                          {p.applicant_name} {p.age ? "(" + p.age + " ساله)" : ""}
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
                هنوز ورزشکار فعالی در جدول enrollments ثبت نشده است. پس از تخصیص
                ورزشکاران به کلاس‌ها در پنل مدیریت، لیست حضور و غیاب و هشدارهای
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

        {/* نمای والدین (نمایش هم‌زمان همه فرزندان متصل‌شده) */}
        {user.role === "parent" && (
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-kasra-navy px-1">
              <Users className="h-4 w-4 text-kasra-crimson" />
              وضعیت فرزندان شما در آکادمی ({parentChildren.length} نفر)
            </h2>
            {parentChildren.length === 0 ? (
              <div className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200 text-center">
                <Award className="mx-auto h-10 w-10 text-amber-500" />
                <p className="mt-2 text-xs leading-6 text-slate-600">
                  هنوز ورزشکاری به حساب کاربری شما متصل نشده است. از بخش مدیریت
                  آکادمی درخواست اتصال پرونده فرزندتان را ثبت کنید.
                </p>
              </div>
            ) : (
              parentChildren.map((child) => (
                <div
                  key={child.athlete_id}
                  className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <div>
                      <div className="text-base font-extrabold text-kasra-navy">
                        {child.athlete_name}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {child.level_title ||
                          (child.current_level_id
                            ? "سطح " + child.current_level_id
                            : "در انتظار سطح‌بندی")}
                      </div>
                    </div>
                    <span className="rounded-xl bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                      {child.total_xp ?? 0} XP
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <div className="text-[10px] text-slate-500">کلاس فعلی</div>
                      <div className="font-bold text-slate-800 mt-0.5">
                        {child.class_title || "هنوز کلاس‌بندی نشده"}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <div className="text-[10px] text-slate-500">آخرین حضور و غیاب</div>
                      <div className="font-bold text-slate-800 mt-0.5">
                        {formatAttendanceStatus(child.last_attendance_status)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <div className="text-[10px] text-slate-500">وضعیت شهریه</div>
                      <div className="font-bold text-slate-800 mt-0.5">
                        {formatPaymentStatus(child.payment_status)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2.5">
                      <div className="text-[10px] text-slate-500">مانده شهریه</div>
                      <div className="font-bold text-kasra-crimson mt-0.5">
                        {child.remaining_tuition !== null
                          ? Number(child.remaining_tuition).toLocaleString("fa-IR") + " تومان"
                          : "—"}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {/* نمای ورزشکار */}
        {user.role === "athlete" && (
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
