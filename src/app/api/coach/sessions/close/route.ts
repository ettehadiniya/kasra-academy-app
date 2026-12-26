import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// خواندن لیست جلسات قفل‌شده (برای یک کلاس خاص در پنل مربی یا همه کلاس‌ها در پنل مدیر)
export async function GET(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
      );
    }

    const classId = String(
      req.nextUrl.searchParams.get("classId") ||
        req.nextUrl.searchParams.get("class_id") ||
        ""
    ).trim();

    let query = supabaseAdmin
      .from("class_session_closures")
      .select(
        "id, class_id, session_number, is_locked, closed_by, closed_at, reopened_by, reopened_at, summary_note"
      )
      .eq("is_locked", true)
      .order("session_number", { ascending: true });

    if (classId) {
      if (!UUID_REGEX.test(classId)) {
        return NextResponse.json(
          { error: "شناسه کلاس نامعتبر است." },
          { status: 400 }
        );
      }
      query = query.eq("class_id", classId);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json(
        { error: `خطا در خواندن وضعیت قفل جلسات: ${error.message}` },
        { status: 500 }
      );
    }

    const rows = data || [];
    const lockedSessions = rows
      .map((r) => Number(r.session_number))
      .filter((n) => Number.isInteger(n) && n > 0);

    // گروه‌بندی بر اساس class_id برای نمایش در بخش مدیریت کلاس‌های پنل مدیر
    const lockedByClass: Record<string, number[]> = {};
    for (const r of rows) {
      const cid = String(r.class_id || "");
      const sNum = Number(r.session_number);
      if (!cid || !Number.isInteger(sNum) || sNum <= 0) continue;
      if (!lockedByClass[cid]) lockedByClass[cid] = [];
      if (!lockedByClass[cid].includes(sNum)) {
        lockedByClass[cid].push(sNum);
      }
    }

    return NextResponse.json(
      { ok: true, lockedSessions, lockedByClass, closures: rows },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}

// بستن و قفل کردن پرونده جلسه (مربی یا مدیر)
export async function POST(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body) {
      return NextResponse.json(
        { error: "بدنه درخواست نامعتبر است." },
        { status: 400 }
      );
    }

    const actorProfileId = String(
      body.actorProfileId ?? body.closedBy ?? body.recordedBy ?? ""
    ).trim();
    const classId = String(body.classId ?? "").trim();
    const sessionNumber = Number(body.sessionNumber);
    const summaryNote = String(body.summaryNote ?? "").trim() || null;

    if (
      !UUID_REGEX.test(classId) ||
      !Number.isInteger(sessionNumber) ||
      sessionNumber <= 0
    ) {
      return NextResponse.json(
        { error: "شناسه کلاس یا شماره جلسه نامعتبر است." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();

    const { data: existing } = await supabaseAdmin
      .from("class_session_closures")
      .select("id")
      .eq("class_id", classId)
      .eq("session_number", sessionNumber)
      .maybeSingle();

    if (existing?.id) {
      const { error: updErr } = await supabaseAdmin
        .from("class_session_closures")
        .update({
          is_locked: true,
          closed_by: UUID_REGEX.test(actorProfileId) ? actorProfileId : null,
          summary_note: summaryNote,
          closed_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", existing.id);

      if (updErr) {
        return NextResponse.json(
          { error: `خطا در بستن پرونده جلسه: ${updErr.message}` },
          { status: 500 }
        );
      }
    } else {
      const { error: insErr } = await supabaseAdmin
        .from("class_session_closures")
        .insert({
          class_id: classId,
          session_number: sessionNumber,
          is_locked: true,
          closed_by: UUID_REGEX.test(actorProfileId) ? actorProfileId : null,
          summary_note: summaryNote,
          closed_at: nowIso,
        });

      if (insErr) {
        return NextResponse.json(
          { error: `خطا در ثبت قفل جلسه: ${insErr.message}` },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ ok: true, isLocked: true }, { status: 200 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}

// بازگشایی اضطراری پرونده جلسه قفل‌شده (فقط مدیر)
export async function PATCH(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body) {
      return NextResponse.json(
        { error: "بدنه درخواست نامعتبر است." },
        { status: 400 }
      );
    }

    const actorProfileId = String(body.actorProfileId ?? "").trim();
    const classId = String(body.classId ?? "").trim();
    const sessionNumber = Number(body.sessionNumber);
    const isLocked = Boolean(body.isLocked);

    if (!UUID_REGEX.test(actorProfileId)) {
      return NextResponse.json(
        { error: "شناسه مدیر نامعتبر است." },
        { status: 403 }
      );
    }

    const { data: actor } = await supabaseAdmin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    const role = String(actor?.role || "").toLowerCase();
    if (
      !actor ||
      actor.is_active === false ||
      (role !== "admin" && role !== "manager")
    ) {
      return NextResponse.json(
        { error: "فقط مدیر آکادمی مجاز به بازگشایی جلسه است." },
        { status: 403 }
      );
    }

    if (
      !UUID_REGEX.test(classId) ||
      !Number.isInteger(sessionNumber) ||
      sessionNumber <= 0
    ) {
      return NextResponse.json(
        { error: "شناسه کلاس یا شماره جلسه نامعتبر است." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();

    const { error: updErr } = await supabaseAdmin
      .from("class_session_closures")
      .update({
        is_locked: isLocked,
        reopened_by: isLocked ? null : actorProfileId,
        reopened_at: isLocked ? null : nowIso,
        updated_at: nowIso,
      })
      .eq("class_id", classId)
      .eq("session_number", sessionNumber);

    if (updErr) {
      return NextResponse.json(
        { error: `خطا در بازگشایی جلسه: ${updErr.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, isLocked }, { status: 200 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
