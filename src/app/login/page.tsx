"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { ArrowRight, Shield, ClipboardList, User, Users } from "lucide-react";

const ROLES = [
  { id: "admin", title: "مدیر آکادمی", desc: "مدیریت ترم، مالی و مربیان", icon: Shield },
  { id: "coach", title: "مربی سالن", desc: "حضور و غیاب، آزمون و تکالیف", icon: ClipboardList },
  { id: "athlete", title: "ورزشکار", desc: "کارت بازیکن، رکورد و تمرین", icon: User },
  { id: "parent", title: "ولی / والدین", desc: "گزارش حضور، پیشرفت و شهریه", icon: Users },
] as const;

export default function LoginPage() {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState<string>("coach");
  const [identifier, setIdentifier] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const cleaned = identifier.trim();
    if (!cleaned) {
      setError("لطفاً شماره موبایل یا نام کاربری را وارد کنید.");
      setLoading(false);
      return;
    }

    // جستجو در جدول profiles بر اساس شماره تماس یا نام کاربری
    const { data, error: dbError } = await supabase
      .from("profiles")
      .select("*")
      .eq("role", selectedRole)
      .or(`phone.eq.${cleaned},username.eq.${cleaned}`)
      .maybeSingle();

    setLoading(false);

    if (dbError) {
      setError("خطا در ارتباط با دیتابیس Supabase.");
      return;
    }

    if (!data) {
      // برای تست اولیه قبل از افزودن کاربر در دیتابیس، امکان ورود آزمایشی می‌دهیم
      setError(
        "کاربری با این مشخصات در دیتابیس یافت نشد. ابتدا کاربر را در جدول profiles ثبت کنید یا از دکمه ورود آزمایشی زیر استفاده کنید."
      );
      return;
    }

    localStorage.setItem("kasra_user", JSON.stringify(data));
    router.push("/dashboard");
  }

  function handleDemoLogin() {
    const demoUser = {
      id: "demo-user",
      full_name:
        selectedRole === "admin"
          ? "مدیر آکادمی کسری"
          : selectedRole === "coach"
          ? "مربی نمونه سالن وکیلی"
          : selectedRole === "athlete"
          ? "ورزشکار نمونه"
          : "ولی محترم ورزشکار",
      role: selectedRole,
      phone: "09150000000",
      is_demo: true,
    };
    localStorage.setItem("kasra_user", JSON.stringify(demoUser));
    router.push("/dashboard");
  }

  return (
    <main className="min-h-screen bg-slate-50 p-5">
      <Link
        href="/"
        className="inline-flex items-center gap-1 text-xs font-bold text-kasra-navy"
      >
        <ArrowRight className="h-4 w-4" />
        بازگشت به صفحه عمومی
      </Link>

      <div className="mt-6 rounded-3xl kasra-gradient p-6 text-white shadow-lg">
        <h1 className="text-xl font-black">ورود به پنل اختصاصی</h1>
        <p className="mt-1 text-xs text-slate-200">
          ابتدا نقش کاربری خود را انتخاب کنید و سپس وارد شوید.
        </p>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        {ROLES.map((r) => {
          const Icon = r.icon;
          const active = selectedRole === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedRole(r.id)}
              className={`rounded-2xl border p-3.5 text-right transition ${
                active
                  ? "border-kasra-crimson bg-kasra-crimson/10 shadow-sm"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              <Icon
                className={`h-5 w-5 ${
                  active ? "text-kasra-crimson" : "text-kasra-navy"
                }`}
              />
              <div className="mt-2 text-sm font-extrabold text-kasra-navy">
                {r.title}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">{r.desc}</div>
            </button>
          );
        })}
      </div>

      <form
        onSubmit={handleLogin}
        className="mt-5 space-y-3 rounded-2xl bg-white p-4 shadow-sm border border-slate-200"
      >
        <label className="block text-xs font-bold text-slate-700">
          شماره موبایل یا نام کاربری
        </label>
        <input
          type="text"
          placeholder="مثلاً 09151234567 یا coach_kasra"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-kasra-crimson"
        />

        {error && (
          <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 border border-rose-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-kasra-navy py-3 text-sm font-bold text-white transition hover:bg-kasra-navyLight"
        >
          {loading ? "در حال بررسی..." : "ورود با اطلاعات دیتابیس"}
        </button>

        <button
          type="button"
          onClick={handleDemoLogin}
          className="w-full rounded-xl border border-kasra-crimson py-2.5 text-xs font-bold text-kasra-crimson transition hover:bg-kasra-crimson/5"
        >
          ورود آزمایشی سریع به پنل (برای تست رابط کاربری)
        </button>
      </form>
    </main>
  );
}
