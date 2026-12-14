import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    ok: false,
    disabled: true,
    message: "Telegram sync is temporarily disabled.",
  });
}

export async function POST() {
  return NextResponse.json({
    ok: false,
    disabled: true,
    message: "Telegram sync is temporarily disabled.",
  });
}
