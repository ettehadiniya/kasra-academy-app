import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSupabaseAdmin() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  if (!url || !serviceRoleKey) {
    return null;
  }

  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function verifyAdmin(supabase: any, actorProfileId?: string | null) {
  const id = String(actorProfileId || "").trim();
  if (!UUID_REGEX.test(id)) return false;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", id)
    .maybeSingle();

  if (error || !data || data.is_active === false) return false;
  return data.role === "admin" || data.role === "manager";
}

function slugify(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-_]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || `product-${Date.now()}`;
}

export async function GET(req: Request) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "تنظیمات Supabase در سرور ناقص است." },
      { status: 500 }
    );
  }

  const { searchParams } = new URL(req.url);
  const actorProfileId = searchParams.get("actorProfileId");
  const isAllowed = await verifyAdmin(supabase, actorProfileId);
  if (!isAllowed) {
    return NextResponse.json(
      { error: "دسترسی غیرمجاز: فقط مدیر آکادمی مجاز است." },
      { status: 403 }
    );
  }

  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("is_featured", { ascending: false })
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: "خطا در دریافت محصولات: " + error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ products: data || [] });
}

export async function POST(req: Request) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "تنظیمات Supabase در سرور ناقص است." },
      { status: 500 }
    );
  }

  try {
    const contentType = req.headers.get("content-type") || "";

    // حالت آپلود عکس محصول
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const actorProfileId = String(formData.get("actorProfileId") || "");
      const file = formData.get("file");

      const isAllowed = await verifyAdmin(supabase, actorProfileId);
      if (!isAllowed) {
        return NextResponse.json(
          { error: "دسترسی غیرمجاز برای آپلود تصویر." },
          { status: 403 }
        );
      }

      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "فایل تصویر انتخاب نشده است." },
          { status: 400 }
        );
      }

      if (file.size > 5 * 1024 * 1024) {
        return NextResponse.json(
          { error: "حجم عکس نباید بیشتر از ۵ مگابایت باشد." },
          { status: 400 }
        );
      }

      const ext = (file.name.split(".").pop() || "jpg")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      const fileName = `prod-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}.${ext || "jpg"}`;

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const { error: uploadErr } = await supabase.storage
        .from("products")
        .upload(fileName, buffer, {
          contentType: file.type || "image/jpeg",
          upsert: true,
        });

      if (uploadErr) {
        return NextResponse.json(
          { error: "خطا در آپلود تصویر: " + uploadErr.message },
          { status: 500 }
        );
      }

      const { data: pub } = supabase.storage
        .from("products")
        .getPublicUrl(fileName);

      return NextResponse.json({ ok: true, url: pub.publicUrl });
    }

    // حالت ایجاد یا ویرایش محصول
    const body = await req.json();
    const isAllowed = await verifyAdmin(supabase, body.actorProfileId);
    if (!isAllowed) {
      return NextResponse.json(
        { error: "دسترسی غیرمجاز: فقط مدیر آکادمی مجاز است." },
        { status: 403 }
      );
    }

    const title = String(body.title || "").trim();
    if (!title) {
      return NextResponse.json(
        { error: "عنوان محصول الزامی است." },
        { status: 400 }
      );
    }

    const price = Math.max(0, Math.round(Number(body.price || 0)));
    const compareAtRaw = body.compare_at_price;
    const compareAtPrice =
      compareAtRaw !== null &&
      compareAtRaw !== undefined &&
      String(compareAtRaw).trim() !== ""
        ? Math.max(0, Math.round(Number(compareAtRaw)))
        : null;

    const variants = Array.isArray(body.variants)
      ? body.variants.map((v: unknown) => String(v || "").trim()).filter(Boolean)
      : String(body.variants || "")
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean);

    const record = {
      slug: slugify(String(body.slug || title)),
      title,
      category: String(body.category || "تجهیزات ورزشی").trim(),
      summary: body.summary ? String(body.summary).trim() : null,
      description: body.description ? String(body.description).trim() : null,
      price,
      compare_at_price: compareAtPrice,
      image_url: body.image_url ? String(body.image_url).trim() : null,
      variants,
      stock_qty: Math.max(0, Math.round(Number(body.stock_qty || 0))),
      is_featured: Boolean(body.is_featured),
      is_active: body.is_active !== false,
      sort_order: Math.round(Number(body.sort_order || 0)),
    };

    if (body.id && UUID_REGEX.test(String(body.id))) {
      const { data, error } = await supabase
        .from("products")
        .update(record)
        .eq("id", String(body.id))
        .select("*")
        .single();

      if (error) {
        return NextResponse.json(
          { error: "خطا در ویرایش محصول: " + error.message },
          { status: 500 }
        );
      }
      return NextResponse.json({ ok: true, product: data });
    }

    const { data, error } = await supabase
      .from("products")
      .insert(record)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        { error: "خطا در ثبت محصول: " + error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, product: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "تنظیمات Supabase در سرور ناقص است." },
      { status: 500 }
    );
  }

  try {
    const body = await req.json();
    const isAllowed = await verifyAdmin(supabase, body.actorProfileId);
    if (!isAllowed) {
      return NextResponse.json({ error: "دسترسی غیرمجاز." }, { status: 403 });
    }

    const id = String(body.id || "").trim();
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: "شناسه محصول نامعتبر است." },
        { status: 400 }
      );
    }

    const patch: Record<string, unknown> = {};
    if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
    if (typeof body.is_featured === "boolean")
      patch.is_featured = body.is_featured;
    if (body.stock_qty !== undefined)
      patch.stock_qty = Math.max(0, Math.round(Number(body.stock_qty || 0)));

    const { data, error } = await supabase
      .from("products")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        { error: "خطا در به‌روزرسانی: " + error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, product: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { error: "تنظیمات Supabase در سرور ناقص است." },
      { status: 500 }
    );
  }

  const { searchParams } = new URL(req.url);
  const actorProfileId = searchParams.get("actorProfileId");
  const id = String(searchParams.get("id") || "").trim();

  const isAllowed = await verifyAdmin(supabase, actorProfileId);
  if (!isAllowed) {
    return NextResponse.json({ error: "دسترسی غیرمجاز." }, { status: 403 });
  }

  if (!UUID_REGEX.test(id)) {
    return NextResponse.json(
      { error: "شناسه محصول نامعتبر است." },
      { status: 400 }
    );
  }

  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) {
    return NextResponse.json(
      { error: "خطا در حذف محصول: " + error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
