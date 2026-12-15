"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Megaphone, Trophy, X, CheckCircle2 } from "lucide-react";

type BannerItem = {
  id: string;
  title: string;
  subtitle: string | null;
  banner_type: "announcement" | "festival" | "promo";
  image_url: string | null;
  cta_text: string | null;
  cta_link: string | null;
  allow_registration: boolean;
};

export default function BannersSection() {
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [activeBanner, setActiveBanner] = useState<BannerItem | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [age, setAge] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    supabase
      .from("academy_banners")
      .select("id, title, subtitle, banner_type, image_url, cta_text, cta_link, allow_registration")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (data) setBanners(data as BannerItem[]);
      });
  }, []);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBanner || !name.trim() || !phone.trim()) return;
    setSubmitting(true);

    const { error } = await supabase.from("festival_registrations").insert({
      banner_id: activeBanner.id,
      applicant_name: name.trim(),
      phone: phone.trim(),
      age: age ? Number(age) : null,
      notes: notes.trim() || null,
    });

    setSubmitting(false);
    if (!error) {
      setDone(true);
      setName("");
      setPhone("");
      setAge("");
      setNotes("");
    }
  }

  if (banners.length === 0) return null;

  return (
    <section className="mx-auto max-w-6xl px-4 py-6 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {banners.map((b) => (
          <div
            key={b.id}
            className="overflow-hidden rounded-2xl bg-gradient-to-l from-slate-950 via-slate-900 to-rose-950 text-white shadow-md border border-slate-800 flex flex-col justify-between"
          >
            {b.image_url && (
              <img src={b.image_url} alt={b.title} className="h-44 w-full object-cover" />
            )}
            <div className="p-5 flex flex-col justify-between flex-1 space-y-3">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                  {b.banner_type === "festival" ? <Trophy className="h-3.5 w-3.5" /> : <Megaphone className="h-3.5 w-3.5" />}
                  {b.banner_type === "festival" ? "جشنواره و رویداد" : b.banner_type === "promo" ? "پیشنهاد ویژه" : "اطلاعیه"}
                </span>
                <h3 className="mt-2 text-lg font-black">{b.title}</h3>
                {b.subtitle && <p className="mt-1 text-xs text-slate-300 leading-5">{b.subtitle}</p>}
              </div>

              <div>
                {b.allow_registration ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDone(false);
                      setActiveBanner(b);
                    }}
                    className="rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 px-4 py-2 text-xs font-black transition"
                  >
                    {b.cta_text || "ثبت‌نام سریع"}
                  </button>
                ) : b.cta_link ? (
                  <a
                    href={b.cta_link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block rounded-xl bg-white/15 hover:bg-white/25 px-4 py-2 text-xs font-bold text-white transition"
                  >
                    {b.cta_text || "مشاهده جزئیات"}
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* مودال ثبت‌نام جشنواره */}
      {activeBanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-900">ثبت‌نام: {activeBanner.title}</h3>
              <button type="button" onClick={() => setActiveBanner(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            {done ? (
              <div className="py-6 text-center space-y-2">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <p className="text-sm font-extrabold text-slate-900">ثبت‌نام شما با موفقیت ثبت شد!</p>
                <p className="text-xs text-slate-500">مسئولین آکادمی کسری جهت هماهنگی با شما تماس می‌گیرند.</p>
                <button
                  type="button"
                  onClick={() => setActiveBanner(null)}
                  className="mt-3 rounded-xl bg-slate-900 px-5 py-2 text-xs font-bold text-white"
                >
                  بستن
                </button>
              </div>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <input
                  type="text"
                  required
                  placeholder="نام و نام خانوادگی ورزشکار"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="tel"
                    required
                    placeholder="شماره تماس"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
                  />
                  <input
                    type="number"
                    placeholder="سن (اختیاری)"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
                  />
                </div>
                <input
                  type="text"
                  placeholder="توضیحات یا نام کلاس (اختیاری)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-800"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-rose-900 hover:bg-rose-800 py-2.5 text-xs font-bold text-white transition"
                >
                  {submitting ? "در حال ثبت..." : "تأیید و ثبت‌نام"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
