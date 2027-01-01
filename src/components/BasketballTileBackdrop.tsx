"use client";

import React from "react";

export type BasketballBackdropVariant = "court" | "ball" | "hoop" | "arc";

interface BasketballTileBackdropProps {
  variant?: BasketballBackdropVariant;
}

export default function BasketballTileBackdrop({
  variant = "court",
}: BasketballTileBackdropProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* سایه ملایم پایین کلید برای تضمین خوانایی متن */}
      <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/60 via-slate-950/20 to-transparent" />
      <div className="absolute -bottom-12 -left-12 h-36 w-36 rounded-full bg-amber-300/10 blur-2xl" />

      {variant === "ball" && (
        <svg
          viewBox="0 0 160 160"
          className="absolute -bottom-10 -left-10 h-36 w-36 text-white/[0.08] transition-transform duration-300 group-hover:scale-105 group-hover:rotate-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <circle cx="80" cy="80" r="68" />
          <line x1="12" y1="80" x2="148" y2="80" />
          <line x1="80" y1="12" x2="80" y2="148" />
          <path d="M32 28 C58 58, 58 102, 32 132" />
          <path d="M128 28 C102 58, 102 102, 128 132" />
        </svg>
      )}

      {variant === "hoop" && (
        <svg
          viewBox="0 0 180 140"
          className="absolute -bottom-8 -left-8 h-32 w-40 text-white/[0.08] transition-transform duration-300 group-hover:scale-105"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <rect x="92" y="16" width="66" height="46" rx="4" />
          <rect x="112" y="34" width="26" height="18" rx="2" />
          <line x1="42" y1="62" x2="124" y2="62" strokeWidth="2.2" />
          <path d="M48 62 L58 106 L88 106 L98 62" strokeDasharray="4 4" />
        </svg>
      )}

      {variant === "arc" && (
        <svg
          viewBox="0 0 200 160"
          className="absolute -bottom-12 -left-10 h-32 w-44 text-white/[0.08] transition-transform duration-300 group-hover:scale-105"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="M16 155 A84 84 0 0 1 184 155" />
          <rect x="62" y="96" width="76" height="60" />
          <circle cx="100" cy="96" r="24" strokeDasharray="5 5" />
        </svg>
      )}

      {variant === "court" && (
        <svg
          viewBox="0 0 200 160"
          className="absolute -bottom-12 -left-10 h-32 w-44 text-white/[0.06] transition-transform duration-300 group-hover:scale-105"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
        >
          <rect x="12" y="18" width="176" height="128" rx="10" />
          <line x1="100" y1="18" x2="100" y2="146" />
          <circle cx="100" cy="82" r="26" />
          <path d="M12 46 H48 V118 H12" />
          <path d="M188 46 H152 V118 H188" />
        </svg>
      )}
    </div>
  );
}
