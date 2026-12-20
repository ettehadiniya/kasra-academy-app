"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { CreditCard, Copy, Check } from "lucide-react";

function formatCardNumber(raw: string): string {
  const digits = raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/\D/g, "");
  return digits.length === 16 ? digits.replace(/(\d{4})(?=\d)/g, "$1-") : raw;
}

export default function TuitionCardInfoBox() {
  const [cardNumber, setCardNumber] = useState("");
  const [cardHolder, setCardHolder] = useState("");
  const [bankName, setBankName] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadCardInfo() {
      const { data } = await supabase
        .from("site_settings")
        .select("tuition_card_number, tuition_card_holder, tuition_bank_name")
        .eq("id", 1)
        .maybeSingle();

      if (!mounted || !data) return;
      setCardNumber(String(data.tuition_card_number || "").trim());
      setCardHolder(String(data.tuition_card_holder || "").trim());
      setBankName(String(data.tuition_bank_name || "").trim());
    }
    loadCardInfo();
    return () => {
      mounted = false;
    };
  }, []);

  if (!cardNumber) return null;

  const cleanDigits = cardNumber
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/\D/g, "");

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(cleanDigits || cardNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // مرورگر اجازه دسترسی به کلیپ‌بورد نداد
    }
  }

  return (
    <div
      dir="rtl"
      className="rounded-2xl bg-gradient-to-l from-slate-900 to-rose-950 p-4 text-white shadow-sm border border-rose-800/40 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-black text-amber-300">
          <CreditCard className="h-4 w-4 shrink-0" />
          <span>شماره کارت جهت واریز شهریه{bankName ? ` (${bankName})` : ""}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[11px] font-bold text-white transition"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-300" />
              <span>کپی شد</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>کپی شماره</span>
            </>
          )}
        </button>
      </div>

      <div
        dir="ltr"
        className="text-center font-mono text-base sm:text-lg font-black tracking-wider bg-black/25 rounded-xl py-2.5 border border-white/10"
      >
        {formatCardNumber(cardNumber)}
      </div>

      {cardHolder && (
        <div className="text-[11px] text-slate-200 text-center">
          به نام: <strong className="text-white">{cardHolder}</strong>
        </div>
      )}
    </div>
  );
}
