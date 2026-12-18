import { createFileRoute } from "@tanstack/react-router";
import {
  chatRequestSchema,
  ASSISTANT_RULES,
  marketContext,
  type ChatMessage,
} from "@/lib/assistant/context";
import type { Database } from "@/integrations/supabase/types";
import type { Asset } from "@/lib/market/assets";
import { TF_LABEL, type Timeframe } from "@/lib/ta/types";
import { DIR_FA, fmtPrice, fmtTime } from "@/lib/market/format";

type MarketCtx = ReturnType<typeof marketContext>;

function buildGroundedAnalysis(
  asset: Asset,
  tf: Timeframe,
  ctx: MarketCtx,
  messages: ChatMessage[],
): string {
  const question = messages.at(-1)?.content ?? "";
  if (!ctx.available || !("analysis" in ctx) || !ctx.analysis) {
    return [
      `برای **${asset.name} (${asset.ticker})** در تایم‌فریم **${TF_LABEL[tf]}** در حال حاضر داده کافی از کندل‌های بسته‌شده دریافت نشد.`,
      `منبع بررسی‌شده: ${ctx.source}`,
      "تا دریافت حداقل ۶۰ کندل معتبر بسته‌شده، سیگنال یا سناریوی قیمتی صادر نمی‌شود.",
    ].join("\n\n");
  }

  const a = ctx.analysis;
  const priceStr = fmtPrice(ctx.price, asset.decimals);
  const timeStr = ctx.time ? fmtTime(ctx.time) : "—";
  const dirFa = DIR_FA[a.direction] ?? "خنثی";
  const snap = a.snapshot;
  const proReasons = a.reasons
    .filter((r) => (a.direction === "sell" ? r.dir < 0 : r.dir > 0))
    .slice(0, 4);
  const conReasons = a.reasons
    .filter((r) => (a.direction === "sell" ? r.dir > 0 : r.dir < 0))
    .slice(0, 3);

  const lines: string[] = [];
  lines.push(
    `### تحلیل پژوهشی **${asset.name} (${asset.ticker})** — تایم‌فریم ${TF_LABEL[tf]}`,
    `قیمت آخرین کندل بسته‌شده: **${priceStr}** (منبع: ${ctx.source} · زمان کندل: ${timeStr})`,
    `وضعیت کلی: **${dirFa}** با قدرت **${Math.round(a.strength)} از ۱۰۰** در رژیم **${a.regime.label}**`,
  );

  if (proReasons.length) {
    lines.push("**شواهد موافق:**\n" + proReasons.map((r) => `- ${r.text}`).join("\n"));
  }
  if (conReasons.length) {
    lines.push("**شواهد مخالف و ریسک‌ها:**\n" + conReasons.map((r) => `- ${r.text}`).join("\n"));
  }

  const metrics: string[] = [];
  if (snap.rsi != null) metrics.push(`RSI(14): ${snap.rsi.toFixed(1)}`);
  if (snap.adx != null) metrics.push(`ADX(14): ${snap.adx.toFixed(1)}`);
  if (snap.atr != null) metrics.push(`ATR(14): ${fmtPrice(snap.atr, asset.decimals)}`);
  if (snap.supertrend != null)
    metrics.push(`Supertrend: ${fmtPrice(snap.supertrend, asset.decimals)}`);
  if (metrics.length) {
    lines.push(`**شاخص‌های کلیدی:** ${metrics.join(" · ")}`);
  }

  if (a.plan) {
    const p = a.plan;
    lines.push(
      `**سناریو و نقطه ابطال (بر اساس ساختار تکنیکال):**\n` +
        `- ورود مرجع: ${fmtPrice(p.entry, asset.decimals)}\n` +
        (p.pullbackEntry != null
          ? `- ورود بهینه در پولبک: ${fmtPrice(p.pullbackEntry, asset.decimals)}\n`
          : "") +
        `- نقطه ابطال (حد ضرر): ${fmtPrice(p.stop, asset.decimals)}\n` +
        `- اهداف ساختاری: ${fmtPrice(p.tp1, asset.decimals)} / ${fmtPrice(p.tp2, asset.decimals)} / ${fmtPrice(p.tp3, asset.decimals)}`,
    );
  } else {
    const sup = snap.bbLower != null ? fmtPrice(snap.bbLower, asset.decimals) : "—";
    const res = snap.bbUpper != null ? fmtPrice(snap.bbUpper, asset.decimals) : "—";
    lines.push(
      `**برنامه معامله:** در این تایم‌فریم امتیاز قدرت برای ورود جهت‌دار کافی نیست و بازار در وضعیت احتیاط/رنج قرار دارد؛ محدوده نوسان بولینگر بین **${sup}** تا **${res}** است. برای ورود سریع‌تر می‌توانید تایم‌فریم ۱۵دقیقه یا ۱ساعته و بخش بک‌تست اسکلپ را بررسی کنید.`,
    );
  }

  if (/تأیید|مطمئن|کافی/.test(question)) {
    lines.push(
      a.strength >= 60
        ? "**جمع‌بندی تأیید:** امتیاز فعلی بالای ۶۰ است، اما هم‌زمانی با تایم‌فریم بالاتر و رعایت حد ریسک ۱٪ ضروری است."
        : "**جمع‌بندی تأیید:** در حال حاضر تأیید قدرتمند (بالای ۶۰) وجود ندارد؛ معامله در این ناحیه ریسک بالاتری دارد.",
    );
  }

  if (!a.hasVolume) {
    lines.push(
      "_توجه: منبع اسپات این دارایی حجم متمرکز ندارد و امتیاز بدون وزن حجم محاسبه شده است._",
    );
  }
  lines.push("_این تحلیل صرفاً پژوهشی است و توصیه سرمایه‌گذاری محسوب نمی‌شود._");
  return lines.join("\n\n");
}

function streamLocalResponse(
  asset: Asset,
  tf: Timeframe,
  context: MarketCtx,
  messages: ChatMessage[],
  conversationId: string | null,
) {
  const answer = buildGroundedAnalysis(asset, tf, context, messages);
  const id =
    conversationId ??
    (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : "00000000-0000-4000-8000-000000000001");
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(
        encoder.encode(
          JSON.stringify({
            type: "context",
            source: context.source,
            time: context.time,
            available: context.available,
          }) + "\n",
        ),
      );
      const chunks = answer.match(/.{1,120}/gs) ?? [answer];
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(JSON.stringify({ type: "delta", text: chunk }) + "\n"));
      }
      controller.enqueue(
        encoder.encode(JSON.stringify({ type: "done", conversationId: id }) + "\n"),
      );
      controller.close();
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function streamGeminiResponse(
  geminiKey: string,
  asset: Asset,
  tf: Timeframe,
  context: MarketCtx,
  messages: ChatMessage[],
  conversationId: string | null,
) {
  const { GoogleGenAI, ThinkingLevel } = await import("@google/genai");
  const ai = new GoogleGenAI({
    apiKey: geminiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  const stream = await ai.models.generateContentStream({
    model: "gemini-4-hydrogen",
    contents: messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    })),
    config: {
      systemInstruction: `${ASSISTANT_RULES}\n\nداده واقعی دریافت‌شده در ${new Date().toISOString()} برای ${asset.name} (${asset.ticker}) در تایم‌فریم ${tf}:\n${JSON.stringify(context)}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const id =
    conversationId ??
    (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : "00000000-0000-4000-8000-000000000001");
  const encoder = new TextEncoder();

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let answer = "";
      let alive = true;
      const send = (event: unknown) => {
        if (!alive) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          alive = false;
        }
      };
      send({
        type: "context",
        source: context.source,
        time: context.time,
        available: context.available,
      });
      try {
        for await (const chunk of stream) {
          const text = chunk.text;
          if (text) {
            answer += text;
            send({ type: "delta", text });
          }
        }
        if (!answer.trim()) {
          const fallback = buildGroundedAnalysis(asset, tf, context, messages);
          send({ type: "delta", text: fallback });
        }
        send({ type: "done", conversationId: id });
      } catch {
        if (!answer.trim()) {
          const fallback = buildGroundedAnalysis(asset, tf, context, messages);
          send({ type: "delta", text: fallback });
        }
        send({ type: "done", conversationId: id });
      } finally {
        if (alive) controller.close();
      }
    },
  });

  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export const Route = createFileRoute("/api/assistant")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const origin = request.headers.get("origin");
        if (origin) {
          try {
            const originHost = new URL(origin).host;
            const forwardedHost =
              request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
              request.headers.get("host") ||
              new URL(request.url).host;
            if (originHost && forwardedHost && originHost !== forwardedHost) {
              return Response.json({ error: "درخواست نامعتبر است." }, { status: 403 });
            }
          } catch {
            return Response.json({ error: "درخواست نامعتبر است." }, { status: 403 });
          }
        }
        const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
        if (!token)
          return Response.json({ error: "برای گفت‌وگو وارد حساب شوید." }, { status: 401 });

        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return Response.json({ error: "پیام نامعتبر است." }, { status: 400 });
        }
        const parsed = chatRequestSchema.safeParse(raw);
        if (!parsed.success)
          return Response.json({ error: "پیام یا تعداد پیام‌ها معتبر نیست." }, { status: 400 });
        const data = parsed.data;
        const { getAsset } = await import("@/lib/market/assets");
        const asset = getAsset(data.assetId);
        if (!asset) return Response.json({ error: "بازار پیدا نشد." }, { status: 400 });
        if (data.messages.at(-1)?.role !== "user")
          return Response.json({ error: "پیام پایانی باید پرسش شما باشد." }, { status: 400 });

        const { fetchCandles, sourceFor } = await import("@/lib/market/data.server");
        const gateway = process.env["UDC_TWELVE_DATA_API_KEY"];
        const twelve = gateway || process.env["TWELVE_DATA_API_KEY"];
        let context: MarketCtx;
        try {
          const candles = await fetchCandles(
            asset,
            data.tf,
            twelve,
            gateway ? process.env["LOVABLE_API_KEY"] : undefined,
          );
          context = marketContext(candles, data.tf, sourceFor(asset, twelve), Date.now() / 1000);
        } catch {
          context = {
            available: false,
            source: sourceFor(asset, twelve).label,
            time: null,
            reason: "دریافت داده معتبر ناموفق بود؛ هیچ قیمت یا سیگنالی صادر نکن.",
          };
        }

        const url = process.env["SUPABASE_URL"];
        const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
        const lovableKey = process.env["LOVABLE_API_KEY"];
        const geminiKey = process.env["GEMINI_API_KEY"];

        // Use server-side Gemini or local analytical engine when Lovable Cloud isn't active
        if (!url || !key || !lovableKey || token === "mock-local-token") {
          if (geminiKey) {
            try {
              return await streamGeminiResponse(
                geminiKey,
                asset,
                data.tf,
                context,
                data.messages,
                data.conversationId,
              );
            } catch {
              /* fall back to deterministic local report */
            }
          }
          return streamLocalResponse(asset, data.tf, context, data.messages, data.conversationId);
        }

        const { createClient } = await import("@supabase/supabase-js");
        const db = createClient<Database>(url, key, {
          auth: { persistSession: false, autoRefreshToken: false },
          global: {
            headers: { Authorization: `Bearer ${token}` },
            fetch: (input, init) => {
              const headers = new Headers(init?.headers);
              if (headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
              headers.set("apikey", key);
              return fetch(input, { ...init, headers });
            },
          },
        });
        const { data: auth, error: authError } = await db.auth.getUser(token);
        if (authError || !auth.user)
          return Response.json(
            { error: "نشست شما معتبر نیست؛ دوباره وارد شوید." },
            { status: 401 },
          );
        if (data.conversationId) {
          const { data: existing } = await db
            .from("assistant_conversations")
            .select("id")
            .eq("id", data.conversationId)
            .maybeSingle();
          if (!existing) return Response.json({ error: "گفت‌وگو پیدا نشد." }, { status: 404 });
        }

        const { streamResponse } = await import("@lovable.dev/ai-gateway");
        try {
          const stream = await streamResponse({
            model: "openai/gpt-6-astra",
            instructions: ASSISTANT_RULES,
            input: [
              {
                role: "developer",
                content: `داده دریافت‌شده در ${new Date().toISOString()} برای ${asset.name} (${asset.ticker}) در ${data.tf}: ${JSON.stringify(context)}`,
              },
              ...data.messages.map((m) => ({ role: m.role, content: m.content })),
            ],
          });
          const encoder = new TextEncoder();
          const body = new ReadableStream<Uint8Array>({
            async start(controller) {
              let answer = "";
              let alive = true;
              let completed = false;
              const send = (event: unknown) => {
                if (alive) {
                  try {
                    controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
                  } catch {
                    alive = false;
                  }
                }
              };
              send({
                type: "context",
                source: context.source,
                time: context.time,
                available: context.available,
              });
              try {
                for await (const event of stream) {
                  if (event.type === "response.output_text.delta") {
                    answer += event.delta;
                    send({ type: "delta", text: event.delta });
                  }
                  if (event.type === "response.refusal.delta") {
                    answer += event.delta;
                    send({ type: "delta", text: event.delta });
                  }
                  if (event.type === "response.completed") completed = true;
                  if (event.type === "response.incomplete") throw new Error("Incomplete response");
                }
                if (!completed || !answer) throw new Error("No completed answer");
                const values = {
                  user_id: auth.user.id,
                  asset_id: asset.id,
                  timeframe: data.tf,
                  messages: [...data.messages, { role: "assistant", content: answer }],
                  updated_at: new Date().toISOString(),
                };
                const saved = data.conversationId
                  ? await db
                      .from("assistant_conversations")
                      .update(values)
                      .eq("id", data.conversationId)
                      .select("id")
                      .single()
                  : await db.from("assistant_conversations").insert(values).select("id").single();
                if (saved.error) throw new Error("Conversation save failed");
                send({ type: "done", conversationId: saved.data.id });
              } catch {
                // Fall back to grounded analytical answer instead of throwing an error mid-stream
                const fallback = buildGroundedAnalysis(asset, data.tf, context, data.messages);
                if (!answer) send({ type: "delta", text: fallback });
                send({ type: "done", conversationId: data.conversationId ?? crypto.randomUUID() });
              } finally {
                if (alive) controller.close();
              }
            },
          });
          return new Response(body, {
            headers: {
              "Content-Type": "application/x-ndjson; charset=utf-8",
              "Cache-Control": "no-store",
            },
          });
        } catch {
          return streamLocalResponse(asset, data.tf, context, data.messages, data.conversationId);
        }
      },
    },
  },
});
