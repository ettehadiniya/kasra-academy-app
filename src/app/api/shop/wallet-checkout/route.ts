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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const orderId = String(body?.orderId || body?.order_id || "").trim();
    const profileId = String(
      body?.profileId || body?.profile_id || body?.athleteId || ""
    ).trim();

    if (!orderId || !profileId) {
      return NextResponse.json(
        { ok: false, error: "شناسه سفارش یا شناسه کیف پول ارسال نشده است." },
        { status: 400 }
      );
    }

    const supabase = getAdminSupabase();

    // فراخوانی تابع اتمیک پرداخت از کیف پول
    const { data, error } = await supabase.rpc("pay_shop_order_with_wallet", {
      p_order_id: orderId,
      p_profile_id: profileId,
    });

    if (error) {
      return NextResponse.json(
        { ok: false, error: error.message || "خطا در اجرای تراکنش کیف پول." },
        { status: 500 }
      );
    }

    const result = data as {
      ok?: boolean;
      error?: string;
      order_id?: string;
      transaction_id?: string;
      paid_amount?: number;
      new_balance?: number;
      balance?: number;
      required?: number;
    } | null;

    if (!result?.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: result?.error || "پرداخت با کیف پول انجام نشد.",
          balance: result?.balance,
          required: result?.required,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      orderId: result.order_id,
      transactionId: result.transaction_id,
      paidAmount: result.paid_amount,
      newBalance: result.new_balance,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "خطای سرور هنگام پرداخت با کیف پول.",
      },
      { status: 500 }
    );
  }
}
