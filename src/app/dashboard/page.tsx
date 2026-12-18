"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import AthleteReportCard from "@/components/AthleteReportCard";
import AdminSiteAssetsManager from "@/components/AdminSiteAssetsManager";
import {
  LayoutDashboard,
  ShieldCheck,
  Users,
  LogOut,
  Home,
  Search,
} from "lucide-react";

interface UserProfile {
  id: string;
  full_name: string | null;
  role: string | null;
  member_code?: string | null;
  username?: string | null;
  phone?: string | null;
}

interface AthleteOption {
  id: string;
  full_name: string | null;
  member_code?: string | null;
}

function pickString(
  obj: Record<string, unknown> | null,
  keys: string[]
): string | null {
  if (!obj) return null;
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) return val.trim();
    if (typeof val === "number") return String(val);
  }
  return null;
}

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [athletes, setAthletes] = useState<AthleteOption[]>([]);
  const [selectedAthleteId, setSelectedAthleteId] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState<"report" | "site_settings">(
    "report"
  );

  useEffect(() => {
    let active = true;

    async function initDashboard() {
      setLoading(true);
      try {
        // ۱. خواندن نشست کاربر از localStorage با پشتیبانی از تمام نام‌های فیلد RPC
        let storedObj: Record<string, unknown> | null = null;
        try {
          const raw = localStorage.getItem("kasra_user");
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object") {
              storedObj = parsed as Record<string, unknown>;
            }
          }
        } catch {
          storedObj = null;
        }

        let userId = pickString(storedObj, [
          "id",
          "user_id",
          "profile_id",
          "member_id",
          "athlete_id",
          "uid",
        ]);
        const storedUsername = pickString(storedObj, ["username", "user_name"]);
        const storedPhone = pickString(storedObj, ["phone", "mobile"]);
        const storedName = pickString(storedObj, ["full_name", "name"]);
        const storedRole = pickString(storedObj, ["role", "user_role"]);
        const storedMemberCode = pickString(storedObj, ["member_code"]);

        // ۲. اگر id نبود ولی username یا phone داشت، از جدول profiles پیدا کن
        let profile: UserProfile | null = null;
        if (!userId && (storedUsername || storedPhone)) {
          const filters: string[] = [];
          if (storedUsername) filters.push(`username.eq.${storedUsername}`);
          if (storedPhone) filters.push(`phone.eq.${storedPhone}`);

          const { data } = await supabase
            .from("profiles")
            .select("id, full_name, role, member_code, username, phone")
            .or(filters.join(","))
            .maybeSingle();

          if (data) {
            profile = data as UserProfile;
            userId = data.id;
          }
        }

        // ۳. پشتیبان: بررسی نشست Supabase Auth
        if (!userId) {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (user) {
            userId = user.id;
          }
        }

        if (!userId) {
          if (active) setLoading(false);
          return;
        }

        // ۴. دریافت اطلاعات به‌روز پروفایل از دیتابیس (اگر در مرحله ۲ نگرفته باشیم)
        if (!profile) {
          const { data } = await supabase
            .from("profiles")
            .select("id, full_name, role, member_code, username, phone")
            .eq("id", userId)
            .maybeSingle();
          if (data) profile = data as UserProfile;
        }

        const resolvedRole = (
          profile?.role ||
          storedRole ||
          "athlete"
        ).toLowerCase();

        const resolvedName =
          profile?.full_name ||
          storedName ||
          profile?.username ||
          storedUsername ||
          "کاربر آکادمی";

        if (!active) return;

        setUserProfile({
          id: userId,
          full_name: resolvedName,
          role: resolvedRole,
          member_code: profile?.member_code || storedMemberCode || null,
          username: profile?.username || storedUsername || null,
          phone: profile?.phone || storedPhone || null,
        });

        const isStaffRole =
          resolvedRole === "admin" ||
          resolvedRole === "manager" ||
          resolvedRole === "coach";

        if (isStaffRole) {
          const { data: athleteRows } = await supabase
            .from("profiles")
            .select("id, full_name, member_code")
            .order("full_name", { ascending: true });

          if (active && Array.isArray(athleteRows) && athleteRows.length > 0) {
            setAthletes(athleteRows);
            setSelectedAthleteId(athleteRows[0].id);
          } else if (active) {
            setSelectedAthleteId(userId);
          }
        } else {
          setSelectedAthleteId(userId);
        }
      } catch (err) {
        console.error("Dashboard init error:", err);
      } finally {
        if (active) setLoading(false);
      }
    }

    initDashboard();
    return () => {
      active = false;
    };
  }, []);

  async function handleSignOut() {
    try {
      localStorage.removeItem("kasra_user");
    } catch {
      // ignore storage errors
    }
    await supabase.auth.signOut().catch(() => {});
    window.location.href = "/login";
  }

  if (loading) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-[#F3F4F6] flex items-center justify-center p-4 text-xs font-bold text-slate-600"
      >
        در حال بارگذاری داشبورد آکادمی بسکتبال کسری...
      </div>
    );
  }

  if (!userProfile) {
    return (
      <div
        dir="rtl"
        className="min-h-screen bg-[#F3F4F6] flex items-center justify-center p-4"
      >
        <div className="max-w-md w-full rounded-2xl bg-white p-6 border border-slate-200 shadow-sm text-center space-y-4">
          <h1 className="text-base font-black text-slate-900">
            برای دسترسی به داشبورد وارد شوید
          </h1>
          <p className="text-xs text-slate-500">
            نشست کاربری شما فعال نیست یا منقضی شده است.
          </p>
          <div className="flex items-center justify-center gap-2">
            <Link
              href="/login"
              className="rounded-xl bg-[#E12626] hover:bg-red-700 text-white px-4 py-2 text-xs font-black transition"
            >
              ورود به حساب کاربری
            </Link>
            <Link
              href="/"
              className="rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 px-4 py-2 text-xs font-bold transition"
            >
              صفحه اصلی
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isAdmin =
    userProfile.role === "admin" || userProfile.role === "manager";
  const isStaff = isAdmin || userProfile.role === "coach";

  const filteredAthletes = athletes.filter((a) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      (a.full_name || "").toLowerCase().includes(q) ||
      (a.member_code || "").toLowerCase().includes(q)
    );
  });

  const selectedAthlete = athletes.find((a) => a.id === selectedAthleteId);
  const targetAthleteId = isStaff
    ? selectedAthleteId || userProfile.id
    : userProfile.id;
  const targetAthleteName = isStaff
    ? selectedAthlete?.full_name || userProfile.full_name || "ورزشکار"
    : userProfile.full_name || "ورزشکار";

  return (
    <div dir="rtl" className="min-h-screen bg-[#F3F4F6] text-[#1F2429]">
      <header className="sticky top-0 z-30 bg-[#262B30] text-white border-b-2 border-[#E12626] shadow-sm">
        <div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <LayoutDashboard className="h-5 w-5 text-amber-300" />
            <div>
              <div className="text-sm font-black">داشبورد آکادمی بسکتبال کسری</div>
              <div className="text-[11px] text-slate-300">
                {userProfile.full_name} • نقش: {userProfile.role || "athlete"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-bold transition"
            >
              <Home className="h-3.5 w-3.5" />
              <span>صفحه اصلی</span>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 rounded-xl bg-[#E12626] hover:bg-red-700 text-white px-3 py-1.5 text-xs font-bold transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 space-y-5">
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2 border border-slate-200 shadow-sm">
            <button
              type="button"
              onClick={() => setActiveTab("report")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition ${
                activeTab === "report"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Users className="h-4 w-4" />
              <span>کارنامه و پایش ورزشکاران</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("site_settings")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition ${
                activeTab === "site_settings"
                  ? "bg-[#E12626] text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>مدیریت صفحه اصلی، بنرها و تصاویر</span>
            </button>
          </div>
        )}

        {isAdmin && activeTab === "site_settings" ? (
          <AdminSiteAssetsManager />
        ) : (
          <>
            {isStaff && athletes.length > 0 && (
              <section className="rounded-2xl bg-white p-4 border border-slate-200 shadow-sm space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs font-black text-slate-900">
                    انتخاب ورزشکار جهت مشاهده کارنامه ۳۶۰ درجه
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute right-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="جستجو نام یا کد عضویت..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 pr-8 pl-3 py-1.5 text-xs outline-none focus:border-[#E12626]"
                    />
                  </div>
                </div>

                <select
                  value={selectedAthleteId}
                  onChange={(e) => setSelectedAthleteId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-900"
                >
                  {filteredAthletes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.full_name || "ورزشکار بدون نام"}{" "}
                      {a.member_code ? `(${a.member_code})` : ""}
                    </option>
                  ))}
                </select>
              </section>
            )}

            <AthleteReportCard
              athleteId={targetAthleteId}
              athleteName={targetAthleteName}
              isAthleteView={!isStaff}
            />
          </>
        )}
      </main>
    </div>
  );
}
