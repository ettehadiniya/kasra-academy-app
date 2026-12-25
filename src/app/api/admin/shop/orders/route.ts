import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSupabaseAdmin() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !serviceRoleKey) return null;
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function verifyAdmin(supabase: any, actorProfileId?: string | null) {
  const id = String(actorProfileId || "").trim();
  if (!UUID_REGEX.test(id)) return false;
  const { data, error } = await supabase
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", id)
    .maybeSingle();
  if (error || !data || data.is_active === false) return false;
  return data.role === "admin" || data.role === "manager";
}

export async function GET(req: Request) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "تنظیمات Supabase در سرور ناقص است." },
      { status: 500 }
    );
  }

  const { searchParams } = new URL(req.url);
  const actorProfileId = searchParams.get("actorProfileId");
  if (!(await verifyAdmin(supabase, actorProfileId))) {
    return NextResponse.json({ error: "دسترسی غیرمجاز." }, { status: 403 });
  }

  const [ordersRes, settingsRes] = await Promise.all([
    supabase
      .from("shop_orders")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("shop_settings").select("*").eq("id", 1).maybeSingle(),
  ]);

  if (ordersRes.error) {
    return NextResponse.json(
      { error: "خطا در دریافت سفارش‌ها: " + ordersRes.error.message },
      { status: 500 }
    );
  }

  const orders = ordersRes.data || [];
  const totalRevenue = orders
    .filter((o) => o.payment_status === "paid" && o.order_status !== "cancelled")
    .reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const newOrdersCount = orders.filter((o) => o.order_status === "new").length;
  const pendingPaymentCount = orders.filter(
    (o) => o.payment_status === "pending" && o.order_status !== "cancelled"
  ).length;

  return NextResponse.json({
    orders,
    settings: settingsRes.data || null,
    stats: {
      totalOrders: orders.length,
      newOrdersCount,
      pendingPaymentCount,
      totalRevenue,
    },
  });
}

export async function PATCH(req: Request) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "تنظیمات Supabase در سرور ناقص است." },
      { status: 500 }
    );
  }

  try {
    const body = await req.json();
    if (!(await verifyAdmin(supabase, body.actorProfileId))) {
      return NextResponse.json({ error: "دسترسی غیرمجاز." }, { status: 403 });
    }

    // به‌روزرسانی تنظیمات فروشگاه
    if (body.type === "settings") {
      const { data, error } = await supabase
        .from("shop_settings")
        .upsert({
          id: 1,
          shop_enabled: Boolean(body.shop_enabled),
          card_number: String(body.card_number || "").trim(),
          card_holder: String(body.card_holder || "").trim(),
          bank_name: String(body.bank_name || "").trim(),
          courier_fee: Math.max(0, Math.round(Number(body.courier_fee || 0))),
          pickup_note: String(body.pickup_note || "").trim(),
          support_phone: String(body.support_phone || "").trim(),
        })
        .select("*")
        .single();

      if (error) {
        return NextResponse.json(
          { error: "خطا در ذخیره تنظیمات: " + error.message },
          { status: 500 }
        );
      }
      return NextResponse.json({ ok: true, settings: data });
    }

    // به‌روزرسانی وضعیت سفارش
    const id = String(body.id || "").trim();
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: "شناسه سفارش نامعتبر است." },
        { status: 400 }
      );
    }

    const patch: Record<string, unknown> = {};
    if (body.order_status) patch.order_status = String(body.order_status);
    if (body.payment_status) patch.payment_status = String(body.payment_status);
    if (body.admin_note !== undefined)
      patch.admin_note = String(body.admin_note || "").trim();

    const { data, error } = await supabase
      .from("shop_orders")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        { error: "خطا در به‌روزرسانی سفارش: " + error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, order: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره." },
      { status: 500 }
    );
  }
}
