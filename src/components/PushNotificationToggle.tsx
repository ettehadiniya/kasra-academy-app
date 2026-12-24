"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  BellRing,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Smartphone,
} from "lucide-react";

type PushStatus =
  | "loading"
  | "unsupported"
  | "ios-install"
  | "denied"
  | "prompt"
  | "subscribed";

interface PushNotificationToggleProps {
  profileId: string;
  className?: string;
}

function urlBase64ToArrayBuffer(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return buffer;
}

async function syncSubscription(
  profileId: string,
  subscription: PushSubscription
): Promise<void> {
  const json = subscription.toJSON();
  const endpoint = subscription.endpoint;
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;

  if (!endpoint || !p256dh || !auth) {
    throw new Error("اطلاعات اشتراک مرورگر کامل دریافت نشد.");
  }

  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      profileId,
      subscription: {
        endpoint,
        keys: { p256dh, auth },
      },
    }),
  });

  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(data?.error || "ذخیره اشتراک اعلان در سرور انجام نشد.");
  }
}

export default function PushNotificationToggle({
  profileId,
  className = "",
}: PushNotificationToggleProps) {
  const [status, setStatus] = useState<PushStatus>("loading");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    text: string;
    type: "ok" | "err";
  } | null>(null);

  const vapidPublicKey = (
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || ""
  ).trim();

  const checkStatus = useCallback(async () => {
    if (typeof window === "undefined" || !profileId) {
      setStatus("unsupported");
      return;
    }

    const isIos = /iPad|iPhone|iPod/.test(window.navigator.userAgent);
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean(
        (window.navigator as Navigator & { standalone?: boolean }).standalone
      );

    if (isIos && !isStandalone) {
      setStatus("ios-install");
      return;
    }

    if (
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      setStatus("unsupported");
      return;
    }

    if (Notification.permission === "denied") {
      setStatus("denied");
      return;
    }

    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        setStatus("subscribed");
        try {
          await syncSubscription(profileId, existing);
        } catch {
          // همگام‌سازی پس‌زمینه در صورت خطا مانع نمایش وضعیت فعلی نمی‌شود
        }
      } else {
        setStatus("prompt");
      }
    } catch {
      setStatus("prompt");
    }
  }, [profileId]);

  useEffect(() => {
    void checkStatus();
  }, [checkStatus]);

  async function handleEnable() {
    if (!profileId) return;
    setFeedback(null);

    if (!vapidPublicKey) {
      setFeedback({
        text: "کلید عمومی اعلان (NEXT_PUBLIC_VAPID_PUBLIC_KEY) در تنظیمات Vercel تعریف نشده است.",
        type: "err",
      });
      return;
    }

    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        setStatus("denied");
        setFeedback({
          text: "اجازه اعلان در مرورگر مسدود شده است؛ از تنظیمات سایت در مرورگر آن را مجاز کنید.",
          type: "err",
        });
        return;
      }
      if (permission !== "granted") {
        setFeedback({
          text: "برای دریافت پیام‌ها لازم است دسترسی اعلان را تأیید کنید.",
          type: "err",
        });
        return;
      }

      await navigator.serviceWorker.register("/sw.js");
      const readyReg = await navigator.serviceWorker.ready;
      const existing = await readyReg.pushManager.getSubscription();
      const subscription =
        existing ||
        (await readyReg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToArrayBuffer(vapidPublicKey),
        }));

      await syncSubscription(profileId, subscription);
      setStatus("subscribed");
      setFeedback({
        text: "اعلان‌های گوشی برای این دستگاه فعال شد.",
        type: "ok",
      });
    } catch (err) {
      setFeedback({
        text:
          err instanceof Error
            ? err.message
            : "خطا در فعال‌سازی اعلان گوشی.",
        type: "err",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable() {
    if (!profileId) return;
    setFeedback(null);
    setBusy(true);

    try {
      const readyReg = await navigator.serviceWorker.ready;
      const existing = await readyReg.pushManager.getSubscription();

      if (existing) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            profileId,
            endpoint: existing.endpoint,
          }),
        });
        await existing.unsubscribe();
      }

      setStatus("prompt");
      setFeedback({
        text: "اعلان گوشی برای این دستگاه غیرفعال شد.",
        type: "ok",
      });
    } catch (err) {
      setFeedback({
        text:
          err instanceof Error ? err.message : "خطا در غیرفعال‌سازی اعلان.",
        type: "err",
      });
    } finally {
      setBusy(false);
    }
  }

  if (status === "loading" || status === "unsupported") {
    return null;
  }

  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          {status === "subscribed" ? (
            <BellRing className="h-4 w-4 text-emerald-600 shrink-0" />
          ) : status === "ios-install" ? (
            <Smartphone className="h-4 w-4 text-amber-600 shrink-0" />
          ) : (
            <Bell className="h-4 w-4 text-rose-800 shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-xs font-black text-slate-900">
              اعلان‌های گوشی (نوتیفیکیشن)
            </div>
            <div className="text-[11px] text-slate-500">
              {status === "subscribed" &&
                "اعلان پیام‌ها، تمرین‌ها و اطلاعیه‌ها روی این گوشی فعال است."}
              {status === "prompt" &&
                "برای دریافت فوری اطلاعیه‌های کلاس و تایید رسیدها، فعال کنید."}
              {status === "denied" &&
                "دسترسی اعلان مسدود است؛ از تنظیمات مرورگر آن را باز کنید."}
              {status === "ios-install" &&
                "در آیفون ابتدا سایت را با گزینه Share و سپس Add to Home Screen نصب کنید و از آیکون صفحه اصلی وارد شوید."}
            </div>
          </div>
        </div>

        {status === "prompt" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEnable()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-3.5 py-2 text-xs font-bold transition disabled:opacity-50 shrink-0"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Bell className="h-3.5 w-3.5" />
            )}
            <span>فعال‌سازی اعلان</span>
          </button>
        )}

        {status === "subscribed" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDisable()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 text-xs font-bold transition disabled:opacity-50 shrink-0"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BellOff className="h-3.5 w-3.5" />
            )}
            <span>لغو اعلان</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[11px] font-bold ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
}
