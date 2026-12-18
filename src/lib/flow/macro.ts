// Macro liquidity engine: dollar, US yields, risk appetite and stablecoin supply, always read
// from DAILY data (macro moves slowly; lower timeframes use it as background context).
import { clamp, type Feat } from "./features";
import type { MacroContext } from "./types";

export type MacroFactor = { key: "D" | "Y" | "K" | "S"; label: string; score: number | null; text: string };

export type MacroState = {
  factors: Record<MacroFactor["key"], MacroFactor>;
  /** Approximate global liquidity, 0-100 (high = easier money). */
  liquidity: number | null;
  liquidityLabel: string;
  dxy: { price: number; chg20: number | null } | null;
  tnx: { yield: number; chg20bp: number | null } | null;
  vix: number | null;
  fng: { v: number; label: string; chg7: number | null } | null;
  stable: { usd: number; chg30: number | null } | null;
};

const last = (f: Feat | undefined, back = 0) => (f && f.n > back ? f.c[f.n - 1 - back] : NaN);
const z20 = (f: Feat) => {
  const i = f.n - 1;
  const a = f.atr[i];
  return i >= 20 && a > 0 ? (f.c[i] - f.c[i - 20]) / (a * Math.sqrt(20)) : 0;
};
const aboveEma = (f: Feat) => (f.c[f.n - 1] > f.ema50[f.n - 1] ? 1 : -1);

const FNG_FA: Record<string, string> = {
  "Extreme Fear": "ترس شدید",
  Fear: "ترس",
  Neutral: "خنثی",
  Greed: "طمع",
  "Extreme Greed": "طمع شدید",
};

export function macroState(daily: { dxy?: Feat | undefined; tnx?: Feat | undefined; vix?: Feat | undefined; spx?: Feat | undefined }, ctx: MacroContext | undefined): MacroState {
  const { dxy, tnx, vix, spx } = daily;
  let D: number | null = null;
  let Y: number | null = null;
  let K: number | null = null;
  let S: number | null = null;
  if (dxy && dxy.n > 60) D = clamp(50 + 12 * z20(dxy) + 8 * aboveEma(dxy), 5, 95);
  let chg20bp: number | null = null;
  if (tnx && tnx.n > 60) {
    chg20bp = (last(tnx) - last(tnx, 20)) * 100;
    Y = clamp(50 + 0.6 * chg20bp + 8 * aboveEma(tnx), 5, 95);
  }
  const vixNow = vix && vix.n ? last(vix) : NaN;
  if (spx && spx.n > 60) {
    const vixAdj = Number.isFinite(vixNow) ? clamp((vixNow - 18) * 1.5, -10, 20) : 0;
    K = clamp(50 + 10 * z20(spx) + 8 * aboveEma(spx) - vixAdj, 5, 95);
  }
  let stable: MacroState["stable"] = null;
  const st = ctx?.stablecoins ?? [];
  if (st.length > 31) {
    const now = st[st.length - 1].v;
    const then = st[st.length - 31].v;
    const chg30 = then > 0 ? (now / then - 1) * 100 : null;
    stable = { usd: now, chg30 };
    if (chg30 != null) S = clamp(50 + 10 * chg30, 5, 95);
  }
  const parts: [number | null, number][] = [
    [D, -0.4],
    [Y, -0.4],
    [S, 0.2],
  ];
  let liq = 50;
  let used = 0;
  for (const [x, w] of parts) {
    if (x == null) continue;
    liq += w * (x - 50);
    used++;
  }
  const liquidity = used ? clamp(liq * 1 + 0, 0, 100) : null;
  const liquidityLabel =
    liquidity == null ? "نامشخص" : liquidity >= 60 ? "رو به افزایش" : liquidity >= 45 ? "خنثی" : "رو به کاهش";

  const fngArr = ctx?.fng ?? [];
  const fng = fngArr.length
    ? {
        v: fngArr[fngArr.length - 1].v,
        label: FNG_FA[fngArr[fngArr.length - 1].label] ?? fngArr[fngArr.length - 1].label,
        chg7: fngArr.length > 7 ? fngArr[fngArr.length - 1].v - fngArr[fngArr.length - 8].v : null,
      }
    : null;

  const dir = (x: number | null, hi: string, lo: string, mid: string) => (x == null ? "داده در دسترس نیست" : x >= 58 ? hi : x <= 42 ? lo : mid);
  return {
    factors: {
      D: { key: "D", label: "قدرت دلار", score: D, text: dir(D, "دلار در حال تقویت", "دلار در حال تضعیف", "دلار بدون روند مشخص") },
      Y: { key: "Y", label: "بازده اوراق", score: Y, text: dir(Y, "بازده‌ها در حال افزایش (سخت‌تر شدن پول)", "بازده‌ها در حال کاهش (آسان‌تر شدن پول)", "بازده‌ها تقریباً ثابت") },
      K: { key: "K", label: "اشتهای ریسک", score: K, text: dir(K, "ریسک‌پذیری بالا (سهام قوی، VIX پایین)", "ریسک‌گریزی (سهام ضعیف یا VIX بالا)", "اشتهای ریسک متعادل") },
      S: { key: "S", label: "نقدینگی کریپتو (استیبل‌کوین)", score: S, text: dir(S, "عرضه استیبل‌کوین در حال رشد", "عرضه استیبل‌کوین در حال کاهش", "عرضه استیبل‌کوین ثابت") },
    },
    liquidity,
    liquidityLabel,
    dxy: dxy && dxy.n > 20 ? { price: last(dxy), chg20: (last(dxy) / last(dxy, 20) - 1) * 100 } : null,
    tnx: tnx && tnx.n ? { yield: last(tnx), chg20bp } : null,
    vix: Number.isFinite(vixNow) ? vixNow : null,
    fng,
    stable,
  };
}

/**
 * Assumed sensitivity of each market to the macro factors (dollar D, yields Y, risk appetite K,
 * stablecoins S). These relationships are a starting hypothesis and must be tested on data.
 */
const SENS: Record<string, Partial<Record<MacroFactor["key"], number>>> = {
  gold: { D: -0.5, Y: -0.35, K: -0.15 },
  silver: { D: -0.45, Y: -0.3, K: 0.15 },
  platinum: { D: -0.35, Y: -0.2, K: 0.35 },
  palladium: { D: -0.35, Y: -0.2, K: 0.35 },
  crypto: { D: -0.35, Y: -0.25, K: 0.35, S: 0.3 },
  indices: { D: -0.2, Y: -0.35, K: 0.5 },
  dxy: { Y: 0.5, K: -0.3 },
  eur: { Y: -0.4, K: 0.1 },
  jpy: { Y: -0.5, K: -0.35 },
  chf: { Y: -0.35, K: -0.35 },
  oil: { D: -0.3, K: 0.45 },
  natgas: { D: -0.15, K: 0.15 },
  bonds: { Y: -0.7, K: -0.25 },
  copper: { D: -0.3, K: 0.5 },
  grains: { D: -0.35, K: 0.1 },
};

export function sensitivityFor(id: string, sector: string) {
  if (SENS[id]) return SENS[id];
  if (sector === "crypto") return SENS["crypto"];
  if (sector === "indices") return SENS["indices"];
  if (sector === "bonds") return SENS["bonds"];
  if (id === "wheat" || id === "corn") return SENS["grains"];
  return {};
}

/** L (0-100): how supportive today's macro backdrop is for this market. */
export function liquidityScore(id: string, sector: string, m: MacroState): number | null {
  const s = sensitivityFor(id, sector);
  let x = 50;
  let used = 0;
  for (const [k, w] of Object.entries(s) as [MacroFactor["key"], number][]) {
    const f = m.factors[k].score;
    if (f == null) continue;
    x += 1.2 * w * (f - 50);
    used++;
  }
  return used ? clamp(x) : null;
}
