import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FALLBACK_TERM_ID = "0a446fac-ab7e-47c0-b21e-38a62aab3226";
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

type ServiceClient = NonNullable<ReturnType<typeof getServiceClient>>;

async function authorizePayrollViewer(
  supabaseAdmin: ServiceClient,
  actorProfileId: string
): Promise<{ isAdmin: boolean } | { error: NextResponse }> {
  if (!UUID_REGEX.test(actorProfileId)) {
    return {
      error: NextResponse.json(
        { error: "شناسه کاربری نامعتبر است." },
        { status: 401 }
      ),
    };
  }

  const { data: profile, error } = await supabaseAdmin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", actorProfileId)
    .maybeSingle();

  if (error || !profile || profile.is_active === false) {
    return {
      error: NextResponse.json(
        { error: "دسترسی غیرمجاز است." },
        { status: 403 }
      ),
    };
  }

  const role = String(profile.role || "").toLowerCase();
  if (role === "admin" || role === "manager") {
    return { isAdmin: true };
  }
  if (role === "coach" || role === "instructor") {
    return { isAdmin: false };
  }

  return {
    error: NextResponse.json(
      { error: "مشاهده حق‌الزحمه فقط برای مدیر و مربیان مجاز است." },
      { status: 403 }
    ),
  };
}

async function authorizeAdmin(
  supabaseAdmin: ServiceClient,
  actorProfileId: string
): Promise<NextResponse | null> {
  const auth = await authorizePayrollViewer(supabaseAdmin, actorProfileId);
  if ("error" in auth) return auth.error;
  if (!auth.isAdmin) {
    return NextResponse.json(
      { error: "ویرایش نرخ حق‌الزحمه فقط برای مدیر مجاز است." },
      { status: 403 }
    );
  }
  return null;
}

async function resolveTermId(
  supabaseAdmin: ServiceClient,
  requested: string
): Promise<string> {
  if (UUID_REGEX.test(requested)) return requested;
  const { data } = await supabaseAdmin
    .from("terms")
    .select("id")
    .eq("status", "active")
    .order("start_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.id && UUID_REGEX.test(data.id) ? data.id : FALLBACK_TERM_ID;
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
    const auth = await authorizePayrollViewer(supabaseAdmin, actorProfileId);
    if ("error" in auth) return auth.error;

    const termId = await resolveTermId(
      supabaseAdmin,
      String(sp.get("term_id") ?? "").trim()
    );
    const assistantRatio = Math.max(
      0,
      Math.min(1, Number(sp.get("assistantRatio") ?? 1) || 1)
    );

    const [profilesRes, coachProfRes, classesRes] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("id, full_name, phone, role, is_active")
        .in("role", ["coach", "instructor", "admin", "manager"])
        .eq("is_active", true)
        .order("full_name", { ascending: true }),
      supabaseAdmin
        .from("coach_profiles")
        .select("coach_id, base_salary_per_session, monthly_fixed_allowance"),
      supabaseAdmin
        .from("classes")
        .select("id, class_code, title, coach_id, assistant_coach_id")
        .eq("term_id", termId),
    ]);

    const firstErr = profilesRes.error || coachProfRes.error || classesRes.error;
    if (firstErr) {
      return NextResponse.json({ error: firstErr.message }, { status: 500 });
    }

    const classes = (classesRes.data ?? []) as {
      id: string;
      class_code: string;
      title: string;
      coach_id: string | null;
      assistant_coach_id: string | null;
    }[];

    const classIds = classes.map((c) => c.id);
    const sessionsByClass = new Map<string, Set<string>>();
    // کلید: `${class_id}:${coach_id}` -> مجموعه session_key هایی که مربی غایب بوده
    const absencesByClassCoach = new Map<string, Set<string>>();

    if (classIds.length > 0) {
      const [attRes, coachAbsRes] = await Promise.all([
        supabaseAdmin
          .from("attendance")
          .select("class_id, session_date, session_number")
          .in("class_id", classIds),
        supabaseAdmin
          .from("coach_session_attendance")
          .select("class_id, coach_id, session_key")
          .in("class_id", classIds)
          .eq("status", "absent"),
      ]);

      if (attRes.error) {
        return NextResponse.json({ error: attRes.error.message }, { status: 500 });
      }

      for (const row of (attRes.data ?? []) as {
        class_id: string | null;
        session_date: string | null;
        session_number: number | null;
      }[]) {
        if (!row.class_id) continue;
        const sessionKey =
          (row.session_date ? String(row.session_date).slice(0, 10) : "") ||
          (row.session_number != null ? `num:${row.session_number}` : "");
        if (!sessionKey) continue;

        if (!sessionsByClass.has(row.class_id)) {
          sessionsByClass.set(row.class_id, new Set());
        }
        sessionsByClass.get(row.class_id)!.add(sessionKey);
      }

      if (!coachAbsRes.error && Array.isArray(coachAbsRes.data)) {
        for (const abs of coachAbsRes.data as {
          class_id: string;
          coach_id: string;
          session_key: string;
        }[]) {
          if (!abs.class_id || !abs.coach_id || !abs.session_key) continue;
          const mapKey = `${abs.class_id}:${abs.coach_id}`;
          if (!absencesByClassCoach.has(mapKey)) {
            absencesByClassCoach.set(mapKey, new Set());
          }
          absencesByClassCoach.get(mapKey)!.add(abs.session_key);
        }
      }
    }

    const coachRateMap = new Map<
      string,
      { base_salary_per_session: number; monthly_fixed_allowance: number }
    >();
    for (const cp of (coachProfRes.data ?? []) as {
      coach_id: string;
      base_salary_per_session: number | null;
      monthly_fixed_allowance: number | null;
    }[]) {
      coachRateMap.set(cp.coach_id, {
        base_salary_per_session: Number(cp.base_salary_per_session || 0),
        monthly_fixed_allowance: Number(cp.monthly_fixed_allowance || 0),
      });
    }

    // فقط مربیان یا مدیرانی که در coach_profiles ثبت شده یا کلاس دارند
    const activeCoachIdsWithClasses = new Set<string>();
    for (const cls of classes) {
      if (cls.coach_id) activeCoachIdsWithClasses.add(cls.coach_id);
      if (cls.assistant_coach_id) {
        activeCoachIdsWithClasses.add(cls.assistant_coach_id);
      }
    }

    const rows = ((profilesRes.data ?? []) as {
      id: string;
      full_name: string;
      phone: string;
      role: string;
    }[])
      .filter((p) => {
        if (!auth.isAdmin) {
          return p.id === actorProfileId;
        }
        return (
          p.role === "coach" ||
          p.role === "instructor" ||
          coachRateMap.has(p.id) ||
          activeCoachIdsWithClasses.has(p.id)
        );
      })
      .map((coach) => {
        const rates = coachRateMap.get(coach.id) || {
          base_salary_per_session: 0,
          monthly_fixed_allowance: 0,
        };

        let primarySessions = 0;
        let assistantSessions = 0;
        let absentSessions = 0;
        const classBreakdown: {
          class_code: string;
          title: string;
          role: "primary" | "assistant";
          sessions: number;
          absent_sessions: number;
        }[] = [];

        for (const cls of classes) {
          const heldSet = sessionsByClass.get(cls.id) ?? new Set<string>();
          const heldCount = heldSet.size;

          if (cls.coach_id === coach.id || cls.assistant_coach_id === coach.id) {
            const absSet =
              absencesByClassCoach.get(`${cls.id}:${coach.id}`) ??
              new Set<string>();

            // فقط غیبت‌هایی که مربوط به جلسات برگزارشده هستند کسر می‌شوند
            let classAbsentCount = 0;
            for (const key of absSet) {
              if (heldSet.has(key)) classAbsentCount++;
            }

            const payableCount = Math.max(0, heldCount - classAbsentCount);
            absentSessions += classAbsentCount;

            if (cls.coach_id === coach.id) {
              primarySessions += payableCount;
              classBreakdown.push({
                class_code: cls.class_code,
                title: cls.title,
                role: "primary",
                sessions: payableCount,
                absent_sessions: classAbsentCount,
              });
            } else {
              assistantSessions += payableCount;
              classBreakdown.push({
                class_code: cls.class_code,
                title: cls.title,
                role: "assistant",
                sessions: payableCount,
                absent_sessions: classAbsentCount,
              });
            }
          }
        }

        const primaryPay = primarySessions * rates.base_salary_per_session;
        const assistantRate = Math.round(
          rates.base_salary_per_session * assistantRatio
        );
        const assistantPay = assistantSessions * assistantRate;
        const fixedAllowance = rates.monthly_fixed_allowance;
        const totalPay = primaryPay + assistantPay + fixedAllowance;

        return {
          coach_id: coach.id,
          full_name: coach.full_name,
          phone: coach.phone,
          base_salary_per_session: rates.base_salary_per_session,
          assistant_rate_per_session: assistantRate,
          monthly_fixed_allowance: fixedAllowance,
          primary_sessions: primarySessions,
          assistant_sessions: assistantSessions,
          absent_sessions: absentSessions,
          primary_pay: primaryPay,
          assistant_pay: assistantPay,
          total_pay: totalPay,
          class_breakdown: classBreakdown,
        };
      });

    const grandTotal = rows.reduce((sum, r) => sum + r.total_pay, 0);

    return NextResponse.json(
      {
        ok: true,
        term_id: termId,
        assistantRatio,
        rows,
        grandTotal,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "خطای غیرمنتظره در محاسبه حق‌الزحمه مربیان",
      },
      { status: 500 }
    );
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
    const authErr = await authorizeAdmin(supabaseAdmin, actorProfileId);
    if (authErr) return authErr;

    const coachId = String(body.coach_id ?? "").trim();
    if (!UUID_REGEX.test(coachId)) {
      return NextResponse.json(
        { error: "شناسه مربی نامعتبر است." },
        { status: 400 }
      );
    }

    const baseRate = Math.max(0, Number(body.base_salary_per_session) || 0);
    const fixedAllowance = Math.max(0, Number(body.monthly_fixed_allowance) || 0);

    const { error } = await supabaseAdmin.from("coach_profiles").upsert(
      {
        coach_id: coachId,
        base_salary_per_session: baseRate,
        monthly_fixed_allowance: fixedAllowance,
        is_public: true,
      },
      { onConflict: "coach_id" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "خطا در ذخیره نرخ حق‌الزحمه مربی",
      },
      { status: 500 }
    );
  }
}
