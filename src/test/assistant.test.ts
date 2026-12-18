import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { closedCandles, marketContext } from "@/lib/assistant/context";
import { isDisconnectedLovableCloud, supabase } from "@/integrations/supabase/client";
import { AccountGate } from "@/components/assistant/AccountGate";
import type { Candle } from "@/lib/ta/types";

describe("assistant data safety", () => {
  it("excludes the open candle from the 15 minute analysis", () => {
    const candles: Candle[] = [
      { time: 0, open: 100, high: 102, low: 99, close: 101, volume: 10 },
      { time: 900, open: 101, high: 104, low: 100, close: 103, volume: 20 },
    ];
    expect(closedCandles(candles, "15m", 1000).map((c) => c.close)).toEqual([101]);
  });
  it("does not invent a price or signal when silver spot candles are missing", () => {
    const context = marketContext([], "1h", { label: "Twelve Data", hasVolume: false }, 2000);
    expect(context.available).toBe(false);
    expect(context.time).toBeNull();
    expect(context).not.toHaveProperty("price");
    expect(context).not.toHaveProperty("analysis");
  });
  it("uses the last closed BTC candle rather than a growing candle price", () => {
    const candles: Candle[] = Array.from({ length: 70 }, (_, i) => ({
      time: i * 3600,
      open: 100 + i,
      high: 102 + i,
      low: 99 + i,
      close: 101 + i,
      volume: 10,
    }));
    const context = marketContext(
      candles,
      "1h",
      { label: "Kraken", hasVolume: true },
      69 * 3600 + 100,
    );
    expect(context.available).toBe(true);
    expect(context.price).toBe(169);
    expect(context.time).toBe(68 * 3600);
  });
  it("detects disconnected Lovable Cloud URLs and opens AccountGate in local mode", async () => {
    expect(
      isDisconnectedLovableCloud(
        "https://c--f6a75e9d-e85f-4707-80c6-90b54d40e494-prod.lovable.cloud",
      ),
    ).toBe(true);
    expect(isDisconnectedLovableCloud("https://example.supabase.co")).toBe(false);

    render(
      createElement(AccountGate, {
        children: () => createElement("div", null, "LOCAL_CONTENT_READY"),
      }),
    );
    await waitFor(() => {
      expect(screen.getByText("LOCAL_CONTENT_READY")).toBeInTheDocument();
    });
    expect(screen.queryByText("ادامه با Lovable")).not.toBeInTheDocument();

    const { data, error } = await supabase
      .from("trade_journal")
      .insert({ asset_id: "gold", direction: "buy", entry: 2650, stop: 2630, target: 2690 })
      .select()
      .single();
    expect(error).toBeNull();
    expect(data?.asset_id).toBe("gold");
  });
});
