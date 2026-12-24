"use client";

import React, { useState } from "react";
import {
  Send,
  BellRing,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

interface AdminPushBroadcastProps {
  senderProfileId: string;
  senderRole?: "admin" | "coach";
}

type Audience = "self" | "all" | "parent" | "athlete" | "coach";

interface SendResponse {
  ok?: boolean;
  total?: number;
  sent?: number;
  failed?: number;
  deactivated?: number;
  error?: string;
}

export default function AdminPushBroadcast({
  senderProfileId,
  senderRole = "admin",
}: AdminPushBroadcastProps) {
  const [audience, setAudience] = useState<Audience>("self");
  const [title, setTitle] = useState("اطلاعیه آکادمی بسکتبال کسری");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("/dashboard");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{
    text: string;
    type: "ok" | "err";
  } | null>(null);

  async function sendPayload(
    targetAudience: Audience,
    msgTitle: string,
    msgBody: string,
    msgUrl: string
  ) {
    setSending(true);
    setResult(null);

    try {
      const payload =
        targetAudience === "self"
          ? {
              senderProfileId,
              target: "profiles",
              profileIds: [senderProfileId],
              title: msgTitle,
              body: msgBody,
              url: msgUrl,
              tag: "kasra-test",
            }
          : targetAudience === "all"
          ? {
              senderProfileId,
              target: "all",
              title: msgTitle,
              body: msgBody,
              url: msgUrl,
              tag: "kasra-broadcast",
            }
          : {
              senderProfileId,
              target: "role",
              role: targetAudience,
              title: msgTitle,
              body: msgBody,
              url: msgUrl,
              tag: `kasra-${targetAudience}`,
            };

      const res = await fetch("/api/push/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => null)) as SendResponse | null;
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "ارسال اعلان ناموفق بود.");
      }

      const total = data.total ?? 0;
      const sent = data.sent ?? 0;
      const failed = data.failed ?? 0;
      const deactivated = data.deactivated ?? 0;

      if (total === 0) {
        setResult({
          text: "هیچ دستگاه فعالی برای این گروه ثبت نشده است. ابتدا دکمه «فعال‌سازی اعلان» را بزنید.",
          type: "err",
        });
      } else {
        setResult({
          text: `ارسال انجام شد — موفق: ${sent.toLocaleString("fa-IR")} از ${total.toLocaleString("fa-IR")}${
            failed > 0 ? ` | ناموفق: ${failed.toLocaleString("fa-IR")}` : ""
          }${
            deactivated > 0
              ? ` | غیرفعال‌شده: ${deactivated.toLocaleString("fa-IR")}`
              : ""
          }`,
          type: sent > 0 ? "ok" : "err",
        });
      }
    } catch (err) {
      setResult({
        text: err instanceof Error ? err.message : "خطا در ارسال اعلان.",
        type: "err",
      });
    } finally {
      setSending(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      setResult({ text: "عنوان و متن پیام را وارد کنید.", type: "err" });
      return;
    }
    await sendPayload(audience, title.trim(), body.trim(), url.trim() || "/dashboard");
  }

  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm border border-slate-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-sm font-black text-slate-900">
          <BellRing className="h-4 w-4 text-rose-800" />
          ارسال اعلان (نوتیفیکیشن گوشی)
        </h4>
        <button
          type="button"
          disabled={sending}
          onClick={() =>
            void sendPayload(
              "self",
              "تست نوتیفیکیشن کسری",
              "اگر این پیام را می‌بینید، اعلان گوشی کاملاً درست کار می‌کند.",
              "/dashboard"
            )
          }
          className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 text-[11px] font-bold transition disabled:opacity-50"
        >
          ارسال تست به خودم
        </button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              گروه گیرنده
            </label>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as Audience)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              <option value="self">فقط گوشی خودم (تست)</option>
              <option value="parent">همه والدین</option>
              <option value="athlete">همه ورزشکاران</option>
              {senderRole === "admin" && (
                <>
                  <option value="coach">همه مربیان</option>
                  <option value="all">همه کاربران فعال</option>
                </>
              )}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              مسیر بازشدن پس از لمس (اختیاری)
            </label>
            <input
              type="text"
              dir="ltr"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="/dashboard"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            عنوان اعلان *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-500 mb-1">
            متن اعلان *
          </label>
          <textarea
            required
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="مثلاً: جلسه فردا ساعت ۱۷ در سالن وکیلی ۹۹ برگزار می‌شود."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-rose-800"
          />
        </div>

        {result && (
          <div
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
              result.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            {result.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>{result.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={sending}
          className="inline-flex items-center gap-1.5 rounded-xl bg-rose-900 hover:bg-rose-800 text-white px-4 py-2 text-xs font-bold transition disabled:opacity-50"
        >
          {sending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          <span>{sending ? "در حال ارسال..." : "ارسال اعلان"}</span>
        </button>
      </form>
    </section>
  );
}
