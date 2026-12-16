"use client";

import React from "react";
import Link from "next/link";
import AcademyCurriculumExamHub from "@/components/AcademyCurriculumExamHub";
import { ArrowRight, BookOpen } from "lucide-react";

export default function CurriculumPage() {
  return (
    <div dir="rtl" className="min-h-screen bg-[#F3F4F6] text-[#1F2429]">
      {/* هدر صفحه منطبق با هویت بصری آکادمی کسری */}
      <header className="sticky top-0 z-30 bg-[#262B30] text-white border-b-2 border-[#E12626] shadow-md">
        <div className="mx-auto max-w-6xl px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-[#E12626] flex items-center justify-center text-white shadow">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-black">
                سرفصل‌های آموزشی، کتابخانه و آزمون‌های استاندارد
              </h1>
              <p className="text-[11px] text-amber-300 font-bold">
                آکادمی بسکتبال کسری • ۵ سطح مهارتی و کارنامه آزمون‌ها
              </p>
            </div>
          </div>

          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#262B30] hover:bg-amber-300 px-3.5 py-2 text-xs font-black transition shadow-sm"
          >
            <ArrowRight className="h-4 w-4 text-[#E12626]" />
            <span>بازگشت به داشبورد</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <AcademyCurriculumExamHub />
      </main>
    </div>
  );
}
