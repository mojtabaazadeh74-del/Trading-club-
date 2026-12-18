import { useEffect, useRef, useState } from "react";
import { Bot, LoaderCircle, Plus, Send, MessageSquare, TriangleAlert } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ASSETS } from "@/lib/market/assets";
import { TIMEFRAMES, TF_LABEL, type Timeframe } from "@/lib/ta/types";
import { chatEventSchema, chatMessageSchema, type ChatMessage } from "@/lib/assistant/context";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Database } from "@/integrations/supabase/types";
import Markdown from "react-markdown";

type Conversation = Database["public"]["Tables"]["assistant_conversations"]["Row"];
export function AssistantChat() {
  const [assetId, setAssetId] = useState("btc");
  const [tf, setTf] = useState<Timeframe>("1d");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [id, setId] = useState<string | null>(null);
  const [history, setHistory] = useState<Conversation[]>([]);
  const [source, setSource] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  async function refreshHistory() {
    const { data, error: err } = await supabase
      .from("assistant_conversations")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(30);
    if (err) setError("دریافت تاریخچه انجام نشد.");
    else setHistory(data ?? []);
  }
  useEffect(() => {
    void refreshHistory();
  }, []);
  useEffect(() => {
    if (messages.length && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [messages, busy]);
  function reset() {
    setId(null);
    setMessages([]);
    setError("");
    setSource("");
  }
  async function send(text = input) {
    if (busy || !text.trim()) return;
    const next: ChatMessage[] = [...messages, { role: "user", content: text.trim() }];
    setMessages([...next, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    setError("");
    let answer = "";
    let complete = false;
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error("برای گفت‌وگو دوباره وارد شوید.");
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({ assetId, tf, conversationId: id, messages: next.slice(-29) }),
      });
      if (!response.ok) {
        const result = z.object({ error: z.string() }).safeParse(await response.json());
        throw new Error(result.success ? result.data.error : "پاسخ دستیار دریافت نشد.");
      }
      if (!response.body) throw new Error("پاسخ خالی دریافت شد.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let doneId: string | null = null;
      const consume = (line: string) => {
        if (!line.trim()) return;
        const event = chatEventSchema.parse(JSON.parse(line));
        if (event.type === "delta") {
          answer += event.text;
          setMessages([...next, { role: "assistant", content: answer }]);
        }
        if (event.type === "context")
          setSource(
            `${event.source}${event.time ? ` · ${new Date(event.time * 1000).toLocaleString("fa-IR")}` : ""}${event.available ? "" : " · داده ناموجود"}`,
          );
        if (event.type === "error") throw new Error(event.message);
        if (event.type === "done") {
          complete = true;
          doneId = event.conversationId;
          setId(event.conversationId);
        }
      };
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        let pos = buffer.indexOf("\n");
        while (pos >= 0) {
          consume(buffer.slice(0, pos));
          buffer = buffer.slice(pos + 1);
          pos = buffer.indexOf("\n");
        }
      }
      buffer += decoder.decode();
      consume(buffer);
      if (!complete || !doneId)
        throw new Error("پاسخ کامل نشد؛ متن دریافت‌شده حفظ شده و درخواست خودکار تکرار نمی‌شود.");
      if (data.session?.access_token === "mock-local-token") {
        const values = {
          id: doneId,
          user_id: data.session.user.id,
          asset_id: assetId,
          timeframe: tf,
          messages: [...next, { role: "assistant", content: answer }],
          updated_at: new Date().toISOString(),
        };
        const existing = await supabase
          .from("assistant_conversations")
          .select("id")
          .eq("id", doneId)
          .maybeSingle();
        if (existing.data)
          await supabase.from("assistant_conversations").update(values).eq("id", doneId);
        else await supabase.from("assistant_conversations").insert(values);
      }
      await refreshHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ارتباط برقرار نشد.");
      if (!answer) {
        setMessages(next);
        setInput(text);
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="border-b border-primary/20 pb-4 lg:border-b-0 lg:border-l lg:pl-4">
        <Button variant="outline" className="w-full" disabled={busy} onClick={reset}>
          <Plus className="size-4" />
          گفت‌وگوی جدید
        </Button>
        <h2 className="my-4 text-sm text-primary">گفت‌وگوهای قبلی</h2>
        <div className="flex gap-2 overflow-x-auto lg:flex-col">
          {history.map((c) => (
            <Button
              key={c.id}
              variant={id === c.id ? "secondary" : "ghost"}
              disabled={busy}
              className="shrink-0 justify-start text-xs"
              onClick={() => {
                const parsed = z.array(chatMessageSchema).safeParse(c.messages);
                if (parsed.success) {
                  setId(c.id);
                  setAssetId(c.asset_id);
                  if (TIMEFRAMES.includes(c.timeframe as Timeframe))
                    setTf(c.timeframe as Timeframe);
                  setMessages(parsed.data);
                  setError("");
                  setSource("");
                }
              }}
            >
              <MessageSquare className="size-4" />
              {ASSETS.find((a) => a.id === c.asset_id)?.name ?? c.asset_id} · {c.timeframe}
            </Button>
          ))}
          {!history.length && (
            <p className="text-xs text-muted-foreground">هنوز گفت‌وگویی ثبت نشده است.</p>
          )}
        </div>
      </aside>
      <section className="min-w-0">
        <div className="mb-4 flex flex-wrap gap-3">
          <label className="text-xs text-muted-foreground">
            بازار
            <select
              aria-label="بازار گفت‌وگو"
              value={assetId}
              disabled={busy}
              onChange={(e) => {
                setAssetId(e.target.value);
                reset();
              }}
              className="mr-2 rounded-md border border-input bg-background px-3 py-2 text-foreground"
            >
              {ASSETS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted-foreground">
            تایم‌فریم
            <select
              aria-label="تایم‌فریم گفت‌وگو"
              disabled={busy}
              value={tf}
              onChange={(e) => {
                setTf(e.target.value as Timeframe);
                reset();
              }}
              className="mr-2 rounded-md border border-input bg-background px-3 py-2 text-foreground"
            >
              {TIMEFRAMES.map((t) => (
                <option key={t} value={t}>
                  {TF_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {source && (
          <p className="mb-3 text-xs leading-6 text-muted-foreground">
            منبع کندل بسته‌شده: {source}
          </p>
        )}
        <div
          ref={scroll}
          className="h-[440px] overflow-y-auto border-y border-primary/20 py-4 md:h-[520px]"
          aria-label="پیام‌های گفت‌وگو"
          aria-busy={busy}
        >
          {!messages.length && (
            <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
              <Bot className="size-10 text-primary" />
              <h2 className="text-xl font-bold text-primary">گفت‌وگو با دستیار بازار</h2>
              <div className="flex flex-wrap justify-center gap-2">
                {[
                  "شواهد صعود و نزول این بازار چیست؟",
                  "آیا این حرکت تأیید کافی دارد؟",
                  "سناریوها و نقطه ابطال را بررسی کن",
                ].map((q) => (
                  <Button key={q} variant="outline" size="sm" onClick={() => send(q)}>
                    {q}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <article
              key={i}
              className={
                m.role === "user"
                  ? "mb-5 mr-auto max-w-[90%] rounded-lg bg-primary/10 p-4"
                  : "mb-5 border-r-2 border-primary/50 pr-4"
              }
            >
              <p className="mb-2 text-xs font-bold text-primary">
                {m.role === "user" ? "شما" : "دستیار تریدینگ کلاب"}
              </p>
              <div className="break-words text-sm leading-8 [&_p]:mb-3 [&_strong]:font-bold [&_strong]:text-primary [&_ul]:list-disc [&_ul]:pr-5 [&_ol]:list-decimal [&_ol]:pr-5 [&_a]:text-primary">
                <Markdown>{m.content || "در حال بررسی داده‌ها…"}</Markdown>
              </div>
            </article>
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-3 flex gap-2 text-sm leading-7 text-caution">
            <TriangleAlert className="mt-1 size-4 shrink-0" />
            {error}
          </p>
        )}
        <form
          className="mt-4 flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <Textarea
            aria-label="پیام به دستیار"
            placeholder="پرسش شما درباره بازار…"
            maxLength={12000}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={busy}
            className="min-h-24 resize-y"
          />
          <Button
            type="submit"
            size="icon"
            disabled={busy || !input.trim()}
            title="ارسال پیام"
            aria-label="ارسال پیام"
          >
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Send className="size-4" />}
          </Button>
        </form>
        <p className="mt-3 text-xs leading-6 text-muted-foreground">
          تحلیل پژوهشی، نه توصیه سرمایه‌گذاری؛ پاسخ‌ها ممکن است خطا داشته باشند. هر پیام از اعتبار
          هوش مصنوعی استفاده می‌کند.
        </p>
      </section>
    </div>
  );
}
