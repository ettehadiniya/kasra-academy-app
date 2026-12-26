import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface StarAthlete {
  athlete_id: string;
  full_name: string;
  avatar_url: string | null;
  class_id: string;
  class_code: string;
  class_title: string;
  total_xp: number;
}

export async function GET() {
  try {
    const supabase = getServiceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY ناقص است." },
        { status: 500 }
      );
    }

    const [xpRes, enrRes] = await Promise.all([
      supabase
        .from("top_xp_athletes_view")
        .select("athlete_id, full_name, avatar_url, total_xp")
        .order("total_xp", { ascending: false })
        .limit(500),
      supabase
        .from("enrollments")
        .select(
          `
          athlete_id,
          class_id,
          classes:class_id (id, class_code, title)
        `
        )
        .eq("enrollment_status", "active"),
    ]);

    if (xpRes.error) {
      return NextResponse.json(
        { error: `خطا در دریافت امتیازات: ${xpRes.error.message}` },
        { status: 500 }
      );
    }

    if (enrRes.error) {
      return NextResponse.json(
        { error: `خطا در دریافت کلاس‌های فعال: ${enrRes.error.message}` },
        { status: 500 }
      );
    }

    // نگاشت امتیاز هر ورزشکار از top_xp_athletes_view
    const xpMap = new Map<
      string,
      { full_name: string; avatar_url: string | null; total_xp: number }
    >();
    for (const row of xpRes.data || []) {
      if (!row?.athlete_id) continue;
      xpMap.set(String(row.athlete_id), {
        full_name: String(row.full_name || "ورزشکار"),
        avatar_url: row.avatar_url ? String(row.avatar_url) : null,
        total_xp: Number(row.total_xp || 0),
      });
    }

    // ترکیب با کلاس‌های فعال
    const byClassMap = new Map<
      string,
      {
        class_id: string;
        class_code: string;
        class_title: string;
        athletes: StarAthlete[];
      }
    >();
    const athleteMainClass = new Map<
      string,
      { class_id: string; class_code: string; class_title: string }
    >();

    for (const raw of enrRes.data || []) {
      const athleteId = String(raw.athlete_id || "");
      const cls = Array.isArray(raw.classes) ? raw.classes[0] : raw.classes;
      const xpInfo = xpMap.get(athleteId);
      if (!athleteId || !cls?.id || !xpInfo) continue;

      const classId = String(cls.id);
      const classCode = String(cls.class_code || "");
      const classTitle = String(cls.title || classCode || "کلاس");

      if (!athleteMainClass.has(athleteId)) {
        athleteMainClass.set(athleteId, {
          class_id: classId,
          class_code: classCode,
          class_title: classTitle,
        });
      }

      if (!byClassMap.has(classId)) {
        byClassMap.set(classId, {
          class_id: classId,
          class_code: classCode,
          class_title: classTitle,
          athletes: [],
        });
      }

      const group = byClassMap.get(classId)!;
      if (!group.athletes.some((a) => a.athlete_id === athleteId)) {
        group.athletes.push({
          athlete_id: athleteId,
          full_name: xpInfo.full_name,
          avatar_url: xpInfo.avatar_url,
          class_id: classId,
          class_code: classCode,
          class_title: classTitle,
          total_xp: xpInfo.total_xp,
        });
      }
    }

    // ۱. نردبان ۱۲ نفر برتر کل کلاس‌ها
    const overallTop12: StarAthlete[] = (xpRes.data || [])
      .slice(0, 12)
      .map((row) => {
        const athleteId = String(row.athlete_id);
        const clsInfo = athleteMainClass.get(athleteId);
        return {
          athlete_id: athleteId,
          full_name: String(row.full_name || "ورزشکار"),
          avatar_url: row.avatar_url ? String(row.avatar_url) : null,
          class_id: clsInfo?.class_id || "",
          class_code: clsInfo?.class_code || "—",
          class_title: clsInfo?.class_title || "آکادمی کسری",
          total_xp: Number(row.total_xp || 0),
        };
      });

    // ۲. ۳ نفر برتر هر کلاس به تفکیک
    const top3ByClass = Array.from(byClassMap.values())
      .map((group) => ({
        class_id: group.class_id,
        class_code: group.class_code,
        class_title: group.class_title,
        top3: group.athletes
          .sort((a, b) => b.total_xp - a.total_xp)
          .slice(0, 3),
      }))
      .sort((a, b) => a.class_code.localeCompare(b.class_code, "fa"));

    return NextResponse.json(
      { ok: true, overallTop12, top3ByClass },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
