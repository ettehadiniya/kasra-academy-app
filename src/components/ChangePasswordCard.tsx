"use client";

import React, { useState } from "react";
import { supabase } from "@/lib/supabase";

interface ChangePasswordCardProps {
  profileId: string;
}

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .trim();
}

export default function ChangePasswordCard({ profileId }: ChangePasswordCardProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);

    const cleanCurrent = normalizeDigits(currentPassword);
    const cleanNew = normalizeDigits(newPassword);
    const cleanConfirm = normalizeDigits(confirmPassword);

    if (!cleanCurrent || !cleanNew) {
      setMessage({ type: "error", text: "لطفاً رمز فعلی و رمز جدید را وارد کنید." });
      return;
    }

    if (cleanNew.length < 4) {
      setMessage({ type: "error", text: "رمز عبور جدید باید حداقل ۴ کاراکتر باشد." });
      return;
    }

    if (cleanNew !== cleanConfirm) {
      setMessage({ type: "error", text: "رمز عبور جدید با تکرار آن مطابقت ندارد." });
      return;
    }

    setSaving(true);
    const { data, error } = await supabase.rpc("change_own_password", {
      p_profile_id: profileId,
      p_current_password: cleanCurrent,
      p_new_password: cleanNew,
    });
    setSaving(false);

    if (error) {
      setMessage({ type: "error", text: "خطا در ارتباط با سرور: " + error.message });
      return;
    }

    const result = data as { ok?: boolean; error?: string } | null;
    if (!result?.ok) {
      setMessage({ type: "error", text: result?.error || "تغییر رمز عبور انجام نشد." });
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setMessage({ type: "success", text: "رمز عبور شما با موفقیت تغییر کرد." });
  }

  return (
    <form
      onSubmit={handleSubmit}
      dir="rtl"
      className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4 max-w-md"
    >
      <div className="border-b border-slate-100 pb-3">
        <h2 className="text-base font-black text-slate-900">تغییر رمز عبور</h2>
        <p className="text-xs text-slate-500 mt-1">
          برای امنیت بیشتر حساب کاربری، رمز عبور اولیه خود را تغییر دهید.
        </p>
      </div>

      {message && (
        <div
          className={
            "p-3 rounded-xl text-xs font-bold border " +
            (message.type === "success"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200"
              : "bg-rose-50 text-rose-900 border-rose-200")
          }
        >
          {message.text}
        </div>
      )}

      <div className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            رمز عبور فعلی
          </label>
          <input
            type="password"
            dir="ltr"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            رمز عبور جدید (حداقل ۴ کاراکتر)
          </label>
          <input
            type="password"
            dir="ltr"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            تکرار رمز عبور جدید
          </label>
          <input
            type="password"
            dir="ltr"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="w-full py-2.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-sm font-bold transition disabled:opacity-60"
      >
        {saving ? "در حال ذخیره..." : "ثبت رمز عبور جدید"}
      </button>
    </form>
  );
}
