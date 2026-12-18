"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Sliders, CheckCircle2, RefreshCw } from "lucide-react";

export interface ProfileModuleSetting {
  module_key: string;
  title: string;
  description: string | null;
  sort_order: number;
  enabled_for_athlete: boolean;
  enabled_for_parent: boolean;
  enabled_for_coach: boolean;
}

type RoleField =
  | "enabled_for_athlete"
  | "enabled_for_parent"
  | "enabled_for_coach";

export default function AdminProfileModulesControl() {
  const [modules, setModules] = useState<ProfileModuleSetting[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function loadModules() {
    setLoading(true);
    const { data, error } = await supabase
      .from("profile_module_settings")
      .select("*")
      .order("sort_order", { ascending: true });

    if (!error && data) {
      setModules(data as ProfileModuleSetting[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    loadModules();
  }, []);

  async function toggleFlag(mod: ProfileModuleSetting, field: RoleField) {
    const nextValue = !mod[field];
    setSavingKey(`${mod.module_key}-${field}`);
    setMsg(null);

    setModules((prev) =>
      prev.map((m) =>
        m.module_key === mod.module_key ? { ...m, [field]: nextValue } : m
      )
    );

    const { error } = await supabase
      .from("profile_module_settings")
      .update({ [field]: nextValue, updated_at: new Date().toISOString() })
      .eq("module_key", mod.module_key);

    if (error) {
      setMsg("خطا در ذخیره تغییر: " + error.message);
      await loadModules();
    } else {
      setMsg(`تنظیمات «${mod.title}» ذخیره شد.`);
    }
    setSavingKey(null);
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-slate-50 p-4 text-xs font-bold text-slate-500 text-center">
        در حال بارگذاری تنظیمات ماژول‌های پروفایل...
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-rose-800" />
          <h3 className="text-xs sm:text-sm font-black text-slate-900">
            مدیریت نمایش بخش‌های پروفایل استاندارد بازیکن
          </h3>
        </div>
        <button
          type="button"
          onClick={loadModules}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700"
        >
          <RefreshCw className="h-3 w-3" />
          بروزرسانی
        </button>
      </div>

      {msg && (
        <div className="flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-bold text-emerald-800">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-right text-xs">
          <thead className="bg-slate-100 text-slate-700 font-extrabold">
            <tr>
              <th className="p-3">ماژول پروفایل</th>
              <th className="p-3 text-center">ورزشکار</th>
              <th className="p-3 text-center">والدین</th>
              <th className="p-3 text-center">مربی</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {modules.map((mod) => (
              <tr key={mod.module_key} className="hover:bg-slate-50/70">
                <td className="p-3">
                  <div className="font-bold text-slate-900">{mod.title}</div>
                  {mod.description && (
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {mod.description}
                    </div>
                  )}
                </td>
                {(
                  [
                    "enabled_for_athlete",
                    "enabled_for_parent",
                    "enabled_for_coach",
                  ] as RoleField[]
                ).map((field) => {
                  const active = mod[field];
                  const busy = savingKey === `${mod.module_key}-${field}`;
                  return (
                    <td key={field} className="p-3 text-center">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleFlag(mod, field)}
                        className={`rounded-lg px-3 py-1.5 text-[11px] font-extrabold transition disabled:opacity-50 ${
                          active
                            ? "bg-emerald-600 text-white hover:bg-emerald-700"
                            : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                        }`}
                      >
                        {active ? "فعال" : "غیرفعال"}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
