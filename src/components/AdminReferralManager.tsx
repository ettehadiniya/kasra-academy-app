"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Settings,
  Users,
  Receipt,
  Save,
  Plus,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Power,
  Check,
  XCircle,
  Trophy,
} from "lucide-react";

type SubTab = "settings" | "partners" | "ledger";

interface ReferralSettings {
  is_enabled: boolean;
  athlete_reward_type: "percent" | "fixed";
  athlete_reward_value: number;
  coach_reward_type: "percent" | "fixed";
  coach_reward_value: number;
  external_reward_type: "percent" | "fixed";
  external_reward_value: number;
  new_member_discount_enabled: boolean;
  new_member_discount_type: "percent" | "fixed";
  new_member_discount_value: number;
  max_credit_percent_per_term: number;
  xp_reward_enabled: boolean;
  xp_threshold: number;
  xp_reward_amount: number;
}

interface PartnerRow {
  id: string;
  partner_type: "athlete" | "coach" | "external";
  full_name: string;
  phone: string | null;
  card_number: string | null;
  referral_code: string;
  custom_reward_type: string | null;
  custom_reward_value: number | null;
  is_active: boolean;
}

interface CommissionRow {
  id: string;
  partner_name: string;
  partner_type: string;
  referral_code: string;
  referred_name: string;
  base_tuition_amount: number;
  reward_type: string;
  reward_value: number;
  commission_amount: number;
  settlement_type: "tuition_credit" | "coach_payroll" | "cash_payout";
  status: "earned" | "applied" | "paid" | "void";
  created_at: string;
}

const DEFAULT_SETTINGS: ReferralSettings = {
  is_enabled: true,
  athlete_reward_type: "percent",
  athlete_reward_value: 10,
  coach_reward_type: "percent",
  coach_reward_value: 15,
  external_reward_type: "percent",
  external_reward_value: 10,
  new_member_discount_enabled: true,
  new_member_discount_type: "percent",
  new_member_discount_value: 5,
  max_credit_percent_per_term: 100,
  xp_reward_enabled: false,
  xp_threshold: 500,
  xp_reward_amount: 100000,
};

function formatToman(n: number): string {
  return `${Math.max(0, Math.round(n)).toLocaleString("fa-IR")} تومان`;
}

export default function AdminReferralManager({
  actorProfileId,
}: {
  actorProfileId: string;
}) {
  const [subTab, setSubTab] = useState<SubTab>("settings");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const [settings, setSettings] = useState<ReferralSettings>(DEFAULT_SETTINGS);
  const [partners, setPartners] = useState<PartnerRow[]>([]);
  const [commissions, setCommissions] = useState<CommissionRow[]>([]);

  // فرم تعریف همکار بیرونی (معلم ورزش / مربی سایر رشته‌ها)
  const [extName, setExtName] = useState("");
  const [extPhone, setExtPhone] = useState("");
  const [extCard, setExtCard] = useState("");
  const [extCode, setExtCode] = useState("");
  const [extRewardType, setExtRewardType] = useState<"percent" | "fixed">(
    "percent"
  );
  const [extRewardVal, setExtRewardVal] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/referrals?action=admin&actorProfileId=${encodeURIComponent(
          actorProfileId
        )}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "خطا در دریافت اطلاعات");
      if (data.settings) setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
      setPartners(data.partners || []);
      setCommissions(data.commissions || []);
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در بارگذاری",
      });
    } finally {
      setLoading(false);
    }
  }, [actorProfileId]);

  useEffect(() => {
    if (actorProfileId) void loadData();
  }, [actorProfileId, loadData]);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_settings",
          actorProfileId,
          ...settings,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "خطا در ذخیره تنظیمات");
      setMsg({
        type: "ok",
        text: "تنظیمات طرح مشارکت، تخفیف عضو جدید و پاداش XP با موفقیت ذخیره شد.",
      });
      await loadData();
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در ذخیره",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateExternal(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_external",
          actorProfileId,
          full_name: extName,
          phone: extPhone,
          card_number: extCard,
          referral_code: extCode,
          custom_reward_type: extRewardType,
          custom_reward_value: extRewardVal,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "خطا در ثبت همکار");
      setExtName("");
      setExtPhone("");
      setExtCard("");
      setExtCode("");
      setExtRewardVal("");
      setMsg({
        type: "ok",
        text: "کد معرف اختصاصی برای همکار بیرونی با موفقیت ثبت شد.",
      });
      await loadData();
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در ثبت",
      });
    } finally {
      setSaving(false);
    }
  }

  async function togglePartner(partnerId: string, current: boolean) {
    await fetch("/api/referrals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_partner",
        actorProfileId,
        partnerId,
        isActive: !current,
      }),
    });
    await loadData();
  }

  async function settleCommission(
    commissionId: string,
    status: "paid" | "void"
  ) {
    await fetch("/api/referrals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "settle_commission",
        actorProfileId,
        commissionId,
        status,
        note: status === "paid" ? "تسویه توسط مدیریت" : "ابطال توسط مدیریت",
      }),
    });
    await loadData();
  }

  if (loading) {
    return (
      <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>در حال بارگذاری طرح مشارکت...</span>
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-4">
      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-bold ${
            msg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {msg.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* تب‌های داخلی */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab("settings")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black ${
            subTab === "settings"
              ? "bg-slate-900 text-amber-300"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          <Settings className="h-4 w-4" />
          تنظیمات درصدها، تخفیف و پاداش XP
        </button>
        <button
          type="button"
          onClick={() => setSubTab("partners")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black ${
            subTab === "partners"
              ? "bg-slate-900 text-amber-300"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          <Users className="h-4 w-4" />
          معرف‌ها و همکاران بیرونی ({partners.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab("ledger")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black ${
            subTab === "ledger"
              ? "bg-slate-900 text-amber-300"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
        >
          <Receipt className="h-4 w-4" />
          دفتر کل پورسانت و تسویه ({commissions.length})
        </button>
      </div>

      {/* ۱. تنظیمات */}
      {subTab === "settings" && (
        <form onSubmit={saveSettings} className="space-y-4">
          <label className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 p-3.5 cursor-pointer">
            <div>
              <div className="text-xs font-black text-slate-900">
                فعال بودن کل طرح مشارکت و کیف پول
              </div>
              <div className="text-[11px] text-slate-500">
                فقط برای اولین ثبت‌نام تأییدشده هر عضو جدید اعمال می‌شود
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.is_enabled}
              onChange={(e) =>
                setSettings((s) => ({ ...s, is_enabled: e.target.checked }))
              }
              className="h-4 w-4 accent-rose-800"
            />
          </label>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* ورزشکاران */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
              <div className="text-xs font-black text-slate-900">
                پورسانت ورزشکاران (کسر از شهریه)
              </div>
              <select
                value={settings.athlete_reward_type}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    athlete_reward_type:
                      e.target.value === "fixed" ? "fixed" : "percent",
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
              >
                <option value="percent">درصدی از اولین شهریه (%)</option>
                <option value="fixed">مبلغ ثابت (تومان)</option>
              </select>
              <input
                type="number"
                min={0}
                value={settings.athlete_reward_value}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    athlete_reward_value: Number(e.target.value) || 0,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-black"
              />
            </div>

            {/* مربیان */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
              <div className="text-xs font-black text-slate-900">
                پورسانت مربیان (اضافه به حق‌الزحمه)
              </div>
              <select
                value={settings.coach_reward_type}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    coach_reward_type:
                      e.target.value === "fixed" ? "fixed" : "percent",
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
              >
                <option value="percent">درصدی از اولین شهریه (%)</option>
                <option value="fixed">مبلغ ثابت (تومان)</option>
              </select>
              <input
                type="number"
                min={0}
                value={settings.coach_reward_value}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    coach_reward_value: Number(e.target.value) || 0,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-black"
              />
            </div>

            {/* همکاران بیرونی */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
              <div className="text-xs font-black text-slate-900">
                پورسانت همکاران بیرونی (تسویه نقدی)
              </div>
              <select
                value={settings.external_reward_type}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    external_reward_type:
                      e.target.value === "fixed" ? "fixed" : "percent",
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
              >
                <option value="percent">درصدی از اولین شهریه (%)</option>
                <option value="fixed">مبلغ ثابت (تومان)</option>
              </select>
              <input
                type="number"
                min={0}
                value={settings.external_reward_value}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    external_reward_value: Number(e.target.value) || 0,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-black"
              />
            </div>
          </div>

          {/* تخفیف عضو جدید */}
          <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-4 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <div>
                <div className="text-xs font-black text-slate-900">
                  تخفیف اتوماتیک برای عضو جدید (به‌واسطه استفاده از کد معرف)
                </div>
                <div className="text-[11px] text-slate-600">
                  در اولین پرداخت شهریه عضو جدید، به‌صورت خودکار از مبلغ قابل پرداخت کم می‌شود
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.new_member_discount_enabled}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    new_member_discount_enabled: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-rose-800"
              />
            </label>

            {settings.new_member_discount_enabled && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={settings.new_member_discount_type}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      new_member_discount_type:
                        e.target.value === "fixed" ? "fixed" : "percent",
                    }))
                  }
                  className="rounded-lg border border-amber-300 bg-white px-2.5 py-2 text-xs font-bold"
                >
                  <option value="percent">درصدی (%)</option>
                  <option value="fixed">مبلغ ثابت (تومان)</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={settings.new_member_discount_value}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      new_member_discount_value: Number(e.target.value) || 0,
                    }))
                  }
                  placeholder="مقدار تخفیف"
                  className="rounded-lg border border-amber-300 bg-white px-2.5 py-2 text-xs font-black"
                />
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-slate-600 shrink-0">سقف کسر کیف پول:</span>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    value={settings.max_credit_percent_per_term}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        max_credit_percent_per_term: Number(e.target.value) || 100,
                      }))
                    }
                    className="w-20 rounded-lg border border-amber-300 bg-white px-2 py-2 text-xs font-black"
                  />
                  <span>٪</span>
                </div>
              </div>
            )}
          </div>

          {/* تبدیل خودکار XP به اعتبار پولی کیف پول */}
          <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-4 space-y-3">
            <label className="flex items-center justify-between cursor-pointer">
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-indigo-700 shrink-0" />
                <div>
                  <div className="text-xs font-black text-slate-900">
                    تبدیل خودکار امتیاز XP به اعتبار تخفیف پولی در کیف پول
                  </div>
                  <div className="text-[11px] text-slate-600">
                    بدون کاهش رتبه ورزشکار در تالار ستارگان؛ به ازای رسیدن به هر سقف XP، مبلغ مشخص به کیف پول اضافه می‌شود
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.xp_reward_enabled}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    xp_reward_enabled: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-indigo-700"
              />
            </label>

            {settings.xp_reward_enabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    سقف امتیاز XP (مثلاً هر ۵۰۰ XP)
                  </label>
                  <input
                    type="number"
                    min={10}
                    step={10}
                    value={settings.xp_threshold}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        xp_threshold: Number(e.target.value) || 500,
                      }))
                    }
                    className="w-full rounded-lg border border-indigo-300 bg-white px-3 py-2 text-xs font-black"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    مبلغ اعتبار تخفیف (تومان)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={settings.xp_reward_amount}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        xp_reward_amount: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-lg border border-indigo-300 bg-white px-3 py-2 text-xs font-black"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-5 py-2.5 text-xs font-black disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "در حال ذخیره..." : "ذخیره تنظیمات طرح مشارکت"}</span>
          </button>
        </form>
      )}

      {/* ۲. همکاران بیرونی و کدها */}
      {subTab === "partners" && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateExternal}
            className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3"
          >
            <div className="text-xs font-black text-slate-900">
              تعریف همکار بیرونی (معلم تربیت بدنی / مربی سایر رشته‌ها)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                placeholder="نام و نام خانوادگی همکار *"
                value={extName}
                onChange={(e) => setExtName(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="کد معرف اختصاصی (مثلاً EXT-AHMADI) *"
                value={extCode}
                onChange={(e) => setExtCode(e.target.value.toUpperCase())}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono uppercase"
              />
              <input
                type="tel"
                placeholder="شماره تماس"
                value={extPhone}
                onChange={(e) => setExtPhone(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="شماره کارت جهت تسویه"
                value={extCard}
                onChange={(e) => setExtCard(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <select
                value={extRewardType}
                onChange={(e) =>
                  setExtRewardType(
                    e.target.value === "fixed" ? "fixed" : "percent"
                  )
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="percent">نرخ اختصاصی: درصدی (%)</option>
                <option value="fixed">نرخ اختصاصی: مبلغ ثابت (تومان)</option>
              </select>
              <input
                type="number"
                min={0}
                placeholder="مقدار اختصاصی (خالی = نرخ پیش‌فرض)"
                value={extRewardVal}
                onChange={(e) => setExtRewardVal(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-rose-900 text-amber-300 px-4 py-2 text-xs font-black"
            >
              <Plus className="h-4 w-4" />
              <span>ثبت همکار بیرونی و صدور کد معرف</span>
            </button>
          </form>

          <div className="space-y-2">
            {partners.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-slate-200 p-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-black text-slate-900">
                      {p.full_name}
                    </span>
                    <span className="rounded-md bg-slate-900 text-amber-300 px-2 py-0.5 font-mono text-[11px] font-bold">
                      {p.referral_code}
                    </span>
                    <span className="rounded-md bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-bold">
                      {p.partner_type === "coach"
                        ? "مربی"
                        : p.partner_type === "external"
                        ? "همکار بیرونی"
                        : "ورزشکار"}
                    </span>
                  </div>
                  {(p.phone || p.card_number) && (
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {p.phone ? `تماس: ${p.phone}` : ""}{" "}
                      {p.card_number ? `• کارت: ${p.card_number}` : ""}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void togglePartner(p.id, p.is_active)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                    p.is_active
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  <Power className="h-3.5 w-3.5" />
                  <span>{p.is_active ? "فعال" : "غیرفعال"}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ۳. دفتر کل پورسانت و تسویه */}
      {subTab === "ledger" && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="p-3">معرف (کد)</th>
                <th className="p-3">عضو جدید</th>
                <th className="p-3">شهریه پایه</th>
                <th className="p-3">پورسانت</th>
                <th className="p-3">نوع تسویه</th>
                <th className="p-3">وضعیت</th>
                <th className="p-3">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {commissions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-500">
                    هنوز پورسانتی ثبت نشده است.
                  </td>
                </tr>
              ) : (
                commissions.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="p-3">
                      <div className="font-black text-slate-900">
                        {c.partner_name}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        {c.referral_code}
                      </div>
                    </td>
                    <td className="p-3 font-bold text-slate-800">
                      {c.referred_name}
                    </td>
                    <td className="p-3 text-slate-600">
                      {formatToman(c.base_tuition_amount)}
                    </td>
                    <td className="p-3 font-black text-emerald-800">
                      {formatToman(c.commission_amount)}
                    </td>
                    <td className="p-3 text-[11px]">
                      {c.settlement_type === "coach_payroll"
                        ? "حق‌الزحمه مربی"
                        : c.settlement_type === "cash_payout"
                        ? "تسویه نقدی بیرونی"
                        : "اعتبار شهریه"}
                    </td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          c.status === "earned"
                            ? "bg-amber-100 text-amber-900"
                            : c.status === "paid" || c.status === "applied"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {c.status === "earned"
                          ? "در انتظار اعمال/تسویه"
                          : c.status === "applied"
                          ? "کسر از شهریه"
                          : c.status === "paid"
                          ? "تسویه شده"
                          : "باطل"}
                      </span>
                    </td>
                    <td className="p-3">
                      {c.status === "earned" && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void settleCommission(c.id, "paid")}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1 text-[10px] font-bold"
                          >
                            <Check className="h-3 w-3" />
                            تسویه
                          </button>
                          <button
                            type="button"
                            onClick={() => void settleCommission(c.id, "void")}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 px-2 py-1 text-[10px] font-bold"
                          >
                            <XCircle className="h-3 w-3" />
                            ابطال
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
