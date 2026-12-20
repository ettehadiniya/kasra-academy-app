"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Bell, AlertTriangle } from "lucide-react";

interface UserNotificationsBoxProps {
  userId: string;
  role: string;
}

interface NotifRow {
  id: string;
  title: string;
  message: string;
  category: string | null;
  target_type: string | null;
  target_role: string | null;
  target_scope: string | null;
  target_class_id: string | null;
  target_user_id: string | null;
}

export default function UserNotificationsBox({
  userId,
  role,
}: UserNotificationsBoxProps) {
  const [items, setItems] = useState<NotifRow[]>([]);

  useEffect(() => {
    let active = true;

    async function load() {
      const myClassIds = new Set<string>();
      const myRelatedUserIds = new Set<string>([userId]);

      if (role === "athlete") {
        const { data } = await supabase
          .from("enrollments")
          .select("class_id")
          .eq("athlete_id", userId)
          .eq("enrollment_status", "active");
        for (const e of (data as { class_id: string }[]) || []) {
          if (e.class_id) myClassIds.add(e.class_id);
        }
      } else if (role === "parent") {
        const { data: children } = await supabase
          .from("profiles")
          .select("id")
          .eq("parent_id", userId)
          .eq("is_active", true);

        const childIds = ((children as { id: string }[]) || []).map((c) => c.id);
        for (const cid of childIds) myRelatedUserIds.add(cid);

        if (childIds.length > 0) {
          const { data: enr } = await supabase
            .from("enrollments")
            .select("class_id")
            .in("athlete_id", childIds)
            .eq("enrollment_status", "active");
          for (const e of (enr as { class_id: string }[]) || []) {
            if (e.class_id) myClassIds.add(e.class_id);
          }
        }
      } else if (role === "coach") {
        const { data: coachClasses } = await supabase
          .from("classes")
          .select("id")
          .or(`coach_id.eq.${userId},assistant_coach_id.eq.${userId}`);
        for (const c of (coachClasses as { id: string }[]) || []) {
          if (c.id) myClassIds.add(c.id);
        }
      }

      const { data: notifData } = await supabase
        .from("notifications")
        .select(
          "id, title, message, category, target_type, target_role, target_scope, target_class_id, target_user_id"
        )
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(30);

      if (!active) return;

      if (notifData) {
        const filtered = (notifData as NotifRow[]).filter((n) => {
          // ۱. اعلان خصوصی (اولویت اول برای جلوگیری از نشت)
          if (
            n.target_type === "individual" ||
            n.target_scope === "user" ||
            n.target_user_id
          ) {
            return Boolean(
              n.target_user_id && myRelatedUserIds.has(n.target_user_id)
            );
          }

          // ۲. اعلان اختصاصی یک کلاس
          if (
            n.target_type === "class" ||
            n.target_scope === "class" ||
            n.target_class_id
          ) {
            return Boolean(
              n.target_class_id && myClassIds.has(n.target_class_id)
            );
          }

          // ۳. اعلان بر اساس نقش
          if (n.target_type === "role" || n.target_role) {
            return n.target_role === role;
          }

          // ۴. اعلان عمومی داخل سامانه
          if (n.target_scope === "home") return false;
          return n.target_type === "all" || n.target_scope === "all";
        });

        setItems(filtered.slice(0, 5));
      }
    }

    if (userId) void load();
    return () => {
      active = false;
    };
  }, [userId, role]);

  if (items.length === 0) return null;

  return (
    <section className="space-y-2">
      {items.map((n) => {
        const isWarning =
          n.category === "tuition_warning" || n.category === "urgent";
        return (
          <div
            key={n.id}
            className={`flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs shadow-sm ${
              isWarning
                ? "bg-rose-50 border-rose-200 text-rose-950"
                : "bg-amber-50 border-amber-200 text-amber-950"
            }`}
          >
            {isWarning ? (
              <AlertTriangle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" />
            ) : (
              <Bell className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-black">{n.title}</div>
              <p className="mt-0.5 leading-5 opacity-90">{n.message}</p>
            </div>
          </div>
        );
      })}
    </section>
  );
}
