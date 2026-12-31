import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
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
    const orderId = String(body?.orderId ?? "").trim();
    const amountToman = Math.round(Number(body?.amountToman ?? 0));
    const note = String(body?.note ?? "").trim().slice(0, 250) || null;

    if (
      !UUID_REGEX.test(actorId) ||
      !UUID_REGEX.test(athleteId) ||
      !UUID_REGEX.test(orderId) ||
      amountToman <= 0
    ) {
      return NextResponse.json(
        { error: "پارامترهای درخواست پرداخت نامعتبر است." },
        { status: 400 }
      );
    }

    const [actorRes, athleteRes] = await Promise.all([
      supabase.from("profiles").select("id, role, is_active").eq("id", actorId).maybeSingle(),
      supabase.from("profiles").select("id, parent_id").eq("id", athleteId).maybeSingle(),
    ]);

    if (!actorRes.data || actorRes.data.is_active === false || !athleteRes.data) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const role = String(actorRes.data.role || "").toLowerCase();
    const allowed =
      role === "admin" ||
      role === "manager" ||
      actorId === athleteId ||
      (role === "parent" && athleteRes.data.parent_id === actorId);

    if (!allowed) {
      return NextResponse.json(
        { error: "شما مجاز به استفاده از کیف پول این ورزشکار نیستید." },
        { status: 403 }
      );
    }

    const { data, error } = await supabase.rpc("spend_wallet_on_shop_order", {
      p_athlete_id: athleteId,
      p_actor_id: actorId,
      p_order_id: orderId,
      p_amount_toman: amountToman,
      p_note: note,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.ok) {
      return NextResponse.json(
        { error: row?.message || "پرداخت ناموفق بود.", balanceAfter: row?.balance_after ?? 0 },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { ok: true, balanceAfter: Number(row.balance_after ?? 0), message: row.message },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
