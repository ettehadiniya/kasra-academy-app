import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://pcoaeqfvjahuaunoqkky.supabase.co";
const SUPABASE_KEY =
  (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim() ||
  (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim() ||
  "sb_publishable_iKuDUBQO1r1ccEKjAQNy9w__-O9RLEZ";

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const identifier = String(
      body.identifier || body.username || body.phone || ""
    ).trim();
    const password = String(body.password || "").trim();

    if (!identifier || !password) {
      return NextResponse.json(
        { error: "لطفاً نام کاربری یا شماره موبایل و رمز عبور را وارد کنید." },
        { status: 400 }
      );
    }

    const { data: user, error } = await supabase
      .from("profiles")
      .select(
        "id, full_name, phone, username, role, avatar_url, password, is_active"
      )
      .or(`username.eq.${identifier},phone.eq.${identifier}`)
      .eq("is_active", true)
      .maybeSingle();

    if (error) {
      const isHtml =
        typeof error.message === "string" && error.message.includes("<html");
      return NextResponse.json(
        {
          error: isHtml
            ? "پاسخ نامعتبر (404) از آدرس دیتابیس دریافت شد. تنظیمات اتصال Supabase را بررسی کنید."
            : "خطا در ارتباط با دیتابیس: " + error.message,
        },
        { status: 500 }
      );
    }

    if (!user || String(user.password || "") !== password) {
      return NextResponse.json(
        { error: "نام کاربری/شماره موبایل یا رمز عبور اشتباه است." },
        { status: 401 }
      );
    }

    const { password: _ignored, ...safeUser } = user as Record<string, unknown>;
    return NextResponse.json({ user: safeUser }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطای ناشناخته در سرور";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
