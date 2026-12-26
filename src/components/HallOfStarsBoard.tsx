"use client";

import React, { useEffect, useState } from "react";
import {
  Trophy,
  Crown,
  Sparkles,
  Users,
  X,
  Loader2,
  Medal,
  Star,
} from "lucide-react";
import { resolveMediaUrl } from "@/lib/media";

interface StarAthlete {
  athlete_id: string;
  full_name: string;
  avatar_url: string | null;
  class_id: string;
  class_code: string;
  class_title: string;
  total_xp: number;
}

interface ClassTop3Group {
  class_id: string;
  class_code: string;
  class_title: string;
  top3: StarAthlete[];
}

function PlayerAvatar({
  name,
  avatarUrl,
  size = "md",
}: {
  name: string;
  avatarUrl?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const [failed, setFailed] = useState(false);
  const src = resolveMediaUrl(avatarUrl);

  const dims =
    size === "lg"
      ? "h-24 w-24 text-2xl"
      : size === "md"
      ? "h-16 w-16 text-lg"
      : "h-10 w-10 text-xs";

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setFailed(true)}
        className={`${dims} rounded-full object-cover object-top border-2 border-amber-300/80 shadow-md shrink-0 bg-slate-900`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-full bg-gradient-to-br from-slate-800 to-slate-950 text-amber-300 font-black flex items-center justify-center border-2 border-amber-300/60 shadow-md shrink-0`}
    >
      {name.trim().charAt(0) || "ک"}
    </div>
  );
}

function CollectibleCard({
  player,
  rank,
  onSelect,
}: {
  player: StarAthlete;
  rank: 1 | 2 | 3;
  onSelect: (p: StarAthlete, r: number) => void;
}) {
  const theme =
    rank === 1
      ? {
          wrap: "from-amber-400 via-yellow-500 to-amber-700 p-[2px] md:-translate-y-4 shadow-[0_12px_35px_-8px_rgba(245,158,11,0.55)]",
          inner: "from-slate-950 via-[#2a1215] to-slate-950",
          badge: "bg-amber-400 text-slate-950",
          xp: "text-amber-300",
          label: "MVP • رتبه ۱",
        }
      : rank === 2
      ? {
          wrap: "from-slate-200 via-slate-400 to-slate-600 p-[2px] shadow-[0_10px_25px_-8px_rgba(148,163,184,0.4)]",
          inner: "from-slate-950 via-slate-900 to-slate-950",
          badge: "bg-slate-200 text-slate-950",
          xp: "text-slate-200",
          label: "ALL-STAR • رتبه ۲",
        }
      : {
          wrap: "from-amber-600 via-orange-700 to-amber-900 p-[2px] shadow-[0_10px_25px_-8px_rgba(180,83,9,0.4)]",
          inner: "from-slate-950 via-[#24140e] to-slate-950",
          badge: "bg-amber-700 text-white",
          xp: "text-amber-400",
          label: "ALL-STAR • رتبه ۳",
        };

  return (
    <button
      type="button"
      onClick={() => onSelect(player, rank)}
      className={`group relative w-full rounded-3xl bg-gradient-to-b ${theme.wrap} transition-all duration-300 hover:-translate-y-2 hover:scale-[1.02] text-center focus:outline-none`}
    >
      <div
        className={`relative h-full w-full rounded-[22px] bg-gradient-to-b ${theme.inner} px-4 py-5 flex flex-col items-center justify-between overflow-hidden`}
      >
        {/* افکت درخشش هولوگرافیک */}
        <div className="pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full bg-amber-400/10 blur-2xl group-hover:bg-amber-400/20 transition" />

        <div className="flex items-center justify-between w-full mb-3">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-black tracking-wide ${theme.badge}`}
          >
            {theme.label}
          </span>
          {rank === 1 ? (
            <Crown className="h-5 w-5 text-amber-400 drop-shadow" />
          ) : (
            <Star className="h-4 w-4 text-amber-300/80" />
          )}
        </div>

        <div className="my-2">
          <PlayerAvatar
            name={player.full_name}
            avatarUrl={player.avatar_url}
            size={rank === 1 ? "lg" : "md"}
          />
        </div>

        <div className="mt-2 space-y-1 w-full">
          <h4 className="text-sm sm:text-base font-black text-white truncate">
            {player.full_name}
          </h4>
          <p className="text-[11px] font-bold text-slate-400 truncate">
            {player.class_title} (کد {player.class_code})
          </p>
        </div>

        <div className="mt-4 w-full rounded-2xl bg-white/5 border border-white/10 py-2 px-3 flex items-center justify-center gap-1.5">
          <Sparkles className={`h-4 w-4 ${theme.xp}`} />
          <span className={`text-sm sm:text-base font-black ${theme.xp}`}>
            {player.total_xp.toLocaleString("fa-IR")}
          </span>
          <span className="text-[10px] font-bold text-slate-400">XP</span>
        </div>
      </div>
    </button>
  );
}

export default function HallOfStarsBoard() {
  const [overallTop12, setOverallTop12] = useState<StarAthlete[]>([]);
  const [top3ByClass, setTop3ByClass] = useState<ClassTop3Group[]>([]);
  const [activeView, setActiveView] = useState<"overall" | "classes">("overall");
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [modalPlayer, setModalPlayer] = useState<{
    player: StarAthlete;
    rank: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/hall-of-stars", { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || "خطا در دریافت اطلاعات تالار ستارگان.");
        }
        if (!cancelled) {
          const top12 = Array.isArray(data.overallTop12) ? data.overallTop12 : [];
          const byClass = Array.isArray(data.top3ByClass) ? data.top3ByClass : [];
          setOverallTop12(top12);
          setTop3ByClass(byClass);
          if (byClass.length > 0) {
            setSelectedClassId(byClass[0].class_id);
          }
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "خطای غیرمنتظره.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="rounded-3xl bg-slate-950 border border-slate-800 py-14 flex items-center justify-center gap-2 text-xs font-bold text-amber-300">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>در حال بارگذاری تالار ستارگان NBA کسری...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-rose-950/80 border border-rose-800 p-4 text-xs font-bold text-rose-200 text-center">
        {error}
      </div>
    );
  }

  const top3Overall = overallTop12.slice(0, 3);
  const restOverall = overallTop12.slice(3, 12);
  const activeClassGroup =
    top3ByClass.find((c) => c.class_id === selectedClassId) || top3ByClass[0];

  return (
    <section
      dir="rtl"
      className="relative rounded-3xl bg-gradient-to-b from-slate-950 via-[#151822] to-slate-950 border border-slate-800/90 p-4 sm:p-6 shadow-2xl overflow-hidden space-y-6"
    >
      {/* نورپردازی پس‌زمینه */}
      <div className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-44 w-96 rounded-full bg-rose-700/20 blur-3xl" />

      {/* هدر و سوئیچ بین کل آکادمی و تفکیک کلاس‌ها */}
      <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-amber-400 to-rose-700 flex items-center justify-center shadow-lg">
            <Trophy className="h-5 w-5 text-slate-950" />
          </div>
          <div>
            <h2 className="text-base sm:text-xl font-black text-white">
              تالار ستارگان آکادمی کسری
            </h2>
            <p className="text-[11px] font-bold text-amber-300/90">
              رده‌بندی امتیازات XP • لیگ All-Star
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-2xl bg-white/5 p-1 border border-white/10">
          <button
            type="button"
            onClick={() => setActiveView("overall")}
            className={`rounded-xl px-3.5 py-2 text-xs font-black transition ${
              activeView === "overall"
                ? "bg-gradient-to-l from-rose-700 to-amber-500 text-white shadow"
                : "text-slate-300 hover:text-white"
            }`}
          >
            ۱۲ ستاره کل آکادمی
          </button>
          <button
            type="button"
            onClick={() => setActiveView("classes")}
            className={`rounded-xl px-3.5 py-2 text-xs font-black transition ${
              activeView === "classes"
                ? "bg-gradient-to-l from-rose-700 to-amber-500 text-white shadow"
                : "text-slate-300 hover:text-white"
            }`}
          >
            ۳ نفر برتر هر کلاس
          </button>
        </div>
      </div>

      {/* نمای ۱: ۱۲ نفر برتر کل آکادمی */}
      {activeView === "overall" ? (
        <div className="space-y-6">
          {top3Overall.length === 0 ? (
            <div className="py-8 text-center text-xs font-bold text-slate-400">
              هنوز امتیازی در تالار ستارگان ثبت نشده است.
            </div>
          ) : (
            <>
              {/* سکوی سه‌پله (در دسکتاپ: رتبه ۲ راست، رتبه ۱ وسط، رتبه ۳ چپ) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end pt-2 md:pt-5">
                {top3Overall[1] && (
                  <div className="order-2 md:order-1">
                    <CollectibleCard
                      player={top3Overall[1]}
                      rank={2}
                      onSelect={(p, r) => setModalPlayer({ player: p, rank: r })}
                    />
                  </div>
                )}
                {top3Overall[0] && (
                  <div className="order-1 md:order-2">
                    <CollectibleCard
                      player={top3Overall[0]}
                      rank={1}
                      onSelect={(p, r) => setModalPlayer({ player: p, rank: r })}
                    />
                  </div>
                )}
                {top3Overall[2] && (
                  <div className="order-3 md:order-3">
                    <CollectibleCard
                      player={top3Overall[2]}
                      rank={3}
                      onSelect={(p, r) => setModalPlayer({ player: p, rank: r })}
                    />
                  </div>
                )}
              </div>

              {/* نردبان رتبه‌های ۴ تا ۱۲ */}
              {restOverall.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-black text-slate-300 px-1">
                    <Medal className="h-4 w-4 text-amber-400" />
                    <span>نردبان ستارگان (رتبه‌های ۴ تا ۱۲)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {restOverall.map((player, idx) => {
                      const rank = idx + 4;
                      return (
                        <button
                          key={player.athlete_id}
                          type="button"
                          onClick={() => setModalPlayer({ player, rank })}
                          className="flex items-center justify-between gap-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-2.5 text-right transition"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="h-7 w-7 rounded-xl bg-slate-800 text-amber-300 text-xs font-black flex items-center justify-center shrink-0">
                              {rank.toLocaleString("fa-IR")}
                            </span>
                            <PlayerAvatar
                              name={player.full_name}
                              avatarUrl={player.avatar_url}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-black text-white truncate">
                                {player.full_name}
                              </div>
                              <div className="text-[10px] font-bold text-slate-400 truncate">
                                کد {player.class_code} • {player.class_title}
                              </div>
                            </div>
                          </div>
                          <span className="rounded-lg bg-amber-400/15 text-amber-300 px-2 py-1 text-[11px] font-black shrink-0">
                            {player.total_xp.toLocaleString("fa-IR")} XP
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* نمای ۲: ۳ نفر برتر هر کلاس به تفکیک */
        <div className="space-y-5">
          {top3ByClass.length === 0 ? (
            <div className="py-8 text-center text-xs font-bold text-slate-400">
              کلاس فعالی یافت نشد.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {top3ByClass.map((cls) => {
                  const isActive = activeClassGroup?.class_id === cls.class_id;
                  return (
                    <button
                      key={cls.class_id}
                      type="button"
                      onClick={() => setSelectedClassId(cls.class_id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black border transition ${
                        isActive
                          ? "bg-amber-400 text-slate-950 border-amber-400 shadow"
                          : "bg-white/5 text-slate-300 border-white/10 hover:bg-white/10"
                      }`}
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>
                        {cls.class_title} (کد {cls.class_code})
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeClassGroup && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end pt-2 md:pt-4">
                  {activeClassGroup.top3[1] && (
                    <div className="order-2 md:order-1">
                      <CollectibleCard
                        player={activeClassGroup.top3[1]}
                        rank={2}
                        onSelect={(p, r) => setModalPlayer({ player: p, rank: r })}
                      />
                    </div>
                  )}
                  {activeClassGroup.top3[0] && (
                    <div className="order-1 md:order-2">
                      <CollectibleCard
                        player={activeClassGroup.top3[0]}
                        rank={1}
                        onSelect={(p, r) => setModalPlayer({ player: p, rank: r })}
                      />
                    </div>
                  )}
                  {activeClassGroup.top3[2] && (
                    <div className="order-3 md:order-3">
                      <CollectibleCard
                        player={activeClassGroup.top3[2]}
                        rank={3}
                        onSelect={(p, r) => setModalPlayer({ player: p, rank: r })}
                      />
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* مودال نمایش تمام‌صفحه کارت کلکسیونی بازیکن */}
      {modalPlayer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setModalPlayer(null)}
        >
          <div
            className="relative w-full max-w-xs rounded-3xl bg-gradient-to-b from-amber-400 via-rose-700 to-slate-900 p-[2px] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rounded-[22px] bg-slate-950 p-6 text-center space-y-4">
              <button
                type="button"
                onClick={() => setModalPlayer(null)}
                className="absolute left-4 top-4 rounded-full bg-white/10 hover:bg-white/20 p-1.5 text-white transition"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-400/40 px-3 py-1 text-xs font-black text-amber-300">
                <Crown className="h-3.5 w-3.5" />
                <span>رتبه {modalPlayer.rank.toLocaleString("fa-IR")} تالار ستارگان</span>
              </div>

              <div className="flex justify-center">
                <PlayerAvatar
                  name={modalPlayer.player.full_name}
                  avatarUrl={modalPlayer.player.avatar_url}
                  size="lg"
                />
              </div>

              <div>
                <h3 className="text-lg font-black text-white">
                  {modalPlayer.player.full_name}
                </h3>
                <p className="text-xs font-bold text-slate-400 mt-1">
                  {modalPlayer.player.class_title} • کد{" "}
                  {modalPlayer.player.class_code}
                </p>
              </div>

              <div className="rounded-2xl bg-gradient-to-l from-rose-900/60 to-amber-500/20 border border-amber-400/30 py-3 px-4 flex items-center justify-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-300" />
                <span className="text-xl font-black text-amber-300">
                  {modalPlayer.player.total_xp.toLocaleString("fa-IR")} XP
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
