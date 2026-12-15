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

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .trim();
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const identifier = normalizeDigits(
      String(body.identifier || body.username || body.phone || "")
    );
    const password = normalizeDigits(String(body.password || ""));

    if (!identifier || !password) {
      return NextResponse.json(
        { error: "لطفاً نام کاربری یا شماره موبایل و رمز عبور را وارد کنید." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.rpc("verify_member_login", {
      p_identifier: identifier,
      p_password: password,
    });

    if (error) {
      return NextResponse.json(
        { error: "خطا در بررسی اطلاعات ورود: " + error.message },
        { status: 500 }
      );
    }

    const user = Array.isArray(data) ? data[0] : data;

    if (!user) {
      return NextResponse.json(
        { error: "نام کاربری/شماره موبایل یا رمز عبور اشتباه است." },
        { status: 401 }
      );
    }

    return NextResponse.json({ user }, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطای ناشناخته در سرور";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json(
    { error: "درخواست نامعتبر است. برای ورود از متد POST استفاده کنید." },
    { status: 405 }
  );
}
