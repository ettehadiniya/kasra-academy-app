import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getAdminSupabase() {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "";
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function generateReferralCode(prefix: string, seed?: string): string {
  const cleanSeed = (seed || "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 4);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${cleanSeed || rand}${
    cleanSeed ? String(rand).slice(0, 2) : ""
  }`;
}

async function isAdminProfile(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  actorProfileId: string
): Promise<boolean> {
  if (!actorProfileId) return false;
  const { data } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", actorProfileId)
    .maybeSingle();
  const role = String(data?.role || "").toLowerCase();
  return role === "admin" || role === "manager";
}

// تبدیل خودکار امتیاز XP ورزشکار به اعتبار کیف پول بدون کاهش رتبه در تالار ستارگان
async function syncAthleteXpRewards(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  athleteId: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  settings: any
): Promise<{
  totalXp: number;
  convertedXp: number;
  currentProgressXp: number;
  threshold: number;
  rewardAmount: number;
  enabled: boolean;
}> {
  const enabled = Boolean(settings?.xp_reward_enabled);
  const threshold = Math.max(1, Number(settings?.xp_threshold || 500));
  const rewardAmount = Math.max(0, Number(settings?.xp_reward_amount || 0));

  const [ledgerRes, existingRes] = await Promise.all([
    supabase.from("xp_ledger").select("points").eq("athlete_id", athleteId),
    supabase
      .from("xp_wallet_rewards")
      .select("id, xp_spent, status")
      .eq("athlete_id", athleteId)
      .neq("status", "void"),
  ]);

  let totalXp = 0;
  if (!ledgerRes.error && Array.isArray(ledgerRes.data)) {
    totalXp = Math.max(
      0,
      ledgerRes.data.reduce(
        (sum: number, r: { points?: number | null }) =>
          sum + Number(r.points || 0),
        0
      )
    );
  } else {
    const { data: viewRow } = await supabase
      .from("athlete_xp_leaderboard_view")
      .select("total_xp")
      .eq("athlete_id", athleteId)
      .maybeSingle();
    totalXp = Math.max(0, Number(viewRow?.total_xp || 0));
  }

  let convertedXp = 0;
  for (const row of existingRes.data || []) {
    convertedXp += Number(row.xp_spent || 0);
  }

  let availableXp = Math.max(0, totalXp - convertedXp);

  if (enabled && rewardAmount > 0 && availableXp >= threshold) {
    const chunks = Math.floor(availableXp / threshold);
    const xpToConvert = chunks * threshold;
    const moneyToCredit = chunks * rewardAmount;

    if (xpToConvert > 0 && moneyToCredit > 0) {
      const { error } = await supabase.from("xp_wallet_rewards").insert({
        athlete_id: athleteId,
        xp_spent: xpToConvert,
        reward_amount: moneyToCredit,
        status: "earned",
      });
      if (!error) {
        convertedXp += xpToConvert;
        availableXp = Math.max(0, totalXp - convertedXp);
      }
    }
  }

  return {
    totalXp,
    convertedXp,
    currentProgressXp: availableXp % threshold,
    threshold,
    rewardAmount,
    enabled,
  };
}

export async function GET(req: NextRequest) {
  try {
    const supabase = getAdminSupabase();
    const { searchParams } = new URL(req.url);
    const action = searchParams.get("action") || "wallet";

    // ۱. استعلام اعتبار کد معرف هنگام ثبت‌نام عضو جدید
    if (action === "validate") {
      const code = (searchParams.get("code") || "").trim().toUpperCase();
      if (!code) {
        return NextResponse.json(
          { valid: false },
          { headers: { "Cache-Control": "no-store" } }
        );
      }

      const [settingsRes, partnerRes] = await Promise.all([
        supabase.from("referral_settings").select("*").eq("id", 1).maybeSingle(),
        supabase
          .from("referral_partners")
          .select("id, full_name, partner_type, referral_code, is_active")
          .ilike("referral_code", code)
          .eq("is_active", true)
          .maybeSingle(),
      ]);

      const settings = settingsRes.data;
      const partner = partnerRes.data;

      if (!settings?.is_enabled || !partner) {
        return NextResponse.json(
          { valid: false },
          { headers: { "Cache-Control": "no-store" } }
        );
      }

      return NextResponse.json(
        {
          valid: true,
          partnerName: partner.full_name,
          partnerType: partner.partner_type,
          referralCode: partner.referral_code,
          newMemberDiscount: settings.new_member_discount_enabled
            ? {
                type: settings.new_member_discount_type,
                value: Number(settings.new_member_discount_value || 0),
              }
            : null,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // ۲. استعلام مزایای شهریه (تخفیف عضو جدید + اعتبار کیف پول معرفی + پاداش XP)
    if (action === "tuition_benefits") {
      const athleteId = (searchParams.get("athleteId") || "").trim();
      if (!athleteId) {
        return NextResponse.json(
          { error: "شناسه ورزشکار الزامی است." },
          { status: 400 }
        );
      }

      const [settingsRes, profileRes, paidCountRes, partnerRes] =
        await Promise.all([
          supabase.from("referral_settings").select("*").eq("id", 1).maybeSingle(),
          supabase
            .from("profiles")
            .select("id, referred_by_code")
            .eq("id", athleteId)
            .maybeSingle(),
          supabase
            .from("tuition_payments")
            .select("id", { count: "exact", head: true })
            .eq("athlete_id", athleteId)
            .in("status", ["approved", "verified"]),
          supabase
            .from("referral_partners")
            .select("id")
            .eq("profile_id", athleteId)
            .maybeSingle(),
        ]);

      const settings = settingsRes.data;
      const isEnabled = Boolean(settings?.is_enabled);

      // همگام‌سازی خودکار پاداش‌های XP
      await syncAthleteXpRewards(supabase, athleteId, settings);

      let walletCredit = 0;
      const earnedCommissionIds: string[] = [];
      const earnedXpRewardIds: string[] = [];

      if (isEnabled && partnerRes.data?.id) {
        const { data: comms } = await supabase
          .from("referral_commissions")
          .select("id, commission_amount")
          .eq("partner_id", partnerRes.data.id)
          .eq("settlement_type", "tuition_credit")
          .eq("status", "earned");

        for (const c of comms || []) {
          walletCredit += Number(c.commission_amount || 0);
          earnedCommissionIds.push(String(c.id));
        }
      }

      const { data: xpRewards } = await supabase
        .from("xp_wallet_rewards")
        .select("id, reward_amount")
        .eq("athlete_id", athleteId)
        .eq("status", "earned");

      for (const xr of xpRewards || []) {
        walletCredit += Number(xr.reward_amount || 0);
        earnedXpRewardIds.push(String(xr.id));
      }

      let newMemberDiscount: {
        code: string;
        type: "percent" | "fixed";
        value: number;
      } | null = null;

      const refCode = (profileRes.data?.referred_by_code || "").trim();
      const hasPriorApprovedPayment = (paidCountRes.count ?? 0) > 0;

      if (
        isEnabled &&
        settings?.new_member_discount_enabled &&
        refCode &&
        !hasPriorApprovedPayment
      ) {
        const { data: refPartner } = await supabase
          .from("referral_partners")
          .select("id, referral_code, profile_id")
          .ilike("referral_code", refCode)
          .eq("is_active", true)
          .maybeSingle();

        if (refPartner && refPartner.profile_id !== athleteId) {
          newMemberDiscount = {
            code: refPartner.referral_code,
            type:
              settings.new_member_discount_type === "fixed"
                ? "fixed"
                : "percent",
            value: Number(settings.new_member_discount_value || 0),
          };
        }
      }

      return NextResponse.json(
        {
          enabled: isEnabled || Boolean(settings?.xp_reward_enabled),
          walletCredit,
          earnedCommissionIds,
          earnedXpRewardIds,
          maxCreditPercentPerTerm: Number(
            settings?.max_credit_percent_per_term ?? 100
          ),
          newMemberDiscount,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // ۳. دریافت پورسانت‌های مربیان برای فیش حق‌الزحمه
    if (action === "coach_commissions") {
      const { data: coachPartners } = await supabase
        .from("referral_partners")
        .select("id, profile_id, referral_code")
        .eq("partner_type", "coach")
        .not("profile_id", "is", null);

      const partnerToCoach = new Map<string, string>();
      const partnerIds: string[] = [];
      for (const p of coachPartners || []) {
        if (p.profile_id) {
          partnerToCoach.set(p.id, p.profile_id);
          partnerIds.push(p.id);
        }
      }

      if (partnerIds.length === 0) {
        return NextResponse.json(
          { byCoach: {} },
          { headers: { "Cache-Control": "no-store" } }
        );
      }

      const { data: comms } = await supabase
        .from("referral_commissions")
        .select(
          "id, partner_id, referred_profile_id, base_tuition_amount, reward_type, reward_value, commission_amount, status, created_at"
        )
        .in("partner_id", partnerIds)
        .eq("settlement_type", "coach_payroll")
        .in("status", ["earned", "paid"])
        .order("created_at", { ascending: false });

      const referredIds = Array.from(
        new Set(
          (comms || [])
            .map((c: { referred_profile_id?: string | null }) => c.referred_profile_id)
            .filter(Boolean)
        )
      );
      const nameMap = new Map<string, string>();
      if (referredIds.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", referredIds);
        for (const pr of profs || []) {
          nameMap.set(pr.id, pr.full_name || "عضو جدید");
        }
      }

      const byCoach: Record<
        string,
        {
          earnedTotal: number;
          paidTotal: number;
          items: Array<{
            id: string;
            referred_name: string;
            base_tuition_amount: number;
            reward_type: string;
            reward_value: number;
            commission_amount: number;
            status: string;
            created_at: string;
          }>;
        }
      > = {};

      for (const c of comms || []) {
        const coachId = partnerToCoach.get(c.partner_id);
        if (!coachId) continue;
        if (!byCoach[coachId]) {
          byCoach[coachId] = { earnedTotal: 0, paidTotal: 0, items: [] };
        }
        const amt = Number(c.commission_amount || 0);
        if (c.status === "earned") byCoach[coachId].earnedTotal += amt;
        if (c.status === "paid") byCoach[coachId].paidTotal += amt;
        byCoach[coachId].items.push({
          id: c.id,
          referred_name: nameMap.get(c.referred_profile_id) || "عضو جدید",
          base_tuition_amount: Number(c.base_tuition_amount || 0),
          reward_type: c.reward_type,
          reward_value: Number(c.reward_value || 0),
          commission_amount: amt,
          status: c.status,
          created_at: c.created_at,
        });
      }

      return NextResponse.json(
        { byCoach },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // ۴. داده‌های کامل پنل مدیر
    if (action === "admin") {
      const actorProfileId = searchParams.get("actorProfileId") || "";
      if (!(await isAdminProfile(supabase, actorProfileId))) {
        return NextResponse.json({ error: "دسترسی غیرمجاز" }, { status: 403 });
      }

      const [settingsRes, partnersRes, commsRes] = await Promise.all([
        supabase.from("referral_settings").select("*").eq("id", 1).maybeSingle(),
        supabase
          .from("referral_partners")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("referral_commissions")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(200),
      ]);

      const partners = partnersRes.data || [];
      const comms = commsRes.data || [];

      const referredIds = Array.from(
        new Set(
          comms
            .map((c: { referred_profile_id?: string | null }) => c.referred_profile_id)
            .filter(Boolean)
        )
      );
      const nameMap = new Map<string, string>();
      if (referredIds.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", referredIds);
        for (const pr of profs || []) {
          nameMap.set(pr.id, pr.full_name || "عضو جدید");
        }
      }

      const partnerMap = new Map<
        string,
        { full_name: string; partner_type: string; referral_code: string }
      >();
      for (const p of partners) {
        partnerMap.set(p.id, {
          full_name: p.full_name,
          partner_type: p.partner_type,
          referral_code: p.referral_code,
        });
      }

      const enrichedComms = comms.map(
        (c: {
          partner_id: string;
          referred_profile_id?: string | null;
          [key: string]: unknown;
        }) => {
          const p = partnerMap.get(c.partner_id);
          return {
            ...c,
            partner_name: p?.full_name || "معرف",
            partner_type: p?.partner_type || "athlete",
            referral_code: p?.referral_code || "",
            referred_name:
              (c.referred_profile_id && nameMap.get(c.referred_profile_id)) ||
              "عضو جدید",
          };
        }
      );

      return NextResponse.json(
        {
          settings: settingsRes.data,
          partners,
          commissions: enrichedComms,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    // ۵. کیف پول اختصاصی ورزشکار / والدین / مربی
    const profileId = (searchParams.get("profileId") || "").trim();
    if (!profileId) {
      return NextResponse.json(
        { error: "شناسه کاربر ارسال نشده است." },
        { status: 400 }
      );
    }

    const [settingsRes, profileRes] = await Promise.all([
      supabase.from("referral_settings").select("*").eq("id", 1).maybeSingle(),
      supabase
        .from("profiles")
        .select("id, full_name, phone, role, member_code")
        .eq("id", profileId)
        .maybeSingle(),
    ]);

    const settings = settingsRes.data;
    const profile = profileRes.data;
    if (!profile) {
      return NextResponse.json({ error: "کاربر یافت نشد." }, { status: 404 });
    }

    const roleLower = String(profile.role || "").toLowerCase();
    const partnerType: "coach" | "athlete" =
      roleLower === "coach" || roleLower === "instructor" ? "coach" : "athlete";

    // همگام‌سازی پاداش XP برای ورزشکاران
    const xpStatus =
      partnerType === "athlete"
        ? await syncAthleteXpRewards(supabase, profile.id, settings)
        : null;

    let { data: partner } = await supabase
      .from("referral_partners")
      .select("*")
      .eq("profile_id", profileId)
      .maybeSingle();

    if (!partner) {
      const prefix = partnerType === "coach" ? "COACH" : "KSR";
      const codeCandidate =
        profile.member_code && String(profile.member_code).trim().length >= 3
          ? String(profile.member_code).trim().toUpperCase()
          : generateReferralCode(prefix);

      const { data: inserted, error: insErr } = await supabase
        .from("referral_partners")
        .insert({
          partner_type: partnerType,
          profile_id: profile.id,
          full_name: profile.full_name || "عضو آکادمی",
          phone: profile.phone || null,
          referral_code: codeCandidate,
          is_active: true,
        })
        .select("*")
        .single();

      if (insErr) {
        const retry = await supabase
          .from("referral_partners")
          .insert({
            partner_type: partnerType,
            profile_id: profile.id,
            full_name: profile.full_name || "عضو آکادمی",
            phone: profile.phone || null,
            referral_code: generateReferralCode(prefix),
            is_active: true,
          })
          .select("*")
          .single();
        partner = retry.data;
      } else {
        partner = inserted;
      }
    }

    const [commsRes, xpRewardsRes] = await Promise.all([
      partner
        ? supabase
            .from("referral_commissions")
            .select("*")
            .eq("partner_id", partner.id)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
      partnerType === "athlete"
        ? supabase
            .from("xp_wallet_rewards")
            .select("*")
            .eq("athlete_id", profile.id)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);

    const comms = commsRes.data || [];
    const xpRewards = xpRewardsRes.data || [];

    const referredIds = Array.from(
      new Set(
        comms
          .map((c: { referred_profile_id?: string | null }) => c.referred_profile_id)
          .filter(Boolean)
      )
    );
    const nameMap = new Map<string, string>();
    if (referredIds.length > 0) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", referredIds);
      for (const pr of profs || []) {
        nameMap.set(pr.id, pr.full_name || "عضو جدید");
      }
    }

    let availableBalance = 0;
    let settledTotal = 0;

    const referralTxs = comms.map(
      (c: {
        id: string;
        referred_profile_id?: string | null;
        base_tuition_amount?: number | null;
        reward_type: string;
        reward_value?: number | null;
        commission_amount?: number | null;
        settlement_type: string;
        status: "earned" | "applied" | "paid" | "void";
        created_at: string;
        settled_at?: string | null;
      }) => {
        const amt = Number(c.commission_amount || 0);
        if (c.status === "earned") availableBalance += amt;
        if (c.status === "applied" || c.status === "paid") settledTotal += amt;
        return {
          id: c.id,
          source: "referral" as const,
          referred_name:
            (c.referred_profile_id && nameMap.get(c.referred_profile_id)) ||
            "عضو جدید",
          base_tuition_amount: Number(c.base_tuition_amount || 0),
          reward_type: c.reward_type,
          reward_value: Number(c.reward_value || 0),
          commission_amount: amt,
          settlement_type: c.settlement_type,
          status: c.status,
          created_at: c.created_at,
          settled_at: c.settled_at,
        };
      }
    );

    const xpTxs = xpRewards.map(
      (x: {
        id: string;
        xp_spent?: number | null;
        reward_amount?: number | null;
        status: "earned" | "applied" | "paid" | "void";
        created_at: string;
        settled_at?: string | null;
      }) => {
        const amt = Number(x.reward_amount || 0);
        if (x.status === "earned") availableBalance += amt;
        if (x.status === "applied") settledTotal += amt;
        return {
          id: x.id,
          source: "xp" as const,
          referred_name: `پاداش تبدیل ${Number(
            x.xp_spent || 0
          ).toLocaleString("fa-IR")} امتیاز XP`,
          base_tuition_amount: 0,
          reward_type: "fixed",
          reward_value: amt,
          commission_amount: amt,
          settlement_type: "tuition_credit",
          status: x.status,
          created_at: x.created_at,
          settled_at: x.settled_at,
        };
      }
    );

    const transactions = [...referralTxs, ...xpTxs].sort(
      (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
    );

    return NextResponse.json(
      {
        settings,
        partner,
        xpStatus,
        summary: {
          availableBalance,
          settledTotal,
          totalEarned: availableBalance + settledTotal,
          totalReferrals: referralTxs.filter((t) => t.status !== "void").length,
        },
        transactions,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای سرور" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = getAdminSupabase();
    const body = await req.json();
    const action = String(body?.action || "");

    // اعمال کسر اعتبار کیف پول (معرفی + پاداش XP) با پشتیبانی از مصرف جزئی
    if (action === "apply_wallet_credit") {
      const commissionIds = Array.isArray(body.commissionIds)
        ? body.commissionIds.map(String)
        : [];
      const xpRewardIds = Array.isArray(body.xpRewardIds)
        ? body.xpRewardIds.map(String)
        : [];
      const paymentId = body.paymentId ? String(body.paymentId) : null;
      const rawMaxCredit = body.maxCreditToApply ?? body.appliedAmount;
      const hasCap =
        rawMaxCredit !== undefined &&
        rawMaxCredit !== null &&
        Number.isFinite(Number(rawMaxCredit));
      let remainingBudget = hasCap
        ? Math.max(0, Math.round(Number(rawMaxCredit)))
        : Number.POSITIVE_INFINITY;

      const nowIso = new Date().toISOString();
      let totalApplied = 0;
      const appliedCommissionIds: string[] = [];
      const appliedXpRewardIds: string[] = [];

      // ۱. ابتدا پورسانت‌های معرفی (قدیمی‌تر به جدیدتر)
      if (commissionIds.length > 0 && remainingBudget > 0) {
        const { data: comms, error: fetchErr } = await supabase
          .from("referral_commissions")
          .select("id, commission_amount")
          .in("id", commissionIds)
          .eq("status", "earned")
          .order("created_at", { ascending: true });

        if (fetchErr) {
          return NextResponse.json({ error: fetchErr.message }, { status: 400 });
        }

        for (const c of comms || []) {
          if (remainingBudget <= 0) break;
          const amt = Math.max(0, Math.round(Number(c.commission_amount || 0)));
          if (amt <= remainingBudget) {
            const { data: updated, error: updErr } = await supabase
              .from("referral_commissions")
              .update({
                status: "applied",
                applied_payment_id: paymentId,
                settled_at: nowIso,
                settlement_note: "کسر خودکار از شهریه ترم جدید",
              })
              .eq("id", c.id)
              .eq("status", "earned")
              .select("id");

            if (updErr) {
              return NextResponse.json({ error: updErr.message }, { status: 400 });
            }
            if (updated && updated.length > 0) {
              remainingBudget -= amt;
              totalApplied += amt;
              appliedCommissionIds.push(String(c.id));
            }
          }
        }
      }

      // ۲. سپس پاداش‌های تبدیل XP (قدیمی‌تر به جدیدتر)
      if (xpRewardIds.length > 0 && remainingBudget > 0) {
        const { data: xpRows, error: xpFetchErr } = await supabase
          .from("xp_wallet_rewards")
          .select("id, reward_amount")
          .in("id", xpRewardIds)
          .eq("status", "earned")
          .order("created_at", { ascending: true });

        if (xpFetchErr) {
          return NextResponse.json(
            { error: xpFetchErr.message },
            { status: 400 }
          );
        }

        for (const xr of xpRows || []) {
          if (remainingBudget <= 0) break;
          const amt = Math.max(0, Math.round(Number(xr.reward_amount || 0)));
          if (amt <= remainingBudget) {
            const { data: updated, error: updErr } = await supabase
              .from("xp_wallet_rewards")
              .update({
                status: "applied",
                applied_payment_id: paymentId,
                settled_at: nowIso,
              })
              .eq("id", xr.id)
              .eq("status", "earned")
              .select("id");

            if (updErr) {
              return NextResponse.json({ error: updErr.message }, { status: 400 });
            }
            if (updated && updated.length > 0) {
              remainingBudget -= amt;
              totalApplied += amt;
              appliedXpRewardIds.push(String(xr.id));
            }
          }
        }
      }

      return NextResponse.json({
        ok: true,
        appliedCreditTotal: totalApplied,
        appliedCommissionIds,
        appliedXpRewardIds,
      });
    }

    const actorProfileId = String(body?.actorProfileId || "");
    if (!(await isAdminProfile(supabase, actorProfileId))) {
      return NextResponse.json({ error: "دسترسی غیرمجاز" }, { status: 403 });
    }

    if (action === "save_settings") {
      const payload = {
        id: 1,
        is_enabled: Boolean(body.is_enabled),
        athlete_reward_type:
          body.athlete_reward_type === "fixed" ? "fixed" : "percent",
        athlete_reward_value: Math.max(
          0,
          Number(body.athlete_reward_value) || 0
        ),
        coach_reward_type:
          body.coach_reward_type === "fixed" ? "fixed" : "percent",
        coach_reward_value: Math.max(0, Number(body.coach_reward_value) || 0),
        external_reward_type:
          body.external_reward_type === "fixed" ? "fixed" : "percent",
        external_reward_value: Math.max(
          0,
          Number(body.external_reward_value) || 0
        ),
        new_member_discount_enabled: Boolean(body.new_member_discount_enabled),
        new_member_discount_type:
          body.new_member_discount_type === "fixed" ? "fixed" : "percent",
        new_member_discount_value: Math.max(
          0,
          Number(body.new_member_discount_value) || 0
        ),
        max_credit_percent_per_term: Math.min(
          100,
          Math.max(10, Number(body.max_credit_percent_per_term) || 100)
        ),
        xp_reward_enabled: Boolean(body.xp_reward_enabled),
        xp_threshold: Math.max(10, Number(body.xp_threshold) || 500),
        xp_reward_amount: Math.max(0, Number(body.xp_reward_amount) || 0),
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from("referral_settings")
        .upsert(payload, { onConflict: "id" });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "create_external") {
      const fullName = String(body.full_name || "").trim();
      const rawCode = String(body.referral_code || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "-");
      if (!fullName || !rawCode) {
        return NextResponse.json(
          { error: "نام همکار و کد معرف الزامی است." },
          { status: 400 }
        );
      }

      const customVal =
        body.custom_reward_value !== "" &&
        body.custom_reward_value !== null &&
        body.custom_reward_value !== undefined
          ? Math.max(0, Number(body.custom_reward_value))
          : null;

      const { error } = await supabase.from("referral_partners").insert({
        partner_type: "external",
        profile_id: null,
        full_name: fullName,
        phone: String(body.phone || "").trim() || null,
        card_number: String(body.card_number || "").trim() || null,
        referral_code: rawCode,
        custom_reward_type:
          customVal !== null
            ? body.custom_reward_type === "fixed"
              ? "fixed"
              : "percent"
            : null,
        custom_reward_value: customVal,
        is_active: true,
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "toggle_partner") {
      const partnerId = String(body.partnerId || "");
      const isActive = Boolean(body.isActive);
      const { error } = await supabase
        .from("referral_partners")
        .update({ is_active: isActive })
        .eq("id", partnerId);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "settle_commission") {
      const commissionId = String(body.commissionId || "");
      const nextStatus = body.status === "void" ? "void" : "paid";
      const note = String(body.note || "").trim() || null;

      const { error } = await supabase
        .from("referral_commissions")
        .update({
          status: nextStatus,
          settled_at: new Date().toISOString(),
          settlement_note: note,
        })
        .eq("id", commissionId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true });
    }

    if (action === "settle_coach_all") {
      const coachId = String(body.coachId || "");
      const { data: partner } = await supabase
        .from("referral_partners")
        .select("id")
        .eq("profile_id", coachId)
        .maybeSingle();

      if (!partner) {
        return NextResponse.json({ ok: true });
      }

      const { error } = await supabase
        .from("referral_commissions")
        .update({
          status: "paid",
          settled_at: new Date().toISOString(),
          settlement_note: "تسویه همراه با حق‌الزحمه مربی",
        })
        .eq("partner_id", partner.id)
        .eq("settlement_type", "coach_payroll")
        .eq("status", "earned");

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "عملیات نامعتبر" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطای سرور" },
      { status: 500 }
    );
  }
}
