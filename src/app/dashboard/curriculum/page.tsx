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
