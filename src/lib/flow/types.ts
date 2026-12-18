import type { Timeframe } from "@/lib/ta/types";

/** Column-oriented candles: compact over the wire, rebuilt into Candle[] in the browser. */
export type FlowSeries = {
  id: string;
  tf: Timeframe;
  t: number[];
  o: number[];
  h: number[];
  l: number[];
  c: number[];
  v: number[];
  /** Taker-buy volume (crypto) or null. */
  bv: number[] | null;
  hasVolume: boolean;
  source: string;
};

export type Point = { t: number; v: number };

export type MacroContext = {
  /** Crypto Fear & Greed index (0-100), daily. */
  fng: { t: number; v: number; label: string }[];
  /** Total USD stablecoin supply, daily. */
  stablecoins: Point[];
};

export type Derivatives = {
  /** OKX perpetual funding rates (fraction per 8h). */
  funding: Point[];
  /** Open interest in USD and futures volume, oldest first. */
  oi: { t: number; oi: number; vol: number }[];
};

/** Weekly big-trader positioning (CFTC COT): net long of managed money / leveraged funds. */
export type CotRow = { t: number; net: number; oi: number };
export type CotMap = Record<string, CotRow[]>;
