import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getServiceClient() {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  ).trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function GET(req: NextRequest) {
  try {
    const supabase = getServiceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
      );
    }

    const actorProfileId = String(
      req.nextUrl.searchParams.get("actorProfileId") || ""
    ).trim();

    if (!UUID_REGEX.test(actorProfileId)) {
      return NextResponse.json(
        { error: "شناسه کاربر معتبر نیست." },
        { status: 400 }
      );
    }

    const { data: actor, error: actorErr } = await supabase
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    if (actorErr) {
      return NextResponse.json(
        { error: "خطا در بررسی حساب کاربری: " + actorErr.message },
        { status: 500 }
      );
    }

    if (!actor || actor.is_active === false) {
      return NextResponse.json(
        { error: "حساب کاربری یافت نشد یا غیرفعال است." },
        { status: 403 }
      );
    }

    const role = String(actor.role || "").trim().toLowerCase();
    if (role !== "parent") {
      return NextResponse.json(
        { error: "این مسیر فقط برای حساب والدین قابل استفاده است." },
        { status: 403 }
      );
    }

    const { data: kids, error: kidsErr } = await supabase
      .from("profiles")
      .select("id, full_name, member_code, is_active")
      .eq("parent_id", actorProfileId)
      .order("full_name", { ascending: true });

    if (kidsErr) {
      return NextResponse.json(
        { error: "خطا در دریافت لیست فرزندان: " + kidsErr.message },
        { status: 500 }
      );
    }

    const activeKids = (Array.isArray(kids) ? kids : [])
      .filter(
        (row) =>
          row.is_active !== false && UUID_REGEX.test(String(row.id || ""))
      )
      .map((row) => ({
        id: String(row.id),
        full_name: String(row.full_name || "ورزشکار"),
        member_code: row.member_code ? String(row.member_code) : null,
      }));

    return NextResponse.json(
      { ok: true, children: activeKids },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور." },
      { status: 500 }
    );
  }
}
