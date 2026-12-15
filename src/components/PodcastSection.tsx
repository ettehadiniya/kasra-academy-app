"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Headphones, Clock, ExternalLink } from "lucide-react";

type PodcastItem = {
  id: string;
  title: string;
  category: string;
  description: string | null;
  audio_url: string;
  duration_label: string | null;
};

function isDirectAudio(url: string) {
  return /\.(mp3|m4a|wav|ogg)(\?|$)/i.test(url) || url.includes("/storage/v1/object/public/podcasts/");
}

export default function PodcastSection() {
  const [podcasts, setPodcasts] = useState<PodcastItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from("educational_podcasts")
        .select("id, title, category, description, audio_url, duration_label")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(6);

      if (data) setPodcasts(data as PodcastItem[]);
      setLoading(false);
    }
    load();
  }, []);

  if (loading || podcasts.length === 0) return null;

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-900">
            <Headphones className="h-3.5 w-3.5" />
            منابع و آموزش‌های صوتی
          </span>
          <h2 className="mt-2 text-xl sm:text-2xl font-black text-slate-900">
            پادکست‌های آموزشی آکادمی کسری
          </h2>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {podcasts.map((p) => (
          <div
            key={p.id}
            className="flex flex-col justify-between rounded-2xl bg-white p-4 shadow-sm border border-slate-200 hover:border-rose-300 transition space-y-3"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-lg bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                  {p.category}
                </span>
                {p.duration_label && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="h-3 w-3" />
                    {p.duration_label}
                  </span>
                )}
              </div>
              <h3 className="text-sm font-black text-slate-900">{p.title}</h3>
              {p.description && (
                <p className="text-xs leading-5 text-slate-600">{p.description}</p>
              )}
            </div>

            {isDirectAudio(p.audio_url) ? (
              <audio controls preload="none" className="w-full h-10 mt-2">
                <source src={p.audio_url} />
                مرورگر شما از پخش صوت پشتیبانی نمی‌کند.
              </audio>
            ) : (
              <a
                href={p.audio_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 py-2.5 text-xs font-bold text-white transition"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>شنیدن پادکست</span>
              </a>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
