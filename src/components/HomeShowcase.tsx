"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Trophy,
  Bell,
  Users,
  Calendar,
  MapPin,
  BookOpen,
  ExternalLink,
} from "lucide-react";

interface HomeShowcaseProps {
  section?: "all" | "top" | "bottom";
}

interface BannerRow {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string;
  link_url: string | null;
}

interface TopAthleteRow {
  athlete_id: string;
  full_name: string;
  avatar_url: string | null;
  total_xp: number;
}

interface CoachRow {
  id: string;
  full_name: string;
  avatar_url: string | null;
}

interface HomeNotifRow {
  id: string;
  title: string;
  message: string;
  category: string;
}

interface EventRow {
  id: string;
  title: string;
  event_date_jalali: string | null;
  location: string | null;
  description: string | null;
}

interface ResourceRow {
  id: string;
  title: string;
  summary: string | null;
  content_url: string | null;
}

export default function HomeShowcase({ section = "all" }: HomeShowcaseProps) {
  const showTop = section === "all" || section === "top";
  const showBottom = section === "all" || section === "bottom";

  const [banners, setBanners] = useState<BannerRow[]>([]);
  const [notifs, setNotifs] = useState<HomeNotifRow[]>([]);
  const [topAthletes, setTopAthletes] = useState<TopAthleteRow[]>([]);
  const [coaches, setCoaches] = useState<CoachRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [resources, setResources] = useState<ResourceRow[]>([]);

  useEffect(() => {
    async function fetchHomeData() {
      if (showTop) {
        const [bRes, nRes, topRes] = await Promise.all([
          supabase
            .from("banners")
            .select("id, title, subtitle, image_url, link_url")
            .eq("is_active", true)
            .order("sort_order")
            .order("created_at", { ascending: false }),
          supabase
            .from("notifications")
            .select("id, title, message, category")
            .eq("is_active", true)
            .in("target_scope", ["home", "all"])
            .order("created_at", { ascending: false })
            .limit(3),
          supabase.from("top_xp_athletes_view").select("*").limit(10),
        ]);

        if (bRes.data) setBanners(bRes.data as BannerRow[]);
        if (nRes.data) setNotifs(nRes.data as HomeNotifRow[]);
        if (topRes.data) setTopAthletes(topRes.data as TopAthleteRow[]);
      }

      if (showBottom) {
        const [cRes, eRes, rRes] = await Promise.all([
          supabase
            .from("profiles")
            .select("id, full_name, avatar_url")
            .eq("role", "coach")
            .eq("is_active", true)
            .order("full_name"),
          supabase
            .from("events")
            .select("id, title, event_date_jalali, location, description")
            .eq("is_active", true)
            .order("created_at", { ascending: false })
            .limit(4),
          supabase
            .from("resources")
            .select("id, title, summary, content_url")
            .eq("is_active", true)
            .order("created_at", { ascending: false })
            .limit(6),
        ]);

        if (cRes.data) setCoaches(cRes.data as CoachRow[]);
        if (eRes.data) setEvents(eRes.data as EventRow[]);
        if (rRes.data) setResources(rRes.data as ResourceRow[]);
      }
    }

    fetchHomeData();
  }, [showTop, showBottom]);

  return (
    <div dir="rtl" className="mx-auto max-w-6xl px-4 py-4 space-y-8">
      {/* ================= بخش بالا (بالای برنامه کلاس‌ها) ================= */}
      {showTop && (
        <>
          {/* ۱. اعلان‌های مهم صفحه اصلی */}
          {notifs.length > 0 && (
            <section className="space-y-2">
              {notifs.map((n) => (
                <div
                  key={n.id}
                  className="flex items-start gap-2.5 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-950 shadow-sm"
                >
                  <Bell className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-black ml-1.5">{n.title}:</span>
                    <span>{n.message}</span>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* ۲. بنرهای صفحه اصلی */}
          {banners.length > 0 && (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {banners.map((b) => {
                const card = (
                  <div className="group relative overflow-hidden rounded-2xl border border-slate-200 shadow-sm bg-slate-900">
                    <img
                      src={b.image_url}
                      alt={b.title}
                      className="h-48 w-full object-cover opacity-85 group-hover:scale-105 transition duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent p-4 flex flex-col justify-end text-white">
                      <h3 className="text-sm font-black">{b.title}</h3>
                      {b.subtitle && (
                        <p className="text-[11px] text-slate-200 mt-0.5">{b.subtitle}</p>
                      )}
                    </div>
                  </div>
                );

                return b.link_url ? (
                  <a key={b.id} href={b.link_url} target="_blank" rel="noreferrer">
                    {card}
                  </a>
                ) : (
                  <div key={b.id}>{card}</div>
                );
              })}
            </section>
          )}

          {/* ۳. اسلایدر ۱۰ بازیکن برتر XP */}
          {topAthletes.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                <Trophy className="h-5 w-5 text-amber-500" />
                ۱۰ بازیکن برتر آکادمی (برترین امتیاز XP)
              </h2>
              <div className="flex gap-3 overflow-x-auto pb-3 snap-x">
                {topAthletes.map((ath, index) => (
                  <div
                    key={ath.athlete_id}
                    className="snap-start shrink-0 w-32 rounded-2xl bg-white border border-slate-200 p-3 text-center shadow-sm flex flex-col items-center"
                  >
                    <div className="relative">
                      {ath.avatar_url ? (
                        <img
                          src={ath.avatar_url}
                          alt={ath.full_name}
                          className="h-16 w-16 rounded-full object-cover border-2 border-amber-400"
                        />
                      ) : (
                        <div className="h-16 w-16 rounded-full bg-slate-900 text-amber-300 font-black text-lg flex items-center justify-center border-2 border-amber-400">
                          {ath.full_name.charAt(0)}
                        </div>
                      )}
                      <span className="absolute -top-1 -right-1 h-6 w-6 rounded-full bg-rose-900 text-white text-[11px] font-black flex items-center justify-center shadow">
                        {index + 1}
                      </span>
                    </div>
                    <div className="mt-2 text-xs font-extrabold text-slate-900 line-clamp-1">
                      {ath.full_name}
                    </div>
                    <div className="mt-1 rounded-full bg-amber-100 text-amber-900 px-2.5 py-0.5 text-[11px] font-black">
                      {Number(ath.total_xp || 0).toLocaleString("fa-IR")} XP
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* ================= بخش پایین (زیر برنامه کلاس‌ها) ================= */}
      {showBottom && (
        <>
          {/* ۴. کادر مربیان آکادمی */}
          {coaches.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                <Users className="h-5 w-5 text-rose-800" />
                کادر فنی و مربیان آکادمی کسری
              </h2>
              <div className="flex flex-wrap gap-3">
                {coaches.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center gap-3 rounded-2xl bg-white border border-slate-200 px-4 py-2.5 shadow-sm"
                  >
                    {c.avatar_url ? (
                      <img
                        src={c.avatar_url}
                        alt={c.full_name}
                        className="h-12 w-12 rounded-full object-cover border-2 border-rose-800"
                      />
                    ) : (
                      <div className="h-12 w-12 rounded-full bg-rose-900 text-white font-black flex items-center justify-center">
                        {c.full_name.charAt(0)}
                      </div>
                    )}
                    <div>
                      <div className="text-xs font-black text-slate-900">{c.full_name}</div>
                      <div className="text-[11px] text-slate-500">مربی آکادمی بسکتبال کسری</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ۵. مسابقات و رویدادها */}
          {events.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                <Calendar className="h-5 w-5 text-emerald-700" />
                مسابقات و رویدادهای پیش‌رو
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-1.5"
                  >
                    <div className="text-sm font-black text-slate-900">{ev.title}</div>
                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
                      {ev.event_date_jalali && <span>تاریخ: {ev.event_date_jalali}</span>}
                      {ev.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-rose-800" />
                          {ev.location}
                        </span>
                      )}
                    </div>
                    {ev.description && (
                      <p className="text-xs text-slate-600 pt-1">{ev.description}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ۶. منابع و آموزش‌های بسکتبال */}
          {resources.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                <BookOpen className="h-5 w-5 text-indigo-700" />
                منابع و آموزش‌های بسکتبال
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {resources.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-black text-slate-900">{r.title}</div>
                      {r.summary && (
                        <p className="mt-1 text-[11px] text-slate-600 leading-5">
                          {r.summary}
                        </p>
                      )}
                    </div>
                    {r.content_url && (
                      <a
                        href={r.content_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-rose-800 hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        مشاهده آموزش
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
