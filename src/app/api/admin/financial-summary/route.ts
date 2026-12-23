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

async function verifyAdmin(
  supabaseAdmin: NonNullable<ReturnType<typeof getServiceClient>>,
  actorProfileId: string
) {
  if (!UUID_REGEX.test(actorProfileId)) return false;
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();
  const role = String(data?.role || "").toLowerCase();
  return Boolean(
    data && data.is_active !== false && (role === "admin" || role === "manager")
  );
}

export async function GET(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
      );
    }

    const actorProfileId = String(
      req.nextUrl.searchParams.get("actorProfileId") ?? ""
    ).trim();
    if (!(await verifyAdmin(supabaseAdmin, actorProfileId))) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const requestedTermId = String(
      req.nextUrl.searchParams.get("termId") ?? ""
    ).trim();

    const { data: termsData, error: termsErr } = await supabaseAdmin
      .from("terms")
      .select("id, title, is_active")
      .order("created_at", { ascending: false });

    if (termsErr) {
      return NextResponse.json(
        { error: `خطا در دریافت ترم‌ها: ${termsErr.message}` },
        { status: 500 }
      );
    }

    const terms = (termsData || []) as Array<{
      id: string;
      title: string;
      is_active: boolean;
    }>;

    const activeTermId =
      requestedTermId && UUID_REGEX.test(requestedTermId)
        ? requestedTermId
        : terms.find((t) => t.is_active)?.id || terms[0]?.id || "";

    // ۱. محاسبه خودکار شهریه‌های وصول‌شده در ترم انتخابی
    let tuitionCollected = 0;
    if (activeTermId) {
      const { data: termClasses } = await supabaseAdmin
        .from("classes")
        .select("id")
        .eq("term_id", activeTermId);

      const classIds = (termClasses || []).map((c) => c.id);
      if (classIds.length > 0) {
        const { data: enrollments } = await supabaseAdmin
          .from("enrollments")
          .select("paid_amount")
          .in("class_id", classIds);

        tuitionCollected = (enrollments || []).reduce(
          (sum, row) => sum + Math.max(0, Number(row.paid_amount || 0)),
          0
        );
      }
    }

    // ۲. دریافت ورودی‌ها و خروجی‌های ثبت‌شده در دفتر کل برای این ترم
    let ledgerQuery = supabaseAdmin
      .from("academy_financial_ledger")
      .select("id, term_id, entry_type, category, title, amount, entry_date_jalali, note, created_at")
      .order("created_at", { ascending: false });

    if (activeTermId) {
      ledgerQuery = ledgerQuery.eq("term_id", activeTermId);
    }

    const { data: entries, error: entriesErr } = await ledgerQuery;
    if (entriesErr) {
      return NextResponse.json(
        { error: `خطا در دریافت دفتر کل مالی: ${entriesErr.message}` },
        { status: 500 }
      );
    }

    const list = entries || [];
    const otherIncome = list
      .filter((e) => e.entry_type === "income")
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);

    const totalExpenses = list
      .filter((e) => e.entry_type === "expense")
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);

    const totalIncome = tuitionCollected + otherIncome;
    const netProfit = totalIncome - totalExpenses;

    return NextResponse.json(
      {
        ok: true,
        terms,
        activeTermId,
        summary: {
          tuitionCollected,
          otherIncome,
          totalIncome,
          totalExpenses,
          netProfit,
        },
        entries: list,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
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
    if (!(await verifyAdmin(supabaseAdmin, actorProfileId))) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const termId = String(body.termId ?? "").trim();
    const entryType = String(body.entryType ?? "").trim();
    const category = String(body.category ?? "").trim();
    const title = String(body.title ?? "").trim();
    const amount = Number(body.amount);
    const entryDateJalali = String(body.entryDateJalali ?? "").trim() || null;
    const note = String(body.note ?? "").trim() || null;

    if (entryType !== "income" && entryType !== "expense") {
      return NextResponse.json(
        { error: "نوع تراکنش باید ورودی یا خروجی باشد." },
        { status: 400 }
      );
    }

    if (!category || !title || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "دسته‌بندی، عنوان و مبلغ معتبر (بزرگ‌تر از صفر) الزامی است." },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("academy_financial_ledger")
      .insert({
        term_id: UUID_REGEX.test(termId) ? termId : null,
        entry_type: entryType,
        category,
        title,
        amount: Math.round(amount),
        entry_date_jalali: entryDateJalali,
        note,
        created_by: actorProfileId,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        { error: `خطا در ثبت تراکنش: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { ok: true, entry: data },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور ناقص است." },
        { status: 500 }
      );
    }

    const actorProfileId = String(
      req.nextUrl.searchParams.get("actorProfileId") ?? ""
    ).trim();
    const id = String(req.nextUrl.searchParams.get("id") ?? "").trim();

    if (!(await verifyAdmin(supabaseAdmin, actorProfileId))) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "شناسه ردیف نامعتبر است." }, { status: 400 });
    }

    const { error } = await supabaseAdmin
      .from("academy_financial_ledger")
      .delete()
      .eq("id", id);

    if (error) {
      return NextResponse.json(
        { error: `خطا در حذف ردیف: ${error.message}` },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای غیرمنتظره در سرور" },
      { status: 500 }
    );
  }
}
