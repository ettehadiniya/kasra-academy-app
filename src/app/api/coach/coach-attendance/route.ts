import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// دریافت وضعیت حضور/غیبت مربیان یک کلاس در یک جلسه خاص
export async function GET(req: NextRequest) {
  const supabase = getServiceClient();
  if (!supabase) {
    return NextResponse.json({ error: "تنظیمات سرور ناقص است." }, { status: 500 });
  }

  const sp = req.nextUrl.searchParams;
  const classId = String(sp.get("class_id") ?? "").trim();
  const sessionKey = String(sp.get("session_key") ?? "").trim();

  if (!classId || !sessionKey) {
    return NextResponse.json(
      { error: "class_id و session_key الزامی است." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("coach_session_attendance")
    .select("coach_id, status, note")
    .eq("class_id", classId)
    .eq("session_key", sessionKey);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, records: data ?? [] });
}

// ثبت یا تغییر وضعیت حضور/غیبت مربی در جلسه
export async function POST(req: NextRequest) {
  const supabase = getServiceClient();
  if (!supabase) {
    return NextResponse.json({ error: "تنظیمات سرور ناقص است." }, { status: 500 });
  }

  const body = (await req.json().catch(() => null)) as {
    actorProfileId?: string;
    class_id?: string;
    coach_id?: string;
    session_key?: string;
    status?: "present" | "absent";
    note?: string;
  } | null;

  if (
    !body?.actorProfileId ||
    !body?.class_id ||
    !body?.coach_id ||
    !body?.session_key ||
    (body.status !== "present" && body.status !== "absent")
  ) {
    return NextResponse.json({ error: "اطلاعات ارسالی ناقص است." }, { status: 400 });
  }

  // بررسی دسترسی: فقط مدیر یا سرمربی همان کلاس مجاز است
  const [actorRes, clsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", body.actorProfileId)
      .maybeSingle(),
    supabase
      .from("classes")
      .select("id, coach_id")
      .eq("id", body.class_id)
      .maybeSingle(),
  ]);

  const role = String(actorRes.data?.role || "").toLowerCase();
  const isAdmin = role === "admin" || role === "manager";
  const isHeadCoachOfClass = clsRes.data?.coach_id === body.actorProfileId;

  if (!isAdmin && !isHeadCoachOfClass) {
    return NextResponse.json(
      { error: "فقط مدیر یا سرمربی این کلاس مجاز به ثبت غیبت مربیان است." },
      { status: 403 }
    );
  }

  const { error } = await supabase.from("coach_session_attendance").upsert(
    {
      class_id: body.class_id,
      coach_id: body.coach_id,
      session_key: body.session_key,
      status: body.status,
      note: body.note?.trim() || null,
      recorded_by: body.actorProfileId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "class_id,coach_id,session_key" }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
