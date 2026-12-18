import type { Candle, ScalpTimeframe } from "./types";
import {
  aggregate,
  camarillaPivots,
  fibPivots,
  periodKey,
  standardPivots,
  woodiePivots,
  type Anchor,
} from "./indicators";

export type LevelItem = {
  key: string;
  label: string;
  group: "standard" | "fib" | "camarilla" | "woodie" | "weekly" | "range";
  price: number;
};

export type LevelSet = {
  basis: Anchor;
  standard: ReturnType<typeof standardPivots>;
  fib: ReturnType<typeof fibPivots>;
  camarilla: ReturnType<typeof camarillaPivots>;
  woodie: ReturnType<typeof woodiePivots>;
  weekly: ReturnType<typeof standardPivots> | null;
  prevDay: { high: number; low: number } | null;
  prevWeek: { high: number; low: number } | null;
  prevMonth: { high: number; low: number } | null;
  items: LevelItem[];
};

export const PIVOT_BASIS: Record<ScalpTimeframe, Anchor> = {
  "1m": "day",
  "5m": "day",
  "15m": "day",
  "1h": "day",
  "4h": "week",
  "1d": "week",
  "1w": "month",
};

export const BASIS_LABEL: Record<Anchor, string> = {
  day: "روزانه",
  week: "هفتگی",
  month: "ماهانه",
};

/** Levels are always built from daily candles: the last group is the running period, so use the one before. */
export function computeLevels(daily: Candle[], basis: Anchor): LevelSet | null {
  if (daily.length < 3) return null;
  const periods = basis === "day" ? daily : aggregate(daily, (t) => periodKey(t, basis));
  const prev = periods[periods.length - 2];
  if (!prev) return null;
  const weeks = aggregate(daily, (t) => periodKey(t, "week"));
  const months = aggregate(daily, (t) => periodKey(t, "month"));
  const pd = daily[daily.length - 2];
  const pw = weeks[weeks.length - 2];
  const pm = months[months.length - 2];

  const standard = standardPivots(prev);
  const fib = fibPivots(prev);
  const camarilla = camarillaPivots(prev);
  const woodie = woodiePivots(prev);
  const weekly = pw ? standardPivots(pw) : null;
  const b = BASIS_LABEL[basis];

  const items: LevelItem[] = [];
  for (const [k, v] of Object.entries(standard))
    items.push({ key: `std-${k}`, label: `پیوت ${b} ${k}`, group: "standard", price: v });
  for (const [k, v] of Object.entries(fib))
    if (k !== "P") items.push({ key: `fib-${k}`, label: `فیبوناچی ${k}`, group: "fib", price: v });
  for (const [k, v] of Object.entries(camarilla))
    items.push({ key: `cam-${k}`, label: `کاماریلا ${k}`, group: "camarilla", price: v });
  for (const [k, v] of Object.entries(woodie))
    items.push({ key: `wd-${k}`, label: `وودی ${k}`, group: "woodie", price: v });
  if (weekly && basis !== "week") {
    items.push({ key: "wk-R1", label: "مقاومت هفتگی R1", group: "weekly", price: weekly.R1 });
    items.push({ key: "wk-S1", label: "حمایت هفتگی S1", group: "weekly", price: weekly.S1 });
  }
  if (pd) {
    items.push({ key: "pdh", label: "سقف روز قبل", group: "range", price: pd.high });
    items.push({ key: "pdl", label: "کف روز قبل", group: "range", price: pd.low });
  }
  if (pw) {
    items.push({ key: "pwh", label: "سقف هفته قبل", group: "range", price: pw.high });
    items.push({ key: "pwl", label: "کف هفته قبل", group: "range", price: pw.low });
  }
  if (pm) {
    items.push({ key: "pmh", label: "سقف ماه قبل", group: "range", price: pm.high });
    items.push({ key: "pml", label: "کف ماه قبل", group: "range", price: pm.low });
  }

  return {
    basis,
    standard,
    fib,
    camarilla,
    woodie,
    weekly,
    prevDay: pd ? { high: pd.high, low: pd.low } : null,
    prevWeek: pw ? { high: pw.high, low: pw.low } : null,
    prevMonth: pm ? { high: pm.high, low: pm.low } : null,
    items,
  };
}
