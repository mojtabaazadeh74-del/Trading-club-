// Pure orchestration: candles per timeframe -> per-timeframe analyses + MTF view.
import { analyze, type Analysis } from "@/lib/ta/signal";
import { computeLevels, PIVOT_BASIS } from "@/lib/ta/levels";
import { mtfComposite, type MtfRow } from "@/lib/ta/mtf";
import { TIMEFRAMES, type Candle, type Timeframe } from "@/lib/ta/types";
import type { Anchor } from "@/lib/ta/indicators";
import type { Asset } from "./assets";
import type { SilverQuote } from './silver-quote';

export type Source = { id: string; label: string; hasVolume: boolean };

const VWAP_ANCHOR: Record<Timeframe, Anchor | null> = {
  "15m": "day",
  "1h": "day",
  "4h": "week",
  "1d": "month",
  "1w": null,
};

export type TfResult = { tf: Timeframe; analysis: Analysis | null; error: string | null };

export type AssetReport = {
  referenceQuote?: SilverQuote | null;
  asset: Asset;
  source: Source;
  price: number | null;
  change24h: number | null;
  updatedAt: number;
  tfs: TfResult[];
  mtf: ReturnType<typeof mtfComposite> & { rows: MtfRow[] };
  spark: number[];
};

export function buildReport(
  asset: Asset,
  source: Source,
  candles: Partial<Record<Timeframe, Candle[]>>,
  errors: Partial<Record<Timeframe, string>>,
): AssetReport {
  const daily = candles["1d"] ?? [];
  const tfs: TfResult[] = TIMEFRAMES.map((tf) => {
    const c = candles[tf];
    if (!c || c.length < 60) return { tf, analysis: null, error: errors[tf] ?? "داده کافی موجود نیست" };
    try {
      const levels = computeLevels(daily, PIVOT_BASIS[tf]);
      return { tf, analysis: analyze(c, tf, levels, { hasVolume: source.hasVolume, vwapAnchor: VWAP_ANCHOR[tf] }), error: null };
    } catch (e) {
      return { tf, analysis: null, error: e instanceof Error ? e.message : "خطا در تحلیل" };
    }
  });

  const rows: MtfRow[] = tfs
    .filter((t) => t.analysis)
    .map((t) => ({
      tf: t.tf,
      bias: t.analysis!.bias,
      direction: t.analysis!.direction,
      trend: t.analysis!.trendState,
      strength: t.analysis!.strength,
    }));

  const fastest = candles["15m"] ?? candles["1h"];
  const price = fastest?.length ? fastest[fastest.length - 1].close : null;
  const h1 = candles["1h"] ?? [];
  let change24h: number | null = null;
  if (h1.length && price != null) {
    const lastT = h1[h1.length - 1].time;
    const ref = [...h1].reverse().find((x) => x.time <= lastT - 86400);
    if (ref) change24h = ((price - ref.close) / ref.close) * 100;
  }

  return {
    asset,
    source,
    price,
    change24h,
    updatedAt: fastest?.length ? fastest[fastest.length - 1].time : 0,
    tfs,
    mtf: { ...mtfComposite(rows), rows },
    spark: h1.slice(-48).map((x) => x.close),
  };
}
