import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { BAR_SEC } from "./strength";
import { TIMEFRAMES } from "@/lib/ta/types";
import { getSeriesAsset } from "@/lib/market/assets";
import { fetchCandles, sourceFor } from "@/lib/market/data.server";
import { cotAll, derivatives, macroContext } from "./sources.server";
import type { CotMap, Derivatives, FlowSeries, MacroContext } from "./types";

const BARS = 500;
const r7 = (x: number) => (Number.isFinite(x) ? Number(x.toPrecision(7)) : 0);

/** One market, one timeframe per call: keeps each request's outbound fetches to one or two. */
export const getFlowSeries = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ id: z.string(), tf: z.enum(TIMEFRAMES as [string, ...string[]]) }).parse(input))
  .handler(async ({ data }): Promise<FlowSeries> => {
    const asset = getSeriesAsset(data.id);
    if (!asset) throw new Error("بازار پیدا نشد");
    const tf = data.tf as FlowSeries["tf"];
    const gatewayKey = process.env["UDC_TWELVE_DATA_API_KEY"];
    const twelveKey = gatewayKey || process.env["TWELVE_DATA_API_KEY"];
    const gatewayAuth = gatewayKey ? process.env["LOVABLE_API_KEY"] : undefined;
    const now = Date.now() / 1000;
    const candles = (await fetchCandles(asset, tf, twelveKey, gatewayAuth)).filter((c) => c.time + BAR_SEC[tf] <= now).slice(-BARS);
    const src = sourceFor(asset, twelveKey);
    const hasBv = candles.some((c) => c.buyVolume != null && Number.isFinite(c.buyVolume));
    return {
      id: asset.id,
      tf,
      t: candles.map((c) => c.time),
      o: candles.map((c) => r7(c.open)),
      h: candles.map((c) => r7(c.high)),
      l: candles.map((c) => r7(c.low)),
      c: candles.map((c) => r7(c.close)),
      v: candles.map((c) => r7(c.volume)),
      bv: hasBv ? candles.map((c) => r7(c.buyVolume ?? 0)) : null,
      hasVolume: src.hasVolume && candles.some((c) => c.volume > 0),
      source: src.label,
    };
  });

export const getMacroContext = createServerFn({ method: "GET" }).handler(async (): Promise<MacroContext> => macroContext());

export const getDerivatives = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ short: z.string().regex(/^[A-Z0-9]{2,10}$/), period: z.enum(["1H", "1D"]) }).parse(input))
  .handler(async ({ data }): Promise<Derivatives> => derivatives(data.short, data.period));

export const getCot = createServerFn({ method: "GET" }).handler(async (): Promise<CotMap> => cotAll());
