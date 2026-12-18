// Signal engine: every indicator feeds one weighted score instead of firing its own signal.
import type { Candle, ScalpTimeframe, Timeframe } from "./types";
import * as I from "./indicators";
import { isNum } from "./indicators";
import type { LevelItem, LevelSet } from "./levels";
import {
  candlePattern,
  divergences,
  fairValueGaps,
  liquiditySweeps,
  marketStructure,
  type CandlePattern,
  type Divergence,
  type StructureEvent,
  type Sweep,
  type Zone,
} from "./structure";

export type CatKey = "ma" | "momentum" | "pivots" | "trend" | "volume" | "pa";

export const BASE_WEIGHTS: Record<CatKey, number> = {
  ma: 20,
  momentum: 20,
  pivots: 15,
  trend: 15,
  volume: 15,
  pa: 15,
};

export const CAT_LABEL: Record<CatKey, string> = {
  ma: "میانگین‌های متحرک",
  momentum: "مومنتوم و RSI",
  pivots: "پیوت و کاماریلا",
  trend: "قدرت روند و نوسان",
  volume: "حجم و نقدینگی",
  pa: "پرایس اکشن",
};

export type Reason = { text: string; dir: 1 | -1 | 0; cat: CatKey; impact: number };
export type Category = {
  key: CatKey;
  label: string;
  weight: number;
  score: number;
  points: number;
  available: boolean;
};
export type RegimeType = "trend-up" | "trend-down" | "range" | "squeeze" | "transition";
export type Regime = {
  type: RegimeType;
  label: string;
  adx: number;
  atr: number;
  atrPct: number;
  squeeze: boolean;
  volatilityRising: boolean;
};
export type Direction = "buy" | "sell" | "neutral";
export type TradePlan = {
  side: "buy" | "sell";
  entry: number;
  pullbackEntry: number | null;
  stop: number;
  tp1: number;
  tp2: number;
  tp3: number;
  risk: number;
  notes: string[];
};

export type SnapshotKey =
  | "rsi"
  | "stochK"
  | "stochD"
  | "macd"
  | "macdSignal"
  | "macdHist"
  | "cci"
  | "willr"
  | "roc"
  | "adx"
  | "pdi"
  | "mdi"
  | "atr"
  | "bbUpper"
  | "bbMid"
  | "bbLower"
  | "kcUpper"
  | "kcLower"
  | "supertrend"
  | "supertrendDir"
  | "psar"
  | "psarDir"
  | "tenkan"
  | "kijun"
  | "cloudA"
  | "cloudB"
  | "obv"
  | "obvEma"
  | "vwap"
  | "mfi"
  | "cmf"
  | "volume"
  | "volumeAvg"
  | "cvd20";
export type Snapshot = Record<SnapshotKey, number | null>;

export type Analysis<T extends ScalpTimeframe = Timeframe> = {
  tf: T;
  time: number;
  price: number;
  bias: number;
  strength: number;
  direction: Direction;
  label: string;
  trendState: "up" | "down" | "flat";
  regime: Regime;
  categories: Category[];
  reasons: Reason[];
  plan: TradePlan | null;
  snapshot: Snapshot;
  mas: { key: string; label: string; value: number | null; distPct: number | null }[];
  structure: {
    trend: 0 | 1 | -1;
    events: StructureEvent[];
    bullOB: Zone | null;
    bearOB: Zone | null;
    fvgs: Zone[];
    sweeps: Sweep[];
    divergences: Divergence[];
    pattern: CandlePattern | null;
    lastSwingHigh: number | null;
    lastSwingLow: number | null;
  };
  levels: LevelSet | null;
  nearestSupport: LevelItem | null;
  nearestResistance: LevelItem | null;
  hasVolume: boolean;
};

const clamp = (x: number, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x));
const num = (x: number) => (isNum(x) ? x : null);
const fmt = (x: number, d = 1) => x.toFixed(d);

/** +1 if a crossed above b within the last `lookback` bars, −1 if below, else 0. */
export function crossed(a: number[], b: number[] | number, lookback: number): 1 | -1 | 0 {
  const n = a.length;
  const bv = (j: number) => (typeof b === "number" ? b : b[j]);
  for (let j = n - 1; j > Math.max(0, n - 1 - lookback); j--) {
    const d0 = a[j] - bv(j);
    const d1 = a[j - 1] - bv(j - 1);
    if (!isNum(d0) || !isNum(d1)) continue;
    if (d1 <= 0 && d0 > 0) return 1;
    if (d1 >= 0 && d0 < 0) return -1;
  }
  return 0;
}

export function strengthLabel(strength: number): string {
  if (strength >= 80) return "بسیار قوی";
  if (strength >= 65) return "نسبتاً قوی";
  if (strength >= 50) return "تمایل بازار";
  if (strength >= 35) return "ضعیف";
  return "خنثی";
}

/** Range markets need a higher bar before a directional signal is issued. */
export function minStrengthFor(regime: RegimeType): number {
  return regime === "range" || regime === "squeeze" ? 50 : 35;
}

export function decideDirection(bias: number, regime: RegimeType): Direction {
  if (Math.abs(bias) < minStrengthFor(regime)) return "neutral";
  return bias > 0 ? "buy" : "sell";
}

export function regimeWeights(regime: RegimeType, hasVolume: boolean): Record<CatKey, number> {
  const w = { ...BASE_WEIGHTS };
  if (regime === "range" || regime === "squeeze") {
    w.ma *= 0.6;
    w.trend *= 0.6;
    w.pivots *= 1.6;
  }
  if (!hasVolume) w.volume = 0;
  const total = Object.values(w).reduce((s, x) => s + x, 0);
  for (const k of Object.keys(w) as CatKey[]) w[k] = (w[k] / total) * 100;
  return w;
}

export type AnalyzeOptions = { hasVolume: boolean; vwapAnchor: I.Anchor | null };

export function analyze<T extends ScalpTimeframe = Timeframe>(
  c: Candle[],
  tf: T,
  levels: LevelSet | null,
  opts: AnalyzeOptions,
): Analysis<T> {
  const n = c.length;
  const i = n - 1;
  const close = c.map((x) => x.close);
  const vol = c.map((x) => x.volume);
  const price = close[i];
  const A = I.atr(c, 14);
  const a = isNum(A[i]) ? A[i] : price * 0.005;

  const raw: Record<CatKey, { pts: number; text: string }[]> = {
    ma: [],
    momentum: [],
    pivots: [],
    trend: [],
    volume: [],
    pa: [],
  };
  const add = (cat: CatKey, pts: number, text: string) => raw[cat].push({ pts, text });

  // ---------- A) Moving averages ----------
  const E: Record<number, number[]> = {};
  for (const p of [9, 20, 50, 100, 200]) E[p] = I.ema(close, p);
  const S: Record<number, number[]> = {};
  for (const p of [20, 50, 100, 200]) S[p] = I.sma(close, p);
  const vw = opts.hasVolume ? I.vwma(close, vol, 20) : null;
  const e = (p: number) => E[p][i];

  if (isNum(e(200))) {
    if (price > e(200)) add("ma", 0.3, "قیمت بالای EMA 200 قرار دارد (روند اصلی صعودی)");
    else add("ma", -0.3, "قیمت زیر EMA 200 قرار دارد (روند اصلی نزولی)");
  }
  if (isNum(e(50)) && isNum(e(200))) {
    add(
      "ma",
      e(50) > e(200) ? 0.2 : -0.2,
      e(50) > e(200) ? "EMA 50 بالای EMA 200 است" : "EMA 50 زیر EMA 200 است",
    );
    const x = crossed(E[50], E[200], 10);
    if (x)
      add(
        "ma",
        x * 0.1,
        x > 0
          ? "کراس طلایی EMA 50 و EMA 200 به‌تازگی رخ داده"
          : "کراس مرگ EMA 50 و EMA 200 به‌تازگی رخ داده",
      );
  }
  if (isNum(e(20)) && isNum(e(50))) {
    const x = crossed(E[20], E[50], 5);
    if (x)
      add(
        "ma",
        x * 0.25,
        x > 0 ? "EMA 20 از EMA 50 عبور صعودی کرده است" : "EMA 20 از EMA 50 عبور نزولی کرده است",
      );
    else
      add(
        "ma",
        e(20) > e(50) ? 0.15 : -0.15,
        e(20) > e(50) ? "EMA 20 بالای EMA 50" : "EMA 20 زیر EMA 50",
      );
  }
  if (isNum(e(9)) && isNum(e(20)))
    add(
      "ma",
      e(9) > e(20) ? 0.1 : -0.1,
      e(9) > e(20)
        ? "مومنتوم کوتاه‌مدت مثبت (EMA 9 > EMA 20)"
        : "مومنتوم کوتاه‌مدت منفی (EMA 9 < EMA 20)",
    );
  if (isNum(S[50][i]) && isNum(S[200][i])) {
    if (price > S[50][i] && price > S[200][i]) add("ma", 0.1, "قیمت بالای SMA 50 و SMA 200");
    else if (price < S[50][i] && price < S[200][i]) add("ma", -0.1, "قیمت زیر SMA 50 و SMA 200");
  }
  if (vw && isNum(vw[i]))
    add(
      "ma",
      price > vw[i] ? 0.05 : -0.05,
      price > vw[i] ? "قیمت بالای VWMA 20" : "قیمت زیر VWMA 20",
    );
  if (isNum(e(200)) && isNum(e(50)) && isNum(e(20))) {
    const up = price > e(200) && e(50) > e(200);
    const down = price < e(200) && e(50) < e(200);
    for (const p of [20, 50]) {
      const m = e(p);
      const touched = [0, 1, 2].some((k) => {
        const bar = c[i - k];
        return up
          ? bar.low <= E[p][i - k] + 0.1 * a
          : down
            ? bar.high >= E[p][i - k] - 0.1 * a
            : false;
      });
      if (touched && up && price > m) {
        add("ma", 0.15, `قیمت به EMA ${p} برگشته و واکنش مثبت داده (پولبک در روند صعودی)`);
        break;
      }
      if (touched && down && price < m) {
        add("ma", -0.15, `قیمت به EMA ${p} برگشته و پس‌زده شده (پولبک در روند نزولی)`);
        break;
      }
    }
    const dist = (price - e(50)) / a;
    if (Math.abs(dist) > 4)
      add(
        "ma",
        -Math.sign(dist) * 0.15,
        `فاصله قیمت از EMA 50 زیاد است (${fmt(Math.abs(dist))} برابر ATR) — احتمال بازگشت به میانگین`,
      );
  }

  // ---------- B) Momentum ----------
  const R = I.rsi(close, 14);
  const r0 = R[i];
  const r1 = R[i - 1];
  const recent = (arr: number[], k: number) => arr.slice(Math.max(0, i - k), i).filter(isNum);
  if (isNum(r0) && isNum(r1)) {
    const wasOS = recent(R, 4).some((x) => x < 30);
    const wasOB = recent(R, 4).some((x) => x > 70);
    if (r0 < 30) {
      if (r0 > r1)
        add("momentum", 0.05, `RSI در اشباع فروش (${fmt(r0)}) و در حال برگشت — هنوز تأیید نشده`);
      else add("momentum", -0.15, `RSI زیر ۳۰ (${fmt(r0)}) و همچنان نزولی — قدرت فروشنده بالاست`);
    } else if (r0 > 70) {
      if (r0 < r1)
        add("momentum", -0.05, `RSI در اشباع خرید (${fmt(r0)}) و در حال برگشت — هنوز تأیید نشده`);
      else add("momentum", 0.15, `RSI بالای ۷۰ (${fmt(r0)}) و صعودی — قدرت خریدار بالاست`);
    } else if (wasOS && r0 > r1) add("momentum", 0.3, `RSI از محدوده ۳۰ برگشته است (${fmt(r0)})`);
    else if (wasOB && r0 < r1) add("momentum", -0.3, `RSI از محدوده ۷۰ برگشته است (${fmt(r0)})`);
    else if (r0 >= 50)
      add("momentum", r0 > r1 ? 0.2 : 0.1, `RSI بالای ۵۰ (${fmt(r0)})${r0 > r1 ? " و صعودی" : ""}`);
    else
      add("momentum", r0 < r1 ? -0.2 : -0.1, `RSI زیر ۵۰ (${fmt(r0)})${r0 < r1 ? " و نزولی" : ""}`);
  }
  const M = I.macd(close);
  if (isNum(M.line[i]) && isNum(M.signal[i])) {
    const x = crossed(M.line, M.signal, 3);
    if (x)
      add("momentum", x * 0.3, x > 0 ? "MACD کراس صعودی داشته است" : "MACD کراس نزولی داشته است");
    else
      add(
        "momentum",
        M.line[i] > M.signal[i] ? 0.15 : -0.15,
        M.line[i] > M.signal[i] ? "MACD بالای خط سیگنال" : "MACD زیر خط سیگنال",
      );
    if (isNum(M.hist[i - 1])) add("momentum", M.hist[i] > M.hist[i - 1] ? 0.1 : -0.1, "");
    add("momentum", M.line[i] > 0 ? 0.1 : -0.1, "");
  }
  const SR = I.stochRsi(close);
  if (isNum(SR.k[i]) && isNum(SR.d[i])) {
    const x = crossed(SR.k, SR.d, 2);
    const kRecent = [SR.k[i], SR.k[i - 1], SR.k[i - 2]].filter(isNum);
    if (x > 0 && Math.min(...kRecent) < 20)
      add("momentum", 0.15, "Stoch RSI از ناحیه اشباع فروش کراس صعودی زده");
    if (x < 0 && Math.max(...kRecent) > 80)
      add("momentum", -0.15, "Stoch RSI از ناحیه اشباع خرید کراس نزولی زده");
  }
  const CCI = I.cci(c, 20);
  if (isNum(CCI[i])) {
    if (crossed(CCI, -100, 3) > 0) add("momentum", 0.1, "CCI از زیر ۱۰۰- برگشته است");
    else if (crossed(CCI, 100, 3) < 0) add("momentum", -0.1, "CCI از بالای ۱۰۰+ برگشته است");
    else if (CCI[i] > 100) add("momentum", 0.05, "");
    else if (CCI[i] < -100) add("momentum", -0.05, "");
  }
  const WR = I.williamsR(c, 14);
  if (isNum(WR[i])) {
    if (crossed(WR, -80, 3) > 0) add("momentum", 0.05, "Williams %R از اشباع فروش خارج شد");
    else if (crossed(WR, -20, 3) < 0) add("momentum", -0.05, "Williams %R از اشباع خرید خارج شد");
  }
  const ROC = I.roc(close, 12);
  if (isNum(ROC[i])) add("momentum", ROC[i] > 0 ? 0.1 : -0.1, "");

  // ---------- D) Trend & volatility (computed before pivots: regime drives weights) ----------
  const D = I.adx(c, 14);
  const adx0 = D.adx[i];
  const BB = I.bollinger(close, 20, 2);
  const KC = I.keltner(c, 20, 1.5, 10);
  const squeeze =
    isNum(BB.upper[i]) &&
    isNum(KC.upper[i]) &&
    BB.upper[i] < KC.upper[i] &&
    BB.lower[i] > KC.lower[i];
  const atrAvg = I.sma(A, 20)[i];
  const volatilityRising = isNum(atrAvg) && a > atrAvg * 1.2;
  if (isNum(adx0)) {
    const up = D.pdi[i] > D.mdi[i];
    if (adx0 >= 25)
      add("trend", up ? 0.35 : -0.35, `ADX = ${fmt(adx0)} — روند قوی ${up ? "صعودی" : "نزولی"}`);
    else if (adx0 >= 20)
      add(
        "trend",
        up ? 0.2 : -0.2,
        `ADX = ${fmt(adx0)} — روند ${up ? "صعودی" : "نزولی"} در حال شکل‌گیری`,
      );
    else add("trend", 0, `ADX = ${fmt(adx0)} — بازار بدون روند مشخص (رنج)`);
  }
  const ST = I.supertrend(c, 10, 3);
  if (isNum(ST.dir[i])) {
    const flipped = ST.dir[i] !== ST.dir[i - 3];
    add(
      "trend",
      ST.dir[i] * 0.25,
      flipped
        ? `Supertrend به‌تازگی ${ST.dir[i] > 0 ? "صعودی" : "نزولی"} شده`
        : `Supertrend ${ST.dir[i] > 0 ? "صعودی" : "نزولی"}`,
    );
  }
  const IC = I.ichimoku(c);
  if (isNum(IC.cloudA[i]) && isNum(IC.cloudB[i])) {
    const top = Math.max(IC.cloudA[i], IC.cloudB[i]);
    const bot = Math.min(IC.cloudA[i], IC.cloudB[i]);
    if (price > top) add("trend", 0.2, "قیمت بالای ابر ایچیموکو");
    else if (price < bot) add("trend", -0.2, "قیمت زیر ابر ایچیموکو");
    else add("trend", 0, "قیمت داخل ابر ایچیموکو (بی‌تصمیمی)");
    if (isNum(IC.tenkan[i]) && isNum(IC.kijun[i]))
      add("trend", IC.tenkan[i] > IC.kijun[i] ? 0.1 : -0.1, "");
  }
  const PS = I.psar(c);
  if (isNum(PS.dir[i])) add("trend", PS.dir[i] * 0.1, "");
  if (squeeze) add("trend", 0, "فشردگی بولینگر داخل کلتنر — احتمال شکست محدوده و افزایش نوسان");
  if (volatilityRising) add("trend", 0, "نوسان (ATR) در حال افزایش است");

  let regimeType: RegimeType = "transition";
  if (isNum(adx0)) {
    if (adx0 >= 25) regimeType = D.pdi[i] > D.mdi[i] ? "trend-up" : "trend-down";
    else if (adx0 < 20) regimeType = squeeze ? "squeeze" : "range";
  }
  const REGIME_LABEL: Record<RegimeType, string> = {
    "trend-up": "روند صعودی",
    "trend-down": "روند نزولی",
    range: "بازار رنج",
    squeeze: "فشردگی — آماده شکست",
    transition: "در حال شکل‌گیری روند",
  };

  // ---------- C) Pivots & levels ----------
  let nearestSupport: LevelItem | null = null;
  let nearestResistance: LevelItem | null = null;
  if (levels) {
    const { standard: std, camarilla: cam } = levels;
    add(
      "pivots",
      price > std.P ? 0.2 : -0.2,
      price > std.P ? "قیمت بالای پیوت اصلی (P)" : "قیمت زیر پیوت اصلی (P)",
    );
    const tol = 0.25 * a;
    const bars = [c[i], c[i - 1]];
    if (price > cam.H4) add("pivots", 0.35, "شکست صعودی کاماریلا H4 — احتمال ادامه حرکت");
    else if (price < cam.L4) add("pivots", -0.35, "شکست نزولی کاماریلا L4 — احتمال ادامه حرکت");
    else if (bars.some((b) => b.high >= cam.H3 - tol) && price < cam.H3)
      add("pivots", -0.35, "قیمت به مقاومت کاماریلا H3 رسیده و پس‌زده شده");
    else if (bars.some((b) => b.low <= cam.L3 + tol) && price > cam.L3)
      add("pivots", 0.35, "قیمت به حمایت کاماریلا L3 واکنش مثبت نشان داده");
    if (levels.prevDay && tf !== "1d" && tf !== "1w") {
      if (price > levels.prevDay.high) add("pivots", 0.2, "قیمت سقف روز قبل را شکسته است");
      else if (price < levels.prevDay.low) add("pivots", -0.2, "قیمت کف روز قبل را شکسته است");
    }
    if (levels.prevWeek && (tf === "1d" || tf === "4h")) {
      if (price > levels.prevWeek.high) add("pivots", 0.2, "قیمت سقف هفته قبل را شکسته است");
      else if (price < levels.prevWeek.low) add("pivots", -0.2, "قیمت کف هفته قبل را شکسته است");
    }
    for (const l of levels.items) {
      if (l.price < price && (!nearestSupport || l.price > nearestSupport.price))
        nearestSupport = l;
      if (l.price > price && (!nearestResistance || l.price < nearestResistance.price))
        nearestResistance = l;
    }
    const dS = nearestSupport ? (price - nearestSupport.price) / a : Infinity;
    const dR = nearestResistance ? (nearestResistance.price - price) / a : Infinity;
    if (dS < 0.3 && dR > 1 && nearestSupport)
      add("pivots", 0.1, `قیمت روی حمایت ${nearestSupport.label}`);
    if (dR < 0.3 && dS > 1 && nearestResistance)
      add("pivots", -0.1, `قیمت زیر مقاومت ${nearestResistance.label}`);
  }

  // ---------- E) Volume & liquidity ----------
  const hasVolume = opts.hasVolume && vol.slice(-50).reduce((s, x) => s + x, 0) > 0;
  const OBV = I.obv(c);
  const OBVe = I.ema(OBV, 20);
  const MFI = I.mfi(c, 14);
  const CMF = I.cmf(c, 20);
  const VWAP = opts.vwapAnchor ? I.vwap(c, opts.vwapAnchor) : (vw ?? []);
  const volAvg = I.sma(vol, 20);
  const delta = I.volumeDelta(c);
  const delta20 = delta.slice(-20).filter(isNum);
  const cvd20 = delta20.length >= 10 ? delta20.reduce((s, x) => s + x, 0) : NaN;
  if (hasVolume) {
    if (isNum(OBVe[i]))
      add(
        "volume",
        OBV[i] > OBVe[i] ? 0.25 : -0.25,
        OBV[i] > OBVe[i]
          ? "OBV بالای میانگین خود — نشانه ورود نقدینگی"
          : "OBV زیر میانگین خود — نشانه خروج نقدینگی",
      );
    const m0 = MFI[i];
    if (isNum(m0)) {
      if (m0 > 80) add("volume", -0.1, `MFI بالای ۸۰ (${fmt(m0)}) — اشباع خرید نقدینگی`);
      else if (m0 < 20) add("volume", MFI[i] > MFI[i - 1] ? 0.1 : -0.1, `MFI زیر ۲۰ (${fmt(m0)})`);
      else add("volume", m0 > 50 ? 0.15 : -0.15, "");
    }
    if (isNum(CMF[i])) {
      if (CMF[i] > 0.05)
        add("volume", 0.25, `Chaikin Money Flow مثبت (${fmt(CMF[i], 2)}) — فشار خرید`);
      else if (CMF[i] < -0.05)
        add("volume", -0.25, `Chaikin Money Flow منفی (${fmt(CMF[i], 2)}) — فشار فروش`);
    }
    const vwap0 = VWAP[i];
    if (isNum(vwap0))
      add(
        "volume",
        price > vwap0 ? 0.2 : -0.2,
        price > vwap0 ? "قیمت بالای VWAP" : "قیمت زیر VWAP",
      );
    const k = n - 2;
    if (k > 0 && isNum(volAvg[k]) && vol[k] > 1.8 * volAvg[k]) {
      const up = c[k].close > c[k].open;
      add(
        "volume",
        up ? 0.15 : -0.15,
        `حجم غیرعادی (${fmt(vol[k] / volAvg[k])} برابر میانگین) در کندل ${up ? "صعودی" : "نزولی"}`,
      );
    }
    if (isNum(cvd20))
      add(
        "volume",
        cvd20 > 0 ? 0.15 : -0.15,
        cvd20 > 0
          ? "دلتای حجم ۲۰ کندل اخیر مثبت — خریداران تهاجمی‌ترند"
          : "دلتای حجم ۲۰ کندل اخیر منفی — فروشندگان تهاجمی‌ترند",
      );
  }

  // ---------- F) Price action & structure ----------
  const ms = marketStructure(c);
  if (ms.trend)
    add(
      "pa",
      ms.trend * 0.3,
      ms.trend > 0
        ? "ساختار بازار صعودی (سقف و کف‌های بالاتر)"
        : "ساختار بازار نزولی (سقف و کف‌های پایین‌تر)",
    );
  const lastEv = ms.events[ms.events.length - 1];
  if (lastEv && lastEv.i >= n - 15) {
    if (lastEv.type === "CHoCH")
      add("pa", lastEv.dir * 0.2, `تغییر ساختار (CHoCH) ${lastEv.dir > 0 ? "صعودی" : "نزولی"}`);
    else add("pa", lastEv.dir * 0.1, `شکست ساختار (BOS) ${lastEv.dir > 0 ? "صعودی" : "نزولی"}`);
  }
  if (ms.bullOB && price >= ms.bullOB.bottom - 0.2 * a && price <= ms.bullOB.top + 0.3 * a)
    add("pa", 0.15, "قیمت در ناحیه اوردر بلاک صعودی");
  if (ms.bearOB && price <= ms.bearOB.top + 0.2 * a && price >= ms.bearOB.bottom - 0.3 * a)
    add("pa", -0.15, "قیمت در ناحیه اوردر بلاک نزولی");
  const fvgs = fairValueGaps(c, 120, 0.05 * a);
  const inFvg = [...fvgs].reverse().find((g) => price <= g.top && price >= g.bottom);
  if (inFvg)
    add(
      "pa",
      inFvg.dir * 0.1,
      inFvg.dir > 0 ? "قیمت در FVG صعودی (ناحیه حمایتی)" : "قیمت در FVG نزولی (ناحیه مقاومتی)",
    );
  const sweeps = liquiditySweeps(c, ms.highs, ms.lows, 4);
  const sw = sweeps[sweeps.length - 1];
  if (sw)
    add(
      "pa",
      sw.dir * 0.2,
      sw.dir > 0
        ? "جمع‌آوری نقدینگی زیر کف قبلی (Liquidity Sweep) و برگشت"
        : "جمع‌آوری نقدینگی بالای سقف قبلی (Liquidity Sweep) و برگشت",
    );
  const divs = [
    ...divergences(c, R, "RSI", ms.highs, ms.lows),
    ...divergences(c, M.line, "MACD", ms.highs, ms.lows),
  ];
  for (const d of divs)
    add(
      "pa",
      d.dir * (d.kind === "regular" ? 0.25 : 0.15),
      `واگرایی ${d.kind === "regular" ? "معمولی" : "مخفی"} ${d.dir > 0 ? "مثبت" : "منفی"} ${d.osc}`,
    );
  const pattern = candlePattern(c);
  if (pattern) add("pa", pattern.dir * 0.15, `الگوی کندلی: ${pattern.name}`);

  // ---------- Scoring ----------
  const weights = regimeWeights(regimeType, hasVolume);
  const categories: Category[] = [];
  const reasons: Reason[] = [];
  let bias = 0;
  for (const key of Object.keys(BASE_WEIGHTS) as CatKey[]) {
    const available = key === "volume" ? hasVolume : key === "pivots" ? !!levels : true;
    const score = clamp(raw[key].reduce((s, x) => s + x.pts, 0));
    const w = available ? weights[key] : 0;
    const points = score * w;
    bias += points;
    categories.push({
      key,
      label: CAT_LABEL[key],
      weight: Math.round(w),
      score,
      points,
      available,
    });
    for (const r of raw[key])
      if (r.text)
        reasons.push({
          text: r.text,
          dir: r.pts > 0 ? 1 : r.pts < 0 ? -1 : 0,
          cat: key,
          impact: Math.abs(r.pts) * w,
        });
  }
  if (!levels) {
    // pivots weight unavailable: rescale so the score stays on a 0–100 scale
    const used = categories.reduce((s, x) => s + (x.available ? weights[x.key] : 0), 0);
    if (used > 0) bias = (bias / used) * 100;
  }
  bias = Math.round(clamp(bias, -100, 100));
  reasons.sort((x, y) => y.impact - x.impact);
  const strength = Math.abs(bias);
  const direction = decideDirection(bias, regimeType);
  const label =
    direction === "neutral"
      ? regimeType === "range" || regimeType === "squeeze"
        ? "خنثی — بازار رنج"
        : "خنثی"
      : `${direction === "buy" ? "خرید" : "فروش"} ${strengthLabel(strength)}`;

  const maTrend =
    (categories.find((x) => x.key === "ma")!.score +
      categories.find((x) => x.key === "trend")!.score) /
    2;
  const trendState = maTrend > 0.25 ? "up" : maTrend < -0.25 ? "down" : "flat";

  // ---------- Trade plan ----------
  let plan: TradePlan | null = null;
  if (direction !== "neutral") {
    const buy = direction === "buy";
    const swing = buy
      ? ms.lows.filter((s) => s.price < price).pop()
      : ms.highs.filter((s) => s.price > price).pop();
    let dist = swing ? Math.abs(price - swing.price) + 0.25 * a : 1.5 * a;
    dist = Math.min(Math.max(dist, a), 3 * a);
    const sgn = buy ? 1 : -1;
    const candidates = buy
      ? [
          e(20),
          ms.bullOB?.top ?? NaN,
          levels?.camarilla.L3 ?? NaN,
          levels?.standard.P ?? NaN,
        ].filter((x) => isNum(x) && x < price && price - x < 1.5 * a)
      : [
          e(20),
          ms.bearOB?.bottom ?? NaN,
          levels?.camarilla.H3 ?? NaN,
          levels?.standard.P ?? NaN,
        ].filter((x) => isNum(x) && x > price && x - price < 1.5 * a);
    const pullbackEntry = candidates.length
      ? buy
        ? Math.max(...candidates)
        : Math.min(...candidates)
      : null;
    const notes: string[] = [];
    const tp1 = price + sgn * dist;
    const obstacle = buy ? nearestResistance : nearestSupport;
    if (obstacle && (buy ? obstacle.price < tp1 : obstacle.price > tp1))
      notes.push(`${obstacle.label} قبل از حد سود اول قرار دارد؛ احتمال واکنش قیمت`);
    if (regimeType === "range" || regimeType === "squeeze")
      notes.push("بازار رنج است؛ حجم معامله را کمتر در نظر بگیرید");
    plan = {
      side: direction,
      entry: price,
      pullbackEntry,
      stop: price - sgn * dist,
      tp1,
      tp2: price + sgn * dist * 2,
      tp3: price + sgn * dist * 3,
      risk: dist,
      notes,
    };
  }

  const mas = [
    ...[9, 20, 50, 100, 200].map((p) => ({ key: `ema${p}`, label: `EMA ${p}`, v: E[p][i] })),
    ...[20, 50, 100, 200].map((p) => ({ key: `sma${p}`, label: `SMA ${p}`, v: S[p][i] })),
    { key: "vwma20", label: "VWMA 20", v: vw ? vw[i] : NaN },
  ].map((m) => ({
    key: m.key,
    label: m.label,
    value: num(m.v),
    distPct: isNum(m.v) ? ((price - m.v) / m.v) * 100 : null,
  }));

  return {
    tf,
    time: c[i].time,
    price,
    bias,
    strength,
    direction,
    label,
    trendState,
    regime: {
      type: regimeType,
      label: REGIME_LABEL[regimeType],
      adx: isNum(adx0) ? adx0 : 0,
      atr: a,
      atrPct: (a / price) * 100,
      squeeze,
      volatilityRising,
    },
    categories,
    reasons,
    plan,
    snapshot: {
      rsi: num(r0),
      stochK: num(SR.k[i]),
      stochD: num(SR.d[i]),
      macd: num(M.line[i]),
      macdSignal: num(M.signal[i]),
      macdHist: num(M.hist[i]),
      cci: num(CCI[i]),
      willr: num(WR[i]),
      roc: num(ROC[i]),
      adx: num(adx0),
      pdi: num(D.pdi[i]),
      mdi: num(D.mdi[i]),
      atr: num(A[i]),
      bbUpper: num(BB.upper[i]),
      bbMid: num(BB.mid[i]),
      bbLower: num(BB.lower[i]),
      kcUpper: num(KC.upper[i]),
      kcLower: num(KC.lower[i]),
      supertrend: num(ST.line[i]),
      supertrendDir: num(ST.dir[i]),
      psar: num(PS.sar[i]),
      psarDir: num(PS.dir[i]),
      tenkan: num(IC.tenkan[i]),
      kijun: num(IC.kijun[i]),
      cloudA: num(IC.cloudA[i]),
      cloudB: num(IC.cloudB[i]),
      obv: hasVolume ? num(OBV[i]) : null,
      obvEma: hasVolume ? num(OBVe[i]) : null,
      vwap: hasVolume ? num(VWAP[i]) : null,
      mfi: hasVolume ? num(MFI[i]) : null,
      cmf: hasVolume ? num(CMF[i]) : null,
      volume: hasVolume ? num(vol[n - 2]) : null,
      volumeAvg: hasVolume ? num(volAvg[n - 2]) : null,
      cvd20: hasVolume ? num(cvd20) : null,
    },
    mas,
    structure: {
      trend: ms.trend,
      events: ms.events.slice(-8),
      bullOB: ms.bullOB,
      bearOB: ms.bearOB,
      fvgs: fvgs.slice(-4),
      sweeps,
      divergences: divs,
      pattern,
      lastSwingHigh: ms.lastSwingHigh?.price ?? null,
      lastSwingLow: ms.lastSwingLow?.price ?? null,
    },
    levels,
    nearestSupport,
    nearestResistance,
    hasVolume,
  };
}
