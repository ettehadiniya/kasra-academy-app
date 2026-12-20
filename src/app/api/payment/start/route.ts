import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  return NextResponse.json(
    {
      error:
        "درگاه پرداخت آنلاین هنوز فعال نشده است. لطفاً از بخش «ثبت رسید کارت‌به‌کارت» استفاده کنید.",
    },
    { status: 501 }
  );
}
