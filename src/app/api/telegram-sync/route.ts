import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

/**
 * API همگام‌سازی خودکار ربات تلگرام «کسری پلاس» با دیتابیس Supabase
 * هر زمان ثبت‌نام در تب Registrations گوگل شیت نهایی شد، ربات یک درخواست POST به این آدرس می‌فرستد:
 * POST /api/telegram-sync
 * Header: x-sync-secret: <TELEGRAM_SYNC_SECRET>
 * Body: { full_name, phone, class_code, receipt_url, telegram_user_id, sheet_row_ref, tuition_amount }
 */
export async function POST(req: NextRequest) {
  try {
    const secret = req.headers.get("x-sync-secret");
    const expectedSecret = process.env.TELEGRAM_SYNC_SECRET;

    if (expectedSecret && secret !== expectedSecret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const {
      full_name,
      phone,
      class_code = "PLACEMENT",
      receipt_url = null,
      telegram_user_id = null,
      sheet_row_ref = null,
      tuition_amount = 3900000,
    } = body;

    if (!full_name || !phone) {
      return NextResponse.json(
        { error: "فیلدهای full_name و phone الزامی هستند." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // ۱. ثبت یا به‌روزرسانی پروفایل ورزشکار
    const { data: profile, error: profErr } = await supabase
      .from("profiles")
      .upsert(
        {
          full_name,
          phone,
          role: "athlete",
          telegram_user_id: telegram_user_id ? String(telegram_user_id) : null,
        },
        { onConflict: "phone" }
      )
      .select("id")
      .single();

    if (profErr || !profile) {
      return NextResponse.json(
        { error: "خطا در ثبت پروفایل", details: profErr?.message },
        { status: 500 }
      );
    }

    // ۲. اطمینان از وجود رکورد در athlete_profiles
    await supabase
      .from("athlete_profiles")
      .upsert({ athlete_id: profile.id }, { onConflict: "athlete_id" });

    // ۳. پیدا کردن ترم فعال و کد کلاس درخواستی
    const { data: activeTerm } = await supabase
      .from("terms")
      .select("id")
      .eq("status", "active")
      .order("start_date", { ascending: false })
      .limit(1)
      .single();

    if (!activeTerm) {
      return NextResponse.json(
        { error: "ترم فعالی در دیتابیس یافت نشد." },
        { status: 404 }
      );
    }

    const { data: targetClass } = await supabase
      .from("classes")
      .select("id")
      .eq("term_id", activeTerm.id)
      .eq("class_code", String(class_code))
      .single();

    if (!targetClass) {
      return NextResponse.json(
        { error: `کلاس با کد ${class_code} در ترم فعال یافت نشد.` },
        { status: 404 }
      );
    }

    // ۴. ثبت نام در جدول enrollments
    const { data: enrollment, error: enrollErr } = await supabase
      .from("enrollments")
      .upsert(
        {
          athlete_id: profile.id,
          class_id: targetClass.id,
          term_id: activeTerm.id,
          tuition_amount,
          receipt_url,
          telegram_user_id: telegram_user_id ? String(telegram_user_id) : null,
          sheet_row_ref,
          payment_status: "pending",
          enrollment_status: "pending_approval",
        },
        { onConflict: "athlete_id,term_id,class_id" }
      )
      .select("id")
      .single();

    if (enrollErr) {
      return NextResponse.json(
        { error: "خطا در ثبت‌نام کلاس", details: enrollErr.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      athlete_id: profile.id,
      enrollment_id: enrollment.id,
      message: "ثبت‌نام ربات تلگرام با موفقیت در دیتابیس اپلیکیشن همگام‌سازی شد.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: "خطای داخلی سرور", details: String(err) },
      { status: 500 }
    );
  }
}
