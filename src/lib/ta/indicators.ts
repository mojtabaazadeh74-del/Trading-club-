// Pure indicator math. Arrays are aligned with the input; missing values are NaN.
import type { Candle } from "./types";

export const NA = Number.NaN;
export const isNum = (x: number | undefined | null): x is number =>
  typeof x === "number" && Number.isFinite(x);
export const last = (a: number[], back = 0) => a[a.length - 1 - back];
const filled = (n: number) => new Array<number>(n).fill(NA);

export function sma(src: number[], p: number): number[] {
  const out = filled(src.length);
  for (let i = p - 1; i < src.length; i++) {
    let s = 0;
    let ok = true;
    for (let j = i - p + 1; j <= i; j++) {
      const x = src[j];
      if (!isNum(x)) {
        ok = false;
        break;
      }
      s += x;
    }
    if (ok) out[i] = s / p;
  }
  return out;
}

function smoothed(src: number[], p: number, alpha: number): number[] {
  const out = filled(src.length);
  let prev = NA;
  let count = 0;
  let sum = 0;
  for (let i = 0; i < src.length; i++) {
    const x = src[i];
    if (!isNum(prev)) {
      if (!isNum(x)) {
        count = 0;
        sum = 0;
        continue;
      }
      count++;
      sum += x;
      if (count === p) {
        prev = sum / p;
        out[i] = prev;
      }
      continue;
    }
    if (isNum(x)) prev = x * alpha + prev * (1 - alpha);
    out[i] = prev;
  }
  return out;
}

export const ema = (src: number[], p: number) => smoothed(src, p, 2 / (p + 1));
/** Wilder's smoothing */
export const rma = (src: number[], p: number) => smoothed(src, p, 1 / p);

export function stdev(src: number[], p: number): number[] {
  const m = sma(src, p);
  const out = filled(src.length);
  for (let i = p - 1; i < src.length; i++) {
    if (!isNum(m[i])) continue;
    let s = 0;
    for (let j = i - p + 1; j <= i; j++) s += (src[j] - m[i]) ** 2;
    out[i] = Math.sqrt(s / p);
  }
  return out;
}

export function highest(src: number[], p: number): number[] {
  const out = filled(src.length);
  for (let i = p - 1; i < src.length; i++) {
    let h = -Infinity;
    for (let j = i - p + 1; j <= i; j++) if (isNum(src[j]) && src[j] > h) h = src[j];
    out[i] = h === -Infinity ? NA : h;
  }
  return out;
}

export function lowest(src: number[], p: number): number[] {
  const out = filled(src.length);
  for (let i = p - 1; i < src.length; i++) {
    let l = Infinity;
    for (let j = i - p + 1; j <= i; j++) if (isNum(src[j]) && src[j] < l) l = src[j];
    out[i] = l === Infinity ? NA : l;
  }
  return out;
}

export function vwma(close: number[], vol: number[], p: number): number[] {
  const out = filled(close.length);
  for (let i = p - 1; i < close.length; i++) {
    let pv = 0;
    let v = 0;
    for (let j = i - p + 1; j <= i; j++) {
      pv += close[j] * vol[j];
      v += vol[j];
    }
    out[i] = v > 0 ? pv / v : NA;
  }
  return out;
}

export function rsi(close: number[], p = 14): number[] {
  const n = close.length;
  const g = filled(n);
  const l = filled(n);
  for (let i = 1; i < n; i++) {
    const d = close[i] - close[i - 1];
    g[i] = Math.max(d, 0);
    l[i] = Math.max(-d, 0);
  }
  const ag = rma(g, p);
  const al = rma(l, p);
  return ag.map((x, i) => {
    if (!isNum(x) || !isNum(al[i])) return NA;
    if (al[i] === 0) return 100;
    return 100 - 100 / (1 + x / al[i]);
  });
}

export function stochRsi(close: number[], rsiP = 14, stochP = 14, kP = 3, dP = 3) {
  const r = rsi(close, rsiP);
  const hh = highest(r, stochP);
  const ll = lowest(r, stochP);
  const st = r.map((x, i) => {
    if (!isNum(x) || !isNum(hh[i]) || !isNum(ll[i])) return NA;
    const rng = hh[i] - ll[i];
    return rng === 0 ? 50 : ((x - ll[i]) / rng) * 100;
  });
  const k = sma(st, kP);
  const d = sma(k, dP);
  return { k, d };
}

export function macd(close: number[], fast = 12, slow = 26, sig = 9) {
  const f = ema(close, fast);
  const s = ema(close, slow);
  const line = f.map((x, i) => (isNum(x) && isNum(s[i]) ? x - s[i] : NA));
  const signal = ema(line, sig);
  const hist = line.map((x, i) => (isNum(x) && isNum(signal[i]) ? x - signal[i] : NA));
  return { line, signal, hist };
}

export function cci(c: Candle[], p = 20): number[] {
  const tp = c.map((x) => (x.high + x.low + x.close) / 3);
  const m = sma(tp, p);
  const out = filled(c.length);
  for (let i = p - 1; i < c.length; i++) {
    if (!isNum(m[i])) continue;
    let md = 0;
    for (let j = i - p + 1; j <= i; j++) md += Math.abs(tp[j] - m[i]);
    md /= p;
    out[i] = md === 0 ? 0 : (tp[i] - m[i]) / (0.015 * md);
  }
  return out;
}

export function williamsR(c: Candle[], p = 14): number[] {
  const hh = highest(
    c.map((x) => x.high),
    p,
  );
  const ll = lowest(
    c.map((x) => x.low),
    p,
  );
  return c.map((x, i) => {
    if (!isNum(hh[i]) || !isNum(ll[i])) return NA;
    const r = hh[i] - ll[i];
    return r === 0 ? -50 : ((hh[i] - x.close) / r) * -100;
  });
}

export function roc(close: number[], p = 12): number[] {
  return close.map((x, i) => (i >= p && close[i - p] !== 0 ? ((x - close[i - p]) / close[i - p]) * 100 : NA));
}

export function trueRange(c: Candle[]): number[] {
  return c.map((x, i) => {
    if (i === 0) return x.high - x.low;
    const pc = c[i - 1].close;
    return Math.max(x.high - x.low, Math.abs(x.high - pc), Math.abs(x.low - pc));
  });
}

export const atr = (c: Candle[], p = 14) => rma(trueRange(c), p);

export function adx(c: Candle[], p = 14) {
  const n = c.length;
  const pdm = filled(n);
  const mdm = filled(n);
  const tr = filled(n);
  for (let i = 1; i < n; i++) {
    const up = c[i].high - c[i - 1].high;
    const dn = c[i - 1].low - c[i].low;
    pdm[i] = up > dn && up > 0 ? up : 0;
    mdm[i] = dn > up && dn > 0 ? dn : 0;
    const pc = c[i - 1].close;
    tr[i] = Math.max(c[i].high - c[i].low, Math.abs(c[i].high - pc), Math.abs(c[i].low - pc));
  }
  const trS = rma(tr, p);
  const pS = rma(pdm, p);
  const mS = rma(mdm, p);
  const pdi = pS.map((x, i) => (isNum(x) && trS[i] > 0 ? (100 * x) / trS[i] : NA));
  const mdi = mS.map((x, i) => (isNum(x) && trS[i] > 0 ? (100 * x) / trS[i] : NA));
  const dx = pdi.map((x, i) => {
    if (!isNum(x) || !isNum(mdi[i])) return NA;
    const s = x + mdi[i];
    return s === 0 ? 0 : (100 * Math.abs(x - mdi[i])) / s;
  });
  return { adx: rma(dx, p), pdi, mdi };
}

export function bollinger(close: number[], p = 20, mult = 2) {
  const mid = sma(close, p);
  const sd = stdev(close, p);
  return {
    mid,
    upper: mid.map((m, i) => m + mult * sd[i]),
    lower: mid.map((m, i) => m - mult * sd[i]),
  };
}

export function keltner(c: Candle[], p = 20, mult = 1.5, atrP = 10) {
  const mid = ema(
    c.map((x) => x.close),
    p,
  );
  const a = atr(c, atrP);
  return {
    mid,
    upper: mid.map((m, i) => m + mult * a[i]),
    lower: mid.map((m, i) => m - mult * a[i]),
  };
}

export function supertrend(c: Candle[], p = 10, mult = 3) {
  const a = atr(c, p);
  const n = c.length;
  const line = filled(n);
  const dir = filled(n);
  let fu = NA;
  let fl = NA;
  let d = 1;
  for (let i = 0; i < n; i++) {
    if (!isNum(a[i])) continue;
    const hl2 = (c[i].high + c[i].low) / 2;
    const ub = hl2 + mult * a[i];
    const lb = hl2 - mult * a[i];
    const pc = i > 0 ? c[i - 1].close : c[i].close;
    const nfu = !isNum(fu) || ub < fu || pc > fu ? ub : fu;
    const nfl = !isNum(fl) || lb > fl || pc < fl ? lb : fl;
    if (isNum(fu)) {
      if (d === -1 && c[i].close > nfu) d = 1;
      else if (d === 1 && c[i].close < nfl) d = -1;
    }
    fu = nfu;
    fl = nfl;
    dir[i] = d;
    line[i] = d === 1 ? fl : fu;
  }
  return { line, dir };
}

export function psar(c: Candle[], start = 0.02, inc = 0.02, max = 0.2) {
  const n = c.length;
  const out = filled(n);
  const dir = filled(n);
  if (n < 3) return { sar: out, dir };
  let up = c[1].close >= c[0].close;
  let sar = up ? c[0].low : c[0].high;
  let ep = up ? c[1].high : c[1].low;
  let af = start;
  for (let i = 2; i < n; i++) {
    sar = sar + af * (ep - sar);
    if (up) {
      sar = Math.min(sar, c[i - 1].low, c[i - 2].low);
      if (c[i].low < sar) {
        up = false;
        sar = ep;
        ep = c[i].low;
        af = start;
      } else if (c[i].high > ep) {
        ep = c[i].high;
        af = Math.min(af + inc, max);
      }
    } else {
      sar = Math.max(sar, c[i - 1].high, c[i - 2].high);
      if (c[i].high > sar) {
        up = true;
        sar = ep;
        ep = c[i].high;
        af = start;
      } else if (c[i].low < ep) {
        ep = c[i].low;
        af = Math.min(af + inc, max);
      }
    }
    out[i] = sar;
    dir[i] = up ? 1 : -1;
  }
  return { sar: out, dir };
}

export function ichimoku(c: Candle[], conv = 9, base = 26, spanB = 52, disp = 26) {
  const h = c.map((x) => x.high);
  const l = c.map((x) => x.low);
  const mid = (p: number) => {
    const hh = highest(h, p);
    const ll = lowest(l, p);
    return hh.map((x, i) => (x + ll[i]) / 2);
  };
  const tenkan = mid(conv);
  const kijun = mid(base);
  const rawA = tenkan.map((x, i) => (x + kijun[i]) / 2);
  const rawB = mid(spanB);
  const shift = disp - 1;
  const cloudA = c.map((_, i) => (i - shift >= 0 ? rawA[i - shift] : NA));
  const cloudB = c.map((_, i) => (i - shift >= 0 ? rawB[i - shift] : NA));
  return { tenkan, kijun, cloudA, cloudB };
}

export function obv(c: Candle[]): number[] {
  const out = filled(c.length);
  let v = 0;
  for (let i = 0; i < c.length; i++) {
    if (i > 0) {
      if (c[i].close > c[i - 1].close) v += c[i].volume;
      else if (c[i].close < c[i - 1].close) v -= c[i].volume;
    }
    out[i] = v;
  }
  return out;
}

export type Anchor = "day" | "week" | "month";

export function periodKey(time: number, anchor: Anchor): number {
  const day = Math.floor(time / 86400);
  if (anchor === "day") return day;
  // 1970-01-01 is a Thursday; +3 makes weeks start on Monday
  if (anchor === "week") return Math.floor((day + 3) / 7);
  const d = new Date(time * 1000);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
}

export function vwap(c: Candle[], anchor: Anchor): number[] {
  const out = filled(c.length);
  let key = NA;
  let pv = 0;
  let vol = 0;
  for (let i = 0; i < c.length; i++) {
    const k = periodKey(c[i].time, anchor);
    if (k !== key) {
      key = k;
      pv = 0;
      vol = 0;
    }
    const tp = (c[i].high + c[i].low + c[i].close) / 3;
    pv += tp * c[i].volume;
    vol += c[i].volume;
    out[i] = vol > 0 ? pv / vol : NA;
  }
  return out;
}

export function mfi(c: Candle[], p = 14): number[] {
  const tp = c.map((x) => (x.high + x.low + x.close) / 3);
  const out = filled(c.length);
  for (let i = p; i < c.length; i++) {
    let pos = 0;
    let neg = 0;
    for (let j = i - p + 1; j <= i; j++) {
      const flow = tp[j] * c[j].volume;
      if (tp[j] > tp[j - 1]) pos += flow;
      else if (tp[j] < tp[j - 1]) neg += flow;
    }
    out[i] = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
  }
  return out;
}

export function cmf(c: Candle[], p = 20): number[] {
  const mfv = c.map((x) => {
    const r = x.high - x.low;
    const m = r === 0 ? 0 : (x.close - x.low - (x.high - x.close)) / r;
    return m * x.volume;
  });
  const out = filled(c.length);
  for (let i = p - 1; i < c.length; i++) {
    let s = 0;
    let v = 0;
    for (let j = i - p + 1; j <= i; j++) {
      s += mfv[j];
      v += c[j].volume;
    }
    out[i] = v === 0 ? 0 : s / v;
  }
  return out;
}

/** Per-bar volume delta (taker buy − taker sell), NaN when unknown */
export function volumeDelta(c: Candle[]): number[] {
  return c.map((x) => (isNum(x.buyVolume) ? 2 * x.buyVolume - x.volume : NA));
}

export function aggregate(c: Candle[], keyFn: (t: number) => number): Candle[] {
  const out: Candle[] = [];
  let key = NA;
  for (const x of c) {
    const k = keyFn(x.time);
    const cur = out[out.length - 1];
    if (k !== key || !cur) {
      key = k;
      out.push({ ...x });
    } else {
      cur.high = Math.max(cur.high, x.high);
      cur.low = Math.min(cur.low, x.low);
      cur.close = x.close;
      cur.volume += x.volume;
      if (isNum(cur.buyVolume) && isNum(x.buyVolume)) cur.buyVolume += x.buyVolume;
    }
  }
  return out;
}

// ---------- Pivot points ----------

export type HLC = { high: number; low: number; close: number };

export function standardPivots({ high: H, low: L, close: C }: HLC) {
  const P = (H + L + C) / 3;
  return {
    P,
    R1: 2 * P - L,
    S1: 2 * P - H,
    R2: P + (H - L),
    S2: P - (H - L),
    R3: H + 2 * (P - L),
    S3: L - 2 * (H - P),
  };
}

export function fibPivots({ high: H, low: L, close: C }: HLC) {
  const P = (H + L + C) / 3;
  const R = H - L;
  return {
    P,
    R1: P + 0.382 * R,
    R2: P + 0.618 * R,
    R3: P + R,
    S1: P - 0.382 * R,
    S2: P - 0.618 * R,
    S3: P - R,
  };
}

export function camarillaPivots({ high: H, low: L, close: C }: HLC) {
  const R = H - L;
  return {
    H4: C + (R * 1.1) / 2,
    H3: C + (R * 1.1) / 4,
    H2: C + (R * 1.1) / 6,
    H1: C + (R * 1.1) / 12,
    L1: C - (R * 1.1) / 12,
    L2: C - (R * 1.1) / 6,
    L3: C - (R * 1.1) / 4,
    L4: C - (R * 1.1) / 2,
  };
}

export function woodiePivots({ high: H, low: L, close: C }: HLC) {
  const P = (H + L + 2 * C) / 4;
  return { P, R1: 2 * P - L, S1: 2 * P - H, R2: P + (H - L), S2: P - (H - L) };
}
