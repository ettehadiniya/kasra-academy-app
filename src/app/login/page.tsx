"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import KasraBrandHeader from "@/components/KasraBrandHeader";
import { KeyRound, UserCheck, ShieldCheck } from "lucide-react";

type AuthRpcRow = {
  id: string;
  full_name: string;
  username: string;
  phone: string;
  role: "admin" | "coach" | "athlete" | "parent";
  avatar_url: string | null;
  is_active: boolean;
};

function normalizeIdentifier(raw: string): string {
  return raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .trim();
}

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const cleanId = normalizeIdentifier(identifier);
    if (!cleanId || !password) {
      setErrorMsg("وارد کردن نام کاربری و رمز عبور الزامی است.");
      return;
    }

    setLoading(true);
    const { data, error } = await supabase.rpc("authenticate_member_login", {
      p_identifier: cleanId,
      p_password: password,
    });

    setLoading(false);

    if (error) {
      setErrorMsg("خطا در ارتباط با سامانه ورود: " + error.message);
      return;
    }

    const rows = (data as AuthRpcRow[]) || [];
    if (rows.length === 0) {
      setErrorMsg("نام کاربری یا رمز عبور نادرست است یا حساب کاربری غیرفعال می‌باشد.");
      return;
    }

    const account = rows[0];
    localStorage.setItem(
      "kasra_user",
      JSON.stringify({
        id: account.id,
        full_name: account.full_name,
        username: account.username,
        phone: account.phone,
        role: account.role,
        avatar_url: account.avatar_url,
      })
    );

    router.push("/dashboard");
  }

  return (
    <main dir="rtl" className="min-h-screen bg-slate-50 flex flex-col">
      <KasraBrandHeader
        title="ورود به پنل اختصاصی آکادمی"
        subtitle="دسترسی ایمن ورزشکاران، والدین، مربیان و مدیریت"
        backHref="/"
        backLabel="صفحه اصلی"
      />

      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white p-6 md:p-8 shadow-md border border-slate-200 space-y-6">
          <div className="text-center space-y-1.5">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-rose-50 text-rose-800 flex items-center justify-center border border-rose-200">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-black text-slate-900">احراز هویت اعضا</h2>
            <p className="text-xs text-slate-500 leading-5">
              نام کاربری و رمز عبور اختصاصی خود را وارد کنید.
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-800">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                نام کاربری یا شماره موبایل
              </label>
              <div className="relative">
                <UserCheck className="h-4 w-4 text-slate-400 absolute right-3.5 top-3" />
                <input
                  type="text"
                  dir="ltr"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="username / 0915..."
                  className="w-full rounded-xl border border-slate-300 pr-10 pl-3.5 py-2.5 text-sm text-left focus:outline-none focus:border-rose-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                رمز عبور
              </label>
              <div className="relative">
                <KeyRound className="h-4 w-4 text-slate-400 absolute right-3.5 top-3" />
                <input
                  type="password"
                  dir="ltr"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 pr-10 pl-3.5 py-2.5 text-sm text-left focus:outline-none focus:border-rose-700"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-gradient-to-l from-rose-900 to-rose-700 hover:opacity-95 text-white py-3 text-sm font-extrabold shadow-sm transition disabled:opacity-60"
            >
              {loading ? "در حال بررسی..." : "ورود به پنل"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
