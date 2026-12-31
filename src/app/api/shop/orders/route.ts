import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getAdminSupabase() {
  const url =
    (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
  const serviceKey =
    (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_SERVICE_KEY ||
      ""
    ).trim();

  if (!url || !serviceKey) {
    throw new Error("تنظیمات اتصال سرور به Supabase یافت نشد.");
  }

  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, error: "بدنه درخواست نامعتبر است." },
        { status: 400 }
      );
    }

    const productId = String(body.productId || body.product_id || "").trim();
    const profileIdRaw = String(body.profileId || body.profile_id || "").trim();
    const profileId = UUID_REGEX.test(profileIdRaw) ? profileIdRaw : null;

    const quantity = Math.floor(Number(body.quantity ?? 1));
    const customerName = String(body.customerName || body.customer_name || "").trim();
    const customerPhone = String(body.customerPhone || body.customer_phone || "").trim();
    const deliveryMethod =
      String(body.deliveryMethod || body.delivery_method || "pickup").trim() ||
      "pickup";
    const deliveryAddress = String(
      body.deliveryAddress || body.delivery_address || ""
    ).trim();
    const selectedSize = String(body.selectedSize || body.selected_size || "").trim();
    const note = String(body.note || "").trim();

    if (!UUID_REGEX.test(productId)) {
      return NextResponse.json(
        { ok: false, error: "شناسه محصول نامعتبر است." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      return NextResponse.json(
        { ok: false, error: "تعداد سفارش باید حداقل ۱ عدد باشد." },
        { status: 400 }
      );
    }

    if (deliveryMethod !== "pickup" && !deliveryAddress) {
      return NextResponse.json(
        { ok: false, error: "برای ارسال پستی یا پیک، وارد کردن آدرس الزامی است." },
        { status: 400 }
      );
    }

    const supabase = getAdminSupabase();

    // فراخوانی تابع اتمیک ثبت سفارش و کسر موجودی انبار (با قفل FOR UPDATE روی products)
    const { data, error } = await supabase.rpc("create_shop_order_atomic", {
      p_product_id: productId,
      p_profile_id: profileId,
      p_quantity: quantity,
      p_customer_name: customerName || null,
      p_customer_phone: customerPhone || null,
      p_delivery_method: deliveryMethod,
      p_delivery_address: deliveryMethod === "pickup" ? null : deliveryAddress || null,
      p_selected_size: selectedSize || null,
      p_note: note || null,
    });

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          error: error.message || "خطا در اجرای تابع ثبت سفارش اتمیک.",
        },
        { status: 500 }
      );
    }

    const result = data as {
      ok?: boolean;
      error?: string;
      order_id?: string;
      product_title?: string;
      unit_price?: number;
      quantity?: number;
      total_amount?: number;
      remaining_stock?: number;
      available_stock?: number;
    } | null;

    if (!result?.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: result?.error || "ثبت سفارش انجام نشد.",
          availableStock: result?.available_stock,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      orderId: result.order_id,
      productTitle: result.product_title,
      unitPrice: result.unit_price,
      quantity: result.quantity,
      totalAmount: result.total_amount,
      remainingStock: result.remaining_stock,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "خطای غیرمنتظره سرور هنگام ثبت سفارش.",
      },
      { status: 500 }
    );
  }
}
