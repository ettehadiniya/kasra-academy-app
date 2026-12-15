import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function POST(req: Request) {
  try {
    const { athlete_id, parent_id, class_id, amount } = await req.json();
    const numAmount = Number(amount);

    if (!athlete_id || !numAmount || numAmount <= 0) {
      return NextResponse.json({ error: "اطلاعات پرداخت نامعتبر است." }, { status: 400 });
    }

    // ثبت رکورد اولیه در وضعیت pending پیش از انتقال به درگاه
    const { data: paymentRow, error } = await supabase
      .from("tuition_payments")
      .insert({
        athlete_id,
        parent_id: parent_id || null,
        class_id: class_id || null,
        amount: numAmount,
        payment_method: "online_gateway",
        status: "pending",
      })
      .select("id")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // محل اتصال واقعی درگاه پرداخت (مثلاً زرین‌پال) در آینده:
    // const merchantId = process.env.ZARINPAL_MERCHANT_ID;
    // پس از دریافت authority، آن را در tuition_payments.gateway_authority ذخیره و payment_url را برگردانید.

    return NextResponse.json(
      {
        error: "درگاه پرداخت آنلاین هنوز پیکربندی نشده است. تراکنش به‌صورت اولیه ثبت شد.",
        payment_id: paymentRow?.id,
      },
      { status: 501 }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "خطای سرور" }, { status: 500 });
  }
}
