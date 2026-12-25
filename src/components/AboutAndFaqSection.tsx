"use client";

import React, { useState } from "react";
import { ChevronDown, MapPin, HelpCircle, Info } from "lucide-react";

interface FaqItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "شرایط ثبت‌نام و رده‌های سنی کلاس بسکتبال در آکادمی کسری چیست؟",
    answer:
      "آکادمی بسکتبال کسری نیشابور از رده‌های سنی پایه و نونهالان تا نوجوانان و جوانان، هنرجو می‌پذیرد. پیش از قرار گرفتن در کلاس، یک جلسه تعیین سطح برگزار می‌شود تا ورزشکار بر اساس سن، آمادگی جسمانی و سطح مهارت در گروه مناسب قرار بگیرد.",
  },
  {
    question: "محل برگزاری کلاس‌های آموزش بسکتبال آکادمی کسری کجاست؟",
    answer:
      "تمرین‌های رسمی و کمپ‌های مهارت‌آموزی فردی آکادمی بسکتبال کسری در نیشابور، سالن ورزشی وکیلی ۹۹ زیر نظر کادر فنی مجرب برگزار می‌شود.",
  },
  {
    question: "تفاوت آکادمی بسکتبال کسری با سایر کلاس‌های بسکتبال نیشابور چیست؟",
    answer:
      "علاوه بر آموزش اصولی و استاندارد بسکتبال در ۵ سطح مهارتی (دریبل، پاس، شوت فرم، فینیشینگ و بدنسازی پایه)، تمام ورزشکاران و والدین از طریق سامانه هوشمند kasrasport.ir به حضور و غیاب لحظه‌ای، کارنامه مهارتی ۳۶۰ درجه، پایش رشد جسمانی و تمرینات خانگی دسترسی دارند.",
  },
  {
    question: "چگونه از زمان‌بندی، ظرفیت و شهریه ترم جدید مطلع شوم؟",
    answer:
      "از بخش «کلاس‌ها و ظرفیت» در همین صفحه می‌توانید برنامه روزها، ساعات و ظرفیت باقی‌مانده هر کد کلاسی را به‌صورت زنده مشاهده کنید. همچنین از طریق دکمه «ثبت‌نام ترم» یا تماس با شماره ۰۹۱۵۰۱۰۰۹۳۵ می‌توانید برای مشاوره و اطلاع از شهریه ترم جاری اقدام کنید.",
  },
  {
    question: "آیا برای ثبت‌نام نیاز به داشتن تجهیزات یا توپ شخصی است؟",
    answer:
      "برای شروع و جلسه تعیین سطح، لباس ورزشی راحت و کفش سالنی مناسب کافی است. پس از ثبت‌نام، در صورت نیاز به توپ استاندارد، لباس تمرینی یا تجهیزات کمکی می‌توانید از بخش فروشگاه تجهیزات در همین صفحه استعلام و سفارش دهید.",
  },
];

export default function AboutAndFaqSection({
  academyTitle = "آکادمی بسکتبال کسری",
  hallAddress = "نیشابور، سالن وکیلی ۹۹",
  establishedYear = "۱۳۹۳",
}: {
  academyTitle?: string;
  hallAddress?: string;
  establishedYear?: string;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="about-faq"
      dir="rtl"
      className="space-y-4 scroll-mt-20"
      aria-label="معرفی آکادمی و سؤالات متداول"
    >
      {/* بخش معرفی سئومحور آکادمی */}
      <article className="rounded-3xl bg-white p-5 sm:p-6 border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm sm:text-base font-black text-[#262B30]">
          <div className="h-9 w-9 rounded-xl bg-rose-50 text-[#E12626] flex items-center justify-center shrink-0">
            <Info className="h-5 w-5" />
          </div>
          <h2>درباره {academyTitle} نیشابور</h2>
        </div>

        <p className="text-xs sm:text-sm text-slate-700 leading-7 text-justify">
          <strong>{academyTitle}</strong> با سابقه فعالیت از سال{" "}
          <strong>{establishedYear}</strong>، اولین تخصصی{" "}
          <strong>آموزش بسکتبال در نیشابور</strong> است که با مجوز رسمی اداره کل ورزش و جوانان در{" "}
          <strong>{hallAddress}</strong> فعالیت می‌کند. هدف ما پرورش اصولی و
          علمی مهارت‌های فردی و گروهی برای رده‌های سنی پایه، نونهالان، نوجوانان
          و جوانان است؛ به‌طوری‌که هر ورزشکار از آموزش صحیح دریبل، پاس، شوت فرم
          و تصمیم‌گیری در زمین تا بدنسازی پایه و استعدادیابی بسکتبال، مسیر رشد
          مشخصی داشته باشد.
        </p>

        <p className="text-xs sm:text-sm text-slate-700 leading-7 text-justify">
          در پلتفرم هوشمند آکادمی کسری، والدین و ورزشکاران می‌توانند بدون نیاز به
          پیگیری‌های سنتی، وضعیت حضور و غیاب، امتیازهای XP، تمرین‌های هفتگی در
          خانه، نمودار پیشرفت و کارنامه ۳۶۰ درجه را در پنل اختصاصی خود مشاهده
          کنند.
        </p>

        <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-600">
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1">
            <MapPin className="h-3.5 w-3.5 text-[#E12626]" />
            <span>{hallAddress}</span>
          </span>
          <span className="rounded-full bg-slate-100 px-3 py-1">
            آموزش تخصصی پایه تا پیشرفته
          </span>
          <span className="rounded-full bg-slate-100 px-3 py-1">
            پایش رشد و کارنامه هوشمند
          </span>
        </div>
      </article>

      {/* بخش سؤالات متداول (FAQ) */}
      <div className="rounded-3xl bg-white p-5 sm:p-6 border border-slate-200 shadow-sm space-y-3.5">
        <div className="flex items-center gap-2 text-sm sm:text-base font-black text-[#262B30]">
          <div className="h-9 w-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <HelpCircle className="h-5 w-5" />
          </div>
          <h2>سؤالات متداول ثبت‌نام و کلاس بسکتبال نیشابور</h2>
        </div>

        <div className="space-y-2">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={item.question}
                className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden transition"
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-right text-xs sm:text-sm font-black text-[#262B30] hover:bg-slate-100 transition"
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-[#E12626]" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-4 pb-3.5 pt-0.5 text-xs text-slate-700 leading-6 border-t border-slate-200/70 bg-white">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
