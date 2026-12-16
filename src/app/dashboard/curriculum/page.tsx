"use client";

import React from "react";
import Link from "next/link";
import AcademyCurriculumExamHub from "@/components/AcademyCurriculumExamHub";
import { ArrowRight } from "lucide-react";

export default function CurriculumPage() {
  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 text-white p-4 shadow-sm">
        <div className="mx-auto max-w-6xl flex items-center justify-between">
          <h1 className="text-sm sm:text-base font-black">
            متد آموزشی، کتابخانه و آزمون‌های استاندارد (سطوح ۱ تا ۵)
          </h1>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-bold transition"
          >
            <ArrowRight className="h-4 w-4" />
            <span>بازگشت به داشبورد</span>
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl p-4 md:p-6">
        <AcademyCurriculumExamHub />
      </div>
    </main>
  );
}
