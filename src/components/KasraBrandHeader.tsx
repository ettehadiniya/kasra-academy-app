"use client";

import React, { useState } from "react";
import Link from "next/link";

interface KasraBrandHeaderProps {
  title: string;
  subtitle?: string;
  badge?: string;
  backHref?: string;
  backLabel?: string;
  rightSlot?: React.ReactNode;
}

export function KasraLogoMark({ size = 44 }: { size?: number }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!imgFailed) {
    return (
      <img
        src="/logo.png"
        alt="لوگوی آکادمی بسکتبال کسری"
        width={size}
        height={size}
        onError={() => setImgFailed(true)}
        className="rounded-2xl object-cover bg-white p-1 shadow-md border border-amber-300/60 shrink-0"
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className="rounded-2xl bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 p-0.5 shadow-md shrink-0"
    >
      <div className="w-full h-full rounded-[14px] bg-slate-950 flex flex-col items-center justify-center relative overflow-hidden border border-white/15">
        <svg
          viewBox="0 0 64 64"
          className="w-7 h-7 text-amber-300"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
        >
          <circle cx="32" cy="32" r="24" />
          <path d="M8 32h48" />
          <path d="M32 8v48" />
          <path d="M15 14c7 6 10 12 10 18s-3 12-10 18" />
          <path d="M49 14c-7 6-10 12-10 18s3 12 10 18" />
        </svg>
        <span className="text-[9px] font-black tracking-tight text-amber-200 leading-none mt-0.5">
          کسری ۱۳۹۳
        </span>
      </div>
    </div>
  );
}

export default function KasraBrandHeader({
  title,
  subtitle,
  badge,
  backHref,
  backLabel = "بازگشت",
  rightSlot,
}: KasraBrandHeaderProps) {
  return (
    <header className="relative overflow-hidden bg-gradient-to-l from-rose-950 via-slate-900 to-slate-950 text-white shadow-lg border-b border-amber-400/25">
      <div className="pointer-events-none absolute -top-16 -left-16 h-44 w-44 rounded-full bg-rose-700/20 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-20 right-1/4 h-44 w-44 rounded-full bg-amber-400/15 blur-2xl" />

      <div className="relative max-w-7xl mx-auto px-4 py-4 md:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <KasraLogoMark size={48} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold tracking-wide text-amber-300">
                آکادمی بسکتبال کسری • kasrasport.ir
              </span>
              {badge && (
                <span className="rounded-full bg-white/15 border border-white/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                  {badge}
                </span>
              )}
            </div>
            <h1 className="text-lg md:text-xl font-black text-white truncate mt-0.5">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs text-slate-300 truncate mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
          {rightSlot}
          {backHref && (
            <Link
              href={backHref}
              className="rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 px-3.5 py-2 text-xs font-bold text-white transition"
            >
              {backLabel}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
