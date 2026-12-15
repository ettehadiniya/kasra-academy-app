"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  ArrowRight,
  Headphones,
  Upload,
  Link2,
  Trash2,
  Power,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

type PodcastRow = {
  id: string;
  title: string;
  category: string;
  description: string | null;
  audio_url: string;
  duration_label: string | null;
  is_active: boolean;
  created_at: string;
};

export default function AdminPodcastsPage() {
  const [podcasts, setPodcasts] = useState<PodcastRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // فرم ثبت پادکست
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("مهارت‌های فردی");
  const [duration, setDuration] = useState("");
  const [description, setDescription] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [audioFile, setAudioFile] = useState<File | null>(null);

  function showToast(type: "success" | "error", text: string) {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 4000);
  }

  async function loadPodcasts() {
    setLoading(true);
    const { data } = await supabase
      .from("educational_podcasts")
      .select("*")
      .order("created_at", { ascending: false });
    if (data) setPodcasts(data as PodcastRow[]);
    setLoading(false);
  }

  useEffect(() => {
    loadPodcasts();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    if (!audioFile && !audioUrl.trim()) {
      return showToast("error", "لطفاً یک فایل صوتی انتخاب کنید یا لینک پادکست را وارد نمایید.");
    }

    setSaving(true);
    let finalUrl = audioUrl.trim();

    // اگر فایل صوتی انتخاب شده باشد، ابتدا در Supabase Storage آپلود می‌شود
    if (audioFile) {
      const ext = audioFile.name.split(".").pop() || "mp3";
      const fileName = `podcast-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("podcasts")
        .upload(fileName, audioFile, { upsert: false });

      if (uploadError) {
        setSaving(false);
        return showToast("error", "خطا در آپلود فایل صوتی: " + uploadError.message);
      }

      const { data: pubData } = supabase.storage.from("podcasts").getPublicUrl(fileName);
      finalUrl = pubData.publicUrl;
    }

    const { error } = await supabase.from("educational_podcasts").insert({
      title: title.trim(),
      category,
      duration_label: duration.trim() || null,
      description: description.trim() || null,
      audio_url: finalUrl,
    });

    setSaving(false);
    if (error) return showToast("error", "خطا در ذخیره پادکست: " + error.message);

    setTitle("");
    setDuration("");
    setDescription("");
    setAudioUrl("");
    setAudioFile(null);
    showToast("success", "پادکست آموزشی با موفقیت منتشر شد.");
    loadPodcasts();
  }

  async function toggleActive(id: string, current: boolean) {
    const { error } = await supabase
      .from("educational_podcasts")
      .update({ is_active: !current })
      .eq("id", id);
    if (!error) {
      showToast("success", current ? "پادکست از صفحه اصلی پنهان شد." : "پادکست فعال شد.");
      loadPodcasts();
    }
  }

  async function handleDelete(id: string, itemTitle: string) {
    if (!window.confirm(`آیا از حذف پادکست «${itemTitle}» مطمئن هستید؟`)) return;
    const { error } = await supabase.from("educational_podcasts").delete().eq("id", id);
    if (!error) {
      showToast("success", "پادکست با موفقیت حذف شد.");
      loadPodcasts();
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      <header className="bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 text-white px-4 py-5 shadow-md">
        <div className="mx-auto max-w-4xl flex items-center justify-between">
          <div>
            <h1 className="text-lg sm:text-xl font-black flex items-center gap-2">
              <Headphones className="h-5 w-5 text-amber-300" />
              مدیریت پادکست‌های آموزشی
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              ارسال و مدیریت فایل‌های صوتی آموزشی برای نمایش در صفحه اصلی سایت
            </p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold transition"
          >
            <ArrowRight className="h-4 w-4" />
            <span>داشبورد</span>
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 mt-5 space-y-5">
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

        {/* فرم ارسال پادکست جدید */}
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-white p-5 shadow-sm border border-slate-200 space-y-3.5"
        >
          <h2 className="text-sm font-black text-slate-900">انتشار پادکست جدید</h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="عنوان پادکست (مثلاً: تغذیه قبل از تمرین)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white outline-none focus:border-rose-800"
            >
              <option value="مهارت‌های فردی">مهارت‌های فردی</option>
              <option value="تغذیه ورزشی">تغذیه ورزشی</option>
              <option value="روانشناسی و انگیزه">روانشناسی و انگیزه</option>
              <option value="راهنمای والدین">راهنمای والدین</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="مدت زمان (مثلاً: ۶ دقیقه)"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
            />
            <input
              type="text"
              placeholder="توضیح کوتاه درباره محتوای پادکست..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="flex items-center justify-center gap-2 cursor-pointer rounded-xl border-2 border-dashed border-slate-300 hover:border-rose-800 bg-slate-50 p-3 text-xs font-bold text-slate-700 transition">
              <Upload className="h-4 w-4 text-rose-800" />
              <span>{audioFile ? audioFile.name : "آپلود مستقیم فایل صوتی (MP3 / M4A)"}</span>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 bg-white">
              <Link2 className="h-4 w-4 text-slate-400 shrink-0" />
              <input
                type="url"
                placeholder="یا لینک مستقیم پادکست (اسپاتیفای، کست‌باکس...)"
                value={audioUrl}
                onChange={(e) => setAudioUrl(e.target.value)}
                className="w-full text-xs outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-rose-900 hover:bg-rose-800 px-6 py-2.5 text-xs font-bold text-white transition disabled:opacity-60"
          >
            {saving ? "در حال آپلود و انتشار..." : "انتشار پادکست در صفحه اصلی"}
          </button>
        </form>

        {/* لیست پادکست‌های منتشرشده */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-black text-slate-900 px-1">
            پادکست‌های ثبت‌شده ({podcasts.length})
          </h2>
          {loading ? (
            <p className="text-center text-xs text-slate-400 py-6">در حال بارگذاری...</p>
          ) : podcasts.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-6">هنوز پادکستی منتشر نشده است.</p>
          ) : (
            podcasts.map((p) => (
              <div
                key={p.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border p-4 transition ${
                  p.is_active ? "bg-white border-slate-200" : "bg-slate-100 border-slate-200 opacity-60"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                      {p.category}
                    </span>
                    <span className="text-sm font-extrabold text-slate-900">{p.title}</span>
                    {p.duration_label && (
                      <span className="text-[11px] text-slate-500">({p.duration_label})</span>
                    )}
                  </div>
                  {p.description && <p className="text-xs text-slate-500">{p.description}</p>}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleActive(p.id, p.is_active)}
                    title={p.is_active ? "پنهان کردن" : "فعال‌سازی"}
                    className="rounded-xl bg-slate-100 hover:bg-amber-100 p-2 text-slate-700 transition"
                  >
                    <Power className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(p.id, p.title)}
                    title="حذف پادکست"
                    className="rounded-xl bg-rose-50 hover:bg-rose-100 p-2 text-rose-700 transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </main>
  );
}
