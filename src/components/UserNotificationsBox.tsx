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
  category: string;
  target_scope: string;
  target_class_id: string | null;
  target_user_id: string | null;
}

export default function UserNotificationsBox({
  userId,
}: UserNotificationsBoxProps) {
  const [items, setItems] = useState<NotifRow[]>([]);

  useEffect(() => {
    async function load() {
      const [enrRes, notifRes] = await Promise.all([
        supabase.from("enrollments").select("class_id").eq("athlete_id", userId),
        supabase
          .from("notifications")
          .select("id, title, message, category, target_scope, target_class_id, target_user_id")
          .eq("is_active", true)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      const myClassIds = new Set(
        (enrRes.data as { class_id: string }[] | null)?.map((e) => e.class_id) || []
      );

      if (notifRes.data) {
        const filtered = (notifRes.data as NotifRow[]).filter((n) => {
          if (n.target_scope === "all") return true;
          if (n.target_scope === "user" && n.target_user_id === userId) return true;
          if (n.target_scope === "class" && n.target_class_id && myClassIds.has(n.target_class_id)) {
            return true;
          }
          return false;
        });
        setItems(filtered.slice(0, 5));
      }
    }
    if (userId) load();
  }, [userId]);

  if (items.length === 0) return null;

  return (
    <section className="space-y-2">
      {items.map((n) => {
        const isWarning = n.category === "tuition_warning" || n.category === "urgent";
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
