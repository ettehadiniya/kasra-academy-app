"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Bell, Check } from "lucide-react";

type NotifItem = {
  id: string;
  title: string;
  message: string;
  target_type: "all" | "role" | "class" | "individual";
  target_role: string | null;
  target_class_id: string | null;
  target_user_id: string | null;
  created_at: string;
};

export default function UserNotificationsBox({
  userId,
  role,
}: {
  userId: string;
  role: "admin" | "coach" | "athlete" | "parent";
}) {
  const [items, setItems] = useState<NotifItem[]>([]);
  const [readIds, setReadIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!userId || role === "admin") return;

    async function loadUserNotifications() {
      // پیدا کردن کلاس‌های مرتبط با این کاربر
      let myClassIds: string[] = [];

      if (role === "coach") {
        const { data } = await supabase
          .from("classes")
          .select("id")
          .or(`coach_id.eq.${userId},assistant_coach_id.eq.${userId}`);
        if (data) myClassIds = data.map((c: any) => c.id);
      } else if (role === "athlete") {
        const { data } = await supabase.from("enrollments").select("class_id").eq("athlete_id", userId);
        if (data) myClassIds = data.map((e: any) => e.class_id);
      } else if (role === "parent") {
        const { data: children } = await supabase.from("profiles").select("id").eq("parent_id", userId);
        const childIds = (children || []).map((c: any) => c.id);
        if (childIds.length > 0) {
          const { data: enr } = await supabase.from("enrollments").select("class_id").in("athlete_id", childIds);
          if (enr) myClassIds = enr.map((e: any) => e.class_id);
        }
      }

      const [notifRes, readsRes] = await Promise.all([
        supabase.from("notifications").select("*").eq("is_active", true).order("created_at", { ascending: false }).limit(30),
        supabase.from("notification_reads").select("notification_id").eq("user_id", userId),
      ]);

      const rMap: Record<string, boolean> = {};
      (readsRes.data || []).forEach((r: any) => (rMap[r.notification_id] = true));
      setReadIds(rMap);

      const filtered = ((notifRes.data as NotifItem[]) || []).filter((n) => {
        if (n.target_type === "all") return true;
        if (n.target_type === "role" && n.target_role === role) return true;
        if (n.target_type === "individual" && n.target_user_id === userId) return true;
        if (n.target_type === "class" && n.target_class_id && myClassIds.includes(n.target_class_id)) return true;
        return false;
      });

      setItems(filtered);
    }

    loadUserNotifications();
  }, [userId, role]);

  async function markAsRead(notifId: string) {
    setReadIds((prev) => ({ ...prev, [notifId]: true }));
    await supabase.from("notification_reads").upsert({ notification_id: notifId, user_id: userId });
  }

  const unreadItems = items.filter((n) => !readIds[n.id]);
  if (unreadItems.length === 0) return null;

  return (
    <section className="rounded-2xl bg-amber-50/90 border border-amber-200 p-4 space-y-2.5 shadow-sm">
      <div className="flex items-center gap-2 text-xs font-black text-amber-900">
        <Bell className="h-4 w-4 text-amber-600" />
        <span>اعلان‌های جدید از مدیریت آکادمی ({unreadItems.length})</span>
      </div>
      <div className="space-y-2">
        {unreadItems.map((n) => (
          <div
            key={n.id}
            className="flex items-start justify-between gap-3 rounded-xl bg-white border border-amber-200/70 p-3 text-xs"
          >
            <div>
              <div className="font-extrabold text-slate-900">{n.title}</div>
              <p className="text-slate-600 mt-1 leading-5">{n.message}</p>
            </div>
            <button
              type="button"
              onClick={() => markAsRead(n.id)}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 px-2.5 py-1.5 text-[11px] font-bold text-emerald-900 transition"
            >
              <Check className="h-3.5 w-3.5" />
              <span>خواندم</span>
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
