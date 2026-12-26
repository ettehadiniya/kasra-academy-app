"use client";

import { useEffect, useRef, useState } from "react";

interface UseAutoSaveOptions<T> {
  data: T;
  storageKey: string;
  onSave: (payload: T) => Promise<void>;
  intervalMs?: number; // پیش‌فرض: ۶۰ ثانیه
  enabled?: boolean;
}

export function useAutoSave<T>({
  data,
  storageKey,
  onSave,
  intervalMs = 60_000,
  enabled = true,
}: UseAutoSaveOptions<T>) {
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const dataRef = useRef<T>(data);
  const lastSavedJsonRef = useRef<string>(JSON.stringify(data));
  const isSavingRef = useRef(false);

  useEffect(() => {
    dataRef.current = data;
    // ذخیره لحظه‌ای در مرورگر برای جلوگیری از پریدن اطلاعات هنگام رفرش تصادفی
    if (enabled && typeof window !== "undefined") {
      try {
        localStorage.setItem(storageKey, JSON.stringify(data));
      } catch {
        // ignore quota errors
      }
    }
  }, [data, storageKey, enabled]);

  useEffect(() => {
    if (!enabled) return;

    const timer = setInterval(async () => {
      const currentJson = JSON.stringify(dataRef.current);
      if (currentJson === lastSavedJsonRef.current || isSavingRef.current) {
        return;
      }

      isSavingRef.current = true;
      setStatus("saving");
      try {
        await onSave(dataRef.current);
        lastSavedJsonRef.current = currentJson;
        setLastSavedAt(
          new Date().toLocaleTimeString("fa-IR", {
            hour: "2-digit",
            minute: "2-digit",
          })
        );
        setStatus("saved");
      } catch {
        setStatus("error");
      } finally {
        isSavingRef.current = false;
      }
    }, intervalMs);

    return () => clearInterval(timer);
  }, [onSave, intervalMs, enabled]);

  return { status, lastSavedAt };
}
