"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  ArrowRight,
  BookOpen,
  Activity,
  Dumbbell,
  Plus,
  Trash2,
  Power,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

type CurriculumItem = {
  id: string;
  level_id: number;
  category: string;
  title: string;
  weight: number;
  is_active: boolean;
};

type FitnessTest = {
  id: string;
  title: string;
  category: string;
  unit: string;
  better_direction: "higher" | "lower";
  is_active: boolean;
};

type HomeDrill = {
  id: string;
  title: string;
  instructions: string | null;
  video_url: string | null;
  xp_reward: number;
  is_active: boolean;
};

export default function CurriculumManagerPage() {
  const [activeTab, setActiveTab] = useState<"curriculum" | "fitness" | "drills">("fitness");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // داده‌ها
  const [items, setItems] = useState<CurriculumItem[]>([]);
  const [tests, setTests] = useState<FitnessTest[]>([]);
  const [drills, setDrills] = useState<HomeDrill[]>([]);

  // فرم افزودن سرفصل
  const [newLevelId, setNewLevelId] = useState(1);
  const [newItemCat, setNewItemCat] = useState("dribbling");
  const [newItemTitle, setNewItemTitle] = useState("");
  const [newItemWeight, setNewItemWeight] = useState("1.0");

  // فرم افزودن تست آمادگی جسمانی
  const [newTestTitle, setNewTestTitle] = useState("");
  const [newTestCat, setNewTestCat] = useState("agility");
  const [newTestUnit, setNewTestUnit] = useState("ثانیه");
  const [newTestDir, setNewTestDir] = useState<"higher" | "lower">("lower");

  // فرم افزودن تکلیف خانگی
  const [newDrillTitle, setNewDrillTitle] = useState("");
  const [newDrillInstructions, setNewDrillInstructions] = useState("");
  const [newDrillVideo, setNewDrillVideo] = useState("");
  const [newDrillXp, setNewDrillXp] = useState("20");

  async function loadAllData() {
    setLoading(true);
    const [curRes, fitRes, drlRes] = await Promise.all([
      supabase.from("curriculum_items").select("*").order("level_id").order("created_at", { ascending: false }),
      supabase.from("fitness_test_definitions").select("*").order("created_at", { ascending: false }),
      supabase.from("home_drills").select("*").order("created_at", { ascending: false }),
    ]);

    if (curRes.data) setItems(curRes.data);
    if (fitRes.data) setTests(fitRes.data);
    if (drlRes.data) setDrills(drlRes.data);
    setLoading(false);
  }

  useEffect(() => {
    loadAllData();
  }, []);

  function showToast(type: "success" | "error", text: string) {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 4000);
  }

  // --- عملیات سرفصل‌ها ---
  async function handleAddCurriculum(e: React.FormEvent) {
    e.preventDefault();
    if (!newItemTitle.trim()) return;
    const { error } = await supabase.from("curriculum_items").insert({
      level_id: newLevelId,
      category: newItemCat,
      title: newItemTitle.trim(),
      weight: Number(newItemWeight) || 1.0,
    });
    if (error) return showToast("error", "خطا در ثبت سرفصل جدید.");
    setNewItemTitle("");
    showToast("success", "سرفصل جدید با موفقیت اضافه شد.");
    loadAllData();
  }

  // --- عملیات تست‌های جسمانی ---
  async function handleAddTest(e: React.FormEvent) {
    e.preventDefault();
    if (!newTestTitle.trim() || !newTestUnit.trim()) return;
    const { error } = await supabase.from("fitness_test_definitions").insert({
      title: newTestTitle.trim(),
      category: newTestCat,
      unit: newTestUnit.trim(),
      better_direction: newTestDir,
    });
    if (error) return showToast("error", "خطا در ثبت تست جدید.");
    setNewTestTitle("");
    showToast("success", "تست آمادگی جسمانی جدید اضافه شد.");
    loadAllData();
  }

  // --- عملیات تکالیف خانگی ---
  async function handleAddDrill(e: React.FormEvent) {
    e.preventDefault();
    if (!newDrillTitle.trim()) return;
    const { error } = await supabase.from("home_drills").insert({
      title: newDrillTitle.trim(),
      instructions: newDrillInstructions.trim() || null,
      video_url: newDrillVideo.trim() || null,
      xp_reward: Number(newDrillXp) || 20,
    });
    if (error) return showToast("error", "خطا در ثبت تکلیف خانگی.");
    setNewDrillTitle("");
    setNewDrillInstructions("");
    setNewDrillVideo("");
    showToast("success", "تکلیف خانگی جدید به بانک تمرین‌ها اضافه شد.");
    loadAllData();
  }

  // --- تغییر وضعیت فعال/غیرفعال (حذف امن) ---
  async function toggleActive(
    table: "curriculum_items" | "fitness_test_definitions" | "home_drills",
    id: string,
    currentStatus: boolean
  ) {
    const { error } = await supabase
      .from(table)
      .update({ is_active: !currentStatus })
      .eq("id", id);
    if (error) return showToast("error", "خطا در تغییر وضعیت.");
    showToast("success", currentStatus ? "مورد غیرفعال شد (سوابق قبلی حفظ شدند)." : "مورد دوباره فعال شد.");
    loadAllData();
  }

  // --- حذف کامل ---
  async function handleDelete(
    table: "curriculum_items" | "fitness_test_definitions" | "home_drills",
    id: string,
    title: string
  ) {
    const ok = window.confirm(
      `آیا از حذف کامل «${title}» مطمئن هستید؟\nتوجه: اگر قبلاً رکوردی برای این مورد ثبت شده باشد، آن رکوردها نیز حذف می‌شوند. برای حفظ سوابق از دکمه غیرفعال‌سازی استفاده کنید.`
    );
    if (!ok) return;

    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) return showToast("error", "خطا در حذف مورد.");
    showToast("success", "با موفقیت حذف شد.");
    loadAllData();
  }

  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      {/* هدر */}
      <header className="bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 text-white px-4 py-5 shadow-md">
        <div className="mx-auto max-w-4xl flex items-center justify-between">
          <div>
            <h1 className="text-lg sm:text-xl font-black">تنظیمات متد آموزشی و ارزیابی</h1>
            <p className="text-xs text-slate-300 mt-0.5">
              مدیریت سرفصل‌های سطوح، تست‌های آمادگی جسمانی و بانک تکالیف خانگی
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold transition"
          >
            <ArrowRight className="h-4 w-4" />
            <span>بازگشت</span>
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 mt-5 space-y-5">
        {/* پیام وضعیت */}
        {message && (
          <div
            className={`flex items-center gap-2 rounded-2xl p-3.5 text-xs font-bold border ${
              message.type === "success"
                ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                : "bg-rose-50 text-rose-900 border-rose-200"
            }`}
          >
            {message.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        {/* تب‌ها */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1.5 shadow-sm border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab("fitness")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              activeTab === "fitness"
                ? "bg-rose-900 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Activity className="h-4 w-4" />
            <span>تست‌های جسمانی</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("drills")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              activeTab === "drills"
                ? "bg-rose-900 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Dumbbell className="h-4 w-4" />
            <span>تکالیف خانگی</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("curriculum")}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              activeTab === "curriculum"
                ? "bg-rose-900 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>سرفصل سطوح</span>
          </button>
        </div>

        {/* ================= تب ۱: تست‌های آمادگی جسمانی ================= */}
        {activeTab === "fitness" && (
          <div className="space-y-4">
            <form
              onSubmit={handleAddTest}
              className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3"
            >
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <Plus className="h-4 w-4 text-rose-800" />
                افزودن تست آمادگی جسمانی جدید
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="عنوان تست (مثلاً: تست چابکی T-Test)"
                  value={newTestTitle}
                  onChange={(e) => setNewTestTitle(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
                />
                <input
                  type="text"
                  required
                  placeholder="واحد اندازه‌گیری (ثانیه، سانتی‌متر، تعداد)"
                  value={newTestUnit}
                  onChange={(e) => setNewTestUnit(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
                />
                <select
                  value={newTestCat}
                  onChange={(e) => setNewTestCat(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800 bg-white"
                >
                  <option value="agility">چابکی (Agility)</option>
                  <option value="speed">سرعت (Speed)</option>
                  <option value="power">توان و پرش (Power)</option>
                  <option value="endurance">استقامت (Endurance)</option>
                  <option value="flexibility">انعطاف‌پذیری (Flexibility)</option>
                </select>
                <select
                  value={newTestDir}
                  onChange={(e) => setNewTestDir(e.target.value as "higher" | "lower")}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800 bg-white"
                >
                  <option value="lower">عدد کمتر بهتر است (مثل زمان دویدن)</option>
                  <option value="higher">عدد بیشتر بهتر است (مثل ارتفاع پرش)</option>
                </select>
              </div>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-2.5 text-xs font-bold text-white transition"
              >
                ذخیره تست جدید
              </button>
            </form>

            <div className="space-y-2.5">
              {loading ? (
                <p className="text-center text-xs text-slate-400 py-6">در حال بارگذاری...</p>
              ) : (
                tests.map((t) => (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                      t.is_active
                        ? "bg-white border-slate-200"
                        : "bg-slate-100/80 border-slate-200 opacity-60"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">{t.title}</span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                          واحد: {t.unit}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {t.better_direction === "lower" ? "کمتر = بهتر" : "بیشتر = بهتر"} | وضعیت:{" "}
                        {t.is_active ? "فعال" : "غیرفعال"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleActive("fitness_test_definitions", t.id, t.is_active)}
                        title={t.is_active ? "غیرفعال‌سازی امن" : "فعال‌سازی مجدد"}
                        className="rounded-xl bg-slate-100 hover:bg-amber-100 p-2 text-slate-700 transition"
                      >
                        <Power className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete("fitness_test_definitions", t.id, t.title)}
                        title="حذف کامل"
                        className="rounded-xl bg-rose-50 hover:bg-rose-100 p-2 text-rose-700 transition"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ================= تب ۲: تکالیف خانگی ================= */}
        {activeTab === "drills" && (
          <div className="space-y-4">
            <form
              onSubmit={handleAddDrill}
              className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3"
            >
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <Plus className="h-4 w-4 text-rose-800" />
                افزودن تکلیف خانگی به بانک تمرین‌ها
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="عنوان تمرین (مثلاً: ۵ دقیقه دریبل قدرتی)"
                  value={newDrillTitle}
                  onChange={(e) => setNewDrillTitle(e.target.value)}
                  className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
                />
                <input
                  type="number"
                  required
                  placeholder="امتیاز XP (مثلاً 20)"
                  value={newDrillXp}
                  onChange={(e) => setNewDrillXp(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
                />
              </div>
              <textarea
                rows={2}
                placeholder="توضیحات و تعداد ست/تکرار (اختیاری)"
                value={newDrillInstructions}
                onChange={(e) => setNewDrillInstructions(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
              />
              <input
                type="url"
                placeholder="لینک ویدیوی آموزشی (اختیاری)"
                value={newDrillVideo}
                onChange={(e) => setNewDrillVideo(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
              />
              <button
                type="submit"
                className="rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-2.5 text-xs font-bold text-white transition"
              >
                ذخیره تکلیف جدید
              </button>
            </form>

            <div className="space-y-2.5">
              {drills.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-6">هنوز تکلیفی ثبت نشده است.</p>
              ) : (
                drills.map((d) => (
                  <div
                    key={d.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                      d.is_active
                        ? "bg-white border-slate-200"
                        : "bg-slate-100/80 border-slate-200 opacity-60"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900">{d.title}</span>
                        <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                          +{d.xp_reward} XP
                        </span>
                      </div>
                      {d.instructions && (
                        <p className="text-xs text-slate-500 mt-1">{d.instructions}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleActive("home_drills", d.id, d.is_active)}
                        title={d.is_active ? "غیرفعال‌سازی امن" : "فعال‌سازی مجدد"}
                        className="rounded-xl bg-slate-100 hover:bg-amber-100 p-2 text-slate-700 transition"
                      >
                        <Power className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete("home_drills", d.id, d.title)}
                        title="حذف کامل"
                        className="rounded-xl bg-rose-50 hover:bg-rose-100 p-2 text-rose-700 transition"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ================= تب ۳: سرفصل‌های سطوح ================= */}
        {activeTab === "curriculum" && (
          <div className="space-y-4">
            <form
              onSubmit={handleAddCurriculum}
              className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3"
            >
              <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                <Plus className="h-4 w-4 text-rose-800" />
                افزودن ریزسرفصل آموزشی به سطوح
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={newLevelId}
                  onChange={(e) => setNewLevelId(Number(e.target.value))}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800 bg-white"
                >
                  <option value={1}>سطح ۱ (پایه)</option>
                  <option value={2}>سطح ۲ (مهارت‌های فردی)</option>
                  <option value={3}>سطح ۳ (اجرا تحت فشار)</option>
                  <option value={4}>سطح ۴ (تاکتیک و هوش بازی)</option>
                </select>
                <select
                  value={newItemCat}
                  onChange={(e) => setNewItemCat(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800 bg-white"
                >
                  <option value="dribbling">دریبلینگ و کنترل توپ</option>
                  <option value="footwork">فوت‌ورک و Rip & Rock</option>
                  <option value="shooting">شوت</option>
                  <option value="finishing">فینیشینگ و لی‌آپ</option>
                  <option value="defense">دفاع</option>
                  <option value="iq">هوش بازی</option>
                </select>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  placeholder="ضریب اهمیت (مثلاً 1)"
                  value={newItemWeight}
                  onChange={(e) => setNewItemWeight(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
                />
              </div>
              <input
                type="text"
                required
                placeholder="عنوان دقیق سرفصل (مثلاً: حرکت تهاجمی Rip & Rock)"
                value={newItemTitle}
                onChange={(e) => setNewItemTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
              />
              <button
                type="submit"
                className="rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-2.5 text-xs font-bold text-white transition"
              >
                ذخیره سرفصل جدید
              </button>
            </form>

            <div className="space-y-2.5">
              {items.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-6">هنوز سرفصلی ثبت نشده است.</p>
              ) : (
                items.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                      item.is_active
                        ? "bg-white border-slate-200"
                        : "bg-slate-100/80 border-slate-200 opacity-60"
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                          سطح {item.level_id}
                        </span>
                        <span className="text-sm font-extrabold text-slate-900">{item.title}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        دسته: {item.category} | ضریب: {item.weight} | وضعیت:{" "}
                        {item.is_active ? "فعال" : "غیرفعال"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleActive("curriculum_items", item.id, item.is_active)}
                        title={item.is_active ? "غیرفعال‌سازی امن" : "فعال‌سازی مجدد"}
                        className="rounded-xl bg-slate-100 hover:bg-amber-100 p-2 text-slate-700 transition"
                      >
                        <Power className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete("curriculum_items", item.id, item.title)}
                        title="حذف کامل"
                        className="rounded-xl bg-rose-50 hover:bg-rose-100 p-2 text-rose-700 transition"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
