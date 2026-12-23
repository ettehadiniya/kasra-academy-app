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

    // ۱. دریافت کلاس‌های ترم و مربیان آن‌ها
    let classesFinance: Array<{
      id: string;
      class_code: string;
      title: string;
      coach_id: string | null;
      coach_name: string;
      assistant_coach_id: string | null;
      assistant_coach_name: string | null;
      hall_hourly_rate: number;
      session_duration_hours: number;
      planned_sessions: number;
      canceled_sessions: number;
      effective_sessions: number;
      hall_rent_total: number;
      coach_session_rate: number;
      coach_absent_sessions: number;
      coach_paid_sessions: number;
      coach_payroll_total: number;
      assistant_session_rate: number;
      assistant_absent_sessions: number;
      assistant_paid_sessions: number;
      assistant_payroll_total: number;
    }> = [];

    let tuitionCollected = 0;

    if (activeTermId) {
      const { data: termClasses, error: clsErr } = await supabaseAdmin
        .from("classes")
        .select(
          "id, class_code, title, coach_id, assistant_coach_id, hall_hourly_rate, session_duration_hours, planned_sessions, canceled_sessions, coach_session_rate, coach_absent_sessions, assistant_session_rate, assistant_absent_sessions"
        )
        .eq("term_id", activeTermId)
        .order("class_code", { ascending: true });

      if (clsErr) {
        return NextResponse.json(
          { error: `خطا در دریافت اطلاعات مالی کلاس‌ها: ${clsErr.message}` },
          { status: 500 }
        );
      }

      const rawClasses = termClasses || [];
      const classIds = rawClasses.map((c) => c.id);

      // دریافت نام مربی‌ها
      const coachIds = Array.from(
        new Set(
          rawClasses
            .flatMap((c) => [c.coach_id, c.assistant_coach_id])
            .filter((id): id is string => Boolean(id))
        )
      );

      const coachNameMap = new Map<string, string>();
      if (coachIds.length > 0) {
        const { data: coaches } = await supabaseAdmin
          .from("profiles")
          .select("id, full_name")
          .in("id", coachIds);
        for (const p of coaches || []) {
          coachNameMap.set(p.id, p.full_name || "مربی");
        }
      }

      classesFinance = rawClasses.map((c) => {
        const hourly = Math.max(0, Number(c.hall_hourly_rate || 0));
        const duration = Math.max(0, Number(c.session_duration_hours || 1.5));
        const planned = Math.max(0, Number(c.planned_sessions || 0));
        const canceled = Math.max(0, Number(c.canceled_sessions || 0));
        const effectiveSessions = Math.max(0, planned - canceled);
        const hallRentTotal = Math.round(effectiveSessions * duration * hourly);

        const coachRate = Math.max(0, Number(c.coach_session_rate || 0));
        const coachAbsent = Math.max(0, Number(c.coach_absent_sessions || 0));
        const coachPaidSessions = Math.max(0, effectiveSessions - coachAbsent);
        const coachPayrollTotal = Math.round(coachPaidSessions * coachRate);

        const asstRate = Math.max(0, Number(c.assistant_session_rate || 0));
        const asstAbsent = Math.max(
          0,
          Number(c.assistant_absent_sessions || 0)
        );
        const asstPaidSessions = c.assistant_coach_id
          ? Math.max(0, effectiveSessions - asstAbsent)
          : 0;
        const asstPayrollTotal = Math.round(asstPaidSessions * asstRate);

        return {
          id: c.id,
          class_code: c.class_code || "—",
          title: c.title || "کلاس",
          coach_id: c.coach_id,
          coach_name: c.coach_id
            ? coachNameMap.get(c.coach_id) || "تعیین نشده"
            : "تعیین نشده",
          assistant_coach_id: c.assistant_coach_id,
          assistant_coach_name: c.assistant_coach_id
            ? coachNameMap.get(c.assistant_coach_id) || "کمک‌مربی"
            : null,
          hall_hourly_rate: hourly,
          session_duration_hours: duration,
          planned_sessions: planned,
          canceled_sessions: canceled,
          effective_sessions: effectiveSessions,
          hall_rent_total: hallRentTotal,
          coach_session_rate: coachRate,
          coach_absent_sessions: coachAbsent,
          coach_paid_sessions: coachPaidSessions,
          coach_payroll_total: coachPayrollTotal,
          assistant_session_rate: asstRate,
          assistant_absent_sessions: asstAbsent,
          assistant_paid_sessions: asstPaidSessions,
          assistant_payroll_total: asstPayrollTotal,
        };
      });

      // ۲. محاسبه خودکار شهریه‌های وصول‌شده در ترم انتخابی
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

    // ۳. دریافت ورودی‌ها و خروجی‌های دستی (تجهیزات، تبلیغات، اسپانسرها و...)
    let ledgerQuery = supabaseAdmin
      .from("academy_financial_ledger")
      .select(
        "id, term_id, entry_type, category, title, amount, entry_date_jalali, note, created_at"
      )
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

    const manualExpenses = list
      .filter((e) => e.entry_type === "expense")
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);

    const totalHallRent = classesFinance.reduce(
      (sum, c) => sum + c.hall_rent_total,
      0
    );
    const totalCoachPayroll = classesFinance.reduce(
      (sum, c) => sum + c.coach_payroll_total + c.assistant_payroll_total,
      0
    );

    const totalIncome = tuitionCollected + otherIncome;
    const totalExpenses = totalHallRent + totalCoachPayroll + manualExpenses;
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
          totalHallRent,
          totalCoachPayroll,
          manualExpenses,
          totalExpenses,
          netProfit,
        },
        classesFinance,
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
    if (!(await verifyAdmin(supabaseAdmin, actorProfileId))) {
      return NextResponse.json({ error: "دسترسی غیرمجاز است." }, { status: 403 });
    }

    const action = String(body.action ?? "").trim();

    // ۱. ویرایش تنظیمات اجاره سالن، تعطیلی جلسات، نرخ مربی و غیبت مربی برای یک کلاس
    if (action === "update_class_finance") {
      const classId = String(body.classId ?? "").trim();
      if (!UUID_REGEX.test(classId)) {
        return NextResponse.json(
          { error: "شناسه کلاس نامعتبر است." },
          { status: 400 }
        );
      }

      const updatePayload: Record<string, number> = {};
      const numFields = [
        "hall_hourly_rate",
        "session_duration_hours",
        "planned_sessions",
        "canceled_sessions",
        "coach_session_rate",
        "coach_absent_sessions",
        "assistant_session_rate",
        "assistant_absent_sessions",
      ] as const;

      for (const field of numFields) {
        if (body[field] !== undefined) {
          const val = Number(body[field]);
          if (!Number.isFinite(val) || val < 0) {
            return NextResponse.json(
              { error: `مقدار فیلد ${field} نامعتبر است.` },
              { status: 400 }
            );
          }
          updatePayload[field] =
            field === "session_duration_hours" ? val : Math.round(val);
        }
      }

      const { error } = await supabaseAdmin
        .from("classes")
        .update(updatePayload)
        .eq("id", classId);

      if (error) {
        return NextResponse.json(
          { error: `خطا در ذخیره تنظیمات مالی کلاس: ${error.message}` },
          { status: 500 }
        );
      }

      return NextResponse.json({ ok: true }, { status: 200 });
    }

    // ۲. ویرایش ردیف‌های دفتر کل (تجهیزات، تبلیغات، اسپانسرها و...)
    if (action === "update_ledger_entry") {
      const id = String(body.id ?? "").trim();
      const category = String(body.category ?? "").trim();
      const title = String(body.title ?? "").trim();
      const amount = Number(body.amount);
      const entryDateJalali = String(body.entryDateJalali ?? "").trim() || null;

      if (
        !UUID_REGEX.test(id) ||
        !category ||
        !title ||
        !Number.isFinite(amount) ||
        amount <= 0
      ) {
        return NextResponse.json(
          { error: "اطلاعات ویرایش ردیف مالی نامعتبر است." },
          { status: 400 }
        );
      }

      const { error } = await supabaseAdmin
        .from("academy_financial_ledger")
        .update({
          category,
          title,
          amount: Math.round(amount),
          entry_date_jalali: entryDateJalali,
        })
        .eq("id", id);

      if (error) {
        return NextResponse.json(
          { error: `خطا در ویرایش ردیف مالی: ${error.message}` },
          { status: 500 }
        );
      }

      return NextResponse.json({ ok: true }, { status: 200 });
    }

    return NextResponse.json({ error: "عملیات نامعتبر است." }, { status: 400 });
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
      return NextResponse.json(
        { error: "شناسه ردیف نامعتبر است." },
        { status: 400 }
      );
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
