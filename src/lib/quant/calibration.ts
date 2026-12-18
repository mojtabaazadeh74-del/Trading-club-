// Adaptive ML-style regime calibration & Bayesian-shrunk TP1-before-SL probability estimator.
import { analyze, BASE_WEIGHTS, CAT_LABEL, type CatKey, type RegimeType } from "@/lib/ta/signal";
import type { Candle, ScalpTimeframe } from "@/lib/ta/types";

export type CalibratedWeight = {
  key: CatKey;
  label: string;
  baseWeight: number;
  adaptiveWeight: number;
  hitRate: number;
  samples: number;
};

export type RegimeCalibration = {
  regime: RegimeType;
  regimeLabel: string;
  sampleCount: number;
  regimeSamples: number;
  calibratedTp1Prob: number;
  priorProb: number;
  confidenceLabel: string;
  weights: CalibratedWeight[];
  adaptiveBias: number;
  rawBias: number;
};

const PRIOR_SHRINK = 8;

export function calibrateAssetRegime(
  candles: Candle[],
  tf: ScalpTimeframe,
  hasVolume: boolean,
): RegimeCalibration | null {
  if (candles.length < 95) return null;

  const latest = analyze(candles.slice(-200), tf, null, { hasVolume, vwapAnchor: null });
  const targetRegime = latest.regime.type;
  const catStats: Record<CatKey, { hits: number; total: number }> = {
    ma: { hits: 0, total: 0 },
    momentum: { hits: 0, total: 0 },
    pivots: { hits: 0, total: 0 },
    trend: { hits: 0, total: 0 },
    volume: { hits: 0, total: 0 },
    pa: { hits: 0, total: 0 },
  };

  let regimeHits = 0;
  let regimeTotal = 0;
  let allHits = 0;
  let allTotal = 0;

  // Evaluate closed historical bars causally (sampling step to keep computation under 25ms)
  const start = Math.max(60, candles.length - 220);
  const end = candles.length - 16;
  const step = Math.max(1, Math.floor((end - start) / 65));

  for (let i = start; i < end; i += step) {
    const window = candles.slice(Math.max(0, i - 179), i + 1);
    const snap = analyze(window, tf, null, { hasVolume, vwapAnchor: null });
    const entry = candles[i].close;
    const atr = Math.max(snap.regime.atr, entry * 0.001);
    const dir = snap.bias >= 0 ? 1 : -1;

    // 1.25 ATR TP vs 1.0 ATR SL over next 16 bars
    const tp = entry + dir * 1.25 * atr;
    const sl = entry - dir * 1.0 * atr;
    let won = false;
    let resolved = false;
    for (let j = i + 1; j <= Math.min(candles.length - 1, i + 16); j++) {
      const b = candles[j];
      const hitSl = dir === 1 ? b.low <= sl : b.high >= sl;
      const hitTp = dir === 1 ? b.high >= tp : b.low <= tp;
      if (hitSl) {
        won = false;
        resolved = true;
        break;
      }
      if (hitTp) {
        won = true;
        resolved = true;
        break;
      }
    }
    if (!resolved) {
      won = (candles[Math.min(candles.length - 1, i + 16)].close - entry) * dir > 0;
    }

    allTotal += 1;
    if (won) allHits += 1;

    const inSameRegime = snap.regime.type === targetRegime;
    if (inSameRegime && Math.abs(snap.bias) >= 20) {
      regimeTotal += 1;
      if (won) regimeHits += 1;
    }

    // Score each category's directional call independently
    for (const cat of snap.categories) {
      if (!cat.available || Math.abs(cat.score) < 0.08) continue;
      const catDir = cat.score > 0 ? 1 : -1;
      const catWon = catDir === dir ? won : !won;
      const weight = inSameRegime ? 1.5 : 1;
      catStats[cat.key].total += weight;
      if (catWon) catStats[cat.key].hits += weight;
    }
  }

  const prior = allTotal ? allHits / allTotal : 0.5;
  const posterior = (regimeHits + PRIOR_SHRINK * prior) / (regimeTotal + PRIOR_SHRINK);
  const calibratedTp1Prob = Math.round(posterior * 100);

  const keys = Object.keys(BASE_WEIGHTS) as CatKey[];
  const rawAdaptive = new Map<CatKey, number>();
  let totalW = 0;

  for (const k of keys) {
    const st = catStats[k];
    const shrunkAcc = (st.hits + 4 * 0.5) / (st.total + 4);
    const edgeMultiplier = Math.max(0.45, Math.min(1.65, 0.5 + (shrunkAcc - 0.35) * 2.4));
    const cat = latest.categories.find((c) => c.key === k);
    const base = cat?.available ? BASE_WEIGHTS[k] : 0;
    const adj = base * edgeMultiplier;
    rawAdaptive.set(k, adj);
    totalW += adj;
  }

  let adaptiveBias = 0;
  const weights: CalibratedWeight[] = keys.map((k) => {
    const st = catStats[k];
    const cat = latest.categories.find((c) => c.key === k);
    const adaptiveWeight = totalW > 0 ? ((rawAdaptive.get(k) ?? 0) / totalW) * 100 : 0;
    if (cat?.available) {
      adaptiveBias += cat.score * adaptiveWeight;
    }
    return {
      key: k,
      label: CAT_LABEL[k],
      baseWeight: cat?.weight ?? 0,
      adaptiveWeight: Math.round(adaptiveWeight),
      hitRate: st.total > 0 ? Math.round((st.hits / st.total) * 100) : 50,
      samples: Math.round(st.total),
    };
  });

  const confidenceLabel =
    regimeTotal >= 18 ? "اطمینان آماری بالا" : regimeTotal >= 8 ? "اطمینان متوسط" : "نمونه محدود";

  return {
    regime: targetRegime,
    regimeLabel: latest.regime.label,
    sampleCount: allTotal,
    regimeSamples: regimeTotal,
    calibratedTp1Prob,
    priorProb: Math.round(prior * 100),
    confidenceLabel,
    weights,
    adaptiveBias: Math.round(Math.max(-100, Math.min(100, adaptiveBias))),
    rawBias: latest.bias,
  };
}
