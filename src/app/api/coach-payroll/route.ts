import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const STAFF_ROLES = ["admin", "manager", "coach", "instructor"] as const;
const PAY_STATUSES = ["pending", "paid", "on_hold"] as const;

type StaffRole = (typeof STAFF_ROLES)[number];
type PayrollStatus = (typeof PAY_STATUSES)[number];

function getServiceClient() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

async function authorizeStaff(
  supabaseAdmin: ServiceClient,
  actorProfileId: string
): Promise<{ ok: true; role: StaffRole } | { ok: false; response: NextResponse }> {
  if (!UUID_REGEX.test(actorProfileId)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "شناسه کاربر نامعتبر است." },
        { status: 401 }
      ),
    };
  }

  const { data: profile, error } = await supabaseAdmin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();

  if (error || !profile) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "پروفایل کاربری یافت نشد." },
        { status: 401 }
      ),
    };
  }

  const role = String(profile.role);
  if (profile.is_active === false || !STAFF_ROLES.includes(role as StaffRole)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "فقط مدیر و مربی فعال به این بخش دسترسی دارند." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, role: role as StaffRole };
}

export async function GET(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور (Liara) کامل نیست." },
        { status: 500 }
      );
    }

    const sp = req.nextUrl.searchParams;
    const actorProfileId = String(sp.get("actorProfileId") ?? "").trim();
    const requestedTermId = String(sp.get("term_id") ?? "").trim();

    const auth = await authorizeStaff(supabaseAdmin, actorProfileId);
    if (!auth.ok) return auth.response;

    const isAdmin = auth.role === "admin" || auth.role === "manager";

    const [termsRes, profsRes, coachProfRes, classesRes, payrollRes] =
      await Promise.all([
        supabaseAdmin
          .from("terms")
          .select("id, title, status, start_date")
          .order("start_date", { ascending: false }),
        isAdmin
          ? supabaseAdmin
              .from("profiles")
              .select("id, full_name, role, is_active")
              .in("role", ["coach", "instructor", "admin", "manager"])
              .order("full_name", { ascending: true })
          : supabaseAdmin
              .from("profiles")
              .select("id, full_name, role, is_active")
              .eq("id", actorProfileId),
        isAdmin
          ? supabaseAdmin
              .from("coach_profiles")
              .select("coach_id, base_salary_per_session, monthly_fixed_allowance, coaching_grade")
          : supabaseAdmin
              .from("coach_profiles")
              .select("coach_id, base_salary_per_session, monthly_fixed_allowance, coaching_grade")
              .eq("coach_id", actorProfileId),
        supabaseAdmin
          .from("classes")
          .select("id, term_id, class_code, title, coach_id, assistant_coach_id"),
        isAdmin
          ? supabaseAdmin
              .from("coach_payroll")
              .select("*")
              .order("created_at", { ascending: false })
          : supabaseAdmin
              .from("coach_payroll")
              .select("*")
              .eq("coach_id", actorProfileId)
              .order("created_at", { ascending: false }),
      ]);

    const firstErr =
      termsRes.error ||
      profsRes.error ||
      coachProfRes.error ||
      classesRes.error ||
      payrollRes.error;
    if (firstErr) {
      return NextResponse.json({ error: firstErr.message }, { status: 500 });
    }

    const terms = (termsRes.data ?? []) as Array<{
      id: string;
      title: string;
      status: string;
    }>;
    const activeTerm =
      terms.find((t) => t.id === requestedTermId) ||
      terms.find((t) => t.status === "active") ||
      terms[0] ||
      null;
    const selectedTermId = activeTerm?.id ?? "";

    const termClasses = selectedTermId
      ? (classesRes.data ?? []).filter(
          (c: { term_id: string }) => c.term_id === selectedTermId
        )
      : classesRes.data ?? [];

    const classIds = termClasses.map((c: { id: string }) => c.id);

    const uniqueSessionsByClass = new Map<string, Set<number>>();
    if (classIds.length > 0) {
      const [attRes, logRes] = await Promise.all([
        supabaseAdmin
          .from("attendance")
          .select("class_id, session_number")
          .in("class_id", classIds),
        supabaseAdmin
          .from("session_logs")
          .select("class_id, session_number")
          .in("class_id", classIds),
      ]);

      for (const row of (attRes.data ?? []) as Array<{
        class_id: string;
        session_number: number;
      }>) {
        if (!row.class_id || !row.session_number) continue;
        if (!uniqueSessionsByClass.has(row.class_id)) {
          uniqueSessionsByClass.set(row.class_id, new Set());
        }
        uniqueSessionsByClass.get(row.class_id)!.add(Number(row.session_number));
      }

      for (const row of (logRes.data ?? []) as Array<{
        class_id: string;
        session_number: number;
      }>) {
        if (!row.class_id || !row.session_number) continue;
        if (!uniqueSessionsByClass.has(row.class_id)) {
          uniqueSessionsByClass.set(row.class_id, new Set());
        }
        uniqueSessionsByClass.get(row.class_id)!.add(Number(row.session_number));
      }
    }

    const rateByCoach = new Map<
      string,
      {
        base_salary_per_session: number;
        monthly_fixed_allowance: number;
        coaching_grade: string | null;
      }
    >();
    for (const cp of (coachProfRes.data ?? []) as Array<{
      coach_id: string;
      base_salary_per_session: number;
      monthly_fixed_allowance: number;
      coaching_grade: string | null;
    }>) {
      rateByCoach.set(cp.coach_id, {
        base_salary_per_session: Number(cp.base_salary_per_session || 0),
        monthly_fixed_allowance: Number(cp.monthly_fixed_allowance || 0),
        coaching_grade: cp.coaching_grade ?? null,
      });
    }

    const coaches = (profsRes.data ?? [])
      .filter(
        (p: { id: string; role: string; is_active: boolean }) =>
          p.role === "coach" ||
          p.role === "instructor" ||
          rateByCoach.has(p.id) ||
          termClasses.some(
            (c: { coach_id: string | null; assistant_coach_id: string | null }) =>
              c.coach_id === p.id || c.assistant_coach_id === p.id
          )
      )
      .map((p: { id: string; full_name: string; role: string }) => {
        const rates = rateByCoach.get(p.id);
        let primarySessions = 0;
        let assistantSessions = 0;
        const primaryClassCodes: string[] = [];

        for (const c of termClasses as Array<{
          id: string;
          class_code: string;
          coach_id: string | null;
          assistant_coach_id: string | null;
        }>) {
          const heldCount = uniqueSessionsByClass.get(c.id)?.size ?? 0;
          if (c.coach_id === p.id) {
            primarySessions += heldCount;
            primaryClassCodes.push(c.class_code);
          } else if (c.assistant_coach_id === p.id) {
            assistantSessions += heldCount;
          }
        }

        return {
          coach_id: p.id,
          full_name: p.full_name,
          role: p.role,
          coaching_grade: rates?.coaching_grade ?? null,
          base_salary_per_session: rates?.base_salary_per_session ?? 0,
          monthly_fixed_allowance: rates?.monthly_fixed_allowance ?? 0,
          primary_sessions: primarySessions,
          assistant_sessions: assistantSessions,
          primary_class_codes: primaryClassCodes,
        };
      });

    return NextResponse.json(
      {
        ok: true,
        isAdmin,
        terms,
        selectedTermId,
        coaches,
        payrolls: payrollRes.data ?? [],
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطای غیرمنتظره در دریافت حق‌الزحمه";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabaseAdmin = getServiceClient();
    if (!supabaseAdmin) {
      return NextResponse.json(
        { error: "تنظیمات SUPABASE_SERVICE_ROLE_KEY در سرور (Liara) کامل نیست." },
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
    const action = String(body.action ?? "").trim();
    const auth = await authorizeStaff(supabaseAdmin, actorProfileId);
    if (!auth.ok) return auth.response;

    if (auth.role !== "admin" && auth.role !== "manager") {
      return NextResponse.json(
        { error: "فقط مدیر مجاز به تغییر نرخ یا صدور حق‌الزحمه است." },
        { status: 403 }
      );
    }

    if (action === "update_rate") {
      const coachId = String(body.coach_id ?? "").trim();
      const rate = Math.max(0, Math.round(Number(body.base_salary_per_session) || 0));
      const allowance = Math.max(
        0,
        Math.round(Number(body.monthly_fixed_allowance) || 0)
      );

      if (!UUID_REGEX.test(coachId)) {
        return NextResponse.json(
          { error: "شناسه مربی نامعتبر است." },
          { status: 400 }
        );
      }

      const { data: existing } = await supabaseAdmin
        .from("coach_profiles")
        .select("coach_id")
        .eq("coach_id", coachId)
        .maybeSingle();

      const { error } = existing
        ? await supabaseAdmin
            .from("coach_profiles")
            .update({
              base_salary_per_session: rate,
              monthly_fixed_allowance: allowance,
              updated_at: new Date().toISOString(),
            })
            .eq("coach_id", coachId)
        : await supabaseAdmin.from("coach_profiles").insert({
            coach_id: coachId,
            base_salary_per_session: rate,
            monthly_fixed_allowance: allowance,
            is_public: true,
          });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "save_payroll") {
      const coachId = String(body.coach_id ?? "").trim();
      const termIdRaw = String(body.term_id ?? "").trim();
      const termId = UUID_REGEX.test(termIdRaw) ? termIdRaw : null;
      const periodLabel = String(body.period_label ?? "").trim();
      const sessionsHeld = Math.max(0, Math.round(Number(body.sessions_held) || 0));
      const ratePerSession = Math.max(
        0,
        Math.round(Number(body.rate_per_session) || 0)
      );
      const bonusAmount = Math.max(0, Math.round(Number(body.bonus_amount) || 0));
      const deductionAmount = Math.max(
        0,
        Math.round(Number(body.deduction_amount) || 0)
      );
      const statusRaw = String(body.payment_status ?? "pending").trim();
      const paymentStatus: PayrollStatus = PAY_STATUSES.includes(
        statusRaw as PayrollStatus
      )
        ? (statusRaw as PayrollStatus)
        : "pending";
      const trackingCode = String(body.tracking_code ?? "").trim() || null;
      const note = String(body.note ?? "").trim() || null;

      if (!UUID_REGEX.test(coachId) || !periodLabel) {
        return NextResponse.json(
          { error: "انتخاب مربی و عنوان دوره الزامی است." },
          { status: 400 }
        );
      }

      // نکته: ستون total_payable به‌صورت GENERATED ALWAYS است و ارسال نمی‌شود
      const payload = {
        coach_id: coachId,
        term_id: termId,
        period_label: periodLabel,
        sessions_held: sessionsHeld,
        rate_per_session: ratePerSession,
        bonus_amount: bonusAmount,
        deduction_amount: deductionAmount,
        payment_status: paymentStatus,
        paid_at: paymentStatus === "paid" ? new Date().toISOString() : null,
        tracking_code: trackingCode,
        note,
      };

      const { error } = await supabaseAdmin
        .from("coach_payroll")
        .insert(payload);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "update_status") {
      const id = String(body.id ?? "").trim();
      const statusRaw = String(body.payment_status ?? "").trim();
      const trackingCode = String(body.tracking_code ?? "").trim() || null;

      if (
        !UUID_REGEX.test(id) ||
        !PAY_STATUSES.includes(statusRaw as PayrollStatus)
      ) {
        return NextResponse.json(
          { error: "شناسه فیش یا وضعیت نامعتبر است." },
          { status: 400 }
        );
      }

      const { error } = await supabaseAdmin
        .from("coach_payroll")
        .update({
          payment_status: statusRaw,
          paid_at: statusRaw === "paid" ? new Date().toISOString() : null,
          ...(trackingCode !== null ? { tracking_code: trackingCode } : {}),
        })
        .eq("id", id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "delete_payroll") {
      const id = String(body.id ?? "").trim();
      if (!UUID_REGEX.test(id)) {
        return NextResponse.json(
          { error: "شناسه فیش نامعتبر است." },
          { status: 400 }
        );
      }
      const { error } = await supabaseAdmin
        .from("coach_payroll")
        .delete()
        .eq("id", id);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "عملیات نامعتبر است." }, { status: 400 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "خطای غیرمنتظره در ثبت حق‌الزحمه";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
