import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ADMIN_ROLES = new Set(["admin", "manager"]);
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const MAX_BYTES = 5 * 1024 * 1024;

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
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
      return NextResponse.json({ error: "تنظیمات سرور ناقص است." }, { status: 500 });
    }

    const sp = req.nextUrl.searchParams;
    const actorId = String(sp.get("actorProfileId") ?? "").trim();
    const athleteId = String(sp.get("athleteId") ?? "").trim();
    const statusFilter = String(sp.get("status") ?? "").trim();

    if (!UUID_REGEX.test(actorId)) {
      return NextResponse.json({ error: "شناسه کاربر نامعتبر است." }, { status: 400 });
    }

    const { data: actor } = await supabase
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorId)
      .maybeSingle();

    if (!actor || actor.is_active === false) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const isAdmin = ADMIN_ROLES.has(String(actor.role || "").toLowerCase());

    let query = supabase
      .from("wallet_topup_requests")
      .select(
        "id, athlete_id, submitted_by, amount_toman, tracking_code, receipt_date_jalali, receipt_path, status, reject_reason, reviewed_by, reviewed_at, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(200);

    if (isAdmin) {
      if (athleteId && UUID_REGEX.test(athleteId)) {
        query = query.eq("athlete_id", athleteId);
      }
    } else {
      if (!athleteId || !UUID_REGEX.test(athleteId)) {
        return NextResponse.json({ error: "شناسه ورزشکار الزامی است." }, { status: 400 });
      }
      const { data: ath } = await supabase
        .from("profiles")
        .select("id, parent_id")
        .eq("id", athleteId)
        .maybeSingle();
      if (!ath || (ath.parent_id !== actorId && ath.id !== actorId)) {
        return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
      }
      query = query.eq("athlete_id", athleteId);
    }

    if (statusFilter && ["pending", "approved", "rejected"].includes(statusFilter)) {
      query = query.eq("status", statusFilter);
    }

    const { data: rows, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const list = rows ?? [];
    const athleteIds = Array.from(new Set(list.map((r) => String(r.athlete_id))));
    const namesMap: Record<string, string> = {};
    if (athleteIds.length > 0) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", athleteIds);
      for (const p of profs ?? []) {
        namesMap[String(p.id)] = String(p.full_name || "ورزشکار");
      }
    }

    let balanceToman = 0;
    const targetBalanceId = isAdmin && UUID_REGEX.test(athleteId) ? athleteId : !isAdmin ? athleteId : "";
    if (targetBalanceId && UUID_REGEX.test(targetBalanceId)) {
      const { data: txRows } = await supabase
        .from("athlete_wallet_transactions")
        .select("tx_type, amount_toman")
        .eq("athlete_id", targetBalanceId);
      balanceToman = (txRows ?? []).reduce((sum, t) => {
        const amt = Number(t.amount_toman || 0);
        if (t.tx_type === "shop_purchase" || t.tx_type === "tuition_settlement") {
          return sum - amt;
        }
        return sum + amt;
      }, 0);
    }

    return NextResponse.json(
      { ok: true, requests: list, athleteNames: namesMap, balanceToman },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = getServiceClient();
    if (!supabase) {
      return NextResponse.json({ error: "تنظیمات سرور ناقص است." }, { status: 500 });
    }

    const contentType = req.headers.get("content-type") || "";

    // حالت ۱: بررسی مدیر (تأیید یا رد درخواست شارژ)
    if (contentType.includes("application/json")) {
      const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
      const action = String(body?.action ?? "").trim();
      const actorId = String(body?.actorProfileId ?? "").trim();
      const requestId = String(body?.requestId ?? "").trim();

      if (!UUID_REGEX.test(actorId) || !UUID_REGEX.test(requestId)) {
        return NextResponse.json({ error: "شناسه نامعتبر است." }, { status: 400 });
      }

      const { data: actor } = await supabase
        .from("profiles")
        .select("id, role, is_active")
        .eq("id", actorId)
        .maybeSingle();

      if (!actor || actor.is_active === false || !ADMIN_ROLES.has(String(actor.role || "").toLowerCase())) {
        return NextResponse.json({ error: "فقط مدیر مجاز به بررسی شارژ است." }, { status: 403 });
      }

      if (action === "approve") {
        const { data, error } = await supabase.rpc("approve_wallet_topup_request", {
          p_request_id: requestId,
          p_reviewer_id: actorId,
        });
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        const row = Array.isArray(data) ? data[0] : data;
        if (!row?.ok) {
          return NextResponse.json({ error: row?.message || "تأیید ناموفق بود." }, { status: 400 });
        }
        return NextResponse.json({ ok: true, balanceAfter: Number(row.balance_after ?? 0), message: row.message });
      }

      if (action === "reject") {
        const reason = String(body?.reason ?? "").trim().slice(0, 250) || "مغایرت رسید یا کد پیگیری";
        const { error } = await supabase
          .from("wallet_topup_requests")
          .update({
            status: "rejected",
            reject_reason: reason,
            reviewed_by: actorId,
            reviewed_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq("id", requestId)
          .eq("status", "pending");
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ ok: true, message: "درخواست شارژ رد شد." });
      }

      return NextResponse.json({ error: "عملیات نامعتبر است." }, { status: 400 });
    }

    // حالت ۲: ثبت رسید شارژ کارت‌به‌کارت (multipart/form-data مشابه واریز شهریه)
    const formData = await req.formData();
    const actorId = String(formData.get("actorProfileId") || "").trim();
    const athleteId = String(formData.get("athleteId") || "").trim();
    const amountToman = Math.round(Number(formData.get("amount") || 0));
    const trackingCode = String(formData.get("trackingCode") || "").trim() || null;
    const receiptDateJalali = String(formData.get("receiptDateJalali") || "").trim();
    const file = formData.get("file");

    if (!UUID_REGEX.test(actorId) || !UUID_REGEX.test(athleteId)) {
      return NextResponse.json({ error: "شناسه کاربر یا ورزشکار نامعتبر است." }, { status: 400 });
    }
    if (!Number.isFinite(amountToman) || amountToman <= 0 || !receiptDateJalali) {
      return NextResponse.json({ error: "مبلغ و تاریخ واریز الزامی است." }, { status: 400 });
    }
    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json({ error: "آپلود تصویر رسید الزامی است." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "حجم فایل رسید نباید بیشتر از ۵ مگابایت باشد." }, { status: 400 });
    }
    if (file.type && !ALLOWED_MIME.has(file.type.toLowerCase())) {
      return NextResponse.json({ error: "فرمت رسید باید JPG، PNG، WEBP یا PDF باشد." }, { status: 400 });
    }

    const [actorRes, athleteRes] = await Promise.all([
      supabase.from("profiles").select("id, role, is_active").eq("id", actorId).maybeSingle(),
      supabase.from("profiles").select("id, parent_id").eq("id", athleteId).maybeSingle(),
    ]);

    if (!actorRes.data || actorRes.data.is_active === false || !athleteRes.data) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const role = String(actorRes.data.role || "").toLowerCase();
    const allowed =
      ADMIN_ROLES.has(role) ||
      actorId === athleteId ||
      (role === "parent" && athleteRes.data.parent_id === actorId);

    if (!allowed) {
      return NextResponse.json({ error: "دسترسی غیرمجاز برای شارژ کیف پول این ورزشکار." }, { status: 403 });
    }

    if (trackingCode) {
      const { data: dup } = await supabase
        .from("wallet_topup_requests")
        .select("id")
        .eq("athlete_id", athleteId)
        .eq("amount_toman", amountToman)
        .eq("receipt_date_jalali", receiptDateJalali)
        .eq("tracking_code", trackingCode)
        .neq("status", "rejected")
        .limit(1)
        .maybeSingle();

      if (dup) {
        return NextResponse.json({ error: "این رسید شارژ قبلاً ثبت شده است." }, { status: 409 });
      }
    }

    const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const objectPath = `wallet-topups/${athleteId}/${Date.now()}-${crypto.randomUUID()}.${ext || "jpg"}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadErr } = await supabase.storage
      .from("tuition-receipts")
      .upload(objectPath, buffer, {
        contentType: file.type || "image/jpeg",
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json({ error: `خطا در آپلود رسید: ${uploadErr.message}` }, { status: 500 });
    }

    const { data: inserted, error: insertErr } = await supabase
      .from("wallet_topup_requests")
      .insert({
        athlete_id: athleteId,
        submitted_by: actorId,
        amount_toman: amountToman,
        tracking_code: trackingCode,
        receipt_date_jalali: receiptDateJalali,
        receipt_path: objectPath,
        status: "pending",
      })
      .select("id, status, amount_toman")
      .single();

    if (insertErr) {
      await supabase.storage.from("tuition-receipts").remove([objectPath]).catch(() => null);
      return NextResponse.json({ error: `خطا در ثبت درخواست شارژ: ${insertErr.message}` }, { status: 500 });
    }

    return NextResponse.json({ ok: true, request: inserted }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
