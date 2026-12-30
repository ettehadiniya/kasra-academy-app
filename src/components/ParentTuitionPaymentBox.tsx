"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  CreditCard,
  Copy,
  Check,
  Tag,
  Layers,
  Upload,
  AlertCircle,
  CheckCircle2,
  Clock,
  ChevronDown,
  Wallet,
  Gift,
  Sparkles,
} from "lucide-react";

export interface ParentTuitionPaymentBoxProps {
  athleteId: string;
  actorProfileId: string;
  athleteName: string;
  outstandingAmount?: number;
  adminDiscountPercent?: number;
  cardNumber?: string;
  cardHolder?: string;
  defaultOpen?: boolean;
  onSuccess?: () => void;
}

type PaymentPlan = "full" | "two_stage";
type InstallmentStage = "full" | "installment_1" | "installment_2";

interface ExistingPaymentSummary {
  id: string;
  amount: number;
  status: string;
  installment_stage: string | null;
  receipt_date_jalali: string | null;
  discount_code: string | null;
}

interface AppliedDiscountState {
  id: string;
  code: string;
  amount: number;
  label: string;
}

interface ReferralBenefitsState {
  enabled: boolean;
  walletCredit: number;
  earnedCommissionIds: string[];
  earnedXpRewardIds: string[];
  maxCreditPercentPerTerm: number;
  newMemberDiscount: {
    code: string;
    type: "percent" | "fixed";
    value: number;
  } | null;
}

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .trim();
}

function toJalaliToday(): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return "";
  }
}

function formatStageLabel(stage?: string | null): string {
  switch (stage) {
    case "installment_1":
      return "قسط اول (ابتدای ترم)";
    case "installment_2":
      return "قسط دوم (قبل از جلسه ۱۲)";
    default:
      return "تسویه کامل";
  }
}

function formatStatusBadge(status: string): { label: string; cls: string } {
  if (status === "verified" || status === "approved") {
    return {
      label: "تأیید شده",
      cls: "bg-emerald-100 text-emerald-800 border border-emerald-200",
    };
  }
  if (status === "rejected") {
    return {
      label: "رد شده",
      cls: "bg-rose-100 text-rose-800 border border-rose-200",
    };
  }
  return {
    label: "در انتظار بررسی",
    cls: "bg-amber-100 text-amber-800 border border-amber-200",
  };
}

export default function ParentTuitionPaymentBox({
  athleteId,
  actorProfileId,
  athleteName,
  outstandingAmount = 0,
  adminDiscountPercent = 0,
  cardNumber = "6037-9982-6068-6869",
  cardHolder = "مجتبی اتحادی نیا",
  defaultOpen = false,
  onSuccess,
}: ParentTuitionPaymentBoxProps) {
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);
  const [copiedCard, setCopiedCard] = useState(false);

  const [installmentAllowed, setInstallmentAllowed] = useState<boolean>(false);
  const [recentPayments, setRecentPayments] = useState<ExistingPaymentSummary[]>(
    []
  );

  // مزایای اتوماتیک طرح مشارکت و پاداش XP
  const [referralBenefits, setReferralBenefits] =
    useState<ReferralBenefitsState>({
      enabled: false,
      walletCredit: 0,
      earnedCommissionIds: [],
      earnedXpRewardIds: [],
      maxCreditPercentPerTerm: 100,
      newMemberDiscount: null,
    });
  const [useWalletCredit, setUseWalletCredit] = useState<boolean>(true);

  // کد تخفیف اختصاصی اعضای منتخب
  const [discountInput, setDiscountInput] = useState("");
  const [appliedDiscount, setAppliedDiscount] =
    useState<AppliedDiscountState | null>(null);
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [checkingDiscount, setCheckingDiscount] = useState(false);

  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan>("full");
  const [stage, setStage] = useState<InstallmentStage>("full");
  const [stage1Amount, setStage1Amount] = useState<string>("");
  const [stage2Amount, setStage2Amount] = useState<string>("");
  const [hasEditedAmount, setHasEditedAmount] = useState(false);

  const [amountInput, setAmountInput] = useState<string>(
    outstandingAmount > 0 ? String(outstandingAmount) : ""
  );
  const [trackingCode, setTrackingCode] = useState("");
  const [receiptDateJalali, setReceiptDateJalali] = useState<string>(() =>
    toJalaliToday()
  );
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const loadPaymentHistory = useCallback(async () => {
    if (!athleteId) return;
    const { data } = await supabase
      .from("tuition_payments")
      .select(
        "id, amount, status, installment_stage, receipt_date_jalali, discount_code"
      )
      .eq("athlete_id", athleteId)
      .order("created_at", { ascending: false })
      .limit(5);

    if (data) {
      setRecentPayments(data as ExistingPaymentSummary[]);
    }
  }, [athleteId]);

  const loadReferralBenefits = useCallback(async () => {
    if (!athleteId) return;
    try {
      const res = await fetch(
        `/api/referrals?action=tuition_benefits&athleteId=${encodeURIComponent(
          athleteId
        )}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as ReferralBenefitsState;
        setReferralBenefits({
          enabled: Boolean(data.enabled),
          walletCredit: Number(data.walletCredit || 0),
          earnedCommissionIds: Array.isArray(data.earnedCommissionIds)
            ? data.earnedCommissionIds
            : [],
          earnedXpRewardIds: Array.isArray(data.earnedXpRewardIds)
            ? data.earnedXpRewardIds
            : [],
          maxCreditPercentPerTerm: Math.min(
            100,
            Math.max(0, Number(data.maxCreditPercentPerTerm ?? 100))
          ),
          newMemberDiscount: data.newMemberDiscount || null,
        });
      }
    } catch {}
  }, [athleteId]);

  useEffect(() => {
    void loadPaymentHistory();
    void loadReferralBenefits();
  }, [loadPaymentHistory, loadReferralBenefits]);

  useEffect(() => {
    if (!actorProfileId || !athleteId) {
      setInstallmentAllowed(false);
      setPaymentPlan("full");
      setStage("full");
      return;
    }

    let active = true;
    const controller = new AbortController();

    async function checkEligibility() {
      try {
        const res = await fetch(
          `/api/parent/installment-eligibility?parentId=${encodeURIComponent(
            actorProfileId
          )}&athleteId=${encodeURIComponent(athleteId)}`,
          { cache: "no-store", signal: controller.signal }
        );
        const data = await res.json().catch(() => ({}));
        if (!active) return;
        const allowed = Boolean(data?.allowed);
        setInstallmentAllowed(allowed);
        if (!allowed) {
          setPaymentPlan("full");
          setStage("full");
        }
      } catch {
        if (!active) return;
        setInstallmentAllowed(false);
        setPaymentPlan("full");
        setStage("full");
      }
    }

    void checkEligibility();
    return () => {
      active = false;
      controller.abort();
    };
  }, [actorProfileId, athleteId]);

  // محاسبه سقف کل تخفیف و کسورات با جلوگیری از تخفیف بیش از حد
  const {
    maxTotalDiscountCap,
    newMemberDiscountAmount,
    cappedManualDiscountAmount,
    appliedWalletAmount,
    totalCappedDiscount,
    effectiveOutstanding,
    isWalletPartiallyApplied,
  } = useMemo(() => {
    const base = Math.max(0, Number(outstandingAmount || 0));
    const maxCapPct = Math.min(
      100,
      Math.max(0, Number(referralBenefits.maxCreditPercentPerTerm ?? 100))
    );
    const adminPct = Math.min(100, Math.max(0, Number(adminDiscountPercent || 0)));

    // سقف کل تخفیف اضافی مجاز روی مانده فعلی (در صورت وجود تخفیف مدیریت، با همان سقف کنترل می‌شود)
    const effectiveCapPct =
      adminPct > 0 ? Math.max(0, maxCapPct - adminPct) : maxCapPct;
    const cap = Math.round((base * effectiveCapPct) / 100);

    // ۱. تخفیف عضو جدید (اولین ثبت‌نام)
    let nmDisc = 0;
    if (
      referralBenefits.enabled &&
      referralBenefits.newMemberDiscount &&
      base > 0
    ) {
      const d = referralBenefits.newMemberDiscount;
      const rawNm =
        d.type === "fixed"
          ? Math.max(0, Math.round(d.value))
          : Math.round((base * Math.min(100, Math.max(0, d.value))) / 100);
      nmDisc = Math.min(base, cap, rawNm);
    }

    // ۲. کد تخفیف اختصاصی (محدود به سقف باقیمانده)
    const rawManual = appliedDiscount ? Math.max(0, appliedDiscount.amount) : 0;
    const remainingAfterNm = Math.max(0, Math.min(base, cap) - nmDisc);
    const manualDisc = Math.min(remainingAfterNm, rawManual);

    const afterDiscounts = Math.max(0, base - nmDisc - manualDisc);
    const remainingCapForWallet = Math.max(0, cap - nmDisc - manualDisc);

    // ۳. اعتبار کیف پول (معرفی دوستان + پاداش XP) با رعایت سقف کل
    let walletUse = 0;
    if (
      referralBenefits.enabled &&
      useWalletCredit &&
      referralBenefits.walletCredit > 0 &&
      afterDiscounts > 0
    ) {
      walletUse = Math.min(
        afterDiscounts,
        referralBenefits.walletCredit,
        remainingCapForWallet
      );
    }

    const totalDiscount = Math.min(base, nmDisc + manualDisc + walletUse);
    const partialWallet =
      referralBenefits.enabled &&
      useWalletCredit &&
      referralBenefits.walletCredit > 0 &&
      walletUse < referralBenefits.walletCredit;

    return {
      maxTotalDiscountCap: cap,
      newMemberDiscountAmount: nmDisc,
      cappedManualDiscountAmount: manualDisc,
      appliedWalletAmount: walletUse,
      totalCappedDiscount: totalDiscount,
      effectiveOutstanding: Math.max(0, base - totalDiscount),
      isWalletPartiallyApplied: partialWallet,
    };
  }, [
    outstandingAmount,
    adminDiscountPercent,
    referralBenefits,
    appliedDiscount,
    useWalletCredit,
  ]);

  useEffect(() => {
    if (
      (paymentPlan === "full" || !installmentAllowed) &&
      !hasEditedAmount &&
      effectiveOutstanding >= 0 &&
      outstandingAmount > 0
    ) {
      setAmountInput(String(effectiveOutstanding));
    }
  }, [
    effectiveOutstanding,
    outstandingAmount,
    paymentPlan,
    installmentAllowed,
    hasEditedAmount,
  ]);

  const suggestedHalf = useMemo(
    () => Math.round(effectiveOutstanding / 2),
    [effectiveOutstanding]
  );

  const hasStage1Done = useMemo(
    () =>
      recentPayments.some(
        (p) =>
          p.installment_stage === "installment_1" && p.status !== "rejected"
      ),
    [recentPayments]
  );

  const hasStage2Done = useMemo(
    () =>
      recentPayments.some(
        (p) =>
          p.installment_stage === "installment_2" && p.status !== "rejected"
      ),
    [recentPayments]
  );

  const headerStatus = useMemo(() => {
    const latest = recentPayments[0];
    const hasPending = recentPayments.some((p) => p.status === "pending");

    if (outstandingAmount <= 0 && recentPayments.length > 0) {
      return {
        label: "تسویه کامل",
        cls: "bg-emerald-100 text-emerald-900 border border-emerald-200",
        sub: "بدهی فعلی صفر است",
      };
    }
    if (hasPending) {
      return {
        label: "رسید در انتظار بررسی",
        cls: "bg-amber-100 text-amber-900 border border-amber-200",
        sub:
          outstandingAmount > 0
            ? `مانده: ${effectiveOutstanding.toLocaleString("fa-IR")} تومان`
            : "در حال بررسی توسط مدیر",
      };
    }
    if (installmentAllowed && hasStage1Done && !hasStage2Done) {
      return {
        label: "قسط اول ثبت‌شده • در انتظار قسط دوم",
        cls: "bg-sky-100 text-sky-900 border border-sky-200",
        sub: "سررسید قسط دوم: قبل از جلسه ۱۲",
      };
    }
    if (latest?.status === "rejected") {
      return {
        label: "آخرین رسید رد شده",
        cls: "bg-rose-100 text-rose-900 border border-rose-200",
        sub: "نیاز به ارسال مجدد رسید",
      };
    }
    if (outstandingAmount > 0) {
      return {
        label: `قابل پرداخت (${effectiveOutstanding.toLocaleString("fa-IR")} تومان)`,
        cls: "bg-rose-100 text-rose-900 border border-rose-200",
        sub:
          totalCappedDiscount > 0
            ? "با احتساب سقف مجاز تخفیف و کیف پول"
            : installmentAllowed
            ? "آماده پرداخت کامل یا دو مرحله‌ای"
            : "آماده تسویه کامل شهریه",
      };
    }
    return {
      label: "وضعیت نامشخص",
      cls: "bg-slate-100 text-slate-700 border border-slate-200",
      sub: "برای ارسال رسید باز کنید",
    };
  }, [
    recentPayments,
    outstandingAmount,
    effectiveOutstanding,
    installmentAllowed,
    hasStage1Done,
    hasStage2Done,
    totalCappedDiscount,
  ]);

  async function handleCopyCard() {
    const plain = cardNumber.replace(/[^0-9]/g, "");
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(plain || cardNumber);
      } else {
        const ta = document.createElement("textarea");
        ta.value = plain || cardNumber;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopiedCard(true);
      setTimeout(() => setCopiedCard(false), 2000);
    } catch {
      setFeedback({ type: "err", text: "کپی شماره کارت انجام نشد." });
    }
  }

  async function handleApplyDiscount() {
    const code = normalizeDigits(discountInput)
      .toUpperCase()
      .replace(/\s+/g, "");
    setDiscountError(null);
    if (!code) {
      setDiscountError("کد تخفیف را وارد کنید.");
      return;
    }

    setCheckingDiscount(true);
    try {
      const { data, error } = await supabase
        .from("discount_codes")
        .select("id, code, discount_type, value, is_active, expires_at")
        .eq("code", code)
        .maybeSingle();

      if (error || !data || !data.is_active) {
        setDiscountError("کد تخفیف معتبر یا فعال نیست.");
        return;
      }

      if (data.expires_at && new Date(data.expires_at) < new Date()) {
        setDiscountError("مهلت استفاده از این کد تخفیف به پایان رسیده است.");
        return;
      }

      const { data: assignment, error: assignErr } = await supabase
        .from("discount_code_assignments")
        .select("id, is_used")
        .eq("discount_code_id", data.id)
        .eq("athlete_id", athleteId)
        .maybeSingle();

      if (assignErr || !assignment) {
        setDiscountError(
          "این کد تخفیف برای حساب این ورزشکار فعال نشده است."
        );
        return;
      }

      if (assignment.is_used) {
        setDiscountError(
          "این کد تخفیف قبلاً برای این ورزشکار استفاده شده است."
        );
        return;
      }

      const base = Math.max(0, Number(outstandingAmount || 0));
      const rawVal = Number(data.value || 0);
      const calculatedDiscount =
        data.discount_type === "percent"
          ? Math.round((base * Math.min(100, Math.max(0, rawVal))) / 100)
          : Math.min(base, Math.max(0, rawVal));

      setAppliedDiscount({
        id: data.id,
        code: data.code,
        amount: calculatedDiscount,
        label:
          data.discount_type === "percent"
            ? `${rawVal}% تخفیف`
            : `${calculatedDiscount.toLocaleString("fa-IR")} تومان تخفیف`,
      });
      setHasEditedAmount(false);
    } catch {
      setDiscountError("خطا در بررسی کد تخفیف.");
    } finally {
      setCheckingDiscount(false);
    }
  }

  function handleSelectPlanFull() {
    setPaymentPlan("full");
    setStage("full");
    setHasEditedAmount(false);
    if (effectiveOutstanding > 0) {
      setAmountInput(String(effectiveOutstanding));
    }
  }

  function handleSelectStage(nextStage: InstallmentStage) {
    if (!installmentAllowed) {
      handleSelectPlanFull();
      return;
    }
    setPaymentPlan("two_stage");
    setStage(nextStage);
    const total = effectiveOutstanding;
    const s1 = Number(normalizeDigits(stage1Amount)) || Math.round(total / 2);
    const s2 =
      Number(normalizeDigits(stage2Amount)) || Math.max(0, total - s1);

    if (nextStage === "installment_1" && s1 > 0) {
      setAmountInput(String(s1));
    } else if (nextStage === "installment_2" && s2 > 0) {
      setAmountInput(String(s2));
    }
  }

  const parsedAmount = Number(
    normalizeDigits(amountInput).replace(/,/g, "")
  );
  const canSubmit =
    parsedAmount > 0 &&
    Boolean(normalizeDigits(receiptDateJalali)) &&
    Boolean(receiptFile) &&
    !submitting;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || !receiptFile) return;

    const effectivePlan: PaymentPlan = installmentAllowed
      ? paymentPlan
      : "full";
    const effectiveStage: InstallmentStage =
      effectivePlan === "full" ? "full" : stage;

    setSubmitting(true);
    setFeedback(null);

    try {
      const base = Math.max(0, Number(outstandingAmount || 0));
      const safeDiscountAmount = Math.min(
        base,
        maxTotalDiscountCap,
        totalCappedDiscount
      );

      const combinedCodeParts = [
        cappedManualDiscountAmount > 0 && appliedDiscount?.code
          ? appliedDiscount.code
          : null,
        newMemberDiscountAmount > 0 && referralBenefits.newMemberDiscount
          ? `REF:${referralBenefits.newMemberDiscount.code}`
          : null,
        appliedWalletAmount > 0 ? "WALLET_CREDIT" : null,
      ].filter(Boolean);

      const formData = new FormData();
      formData.append("athleteId", athleteId);
      formData.append("actorProfileId", actorProfileId);
      formData.append("amount", String(parsedAmount));
      formData.append("trackingCode", normalizeDigits(trackingCode));
      formData.append("receiptDateJalali", normalizeDigits(receiptDateJalali));
      formData.append(
        "mode",
        effectivePlan === "two_stage" ? "installment_2" : "full"
      );
      formData.append("installmentStage", effectiveStage);
      if (safeDiscountAmount > 0) {
        formData.append("discountCode", combinedCodeParts.join("+"));
        formData.append("discountAmount", String(safeDiscountAmount));
      }
      formData.append("file", receiptFile);

      const res = await fetch("/api/parent/tuition-payments", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data?.error || "خطا در ثبت رسید شهریه.",
        });
        return;
      }

      if (appliedDiscount && cappedManualDiscountAmount > 0) {
        await supabase
          .from("discount_code_assignments")
          .update({ is_used: true, used_at: new Date().toISOString() })
          .eq("discount_code_id", appliedDiscount.id)
          .eq("athlete_id", athleteId);
      }

      // فقط در صورت مصرف کامل اعتبار کیف پول، شناسه‌ها را applied علامت بزن تا اعتبار مازاد نسوزد
      const shouldMarkWalletApplied =
        appliedWalletAmount > 0 &&
        !isWalletPartiallyApplied &&
        (referralBenefits.earnedCommissionIds.length > 0 ||
          referralBenefits.earnedXpRewardIds.length > 0);

      if (shouldMarkWalletApplied) {
        await fetch("/api/referrals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "apply_wallet_credit",
            commissionIds: referralBenefits.earnedCommissionIds,
            xpRewardIds: referralBenefits.earnedXpRewardIds,
            paymentId: data?.payment?.id || data?.id || null,
          }),
        });
      }

      setFeedback({
        type: "ok",
        text: isWalletPartiallyApplied
          ? "رسید شهریه ثبت شد. بخشی از اعتبار کیف پول به دلیل سقف تخفیف ترم برای پرداخت‌های بعدی محفوظ ماند."
          : "رسید شهریه با موفقیت ثبت شد و در انتظار تأیید مدیریت است.",
      });
      setTrackingCode("");
      setReceiptFile(null);
      setAppliedDiscount(null);
      setDiscountInput("");
      setHasEditedAmount(false);
      await loadPaymentHistory();
      await loadReferralBenefits();
      onSuccess?.();
    } catch {
      setFeedback({ type: "err", text: "خطای ارتباط با سرور." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      dir="rtl"
      className="rounded-2xl bg-white shadow-sm border border-slate-200 overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="w-full flex flex-wrap items-center justify-between gap-3 p-4 text-right hover:bg-slate-50 transition"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-rose-950/10 text-rose-900 flex items-center justify-center shrink-0">
            <Wallet className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-black text-slate-900 truncate">
                پرداخت شهریه و ارسال رسید — {athleteName}
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold shrink-0 ${headerStatus.cls}`}
              >
                {headerStatus.label}
              </span>
              {adminDiscountPercent > 0 && (
                <span className="rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-black shrink-0">
                  با احتساب {adminDiscountPercent.toLocaleString("fa-IR")} درصد
                  تخفیف مدیریت
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              {headerStatus.sub} • کلیک برای {isOpen ? "بستن" : "باز کردن"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
            {isOpen ? "بستن" : "باز کردن"}
          </span>
          <ChevronDown
            className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      {isOpen && (
        <div className="border-t border-slate-100 p-4 space-y-4">
          <div className="rounded-2xl bg-slate-900 text-white p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-amber-400/20 p-2.5 text-amber-300">
                <CreditCard className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] text-slate-300">
                  شماره کارت واریز شهریه ({cardHolder})
                </div>
                <div
                  dir="ltr"
                  className="font-mono text-sm sm:text-base font-black tracking-wider text-amber-300 mt-0.5"
                >
                  {cardNumber}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyCard()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-3.5 py-2 text-xs font-black transition"
            >
              {copiedCard ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>کپی شد</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>کپی شماره کارت</span>
                </>
              )}
            </button>
          </div>

          {(newMemberDiscountAmount > 0 ||
            referralBenefits.walletCredit > 0) && (
            <div className="rounded-2xl bg-gradient-to-l from-emerald-50 to-amber-50 border border-emerald-200 p-3.5 space-y-2 text-xs">
              {newMemberDiscountAmount > 0 &&
                referralBenefits.newMemberDiscount && (
                  <div className="flex items-center justify-between gap-2 text-emerald-900">
                    <span className="flex items-center gap-1.5 font-black">
                      <Gift className="h-4 w-4 text-emerald-700 shrink-0" />
                      تخفیف عضو جدید (کد معرف{" "}
                      {referralBenefits.newMemberDiscount.code}):
                    </span>
                    <span className="font-black">
                      − {newMemberDiscountAmount.toLocaleString("fa-IR")} تومان
                    </span>
                  </div>
                )}

              {referralBenefits.walletCredit > 0 && (
                <label className="flex items-center justify-between gap-2 cursor-pointer text-slate-900 pt-1 border-t border-emerald-200/60">
                  <span className="flex items-center gap-2 font-black">
                    <input
                      type="checkbox"
                      checked={useWalletCredit}
                      onChange={(e) => {
                        setUseWalletCredit(e.target.checked);
                        setHasEditedAmount(false);
                      }}
                      className="h-4 w-4 accent-emerald-700"
                    />
                    <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>
                      کسر خودکار از موجودی کیف پول (معرفی دوستان و پاداش XP —
                      موجودی:{" "}
                      {referralBenefits.walletCredit.toLocaleString("fa-IR")}{" "}
                      تومان)
                    </span>
                  </span>
                  <span className="font-black text-emerald-800 shrink-0">
                    {useWalletCredit
                      ? `− ${appliedWalletAmount.toLocaleString("fa-IR")} تومان`
                      : "غیرفعال"}
                  </span>
                </label>
              )}

              {isWalletPartiallyApplied && (
                <p className="text-[11px] font-bold text-amber-800">
                  سقف تخفیف مجاز این ترم{" "}
                  {maxTotalDiscountCap.toLocaleString("fa-IR")} تومان است؛
                  باقی‌مانده اعتبار کیف پول برای ترم‌های بعد محفوظ می‌ماند.
                </p>
              )}
            </div>
          )}

          {recentPayments.length > 0 && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-slate-700">
                <Clock className="h-3.5 w-3.5 text-slate-500" />
                <span>وضعیت آخرین رسیدها</span>
              </div>
              <div className="divide-y divide-slate-200/70">
                {recentPayments.slice(0, 3).map((p) => {
                  const badge = formatStatusBadge(p.status);
                  return (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-[11px]"
                    >
                      <span className="font-bold text-slate-800">
                        {formatStageLabel(p.installment_stage)} —{" "}
                        {Number(p.amount || 0).toLocaleString("fa-IR")} تومان
                        {p.discount_code ? ` (کد: ${p.discount_code})` : ""}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Tag className="h-4 w-4 text-rose-800" />
              <span>کد تخفیف اختصاصی (ویژه اعضای منتخب)</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                dir="ltr"
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                placeholder="کد فعال‌شده برای ورزشکار..."
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-left"
              />
              <button
                type="button"
                disabled={checkingDiscount}
                onClick={() => void handleApplyDiscount()}
                className="rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-4 py-2 text-xs font-bold transition"
              >
                {checkingDiscount ? "در حال بررسی..." : "اعمال کد تخفیف"}
              </button>
            </div>
            {discountError && (
              <p className="text-[11px] font-bold text-rose-700">
                {discountError}
              </p>
            )}
            {appliedDiscount && (
              <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-[11px] font-bold text-emerald-900">
                <span>
                  کد «{appliedDiscount.code}» اعمال شد (
                  {cappedManualDiscountAmount.toLocaleString("fa-IR")} تومان پس
                  از کنترل سقف)
                </span>
                <button
                  type="button"
                  onClick={() => setAppliedDiscount(null)}
                  className="text-rose-700 underline"
                >
                  حذف
                </button>
              </div>
            )}
          </div>

          {installmentAllowed && (
            <div className="rounded-2xl bg-amber-50/60 border border-amber-200/80 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                  <Layers className="h-4 w-4 text-amber-700" />
                  <span>نحوه پرداخت شهریه (مجوز ویژه فعال)</span>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={handleSelectPlanFull}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      paymentPlan === "full"
                        ? "bg-slate-900 text-white"
                        : "bg-white text-slate-700 border border-slate-200"
                    }`}
                  >
                    پرداخت کامل (یک‌جا)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSelectStage(
                        hasStage1Done ? "installment_2" : "installment_1"
                      )
                    }
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      paymentPlan === "two_stage"
                        ? "bg-rose-900 text-white"
                        : "bg-white text-slate-700 border border-slate-200"
                    }`}
                  >
                    پرداخت دو مرحله‌ای (۵۰٪ + ۵۰٪)
                  </button>
                </div>
              </div>

              {paymentPlan === "two_stage" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => handleSelectStage("installment_1")}
                    className={`rounded-xl p-2.5 text-right border transition ${
                      stage === "installment_1"
                        ? "bg-white border-rose-700 ring-2 ring-rose-200"
                        : "bg-white/70 border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-black text-slate-900">
                        مرحله اول (ابتدای ترم)
                      </span>
                      {hasStage1Done && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          ثبت‌شده
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      پیشنهادی: {suggestedHalf.toLocaleString("fa-IR")} تومان
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={stage1Amount}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const v = normalizeDigits(e.target.value);
                        setStage1Amount(v);
                        setHasEditedAmount(true);
                        if (stage === "installment_1") setAmountInput(v);
                      }}
                      placeholder={String(suggestedHalf)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectStage("installment_2")}
                    className={`rounded-xl p-2.5 text-right border transition ${
                      stage === "installment_2"
                        ? "bg-white border-rose-700 ring-2 ring-rose-200"
                        : "bg-white/70 border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-black text-slate-900">
                        مرحله دوم (قبل از جلسه ۱۲)
                      </span>
                      {hasStage2Done && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          ثبت‌شده
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-amber-800 mt-0.5">
                      سررسید: پیش از شروع جلسه دوازدهم ترم
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={stage2Amount}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const v = normalizeDigits(e.target.value);
                        setStage2Amount(v);
                        setHasEditedAmount(true);
                        if (stage === "installment_2") setAmountInput(v);
                      }}
                      placeholder={String(
                        Math.max(
                          0,
                          effectiveOutstanding -
                            (Number(normalizeDigits(stage1Amount)) ||
                              suggestedHalf)
                        )
                      )}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs"
                    />
                  </button>
                </div>
              )}
            </div>
          )}

          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  مبلغ واریزی (تومان) *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={amountInput}
                  onChange={(e) => {
                    setHasEditedAmount(true);
                    setAmountInput(e.target.value);
                  }}
                  placeholder="مثلاً 3900000"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  تاریخ واریز (شمسی) *
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={receiptDateJalali}
                  onChange={(e) => setReceiptDateJalali(e.target.value)}
                  placeholder="1405/10/02"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-left font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  کد پیگیری (اختیاری)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value)}
                  placeholder="شماره پیگیری بانک"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-left font-mono"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 px-3.5 py-2.5 transition">
              <span className="flex items-center gap-2 font-bold text-slate-700">
                <Upload className="h-4 w-4 text-rose-800" />
                <span>
                  {receiptFile
                    ? `فایل انتخاب‌شده: ${receiptFile.name}`
                    : "انتخاب تصویر رسید واریز (الزامی) *"}
                </span>
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            {feedback && (
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 font-bold ${
                  feedback.type === "ok"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-rose-200 bg-rose-50 text-rose-900"
                }`}
              >
                {feedback.type === "ok" ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full rounded-xl bg-rose-900 hover:bg-rose-800 disabled:bg-slate-300 text-white py-2.5 text-xs font-black transition"
            >
              {submitting
                ? "در حال ارسال رسید..."
                : !installmentAllowed || paymentPlan === "full"
                ? "ثبت رسید تسویه کامل شهریه"
                : `ثبت رسید ${
                    stage === "installment_1"
                      ? "مرحله اول (ابتدای ترم)"
                      : "مرحله دوم (قبل از جلسه ۱۲)"
                  }`}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
