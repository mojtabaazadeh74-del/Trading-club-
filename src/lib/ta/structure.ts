// Price action & market structure: swings, BOS/CHoCH, order blocks, FVG, sweeps, divergences, candles.
import type { Candle } from "./types";
import { isNum } from "./indicators";

export type Swing = { i: number; price: number };

export function swings(c: Candle[], left = 3, right = 3) {
  const highs: Swing[] = [];
  const lows: Swing[] = [];
  for (let i = left; i < c.length - right; i++) {
    let isH = true;
    let isL = true;
    for (let j = i - left; j <= i + right; j++) {
      if (j === i) continue;
      if (j < i ? c[j].high >= c[i].high : c[j].high > c[i].high) isH = false;
      if (j < i ? c[j].low <= c[i].low : c[j].low < c[i].low) isL = false;
    }
    if (isH) highs.push({ i, price: c[i].high });
    if (isL) lows.push({ i, price: c[i].low });
  }
  return { highs, lows };
}

export type StructureEvent = {
  type: "BOS" | "CHoCH";
  dir: 1 | -1;
  i: number;
  time: number;
  level: number;
};

export type Zone = { dir: 1 | -1; top: number; bottom: number; i: number; time: number };

export function marketStructure(c: Candle[], right = 3) {
  const { highs, lows } = swings(c, 3, right);
  const events: StructureEvent[] = [];
  const obs: (Zone & { mitigated: boolean })[] = [];
  let trend: 0 | 1 | -1 = 0;
  let lastH: Swing | null = null;
  let lastL: Swing | null = null;
  let brokeH = false;
  let brokeL = false;
  let hi = 0;
  let li = 0;

  for (let i = 0; i < c.length; i++) {
    while (hi < highs.length && highs[hi].i + right <= i) {
      lastH = highs[hi++];
      brokeH = false;
    }
    while (li < lows.length && lows[li].i + right <= i) {
      lastL = lows[li++];
      brokeL = false;
    }
    // mitigation of existing order blocks
    for (const ob of obs) {
      if (ob.mitigated || i <= ob.i) continue;
      if (ob.dir === 1 && c[i].close < ob.bottom) ob.mitigated = true;
      if (ob.dir === -1 && c[i].close > ob.top) ob.mitigated = true;
    }
    if (lastH && !brokeH && c[i].close > lastH.price) {
      events.push({ type: trend === -1 ? "CHoCH" : "BOS", dir: 1, i, time: c[i].time, level: lastH.price });
      trend = 1;
      brokeH = true;
      for (let j = i - 1; j >= Math.max(0, i - 15); j--) {
        if (c[j].close < c[j].open) {
          obs.push({ dir: 1, top: c[j].high, bottom: c[j].low, i: j, time: c[j].time, mitigated: false });
          break;
        }
      }
    }
    if (lastL && !brokeL && c[i].close < lastL.price) {
      events.push({ type: trend === 1 ? "CHoCH" : "BOS", dir: -1, i, time: c[i].time, level: lastL.price });
      trend = -1;
      brokeL = true;
      for (let j = i - 1; j >= Math.max(0, i - 15); j--) {
        if (c[j].close > c[j].open) {
          obs.push({ dir: -1, top: c[j].high, bottom: c[j].low, i: j, time: c[j].time, mitigated: false });
          break;
        }
      }
    }
  }

  const activeOB = (dir: 1 | -1) => {
    const found = [...obs].reverse().find((o) => o.dir === dir && !o.mitigated);
    return found ? { dir: found.dir, top: found.top, bottom: found.bottom, i: found.i, time: found.time } : null;
  };

  return {
    trend,
    events,
    highs,
    lows,
    bullOB: activeOB(1),
    bearOB: activeOB(-1),
    lastSwingHigh: highs[highs.length - 1] ?? null,
    lastSwingLow: lows[lows.length - 1] ?? null,
  };
}

export function fairValueGaps(c: Candle[], lookback = 120, minSize = 0) {
  const gaps: (Zone & { filled: boolean })[] = [];
  const start = Math.max(2, c.length - lookback);
  for (let i = start; i < c.length; i++) {
    if (c[i].low > c[i - 2].high && c[i].low - c[i - 2].high > minSize) {
      gaps.push({ dir: 1, top: c[i].low, bottom: c[i - 2].high, i: i - 1, time: c[i - 1].time, filled: false });
    }
    if (c[i].high < c[i - 2].low && c[i - 2].low - c[i].high > minSize) {
      gaps.push({ dir: -1, top: c[i - 2].low, bottom: c[i].high, i: i - 1, time: c[i - 1].time, filled: false });
    }
  }
  for (const g of gaps) {
    for (let j = g.i + 2; j < c.length; j++) {
      if (g.dir === 1 && c[j].low <= g.bottom) g.filled = true;
      if (g.dir === -1 && c[j].high >= g.top) g.filled = true;
      if (g.filled) break;
    }
  }
  return gaps.filter((g) => !g.filled).map(({ filled: _f, ...z }) => z);
}

export type Sweep = { dir: 1 | -1; i: number; time: number; level: number };

/** A wick through the latest swing that closes back inside = liquidity grab. */
export function liquiditySweeps(c: Candle[], highs: Swing[], lows: Swing[], lookback = 5): Sweep[] {
  const out: Sweep[] = [];
  for (let i = Math.max(0, c.length - lookback); i < c.length; i++) {
    const sh = [...highs].reverse().find((s) => s.i < i - 3);
    const sl = [...lows].reverse().find((s) => s.i < i - 3);
    if (sh && c[i].high > sh.price && c[i].close < sh.price) out.push({ dir: -1, i, time: c[i].time, level: sh.price });
    if (sl && c[i].low < sl.price && c[i].close > sl.price) out.push({ dir: 1, i, time: c[i].time, level: sl.price });
  }
  return out;
}

export type Divergence = { kind: "regular" | "hidden"; dir: 1 | -1; osc: string; i: number };

export function divergences(
  c: Candle[],
  osc: number[],
  oscName: string,
  highs: Swing[],
  lows: Swing[],
  recent = 20,
): Divergence[] {
  const out: Divergence[] = [];
  const n = c.length;
  const pair = (s: Swing[]) => (s.length >= 2 ? [s[s.length - 2], s[s.length - 1]] : null);
  const L = pair(lows);
  if (L && L[1].i >= n - recent && isNum(osc[L[0].i]) && isNum(osc[L[1].i])) {
    const [a, b] = L;
    if (b.price < a.price && osc[b.i] > osc[a.i]) out.push({ kind: "regular", dir: 1, osc: oscName, i: b.i });
    if (b.price > a.price && osc[b.i] < osc[a.i]) out.push({ kind: "hidden", dir: 1, osc: oscName, i: b.i });
  }
  const H = pair(highs);
  if (H && H[1].i >= n - recent && isNum(osc[H[0].i]) && isNum(osc[H[1].i])) {
    const [a, b] = H;
    if (b.price > a.price && osc[b.i] < osc[a.i]) out.push({ kind: "regular", dir: -1, osc: oscName, i: b.i });
    if (b.price < a.price && osc[b.i] > osc[a.i]) out.push({ kind: "hidden", dir: -1, osc: oscName, i: b.i });
  }
  return out;
}

export type CandlePattern = { name: string; dir: 1 | -1 | 0 };

/** Patterns on the last closed bar (index n-2; n-1 is still forming). */
export function candlePattern(c: Candle[]): CandlePattern | null {
  const k = c.length - 2;
  if (k < 2) return null;
  const cur = c[k];
  const prev = c[k - 1];
  const p2 = c[k - 2];
  const range = cur.high - cur.low;
  if (range <= 0) return null;
  const body = Math.abs(cur.close - cur.open);
  const upper = cur.high - Math.max(cur.open, cur.close);
  const lower = Math.min(cur.open, cur.close) - cur.low;
  const bull = cur.close > cur.open;
  const prevBull = prev.close > prev.open;
  const downMove = prev.close < p2.close;
  const upMove = prev.close > p2.close;

  if (bull && !prevBull && cur.close >= prev.open && cur.open <= prev.close && body > Math.abs(prev.close - prev.open))
    return { name: "انگالفینگ صعودی", dir: 1 };
  if (!bull && prevBull && cur.close <= prev.open && cur.open >= prev.close && body > Math.abs(prev.close - prev.open))
    return { name: "انگالفینگ نزولی", dir: -1 };
  if (lower >= 2 * body && upper <= 0.25 * range && body <= 0.35 * range && downMove)
    return { name: "چکش (پین‌بار صعودی)", dir: 1 };
  if (upper >= 2 * body && lower <= 0.25 * range && body <= 0.35 * range && upMove)
    return { name: "ستاره دنباله‌دار (پین‌بار نزولی)", dir: -1 };
  // morning / evening star
  const p2Body = Math.abs(p2.close - p2.open);
  const prevBody = Math.abs(prev.close - prev.open);
  if (p2.close < p2.open && prevBody < p2Body * 0.4 && bull && cur.close > (p2.open + p2.close) / 2)
    return { name: "ستاره صبحگاهی", dir: 1 };
  if (p2.close > p2.open && prevBody < p2Body * 0.4 && !bull && cur.close < (p2.open + p2.close) / 2)
    return { name: "ستاره عصرگاهی", dir: -1 };
  if (body <= 0.1 * range) return { name: "دوجی (تردید)", dir: 0 };
  return null;
}
