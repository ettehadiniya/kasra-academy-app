async function loadRoleData(session: UserSession) {
    try {
      if (session.id && !session.is_demo) {
        const { data: selfProfile, error: selfErr } = await supabase
          .from("profiles")
          .select("avatar_url")
          .eq("id", session.id)
          .maybeSingle();

        if (!selfErr && selfProfile?.avatar_url) {
          const updatedSession = { ...session, avatar_url: selfProfile.avatar_url };
          setUser(updatedSession);
          localStorage.setItem("kasra_user", JSON.stringify(updatedSession));
        }
      }

      if (session.role === "admin") {
        const [finRes, plRes, payRes, athRes] = await Promise.all([
          supabase
            .from("class_financial_summary_view")
            .select("*")
            .order("class_code"),
          supabase
            .from("placement_requests")
            .select("id, applicant_name, parent_phone, age, status")
            .order("created_at", { ascending: false })
            .limit(20),
          supabase
            .from("tuition_payments")
            .select(
              "id, athlete_id, parent_id, class_id, amount, payment_method, tracking_code, receipt_url, status, created_at"
            )
            .eq("status", "pending")
            .order("created_at", { ascending: false })
            .limit(30),
          supabase.from("profiles").select("id, full_name").eq("role", "athlete"),
        ]);

        if (!finRes.error && finRes.data) {
          setClassSummary(finRes.data as ClassFinanceRow[]);
        }
        if (!plRes.error && plRes.data) {
          setPlacements(plRes.data as PlacementRow[]);
        }

        const nameMap: Record<string, string> = {};
        if (!athRes.error && athRes.data) {
          for (const a of athRes.data as { id: string; full_name: string }[]) {
            nameMap[a.id] = a.full_name;
          }
        }

        if (!payRes.error && payRes.data) {
          const enriched = (payRes.data as PendingPaymentRow[]).map((item) => ({
            ...item,
            athlete_name: nameMap[item.athlete_id] || "ورزشکار",
          }));
          setPendingPayments(enriched);
        }
      } else if (session.role === "coach") {
        const { data: myClasses, error: clsErr } = await supabase
          .from("classes")
          .select("id, class_code, title")
          .or(`coach_id.eq.${session.id},assistant_coach_id.eq.${session.id}`);

        const allowedClasses =
          !clsErr && myClasses
            ? (myClasses as { id: string; class_code: string; title: string }[])
            : [];
        setCoachClassTitles(allowedClasses.map((c) => c.title));
        const allowedIds = allowedClasses.map((c) => c.id);

        const [briefRes, profRes] = await Promise.all([
          supabase.from("coach_court_briefing_view").select("*").order("class_code"),
          supabase.from("profiles").select("id, avatar_url").eq("role", "athlete"),
        ]);

        const allBriefing =
          !briefRes.error && briefRes.data ? (briefRes.data as BriefingRow[]) : [];
        const filteredBriefing =
          allowedIds.length > 0
            ? allBriefing.filter((row) => allowedIds.includes(row.class_id))
            : [];

        setBriefing(filteredBriefing);

        if (!profRes.error && profRes.data) {
          const map: Record<string, string | null> = {};
          for (const p of profRes.data as { id: string; avatar_url: string | null }[]) {
            map[p.id] = p.avatar_url;
          }
          setAvatarsById(map);
        }
      } else if (session.role === "parent") {
        const [viewRes, childrenRes] = await Promise.all([
          supabase
            .from("parent_athlete_dashboard_view")
            .select(
              "athlete_id, athlete_name, current_level_id, level_title, class_code, class_title, remaining_tuition, payment_status, last_attendance_status, total_xp"
            )
            .eq("parent_id", session.id),
          supabase
            .from("profiles")
            .select("id, full_name, avatar_url")
            .eq("parent_id", session.id)
            .eq("is_active", true)
            .order("full_name", { ascending: true }),
        ]);

        const avatarMap: Record<string, string | null> = {};
        const merged = new Map<string, ParentChildRow>();

        if (!childrenRes.error && childrenRes.data) {
          for (const child of childrenRes.data as {
            id: string;
            full_name: string;
            avatar_url: string | null;
          }[]) {
            avatarMap[child.id] = child.avatar_url;
            merged.set(child.id, {
              athlete_id: child.id,
              athlete_name: child.full_name,
              current_level_id: null,
              level_title: null,
              class_code: null,
              class_title: null,
              remaining_tuition: null,
              payment_status: null,
              last_attendance_status: null,
              total_xp: 0,
            });
          }
        }

        if (!viewRes.error && viewRes.data) {
          for (const row of viewRes.data as ParentChildRow[]) {
            merged.set(row.athlete_id, row);
          }
        }

        setAvatarsById(avatarMap);
        setParentChildren(Array.from(merged.values()));
      }
    } catch (err) {
      console.error("Dashboard load error:", err);
      setStatusMsg("برخی بخش‌های داشبورد در حال بارگذاری مجدد هستند.");
    }
  }
