"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Lightbulb,
  BookOpen,
  Apple,
  Sparkles,
  MessageSquareHeart,
  Sliders,
  Plus,
  Trash2,
  Edit3,
  Power,
  RefreshCw,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
} from "lucide-react";

type ContentType =
  | "weekly_term"
  | "nutrition_tip"
  | "motivational_quote"
  | "coach_feedback_preset";

type ToneType = "positive" | "attention" | "health" | "neutral";

interface ContentItem {
  id: string;
  content_type: ContentType;
  title: string;
  subtitle: string | null;
  body: string;
  tone: ToneType;
  target_level_id: number | null;
  sort_order: number;
  is_active: boolean;
  usage_count?: number;
}

interface EngagementSettings {
  show_streak: boolean;
  show_rank: boolean;
  show_badges: boolean;
  show_feedback: boolean;
  show_weekly_term: boolean;
  show_nutrition_tips: boolean;
  show_daily_quote: boolean;
  badge_streak_target: number;
  badge_high_score_min: number;
  badge_high_score_count: number;
  badge_attendance_target: number;
  badge_bonus_xp: number;
}

const DEFAULT_SETTINGS: EngagementSettings = {
  show_streak: true,
  show_rank: true,
  show_badges: true,
  show_feedback: true,
  show_weekly_term: true,
  show_nutrition_tips: true,
  show_daily_quote: true,
  badge_streak_target: 3,
  badge_high_score_min: 4,
  badge_high_score_count: 2,
  badge_attendance_target: 5,
  badge_bonus_xp: 25,
};

const TABS: {
  key: ContentType | "settings";
  label: string;
  icon: React.ReactNode;
}[] = [
  {
    key: "coach_feedback_preset",
    label: "پیام‌های بازخورد مربی",
    icon: <MessageSquareHeart className="h-4 w-4 shrink-0" />,
  },
  {
    key: "motivational_quote",
    label: "جملات انگیزشی",
    icon: <Sparkles className="h-4 w-4 shrink-0" />,
  },
  {
    key: "weekly_term",
    label: "اصطلاحات هفته",
    icon: <BookOpen className="h-4 w-4 shrink-0" />,
  },
  {
    key: "nutrition_tip",
    label: "نکات تغذیه",
    icon: <Apple className="h-4 w-4 shrink-0" />,
  },
  {
    key: "settings",
    label: "نمایش و مدال‌ها",
    icon: <Sliders className="h-4 w-4 shrink-0" />,
  },
];

const EMPTY_FORM = {
  title: "",
  subtitle: "",
  body: "",
  tone: "neutral" as ToneType,
  target_level_id: "all",
  sort_order: "1",
};

function getFieldLabels(type: ContentType) {
  switch (type) {
    case "weekly_term":
      return {
        titlePh: "اصطلاح انگلیسی (مثلاً Pick & Roll)",
        subtitlePh: "معادل فارسی (مثلاً پیک اند رول)",
        bodyPh: "توضیح کوتاه و کاربردی در زمین...",
      };
    case "nutrition_tip":
      return {
        titlePh: "برچسب کوتاه (مثلاً قبل تمرین)",
        subtitlePh: "",
        bodyPh: "متن نکته تغذیه یا ریکاوری...",
      };
    case "motivational_quote":
      return {
        titlePh: "موضوع یا گوینده (مثلاً پشتکار)",
        subtitlePh: "",
        bodyPh: "متن جمله انگیزشی کوتاه...",
      };
    case "coach_feedback_preset":
      return {
        titlePh: "عنوان دکمه تک‌لمسی مربی (مثلاً تمرکز عالی)",
        subtitlePh: "",
        bodyPh: "متن کامل بازخوردی که در کارنامه ورزشکار نمایش داده می‌شود...",
      };
  }
}

export default function AdminEngagementContentManager({
  actorProfileId,
}: {
  actorProfileId: string;
}) {
  const [activeTab, setActiveTab] = useState<ContentType | "settings">(
    "coach_feedback_preset"
  );
  const [contents, setContents] = useState<ContentItem[]>([]);
  const [settings, setSettings] = useState<EngagementSettings>(DEFAULT_SETTINGS);
  const [totalAwards, setTotalAwards] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/athlete/engagement-content?mode=admin&actorProfileId=${encodeURIComponent(
          actorProfileId
        )}`,
        { cache: "no-store" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data?.error || "خطا در دریافت محتوای پنل ورزشکار.",
        });
        return;
      }
      if (Array.isArray(data.contents)) {
        setContents(data.contents as ContentItem[]);
      }
      if (data.settings) {
        setSettings({ ...DEFAULT_SETTINGS, ...data.settings });
      }
      setTotalAwards(Number(data.total_awarded_badges || 0));
    } catch {
      setFeedback({ type: "err", text: "خطا در ارتباط با سرور." });
    } finally {
      setLoading(false);
    }
  }, [actorProfileId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const currentItems = useMemo(() => {
    if (activeTab === "settings") return [];
    return contents.filter((c) => c.content_type === activeTab);
  }, [contents, activeTab]);

  function resetForm() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      tone:
        activeTab === "nutrition_tip"
          ? "health"
          : activeTab === "motivational_quote" ||
            activeTab === "coach_feedback_preset"
          ? "positive"
          : "neutral",
      sort_order: String(currentItems.length + 1),
    });
  }

  function startEdit(item: ContentItem) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      subtitle: item.subtitle || "",
      body: item.body,
      tone: item.tone,
      target_level_id:
        item.target_level_id !== null ? String(item.target_level_id) : "all",
      sort_order: String(item.sort_order),
    });
    setFeedback(null);
  }

  async function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    if (activeTab === "settings") return;
    if (!form.title.trim() || !form.body.trim()) {
      setFeedback({ type: "err", text: "عنوان و متن اصلی الزامی هستند." });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/athlete/engagement-content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: editingId ? "update_content" : "create_content",
          id: editingId ?? undefined,
          content_type: activeTab,
          title: form.title.trim(),
          subtitle: activeTab === "weekly_term" ? form.subtitle.trim() : null,
          body: form.body.trim(),
          tone: form.tone,
          target_level_id:
            form.target_level_id === "all" ? null : Number(form.target_level_id),
          sort_order: Math.max(0, Number(form.sort_order) || 0),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ذخیره.");

      setFeedback({
        type: "ok",
        text: editingId
          ? "محتوا با موفقیت ویرایش شد."
          : "آیتم جدید با موفقیت اضافه و فعال شد.",
      });
      setEditingId(null);
      setForm(EMPTY_FORM);
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در ذخیره محتوا.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(item: ContentItem) {
    setFeedback(null);
    const res = await fetch("/api/athlete/engagement-content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actorProfileId,
        action: "update_content",
        id: item.id,
        is_active: !item.is_active,
      }),
    });
    if (res.ok) {
      setContents((prev) =>
        prev.map((c) =>
          c.id === item.id ? { ...c, is_active: !c.is_active } : c
        )
      );
    }
  }

  async function handleDelete(itemId: string) {
    if (
      !window.confirm(
        "این مورد حذف شود؟ (بازخوردهای قبلی ثبت‌شده در کارنامه ورزشکاران حفظ خواهد شد.)"
      )
    ) {
      return;
    }
    setFeedback(null);
    const res = await fetch("/api/athlete/engagement-content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        actorProfileId,
        action: "delete_content",
        id: itemId,
      }),
    });
    if (res.ok) {
      setContents((prev) => prev.filter((c) => c.id !== itemId));
      if (editingId === itemId) resetForm();
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/athlete/engagement-content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "update_settings",
          settings,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در ذخیره تنظیمات.");

      setFeedback({
        type: "ok",
        text: `تنظیمات ذخیره شد و مدال‌ها همگام‌سازی شدند (${Number(
          data.newly_awarded || 0
        ).toLocaleString("fa-IR")} مدال جدید).`,
      });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در ذخیره تنظیمات.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncBadges() {
    setSyncing(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/athlete/engagement-content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorProfileId,
          action: "sync_badges",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "خطا در همگام‌سازی مدال‌ها.");
      setFeedback({
        type: "ok",
        text: `بازمحاسبه انجام شد: ${Number(
          data.newly_awarded || 0
        ).toLocaleString("fa-IR")} مدال جدید به ورزشکاران تعلق گرفت.`,
      });
      await loadData();
    } catch (err: unknown) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "خطا در همگام‌سازی مدال‌ها.",
      });
    } finally {
      setSyncing(false);
    }
  }

  const labels = activeTab !== "settings" ? getFieldLabels(activeTab) : null;

  return (
    <div dir="rtl" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <Lightbulb className="h-5 w-5 text-amber-600 shrink-0" />
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900">
              مدیریت محتوای انگیزشی، آموزشی و بازخورد مربی
            </h3>
            <p className="text-[11px] text-slate-500">
              مدال‌های اعطاشده تا امروز:{" "}
              <strong>{totalAwards.toLocaleString("fa-IR")}</strong> • تغییرات
              به‌صورت زنده در پنل مربی و ورزشکار اعمال می‌شوند
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-2xl bg-slate-100 p-1.5">
        {TABS.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setActiveTab(t.key);
                setEditingId(null);
                setForm(EMPTY_FORM);
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black transition ${
                active
                  ? "bg-slate-900 text-amber-300 shadow-sm"
                  : "text-slate-700 hover:bg-white"
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-bold ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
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

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>در حال بارگذاری...</span>
        </div>
      ) : activeTab === "settings" ? (
        <form
          onSubmit={handleSaveSettings}
          className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-4"
        >
          <div className="space-y-2">
            <h4 className="text-xs font-black text-slate-900">
              نمایش بخش‌ها در پنل ورزشکار:
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              {(
                [
                  ["show_streak", "زنجیره حضور متوالی (🔥)"],
                  ["show_rank", "رتبه در کلاس (🏆)"],
                  ["show_badges", "مدال‌های افتخار (🏅)"],
                  ["show_daily_quote", "جمله انگیزشی روزانه"],
                  ["show_feedback", "بازخورد جلسات مربیان"],
                  ["show_weekly_term", "اصطلاح بسکتبالی هفته"],
                  ["show_nutrition_tips", "نکات تغذیه و ریکاوری"],
                ] as [keyof EngagementSettings, string][]
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3 py-2.5 font-bold cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(settings[key])}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        [key]: e.target.checked,
                      }))
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3">
            <h4 className="text-xs font-black text-slate-900">
              حدنصاب اعطای خودکار مدال‌ها:
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  نظم آهنین (جلسه متوالی)
                </label>
                <input
                  type="number"
                  min={1}
                  value={settings.badge_streak_target}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      badge_streak_target: Number(e.target.value) || 1,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-black text-center"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  حداقل نمره ستاره یادگیری
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={settings.badge_high_score_min}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      badge_high_score_min: Number(e.target.value) || 4,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-black text-center"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  تعداد جلسات با نمره بالا
                </label>
                <input
                  type="number"
                  min={1}
                  value={settings.badge_high_score_count}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      badge_high_score_count: Number(e.target.value) || 1,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-black text-center"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  ثابت‌قدم (تعداد حضور کل)
                </label>
                <input
                  type="number"
                  min={1}
                  value={settings.badge_attendance_target}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      badge_attendance_target: Number(e.target.value) || 1,
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-black text-center"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  امتیاز نمایشی هر مدال (XP)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.badge_bonus_xp}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      badge_bonus_xp: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-black text-center"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2.5 text-xs font-black transition disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>ذخیره تنظیمات و بروزرسانی مدال‌ها</span>
            </button>

            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncBadges()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 px-4 py-2.5 text-xs font-black transition disabled:opacity-60"
            >
              {syncing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              <span>بازمحاسبه فوری مدال همه ورزشکاران</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveItem}
            className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-slate-900">
                {editingId ? "ویرایش مورد انتخاب‌شده" : "افزودن مورد جدید"}
              </h4>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>انصراف</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                placeholder={labels?.titlePh}
                value={form.title}
                onChange={(e) =>
                  setForm((f) => ({ ...f, title: e.target.value }))
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-rose-800"
              />
              {activeTab === "weekly_term" && (
                <input
                  type="text"
                  placeholder={labels?.subtitlePh}
                  value={form.subtitle}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, subtitle: e.target.value }))
                  }
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold outline-none focus:border-rose-800"
                />
              )}
            </div>

            <textarea
              rows={2}
              required
              placeholder={labels?.bodyPh}
              value={form.body}
              onChange={(e) =>
                setForm((f) => ({ ...f, body: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-rose-800"
            />

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <select
                value={form.target_level_id}
                onChange={(e) =>
                  setForm((f) => ({ ...f, target_level_id: e.target.value }))
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
              >
                <option value="all">همه سطوح</option>
                <option value="1">فقط سطح ۱</option>
                <option value="2">فقط سطح ۲</option>
                <option value="3">فقط سطح ۳</option>
                <option value="4">فقط سطح ۴</option>
                <option value="5">فقط سطح ۵</option>
              </select>

              {activeTab === "coach_feedback_preset" && (
                <select
                  value={form.tone}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, tone: e.target.value as ToneType }))
                  }
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                >
                  <option value="positive">تشویقی (سبز)</option>
                  <option value="attention">نیاز به تمرین (زرد)</option>
                  <option value="health">تغذیه/ریکاوری (آبی)</option>
                  <option value="neutral">عادی (خاکستری)</option>
                </select>
              )}

              <input
                type="number"
                min={0}
                placeholder="ترتیب نمایش"
                value={form.sort_order}
                onChange={(e) =>
                  setForm((f) => ({ ...f, sort_order: e.target.value }))
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold text-center"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-rose-900 text-white px-4 py-2 text-xs font-black transition disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>{editingId ? "ذخیره تغییرات" : "افزودن به لیست"}</span>
            </button>
          </form>

          {currentItems.length === 0 ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 text-center text-xs text-slate-500">
              موردی در این بخش ثبت نشده است.
            </div>
          ) : (
            <div className="space-y-2">
              {currentItems.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-3.5 flex flex-wrap items-start justify-between gap-3 ${
                    item.is_active
                      ? "bg-white border-slate-200"
                      : "bg-slate-50 border-slate-200 opacity-70"
                  }`}
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-black text-slate-900">
                        {item.title}
                        {item.subtitle ? ` — ${item.subtitle}` : ""}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                          item.is_active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {item.is_active ? "فعال" : "غیرفعال"}
                      </span>
                      {item.target_level_id && (
                        <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-black">
                          سطح {item.target_level_id.toLocaleString("fa-IR")}
                        </span>
                      )}
                      {activeTab === "coach_feedback_preset" && (
                        <span className="rounded-full bg-sky-100 text-sky-900 px-2 py-0.5 text-[10px] font-black">
                          {(item.usage_count ?? 0).toLocaleString("fa-IR")} بار
                          استفاده‌شده
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] leading-5 text-slate-600">
                      {item.body}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 p-2 transition"
                      title="ویرایش"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(item)}
                      className={`rounded-xl p-2 border transition ${
                        item.is_active
                          ? "bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100"
                          : "bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100"
                      }`}
                      title={item.is_active ? "غیرفعال‌سازی" : "فعال‌سازی"}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      className="rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 p-2 transition"
                      title="حذف"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
