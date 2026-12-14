"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Role = "athlete" | "coach" | "parent" | "admin";

interface ProfileRow {
  id: string;
  full_name: string;
  phone: string;
  role: Role;
  parent_id: string | null;
  is_active: boolean;
  created_at?: string;
}

interface AthleteProfileRow {
  athlete_id: string;
  current_level_id: number;
  emergency_contact_phone: string | null;
}

const LEVELS: { id: number; label: string }[] = [
  { id: 1, label: "سطح ۱: مقدماتی" },
  { id: 2, label: "سطح ۲: مبتدی (بنیادی)" },
  { id: 3, label: "سطح ۳: نیمه‌پیشرفته" },
  { id: 4, label: "سطح ۴: پیشرفته" },
  { id: 5, label: "سطح ۵: حرفه‌ای (نخبگان)" },
];

const ROLE_LABELS: Record<Role, string> = {
  admin: "مدیر",
  coach: "مربی",
  athlete: "ورزشکار",
  parent: "والدین",
};

const ROLE_BADGE_STYLES: Record<Role, string> = {
  admin: "bg-rose-900 text-white",
  coach: "bg-slate-800 text-white",
  athlete: "bg-sky-100 text-sky-900",
  parent: "bg-amber-100 text-amber-900",
};

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/\s+/g, "")
    .trim();
}

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function needsPhoneFix(phone: string): boolean {
  return phone.startsWith("pending-") || !/^09\d{9}$/.test(phone);
}

export default function MembersManagementPage() {
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [athleteMap, setAthleteMap] = useState<Record<string, AthleteProfileRow>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // فیلترها و جستجو
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | Role>("all");
  const [onlyPendingPhone, setOnlyPendingPhone] = useState(false);

  // فرم افزودن عضو جدید
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newRole, setNewRole] = useState<Role>("athlete");
  const [newLevelId, setNewLevelId] = useState<number>(1);
  const [newParentId, setNewParentId] = useState<string>("");
  const [newEmergencyPhone, setNewEmergencyPhone] = useState("");
  const [newAdminAlsoCoach, setNewAdminAlsoCoach] = useState(false);

  // فرم ویرایش عضو انتخاب‌شده
  const [editing, setEditing] = useState<ProfileRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editRole, setEditRole] = useState<Role>("athlete");
  const [editLevelId, setEditLevelId] = useState<number>(1);
  const [editParentId, setEditParentId] = useState<string>("");
  const [editEmergencyPhone, setEditEmergencyPhone] = useState("");
  const [editActive, setEditActive] = useState<boolean>(true);

  async function loadData() {
    setLoading(true);
    setMessage(null);
    const [pRes, aRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, phone, role, parent_id, is_active, created_at")
        .order("full_name", { ascending: true }),
      supabase
        .from("athlete_profiles")
        .select("athlete_id, current_level_id, emergency_contact_phone"),
    ]);

    if (pRes.error) {
      setMessage({ type: "error", text: `خطا در دریافت لیست اعضا: ${pRes.error.message}` });
      setLoading(false);
      return;
    }

    const map: Record<string, AthleteProfileRow> = {};
    if (aRes.data) {
      for (const row of aRes.data as AthleteProfileRow[]) {
        map[row.athlete_id] = row;
      }
    }

    setProfiles((pRes.data as ProfileRow[]) || []);
    setAthleteMap(map);
    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  const parentsList = useMemo(
    () => profiles.filter((p) => p.role === "parent"),
    [profiles]
  );

  const childrenByParent = useMemo(() => {
    const map: Record<string, ProfileRow[]> = {};
    for (const p of profiles) {
      if (p.parent_id) {
        if (!map[p.parent_id]) map[p.parent_id] = [];
        map[p.parent_id].push(p);
      }
    }
    return map;
  }, [profiles]);

  const parentById = useMemo(() => {
    const map: Record<string, ProfileRow> = {};
    for (const p of parentsList) map[p.id] = p;
    return map;
  }, [parentsList]);

  const stats = useMemo(() => {
    let athletes = 0;
    let coaches = 0;
    let parents = 0;
    let admins = 0;
    let phoneIssues = 0;
    for (const p of profiles) {
      if (p.role === "athlete") athletes++;
      else if (p.role === "coach") coaches++;
      else if (p.role === "parent") parents++;
      else if (p.role === "admin") admins++;
      if (needsPhoneFix(p.phone)) phoneIssues++;
    }
    return { total: profiles.length, athletes, coaches, parents, admins, phoneIssues };
  }, [profiles]);

  const filteredProfiles = useMemo(() => {
    const q = normalizeDigits(search).toLowerCase();
    return profiles.filter((p) => {
      if (roleFilter !== "all" && p.role !== roleFilter) return false;
      if (onlyPendingPhone && !needsPhoneFix(p.phone)) return false;
      if (!q) return true;
      const emergency = athleteMap[p.id]?.emergency_contact_phone || "";
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        emergency.toLowerCase().includes(q)
      );
    });
  }, [profiles, roleFilter, onlyPendingPhone, search, athleteMap]);

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = newName.trim().replace(/\s+/g, " ");
    if (!cleanName) {
      setMessage({ type: "error", text: "وارد کردن نام و نام خانوادگی الزامی است." });
      return;
    }

    const normalizedPhone = normalizeDigits(newPhone);
    const finalPhone = normalizedPhone || `pending-${generateUuid().slice(0, 8)}`;
    const normalizedEmergency = normalizeDigits(newEmergencyPhone) || null;
    const newId = generateUuid();

    setSaving(true);
    setMessage(null);

    const { error: insertProfileError } = await supabase.from("profiles").insert({
      id: newId,
      full_name: cleanName,
      phone: finalPhone,
      role: newRole,
      parent_id: newRole === "athlete" && newParentId ? newParentId : null,
      is_active: true,
    });

    if (insertProfileError) {
      const isDuplicate = insertProfileError.code === "23505";
      setMessage({
        type: "error",
        text: isDuplicate
          ? "این شماره موبایل قبلاً در سیستم ثبت شده است. اگر مشترک بین دو برادر است، ابتدا یک حساب «والدین» بسازید و فرزندان را به آن وصل کنید."
          : `خطا در ثبت عضو: ${insertProfileError.message}`,
      });
      setSaving(false);
      return;
    }

    if (newRole === "athlete") {
      const { error: athErr } = await supabase.from("athlete_profiles").insert({
        athlete_id: newId,
        current_level_id: newLevelId,
        emergency_contact_phone: normalizedEmergency,
        is_term_profile_finalized: false,
      });
      if (athErr) {
        setMessage({
          type: "error",
          text: `عضو در profiles ثبت شد اما پرونده ورزشکار خطا داد: ${athErr.message}`,
        });
        setSaving(false);
        await loadData();
        return;
      }
    } else if (newRole === "coach" || (newRole === "admin" && newAdminAlsoCoach)) {
      const { error: coachErr } = await supabase.from("coach_profiles").insert({
        coach_id: newId,
        base_salary_per_session: 0,
        monthly_fixed_allowance: 0,
        is_public: true,
      });
      if (coachErr) {
        setMessage({
          type: "error",
          text: `عضو ثبت شد اما پرونده مربی خطا داد: ${coachErr.message}`,
        });
        setSaving(false);
        await loadData();
        return;
      }
    }

    setNewName("");
    setNewPhone("");
    setNewEmergencyPhone("");
    setNewParentId("");
    setNewLevelId(1);
    setNewAdminAlsoCoach(false);
    setShowAddForm(false);
    setSaving(false);
    setMessage({ type: "success", text: `«${cleanName}» با موفقیت ثبت شد.` });
    await loadData();
  }

  function openEditModal(member: ProfileRow) {
    setEditing(member);
    setEditName(member.full_name);
    setEditPhone(member.phone);
    setEditRole(member.role);
    setEditParentId(member.parent_id || "");
    setEditActive(member.is_active);
    const ath = athleteMap[member.id];
    setEditLevelId(ath?.current_level_id || 1);
    setEditEmergencyPhone(ath?.emergency_contact_phone || "");
    setMessage(null);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;

    const cleanName = editName.trim().replace(/\s+/g, " ");
    const normalizedPhone = normalizeDigits(editPhone);
    const normalizedEmergency = normalizeDigits(editEmergencyPhone) || null;

    if (!cleanName || !normalizedPhone) {
      setMessage({ type: "error", text: "نام و شماره تماس (یا شناسه موقت) نمی‌تواند خالی باشد." });
      return;
    }

    setSaving(true);
    setMessage(null);

    const { error: updateErr } = await supabase
      .from("profiles")
      .update({
        full_name: cleanName,
        phone: normalizedPhone,
        role: editRole,
        parent_id: editRole === "athlete" && editParentId ? editParentId : null,
        is_active: editActive,
      })
      .eq("id", editing.id);

    if (updateErr) {
      const isDuplicate = updateErr.code === "23505";
      setMessage({
        type: "error",
        text: isDuplicate
          ? "این شماره موبایل برای عضو دیگری ثبت شده است."
          : `خطا در ذخیره تغییرات: ${updateErr.message}`,
      });
      setSaving(false);
      return;
    }

    if (editRole === "athlete") {
      if (athleteMap[editing.id]) {
        await supabase
          .from("athlete_profiles")
          .update({
            current_level_id: editLevelId,
            emergency_contact_phone: normalizedEmergency,
          })
          .eq("athlete_id", editing.id);
      } else {
        await supabase.from("athlete_profiles").insert({
          athlete_id: editing.id,
          current_level_id: editLevelId,
          emergency_contact_phone: normalizedEmergency,
          is_term_profile_finalized: false,
        });
      }
    } else if (editRole === "coach") {
      await supabase
        .from("coach_profiles")
        .upsert(
          {
            coach_id: editing.id,
            base_salary_per_session: 0,
            monthly_fixed_allowance: 0,
            is_public: true,
          },
          { onConflict: "coach_id", ignoreDuplicates: true }
        );
    }

    setEditing(null);
    setSaving(false);
    setMessage({ type: "success", text: `اطلاعات «${cleanName}» با موفقیت به‌روزرسانی شد.` });
    await loadData();
  }

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900 p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* هدر صفحه */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-900 text-white p-5 rounded-2xl shadow-sm">
          <div>
            <h1 className="text-xl md:text-2xl font-bold">مدیریت اعضای آکادمی بسکتبال کسری</h1>
            <p className="text-slate-300 text-sm mt-1">
              ثبت، ویرایش، اتصال والدین به ورزشکاران و تکمیل شماره‌های تماس
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-sm font-semibold transition"
            >
              {showAddForm ? "بستن فرم ثبت" : "+ افزودن عضو جدید"}
            </button>
            <Link
              href="/dashboard"
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm transition"
            >
              بازگشت به داشبورد
            </Link>
          </div>
        </div>

        {/* کارت‌های آمار سریع */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <div className="text-xs text-slate-500">کل پروفایل‌ها</div>
            <div className="text-2xl font-bold mt-1">{stats.total}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <div className="text-xs text-slate-500">ورزشکاران</div>
            <div className="text-2xl font-bold text-sky-800 mt-1">{stats.athletes}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <div className="text-xs text-slate-500">مدیر و مربیان</div>
            <div className="text-2xl font-bold text-slate-800 mt-1">
              {stats.admins + stats.coaches}
            </div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <div className="text-xs text-slate-500">والدین</div>
            <div className="text-2xl font-bold text-amber-700 mt-1">{stats.parents}</div>
          </div>
          <button
            type="button"
            onClick={() => setOnlyPendingPhone((v) => !v)}
            className={`text-right p-4 rounded-xl border transition ${
              onlyPendingPhone
                ? "bg-rose-50 border-rose-500 ring-2 ring-rose-200"
                : "bg-white border-slate-200 hover:border-rose-300"
            }`}
          >
            <div className="text-xs text-rose-700 font-medium">نیازمند بررسی شماره</div>
            <div className="text-2xl font-bold text-rose-700 mt-1">{stats.phoneIssues}</div>
          </button>
        </div>

        {/* پیام وضعیت */}
        {message && (
          <div
            className={`p-4 rounded-xl text-sm font-medium border ${
              message.type === "success"
                ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                : "bg-rose-50 text-rose-900 border-rose-200"
            }`}
          >
            {message.text}
          </div>
        )}

        {/* فرم افزودن عضو جدید */}
        {showAddForm && (
          <form
            onSubmit={handleAddMember}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4"
          >
            <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-3">
              ثبت عضو جدید
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  نام و نام خانوادگی *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="مثلاً: آرش رامی"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-rose-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">نقش *</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as Role)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-rose-700"
                >
                  <option value="athlete">ورزشکار</option>
                  <option value="parent">والدین</option>
                  <option value="coach">مربی</option>
                  <option value="admin">مدیر</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  شماره موبایل (اگر ندارید خالی بگذارید)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="0915..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left focus:outline-none focus:border-rose-700"
                />
              </div>

              {newRole === "athlete" && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      سطح فعلی
                    </label>
                    <select
                      value={newLevelId}
                      onChange={(e) => setNewLevelId(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-rose-700"
                    >
                      {LEVELS.map((lv) => (
                        <option key={lv.id} value={lv.id}>
                          {lv.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      اتصال به حساب والد (اختیاری)
                    </label>
                    <select
                      value={newParentId}
                      onChange={(e) => setNewParentId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:border-rose-700"
                    >
                      <option value="">بدون اتصال به والد</option>
                      {parentsList.map((par) => (
                        <option key={par.id} value={par.id}>
                          {par.full_name} ({par.phone})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      شماره تماس اضطراری (اختیاری)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={newEmergencyPhone}
                      onChange={(e) => setNewEmergencyPhone(e.target.value)}
                      placeholder="0915..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left focus:outline-none focus:border-rose-700"
                    />
                  </div>
                </>
              )}

              {newRole === "admin" && (
                <div className="md:col-span-3 flex items-center gap-2">
                  <input
                    id="adminAlsoCoach"
                    type="checkbox"
                    checked={newAdminAlsoCoach}
                    onChange={(e) => setNewAdminAlsoCoach(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <label htmlFor="adminAlsoCoach" className="text-sm text-slate-700">
                    این مدیر هم‌زمان به‌عنوان مربی هم در کلاس‌ها فعالیت دارد (ساخت پرونده مربی)
                  </label>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm text-slate-700 hover:bg-slate-100"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-rose-800 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {saving ? "در حال ذخیره..." : "ثبت در دیتابیس"}
              </button>
            </div>
          </form>
        )}

        {/* نوار جستجو و فیلتر */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو با نام یا شماره موبایل..."
            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:border-rose-700"
          />

          <div className="flex flex-wrap items-center gap-2">
            {(["all", "athlete", "coach", "parent", "admin"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  roleFilter === r
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {r === "all" ? "همه" : ROLE_LABELS[r]}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setOnlyPendingPhone((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                onlyPendingPhone
                  ? "bg-rose-700 text-white"
                  : "bg-rose-50 text-rose-800 hover:bg-rose-100"
              }`}
            >
              فقط شماره‌های ناقص/موقت
            </button>
          </div>
        </div>

        {/* جدول لیست اعضا */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          {loading ? (
            <div className="p-10 text-center text-slate-500 text-sm">در حال بارگذاری اعضا...</div>
          ) : filteredProfiles.length === 0 ? (
            <div className="p-10 text-center text-slate-500 text-sm">
              عضوی با این فیلتر پیدا نشد.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-100 text-slate-600 text-xs">
                  <tr>
                    <th className="py-3 px-4">نام و نام خانوادگی</th>
                    <th className="py-3 px-4">نقش</th>
                    <th className="py-3 px-4">شماره ورود</th>
                    <th className="py-3 px-4">جزئیات (سطح / اتصال خانواده)</th>
                    <th className="py-3 px-4">وضعیت</th>
                    <th className="py-3 px-4 text-center">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProfiles.map((m) => {
                    const ath = athleteMap[m.id];
                    const hasIssue = needsPhoneFix(m.phone);
                    const linkedParent = m.parent_id ? parentById[m.parent_id] : null;
                    const linkedChildren = childrenByParent[m.id] || [];

                    return (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-semibold text-slate-900">{m.full_name}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${ROLE_BADGE_STYLES[m.role]}`}
                          >
                            {ROLE_LABELS[m.role]}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs" dir="ltr">
                          <span
                            className={
                              hasIssue
                                ? "px-2 py-1 rounded bg-rose-50 text-rose-700 font-semibold"
                                : "text-slate-700"
                            }
                          >
                            {m.phone}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 space-y-1">
                          {m.role === "athlete" && (
                            <div>
                              سطح: <strong>{ath?.current_level_id ?? 1}</strong>
                            </div>
                          )}
                          {linkedParent && (
                            <div className="text-amber-800">
                              والد: {linkedParent.full_name} ({linkedParent.phone})
                            </div>
                          )}
                          {m.role === "parent" && linkedChildren.length > 0 && (
                            <div className="text-sky-800">
                              فرزندان: {linkedChildren.map((c) => c.full_name).join(" ، ")}
                            </div>
                          )}
                          {ath?.emergency_contact_phone && (
                            <div className="text-slate-500">
                              اضطراری: {ath.emergency_contact_phone}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full ${
                              m.is_active
                                ? "bg-emerald-50 text-emerald-800"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {m.is_active ? "فعال" : "غیرفعال"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => openEditModal(m)}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-700 text-white text-xs font-medium"
                          >
                            ویرایش
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* پنجره ویرایش عضو */}
      {editing && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold">ویرایش اطلاعات عضو</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-slate-400 hover:text-slate-700 text-lg font-bold"
              >
                ×
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  نام و نام خانوادگی
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    شماره موبایل / شناسه ورود
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">نقش</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as Role)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="athlete">ورزشکار</option>
                    <option value="parent">والدین</option>
                    <option value="coach">مربی</option>
                    <option value="admin">مدیر</option>
                  </select>
                </div>
              </div>

              {editRole === "athlete" && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        سطح فعلی
                      </label>
                      <select
                        value={editLevelId}
                        onChange={(e) => setEditLevelId(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                      >
                        {LEVELS.map((lv) => (
                          <option key={lv.id} value={lv.id}>
                            {lv.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        شماره تماس اضطراری
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={editEmergencyPhone}
                        onChange={(e) => setEditEmergencyPhone(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      اتصال به حساب والد
                    </label>
                    <select
                      value={editParentId}
                      onChange={(e) => setEditParentId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="">بدون اتصال به والد</option>
                      {parentsList.map((par) => (
                        <option key={par.id} value={par.id}>
                          {par.full_name} ({par.phone})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="flex items-center gap-2 pt-1">
                <input
                  id="editActive"
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="h-4 w-4"
                />
                <label htmlFor="editActive" className="text-sm text-slate-700">
                  حساب کاربری فعال باشد
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm text-slate-700 hover:bg-slate-100"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-rose-800 hover:bg-rose-700 text-white text-sm font-semibold disabled:opacity-60"
              >
                {saving ? "در حال ذخیره..." : "ذخیره تغییرات"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
