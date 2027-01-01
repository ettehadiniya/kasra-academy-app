"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, BellRing, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import PushNotificationToggle from "@/components/PushNotificationToggle";
import UserNotificationsBox from "@/components/UserNotificationsBox";

interface HeaderNotificationCenterProps {
  userId: string;
  role: string;
  isDemo?: boolean;
  darkMode?: boolean;
  onPushStatusChange?: (needsPushAlert: boolean) => void;
}

export default function HeaderNotificationCenter({
  userId,
  role,
  isDemo = false,
  darkMode = false,
  onPushStatusChange,
}: HeaderNotificationCenterProps) {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [needsPushAlert, setNeedsPushAlert] = useState(false);

  const checkPushPermission = useCallback(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNeedsPushAlert(false);
      onPushStatusChange?.(false);
      return;
    }
    const perm = Notification.permission;
    const shouldAlert = perm !== "granted";
    setNeedsPushAlert(shouldAlert);
    onPushStatusChange?.(shouldAlert);
  }, [onPushStatusChange]);

  const loadUnreadCount = useCallback(async () => {
    if (!userId || isDemo) return;
    try {
      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("is_read", false);

      if (!error && typeof count === "number") {
        setUnreadCount(count);
      }
    } catch {
      // خطای شبکه باعث از کار افتادن هدر نشود
    }
  }, [userId, isDemo]);

  useEffect(() => {
    checkPushPermission();
    void loadUnreadCount();

    const onFocus = () => {
      checkPushPermission();
      void loadUnreadCount();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [checkPushPermission, loadUnreadCount]);

  if (isDemo) return null;

  const hasBlinkAlert = unreadCount > 0 || needsPushAlert;

  return (
    <div className="relative" dir="rtl">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          checkPushPermission();
          void loadUnreadCount();
        }}
        aria-label="اعلان‌ها"
        className={`relative flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black border transition ${
          hasBlinkAlert
            ? "bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border-amber-300/70 ring-2 ring-amber-400/30"
            : "bg-white/15 hover:bg-white/25 text-white border-white/15"
        }`}
      >
        <span className="relative flex items-center justify-center">
          {hasBlinkAlert ? (
            <BellRing className="h-4 w-4 text-amber-300 animate-bounce" />
          ) : (
            <Bell className="h-4 w-4" />
          )}
          {hasBlinkAlert && (
            <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-90" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500" />
            </span>
          )}
        </span>
        <span className="hidden sm:inline">اعلان‌ها</span>
        {unreadCount > 0 && (
          <span className="rounded-full bg-rose-600 text-white px-1.5 py-0.5 text-[10px] font-black leading-none">
            {unreadCount.toLocaleString("fa-IR")}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`fixed inset-x-3 top-20 z-50 mx-auto max-w-md rounded-3xl shadow-2xl border p-4 space-y-3 ${
            darkMode
              ? "bg-slate-900 text-slate-100 border-slate-700"
              : "bg-white text-slate-900 border-slate-200"
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-200/20 pb-2.5">
            <div className="flex items-center gap-2 text-sm font-black">
              <BellRing className="h-4 w-4 text-amber-400" />
              <span>مرکز اعلان‌ها و تنظیمات گوشی</span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-xl bg-slate-500/15 hover:bg-slate-500/25 p-1.5 transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {needsPushAlert && (
            <div className="rounded-2xl bg-amber-500/15 border border-amber-300/60 p-3 text-xs font-bold flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-90" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500" />
              </span>
              <span>
                برای دریافت آلارم تمرین و گزارش‌ها، اعلان گوشی خود را فعال کنید.
              </span>
            </div>
          )}

          <div onClick={() => setTimeout(checkPushPermission, 800)}>
            <PushNotificationToggle profileId={userId} />
          </div>

          <div className="max-h-[55vh] overflow-y-auto">
            <UserNotificationsBox userId={userId} role={role} />
          </div>
        </div>
      )}
    </div>
  );
}
