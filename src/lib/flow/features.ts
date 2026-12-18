// Per-bar features and component scores (0-100) for one market. Pure and browser-safe.
import * as I from "@/lib/ta/indicators";
import type { Candle } from "@/lib/ta/types";
import type { FlowSeries } from "./types";

const { isNum } = I;
export const clamp = (x: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, x));
const sgn = (x: number) => (x > 0 ? 1 : x < 0 ? -1 : 0);

export function toCandles(s: FlowSeries): Candle[] {
  return s.t.map((t, i) => ({
    time: t,
    open: s.o[i],
    high: s.h[i],
    low: s.l[i],
    close: s.c[i],
    volume: s.v[i],
    ...(s.bv ? { buyVolume: s.bv[i] } : {}),
  }));
}

export type Feat = {
  id: string;
  n: number;
  hasVolume: boolean;
  t: number[];
  o: number[];
  h: number[];
  l: number[];
  c: number[];
  ema20: number[];
  ema50: number[];
  ema100: number[];
  atr: number[];
  rsi: number[];
  adx: number[];
  pdi: number[];
  mdi: number[];
  /** Highest high / lowest low of the 20 bars BEFORE bar i. */
  hiPrev: number[];
  loPrev: number[];
  /** 20-bar range measured in ATRs (small = compression). */
  rangeAtr: number[];
  relVol: number[] | null;
  /** Index of the most recent upside / downside breakout within the last 5 bars, else -1. */
  breakUp: number[];
  breakDn: number[];
  bearDiv: boolean[];
  bullDiv: boolean[];
  flowDivBear: boolean[];
  M: number[];
  V: number[] | null;
  F: number[] | null;
  T: number[];
};

/** First bar index with all long lookbacks warmed up. */
export const WARMUP = 105;

export function features(s: FlowSeries): Feat {
  const k = toCandles(s);
  const n = k.length;
  const { c, h, l, t } = s;
  const ema20 = I.ema(c, 20);
  const ema50 = I.ema(c, 50);
  const ema100 = I.ema(c, 100);
  const atr = I.atr(k, 14);
  const rsi = I.rsi(c, 14);
  const dmi = I.adx(k, 14);
  const hi = I.highest(h, 20);
  const lo = I.lowest(l, 20);
  const hiPrev = hi.map((_, i) => (i > 0 ? hi[i - 1] : NaN));
  const loPrev = lo.map((_, i) => (i > 0 ? lo[i - 1] : NaN));
  const rangeAtr = hi.map((x, i) => (isNum(x) && isNum(lo[i]) && atr[i] > 0 ? (x - lo[i]) / atr[i] : NaN));
  const hasVolume = s.hasVolume;
  const v = s.v;

  const breakUp: number[] = new Array(n).fill(-1);
  const breakDn: number[] = new Array(n).fill(-1);
  let lastUp = -99;
  let lastDn = -99;
  for (let i = 1; i < n; i++) {
    if (isNum(hiPrev[i]) && c[i] > hiPrev[i] && !(c[i - 1] > hiPrev[i - 1])) lastUp = i;
    if (isNum(loPrev[i]) && c[i] < loPrev[i] && !(c[i - 1] < loPrev[i - 1])) lastDn = i;
    breakUp[i] = i - lastUp <= 4 ? lastUp : -1;
    breakDn[i] = i - lastDn <= 4 ? lastDn : -1;
  }

  const obv = hasVolume ? I.obv(k) : null;
  const cmf = hasVolume ? I.cmf(k, 20) : null;
  const relVol = hasVolume ? new Array<number>(n).fill(NaN) : null;
  const M = new Array<number>(n).fill(NaN);
  const V = hasVolume ? new Array<number>(n).fill(NaN) : null;
  const F = hasVolume ? new Array<number>(n).fill(NaN) : null;
  const T = new Array<number>(n).fill(NaN);
  const bearDiv = new Array<boolean>(n).fill(false);
  const bullDiv = new Array<boolean>(n).fill(false);
  const flowDivBear = new Array<boolean>(n).fill(false);
  const hiC30 = I.highest(c, 30);
  const loC30 = I.lowest(c, 30);

  for (let i = 60; i < n; i++) {
    const a = atr[i];
    if (!(a > 0)) continue;
    const z10 = (c[i] - c[i - 10]) / (a * Math.sqrt(10));
    const z30 = (c[i] - c[i - 30]) / (a * Math.sqrt(30));
    if (isNum(rsi[i])) M[i] = clamp(50 + 9 * z10 + 7 * z30 + 0.45 * (rsi[i] - 50));
    if (isNum(ema50[i]) && isNum(ema100[i])) {
      const dir = isNum(dmi.adx[i]) && dmi.adx[i] > 20 ? 8 * sgn(dmi.pdi[i] - dmi.mdi[i]) : 0;
      T[i] = clamp(50 + 12 * sgn(c[i] - ema20[i]) + 12 * sgn(c[i] - ema50[i]) + 10 * sgn(ema20[i] - ema50[i]) + 8 * sgn(ema50[i] - ema100[i]) + dir);
    }
    // divergences: price at a 30-bar extreme while the oscillator is not
    let rsiMax = -Infinity;
    let rsiMin = Infinity;
    for (let j = i - 30; j <= i - 5; j++) {
      if (isNum(rsi[j])) {
        rsiMax = Math.max(rsiMax, rsi[j]);
        rsiMin = Math.min(rsiMin, rsi[j]);
      }
    }
    const atHigh = c[i] >= hiC30[i] * 0.995;
    const atLow = c[i] <= loC30[i] * 1.005;
    bearDiv[i] = atHigh && isNum(rsi[i]) && rsi[i] < rsiMax - 3;
    bullDiv[i] = atLow && isNum(rsi[i]) && rsi[i] > rsiMin + 3;

    if (hasVolume && obv && cmf && relVol && V && F) {
      let up = 0;
      let dn = 0;
      let sumV = 0;
      let delta = 0;
      for (let j = i - 19; j <= i; j++) {
        if (c[j] > c[j - 1]) up += v[j];
        else if (c[j] < c[j - 1]) dn += v[j];
        sumV += v[j];
        if (s.bv) delta += 2 * s.bv[j] - v[j];
      }
      let v5 = 0;
      let v45 = 0;
      for (let j = i - 4; j <= i; j++) v5 += v[j];
      for (let j = i - 49; j <= i - 5; j++) v45 += v[j];
      relVol[i] = v45 > 0 ? v5 / 5 / (v45 / 45) : NaN;
      const udr = up + dn > 0 ? up / (up + dn) : 0.5;
      const rv = isNum(relVol[i]) ? relVol[i] : 1;
      V[i] = clamp(50 + 70 * (udr - 0.5) + 12 * Math.tanh(rv - 1) * sgn(c[i] - c[i - 5]));
      const obvSlope = sumV > 0 ? (obv[i] - obv[i - 20]) / sumV : 0;
      const dRatio = s.bv && sumV > 0 ? delta / sumV : 0;
      F[i] = clamp(50 + 80 * (isNum(cmf[i]) ? cmf[i] : 0) + 45 * obvSlope + 120 * dRatio, 3, 97);
      let obvMax = -Infinity;
      for (let j = i - 30; j <= i - 5; j++) obvMax = Math.max(obvMax, obv[j]);
      flowDivBear[i] = atHigh && obv[i] < obvMax;
    }
  }

  return {
    id: s.id,
    n,
    hasVolume,
    t,
    o: s.o,
    h,
    l,
    c,
    ema20,
    ema50,
    ema100,
    atr,
    rsi,
    adx: dmi.adx,
    pdi: dmi.pdi,
    mdi: dmi.mdi,
    hiPrev,
    loPrev,
    rangeAtr,
    relVol,
    breakUp,
    breakDn,
    bearDiv,
    bullDiv,
    flowDivBear,
    M,
    V,
    F,
    T,
  };
}

/** Last index j with t[j] <= time, or -1. */
export function asOf(t: number[], time: number): number {
  let lo = 0;
  let hi = t.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= time) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}
