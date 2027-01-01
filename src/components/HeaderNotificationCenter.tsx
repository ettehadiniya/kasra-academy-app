"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellRing, Volume2, VolumeX, X } from "lucide-react";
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

const SOUND_STORAGE_KEY = "kasra_notif_sound_enabled";

function playAlertChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [784, 1046.5]; // G5 -> C6 (زنگ کوتاه و واضح)
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.26);
    });

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // اگر مرورگر پخش خودکار را مسدود کرده باشد خطا ندهد
  }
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
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [freshPulse, setFreshPulse] = useState(false);

  const prevUnreadRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(true);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SOUND_STORAGE_KEY);
      if (saved === "off") {
        setSoundEnabled(false);
        soundEnabledRef.current = false;
      }
    } catch {
      // نادیده گرفتن خطای حافظه
    }
  }, []);

  function toggleSound() {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundEnabledRef.current = next;
      try {
        localStorage.setItem(SOUND_STORAGE_KEY, next ? "on" : "off");
      } catch {
        // نادیده گرفتن خطای حافظه
      }
      if (next) playAlertChime();
      return next;
    });
  }

  const checkPushPermission = useCallback(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNeedsPushAlert(false);
      onPushStatusChange?.(false);
      return;
    }
    const shouldAlert = Notification.permission !== "granted";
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

      if (error || typeof count !== "number") return;

      if (prevUnreadRef.current !== null && count > prevUnreadRef.current) {
        setFreshPulse(true);
        if (soundEnabledRef.current) {
          playAlertChime();
        }
        setTimeout(() => setFreshPulse(false), 4500);
      }
      prevUnreadRef.current = count;
      setUnreadCount(count);
    } catch {
      // خطای شبکه باعث از کار افتادن هدر نشود
    }
  }, [userId, isDemo]);

  useEffect(() => {
    if (!userId || isDemo) return;

    checkPushPermission();
    void loadUnreadCount();

    const channel = supabase
      .channel(`kasra-header-notif-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void loadUnreadCount();
        }
      )
      .subscribe();

    const intervalId = window.setInterval(() => {
      void loadUnreadCount();
    }, 20000);

    const onFocus = () => {
      checkPushPermission();
      void loadUnreadCount();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(intervalId);
      void supabase.removeChannel(channel);
    };
  }, [userId, isDemo, checkPushPermission, loadUnreadCount]);

  if (isDemo) return null;

  const hasBlinkAlert = unreadCount > 0 || needsPushAlert || freshPulse;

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
          freshPulse
            ? "bg-rose-600/30 text-amber-200 border-amber-300 ring-4 ring-amber-400/50"
            : hasBlinkAlert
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
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleSound}
                title={soundEnabled ? "قطع صدای اعلان" : "فعال کردن صدای اعلان"}
                className="rounded-xl bg-slate-500/15 hover:bg-slate-500/25 p-1.5 transition"
              >
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4 text-emerald-500" />
                ) : (
                  <VolumeX className="h-4 w-4 text-slate-400" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-xl bg-slate-500/15 hover:bg-slate-500/25 p-1.5 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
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
