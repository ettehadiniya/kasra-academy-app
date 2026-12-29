"use client";

import React, { useState } from "react";
import {
  Play,
  ExternalLink,
  Handshake,
  Sparkles,
  X,
  Film,
} from "lucide-react";

export interface HomeReelItem {
  id: string;
  title: string;
  description: string | null;
  media_url: string;
  cover_url: string | null;
}

export interface HomeSponsorItem {
  id: string;
  title: string;
  subtitle: string | null;
  sponsor_name: string | null;
  badge_text: string | null;
  cta_text: string | null;
  image_url: string | null;
  link_url: string | null;
}

export interface HomePartnerItem {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  link_url: string | null;
}

interface HomeShowcaseExtrasProps {
  reels: HomeReelItem[];
  sponsors: HomeSponsorItem[];
  partners: HomePartnerItem[];
}

function getEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v");
      return v ? `https://www.youtube.com/embed/${v}` : null;
    }
    if (u.hostname === "youtu.be") {
      const id = u.pathname.replace("/", "");
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (u.hostname.includes("aparat.com")) {
      const parts = u.pathname.split("/v/");
      const hash = parts[1]?.split(/[/?#]/)[0];
      return hash
        ? `https://www.aparat.com/video/video/embed/videohash/${hash}/vt/frame`
        : null;
    }
    return null;
  } catch {
    return null;
  }
}

export default function HomeShowcaseExtras({
  reels,
  sponsors,
  partners,
}: HomeShowcaseExtrasProps) {
  const [activeReel, setActiveReel] = useState<HomeReelItem | null>(null);

  if (reels.length === 0 && sponsors.length === 0 && partners.length === 0) {
    return null;
  }

  const embedUrl = activeReel ? getEmbedUrl(activeReel.media_url) : null;
  const isDirectVideo = Boolean(
    activeReel?.media_url &&
      /\.(mp4|webm|ogg)(\?|$)/i.test(activeReel.media_url)
  );

  return (
    <div dir="rtl" className="bg-slate-50">
      {/* ۱. ویترین ویدیوهای معرفی بازیکنان و صحنه‌های جذاب */}
      {reels.length > 0 && (
        <section
          id="player-reels"
          className="mx-auto max-w-6xl px-4 py-8 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-2xl bg-slate-900 text-amber-400 flex items-center justify-center shadow-sm">
                <Film className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-slate-900">
                  معرفی بازیکنان و صحنه‌های جذاب
                </h2>
                <p className="text-xs text-slate-500">
                  منتخب هایلایت‌های تمرینی، مسابقات و معرفی استعدادهای آکادمی کسری
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {reels.map((reel) => (
              <button
                key={reel.id}
                type="button"
                onClick={() => setActiveReel(reel)}
                className="group relative aspect-video rounded-2xl overflow-hidden bg-slate-950 text-right shadow-md border border-slate-800/80 transition hover:-translate-y-0.5 hover:shadow-xl"
              >
                {reel.cover_url ? (
                  <img
                    src={reel.cover_url}
                    alt={reel.title}
                    className="h-full w-full object-cover opacity-85 group-hover:scale-105 transition duration-300"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-slate-900 via-rose-950 to-slate-950" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="h-12 w-12 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg group-hover:scale-110 transition">
                    <Play className="h-5 w-5 fill-current mr-0.5" />
                  </span>
                </div>
                <div className="absolute bottom-0 inset-x-0 p-3.5 text-white space-y-0.5">
                  <div className="text-sm font-black truncate">{reel.title}</div>
                  {reel.description && (
                    <div className="text-[11px] text-amber-200/90 line-clamp-1">
                      {reel.description}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ۲. بنرهای تبلیغاتی اسپانسرها */}
      {sponsors.length > 0 && (
        <section
          id="sponsors"
          className="mx-auto max-w-6xl px-4 py-6 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-black text-slate-700">
            <Sparkles className="h-4 w-4 text-amber-600" />
            <span>حامیان و اسپانسرهای آکادمی بسکتبال کسری</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {sponsors.map((sp) => {
              const cardContent = (
                <div className="group h-full rounded-2xl bg-white border border-slate-200 hover:border-amber-400 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col">
                  {sp.image_url && (
                    <div className="relative h-36 w-full bg-slate-100 overflow-hidden">
                      <img
                        src={sp.image_url}
                        alt={sp.title}
                        className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <span className="absolute top-2.5 right-2.5 rounded-full bg-slate-950/80 text-amber-300 px-2.5 py-0.5 text-[10px] font-black">
                        {sp.badge_text || "حامی مالی"}
                      </span>
                    </div>
                  )}
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="text-sm font-black text-slate-900 group-hover:text-rose-800 transition">
                        {sp.title}
                      </div>
                      {sp.sponsor_name && (
                        <div className="text-[11px] font-bold text-rose-800 mt-0.5">
                          {sp.sponsor_name}
                        </div>
                      )}
                      {sp.subtitle && (
                        <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                          {sp.subtitle}
                        </p>
                      )}
                    </div>
                    {sp.link_url && (
                      <div className="inline-flex items-center gap-1 text-[11px] font-black text-slate-800 group-hover:text-rose-800 pt-1">
                        <span>{sp.cta_text || "مشاهده پیشنهاد"}</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </div>
                    )}
                  </div>
                </div>
              );

              return sp.link_url ? (
                <a
                  key={sp.id}
                  href={sp.link_url}
                  target="_blank"
                  rel="sponsored nofollow noopener noreferrer"
                >
                  {cardContent}
                </a>
              ) : (
                <div key={sp.id}>{cardContent}</div>
              );
            })}
          </div>
        </section>
      )}

      {/* ۳. بخش تبادل لینک با سایت‌های همکار */}
      {partners.length > 0 && (
        <section
          id="partners"
          className="border-t border-slate-200 bg-slate-100/90 py-6 px-4"
        >
          <div className="mx-auto max-w-6xl space-y-3">
            <div className="flex items-center gap-2 text-xs font-black text-slate-700">
              <Handshake className="h-4 w-4 text-rose-800" />
              <span>سایت‌ها و مجموعه‌های همکار</span>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {partners.map((p) => (
                <a
                  key={p.id}
                  href={p.link_url || "#"}
                  target={p.link_url ? "_blank" : undefined}
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 hover:border-rose-300 px-3.5 py-2 text-xs font-bold text-slate-800 shadow-sm transition"
                >
                  {p.image_url && (
                    <img
                      src={p.image_url}
                      alt={p.title}
                      className="h-5 w-5 rounded object-contain shrink-0"
                    />
                  )}
                  <span>{p.title}</span>
                  {p.subtitle && (
                    <span className="text-[10px] font-normal text-slate-400">
                      ({p.subtitle})
                    </span>
                  )}
                  {p.link_url && (
                    <ExternalLink className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  )}
                </a>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* مودال پخش ویدیو */}
      {activeReel && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActiveReel(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl bg-slate-900 text-white overflow-hidden border border-white/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <div className="font-black text-sm truncate">
                {activeReel.title}
              </div>
              <button
                type="button"
                onClick={() => setActiveReel(null)}
                className="rounded-lg bg-white/10 hover:bg-white/20 p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-video bg-black">
              {embedUrl ? (
                <iframe
                  src={embedUrl}
                  title={activeReel.title}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : isDirectVideo ? (
                <video
                  src={activeReel.media_url}
                  poster={activeReel.cover_url || undefined}
                  controls
                  autoPlay
                  className="h-full w-full"
                />
              ) : (
                <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <p className="text-xs text-slate-300">
                    {activeReel.description ||
                      "برای مشاهده ویدیو در منبع اصلی کلیک کنید."}
                  </p>
                  <a
                    href={activeReel.media_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl bg-amber-400 text-slate-950 px-4 py-2 text-xs font-black"
                  >
                    مشاهده ویدیو
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
