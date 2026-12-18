"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Lock, User, LogIn, Home, AlertCircle } from "lucide-react";

export default function LoginPage() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!identifier.trim() || !password.trim()) {
      setError("لطفاً نام کاربری یا شماره موبایل و رمز عبور را وارد کنید.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password: password.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data?.user) {
        setError(data?.error || "نام کاربری یا رمز عبور اشتباه است.");
        setLoading(false);
        return;
      }

      localStorage.setItem("kasra_user", JSON.stringify(data.user));
      window.location.href = "/dashboard";
    } catch {
      setError("خطا در برقراری ارتباط با سرور. لطفاً دوباره تلاش کنید.");
      setLoading(false);
    }
  }

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#F3F4F6] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-[#262B30] text-white p-6 text-center border-b-2 border-[#E12626]">
          <h1 className="text-base font-black">آکادمی بسکتبال کسری</h1>
          <p className="text-xs text-slate-300 mt-1">
            ورود به پنل کاربری و داشبورد مدیریت
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-bold text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              نام کاربری یا شماره موبایل
            </label>
            <div className="relative">
              <User className="h-4 w-4 text-slate-400 absolute right-3 top-3" />
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="مثلاً 0915... یا نام کاربری"
                className="w-full rounded-xl border border-slate-300 pr-9 pl-3 py-2.5 text-xs outline-none focus:border-[#E12626]"
                autoComplete="username"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700">
              رمز عبور
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute right-3 top-3" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="رمز عبور خود را وارد کنید"
                className="w-full rounded-xl border border-slate-300 pr-9 pl-3 py-2.5 text-xs outline-none focus:border-[#E12626]"
                autoComplete="current-password"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#E12626] hover:bg-red-700 disabled:opacity-60 text-white py-2.5 text-xs font-black transition"
          >
            <LogIn className="h-4 w-4" />
            <span>{loading ? "در حال بررسی..." : "ورود به سامانه"}</span>
          </button>

          <div className="pt-2 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800 transition"
            >
              <Home className="h-3.5 w-3.5" />
              <span>بازگشت به صفحه اصلی</span>
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
