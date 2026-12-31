import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

function getAdminSupabase() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    "";

  if (!url || !serviceKey) {
    throw new Error("تنظیمات اتصال سرور به Supabase یافت نشد.");
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const profileId = (searchParams.get("profileId") || "").trim();
    const athleteId = (searchParams.get("athleteId") || "").trim();

    if (!profileId && !athleteId) {
      return NextResponse.json(
        { ok: false, error: "شناسه کاربر ارسال نشده است." },
        { status: 400 }
      );
    }

    const supabase = getAdminSupabase();

    // ۱. تشخیص اینکه کاربر والد است یا ورزشکار
    const lookupId = profileId || athleteId;
    const { data: actor, error: actorErr } = await supabase
      .from("profiles")
      .select("id, full_name, role, is_active")
      .eq("id", lookupId)
      .maybeSingle();

    if (actorErr || !actor) {
      return NextResponse.json(
        { ok: false, error: "حساب کاربری یافت نشد." },
        { status: 404 }
      );
    }

    let targets: Array<{ id: string; full_name: string }> = [];

    if (actor.role === "parent") {
      const { data: children, error: childErr } = await supabase
        .from("profiles")
        .select("id, full_name")
        .eq("parent_id", actor.id)
        .eq("is_active", true)
        .order("full_name", { ascending: true });

      if (childErr) {
        throw childErr;
      }
      targets = (children || []) as Array<{ id: string; full_name: string }>;
    } else if (actor.role === "athlete") {
      targets = [{ id: actor.id, full_name: actor.full_name }];
    } else if (athleteId) {
      const { data: ath } = await supabase
        .from("profiles")
        .select("id, full_name")
        .eq("id", athleteId)
        .maybeSingle();
      if (ath) targets = [{ id: ath.id, full_name: ath.full_name }];
    }

    if (targets.length === 0) {
      return NextResponse.json({
        ok: true,
        role: actor.role,
        items: [],
      });
    }

    // ۲. محاسبه موجودی کیف پول هر ورزشکار از جدول wallet_transactions
    const targetIds = targets.map((t) => t.id);
    const { data: txRows, error: txErr } = await supabase
      .from("wallet_transactions")
      .select("profile_id, amount")
      .in("profile_id", targetIds);

    const balanceMap: Record<string, number> = {};
    if (!txErr && txRows) {
      for (const row of txRows as Array<{
        profile_id: string;
        amount: number | string | null;
      }>) {
        const pid = row.profile_id;
        balanceMap[pid] = (balanceMap[pid] || 0) + Number(row.amount || 0);
      }
    }

    const items = targets.map((t) => ({
      athlete_id: t.id,
      full_name: t.full_name,
      balance: Math.max(0, Math.round(balanceMap[t.id] || 0)),
    }));

    return NextResponse.json({
      ok: true,
      role: actor.role,
      items,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "خطا در دریافت اطلاعات کیف پول و فرزندان.",
      },
      { status: 500 }
    );
  }
}
