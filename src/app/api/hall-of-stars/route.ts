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

    const [xpRes, profRes, enrRes] = await Promise.all([
      supabase
        .from("athlete_xp_leaderboard_view")
        .select("athlete_id, full_name, total_xp")
        .order("total_xp", { ascending: false })
        .limit(1000),
      supabase
        .from("profiles")
        .select("id, full_name, avatar_url")
        .eq("role", "athlete")
        .limit(1000),
      supabase
        .from("enrollments")
        .select(
          `
          athlete_id,
          class_id,
          classes:class_id (id, class_code, title)
        `
        )
        .eq("enrollment_status", "active")
        .limit(2000),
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

    const avatarMap = new Map<string, string | null>();
    const nameMap = new Map<string, string>();
    for (const p of profRes.data || []) {
      if (!p?.id) continue;
      const id = String(p.id);
      avatarMap.set(id, p.avatar_url ? String(p.avatar_url) : null);
      if (p.full_name) nameMap.set(id, String(p.full_name));
    }

    // نگاشت امتیاز واحد هر ورزشکار از athlete_xp_leaderboard_view (جمع دقیق xp_ledger)
    const xpMap = new Map<
      string,
      { full_name: string; avatar_url: string | null; total_xp: number }
    >();
    for (const row of xpRes.data || []) {
      if (!row?.athlete_id) continue;
      const id = String(row.athlete_id);
      xpMap.set(id, {
        full_name: String(row.full_name || nameMap.get(id) || "ورزشکار"),
        avatar_url: avatarMap.get(id) ?? null,
        total_xp: Math.max(0, Number(row.total_xp || 0)),
      });
    }

    // ترکیب با تمام کلاس‌های فعال (از جمله 541، 542 و 544)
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
      if (!athleteId || !cls?.id) continue;

      const xpInfo = xpMap.get(athleteId) ?? {
        full_name: nameMap.get(athleteId) || "ورزشکار",
        avatar_url: avatarMap.get(athleteId) ?? null,
        total_xp: 0,
      };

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
    const overallTop12: StarAthlete[] = Array.from(xpMap.entries())
      .map(([athleteId, info]) => {
        const clsInfo = athleteMainClass.get(athleteId);
        return {
          athlete_id: athleteId,
          full_name: info.full_name,
          avatar_url: info.avatar_url,
          class_id: clsInfo?.class_id || "",
          class_code: clsInfo?.class_code || "—",
          class_title: clsInfo?.class_title || "آکادمی کسری",
          total_xp: info.total_xp,
        };
      })
      .sort(
        (a, b) =>
          b.total_xp - a.total_xp || a.full_name.localeCompare(b.full_name, "fa")
      )
      .slice(0, 12);

    // ۲. ۳ نفر برتر هر کلاس به تفکیک (پوشش کامل همه کلاس‌های فعال)
    const top3ByClass = Array.from(byClassMap.values())
      .map((group) => ({
        class_id: group.class_id,
        class_code: group.class_code,
        class_title: group.class_title,
        top3: group.athletes
          .sort(
            (a, b) =>
              b.total_xp - a.total_xp ||
              a.full_name.localeCompare(b.full_name, "fa")
          )
          .slice(0, 3),
      }))
      .sort((a, b) =>
        a.class_code.localeCompare(b.class_code, "fa", { numeric: true })
      );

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
