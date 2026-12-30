"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { resolveMediaUrl } from "@/lib/media";

type Role = "athlete" | "coach" | "parent" | "admin";

interface ProfileRow {
  id: string;
  full_name: string;
  phone: string;
  username: string | null;
  role: Role;
  parent_id: string | null;
  is_active: boolean;
  avatar_url?: string | null;
  referred_by_code?: string | null;
  panel_access_restricted?: boolean | null;
  panel_restriction_category?: string | null;
  panel_restriction_reason?: string | null;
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
  admin: "bg-rose-950 text-amber-200 border border-rose-800",
  coach: "bg-slate-900 text-white",
  athlete: "bg-sky-100 text-sky-900",
  parent: "bg-amber-100 text-amber-900",
};

const RESTRICTION_CATEGORIES = [
  { value: "unpaid_tuition", label: "عدم تسویه حساب شهریه" },
  { value: "insurance_docs", label: "نقص بیمه یا مدارک" },
  { value: "disciplinary_admin", label: "محدودیت اداری / سایر موارد" },
] as const;

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/\s+/g, "")
    .trim();
}

function generateRandomPass(len = 6): string {
  const chars = "23456789abcdefghjkmnpqrstuvwxyz";
  let out = "";
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function needsPhoneFix(phone: string): boolean {
  return phone.startsWith("pending-") || !/^09\d{9}$/.test(phone);
}

function getAdminActorId(): string {
  if (typeof window === "undefined") return "";
  try {
    const raw = localStorage.getItem("kasra_user");
    const parsed = raw ? JSON.parse(raw) : null;
    return typeof parsed?.id === "string" ? parsed.id.trim() : "";
  } catch {
    return "";
  }
}

function AvatarCircle({
  name,
  avatarUrl,
  size = "md",
}: {
  name: string;
  avatarUrl?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const [failed, setFailed] = useState(false);
  const resolved = resolveMediaUrl(avatarUrl);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  const dimensions =
    size === "lg"
      ? "h-16 w-16 text-lg"
      : size === "sm"
      ? "h-8 w-8 text-xs"
      : "h-10 w-10 text-sm";

  const initial = name.trim().charAt(0) || "ک";

  if (resolved && !failed) {
    return (
      <img
        src={resolved}
        alt={name}
        onError={() => setFailed(true)}
        className={`${dimensions} shrink-0 rounded-full object-cover border-2 border-rose-900/20 shadow-sm bg-slate-100`}
      />
    );
  }

  return (
    <div
      className={`${dimensions} shrink-0 rounded-full bg-gradient-to-br from-rose-900 to-slate-900 text-amber-200 font-black flex items-center justify-center shadow-sm`}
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
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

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
  const [newPassword, setNewPassword] = useState("123456");
  const [newRole, setNewRole] = useState<Role>("athlete");
  const [newLevelId, setNewLevelId] = useState<number>(1);
  const [newParentId, setNewParentId] = useState<string>("");
  const [newEmergencyPhone, setNewEmergencyPhone] = useState("");
  const [newReferredByCode, setNewReferredByCode] = useState("");
  const [newAdminAlsoCoach, setNewAdminAlsoCoach] = useState(false);

  // فرم ویرایش
  const [editing, setEditing] = useState<ProfileRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editNewPassword, setEditNewPassword] = useState("");
  const [editRole, setEditRole] = useState<Role>("athlete");
  const [editLevelId, setEditLevelId] = useState<number>(1);
  const [editParentId, setEditParentId] = useState<string>("");
  const [editEmergencyPhone, setEditEmergencyPhone] = useState("");
  const [editReferredByCode, setEditReferredByCode] = useState("");
  const [editActive, setEditActive] = useState<boolean>(true);
  const [editAvatarUrl, setEditAvatarUrl] = useState<string | null>(null);
  const [editRestricted, setEditRestricted] = useState<boolean>(false);
  const [editRestrictionCategory, setEditRestrictionCategory] =
    useState<string>("unpaid_tuition");
  const [editRestrictionReason, setEditRestrictionReason] = useState<string>("");

  const loadData = useCallback(async () => {
    setLoading(true);
    const [pRes, aRes] = await Promise.all([
      supabase
        .from("profiles")
        .select(
          "id, full_name, phone, username, role, parent_id, is_active, avatar_url, referred_by_code, panel_access_restricted, panel_restriction_category, panel_restriction_reason"
        )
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
    void loadData();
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
        p.phone.toLowerCase().includes(q) ||
        (p.username || "").toLowerCase().includes(q) ||
        (p.referred_by_code || "").toLowerCase().includes(q) ||
        emergency.toLowerCase().includes(q)
      );
    });
  }, [profiles, statusFilter, roleFilter, onlyPendingPhone, search, athleteMap]);

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = newName.trim().replace(/\s+/g, " ");
    if (!cleanName) {
      setMessage({ type: "error", text: "وارد کردن نام و نام خانوادگی الزامی است." });
      return;
    }

    const actorProfileId = getAdminActorId();
    if (!actorProfileId) {
      setMessage({
        type: "error",
        text: "شناسه مدیر یافت نشد. لطفاً مجدداً وارد شوید.",
      });
      return;
    }

    const normalizedPhone = normalizeDigits(newPhone);
    const finalUsername =
      normalizeDigits(newUsername).toLowerCase() ||
      (/^09\d{9}$/.test(normalizedPhone)
        ? normalizedPhone
        : "ks" + String(Math.floor(1000 + Math.random() * 9000)));
    const finalPassword = normalizeDigits(newPassword) || generateRandomPass(6);
    const normalizedEmergency = normalizeDigits(newEmergencyPhone) || null;
    const cleanRefCode =
      newRole === "athlete"
        ? normalizeDigits(newReferredByCode).toUpperCase() || null
        : null;

    setSaving(true);
    setMessage(null);

    try {
      const res = await fetch("/api/admin/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          full_name: cleanName,
          phone: normalizedPhone || undefined,
          username: finalUsername,
          password: finalPassword,
          role: newRole,
          current_level_id: newRole === "athlete" ? newLevelId : undefined,
          parent_id: newRole === "athlete" && newParentId ? newParentId : null,
          emergency_contact_phone:
            newRole === "athlete" ? normalizedEmergency : null,
          referred_by_code: cleanRefCode,
          admin_also_coach: newRole === "admin" ? newAdminAlsoCoach : false,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({
          type: "error",
          text: data?.error || "خطا در ثبت عضو جدید.",
        });
        setSaving(false);
        return;
      }

      // اطمینان از ثبت کد معرف روی پروفایل جدید
      const createdProfileId =
        data?.id || data?.profile?.id || data?.member?.id || null;
      if (cleanRefCode && createdProfileId) {
        await fetch("/api/profile/update", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            actorProfileId,
            targetProfileId: createdProfileId,
            patch: { referred_by_code: cleanRefCode },
          }),
        }).catch(() => null);
      }

      const returnedUsername = String(data?.username || finalUsername);
      const returnedPassword = String(data?.password || finalPassword);

      setNewName("");
      setNewPhone("");
      setNewUsername("");
      setNewPassword("123456");
      setNewEmergencyPhone("");
      setNewReferredByCode("");
      setNewParentId("");
      setNewLevelId(1);
      setNewAdminAlsoCoach(false);
      setShowAddForm(false);
      setSaving(false);
      setMessage({
        type: "success",
        text:
          "«" +
          cleanName +
          "» ثبت شد | نام کاربری: " +
          returnedUsername +
          " | رمز عبور: " +
          returnedPassword +
          (cleanRefCode ? " | کد معرف: " + cleanRefCode : ""),
      });
      await loadData();
    } catch {
      setSaving(false);
      setMessage({
        type: "error",
        text: "خطای ارتباط با سرور هنگام ثبت عضو.",
      });
    }
  }

  async function handleToggleActive(member: ProfileRow) {
    const actorProfileId = getAdminActorId();
    if (!actorProfileId) {
      setMessage({
        type: "error",
        text: "شناسه مدیر یافت نشد. لطفاً مجدداً وارد شوید.",
      });
      return;
    }

    const nextActive = !member.is_active;
    const confirmText = nextActive
      ? "آیا «" + member.full_name + "» دوباره فعال شود؟"
      : "آیا «" +
        member.full_name +
        "» غیرفعال (خارج‌شده) شود؟" +
        (member.role === "athlete"
          ? " ثبت‌نام‌های فعال او در کلاس‌ها نیز روی وضعیت «خارج‌شده» قرار می‌گیرد و سوابقش حفظ می‌شود."
          : "");

    if (!window.confirm(confirmText)) return;

    setTogglingId(member.id);
    setMessage(null);

    try {
      const res = await fetch("/api/profile/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          targetProfileId: member.id,
          patch: { is_active: nextActive },
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({
          type: "error",
          text: data?.error || "خطا در تغییر وضعیت عضو.",
        });
        return;
      }

      if (!nextActive && member.role === "athlete") {
        await supabase
          .from("enrollments")
          .update({ enrollment_status: "dropped" })
          .eq("athlete_id", member.id)
          .eq("enrollment_status", "active");
      }

      setProfiles((prev) =>
        prev.map((p) => (p.id === member.id ? { ...p, is_active: nextActive } : p))
      );
      setMessage({
        type: "success",
        text: nextActive
          ? "«" + member.full_name + "» دوباره فعال شد."
          : "«" + member.full_name + "» به لیست اعضای خارج‌شده (غیرفعال) منتقل شد.",
      });
    } catch {
      setMessage({
        type: "error",
        text: "خطای ارتباط با سرور هنگام تغییر وضعیت.",
      });
    } finally {
      setTogglingId(null);
    }
  }

  function openEditModal(member: ProfileRow) {
    setEditing(member);
    setEditName(member.full_name);
    setEditPhone(member.phone);
    setEditUsername(member.username || "");
    setEditNewPassword("");
    setEditRole(member.role);
    setEditParentId(member.parent_id || "");
    setEditReferredByCode(member.referred_by_code || "");
    setEditActive(member.is_active);
    setEditAvatarUrl(member.avatar_url || null);
    setEditRestricted(Boolean(member.panel_access_restricted));
    setEditRestrictionCategory(
      member.panel_restriction_category || "unpaid_tuition"
    );
    setEditRestrictionReason(member.panel_restriction_reason || "");
    const ath = athleteMap[member.id];
    setEditLevelId(ath?.current_level_id || 1);
    setEditEmergencyPhone(ath?.emergency_contact_phone || "");
    setMessage(null);
  }

  async function handleCopyCredentials() {
    if (!editing) return;
    const u = normalizeDigits(editUsername) || editing.username || editing.phone;
    const p = normalizeDigits(editNewPassword) || "(رمز عبور فعلی)";
    const origin = typeof window !== "undefined" ? window.location.origin : "https://kasrasport.ir";
    const text =
      "🏀 آکادمی بسکتبال کسری\n" +
      "نام: " +
      (editName || editing.full_name) +
      "\n" +
      "نام کاربری: " +
      u +
      "\n" +
      "رمز عبور: " +
      p +
      "\n" +
      "ورود به پنل: " +
      origin +
      "/login";

    try {
      await navigator.clipboard.writeText(text);
      setMessage({ type: "success", text: "مشخصات ورود در کلیپ‌بورد کپی شد." });
    } catch {
      setMessage({ type: "error", text: "امکان کپی خودکار در این مرورگر نبود." });
    }
  }

  async function handleAdminAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !editing) return;

    const actorProfileId = getAdminActorId();
    if (!actorProfileId) {
      setMessage({
        type: "error",
        text: "شناسه مدیر یافت نشد. لطفاً مجدداً وارد شوید.",
      });
      return;
    }

    setUploadingAvatar(true);
    setMessage(null);

    try {
      const formData = new FormData();
      formData.append("actorProfileId", actorProfileId);
      formData.append("targetProfileId", editing.id);
      formData.append("file", file);

      const res = await fetch("/api/admin/members/avatar", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.url) {
        setMessage({
          type: "error",
          text: data?.error || "خطا در آپلود و ثبت عکس پروفایل.",
        });
      } else {
        const nextUrl = String(data.url);
        setEditAvatarUrl(nextUrl);
        setProfiles((prev) =>
          prev.map((p) => (p.id === editing.id ? { ...p, avatar_url: nextUrl } : p))
        );
        setMessage({ type: "success", text: "عکس پروفایل با موفقیت ذخیره شد." });
      }
    } catch {
      setMessage({
        type: "error",
        text: "خطای ارتباط با سرور هنگام آپلود عکس.",
      });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleAdminAvatarRemove() {
    if (!editing) return;

    const actorProfileId = getAdminActorId();
    if (!actorProfileId) {
      setMessage({
        type: "error",
        text: "شناسه مدیر یافت نشد. لطفاً مجدداً وارد شوید.",
      });
      return;
    }

    setUploadingAvatar(true);
    setMessage(null);

    try {
      const res = await fetch("/api/admin/members/avatar", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          targetProfileId: editing.id,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setMessage({
          type: "error",
          text: data?.error || "خطا در حذف عکس پروفایل.",
        });
      } else {
        setEditAvatarUrl(null);
        setProfiles((prev) =>
          prev.map((p) => (p.id === editing.id ? { ...p, avatar_url: null } : p))
        );
        setMessage({ type: "success", text: "عکس پروفایل حذف شد." });
      }
    } catch {
      setMessage({
        type: "error",
        text: "خطای ارتباط با سرور هنگام حذف عکس.",
      });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;

    const actorProfileId = getAdminActorId();
    if (!actorProfileId) {
      setMessage({
        type: "error",
        text: "شناسه مدیر یافت نشد. لطفاً مجدداً وارد شوید.",
      });
      return;
    }

    const cleanName = editName.trim().replace(/\s+/g, " ");
    const normalizedPhone = normalizeDigits(editPhone);
    const normalizedUsername = normalizeDigits(editUsername).toLowerCase();
    const cleanNewPass = normalizeDigits(editNewPassword);
    const normalizedEmergency = normalizeDigits(editEmergencyPhone) || null;
    const normalizedRefCode =
      editRole === "athlete"
        ? normalizeDigits(editReferredByCode).toUpperCase() || null
        : null;
    const normalizedReason = editRestricted
      ? editRestrictionReason.trim() ||
        (editRestrictionCategory === "unpaid_tuition"
          ? "عدم تسویه حساب شهریه"
          : editRestrictionCategory === "insurance_docs"
          ? "نقص بیمه یا مدارک"
          : "محدودیت اداری")
      : null;

    if (!cleanName || !normalizedPhone) {
      setMessage({ type: "error", text: "نام و شماره تماس نمی‌تواند خالی باشد." });
      return;
    }

    setSaving(true);
    setMessage(null);

    const res = await fetch("/api/profile/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actorProfileId,
        targetProfileId: editing.id,
        patch: {
          full_name: cleanName,
          phone: normalizedPhone,
          role: editRole,
          parent_id: editRole === "athlete" && editParentId ? editParentId : null,
          referred_by_code: normalizedRefCode,
          avatar_url: editAvatarUrl,
          is_active: editActive,
          panel_access_restricted: editRestricted,
          panel_restriction_category: editRestricted
            ? editRestrictionCategory
            : null,
          panel_restriction_reason: normalizedReason,
        },
      }),
    });
    const apiData = await res.json().catch(() => ({}));

    if (!res.ok) {
      setMessage({
        type: "error",
        text: apiData?.error || "خطا در ذخیره تغییرات پروفایل.",
      });
      setSaving(false);
      return;
    }

    if (normalizedUsername || cleanNewPass) {
      const { error: credErr } = await supabase.rpc("kasra_admin_set_credentials", {
        p_target_id: editing.id,
        p_new_username: normalizedUsername || editing.username || normalizedPhone,
        p_new_password: cleanNewPass || null,
      });

      if (credErr) {
        setMessage({
          type: "error",
          text:
            "خطا در ذخیره نام کاربری یا رمز عبور (احتمالاً نام کاربری تکراری است): " +
            credErr.message,
        });
        setSaving(false);
        return;
      }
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
    setMessage({ type: "success", text: "تغییرات و دسترسی‌های «" + cleanName + "» ذخیره شد." });
    await loadData();
  }

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 text-slate-900 p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* هدر بخش */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-slate-900 text-white p-5 rounded-2xl shadow-sm border-r-4 border-rose-700">
          <div>
            <h1 className="text-xl md:text-2xl font-black">مدیریت اعضا و دسترسی‌ها</h1>
            <p className="text-slate-300 text-sm mt-1">
              ثبت عضو، کد معرف، محدودیت دسترسی با علت، غیرفعال‌سازی خروج، رمز عبور، عکس و والدین
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="px-4 py-2.5 rounded-xl bg-rose-800 hover:bg-rose-700 text-white text-sm font-bold transition"
            >
              {showAddForm ? "بستن فرم" : "+ ثبت عضو جدید"}
            </button>
            <Link
              href="/dashboard/classes"
              className="px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-sm font-bold transition"
            >
              مدیریت کلاس‌بندی
            </Link>
            <Link
              href="/dashboard"
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm transition"
            >
              داشبورد
            </Link>
          </div>
        </div>

        {/* کارت‌های آمار */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <div className="text-xs text-slate-500">ورزشکاران فعال</div>
            <div className="text-2xl font-black text-sky-900 mt-1">{stats.activeAthletes}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <div className="text-xs text-slate-500">مدیر و مربیان فعال</div>
            <div className="text-2xl font-black text-slate-900 mt-1">{stats.staff}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <div className="text-xs text-slate-500">والدین فعال</div>
            <div className="text-2xl font-black text-amber-700 mt-1">{stats.parents}</div>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === "inactive" ? "active" : "inactive")}
            className={
              "text-right p-4 rounded-xl border transition " +
              (statusFilter === "inactive"
                ? "bg-slate-200 border-slate-500"
                : "bg-white border-slate-200 hover:border-slate-400")
            }
          >
            <div className="text-xs text-slate-600 font-medium">اعضای خارج‌شده (غیرفعال)</div>
            <div className="text-2xl font-black text-slate-700 mt-1">{stats.inactiveCount}</div>
          </button>
          <button
            type="button"
            onClick={() => setOnlyPendingPhone((v) => !v)}
            className={
              "text-right p-4 rounded-xl border transition " +
              (onlyPendingPhone
                ? "bg-rose-50 border-rose-500 ring-2 ring-rose-200"
                : "bg-white border-slate-200 hover:border-rose-300")
            }
          >
            <div className="text-xs text-rose-800 font-medium">شماره ناقص / موقت</div>
            <div className="text-2xl font-black text-rose-800 mt-1">{stats.phoneIssues}</div>
          </button>
        </div>

        {/* پیام وضعیت */}
        {message && (
          <div
            className={
              "p-4 rounded-xl text-sm font-medium border " +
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
            <h2 className="text-lg font-bold border-b border-slate-100 pb-3">تعریف عضو جدید</h2>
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
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">نقش *</label>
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
                <label className="block text-xs font-semibold text-slate-600 mb-1">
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
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  نام کاربری ورود (اختیاری)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="پیش‌فرض: موبایل یا کد ks..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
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
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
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
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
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
                          {par.full_name} ({par.phone})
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
                      value={newEmergencyPhone}
                      onChange={(e) => setNewEmergencyPhone(e.target.value)}
                      placeholder="0915..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-amber-800 mb-1">
                      کد معرف (طرح مشارکت — اختیاری)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={newReferredByCode}
                      onChange={(e) =>
                        setNewReferredByCode(e.target.value.toUpperCase())
                      }
                      placeholder="مثلاً KSR-1024 یا COACH-..."
                      className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-2 text-sm text-left font-mono uppercase"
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
        <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(
                [
                  { key: "active", label: "اعضای فعال" },
                  { key: "inactive", label: "خارج‌شده / غیرفعال (" + stats.inactiveCount + ")" },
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
                      ? "bg-rose-900 text-white"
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
            placeholder="جستجو با نام، نام کاربری، شماره موبایل یا کد معرف..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:border-rose-800"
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
                    <th className="py-3 px-4">عضو</th>
                    <th className="py-3 px-4">نقش</th>
                    <th className="py-3 px-4">نام کاربری</th>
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
                    const isToggling = togglingId === m.id;

                    return (
                      <tr
                        key={m.id}
                        className={m.is_active ? "hover:bg-slate-50" : "bg-slate-50/70 opacity-80"}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <AvatarCircle name={m.full_name} avatarUrl={m.avatar_url} size="md" />
                            <div>
                              <div className="font-bold text-slate-900 flex flex-wrap items-center gap-1.5">
                                <span>{m.full_name}</span>
                                {!m.is_active && (
                                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                                    غیرفعال
                                  </span>
                                )}
                                {m.panel_access_restricted && (
                                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                                    محدودیت پنل
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-[11px] text-slate-400" dir="ltr">
                                {hasIssue ? "تلفن: " + m.phone : m.phone}
                              </div>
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
                        <td className="py-3 px-4 font-mono text-xs font-bold text-slate-800" dir="ltr">
                          {m.username || m.phone}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 space-y-1">
                          {m.role === "athlete" && (
                            <div>
                              سطح: <strong>{ath?.current_level_id ?? 1}</strong>
                            </div>
                          )}
                          {m.referred_by_code && (
                            <div className="text-emerald-800 font-bold">
                              کد معرف:{" "}
                              <span dir="ltr" className="font-mono">
                                {m.referred_by_code}
                              </span>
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
                          {m.panel_access_restricted && m.panel_restriction_reason && (
                            <div className="text-rose-700">
                              علت قفل: {m.panel_restriction_reason}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            {m.role === "athlete" && (
                              <Link
                                href={`/dashboard/athletes/${m.id}`}
                                className="px-3 py-1.5 rounded-lg bg-indigo-900 hover:bg-indigo-800 text-amber-300 text-xs font-bold transition"
                              >
                                پرونده یکپارچه
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(m)}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-700 text-white text-xs font-medium"
                            >
                              ویرایش / رمز / عکس
                            </button>
                            <button
                              type="button"
                              disabled={saving || isToggling}
                              onClick={() => void handleToggleActive(m)}
                              className={
                                "px-3 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 " +
                                (m.is_active
                                  ? "bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200"
                                  : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200")
                              }
                            >
                              {isToggling
                                ? "در حال ثبت..."
                                : m.is_active
                                ? "غیرفعال (خروج)"
                                : "فعال‌سازی مجدد"}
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

      {/* پنجره ویرایش، محدودیت پنل، رمز عبور و عکس پروفایل */}
      {editing && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold">ویرایش عضو و دسترسی ورود</h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-slate-400 hover:text-slate-700 text-xl font-bold"
              >
                ×
              </button>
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

            <div className="flex items-center gap-4 rounded-2xl bg-slate-50 p-3.5 border border-slate-200">
              <AvatarCircle name={editName || editing.full_name} avatarUrl={editAvatarUrl} size="lg" />
              <div className="flex-1 space-y-2">
                <div className="text-xs font-bold text-slate-700">عکس پروفایل عضو</div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer rounded-xl bg-rose-900 hover:bg-rose-800 px-3 py-1.5 text-xs font-bold text-white transition">
                    {uploadingAvatar ? "در حال آپلود..." : "انتخاب / تغییر عکس"}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingAvatar}
                      onChange={handleAdminAvatarUpload}
                      className="hidden"
                    />
                  </label>
                  {editAvatarUrl && (
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={handleAdminAvatarRemove}
                      className="rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3 py-1.5 text-xs font-bold text-rose-800"
                    >
                      حذف عکس
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-amber-50/60 p-3.5 border border-amber-200/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800">
                  دسترسی ورود (نام کاربری و رمز عبور)
                </span>
                <button
                  type="button"
                  onClick={handleCopyCredentials}
                  className="rounded-lg bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-amber-200"
                >
                  کپی متن ارسال به کاربر
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    نام کاربری ورود
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-left font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    رمز عبور جدید (خالی = بدون تغییر)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      dir="ltr"
                      value={editNewPassword}
                      onChange={(e) => setEditNewPassword(e.target.value)}
                      placeholder="رمز جدید..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-left font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setEditNewPassword(generateRandomPass(6))}
                      className="rounded-xl bg-amber-600 hover:bg-amber-700 px-2.5 text-[11px] font-bold text-white shrink-0"
                    >
                      تصادفی
                    </button>
                  </div>
                </div>
              </div>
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
                    شماره موبایل / شناسه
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

                    <div>
                      <label className="block text-xs font-semibold text-amber-800 mb-1">
                        کد معرف (طرح مشارکت — اختیاری)
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={editReferredByCode}
                        onChange={(e) =>
                          setEditReferredByCode(e.target.value.toUpperCase())
                        }
                        placeholder="مثلاً KSR-1024"
                        className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-2 text-sm text-left font-mono uppercase"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* باکس محدودیت دسترسی به اطلاعات پنل با علت */}
              <div className="rounded-2xl bg-rose-50/70 p-3.5 border border-rose-200 space-y-3">
                <div className="flex items-center gap-2">
                  <input
                    id="editRestricted"
                    type="checkbox"
                    checked={editRestricted}
                    onChange={(e) => setEditRestricted(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <label
                    htmlFor="editRestricted"
                    className="text-xs font-extrabold text-rose-950"
                  >
                    محدود کردن دسترسی به اطلاعات پنل (نمایش علت به عضو/والدین)
                  </label>
                </div>

                {editRestricted && (
                  <div className="grid grid-cols-1 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-rose-900 mb-1">
                        دسته‌بندی علت
                      </label>
                      <select
                        value={editRestrictionCategory}
                        onChange={(e) => setEditRestrictionCategory(e.target.value)}
                        className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs"
                      >
                        {RESTRICTION_CATEGORIES.map((cat) => (
                          <option key={cat.value} value={cat.value}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-rose-900 mb-1">
                        توضیح علت برای نمایش در پنل
                      </label>
                      <input
                        type="text"
                        value={editRestrictionReason}
                        onChange={(e) => setEditRestrictionReason(e.target.value)}
                        placeholder="مثلاً: مانده شهریه ترم زمستان تسویه نشده است."
                        className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  id="editActive"
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="h-4 w-4"
                />
                <label htmlFor="editActive" className="text-sm text-slate-700">
                  حساب فعال باشد (برداشتن تیک معادل خروج عضو است)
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
                className="px-5 py-2 rounded-xl bg-rose-900 hover:bg-rose-800 text-white text-sm font-bold disabled:opacity-60"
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
