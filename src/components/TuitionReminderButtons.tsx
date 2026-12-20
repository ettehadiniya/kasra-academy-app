"use client";

import React from "react";
import { MessageSquare } from "lucide-react";

interface TuitionReminderButtonsProps {
  athleteName: string;
  phone?: string | null;
  remainingAmount?: number;
}

export default function TuitionReminderButtons({
  athleteName,
  phone,
  remainingAmount,
}: TuitionReminderButtonsProps) {
  if (!phone) return null;

  const cleanPhone = phone
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^0-9+]/g, "");

  if (cleanPhone.length < 10) return null;

  const amountText =
    remainingAmount && remainingAmount > 0
      ? ` به مبلغ ${remainingAmount.toLocaleString("fa-IR")} تومان`
      : "";

  const message = `سلام و احترام\nولی محترم ورزشکار ${athleteName}،\nیادآوری می‌شود نسبت به تسویه مانده شهریه ترم جاری${amountText} و ارسال تصویر رسید از طریق سامانه آکادمی بسکتبال کسری (kasrasport.ir) اقدام فرمایید.\nبا سپاس — مدیریت آکادمی بسکتبال کسری`;

  const encodedMsg = encodeURIComponent(message);
  const smsUrl = `sms:${cleanPhone}?body=${encodedMsg}`;

  return (
    <a
      href={smsUrl}
      title="ارسال یادآوری شهریه با پیامک"
      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-rose-900 text-white px-2.5 py-1.5 text-[11px] font-bold transition"
    >
      <MessageSquare className="h-3.5 w-3.5" />
      <span>پیامک شهریه</span>
    </a>
  );
}
