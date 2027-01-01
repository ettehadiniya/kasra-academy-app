"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bot, Lock, MessageCircle, Send, ShieldCheck, UserCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";

type SessionUser = {
  id: string;
  full_name?: string;
  role?: string;
  is_demo?: boolean;
};

type ChatMessage = {
  id: string;
  sender_id: string;
  recipient_id: string | null;
  recipient_role: string;
  athlete_context_id: string | null;
  message: string;
  created_at: string;
};

type BotTurn = {
  id: string;
  from: "bot" | "user";
  text: string;
};

interface SupportChatWidgetProps {
  defaultTab?: "bot" | "live";
  defaultChannel?: "coach" | "admin";
  athleteContextId?: string | null;
  darkMode?: boolean;
}

const FAQ_ITEMS: Array<{ q: string; a: string }> = [
  {
    q: "وضعیت شهریه و پرداخت",
    a: "در پنل والدین از کلید «شهریه و تسویه حساب» می‌توانید مانده حساب، تخفیف و رسید پرداخت را ثبت کنید.",
  },
  {
    q: "تمرین خانگی و قفل امروز",
    a: "ثبت تیک تمرینات خانگی فقط برای تاریخ امروز به وقت تهران فعال است و پس از ثبت، در پنل مربی و والد قابل پیگیری است.",
  },
  {
    q: "بیمه و کارت عضویت",
    a: "کارت بیمه ورزشی و سوابق حضور در بخش «کارت عضویت و بیمه» قرار دارد؛ در صورت نقص مدرک، از تب «ارتباط با مربی/مدیر» پیام بفرستید.",
  },
  {
    q: "فعال‌سازی اعلان گوشی",
    a: "از آیکن «اعلان‌ها» در هدر داشبورد وارد مرکز اعلان شوید و اعلان پوش گوشی را روشن کنید.",
  },
];

function readLocalUser(): SessionUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("kasra_user");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionUser;
    return parsed?.id ? parsed : null;
  } catch {
    return null;
  }
}

export default function SupportChatWidget({
  defaultTab = "live",
  defaultChannel = "coach",
  athleteContextId = null,
  darkMode = false,
}: SupportChatWidgetProps) {
  const [tab, setTab] = useState<"bot" | "live">(defaultTab);
  const [user, setUser] = useState<SessionUser | null>(() => readLocalUser());

  const [botEnabled, setBotEnabled] = useState(true);
  const [liveEnabled, setLiveEnabled] = useState(true);

  const [botInput, setBotInput] = useState("");
  const [botTurns, setBotTurns] = useState<BotTurn[]>([
    {
      id: "welcome",
      from: "bot",
      text: "سلام! من دستیار هوشمند آکادمی کسری هستم. سوال خود را بپرسید یا به تب «ارتباط آنلاین» بروید.",
    },
  ]);

  const [targetChannel, setTargetChannel] = useState<"coach" | "admin">(
    defaultChannel
  );
  const [coachId, setCoachId] = useState<string | null>(null);
  const [coachName, setCoachName] = useState<string>("مربی کلاس");
  const [adminId, setAdminId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [liveInput, setLiveInput] = useState("");
  const [sending, setSending] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setUser(readLocalUser());
  }, []);

  const loadContactsAndMessages = useCallback(
    async (currentUser: SessionUser) => {
      if (!currentUser.id || currentUser.is_demo) return;
      setLiveError(null);

      try {
        const { data: settingsRow } = await supabase
          .from("site_settings")
          .select("chat_bot_enabled, live_chat_enabled")
          .eq("id", 1)
          .maybeSingle();

        if (settingsRow) {
          const s = settingsRow as {
            chat_bot_enabled?: boolean | null;
            live_chat_enabled?: boolean | null;
          };
          const nextBot = s.chat_bot_enabled ?? true;
          const nextLive = s.live_chat_enabled ?? true;
          setBotEnabled(nextBot);
          setLiveEnabled(nextLive);
          if (!nextLive && nextBot) setTab("bot");
          if (!nextBot && nextLive) setTab("live");
        }

        const { data: admins } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("role", ["admin", "manager"])
          .eq("is_active", true)
          .limit(1);

        if (admins && admins[0]) {
          setAdminId((admins[0] as { id: string }).id);
        }

        const targetAthleteId =
          currentUser.role === "parent" ? athleteContextId : currentUser.id;

        if (targetAthleteId) {
          const { data: enr } = await supabase
            .from("enrollments")
            .select("classes(coach_id, profiles:coach_id(full_name))")
            .eq("athlete_id", targetAthleteId)
            .eq("enrollment_status", "active")
            .limit(1)
            .maybeSingle();

          const clsRaw = (enr as { classes?: unknown } | null)?.classes;
          const cls = Array.isArray(clsRaw) ? clsRaw[0] : clsRaw;
          const cId =
            (cls as { coach_id?: string | null } | null)?.coach_id ?? null;
          if (cId) {
            setCoachId(cId);
            const prof = (cls as { profiles?: { full_name?: string } | null })
              ?.profiles;
            if (prof?.full_name) setCoachName(prof.full_name);
          }
        }

        const { data: msgs, error } = await supabase
          .from("support_messages")
          .select("*")
          .or(
            `sender_id.eq.${currentUser.id},recipient_id.eq.${currentUser.id},recipient_role.eq.${currentUser.role || "athlete"}`
          )
          .order("created_at", { ascending: true })
          .limit(100);

        if (error) {
          console.error("support_messages select error:", error);
          setLiveError(
            `دریافت پیام‌ها با خطا مواجه شد: ${error.message || error.code || "RLS"}`
          );
        } else if (Array.isArray(msgs)) {
          setMessages(msgs as ChatMessage[]);
        }
      } catch (err) {
        console.error("SupportChatWidget load error:", err);
        setLiveError("خطای شبکه در ارتباط زنده.");
      }
    },
    [athleteContextId]
  );

  useEffect(() => {
    if (!user || user.is_demo) return;
    void loadContactsAndMessages(user);

    const channel = supabase
      .channel(`kasra-support-panel-${user.id}-${athleteContextId || "self"}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "support_messages" },
        (payload) => {
          const row = payload.new as ChatMessage;
          if (
            row.sender_id === user.id ||
            row.recipient_id === user.id ||
            row.recipient_role === user.role
          ) {
            setMessages((prev) =>
              prev.some((m) => m.id === row.id) ? prev : [...prev, row]
            );
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [user, athleteContextId, loadContactsAndMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, botTurns, tab]);

  const filteredMessages = useMemo(() => {
    if (!user) return [];
    return messages.filter((m) => {
      if (targetChannel === "admin") {
        return (
          m.recipient_role === "admin" ||
          (adminId && (m.sender_id === adminId || m.recipient_id === adminId))
        );
      }
      return (
        m.recipient_role === "coach" ||
        (coachId && (m.sender_id === coachId || m.recipient_id === coachId))
      );
    });
  }, [messages, targetChannel, adminId, coachId, user]);

  function handleBotAsk(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed) return;
    const matched = FAQ_ITEMS.find((item) =>
      trimmed.includes(item.q.split(" ")[0])
    );
    const answer = matched
      ? matched.a
      : "برای پاسخ دقیق‌تر درباره پرونده، کلاس یا تسویه، از تب «ارتباط آنلاین» پیام خود را مستقیم برای مربی یا مدیر بفرستید.";

    setBotTurns((prev) => [
      ...prev,
      { id: `${Date.now()}-u`, from: "user", text: trimmed },
      { id: `${Date.now()}-b`, from: "bot", text: answer },
    ]);
    setBotInput("");
  }

  async function handleSendLive(e: React.FormEvent) {
    e.preventDefault();
    const text = liveInput.trim();
    if (!text || !user || user.is_demo || sending || !liveEnabled) return;

    setSending(true);
    setLiveError(null);
    const recipientId = targetChannel === "admin" ? adminId : coachId;

    const { data, error } = await supabase
      .from("support_messages")
      .insert({
        sender_id: user.id,
        recipient_id: recipientId,
        recipient_role: targetChannel,
        athlete_context_id: athleteContextId,
        message: text,
      })
      .select("*")
      .single();

    if (error) {
      console.error("support_messages insert error:", error);
      setLiveError(
        `ارسال پیام انجام نشد: ${error.message || error.code || "RLS"}`
      );
    } else if (data) {
      const inserted = data as ChatMessage;
      setMessages((prev) =>
        prev.some((m) => m.id === inserted.id) ? prev : [...prev, inserted]
      );
      setLiveInput("");
    }
    setSending(false);
  }

  const surfaceCls = darkMode
    ? "bg-slate-900 border-slate-700 text-slate-100"
    : "bg-white border-slate-200 text-slate-900";

  if (!liveEnabled && !botEnabled) {
    return (
      <div
        dir="rtl"
        className={`rounded-3xl border p-6 text-center text-xs font-bold space-y-2 ${surfaceCls}`}
      >
        <Lock className="h-6 w-6 mx-auto text-rose-500" />
        <p>چت‌بات و ارتباط آنلاین موقتاً توسط مدیریت غیرفعال شده است.</p>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className={`rounded-3xl border shadow-sm overflow-hidden flex flex-col min-h-[420px] max-h-[68vh] ${surfaceCls}`}
    >
      <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-700 text-xs font-black">
        <button
          type="button"
          disabled={!liveEnabled}
          onClick={() => setTab("live")}
          className={`py-3 flex items-center justify-center gap-1.5 transition ${
            !liveEnabled
              ? "opacity-40 cursor-not-allowed"
              : tab === "live"
              ? "bg-amber-400/20 text-rose-900 dark:text-amber-300 border-b-2 border-amber-400"
              : "opacity-70 hover:opacity-100"
          }`}
        >
          {liveEnabled ? (
            <MessageCircle className="h-4 w-4" />
          ) : (
            <Lock className="h-4 w-4" />
          )}
          <span>ارتباط آنلاین با مربی و مدیر</span>
        </button>
        <button
          type="button"
          disabled={!botEnabled}
          onClick={() => setTab("bot")}
          className={`py-3 flex items-center justify-center gap-1.5 transition ${
            !botEnabled
              ? "opacity-40 cursor-not-allowed"
              : tab === "bot"
              ? "bg-amber-400/20 text-rose-900 dark:text-amber-300 border-b-2 border-amber-400"
              : "opacity-70 hover:opacity-100"
          }`}
        >
          {botEnabled ? (
            <Bot className="h-4 w-4" />
          ) : (
            <Lock className="h-4 w-4" />
          )}
          <span>چت‌بات هوشمند</span>
        </button>
      </div>

      {tab === "bot" && botEnabled ? (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {FAQ_ITEMS.map((item) => (
                <button
                  key={item.q}
                  type="button"
                  onClick={() => handleBotAsk(item.q)}
                  className="rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-slate-700 px-3 py-1.5 text-[11px] font-bold transition"
                >
                  {item.q}
                </button>
              ))}
            </div>
            {botTurns.map((t) => (
              <div
                key={t.id}
                className={`rounded-2xl px-3.5 py-2.5 leading-6 ${
                  t.from === "user"
                    ? "bg-rose-900 text-white mr-8"
                    : "bg-slate-100 dark:bg-slate-800 ml-8"
                }`}
              >
                {t.text}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleBotAsk(botInput);
            }}
            className="p-3 border-t border-slate-200 dark:border-slate-700 flex items-center gap-2"
          >
            <input
              value={botInput}
              onChange={(e) => setBotInput(e.target.value)}
              placeholder="سوال خود را بنویسید..."
              className="flex-1 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs outline-none"
            />
            <button
              type="submit"
              className="rounded-xl bg-rose-900 hover:bg-rose-800 text-white p-2.5 transition"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      ) : !user || user.is_demo ? (
        <div className="p-6 text-center text-xs leading-6 opacity-80">
          برای ارسال پیام مستقیم به مربی یا مدیر، وارد حساب کاربری شوید.
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="grid grid-cols-2 gap-2 p-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-xs font-black">
            <button
              type="button"
              onClick={() => setTargetChannel("coach")}
              className={`rounded-xl py-2 px-3 flex items-center justify-center gap-1.5 transition ${
                targetChannel === "coach"
                  ? "bg-slate-900 text-amber-300"
                  : "bg-white dark:bg-slate-900 opacity-75"
              }`}
            >
              <UserCheck className="h-4 w-4" />
              <span className="truncate">{coachName}</span>
            </button>
            <button
              type="button"
              onClick={() => setTargetChannel("admin")}
              className={`rounded-xl py-2 px-3 flex items-center justify-center gap-1.5 transition ${
                targetChannel === "admin"
                  ? "bg-slate-900 text-amber-300"
                  : "bg-white dark:bg-slate-900 opacity-75"
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>مدیریت آکادمی</span>
            </button>
          </div>

          {liveError && (
            <div className="mx-3 mt-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-800">
              {liveError}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4 space-y-2 text-xs">
            {filteredMessages.length === 0 ? (
              <p className="text-center opacity-60 py-8">
                هنوز پیامی در این بخش ثبت نشده است.
              </p>
            ) : (
              filteredMessages.map((m) => {
                const mine = m.sender_id === user.id;
                return (
                  <div
                    key={m.id}
                    className={`rounded-2xl px-3.5 py-2.5 leading-6 ${
                      mine
                        ? "bg-rose-900 text-white mr-8"
                        : "bg-slate-100 dark:bg-slate-800 ml-8"
                    }`}
                  >
                    <div>{m.message}</div>
                    <div className="text-[10px] opacity-65 mt-0.5">
                      {new Date(m.created_at).toLocaleTimeString("fa-IR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSendLive}
            className="p-3 border-t border-slate-200 dark:border-slate-700 flex items-center gap-2"
          >
            <input
              value={liveInput}
              onChange={(e) => setLiveInput(e.target.value)}
              placeholder="پیام آنلاین بنویسید..."
              className="flex-1 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-xs outline-none"
            />
            <button
              type="submit"
              disabled={sending}
              className="rounded-xl bg-rose-900 hover:bg-rose-800 disabled:opacity-50 text-white p-2.5 transition"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
