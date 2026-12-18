export type Candle = {
  /** Bar open time, UTC seconds */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  /** Taker-buy volume (crypto only) — enables volume delta */
  buyVolume?: number;
};

export type Timeframe = "15m" | "1h" | "4h" | "1d" | "1w";

export type ScalpTimeframe = "1m" | "5m" | Timeframe;

export const TIMEFRAMES: Timeframe[] = ["15m", "1h", "4h", "1d", "1w"];

export const SCALP_TIMEFRAMES: ScalpTimeframe[] = ["1m", "5m", "15m", "1h", "4h", "1d"];

export const TF_LABEL: Record<Timeframe, string> = {
  "15m": "۱۵ دقیقه",
  "1h": "یک‌ساعته",
  "4h": "۴ ساعته",
  "1d": "روزانه",
  "1w": "هفتگی",
};

export const SCALP_TF_LABEL: Record<ScalpTimeframe, string> = {
  "1m": "۱ دقیقه",
  "5m": "۵ دقیقه",
  ...TF_LABEL,
};
