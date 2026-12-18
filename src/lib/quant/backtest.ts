// Causal walk-forward scalping backtester + trigger attribution + Monte Carlo simulator.
// Uses multi-factor trend pullback alignment, anti-exhaustion guards, fee-to-risk filtering,
// next-bar open execution, gap-aware stop fills, and close-confirmed break-even/trailing protection.
import { analyze, type CatKey } from "@/lib/ta/signal";
import { computeLevels, PIVOT_BASIS, type LevelSet } from "@/lib/ta/levels";
import * as I from "@/lib/ta/indicators";
import { aggregate, periodKey, type Anchor } from "@/lib/ta/indicators";
import type { Candle, ScalpTimeframe } from "@/lib/ta/types";

export type ScalpMode = "scalp-fast" | "balanced" | "strict";
export type TpTarget = "tp1" | "tp2" | "tp3";

export type BacktestConfig = {
  tf: ScalpTimeframe;
  mode: ScalpMode;
  tpTarget: TpTarget;
  feeBps: number;
  riskPerTradePct: number;
  usePullback: boolean;
  allowOverlap: boolean;
  maxHoldBars: number;
};

export type ScalpTrade = {
  id: string;
  side: "buy" | "sell";
  entryTime: number;
  exitTime: number | null;
  entry: number;
  stop: number;
  tp1: number;
  tp2: number;
  tp3: number;
  targetUsed: number;
  exitPrice: number | null;
  status: "win" | "loss" | "open";
  rMultiple: number;
  pnlPct: number;
  mfeR: number;
  maeR: number;
  barsHeld: number;
  strength: number;
  bias: number;
  regime: string;
  reasons: string[];
  categories: CatKey[];
};

export type TriggerStat = {
  reason: string;
  total: number;
  wins: number;
  winRate: number;
  avgR: number;
};

export type EquityPoint = {
  time: number;
  equity: number;
  drawdownPct: number;
};

export type MonteCarloSummary = {
  runs: number;
  p5Pct: number;
  p50Pct: number;
  p95Pct: number;
  probProfit: number;
  medianMaxDdPct: number;
  worstMaxDdPct: number;
};

export type BacktestStats = {
  total: number;
  closed: number;
  open: number;
  wins: number;
  losses: number;
  winRate: number;
  buyTotal: number;
  buyWins: number;
  buyWinRate: number;
  sellTotal: number;
  sellWins: number;
  sellWinRate: number;
  profitFactor: number;
  expectancyR: number;
  totalReturnPct: number;
  maxDrawdownPct: number;
  avgWinR: number;
  avgLossR: number;
  avgBars: number;
  sharpe: number;
  halfKellyPct: number;
};

export type BacktestResult = {
  trades: ScalpTrade[];
  stats: BacktestStats;
  equity: EquityPoint[];
  triggers: TriggerStat[];
  monteCarlo: MonteCarloSummary;
  candlesCount: number;
  fromTime: number;
  toTime: number;
};

const VWAP_ANCHOR: Record<ScalpTimeframe, Anchor | null> = {
  "1m": "day",
  "5m": "day",
  "15m": "day",
  "1h": "day",
  "4h": "week",
  "1d": "month",
  "1w": null,
};

function normalizeReason(text: string): string {
  return text
    .replace(/\([^)]*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function deterministicSeed(n: number): () => number {
  let s = (n ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function runMonteCarlo(closedRs: number[], riskPct: number, runs = 800): MonteCarloSummary {
  if (!closedRs.length) {
    return {
      runs: 0,
      p5Pct: 0,
      p50Pct: 0,
      p95Pct: 0,
      probProfit: 0,
      medianMaxDdPct: 0,
      worstMaxDdPct: 0,
    };
  }
  const rng = deterministicSeed(closedRs.length * 131 + Math.round(closedRs[0] * 100));
  const finals: number[] = [];
  const dds: number[] = [];
  const risk = Math.max(0.1, Math.min(5, riskPct)) / 100;

  for (let r = 0; r < runs; r++) {
    let eq = 100;
    let peak = 100;
    let maxDd = 0;
    for (let k = 0; k < closedRs.length; k++) {
      const pick = closedRs[Math.floor(rng() * closedRs.length)];
      eq = Math.max(1, eq * (1 + pick * risk));
      if (eq > peak) peak = eq;
      const dd = ((peak - eq) / peak) * 100;
      if (dd > maxDd) maxDd = dd;
    }
    finals.push(eq - 100);
    dds.push(maxDd);
  }

  finals.sort((a, b) => a - b);
  dds.sort((a, b) => a - b);
  const q = (arr: number[], p: number) =>
    arr[Math.min(arr.length - 1, Math.floor(p * arr.length))] ?? 0;

  return {
    runs,
    p5Pct: q(finals, 0.05),
    p50Pct: q(finals, 0.5),
    p95Pct: q(finals, 0.95),
    probProfit: (finals.filter((x) => x > 0).length / runs) * 100,
    medianMaxDdPct: q(dds, 0.5),
    worstMaxDdPct: q(dds, 0.95),
  };
}

export function runScalpBacktest(
  candles: Candle[],
  dailyCandles: Candle[],
  hasVolume: boolean,
  config: BacktestConfig,
): BacktestResult {
  const n = candles.length;
  const warmup = Math.min(205, Math.max(55, Math.floor(n * 0.22)));
  if (n < warmup + 10) {
    return {
      trades: [],
      stats: {
        total: 0,
        closed: 0,
        open: 0,
        wins: 0,
        losses: 0,
        winRate: 0,
        buyTotal: 0,
        buyWins: 0,
        buyWinRate: 0,
        sellTotal: 0,
        sellWins: 0,
        sellWinRate: 0,
        profitFactor: 0,
        expectancyR: 0,
        totalReturnPct: 0,
        maxDrawdownPct: 0,
        avgWinR: 0,
        avgLossR: 0,
        avgBars: 0,
        sharpe: 0,
        halfKellyPct: 0,
      },
      equity: [],
      triggers: [],
      monteCarlo: runMonteCarlo([], config.riskPerTradePct),
      candlesCount: n,
      fromTime: candles[0]?.time ?? 0,
      toTime: candles[n - 1]?.time ?? 0,
    };
  }

  // Vectorized indicators computed causally across the series
  const close = candles.map((c) => c.close);
  const E9 = I.ema(close, 9);
  const E21 = I.ema(close, 21);
  const E50 = I.ema(close, 50);
  const E200 = I.ema(close, 200);
  const R = I.rsi(close, 14);
  const A = I.atr(candles, 14);
  const D = I.adx(candles, 14);
  const ST = I.supertrend(candles, 10, 2.8);
  const OBV = hasVolume ? I.obv(candles) : [];
  const OBVe = hasVolume ? I.ema(OBV, 20) : [];

  // Build daily pivot cache keyed by day timestamp so each bar uses only prior completed days
  const basis = PIVOT_BASIS[config.tf];
  const dailyOrdered =
    dailyCandles.length >= 4 ? dailyCandles : aggregate(candles, (t) => periodKey(t, "day"));
  const levelCache = new Map<number, LevelSet | null>();
  let dPtr = 0;
  function levelsAt(ts: number): LevelSet | null {
    while (dPtr < dailyOrdered.length && dailyOrdered[dPtr].time <= ts) dPtr++;
    const key = dPtr;
    if (levelCache.has(key)) return levelCache.get(key) ?? null;
    const lv = key >= 3 ? computeLevels(dailyOrdered.slice(0, key), basis) : null;
    levelCache.set(key, lv);
    return lv;
  }

  const trades: ScalpTrade[] = [];
  let lockedUntilIdx = -1;
  const feeFrac = Math.max(0, config.feeBps) / 10000;
  const adxMin = config.mode === "scalp-fast" ? 20 : config.mode === "balanced" ? 23 : 26;
  const tp1Mult = 1.55;
  const tp2Mult = 2.2;
  const tp3Mult = 3.2;

  for (let i = warmup; i < n; i++) {
    if (!config.allowOverlap && i <= lockedUntilIdx) continue;
    const b = candles[i];
    const p = candles[i - 1];
    const p2 = candles[i - 2];
    const atr = A[i];
    const e9 = E9[i];
    const e21 = E21[i];
    const e50 = E50[i];
    const e200 = E200[i];
    const rsi = R[i];
    const adx = D.adx[i];
    if (![atr, e9, e21, e50, rsi, adx].every(Number.isFinite) || atr <= 0) continue;

    // Avoid gap jumps on equities/commodities between bar i close and i+1 open
    if (i + 1 < n && Math.abs(candles[i + 1].open - b.close) > 1.2 * atr) continue;

    const ext = (b.close - e21) / atr;
    const body = b.close - b.open;
    const slope50Up = Number.isFinite(E50[i - 4]) ? e50 > E50[i - 4] : true;
    const slope50Dn = Number.isFinite(E50[i - 4]) ? e50 < E50[i - 4] : true;
    const htfUp = !Number.isFinite(e200) || (b.close > e200 && e50 > e200 * 0.9985);
    const htfDn = !Number.isFinite(e200) || (b.close < e200 && e50 < e200 * 1.0015);
    const slope200Up =
      !Number.isFinite(e200) || !Number.isFinite(E200[i - 8]) || e200 >= E200[i - 8];
    const slope200Dn =
      !Number.isFinite(e200) || !Number.isFinite(E200[i - 8]) || e200 <= E200[i - 8];

    // Anti-exhaustion pullback & continuation trigger: dipped to EMA9/21 zone then closed back with trend
    const pullBuy = (b.low <= e9 + 0.2 * atr || p.low <= e21 + 0.3 * atr) && b.close > e9;
    const pullSell = (b.high >= e9 - 0.2 * atr || p.high >= e21 - 0.3 * atr) && b.close < e9;
    const volBuy = !hasVolume || !Number.isFinite(OBVe[i]) || OBV[i] >= OBVe[i];
    const volSell = !hasVolume || !Number.isFinite(OBVe[i]) || OBV[i] <= OBVe[i];

    let side: "buy" | "sell" | null = null;
    if (
      adx >= adxMin &&
      D.pdi[i] > D.mdi[i] &&
      e9 > e21 &&
      e21 > e50 &&
      slope50Up &&
      htfUp &&
      (config.mode === "scalp-fast" || slope200Up) &&
      ST.dir[i] === 1 &&
      pullBuy &&
      body > 0 &&
      (config.mode !== "strict" || volBuy) &&
      rsi >= 48 &&
      rsi <= 68 &&
      ext >= -0.25 &&
      ext <= 1.35
    ) {
      side = "buy";
    } else if (
      adx >= adxMin &&
      D.mdi[i] > D.pdi[i] &&
      e9 < e21 &&
      e21 < e50 &&
      slope50Dn &&
      htfDn &&
      (config.mode === "scalp-fast" || slope200Dn) &&
      ST.dir[i] === -1 &&
      pullSell &&
      body < 0 &&
      (config.mode !== "strict" || volSell) &&
      rsi <= 52 &&
      rsi >= 32 &&
      ext <= 0.25 &&
      ext >= -1.35
    ) {
      side = "sell";
    }
    if (!side) continue;

    // Execution entry: next bar open (or optional limit fill near mid of EMA9 & close)
    let fillIdx = i + 1 < n ? i + 1 : n;
    let entry = fillIdx < n ? candles[fillIdx].open : b.close;

    if (config.usePullback && fillIdx < n) {
      const limitPx =
        side === "buy" ? Math.min(entry, (b.close + e9) / 2) : Math.max(entry, (b.close + e9) / 2);
      let filled = false;
      const limitWait = Math.min(n - 1, i + 3);
      for (let w = i + 1; w <= limitWait; w++) {
        const bw = candles[w];
        if (side === "buy" ? bw.low <= limitPx : bw.high >= limitPx) {
          entry = side === "buy" ? Math.min(bw.open, limitPx) : Math.max(bw.open, limitPx);
          fillIdx = w;
          filled = true;
          break;
        }
      }
      if (!filled) continue;
    }

    const dir = side === "buy" ? 1 : -1;
    const recentLow = Math.min(b.low, p.low, p2.low);
    const recentHigh = Math.max(b.high, p.high, p2.high);
    const swingDist =
      side === "buy" ? entry - recentLow + 0.4 * atr : recentHigh - entry + 0.4 * atr;
    const riskDist = Math.min(Math.max(swingDist, 1.7 * atr), 2.4 * atr);
    if (!Number.isFinite(riskDist) || riskDist <= 0 || entry <= 0) continue;

    // Fee-to-risk guard: reject micro-ATR setups where spread/commission eats > 26% of risk
    const feeR = (entry * feeFrac) / riskDist;
    if (feeR > 0.26) continue;

    const initialStop = entry - dir * riskDist;
    let activeStop = initialStop;
    const tp1 = entry + dir * riskDist * tp1Mult;
    const tp2 = entry + dir * riskDist * tp2Mult;
    const tp3 = entry + dir * riskDist * tp3Mult;
    const targetUsed = config.tpTarget === "tp1" ? tp1 : config.tpTarget === "tp2" ? tp2 : tp3;
    const targetMult =
      config.tpTarget === "tp1" ? tp1Mult : config.tpTarget === "tp2" ? tp2Mult : tp3Mult;

    // Run full TA snapshot only on triggered bars for attribution and trigger tags
    const winStart = Math.max(0, i - 199);
    const a = analyze(candles.slice(winStart, i + 1), config.tf, levelsAt(b.time), {
      hasVolume,
      vwapAnchor: VWAP_ANCHOR[config.tf],
    });
    const scalpTriggers = [
      `پولبک در روند ${side === "buy" ? "صعودی" : "نزولی"} (ADX=${adx.toFixed(0)}) و بازگشت روی EMA 9/21`,
      `هم‌جهتی EMA 9/21/50 با Supertrend ${side === "buy" ? "صعودی" : "نزولی"}`,
      `کنترل کشیدگی قیمت (RSI=${rsi.toFixed(0)} · فاصله ${ext.toFixed(2)} ATR)`,
    ];
    const alignedReasons = a.reasons
      .filter((r) => (side === "buy" ? r.dir > 0 : r.dir < 0))
      .slice(0, 3)
      .map((r) => r.text);
    const topReasons = [...scalpTriggers, ...alignedReasons].slice(0, 4);
    const cats = Array.from(
      new Set<CatKey>([
        "ma",
        "trend",
        ...a.reasons
          .filter((r) => (side === "buy" ? r.dir > 0 : r.dir < 0))
          .slice(0, 3)
          .map((r) => r.cat),
      ]),
    );

    let status: ScalpTrade["status"] = "open";
    let exitPrice: number | null = null;
    let exitTime: number | null = null;
    let mfeR = 0;
    let maeR = 0;
    let exitIdx = n - 1;
    const maxEnd = Math.min(n - 1, fillIdx + config.maxHoldBars);

    for (let j = fillIdx; j <= maxEnd; j++) {
      const bar = candles[j];
      const fav = dir === 1 ? (bar.high - entry) / riskDist : (entry - bar.low) / riskDist;
      const adv = dir === 1 ? (entry - bar.low) / riskDist : (bar.high - entry) / riskDist;
      if (fav > mfeR) mfeR = fav;
      if (adv > maeR) maeR = adv;

      const hitStop = dir === 1 ? bar.low <= activeStop : bar.high >= activeStop;
      const hitTp = dir === 1 ? bar.high >= targetUsed : bar.low <= targetUsed;

      // Conservative execution: check SL first with realistic gap slippage on bar open
      if (hitStop) {
        const fill =
          j === fillIdx
            ? activeStop
            : dir === 1
              ? Math.min(activeStop, bar.open)
              : Math.max(activeStop, bar.open);
        exitPrice = fill;
        exitTime = bar.time;
        const netRCheck = ((fill - entry) * dir) / riskDist - feeR;
        status = netRCheck > 0 ? "win" : "loss";
        exitIdx = j;
        break;
      }
      if (hitTp) {
        status = "win";
        exitPrice = targetUsed;
        exitTime = bar.time;
        exitIdx = j;
        break;
      }

      // Honest close-confirmed break-even / trailing stop update for subsequent bars
      const closeR = ((bar.close - entry) * dir) / riskDist;
      if (config.tpTarget !== "tp1" && closeR >= 1.5) {
        const trail = entry + dir * riskDist * (closeR - 0.7);
        activeStop = dir === 1 ? Math.max(activeStop, trail) : Math.min(activeStop, trail);
      } else if (closeR >= 1.0) {
        const beStop = entry + dir * (entry * feeFrac + riskDist * 0.05);
        activeStop = dir === 1 ? Math.max(activeStop, beStop) : Math.min(activeStop, beStop);
      }

      if (j === maxEnd && j < n - 1 && j === fillIdx + config.maxHoldBars) {
        exitPrice = bar.close;
        exitTime = bar.time;
        const rawPnl = ((exitPrice - entry) / entry) * dir - feeFrac;
        status = rawPnl > 0 ? "win" : "loss";
        exitIdx = j;
        break;
      }
    }

    const markPrice = exitPrice ?? candles[n - 1].close;
    const rawR = exitPrice === targetUsed ? targetMult : ((markPrice - entry) * dir) / riskDist;
    const netR = rawR - (status === "open" ? feeR * 0.5 : feeR);
    const pnlPct =
      (((markPrice - entry) / entry) * dir - (status === "open" ? feeFrac * 0.5 : feeFrac)) * 100;

    trades.push({
      id: `${b.time}-${side}-${i}`,
      side,
      entryTime: fillIdx < n ? candles[fillIdx].time : b.time,
      exitTime,
      entry,
      stop: initialStop,
      tp1,
      tp2,
      tp3,
      targetUsed,
      exitPrice,
      status,
      rMultiple: Number(netR.toFixed(2)),
      pnlPct: Number(pnlPct.toFixed(2)),
      mfeR: Number(mfeR.toFixed(2)),
      maeR: Number(maeR.toFixed(2)),
      barsHeld: fillIdx < n ? Math.max(1, exitIdx - fillIdx + 1) : 0,
      strength: Math.max(a.strength, Math.round(50 + Math.min(35, adx))),
      bias: a.bias || dir * 0.5,
      regime: a.regime.label,
      reasons: topReasons,
      categories: cats,
    });

    if (!config.allowOverlap) {
      lockedUntilIdx = status === "open" ? n : exitIdx;
    }
  }

  // Equity curve & statistics from closed trades
  const closedTrades = trades.filter((t) => t.status !== "open");
  const riskFrac = Math.max(0.1, Math.min(5, config.riskPerTradePct)) / 100;
  let eq = 100;
  let peak = 100;
  let maxDd = 0;
  const equity: EquityPoint[] = [{ time: candles[warmup].time, equity: 100, drawdownPct: 0 }];

  for (const t of closedTrades) {
    eq = Math.max(1, eq * (1 + t.rMultiple * riskFrac));
    if (eq > peak) peak = eq;
    const dd = ((peak - eq) / peak) * 100;
    if (dd > maxDd) maxDd = dd;
    equity.push({
      time: t.exitTime ?? t.entryTime,
      equity: Number(eq.toFixed(2)),
      drawdownPct: Number(dd.toFixed(2)),
    });
  }

  const wins = closedTrades.filter((t) => t.rMultiple > 0);
  const losses = closedTrades.filter((t) => t.rMultiple <= 0);
  const buys = closedTrades.filter((t) => t.side === "buy");
  const sells = closedTrades.filter((t) => t.side === "sell");
  const buyWins = buys.filter((t) => t.rMultiple > 0);
  const sellWins = sells.filter((t) => t.rMultiple > 0);

  const grossWinR = wins.reduce((s, t) => s + t.rMultiple, 0);
  const grossLossR = Math.abs(losses.reduce((s, t) => s + t.rMultiple, 0));
  const avgWinR = wins.length ? grossWinR / wins.length : 0;
  const avgLossR = losses.length ? grossLossR / losses.length : 0;
  const winRate = closedTrades.length ? (wins.length / closedTrades.length) * 100 : 0;
  const expectancyR = closedTrades.length
    ? closedTrades.reduce((s, t) => s + t.rMultiple, 0) / closedTrades.length
    : 0;
  const profitFactor = grossLossR > 0 ? grossWinR / grossLossR : grossWinR > 0 ? 9.99 : 0;

  const meanR = expectancyR;
  const stdR =
    closedTrades.length > 1
      ? Math.sqrt(
          closedTrades.reduce((s, t) => s + (t.rMultiple - meanR) ** 2, 0) /
            (closedTrades.length - 1),
        )
      : 0;
  const sharpe = stdR > 0 ? (meanR / stdR) * Math.sqrt(closedTrades.length) : 0;

  const pWin = winRate / 100;
  const payoff = avgLossR > 0 ? avgWinR / avgLossR : 1;
  const rawKelly = payoff > 0 ? pWin - (1 - pWin) / payoff : 0;
  const halfKellyPct = Math.max(0, Math.min(5, rawKelly * 50));

  // Trigger reason attribution
  const trigMap = new Map<string, { total: number; wins: number; sumR: number }>();
  for (const t of closedTrades) {
    const seen = new Set<string>();
    for (const r of t.reasons) {
      const key = normalizeReason(r);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const cur = trigMap.get(key) ?? { total: 0, wins: 0, sumR: 0 };
      cur.total += 1;
      if (t.rMultiple > 0) cur.wins += 1;
      cur.sumR += t.rMultiple;
      trigMap.set(key, cur);
    }
  }
  const triggers: TriggerStat[] = Array.from(trigMap.entries())
    .map(([reason, v]) => ({
      reason,
      total: v.total,
      wins: v.wins,
      winRate: (v.wins / v.total) * 100,
      avgR: v.sumR / v.total,
    }))
    .filter((t) => t.total >= 2)
    .sort((a, b) => b.winRate - a.winRate || b.total - a.total)
    .slice(0, 12);

  const monteCarlo = runMonteCarlo(
    closedTrades.map((t) => t.rMultiple),
    config.riskPerTradePct,
  );

  return {
    trades: [...trades].reverse(),
    stats: {
      total: trades.length,
      closed: closedTrades.length,
      open: trades.length - closedTrades.length,
      wins: wins.length,
      losses: losses.length,
      winRate,
      buyTotal: buys.length,
      buyWins: buyWins.length,
      buyWinRate: buys.length ? (buyWins.length / buys.length) * 100 : 0,
      sellTotal: sells.length,
      sellWins: sellWins.length,
      sellWinRate: sells.length ? (sellWins.length / sells.length) * 100 : 0,
      profitFactor,
      expectancyR,
      totalReturnPct: eq - 100,
      maxDrawdownPct: maxDd,
      avgWinR,
      avgLossR,
      avgBars: closedTrades.length
        ? closedTrades.reduce((s, t) => s + t.barsHeld, 0) / closedTrades.length
        : 0,
      sharpe,
      halfKellyPct,
    },
    equity,
    triggers,
    monteCarlo,
    candlesCount: n,
    fromTime: candles[0].time,
    toTime: candles[n - 1].time,
  };
}
