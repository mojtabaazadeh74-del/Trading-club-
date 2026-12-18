// Dynamic cross-asset Pearson correlation matrix & portfolio cluster risk diagnostics.
import type { MarketFlow } from "@/lib/flow/engine";

export type CorrelationMatrix = {
  assets: { id: string; short: string; name: string }[];
  matrix: number[][];
  highPairs: { a: string; b: string; corr: number }[];
  diversificationScore: number;
};

export function pearson(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 6) return 0;
  const xs = a.slice(-n);
  const ys = b.slice(-n);
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += xs[i];
    my += ys[i];
  }
  mx /= n;
  my /= n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const vx = xs[i] - mx;
    const vy = ys[i] - my;
    num += vx * vy;
    dx += vx * vx;
    dy += vy * vy;
  }
  const den = Math.sqrt(dx * dy);
  return den > 0 ? Math.max(-1, Math.min(1, num / den)) : 0;
}

function logReturns(prices: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    const prev = prices[i - 1];
    const cur = prices[i];
    if (prev > 0 && cur > 0) out.push(Math.log(cur / prev));
  }
  return out;
}

const KEY_PORTFOLIO_IDS = ["gold", "silver", "btc", "eth", "sol", "spx", "dxy", "oil", "eur"];

export type CorrelationInput = Pick<MarketFlow, "asset" | "spark">;

export function buildCorrelationMatrix(markets: CorrelationInput[]): CorrelationMatrix {
  const selected = KEY_PORTFOLIO_IDS.map((id) => markets.find((m) => m.asset.id === id)).filter(
    (m): m is CorrelationInput => !!m && m.spark.length >= 10,
  );

  const returnsMap = selected.map((m) => logReturns(m.spark));
  const len = selected.length;
  const matrix: number[][] = Array.from({ length: len }, () => Array(len).fill(0));
  const highPairs: { a: string; b: string; corr: number }[] = [];
  let sumAbs = 0;
  let pairCount = 0;

  for (let i = 0; i < len; i++) {
    matrix[i][i] = 1;
    for (let j = i + 1; j < len; j++) {
      const c = Number(pearson(returnsMap[i], returnsMap[j]).toFixed(2));
      matrix[i][j] = c;
      matrix[j][i] = c;
      sumAbs += Math.abs(c);
      pairCount += 1;
      if (Math.abs(c) >= 0.65) {
        highPairs.push({
          a: selected[i].asset.name,
          b: selected[j].asset.name,
          corr: c,
        });
      }
    }
  }

  highPairs.sort((x, y) => Math.abs(y.corr) - Math.abs(x.corr));
  const avgAbsCorr = pairCount ? sumAbs / pairCount : 0;
  const diversificationScore = Math.round((1 - avgAbsCorr) * 100);

  return {
    assets: selected.map((m) => ({ id: m.asset.id, short: m.asset.short, name: m.asset.name })),
    matrix,
    highPairs: highPairs.slice(0, 8),
    diversificationScore,
  };
}
