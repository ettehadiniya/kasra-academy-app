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

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .trim();
}

function generateOrderCode(): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  const stamp = String(Date.now()).slice(-3);
  return `ORD-${stamp}${rand}`;
}

async function notifyTelegramAdmin(text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN || "";
  const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID || "";
  if (!token || !chatId) return;

  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
      }),
    });
  } catch {
    // خطای تلگرام نباید مانع ثبت سفارش در دیتابیس شود
  }
}

export async function POST(req: Request) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "تنظیمات سرور ناقص است." },
      { status: 500 }
    );
  }

  try {
    const body = await req.json();
    const productId = String(body.product_id || "").trim();
    const customerName = String(body.customer_name || "").trim();
    const customerPhone = normalizeDigits(
      String(body.customer_phone || "")
    ).replace(/\s+/g, "");
    const variant = String(body.variant || "").trim();
    const quantity = Math.max(1, Math.min(20, Math.round(Number(body.quantity || 1))));
    const deliveryMethod =
      body.delivery_method === "courier" ? "courier" : "hall_pickup";
    const deliveryAddress = String(body.delivery_address || "").trim();

    if (!UUID_REGEX.test(productId)) {
      return NextResponse.json(
        { error: "محصول انتخاب‌شده معتبر نیست." },
        { status: 400 }
      );
    }

    if (customerName.length < 2) {
      return NextResponse.json(
        { error: "لطفاً نام و نام خانوادگی خود را وارد کنید." },
        { status: 400 }
      );
    }

    if (!/^09\d{9}$/.test(customerPhone) && customerPhone.length < 8) {
      return NextResponse.json(
        { error: "شماره تماس واردشده معتبر نیست." },
        { status: 400 }
      );
    }

    if (deliveryMethod === "courier" && deliveryAddress.length < 5) {
      return NextResponse.json(
        { error: "برای ارسال با پیک، وارد کردن آدرس الزامی است." },
        { status: 400 }
      );
    }

    // ۱. خواندن محصول و تنظیمات فروشگاه
    const [prodRes, setRes] = await Promise.all([
      supabase
        .from("products")
        .select("id, title, price, stock_qty, is_active")
        .eq("id", productId)
        .maybeSingle(),
      supabase.from("shop_settings").select("*").eq("id", 1).maybeSingle(),
    ]);

    if (prodRes.error || !prodRes.data || prodRes.data.is_active === false) {
      return NextResponse.json(
        { error: "این محصول در حال حاضر فعال نیست." },
        { status: 404 }
      );
    }

    const product = prodRes.data;
    const settings = setRes.data;

    if (settings && settings.shop_enabled === false) {
      return NextResponse.json(
        { error: "ثبت سفارش در فروشگاه موقتاً غیرفعال است." },
        { status: 400 }
      );
    }

    const currentStock = Number(product.stock_qty || 0);
    if (currentStock < quantity) {
      return NextResponse.json(
        {
          error:
            currentStock <= 0
              ? "موجودی این محصول به پایان رسیده است."
              : `حداکثر موجودی فعلی ${currentStock.toLocaleString("fa-IR")} عدد است.`,
        },
        { status: 400 }
      );
    }

    // ۲. محاسبه مبلغ در سرور
    const unitPrice = Math.max(0, Math.round(Number(product.price || 0)));
    const subtotal = unitPrice * quantity;
    const shippingCost =
      deliveryMethod === "courier"
        ? Math.max(0, Math.round(Number(settings?.courier_fee || 0)))
        : 0;
    const totalAmount = subtotal + shippingCost;
    const orderCode = generateOrderCode();

    const items = [
      {
        product_id: product.id,
        title: product.title,
        variant: variant || null,
        quantity,
        unit_price: unitPrice,
      },
    ];

    // ۳. ثبت سفارش
    const { data: order, error: insertErr } = await supabase
      .from("shop_orders")
      .insert({
        order_code: orderCode,
        customer_name: customerName,
        customer_phone: customerPhone,
        delivery_method: deliveryMethod,
        delivery_address: deliveryMethod === "courier" ? deliveryAddress : null,
        items,
        subtotal,
        shipping_cost: shippingCost,
        total_amount: totalAmount,
        payment_method: "card_to_card",
        payment_status: "pending",
        order_status: "new",
      })
      .select("id, order_code, total_amount, shipping_cost, subtotal")
      .single();

    if (insertErr) {
      return NextResponse.json(
        { error: "خطا در ثبت سفارش: " + insertErr.message },
        { status: 500 }
      );
    }

    // ۴. کسر خودکار موجودی
    const newStock = Math.max(0, currentStock - quantity);
    await supabase
      .from("products")
      .update({ stock_qty: newStock })
      .eq("id", product.id);

    // ۵. ارسال اعلان فوری به تلگرام مدیریت (در صورت تنظیم بودن متغیرها)
    const telegramText = [
      `<b>🛍 سفارش جدید در فروشگاه کسری</b>`,
      `کد پیگیری: <code>${orderCode}</code>`,
      `محصول: ${product.title}${variant ? ` (${variant})` : ""}`,
      `تعداد: ${quantity}`,
      `خریدار: ${customerName}`,
      `تماس: ${customerPhone}`,
      `تحویل: ${
        deliveryMethod === "courier"
          ? `پیک (${deliveryAddress})`
          : "حضوری در سالن وکیلی ۹۹"
      }`,
      `مبلغ کل: ${totalAmount.toLocaleString("fa-IR")} تومان`,
      `موجودی باقی‌مانده: ${newStock.toLocaleString("fa-IR")}`,
    ].join("\n");

    await notifyTelegramAdmin(telegramText);

    return NextResponse.json({
      ok: true,
      order: {
        id: order.id,
        order_code: order.order_code,
        subtotal: order.subtotal,
        shipping_cost: order.shipping_cost,
        total_amount: order.total_amount,
      },
      new_stock: newStock,
      payment: {
        card_number: settings?.card_number || "6037-9982-6068-6869",
        card_holder: settings?.card_holder || "مجتبی اتحادی نیا",
        bank_name: settings?.bank_name || "",
        pickup_note:
          settings?.pickup_note || "تحویل حضوری در سالن ورزشی وکیلی ۹۹ نیشابور",
        support_phone: settings?.support_phone || "09150100935",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره." },
      { status: 500 }
    );
  }
}
