import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_ROLES = [
  "athlete",
  "parent",
  "coach",
  "instructor",
  "admin",
  "manager",
] as const;
type AllowedRole = (typeof ALLOWED_ROLES)[number];

interface SendPushBody {
  senderProfileId?: string;
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
  icon?: string;
  target?: "all" | "role" | "profiles";
  role?: string;
  profileIds?: string[];
}

interface SubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

function getSupabaseAdmin() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  if (!url || !serviceRoleKey) {
    return null;
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function sanitizeRelativeUrl(raw?: string): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/dashboard";
  }
  return trimmed;
}

function sanitizeIconUrl(raw?: string): string | undefined {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return undefined;
  if (
    (trimmed.startsWith("/") && !trimmed.startsWith("//")) ||
    trimmed.startsWith("https://")
  ) {
    return trimmed;
  }
  return undefined;
}

function normalizeVapidSubject(raw: string): string {
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("mailto:") &&
    !trimmed.startsWith("https://") &&
    trimmed.includes("@")
  ) {
    return `mailto:${trimmed}`;
  }
  return trimmed;
}

function verifySecretHeader(req: Request): boolean {
  const secret = process.env.PUSH_ADMIN_SECRET || "";
  if (!secret) return false;

  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  if (!token) return false;

  const a = Buffer.from(secret);
  const b = Buffer.from(token);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function expandTargetRoles(role: AllowedRole): AllowedRole[] {
  if (role === "coach") return ["coach", "instructor"];
  if (role === "admin") return ["admin", "manager"];
  return [role];
}

export async function POST(req: Request) {
  try {
    const publicKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
    const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
    const rawSubject = (process.env.VAPID_SUBJECT || "").trim();

    if (!publicKey || !privateKey || !rawSubject) {
      return NextResponse.json(
        {
          error:
            "متغیرهای VAPID در سرور تنظیم نشده‌اند (NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT).",
        },
        { status: 500 }
      );
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json(
        { error: "تنظیمات Supabase در سرور ناقص است." },
        { status: 500 }
      );
    }

    const payload = (await req.json()) as SendPushBody;
    const title = String(payload.title || "").trim();
    const bodyText = String(payload.body || "").trim();
    const target = payload.target || "profiles";

    if (!title || !bodyText) {
      return NextResponse.json(
        { error: "عنوان و متن اعلان الزامی است." },
        { status: 400 }
      );
    }

    if (target !== "all" && target !== "role" && target !== "profiles") {
      return NextResponse.json(
        { error: "نوع گروه هدف نامعتبر است." },
        { status: 400 }
      );
    }

    const hasValidSecret = verifySecretHeader(req);
    let senderRole: "admin" | "coach" = "admin";

    if (!hasValidSecret) {
      const senderProfileId = String(payload.senderProfileId || "").trim();
      if (!UUID_REGEX.test(senderProfileId)) {
        return NextResponse.json(
          { error: "دسترسی غیرمجاز: شناسه فرستنده نامعتبر است." },
          { status: 401 }
        );
      }

      const { data: sender, error: senderErr } = await supabase
        .from("profiles")
        .select("id, role, is_active")
        .eq("id", senderProfileId)
        .maybeSingle();

      if (senderErr || !sender || sender.is_active === false) {
        return NextResponse.json(
          { error: "حساب فرستنده یافت نشد یا غیرفعال است." },
          { status: 403 }
        );
      }

      if (
        sender.role !== "admin" &&
        sender.role !== "manager" &&
        sender.role !== "coach" &&
        sender.role !== "instructor"
      ) {
        return NextResponse.json(
          { error: "فقط مدیر یا مربی مجاز به ارسال اعلان است." },
          { status: 403 }
        );
      }

      senderRole =
        sender.role === "coach" || sender.role === "instructor"
          ? "coach"
          : "admin";
    }

    if (senderRole === "coach" && target === "all") {
      return NextResponse.json(
        { error: "ارسال همگانی فقط برای مدیر مجاز است." },
        { status: 403 }
      );
    }

    let subscriptions: SubscriptionRow[] = [];

    if (target === "all") {
      const { data, error } = await supabase
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth")
        .eq("is_active", true);

      if (error) {
        return NextResponse.json(
          { error: "خطا در دریافت دستگاه‌ها: " + error.message },
          { status: 500 }
        );
      }
      subscriptions = (data || []) as SubscriptionRow[];
    } else if (target === "role") {
      const role = String(payload.role || "").trim() as AllowedRole;
      if (!ALLOWED_ROLES.includes(role)) {
        return NextResponse.json(
          { error: "نقش هدف نامعتبر است." },
          { status: 400 }
        );
      }
      if (senderRole === "coach" && role !== "athlete" && role !== "parent") {
        return NextResponse.json(
          { error: "مربی فقط می‌تواند برای ورزشکاران و والدین اعلان ارسال کند." },
          { status: 403 }
        );
      }

      const targetRoles = expandTargetRoles(role);
      const { data: roleProfiles, error: roleErr } = await supabase
        .from("profiles")
        .select("id")
        .in("role", targetRoles)
        .or("is_active.is.null,is_active.eq.true");

      if (roleErr) {
        return NextResponse.json(
          { error: "خطا در دریافت فهرست کاربران: " + roleErr.message },
          { status: 500 }
        );
      }

      const targetIds = (roleProfiles || []).map((p) => String(p.id));
      if (targetIds.length === 0) {
        return NextResponse.json({
          ok: true,
          total: 0,
          sent: 0,
          failed: 0,
          deactivated: 0,
        });
      }

      const { data, error } = await supabase
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth")
        .eq("is_active", true)
        .in("profile_id", targetIds);

      if (error) {
        return NextResponse.json(
          { error: "خطا در دریافت دستگاه‌های گروه هدف: " + error.message },
          { status: 500 }
        );
      }
      subscriptions = (data || []) as SubscriptionRow[];
    } else {
      const ids = Array.from(
        new Set(
          (Array.isArray(payload.profileIds) ? payload.profileIds : [])
            .map((id) => String(id || "").trim())
            .filter((id) => UUID_REGEX.test(id))
        )
      );

      if (ids.length === 0) {
        return NextResponse.json(
          { error: "حداقل یک گیرنده معتبر انتخاب کنید." },
          { status: 400 }
        );
      }

      const { data, error } = await supabase
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth")
        .eq("is_active", true)
        .in("profile_id", ids);

      if (error) {
        return NextResponse.json(
          { error: "خطا در دریافت دستگاه‌های گیرنده: " + error.message },
          { status: 500 }
        );
      }
      subscriptions = (data || []) as SubscriptionRow[];
    }

    if (subscriptions.length === 0) {
      return NextResponse.json({
        ok: true,
        total: 0,
        sent: 0,
        failed: 0,
        deactivated: 0,
      });
    }

    webpush.setVapidDetails(
      normalizeVapidSubject(rawSubject),
      publicKey,
      privateKey
    );

    const icon = sanitizeIconUrl(payload.icon);
    const notificationPayload = JSON.stringify({
      title: title.slice(0, 120),
      body: bodyText.slice(0, 500),
      url: sanitizeRelativeUrl(payload.url),
      tag: String(payload.tag || "kasra-general").slice(0, 80),
      ...(icon ? { icon } : {}),
    });

    const results = await Promise.allSettled(
      subscriptions.map((sub) =>
        webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          notificationPayload
        )
      )
    );

    let sent = 0;
    let failed = 0;
    const expiredEndpoints: string[] = [];

    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        sent += 1;
      } else {
        failed += 1;
        const reason = result.reason as { statusCode?: unknown } | undefined;
        const statusCode =
          typeof reason?.statusCode === "number" ? reason.statusCode : undefined;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.push(subscriptions[index].endpoint);
        } else {
          console.error("Push send error:", statusCode, result.reason);
        }
      }
    });

    if (expiredEndpoints.length > 0) {
      await supabase
        .from("push_subscriptions")
        .update({ is_active: false })
        .in("endpoint", expiredEndpoints);
    }

    return NextResponse.json({
      ok: true,
      total: subscriptions.length,
      sent,
      failed,
      deactivated: expiredEndpoints.length,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "خطای غیرمنتظره در ارسال اعلان.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
