import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_ROLES = new Set(["athlete", "coach", "parent", "admin"]);

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/\s+/g, "")
    .trim();
}

function generateRandomPass(len = 6): string {
  const chars = "23456789abcdefghjkmnpqrstuvwxyz";
  let out = "";
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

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

    const actorProfileId = String(body.actorProfileId ?? "").trim();
    if (!UUID_REGEX.test(actorProfileId)) {
      return NextResponse.json(
        { error: "شناسه مدیر نامعتبر است." },
        { status: 401 }
      );
    }

    const { data: actor, error: actorErr } = await supabaseAdmin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", actorProfileId)
      .maybeSingle();

    const actorRole = String(actor?.role || "").toLowerCase();
    if (
      actorErr ||
      !actor ||
      actor.is_active === false ||
      (actorRole !== "admin" && actorRole !== "manager")
    ) {
      return NextResponse.json(
        { error: "فقط مدیر یا سرپرست مجاز به ثبت عضو جدید است." },
        { status: 403 }
      );
    }

    const cleanName = String(body.full_name ?? "")
      .trim()
      .replace(/\s+/g, " ");
    if (!cleanName) {
      return NextResponse.json(
        { error: "وارد کردن نام و نام خانوادگی الزامی است." },
        { status: 400 }
      );
    }

    const roleRaw = String(body.role ?? "athlete").toLowerCase();
    const role = VALID_ROLES.has(roleRaw) ? roleRaw : "athlete";

    const normalizedPhone = normalizeDigits(String(body.phone ?? ""));
    const newId = crypto.randomUUID();
    const finalPhone = normalizedPhone || "pending-" + newId.slice(0, 8);
    const finalUsername =
      normalizeDigits(String(body.username ?? "")).toLowerCase() ||
      (/^09\d{9}$/.test(normalizedPhone)
        ? normalizedPhone
        : "ks" + String(Math.floor(1000 + Math.random() * 9000)));
    const finalPassword =
      normalizeDigits(String(body.password ?? "")) || generateRandomPass(6);

    const parentIdRaw = String(body.parent_id ?? "").trim();
    const parentId =
      role === "athlete" && UUID_REGEX.test(parentIdRaw) ? parentIdRaw : null;

    const { error: insertErr } = await supabaseAdmin.from("profiles").insert({
      id: newId,
      full_name: cleanName,
      phone: finalPhone,
      username: finalUsername,
      role,
      parent_id: parentId,
      is_active: true,
    });

    if (insertErr) {
      return NextResponse.json(
        {
          error:
            insertErr.code === "23505"
              ? "شماره موبایل یا نام کاربری واردشده تکراری است."
              : "خطا در ثبت عضو: " + insertErr.message,
        },
        { status: insertErr.code === "23505" ? 409 : 500 }
      );
    }

    const { error: rpcErr } = await supabaseAdmin.rpc(
      "kasra_admin_set_credentials",
      {
        p_target_id: newId,
        p_new_username: finalUsername,
        p_new_password: finalPassword,
      }
    );

    if (role === "athlete") {
      const levelId = Math.min(
        5,
        Math.max(1, Number(body.current_level_id ?? 1) || 1)
      );
      const emergencyPhone =
        normalizeDigits(String(body.emergency_contact_phone ?? "")) || null;
      await supabaseAdmin.from("athlete_profiles").insert({
        athlete_id: newId,
        current_level_id: levelId,
        emergency_contact_phone: emergencyPhone,
        is_term_profile_finalized: false,
      });
    } else if (role === "coach" || (role === "admin" && body.admin_also_coach)) {
      await supabaseAdmin.from("coach_profiles").upsert(
        {
          coach_id: newId,
          base_salary_per_session: 0,
          monthly_fixed_allowance: 0,
          is_public: true,
        },
        { onConflict: "coach_id", ignoreDuplicates: true }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        id: newId,
        username: finalUsername,
        password: finalPassword,
        credentialWarning: rpcErr ? rpcErr.message : null,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
