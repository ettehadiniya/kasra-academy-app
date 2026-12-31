import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ADMIN_ROLES = new Set(["admin", "manager"]);

const DEFAULT_TOMAN_PER_XP = 100;
const MIN_XP_CONVERSION = 10;

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function GET(req: NextRequest) {
  try {
    const supabase = getServiceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY ناقص است." },
        { status: 500 }
      );
    }

    const sp = req.nextUrl.searchParams;
    const actorId = String(sp.get("actorProfileId") ?? "").trim();
    const athleteId = String(sp.get("athleteId") ?? "").trim();

    if (!UUID_REGEX.test(actorId) || !UUID_REGEX.test(athleteId)) {
      return NextResponse.json(
        { error: "شناسه کاربر یا ورزشکار نامعتبر است." },
        { status: 400 }
      );
    }

    const [actorRes, athleteRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, role, is_active")
        .eq("id", actorId)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("id, parent_id")
        .eq("id", athleteId)
        .maybeSingle(),
    ]);

    if (!actorRes.data || actorRes.data.is_active === false || !athleteRes.data) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const role = String(actorRes.data.role || "").toLowerCase();
    const allowed =
      ADMIN_ROLES.has(role) ||
      actorId === athleteId ||
      (role === "parent" && athleteRes.data.parent_id === actorId);

    if (!allowed) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const [ledgerRes, txRes] = await Promise.all([
      supabase.from("xp_ledger").select("points").eq("athlete_id", athleteId),
      supabase
        .from("athlete_wallet_transactions")
        .select("tx_type, amount_toman, xp_delta")
        .eq("athlete_id", athleteId),
    ]);

    const earnedXp = (ledgerRes.data ?? []).reduce(
      (s, r) => s + Number(r.points || 0),
      0
    );

    let convertedXp = 0;
    let walletBalanceToman = 0;
    for (const t of txRes.data ?? []) {
      const amt = Number(t.amount_toman || 0);
      if (t.tx_type === "xp_conversion") {
        convertedXp += Number(t.xp_delta || 0);
        walletBalanceToman += amt;
      } else if (t.tx_type === "wallet_topup" || t.tx_type === "refund") {
        walletBalanceToman += amt;
      } else if (t.tx_type === "shop_purchase" || t.tx_type === "tuition_settlement") {
        walletBalanceToman -= amt;
      } else {
        walletBalanceToman += amt;
      }
    }

    const availableXp = Math.max(0, earnedXp - convertedXp);

    return NextResponse.json(
      {
        ok: true,
        earnedXp,
        convertedXp,
        availableXp,
        walletBalanceToman,
        tomanPerXp: DEFAULT_TOMAN_PER_XP,
        minXpConversion: MIN_XP_CONVERSION,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = getServiceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY ناقص است." },
        { status: 500 }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const actorId = String(body?.actorProfileId ?? "").trim();
    const athleteId = String(body?.athleteId ?? "").trim();
    const xpToConvert = Math.round(Number(body?.xpToConvert ?? 0));
    const note = String(body?.note ?? "").trim().slice(0, 250) || null;

    if (!UUID_REGEX.test(actorId) || !UUID_REGEX.test(athleteId)) {
      return NextResponse.json(
        { error: "شناسه کاربر یا ورزشکار نامعتبر است." },
        { status: 400 }
      );
    }

    if (!Number.isFinite(xpToConvert) || xpToConvert < MIN_XP_CONVERSION) {
      return NextResponse.json(
        {
          error: `حداقل امتیاز قابل تبدیل ${MIN_XP_CONVERSION} XP است.`,
        },
        { status: 400 }
      );
    }

    const [actorRes, athleteRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, role, is_active")
        .eq("id", actorId)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("id, parent_id")
        .eq("id", athleteId)
        .maybeSingle(),
    ]);

    if (!actorRes.data || actorRes.data.is_active === false || !athleteRes.data) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const role = String(actorRes.data.role || "").toLowerCase();
    const allowed =
      ADMIN_ROLES.has(role) ||
      actorId === athleteId ||
      (role === "parent" && athleteRes.data.parent_id === actorId);

    if (!allowed) {
      return NextResponse.json(
        { error: "شما مجاز به تبدیل امتیاز این ورزشکار نیستید." },
        { status: 403 }
      );
    }

    const { data, error } = await supabase.rpc("convert_athlete_xp_to_wallet", {
      p_athlete_id: athleteId,
      p_actor_id: actorId,
      p_xp_to_convert: xpToConvert,
      p_toman_per_xp: DEFAULT_TOMAN_PER_XP,
      p_note: note,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.ok) {
      return NextResponse.json(
        {
          error: row?.message || "تبدیل امتیاز ناموفق بود.",
          availableXp: Number(row?.remaining_xp ?? 0),
          walletBalanceAfter: Number(row?.wallet_balance_after ?? 0),
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        convertedXp: Number(row.converted_xp ?? 0),
        creditedToman: Number(row.credited_toman ?? 0),
        availableXp: Number(row.remaining_xp ?? 0),
        walletBalanceAfter: Number(row.wallet_balance_after ?? 0),
        message: row.message,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
