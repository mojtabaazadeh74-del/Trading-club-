// Relative Strength Engine: cross-sectional rank of each market's returns against all others,
// plus classic ratio pairs (BTC/GOLD, SILVER/GOLD, ...).
import type { ScalpTimeframe, Timeframe } from "@/lib/ta/types";
import { asOf, type Feat } from "./features";

export const BAR_SEC: Record<ScalpTimeframe, number> = {
  "1m": 60,
  "5m": 300,
  "15m": 900,
  "1h": 3600,
  "4h": 14400,
  "1d": 86400,
  "1w": 604800,
};
export const RS_WINDOWS = [5, 20, 60] as const;
const RS_WEIGHTS = [0.2, 0.4, 0.4];
const STALE_SEC = 4 * 86400;

/** Return over a time window, measured on the market's own bars. */
function windowReturns(f: Feat, sec: number): number[] {
  return f.t.map((t, i) => {
    const j = asOf(f.t, t - sec);
    return j >= 0 && j < i && f.c[j] > 0 ? f.c[i] / f.c[j] - 1 : NaN;
  });
}

/** R (0-100) per bar for every market: weighted percentile rank of 5/20/60-bar returns. */
export function relativeStrength(feats: Feat[], tf: Timeframe): Map<string, number[]> {
  const bs = BAR_SEC[tf];
  const rets = new Map(feats.map((f) => [f.id, RS_WINDOWS.map((w) => windowReturns(f, w * bs))]));
  const out = new Map<string, number[]>();
  for (const a of feats) {
    const ra = rets.get(a.id);
    if (!ra) continue;
    const R = new Array<number>(a.n).fill(NaN);
    for (let i = 60; i < a.n; i++) {
      const T = a.t[i];
      const below = [0, 0, 0];
      const count = [0, 0, 0];
      for (const b of feats) {
        if (b.id === a.id) continue;
        const j = asOf(b.t, T);
        if (j < 0 || T - b.t[j] > Math.max(STALE_SEC, 3 * bs)) continue;
        const rb = rets.get(b.id);
        if (!rb) continue;
        for (let w = 0; w < 3; w++) {
          const x = rb[w][j];
          const mine = ra[w][i];
          if (!Number.isFinite(x) || !Number.isFinite(mine)) continue;
          count[w]++;
          if (x < mine) below[w] += 1;
          else if (x === mine) below[w] += 0.5;
        }
      }
      let s = 0;
      let wsum = 0;
      for (let w = 0; w < 3; w++) {
        if (count[w] >= 4) {
          s += RS_WEIGHTS[w] * (below[w] / count[w]);
          wsum += RS_WEIGHTS[w];
        }
      }
      if (wsum > 0) R[i] = (100 * s) / wsum;
    }
    out.set(a.id, R);
  }
  return out;
}

export type PairDef = { a: string; b: string; label: string; up: string; down: string };

export const PAIRS: PairDef[] = [
  {
    a: "btc",
    b: "gold",
    label: "BTC / GOLD",
    up: "بیت‌کوین نسبت به طلا قوی‌تر می‌شود",
    down: "طلا نسبت به بیت‌کوین قوی‌تر است",
  },
  {
    a: "btc",
    b: "ndx",
    label: "BTC / NASDAQ",
    up: "کریپتو از سهام فناوری جلو افتاده",
    down: "نزدک از بیت‌کوین قوی‌تر است",
  },
  {
    a: "silver",
    b: "gold",
    label: "SILVER / GOLD",
    up: "تقویت نسبی نقره (اشتهای ریسک در فلزات)",
    down: "طلا از نقره قوی‌تر است (احتیاط)",
  },
  {
    a: "gold",
    b: "dxy",
    label: "GOLD / DXY",
    up: "طلا در برابر دلار قوی می‌شود",
    down: "دلار بر طلا غلبه دارد",
  },
  {
    a: "eth",
    b: "btc",
    label: "ETH / BTC",
    up: "اتریوم نسبت به بیت‌کوین قوی‌تر می‌شود",
    down: "بیت‌کوین نسبت به اتریوم قوی‌تر است",
  },
  {
    a: "ndx",
    b: "spx",
    label: "NASDAQ / S&P500",
    up: "رهبری سهام رشدی و ریسک‌پذیری",
    down: "سهام دفاعی‌تر جلو هستند",
  },
  {
    a: "copper",
    b: "gold",
    label: "COPPER / GOLD",
    up: "اقتصاد رشدی و ریسک‌پذیری",
    down: "حالت دفاعی و پناه‌گاهی",
  },
  {
    a: "oil",
    b: "gold",
    label: "OIL / GOLD",
    up: "تورم و تقاضای انرژی",
    down: "ضعف تقاضای انرژی نسبت به طلا",
  },
];

export type PairResult = PairDef & {
  ratio: number;
  changes: (number | null)[];
  trend: 1 | -1 | 0;
  text: string;
};

export function pairRatios(feats: Map<string, Feat>, tf: Timeframe): PairResult[] {
  const bs = BAR_SEC[tf];
  const out: PairResult[] = [];
  for (const p of PAIRS) {
    const A = feats.get(p.a);
    const B = feats.get(p.b);
    if (!A || !B || A.n < 30) continue;
    const ratioAt = (time: number) => {
      const i = asOf(A.t, time);
      const j = asOf(B.t, time);
      return i >= 0 && j >= 0 && B.c[j] > 0 ? A.c[i] / B.c[j] : NaN;
    };
    const now = A.t[A.n - 1];
    const ratio = ratioAt(now);
    const changes = RS_WINDOWS.map((w) => {
      const then = ratioAt(now - w * bs);
      return Number.isFinite(then) && then > 0 ? (ratio / then - 1) * 100 : null;
    });
    // ratio vs its own 20-bar mean
    let s = 0;
    let k = 0;
    for (let i = Math.max(0, A.n - 20); i < A.n; i++) {
      const r = ratioAt(A.t[i]);
      if (Number.isFinite(r)) {
        s += r;
        k++;
      }
    }
    const mean = k ? s / k : ratio;
    const c20 = changes[1] ?? 0;
    const trend: 1 | -1 | 0 = ratio > mean && c20 > 0 ? 1 : ratio < mean && c20 < 0 ? -1 : 0;
    out.push({
      ...p,
      ratio,
      changes,
      trend,
      text: trend === 1 ? p.up : trend === -1 ? p.down : "بدون برتری مشخص",
    });
  }
  return out;
}
