"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  LogIn,
  ArrowRight,
  Lock,
  User,
  AlertCircle,
  Sparkles,
} from "lucide-react";

async function readJsonSafely(res: Response): Promise<{
  ok: boolean;
  data: Record<string, unknown> | null;
  errorMessage: string | null;
}> {
  const rawText = await res.text();
  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.toLowerCase().includes("application/json");

  if (!isJson) {
    const cleanText = rawText
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    let readableError = `پاسخ نامعتبر از سرور دریافت شد (کد وضعیت: ${res.status}).`;
    if (res.status === 404) {
      readableError =
        "مسیر API ورود یافت نشد (خطای 404). لطفاً مسیر /api/auth/login را بررسی کنید.";
    } else if (res.status >= 500) {
      readableError = `خطای سرور رخ داد (کد ${res.status}). لطفاً دوباره تلاش کنید.`;
    } else if (cleanText) {
      readableError = `${readableError} ${cleanText.slice(0, 140)}`;
    }

    return { ok: false, data: null, errorMessage: readableError };
  }

  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!res.ok) {
      const serverMsg =
        typeof parsed.error === "string"
          ? parsed.error
          : typeof parsed.message === "string"
          ? parsed.message
          : `خطای احراز هویت (کد وضعیت: ${res.status}).`;
      return { ok: false, data: parsed, errorMessage: serverMsg };
    }
    return { ok: true, data: parsed, errorMessage: null };
  } catch {
    return {
      ok: false,
      data: null,
      errorMessage: "خطا در خواندن اطلاعات JSON از سرور.",
    };
  }
}

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const cleanId = identifier.trim();
    const cleanPass = password.trim();
    if (!cleanId || !cleanPass) {
      setErrorMsg("لطفاً نام کاربری یا شماره موبایل و رمز عبور را وارد کنید.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: cleanId,
          username: cleanId,
          phone: cleanId,
          password: cleanPass,
        }),
      });

      const parsed = await readJsonSafely(res);

      if (parsed.ok && parsed.data?.user) {
        localStorage.setItem("kasra_user", JSON.stringify(parsed.data.user));
        router.push("/dashboard");
        return;
      }

      // اگر مسیر API در دسترس نبود (404)، تلاش مستقیم با Supabase به عنوان پشتیبان
      if (res.status === 404) {
        const { data: profile, error: dbError } = await supabase
          .from("profiles")
          .select("id, full_name, phone, username, role, avatar_url, password, is_active")
          .or(`username.eq.${cleanId},phone.eq.${cleanId}`)
          .eq("is_active", true)
          .maybeSingle();

        if (dbError) {
          setErrorMsg(
            `${parsed.errorMessage || "خطای مسیر ورود"} | خطای دیتابیس: ${dbError.message}`
          );
          setLoading(false);
          return;
        }

        if (!profile || String(profile.password || "") !== cleanPass) {
          setErrorMsg("نام کاربری یا رمز عبور اشتباه است.");
          setLoading(false);
          return;
        }

        const { password: _pw, ...safeUser } = profile as Record<string, unknown>;
        localStorage.setItem("kasra_user", JSON.stringify(safeUser));
        router.push("/dashboard");
        return;
      }

      setErrorMsg(parsed.errorMessage || "خطا در ورود به سامانه.");
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message.replace(/<[^>]+>/g, " ").trim()
          : "خطای ارتباط با سامانه ورود.";
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 flex flex-col justify-between pb-10">
      <header className="bg-gradient-to-bl from-slate-950 via-slate-900 to-rose-950 text-white px-5 py-6 rounded-b-[2rem] shadow-lg">
        <div className="mx-auto max-w-md flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            آکادمی بسکتبال کسری
          </span>
          <Link
            href="/"
            className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-bold transition"
          >
            <ArrowRight className="h-4 w-4" />
            <span>صفحه اصلی</span>
          </Link>
        </div>

        <div className="mx-auto max-w-md mt-6 text-center">
          <img
            src="/kasra-logo.jpg"
            alt="لوگوی آکادمی بسکتبال کسری"
            className="mx-auto h-16 w-16 rounded-2xl object-contain bg-slate-950 p-1 ring-2 ring-amber-400/50 shadow-xl"
          />
          <h1 className="mt-3 text-xl font-black">ورود اعضا و کادر فنی</h1>
          <p className="mt-1 text-xs text-slate-300">
            مدیر، مربی، ورزشکار و والدین با حساب کاربری خود وارد شوند
          </p>
        </div>
      </header>

      <div className="mx-auto w-full max-w-md px-4 -mt-5 relative z-10">
        <section className="rounded-2xl bg-white p-5 shadow-md border border-slate-200">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                نام کاربری یا شماره موبایل
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-slate-400 absolute right-3.5 top-3" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="مثلاً: 0915... یا نام کاربری"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pr-10 pl-3.5 py-2.5 text-sm outline-none focus:border-rose-800 focus:bg-white transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                رمز عبور
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute right-3.5 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="رمز عبور خود را وارد کنید"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pr-10 pl-3.5 py-2.5 text-sm outline-none focus:border-rose-800 focus:bg-white transition"
                />
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-bold text-rose-900 leading-5"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-700 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-rose-900 hover:bg-rose-800 py-3 text-sm font-bold text-white shadow-sm transition disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              <span>{loading ? "در حال بررسی..." : "ورود به سامانه"}</span>
            </button>
          </form>
        </section>
      </div>

      <footer className="text-center text-[11px] text-slate-400 mt-6 px-4">
        آکادمی بسکتبال کسری | نیشابور
      </footer>
    </main>
  );
}
