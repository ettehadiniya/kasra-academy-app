"use client";

import React, { useEffect, useState } from "react";
import {
  Wallet,
  Copy,
  Check,
  Share2,
  Gift,
  Users,
  Sparkles,
  ChevronDown,
  Loader2,
  Trophy,
} from "lucide-react";

interface WalletTransaction {
  id: string;
  source?: "referral" | "xp";
  referred_name: string;
  base_tuition_amount: number;
  reward_type: string;
  reward_value: number;
  commission_amount: number;
  settlement_type: string;
  status: "earned" | "applied" | "paid" | "void";
  created_at: string;
}

interface XpStatusInfo {
  totalXp: number;
  convertedXp: number;
  currentProgressXp: number;
  threshold: number;
  rewardAmount: number;
  enabled: boolean;
}

interface WalletResponse {
  settings: {
    is_enabled: boolean;
    athlete_reward_type: "percent" | "fixed";
    athlete_reward_value: number;
    coach_reward_type: "percent" | "fixed";
    coach_reward_value: number;
    new_member_discount_enabled: boolean;
    new_member_discount_type: "percent" | "fixed";
    new_member_discount_value: number;
    xp_reward_enabled?: boolean;
  } | null;
  partner: {
    referral_code: string;
    partner_type: "athlete" | "coach" | "external";
    full_name: string;
    is_active: boolean;
  } | null;
  xpStatus?: XpStatusInfo | null;
  summary: {
    availableBalance: number;
    settledTotal: number;
    totalEarned: number;
    totalReferrals: number;
  };
  transactions: WalletTransaction[];
}

function formatToman(n: number): string {
  return `${Math.max(0, Math.round(n)).toLocaleString("fa-IR")} تومان`;
}

export default function ReferralWalletCard({
  profileId,
  viewerLabel,
  defaultCollapsed = false,
}: {
  profileId: string;
  viewerLabel?: string;
  defaultCollapsed?: boolean;
}) {
  const [data, setData] = useState<WalletResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(!defaultCollapsed);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/referrals?action=wallet&profileId=${encodeURIComponent(
            profileId
          )}`,
          { cache: "no-store" }
        );
        if (res.ok && active) {
          const json = (await res.json()) as WalletResponse;
          setData(json);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    if (profileId) void load();
    return () => {
      active = false;
    };
  }, [profileId]);

  if (loading) {
    if (defaultCollapsed) return null;
    return (
      <div className="rounded-3xl bg-slate-900 p-5 text-white/70 flex items-center justify-center gap-2 text-xs">
        <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
        <span>در حال بارگذاری کیف پول طرح مشارکت...</span>
      </div>
    );
  }

  const anyEnabled =
    Boolean(data?.settings?.is_enabled) || Boolean(data?.xpStatus?.enabled);

  if (!anyEnabled || !data?.partner) {
    return null;
  }

  const isCoach = data.partner.partner_type === "coach";
  const code = data.partner.referral_code;
  const inviteUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/?ref=${encodeURIComponent(code)}`
      : `https://kasrasport.ir/?ref=${encodeURIComponent(code)}`;

  const rewardType = isCoach
    ? data.settings?.coach_reward_type
    : data.settings?.athlete_reward_type;
  const rewardValue = isCoach
    ? Number(data.settings?.coach_reward_value || 0)
    : Number(data.settings?.athlete_reward_value || 0);

  const rewardBadgeText =
    rewardType === "fixed"
      ? `${formatToman(rewardValue)} پاداش هر معرفی`
      : `${rewardValue.toLocaleString("fa-IR")}٪ پورسانت از اولین شهریه`;

  const newMemberText = data.settings?.new_member_discount_enabled
    ? data.settings.new_member_discount_type === "fixed"
      ? `${formatToman(Number(data.settings.new_member_discount_value || 0))} تخفیف برای عضو جدید`
      : `${Number(
          data.settings.new_member_discount_value || 0
        ).toLocaleString("fa-IR")}٪ تخفیف برای عضو جدید`
    : null;

  const waShareText = `سلام! به آکادمی بسکتبال کسری دعوتت می‌کنم 🏀\nبا کد معرف من (${code}) ثبت‌نام کن${
    newMemberText ? ` تا ${newMemberText} هم بگیری` : ""
  }:\n${inviteUrl}`;

  async function handleCopy(text: string, which: "code" | "link") {
    try {
      await navigator.clipboard.writeText(text);
      if (which === "code") {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
      } else {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      }
    } catch {}
  }

  // حالت جمع‌شونده (مخصوص پنل ورزشکار در انتهای صفحه تا مسائل مالی پررنگ نباشد)
  if (defaultCollapsed && !isOpen) {
    return (
      <section
        dir="rtl"
        className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden"
      >
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-expanded={false}
          className="w-full flex items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-amber-500/15 text-amber-800 flex items-center justify-center shrink-0">
              <Wallet className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-slate-900 truncate">
                {viewerLabel || "کیف پول پاداش XP و معرفی دوستان"}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                برای مشاهده کد معرف و پاداش‌های امتیازی، باز کنید
              </p>
            </div>
          </div>
          <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
        </button>
      </section>
    );
  }

  const xpInfo = !isCoach && data.xpStatus?.enabled ? data.xpStatus : null;
  const xpPct = xpInfo
    ? Math.min(100, Math.round((xpInfo.currentProgressXp / xpInfo.threshold) * 100))
    : 0;

  return (
    <section
      dir="rtl"
      className="rounded-3xl overflow-hidden shadow-lg border border-amber-400/25 bg-gradient-to-br from-[#141923] via-[#1f1621] to-[#6b1420] text-white"
    >
      <div className="p-5 sm:p-6 space-y-5 relative">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 flex items-center justify-center shadow-lg shrink-0">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-black tracking-tight">
                  {viewerLabel ||
                    (isCoach
                      ? "کیف پول پورسانت جذب مربی"
                      : "کیف پول پاداش XP و معرفی دوستان")}
                </h3>
                <span className="rounded-full bg-amber-400/20 border border-amber-300/40 px-2 py-0.5 text-[10px] font-black text-amber-200">
                  فعال
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {isCoach
                  ? "پورسانت جذب اعضای جدید به‌صورت خودکار به حق‌الزحمه شما اضافه می‌شود"
                  : "اعتبار کیف پول به‌صورت خودکار از شهریه ترم بعدی کسر می‌شود"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {data.settings?.is_enabled && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-2.5 py-1 text-[10px] font-bold text-amber-200">
                <Sparkles className="h-3 w-3" />
                {rewardBadgeText}
              </span>
            )}
            {newMemberText && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 border border-emerald-300/30 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
                <Gift className="h-3 w-3" />
                {newMemberText}
              </span>
            )}
            {defaultCollapsed && (
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-xl bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[11px] font-bold text-white"
              >
                بستن
              </button>
            )}
          </div>
        </div>

        {/* موجودی و آمار */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 rounded-2xl bg-black/30 border border-white/10 p-4 flex flex-col justify-between">
            <span className="text-[11px] text-amber-200/90 font-bold">
              {isCoach
                ? "پورسانت آماده افزودن به حق‌الزحمه"
                : "موجودی آماده کسر از شهریه ترم بعد"}
            </span>
            <div className="text-2xl sm:text-3xl font-black text-amber-300 mt-1 tracking-tight">
              {formatToman(data.summary.availableBalance)}
            </div>
            <div className="text-[10px] text-slate-300 mt-1">
              کل اعتبار کسب‌شده تا امروز: {formatToman(data.summary.totalEarned)}
            </div>
          </div>

          <div className="rounded-2xl bg-black/30 border border-white/10 p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-300">
              <span className="text-[11px] font-bold">اعضای جذب‌شده</span>
              <Users className="h-4 w-4 text-amber-300" />
            </div>
            <div className="text-2xl font-black text-white mt-1">
              {data.summary.totalReferrals.toLocaleString("fa-IR")}{" "}
              <span className="text-xs font-bold text-slate-300">نفر</span>
            </div>
            <div className="text-[10px] text-emerald-300">
              تسویه / اعمال‌شده: {formatToman(data.summary.settledTotal)}
            </div>
          </div>
        </div>

        {/* نوار پیشرفت تبدیل XP به تخفیف پولی */}
        {xpInfo && (
          <div className="rounded-2xl bg-indigo-950/50 border border-indigo-400/25 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-black text-indigo-200">
                <Trophy className="h-4 w-4 text-amber-300 shrink-0" />
                <span>
                  پاداش امتیاز XP ({formatToman(xpInfo.rewardAmount)} به ازای هر{" "}
                  {xpInfo.threshold.toLocaleString("fa-IR")} XP)
                </span>
              </span>
              <span className="text-[11px] font-bold text-amber-300">
                {xpInfo.currentProgressXp.toLocaleString("fa-IR")} /{" "}
                {xpInfo.threshold.toLocaleString("fa-IR")} XP
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-black/40 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-l from-amber-300 to-emerald-400 transition-all duration-500"
                style={{ width: `${xpPct}%` }}
              />
            </div>
            <div className="text-[10px] text-slate-300">
              {(xpInfo.threshold - xpInfo.currentProgressXp).toLocaleString("fa-IR")}{" "}
              امتیاز XP دیگر تا دریافت خودکار پاداش بعدی (بدون کاهش رتبه در تالار ستارگان)
            </div>
          </div>
        )}

        {/* باکس کد معرف و اشتراک‌گذاری */}
        {data.settings?.is_enabled && (
          <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[10px] text-slate-300">
                کد معرف اختصاصی شما:
              </div>
              <div
                dir="ltr"
                className="text-lg font-black tracking-widest text-amber-300 font-mono"
              >
                {code}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy(code, "code")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3 py-2 text-xs font-black transition"
              >
                {copiedCode ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedCode ? "کپی شد" : "کپی کد"}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopy(inviteUrl, "link")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white px-3 py-2 text-xs font-bold transition"
              >
                {copiedLink ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedLink ? "لینک کپی شد" : "کپی لینک دعوت"}</span>
              </button>

              <a
                href={`https://wa.me/?text=${encodeURIComponent(waShareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 text-xs font-bold transition"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>ارسال در واتساپ</span>
              </a>
            </div>
          </div>
        )}

        {/* دکمه نمایش تاریخچه تراکنش‌ها */}
        {data.transactions.length > 0 && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowHistory((prev) => !prev)}
              className="w-full flex items-center justify-between rounded-xl bg-black/25 hover:bg-black/35 px-3.5 py-2.5 text-xs font-bold text-slate-200 transition"
            >
              <span>
                گردش حساب کیف پول (
                {data.transactions.length.toLocaleString("fa-IR")} تراکنش)
              </span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${
                  showHistory ? "rotate-180" : ""
                }`}
              />
            </button>

            {showHistory && (
              <div className="mt-2.5 space-y-2 max-h-64 overflow-y-auto">
                {data.transactions.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl bg-black/30 border border-white/10 p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-black text-white truncate">
                        {t.source === "xp"
                          ? t.referred_name
                          : `معرفی ${t.referred_name}`}
                      </div>
                      <div className="text-[10px] text-slate-300 mt-0.5">
                        {t.source === "xp"
                          ? "تبدیل خودکار امتیاز XP به اعتبار شهریه"
                          : `اولین شهریه: ${formatToman(t.base_tuition_amount)} • ${
                              t.reward_type === "fixed"
                                ? "پاداش ثابت"
                                : `${t.reward_value.toLocaleString("fa-IR")}٪`
                            }`}
                      </div>
                    </div>

                    <div className="text-left shrink-0">
                      <div className="font-black text-amber-300">
                        +{formatToman(t.commission_amount)}
                      </div>
                      <span
                        className={`inline-block mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          t.status === "earned"
                            ? "bg-amber-400/20 text-amber-200"
                            : t.status === "applied" || t.status === "paid"
                            ? "bg-emerald-400/20 text-emerald-200"
                            : "bg-rose-400/20 text-rose-200"
                        }`}
                      >
                        {t.status === "earned"
                          ? isCoach
                            ? "در انتظار تسویه حقوق"
                            : "آماده کسر از شهریه"
                          : t.status === "applied"
                          ? "کسر شده از شهریه"
                          : t.status === "paid"
                          ? "تسویه شده"
                          : "باطل شده"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
