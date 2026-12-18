import { describe, expect, it } from "vitest";
import { runMonteCarlo, runScalpBacktest } from "@/lib/quant/backtest";
import { calibrateAssetRegime } from "@/lib/quant/calibration";
import { buildCorrelationMatrix, pearson } from "@/lib/quant/correlation";
import type { Candle } from "@/lib/ta/types";
import { getAsset } from "@/lib/market/assets";

function trendingCandles(count: number, startPrice = 100, step = 0.4): Candle[] {
  const out: Candle[] = [];
  let p = startPrice;
  for (let i = 0; i < count; i++) {
    const cycle = i % 12;
    const delta = cycle === 9 || cycle === 10 ? -step * 2.1 : step * 1.15;
    const close = Math.max(10, p + delta);
    const open = p;
    const high = Math.max(open, close) + 0.65;
    const low = Math.min(open, close) - (cycle === 10 ? 1.15 : 0.55);
    out.push({
      time: 1700000000 + i * 900,
      open,
      high,
      low,
      close,
      volume: 1500 + (i % 7) * 200,
    });
    p = close;
  }
  return out;
}

describe("quant backtest, calibration, Monte Carlo & correlation", () => {
  it("automatically logs scalp trades with entry, stop, targets, and key reasons", () => {
    const candles = trendingCandles(260, 100, 0.35);
    const daily = trendingCandles(40, 90, 1.5).map((c, idx) => ({
      ...c,
      time: 1696000000 + idx * 86400,
    }));

    const res = runScalpBacktest(candles, daily, true, {
      tf: "15m",
      mode: "balanced",
      tpTarget: "tp1",
      feeBps: 1.5,
      riskPerTradePct: 1,
      usePullback: false,
      allowOverlap: false,
      maxHoldBars: 48,
    });

    expect(res.trades.length).toBeGreaterThan(0);
    for (const t of res.trades) {
      expect(["buy", "sell"]).toContain(t.side);
      expect(t.entry).toBeGreaterThan(0);
      expect(t.stop).toBeGreaterThan(0);
      expect(t.tp1).toBeGreaterThan(0);
      expect(t.tp2).toBeGreaterThan(0);
      expect(t.tp3).toBeGreaterThan(0);
      expect(t.reasons.length).toBeGreaterThan(0);
      if (t.side === "buy") {
        expect(t.stop).toBeLessThan(t.entry);
        expect(t.tp1).toBeGreaterThan(t.entry);
      } else {
        expect(t.stop).toBeGreaterThan(t.entry);
        expect(t.tp1).toBeLessThan(t.entry);
      }
    }
    expect(res.stats.winRate).toBeGreaterThanOrEqual(0);
    expect(res.stats.winRate).toBeLessThanOrEqual(100);
    expect(res.equity.length).toBeGreaterThan(1);

    const res5m = runScalpBacktest(
      candles.map((c, idx) => ({ ...c, time: 1700000000 + idx * 300 })),
      daily,
      true,
      {
        tf: "5m",
        mode: "scalp-fast",
        tpTarget: "tp1",
        feeBps: 1.5,
        riskPerTradePct: 1,
        usePullback: false,
        allowOverlap: false,
        maxHoldBars: 48,
      },
    );
    expect(res5m.trades.length).toBeGreaterThan(0);

    const res1m = runScalpBacktest(
      candles.map((c, idx) => ({ ...c, time: 1700000000 + idx * 60 })),
      daily,
      true,
      {
        tf: "1m",
        mode: "scalp-fast",
        tpTarget: "tp1",
        feeBps: 1.5,
        riskPerTradePct: 1,
        usePullback: false,
        allowOverlap: false,
        maxHoldBars: 60,
      },
    );
    expect(res1m.trades.length).toBeGreaterThan(0);
  });

  it("produces ordered Monte Carlo percentile outcomes", () => {
    const mc = runMonteCarlo([1.2, -1, 1.5, 0.9, -1, 1.1, 1.4, -1, 1.3], 1, 300);
    expect(mc.runs).toBe(300);
    expect(mc.p5Pct).toBeLessThanOrEqual(mc.p50Pct);
    expect(mc.p50Pct).toBeLessThanOrEqual(mc.p95Pct);
    expect(mc.probProfit).toBeGreaterThan(0);
  });

  it("calibrates regime probability and adaptive category weights", () => {
    const candles = trendingCandles(200, 100, 0.25);
    const cal = calibrateAssetRegime(candles, "15m", true);
    expect(cal).not.toBeNull();
    expect(cal!.calibratedTp1Prob).toBeGreaterThanOrEqual(0);
    expect(cal!.calibratedTp1Prob).toBeLessThanOrEqual(100);
    const sumW = cal!.weights.reduce((s, w) => s + w.adaptiveWeight, 0);
    expect(sumW).toBeGreaterThanOrEqual(95);
    expect(sumW).toBeLessThanOrEqual(105);
  });

  it("computes Pearson correlation and detects high-correlation clusters", () => {
    expect(pearson([1, 2, 3, 4, 5, 6, 7], [2, 4, 6, 8, 10, 12, 14])).toBeCloseTo(1, 4);
    expect(pearson([1, 2, 3, 4, 5, 6, 7], [14, 12, 10, 8, 6, 4, 2])).toBeCloseTo(-1, 4);

    const gold = getAsset("gold")!;
    const silver = getAsset("silver")!;
    const btc = getAsset("btc")!;
    const baseSpark = Array.from({ length: 24 }, (_, i) => 100 * Math.pow(1.01, i + (i % 3)));
    const inverseSpark = Array.from({ length: 24 }, (_, i) => 100 * Math.pow(0.99, i + (i % 3)));
    const mk = (asset: typeof gold, spark: number[]) => ({
      asset,
      spark,
    });

    const m = buildCorrelationMatrix([
      mk(gold, baseSpark),
      mk(silver, baseSpark),
      mk(btc, inverseSpark),
    ]);
    expect(m.assets.length).toBe(3);
    expect(m.matrix[0][1]).toBeGreaterThan(0.9);
    expect(m.highPairs.length).toBeGreaterThan(0);
  });
});
