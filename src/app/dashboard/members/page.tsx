"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { uploadProfileAvatar, removeProfileAvatar } from "@/lib/avatar";
import KasraBrandHeader from "@/components/KasraBrandHeader";
import { Camera, Trash2, KeyRound, Copy, Check } from "lucide-react";

type Role = "athlete" | "coach" | "parent" | "admin";

interface ProfileRow {
  id: string;
  full_name: string;
  username: string | null;
  phone: string;
  role: Role;
  parent_id: string | null;
  avatar_url: string | null;
  is_active: boolean;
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

const ROLE_BADGES: Record<Role, string> = {
  admin: "bg-rose-900 text-white",
  coach: "bg-slate-900 text-white",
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

function AvatarThumb({
  name,
  url,
  size = 40,
}: {
  name: string;
  url: string | null;
  size?: number;
}) {
  const initial = name.trim().charAt(0) || "ک";
  if (url) {
    return (
      <img
        src={url}
        alt={name}
        style={{ width: size, height: size }}
        className="rounded-full object-cover border border-slate-200 bg-slate-100 shrink-0"
      />
    );
  }
  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-full bg-gradient-to-br from-slate-800 to-rose-900 text-amber-200 font-black text-xs flex items-center justify-center shrink-0"
    >
      {initial}
    </div>
  );
}

export default function MembersManagementPage() {
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [athleteMap, setAthleteMap] = useState<Record<string, AthleteProfileRow>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // فیلترها
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | Role>("all");
  const [statusFilter, setStatusFilter] = useState<"active" | "inactive" | "all">("active");
  const [onlyPendingPhone, setOnlyPendingPhone] = useState(false);

  // فرم افزودن عضو جدید
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("Kasra@1404");
  const [newRole, setNewRole] = useState<Role>("athlete");
  const [newLevelId, setNewLevelId] = useState<number>(1);
  const [newParentId, setNewParentId] = useState<string>("");
  const [newEmergencyPhone, setNewEmergencyPhone] = useState("");
  const [newAdminAlsoCoach, setNewAdminAlsoCoach] = useState(false);

  // فرم ویرایش عضو و دسترسی‌ها
  const [editing, setEditing] = useState<ProfileRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editNewPassword, setEditNewPassword] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editRole, setEditRole] = useState<Role>("athlete");
  const [editLevelId, setEditLevelId] = useState<number>(1);
  const [editParentId, setEditParentId] = useState<string>("");
  const [editEmergencyPhone, setEditEmergencyPhone] = useState("");
  const [editActive, setEditActive] = useState<boolean>(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [pRes, aRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, username, phone, role, parent_id, avatar_url, is_active")
        .order("full_name", { ascending: true }),
      supabase
        .from("athlete_profiles")
        .select("athlete_id, current_level_id, emergency_contact_phone"),
    ]);

    if (pRes.error) {
      setMessage({ type: "error", text: "خطا در دریافت اعضا: " + pRes.error.message });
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
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const parentsList = useMemo(
    () => profiles.filter((p) => p.role === "parent" && p.is_active),
    [profiles]
  );

  const parentById = useMemo(() => {
    const map: Record<string, ProfileRow> = {};
    for (const p of profiles) {
      if (p.role === "parent") map[p.id] = p;
    }
    return map;
  }, [profiles]);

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

  const stats = useMemo(() => {
    let activeAthletes = 0;
    let inactiveCount = 0;
    let staff = 0;
    let parents = 0;
    let phoneIssues = 0;

    for (const p of profiles) {
      if (!p.is_active) {
        inactiveCount++;
        continue;
      }
      if (p.role === "athlete") activeAthletes++;
      else if (p.role === "coach" || p.role === "admin") staff++;
      else if (p.role === "parent") parents++;
      if (needsPhoneFix(p.phone)) phoneIssues++;
    }

    return { activeAthletes, inactiveCount, staff, parents, phoneIssues };
  }, [profiles]);

  const filteredProfiles = useMemo(() => {
    const q = normalizeDigits(search).toLowerCase();
    return profiles.filter((p) => {
      if (statusFilter === "active" && !p.is_active) return false;
      if (statusFilter === "inactive" && p.is_active) return false;
      if (roleFilter !== "all" && p.role !== roleFilter) return false;
      if (onlyPendingPhone && !needsPhoneFix(p.phone)) return false;
      if (!q) return true;
      const emergency = athleteMap[p.id]?.emergency_contact_phone || "";
      return (
        p.full_name.toLowerCase().includes(q) ||
        (p.username || "").toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        emergency.toLowerCase().includes(q)
      );
    });
  }, [profiles, statusFilter, roleFilter, onlyPendingPhone, search, athleteMap]);

  async function handleAvatarUpload(member: ProfileRow, file?: File) {
    if (!file) return;
    setUploadingId(member.id);
    setMessage(null);

    const res = await uploadProfileAvatar(member.id, file);
    setUploadingId(null);

    if (res.error) {
      setMessage({ type: "error", text: res.error });
      return;
    }

    setProfiles((prev) =>
      prev.map((p) => (p.id === member.id ? { ...p, avatar_url: res.url || null } : p))
    );
    if (editing && editing.id === member.id) {
      setEditing({ ...editing, avatar_url: res.url || null });
    }
    setMessage({ type: "success", text: "عکس پروفایل «" + member.full_name + "» ذخیره شد." });
  }

  async function handleAvatarDelete(member: ProfileRow) {
    setUploadingId(member.id);
    setMessage(null);

    const res = await removeProfileAvatar(member.id);
    setUploadingId(null);

    if (res.error) {
      setMessage({ type: "error", text: res.error });
      return;
    }

    setProfiles((prev) =>
      prev.map((p) => (p.id === member.id ? { ...p, avatar_url: null } : p))
    );
    if (editing && editing.id === member.id) {
      setEditing({ ...editing, avatar_url: null });
    }
    setMessage({ type: "success", text: "عکس پروفایل «" + member.full_name + "» حذف شد." });
  }

  function handleCopyCredentials(member: ProfileRow) {
    const infoText =
      "آکادمی بسکتبال کسری\nنام: " +
      member.full_name +
      "\nنام کاربری: " +
      (member.username || member.phone) +
      "\nرمز عبور اولیه: Kasra@1404\nورود: https://kasrasport.ir/login";
    navigator.clipboard?.writeText(infoText);
    setCopiedId(member.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = newName.trim().replace(/\s+/g, " ");
    if (!cleanName) {
      setMessage({ type: "error", text: "وارد کردن نام و نام خانوادگی الزامی است." });
      return;
    }

    const normalizedPhone = normalizeDigits(newPhone);
    const finalPhone = normalizedPhone || "pending-" + generateUuid().slice(0, 8);
    const finalUsername =
      normalizeDigits(newUsername).toLowerCase() ||
      (normalizedPhone ? normalizedPhone : "ks_" + generateUuid().slice(0, 8));
    const normalizedEmergency = normalizeDigits(newEmergencyPhone) || null;
    const newId = generateUuid();

    setSaving(true);
    setMessage(null);

    const { error: insertErr } = await supabase.from("profiles").insert({
      id: newId,
      full_name: cleanName,
      username: finalUsername,
      phone: finalPhone,
      role: newRole,
      parent_id: newRole === "athlete" && newParentId ? newParentId : null,
      is_active: true,
    });

    if (insertErr) {
      setMessage({
        type: "error",
        text:
          insertErr.code === "23505"
            ? "این شماره موبایل یا نام کاربری قبلاً ثبت شده است."
            : "خطا در ثبت عضو: " + insertErr.message,
      });
      setSaving(false);
      return;
    }

    await supabase.rpc("set_member_credentials", {
      p_target_profile_id: newId,
      p_new_username: finalUsername,
      p_new_password: newPassword.trim() || "Kasra@1404",
    });

    if (newRole === "athlete") {
      await supabase.from("athlete_profiles").insert({
        athlete_id: newId,
        current_level_id: newLevelId,
        emergency_contact_phone: normalizedEmergency,
        is_term_profile_finalized: false,
      });
    } else if (newRole === "coach" || (newRole === "admin" && newAdminAlsoCoach)) {
      await supabase.from("coach_profiles").insert({
        coach_id: newId,
        base_salary_per_session: 0,
        monthly_fixed_allowance: 0,
        is_public: true,
      });
    }

    setNewName("");
    setNewPhone("");
    setNewUsername("");
    setNewPassword("Kasra@1404");
    setNewEmergencyPhone("");
    setNewParentId("");
    setNewLevelId(1);
    setNewAdminAlsoCoach(false);
    setShowAddForm(false);
    setSaving(false);
    setMessage({
      type: "success",
      text: "«" + cleanName + "» با نام کاربری «" + finalUsername + "» ثبت شد.",
    });
    await loadData();
  }

  async function handleToggleActive(member: ProfileRow) {
    const nextActive = !member.is_active;
    const confirmText = nextActive
      ? "آیا «" + member.full_name + "» دوباره فعال شود؟"
      : "آیا «" +
        member.full_name +
        "» غیرفعال (خارج‌شده) شود؟" +
        (member.role === "athlete"
          ? " ثبت‌نام‌های فعال او در کلاس‌ها نیز روی وضعیت «خارج‌شده» قرار می‌گیرد."
          : "");

    if (!window.confirm(confirmText)) return;

    setSaving(true);
    setMessage(null);

    const { error } = await supabase
      .from("profiles")
      .update({ is_active: nextActive })
      .eq("id", member.id);

    if (error) {
      setMessage({ type: "error", text: "خطا در تغییر وضعیت: " + error.message });
      setSaving(false);
      return;
    }

    if (!nextActive && member.role === "athlete") {
      await supabase
        .from("enrollments")
        .update({ enrollment_status: "dropped" })
        .eq("athlete_id", member.id)
        .eq("enrollment_status", "active");
    }

    setSaving(false);
    setMessage({
      type: "success",
      text: nextActive
        ? "«" + member.full_name + "» دوباره فعال شد."
        : "«" + member.full_name + "» غیرفعال شد.",
    });
    await loadData();
  }

  function openEditModal(member: ProfileRow) {
    setEditing(member);
    setEditName(member.full_name);
    setEditUsername(member.username || "");
    setEditNewPassword("");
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
    const cleanUsername = normalizeDigits(editUsername).toLowerCase() || normalizedPhone;
    const normalizedEmergency = normalizeDigits(editEmergencyPhone) || null;

    if (!cleanName || !normalizedPhone) {
      setMessage({ type: "error", text: "نام و شماره تماس نمی‌تواند خالی باشد." });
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
      setMessage({
        type: "error",
        text:
          updateErr.code === "23505"
            ? "این شماره موبایل قبلاً برای عضو دیگری ثبت شده است."
            : "خطا در ذخیره تغییرات: " + updateErr.message,
      });
      setSaving(false);
      return;
    }

    const { data: credRes } = await supabase.rpc("set_member_credentials", {
      p_target_profile_id: editing.id,
      p_new_username: cleanUsername,
      p_new_password: editNewPassword.trim() ? editNewPassword.trim() : null,
    });

    if (credRes && credRes.ok === false) {
      setMessage({ type: "error", text: credRes.error || "خطا در ثبت نام کاربری" });
      setSaving(false);
      return;
    }

    if (!editActive && editRole === "athlete") {
      await supabase
        .from("enrollments")
        .update({ enrollment_status: "dropped" })
        .eq("athlete_id", editing.id)
        .eq("enrollment_status", "active");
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
      await supabase.from("coach_profiles").upsert(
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
    setMessage({ type: "success", text: "تغییرات «" + cleanName + "» ذخیره شد." });
    await loadData();
  }

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900 pb-14">
      <KasraBrandHeader
        title="مدیریت اعضا، عکس پروفایل و دسترسی‌ها"
        subtitle="ثبت عضو جدید، غیرفعال‌سازی خروج، درج عکس پروفایل و تنظیم نام کاربری و رمز عبور"
        badge="پنل مدیریت"
        backHref="/dashboard"
        backLabel="داشبورد"
        rightSlot={
          <>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-600 text-white text-xs font-extrabold transition"
            >
              {showAddForm ? "بستن فرم" : "+ ثبت عضو جدید"}
            </button>
            <Link
              href="/dashboard/classes"
              className="px-3.5 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold transition"
            >
              کلاس‌بندی
            </Link>
          </>
        }
      />

      <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-6">
        {/* کارت‌های آمار */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500">ورزشکاران فعال</div>
            <div className="text-2xl font-black text-sky-800 mt-1">{stats.activeAthletes}</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500">مدیر و مربیان فعال</div>
            <div className="text-2xl font-black text-slate-900 mt-1">{stats.staff}</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500">والدین فعال</div>
            <div className="text-2xl font-black text-amber-700 mt-1">{stats.parents}</div>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === "inactive" ? "active" : "inactive")}
            className={
              "text-right p-4 rounded-2xl border transition shadow-sm " +
              (statusFilter === "inactive"
                ? "bg-slate-200 border-slate-500"
                : "bg-white border-slate-200 hover:border-slate-400")
            }
          >
            <div className="text-xs text-slate-600 font-medium">اعضای خارج‌شده</div>
            <div className="text-2xl font-black text-slate-700 mt-1">{stats.inactiveCount}</div>
          </button>
          <button
            type="button"
            onClick={() => setOnlyPendingPhone((v) => !v)}
            className={
              "text-right p-4 rounded-2xl border transition shadow-sm " +
              (onlyPendingPhone
                ? "bg-rose-50 border-rose-500 ring-2 ring-rose-200"
                : "bg-white border-slate-200 hover:border-rose-300")
            }
          >
            <div className="text-xs text-rose-700 font-medium">شماره ناقص / موقت</div>
            <div className="text-2xl font-black text-rose-700 mt-1">{stats.phoneIssues}</div>
          </button>
        </div>

        {/* پیام وضعیت */}
        {message && (
          <div
            className={
              "p-4 rounded-2xl text-sm font-bold border " +
              (message.type === "success"
                ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                : "bg-rose-50 text-rose-900 border-rose-200")
            }
          >
            {message.text}
          </div>
        )}

        {/* فرم ثبت عضو جدید */}
        {showAddForm && (
          <form
            onSubmit={handleAddMember}
            className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4"
          >
            <h2 className="text-base font-black border-b border-slate-100 pb-3">
              تعریف عضو جدید و تعیین دسترسی ورود
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  نام و نام خانوادگی *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">نقش *</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as Role)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="athlete">ورزشکار</option>
                  <option value="parent">والدین</option>
                  <option value="coach">مربی</option>
                  <option value="admin">مدیر</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  شماره موبایل (اختیاری)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="0915..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  نام کاربری اختصاصی (اختیاری)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="خودکار از روی شماره یا کد"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  رمز عبور اولیه
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
                />
              </div>

              {newRole === "athlete" && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      سطح فعلی
                    </label>
                    <select
                      value={newLevelId}
                      onChange={(e) => setNewLevelId(Number(e.target.value))}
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
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      اتصال به حساب والد (اختیاری)
                    </label>
                    <select
                      value={newParentId}
                      onChange={(e) => setNewParentId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="">بدون اتصال به والد</option>
                      {parentsList.map((par) => (
                        <option key={par.id} value={par.id}>
                          {par.full_name} ({par.username || par.phone})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      شماره تماس اضطراری
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={newEmergencyPhone}
                      onChange={(e) => setNewEmergencyPhone(e.target.value)}
                      placeholder="0915..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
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
                    این مدیر به‌عنوان مربی هم در کلاس‌ها فعالیت دارد
                  </label>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-rose-800 hover:bg-rose-700 text-white text-sm font-bold disabled:opacity-60"
              >
                {saving ? "در حال ثبت..." : "ثبت عضو"}
              </button>
            </div>
          </form>
        )}

        {/* فیلتر وضعیت و جستجو */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(
                [
                  { key: "active", label: "اعضای فعال" },
                  { key: "inactive", label: "خارج‌شده (" + stats.inactiveCount + ")" },
                  { key: "all", label: "همه" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={
                    "px-3.5 py-1.5 rounded-xl text-xs font-bold transition " +
                    (statusFilter === tab.key
                      ? "bg-rose-800 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200")
                  }
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", "athlete", "coach", "parent", "admin"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={
                    "px-3 py-1.5 rounded-lg text-xs font-bold " +
                    (roleFilter === r
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200")
                  }
                >
                  {r === "all" ? "همه نقش‌ها" : ROLE_LABELS[r]}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو با نام، نام کاربری یا شماره موبایل..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:border-rose-700"
          />
        </div>

        {/* جدول اعضا */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          {loading ? (
            <div className="p-10 text-center text-slate-500 text-sm">در حال بارگذاری...</div>
          ) : filteredProfiles.length === 0 ? (
            <div className="p-10 text-center text-slate-500 text-sm">
              عضوی با این فیلتر پیدا نشد.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-slate-100 text-slate-600 text-xs">
                  <tr>
                    <th className="py-3 px-4">عضو و عکس پروفایل</th>
                    <th className="py-3 px-4">نقش</th>
                    <th className="py-3 px-4">نام کاربری / شماره</th>
                    <th className="py-3 px-4">سطح / خانواده</th>
                    <th className="py-3 px-4 text-center">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProfiles.map((m) => {
                    const ath = athleteMap[m.id];
                    const hasIssue = needsPhoneFix(m.phone);
                    const linkedParent = m.parent_id ? parentById[m.parent_id] : null;
                    const linkedChildren = childrenByParent[m.id] || [];
                    const isUploading = uploadingId === m.id;

                    return (
                      <tr
                        key={m.id}
                        className={m.is_active ? "hover:bg-slate-50" : "bg-slate-50/70 opacity-80"}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="relative group">
                              <AvatarThumb name={m.full_name} url={m.avatar_url} size={42} />
                              <label
                                title="تغییر عکس پروفایل"
                                className="cursor-pointer absolute -bottom-1 -left-1 w-6 h-6 rounded-full bg-rose-800 hover:bg-rose-700 text-white flex items-center justify-center shadow border border-white"
                              >
                                <Camera className="h-3 w-3" />
                                <input
                                  type="file"
                                  accept="image/*"
                                  disabled={isUploading}
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = "";
                                    handleAvatarUpload(m, f);
                                  }}
                                  className="hidden"
                                />
                              </label>
                            </div>
                            <div>
                              <div className="font-bold text-slate-900">
                                {m.full_name}
                                {!m.is_active && (
                                  <span className="mr-2 text-[11px] px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                                    غیرفعال
                                  </span>
                                )}
                              </div>
                              {isUploading && (
                                <div className="text-[11px] text-rose-700 font-medium">
                                  در حال آپلود عکس...
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={
                              "inline-block px-2.5 py-0.5 rounded-full text-xs font-bold " +
                              ROLE_BADGES[m.role]
                            }
                          >
                            {ROLE_LABELS[m.role]}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs space-y-1" dir="ltr">
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-semibold">
                              {m.username || m.phone}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyCredentials(m)}
                              title="کپی مشخصات ورود"
                              className="p-1 rounded hover:bg-slate-200 text-slate-600"
                            >
                              {copiedId === m.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-700" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                          {hasIssue && (
                            <div className="text-[11px] text-rose-700">
                              موبایل: {m.phone}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 space-y-1">
                          {m.role === "athlete" && (
                            <div>
                              سطح: <strong>{ath?.current_level_id ?? 1}</strong>
                            </div>
                          )}
                          {linkedParent && (
                            <div className="text-amber-800">والد: {linkedParent.full_name}</div>
                          )}
                          {m.role === "parent" && linkedChildren.length > 0 && (
                            <div className="text-sky-800">
                              فرزندان: {linkedChildren.map((c) => c.full_name).join(" ، ")}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => openEditModal(m)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-700 text-white text-xs font-medium"
                            >
                              ویرایش و رمز
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleToggleActive(m)}
                              className={
                                "px-2.5 py-1.5 rounded-lg text-xs font-medium " +
                                (m.is_active
                                  ? "bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200"
                                  : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200")
                              }
                            >
                              {m.is_active ? "غیرفعال" : "فعال‌سازی"}
                            </button>
                          </div>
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

      {/* پنجره ویرایش پروفایل، عکس، نام کاربری و رمز عبور */}
      {editing && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black">ویرایش پروفایل و دسترسی‌ها</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-slate-400 hover:text-slate-700 text-xl font-bold"
              >
                ×
              </button>
            </div>

            {/* مدیریت عکس پروفایل توسط مدیر */}
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3 border border-slate-200">
              <div className="flex items-center gap-3">
                <AvatarThumb name={editName} url={editing.avatar_url} size={54} />
                <div>
                  <div className="text-xs font-bold text-slate-800">عکس پروفایل</div>
                  <div className="text-[11px] text-slate-500">
                    {uploadingId === editing.id
                      ? "در حال پردازش و بارگذاری..."
                      : "مربعی و خودکار بهینه‌سازی می‌شود"}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer rounded-xl bg-rose-800 hover:bg-rose-700 text-white px-3 py-1.5 text-xs font-bold">
                  انتخاب عکس
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingId === editing.id}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      handleAvatarUpload(editing, f);
                    }}
                    className="hidden"
                  />
                </label>
                {editing.avatar_url && (
                  <button
                    type="button"
                    disabled={uploadingId === editing.id}
                    onClick={() => handleAvatarDelete(editing)}
                    title="حذف عکس"
                    className="p-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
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
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    نام کاربری ورود
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1 flex items-center gap-1">
                    <KeyRound className="h-3.5 w-3.5 text-rose-700" />
                    رمز عبور جدید (اختیاری)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editNewPassword}
                    onChange={(e) => setEditNewPassword(e.target.value)}
                    placeholder="خالی = بدون تغییر رمز"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    شماره موبایل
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
                  <label className="block text-xs font-bold text-slate-600 mb-1">نقش</label>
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
                      <label className="block text-xs font-bold text-slate-600 mb-1">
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
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        شماره اضطراری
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
                    <label className="block text-xs font-bold text-slate-600 mb-1">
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
                          {par.full_name} ({par.username || par.phone})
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
                  حساب فعال باشد
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-sm"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-rose-800 hover:bg-rose-700 text-white text-sm font-bold disabled:opacity-60"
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
