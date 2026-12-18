import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { SCALP_TIMEFRAMES, type Candle, type ScalpTimeframe } from "@/lib/ta/types";
import { getAsset } from "@/lib/market/assets";
import { fetchCandles, sourceFor } from "@/lib/market/data.server";
import { BAR_SEC } from "@/lib/flow/strength";
import { getOrderFlowSnapshot, type OrderFlowSnapshot } from "./orderflow.server";
import { fetchEconomicCalendar, type CalendarSnapshot } from "./calendar.server";

export type BacktestSeriesPayload = {
  assetId: string;
  assetName: string;
  ticker: string;
  decimals: number;
  tf: ScalpTimeframe;
  hasVolume: boolean;
  sourceLabel: string;
  candles: Candle[];
  dailyCandles: Candle[];
};

export const getBacktestSeries = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string(),
        tf: z.enum(SCALP_TIMEFRAMES as [string, ...string[]]),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<BacktestSeriesPayload> => {
    const asset = getAsset(data.id);
    if (!asset) throw new Error("دارایی پیدا نشد");
    const tf = data.tf as ScalpTimeframe;
    const gatewayKey = process.env["UDC_TWELVE_DATA_API_KEY"];
    const twelveKey = gatewayKey || process.env["TWELVE_DATA_API_KEY"];
    const gatewayAuth = gatewayKey ? process.env["LOVABLE_API_KEY"] : undefined;
    const now = Date.now() / 1000;

    const [tfCandlesR, dailyR] = await Promise.allSettled([
      fetchCandles(asset, tf, twelveKey, gatewayAuth),
      tf === "1d"
        ? Promise.resolve([] as Candle[])
        : fetchCandles(asset, "1d", twelveKey, gatewayAuth),
    ]);

    if (tfCandlesR.status !== "fulfilled") {
      throw new Error("دریافت کندل‌های تاریخی برای بک‌تست موقتاً ناموفق بود.");
    }

    const maxBars = tf === "1m" || tf === "5m" ? 1000 : 750;
    const candles = tfCandlesR.value.filter((c) => c.time + BAR_SEC[tf] <= now).slice(-maxBars);
    const dailyCandles =
      tf === "1d"
        ? candles
        : dailyR.status === "fulfilled"
          ? dailyR.value.filter((c) => c.time + BAR_SEC["1d"] <= now).slice(-400)
          : [];

    const src = sourceFor(asset, twelveKey);
    return {
      assetId: asset.id,
      assetName: asset.name,
      ticker: asset.ticker,
      decimals: asset.decimals,
      tf,
      hasVolume: src.hasVolume && candles.some((c) => c.volume > 0),
      sourceLabel: src.label,
      candles,
      dailyCandles,
    };
  });

export const getOrderFlow = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ id: z.string() }).parse(input))
  .handler(async ({ data }): Promise<OrderFlowSnapshot> => getOrderFlowSnapshot(data.id));

export const getEconomicCalendar = createServerFn({ method: "GET" }).handler(
  async (): Promise<CalendarSnapshot> => fetchEconomicCalendar(),
);

export type JournalPerformance = {
  assetId: string;
  currentPrice: number;
  highSinceEntry: number;
  lowSinceEntry: number;
};

export const getJournalAssetAudit = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z.object({ id: z.string(), sinceSec: z.number().int().positive() }).parse(input),
  )
  .handler(async ({ data }): Promise<JournalPerformance | null> => {
    const asset = getAsset(data.id);
    if (!asset) return null;
    const gatewayKey = process.env["UDC_TWELVE_DATA_API_KEY"];
    const twelveKey = gatewayKey || process.env["TWELVE_DATA_API_KEY"];
    const gatewayAuth = gatewayKey ? process.env["LOVABLE_API_KEY"] : undefined;
    try {
      const candles = await fetchCandles(asset, "1h", twelveKey, gatewayAuth);
      if (!candles.length) return null;
      const since = candles.filter((c) => c.time >= data.sinceSec - 3600);
      const span = since.length ? since : candles.slice(-24);
      const currentPrice = candles[candles.length - 1].close;
      const highSinceEntry = Math.max(...span.map((c) => c.high));
      const lowSinceEntry = Math.min(...span.map((c) => c.low));
      return { assetId: asset.id, currentPrice, highSinceEntry, lowSinceEntry };
    } catch {
      return null;
    }
  });
