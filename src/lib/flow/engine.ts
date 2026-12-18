// Money Flow Intelligence Engine: combines features, relative strength, macro liquidity,
// cycle phases, false-breakout checks and historical base rates for every market at once.
import type { Timeframe } from "@/lib/ta/types";
import { ASSETS, SECTORS, type Asset } from "@/lib/market/assets";
import { WARMUP, clamp, features, type Feat } from "./features";
import { pairRatios, relativeStrength, type PairResult } from "./strength";
import { liquidityScore, macroState, type MacroState } from "./macro";
import {
  PHASE_META,
  barView,
  facts,
  mfis,
  mfisBand,
  opportunity,
  opportunityCore,
  phaseScores,
  pickPhase,
  type BarView,
  type Fact,
  type Phase,
  type Scores,
} from "./cycle";
import type { CotMap, CotRow, Derivatives, FlowSeries, MacroContext } from "./types";

export type CheckStatus = "pass" | "fail" | "na";
export type Check = { label: string; status: CheckStatus; note: string };
export type BreakoutReport = {
  dir: 1 | -1;
  level: number;
  age: number;
  checks: Check[];
  risk: number;
  verdict: string;
};

export type Probability = { p: number; n: number; base: number; horizon: number };
export type RadarBucket = "active" | "arming" | "notReady";

export type MarketFlow = {
  asset: Asset;
  source: string;
  price: number;
  change: number | null;
  spark: number[];
  scores: Scores;
  mfis: number | null;
  band: ReturnType<typeof mfisBand>;
  phase: Phase;
  phaseConf: number;
  phaseAge: number;
  phaseScores: Record<Phase, number>;
  facts: Fact[];
  dR: number | null;
  opportunity: number;
  prob: Probability | null;
  breakout: BreakoutReport | null;
  flow: "in" | "out" | "neutral";
  unconfirmedRise: boolean;
  radar: RadarBucket;
  narrative: string;
  levels: { res: number; sup: number; atr: number; ema50: number };
  scenarios: { bull: string; bear: string; invalidation: string };
  cot: { index: number; change4w: number; date: number } | null;
  deriv: { funding: number | null; oiChange: number | null } | null;
};

export type SectorFlow = { id: string; title: string; R: number; dR: number; F: number | null; members: string[] };

export type FlowResult = {
  tf: Timeframe;
  markets: MarketFlow[];
  pairs: PairResult[];
  macro: MacroState;
  sectors: SectorFlow[];
  rotation: { into: SectorFlow[]; outOf: SectorFlow[] };
  report: string[];
  loaded: number;
  total: number;
};

export type FlowInput = {
  tf: Timeframe;
  series: FlowSeries[];
  macroDaily: { dxy?: FlowSeries | undefined; tnx?: FlowSeries | undefined; vix?: FlowSeries | undefined; spx?: FlowSeries | undefined };
  ctx?: MacroContext | undefined;
  cot?: CotMap | undefined;
  deriv?: Record<string, Derivatives | undefined>;
};

const HORIZON = 20;
const UP_ATR = 2;
const STOP_ATR = 1.5;
const fa = (x: number, d = 0) => x.toLocaleString("fa-IR", { maximumFractionDigits: d, minimumFractionDigits: d });

function cotFlow(rows: CotRow[] | undefined) {
  if (!rows || rows.length < 10) return null;
  const nets = rows.map((r) => r.net);
  const min = Math.min(...nets);
  const max = Math.max(...nets);
  const lastR = rows[rows.length - 1];
  const prev = rows[rows.length - 5];
  const change4w = lastR.oi > 0 ? (lastR.net - prev.net) / lastR.oi : 0;
  return { index: max > min ? ((lastR.net - min) / (max - min)) * 100 : 50, change4w, date: lastR.t, flow: clamp(50 + 600 * change4w, 10, 90) };
}

function derivSummary(d: Derivatives | undefined) {
  if (!d || (!d.funding.length && !d.oi.length)) return null;
  const funding = d.funding.length ? d.funding.slice(-3).reduce((s, x) => s + x.v, 0) / Math.min(3, d.funding.length) : null;
  let oiChange: number | null = null;
  if (d.oi.length > 6) {
    const now = d.oi[d.oi.length - 1].oi;
    const back = d.oi[Math.max(0, d.oi.length - 25)].oi;
    oiChange = back > 0 ? (now / back - 1) * 100 : null;
  }
  return { funding, oiChange };
}

function falseBreakout(
  f: Feat,
  i: number,
  b: BarView,
  L: number | null,
  sectorDR: number,
  deriv: ReturnType<typeof derivSummary>,
  isCrypto: boolean,
): BreakoutReport | null {
  const up = f.breakUp[i];
  const dn = f.breakDn[i];
  if (up < 0 && dn < 0) return null;
  const dir: 1 | -1 = up >= 0 && (dn < 0 || up >= dn) ? 1 : -1;
  const j = dir === 1 ? up : dn;
  const level = dir === 1 ? f.hiPrev[j] : f.loPrev[j];
  const checks: { c: Check; w: number }[] = [];
  const add = (label: string, status: CheckStatus, note: string, w = 1) => checks.push({ c: { label, status, note }, w });
  const side = dir === 1 ? "صعودی" : "نزولی";

  // 1. spot volume on the breakout
  if (f.relVol && Number.isFinite(f.relVol[i])) {
    const rv = f.relVol[i];
    add("حجم اسپات", rv >= 1.3 ? "pass" : "fail", `حجم ${fa(rv, 1)} برابر میانگین`);
  } else add("حجم اسپات", "na", "منبع قیمت حجم واقعی ندارد");
  // 2. capital flow
  if (b.F != null) {
    const ok = dir === 1 ? b.F >= 55 : b.F <= 45;
    add("جریان سرمایه (CMF/OBV)", ok ? "pass" : "fail", `F = ${fa(b.F)}`);
  } else add("جریان سرمایه (CMF/OBV)", "na", "بدون داده حجم");
  // 3. relative strength
  if (b.dR != null) add("قدرت نسبی", (dir === 1 ? b.dR > 0 : b.dR < 0) ? "pass" : "fail", `تغییر R در ۱۰ کندل: ${fa(b.dR)}`);
  // 4. held beyond the level
  const held = dir === 1 ? f.c[i] > level : f.c[i] < level;
  add("تثبیت پس از شکست", held ? "pass" : "fail", held ? `قیمت هنوز ${dir === 1 ? "بالای" : "زیر"} سطح ${fa(level, 2)} است` : "قیمت به داخل محدوده برگشته", 2);
  // 5. breakout candle quality
  const rng = f.h[j] - f.l[j];
  const pos = rng > 0 ? (f.c[j] - f.l[j]) / rng : 0.5;
  const strong = dir === 1 ? pos >= 0.6 : pos <= 0.4;
  add("کیفیت کندل شکست", strong ? "pass" : "fail", strong ? "بسته شدن نزدیک انتهای کندل" : "سایه بلند خلاف جهت (پس‌زدن)");
  // 6. momentum / divergence
  const div = dir === 1 ? f.bearDiv.slice(Math.max(0, i - 5), i + 1).some(Boolean) : f.bullDiv.slice(Math.max(0, i - 5), i + 1).some(Boolean);
  add("مومنتوم بدون واگرایی", div ? "fail" : "pass", div ? `واگرایی ${dir === 1 ? "منفی" : "مثبت"} RSI` : `RSI ${fa(f.rsi[i])}`);
  // 7. rotation into the sector
  add("چرخش سرمایه به این گروه", (dir === 1 ? sectorDR > 0 : sectorDR < 0) ? "pass" : "fail", `میانگین تغییر قدرت نسبی گروه: ${fa(sectorDR)}`);
  // 8. macro
  if (L != null) add("نقدینگی کلان", (dir === 1 ? L >= 50 : L <= 50) ? "pass" : "fail", `L = ${fa(L)}`);
  // 9-10. crypto derivatives
  if (isCrypto) {
    if (deriv?.oiChange != null) {
      const rv = f.relVol?.[i] ?? 1;
      const leverage = deriv.oiChange > 8 && rv < 1.2;
      add("Open Interest", leverage ? "fail" : "pass", `تغییر OI: ${fa(deriv.oiChange, 1)}٪${leverage ? " — رشد اهرمی بدون حجم اسپات" : ""}`);
    } else add("Open Interest", "na", "داده OKX در دسترس نیست");
    if (deriv?.funding != null) {
      const fr = deriv.funding * 100;
      const crowded = dir === 1 ? deriv.funding > 0.0003 : deriv.funding < -0.0003;
      add("Funding Rate", crowded ? "fail" : "pass", `${fa(fr, 4)}٪ در هر ۸ ساعت${crowded ? " — شلوغی معامله‌گران اهرمی" : ""}`);
    } else add("Funding Rate", "na", "داده OKX در دسترس نیست");
  }
  add("ورود سرمایه ETF", "na", "منبع رایگان و معتبر برای جریان روزانه ETF وجود ندارد");

  let fail = 0;
  let total = 0;
  for (const { c, w } of checks) {
    if (c.status === "na") continue;
    total += w;
    if (c.status === "fail") fail += w;
  }
  const risk = total ? Math.round((100 * fail) / total) : 50;
  const verdict =
    risk >= 55
      ? `هشدار: احتمال شکست کاذب ${side} افزایش یافته است.`
      : risk >= 35
        ? `شکست ${side} تأیید ناقص دارد؛ احتیاط کنید.`
        : `شکست ${side} تأییدهای قیمت و حجم بیشتری دارد؛ قطعی نیست.`;
  return { dir, level, age: i - j, checks: checks.map((x) => x.c), risk, verdict };
}

function successAt(f: Feat, i: number): boolean | null {
  if (i + HORIZON >= f.n) return null;
  const a = f.atr[i];
  if (!(a > 0)) return null;
  const target = f.c[i] + UP_ATR * a;
  const stop = f.c[i] - STOP_ATR * a;
  for (let j = i + 1; j <= i + HORIZON; j++) {
    if (f.l[j] <= stop) return false;
    if (f.h[j] >= target) return true;
  }
  return false;
}

const bucketOf = (x: number) => Math.min(4, Math.floor(x / 20));

function narrativeFor(m: Omit<MarketFlow, "narrative" | "scenarios" | "radar">): string {
  const n = m.asset.name;
  const dR = m.dR ?? 0;
  switch (m.phase) {
    case "accumulation":
      return dR > 0
        ? `${n} در مرحله انباشت قرار دارد و قدرت نسبی آن رو به بهبود است؛ احتمال ورود به مرحله شروع حرکت افزایش یافته.`
        : `${n} در محدوده انباشت است اما هنوز بهبود قدرت نسبی دیده نمی‌شود.`;
    case "expansion":
      return m.breakout && m.breakout.risk >= 55
        ? `${n} از محدوده خارج شده، اما جریان سرمایه و قدرت نسبی تأیید کافی نمی‌دهند؛ احتمال شکست کاذب بالاست.`
        : `${n} حرکت تازه‌ای را آغاز کرده؛ تأییدهای قیمت و حجم، جایگزین شواهد جریان سرمایه واقعی نیستند.`;
    case "trend":
      return (m.scores.F ?? 55) >= 50 && dR >= -3
        ? `${n} در روند اصلی است و نشانه‌های حجمی هنوز از آن حمایت می‌کنند.`
        : `${n} در روند است اما جریان سرمایه یا قدرت نسبی در حال ضعیف شدن است.`;
    case "distribution":
      return `${n} نشانه‌های توزیع دارد: قیمت بالاست اما قدرت نسبی و جریان سرمایه کاهش یافته؛ احتمال اصلاح بیشتر شده.`;
    case "markdown":
      return dR > 3
        ? `${n} هنوز در روند نزولی است، اما قدرت نسبی کمی بهتر شده؛ برای چرخه صعودی هنوز تأیید کافی ندارد.`
        : `${n} هنوز تأیید کافی برای شروع چرخه صعودی ندارد؛ نشانه‌های ضعف قیمت و حجم دیده می‌شود.`;
    default:
      return `${n} در رنج است و نشانه روشنی از ورود یا خروج سرمایه ندارد.`;
  }
}

function scenarios(m: Pick<MarketFlow, "phase" | "levels" | "asset">) {
  const d = m.asset.decimals;
  const p = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: Math.min(d, 2) });
  const { res, sup, atr, ema50 } = m.levels;
  const bull = `تثبیت بالای ${p(res)} با افزایش حجم و قدرت نسبی ← اهداف ${p(res + 1.5 * atr)} و ${p(res + 3 * atr)}`;
  const bear = `شکست و تثبیت زیر ${p(sup)} ← اهداف ${p(sup - 1.5 * atr)} و ${p(sup - 3 * atr)}`;
  const inv: Record<Phase, string> = {
    accumulation: `بسته شدن زیر ${p(sup - 0.5 * atr)} فرضیه انباشت را باطل می‌کند.`,
    expansion: `برگشت و بسته شدن داخل محدوده (زیر ${p(res)}) یعنی شکست کاذب.`,
    trend: `بسته شدن زیر EMA50 (${p(ema50)}) همراه با افت قدرت نسبی، روند را زیر سؤال می‌برد.`,
    distribution: `سقف جدید بالای ${p(res)} با بهبود جریان سرمایه، فرضیه توزیع را باطل می‌کند.`,
    markdown: `بسته شدن بالای EMA50 (${p(ema50)}) با بهبود قدرت نسبی، پایان افت را نشان می‌دهد.`,
    range: `خروج از ${p(sup)} تا ${p(res)} با حجم، جهت بعدی را مشخص می‌کند.`,
  };
  return { bull, bear, invalidation: inv[m.phase] };
}

export function computeFlow(input: FlowInput): FlowResult {
  const { tf } = input;
  const feats = input.series.filter((s) => s.t.length > WARMUP + 5).map(features);
  const byId = new Map(feats.map((f) => [f.id, f]));
  const R = relativeStrength(feats, tf);
  const daily = (s?: FlowSeries) => (s && s.t.length > 60 ? features(s) : undefined);
  const macro = macroState(
    {
      dxy: daily(input.macroDaily.dxy),
      tnx: daily(input.macroDaily.tnx),
      vix: daily(input.macroDaily.vix),
      spx: daily(input.macroDaily.spx),
    },
    input.ctx,
  );
  const useCot = tf === "1d" || tf === "1w";

  // Final F per market (volume flow, blended with COT on daily/weekly)
  const assets = new Map(ASSETS.map((a) => [a.id as string, a]));
  const finalF = new Map<string, number[] | null>();
  const cotInfo = new Map<string, ReturnType<typeof cotFlow>>();
  for (const f of feats) {
    const cf = cotFlow(input.cot?.[f.id]);
    cotInfo.set(f.id, cf);
    if (useCot && cf) {
      // COT is weekly: it shifts the latest bars' flow, history keeps volume-only flow
      const arr = f.F ? f.F.slice() : new Array<number>(f.n).fill(NaN);
      const k = f.n - 1;
      arr[k] = f.F && Number.isFinite(f.F[k]) ? 0.7 * f.F[k] + 0.3 * cf.flow : cf.flow;
      finalF.set(f.id, arr);
    } else finalF.set(f.id, f.F);
  }

  // Historical outcomes pooled by (phase, opportunity bucket)
  type Tally = { s: number; n: number };
  const own = new Map<string, Map<string, Tally>>();
  const sec = new Map<string, Map<string, Tally>>();
  const glob = new Map<string, Tally>();
  let baseS = 0;
  let baseN = 0;
  const bump = (m: Map<string, Tally>, key: string, ok: boolean) => {
    const t = m.get(key) ?? { s: 0, n: 0 };
    t.n++;
    if (ok) t.s++;
    m.set(key, t);
  };
  for (const f of feats) {
    const a = assets.get(f.id);
    if (!a) continue;
    const Rf = (R.get(f.id) ?? []);
    const om = new Map<string, Tally>();
    own.set(f.id, om);
    const sm = sec.get(a.sector) ?? new Map<string, Tally>();
    sec.set(a.sector, sm);
    for (let i = WARMUP + 10; i < f.n - HORIZON; i++) {
      const ok = successAt(f, i);
      if (ok == null) continue;
      const b = barView(f, i, Rf, f.F);
      const { phase } = pickPhase(phaseScores(f, i, b));
      const key = `${phase}:${bucketOf(opportunityCore(phase, b))}`;
      bump(om, key, ok);
      bump(sm, key, ok);
      bump(glob, key, ok);
      baseN++;
      if (ok) baseS++;
    }
  }
  const base = baseN ? baseS / baseN : 0.35;
  const probability = (id: string, sector: string, key: string): Probability | null => {
    const g = glob.get(key);
    const pG = g && g.n ? (g.s + 10 * base) / (g.n + 10) : base;
    const s = sec.get(sector)?.get(key);
    const pS = s && s.n ? (s.s + 20 * pG) / (s.n + 20) : pG;
    const o = own.get(id)?.get(key);
    const p = o && o.n ? (o.s + 20 * pS) / (o.n + 20) : pS;
    const n = o?.n ?? 0;
    if (!g || (o?.n ?? 0) < 30) return null;
    return { p: Math.round(p * 100), n, base: Math.round(base * 100), horizon: HORIZON };
  };

  // Sector rotation (needs per-market R first)
  const partial = feats
    .map((f) => {
      const a = assets.get(f.id);
      if (!a) return null;
      const i = f.n - 1;
      const b = barView(f, i, (R.get(f.id) ?? []), finalF.get(f.id) ?? null);
      return { f, a, i, b };
    })
    .filter((x): x is NonNullable<typeof x> => x != null);

  const sectors: SectorFlow[] = SECTORS.map((s) => {
    const mem = partial.filter((p) => p.a.sector === s.id && p.b.R != null);
    const avg = (xs: number[]) => (xs.length ? xs.reduce((u, v) => u + v, 0) / xs.length : 0);
    const fs = mem.map((p) => p.b.F).filter((x): x is number => x != null);
    return {
      id: s.id,
      title: s.title,
      R: Math.round(avg(mem.map((p) => (p.b.R ?? 50)))),
      dR: Math.round(avg(mem.map((p) => p.b.dR ?? 0))),
      F: fs.length ? Math.round(avg(fs)) : null,
      members: mem.map((p) => p.a.id),
    };
  }).filter((s) => s.members.length);

  const markets: MarketFlow[] = partial.map(({ f, a, i, b }) => {
    const L = liquidityScore(a.id, a.sector, macro);
    const cf = cotInfo.get(f.id) ?? null;
    const scores: Scores = {
      F: b.F,
      R: b.R,
      M: b.M,
      V: b.V,
      T: Number.isFinite(f.T[i]) ? f.T[i] : null,
      L,
    };
    const ps = phaseScores(f, i, b);
    const { phase, conf } = pickPhase(ps);
    let phaseAge = 1;
    for (let j = i - 1; j >= Math.max(WARMUP, i - 20); j--) {
      const previous = barView(f, j, R.get(f.id) ?? [], finalF.get(f.id) ?? null);
      if (pickPhase(phaseScores(f, j, previous)).phase !== phase) break;
      phaseAge++;
    }
    const core = opportunityCore(phase, b);
    const sectorDR = sectors.find((s) => s.id === a.sector)?.dR ?? 0;
    const ds = a.kind === "crypto" ? derivSummary(input.deriv?.[a.id]) : null;
    const breakout = falseBreakout(f, i, b, L, sectorDR, ds, a.kind === "crypto");
    const opp = opportunity(core, L, breakout && breakout.dir === 1 ? breakout.risk : null);
    const score = mfis(scores);
    const back = Math.max(0, i - 20);
    const change = f.c[back] > 0 ? (f.c[i] / f.c[back] - 1) * 100 : null;
    const fIn = b.F == null || b.F >= 58;
    const fOut = b.F == null || b.F <= 42;
    const flow: MarketFlow["flow"] =
      fIn && (b.dR ?? 0) > 0 && (b.R ?? 0) >= 50 ? "in" : (fOut && (b.dR ?? 0) < 0) || ((b.R ?? 50) < 35 && (b.dR ?? 0) < 0) ? "out" : "neutral";
    const base: Omit<MarketFlow, "narrative" | "scenarios" | "radar"> = {
      asset: a,
      source: input.series.find((s) => s.id === a.id)?.source ?? "",
      price: f.c[i],
      change,
      spark: f.c.slice(-60),
      scores,
      mfis: score,
      band: mfisBand(score),
      phase,
      phaseConf: conf,
      phaseAge,
      phaseScores: ps,
      facts: facts(f, i, b),
      dR: b.dR,
      opportunity: opp,
      prob: probability(a.id, a.sector, `${phase}:${bucketOf(core)}`),
      breakout,
      flow,
      unconfirmedRise: (change ?? 0) > 0 && ((b.dR ?? 0) < 0 || (b.F != null && b.F < 50)),
      levels: { res: f.hiPrev[i], sup: f.loPrev[i], atr: f.atr[i], ema50: f.ema50[i] },
      cot: cf ? { index: Math.round(cf.index), change4w: cf.change4w * 100, date: cf.date } : null,
      deriv: ds,
    };
    const active = (phase === "expansion" || phase === "trend") && (score ?? 0) >= 60 && (b.R ?? 0) >= 55 && !(breakout && breakout.risk >= 55);
    const arming =
      !active &&
      ((phase === "accumulation" && (b.dR ?? 0) > 0) ||
        phase === "expansion" ||
        (phase === "range" && (b.dR ?? 0) > 5 && (b.F == null || b.F >= 55)));
    return { ...base, radar: active ? "active" : arming ? "arming" : "notReady", narrative: narrativeFor(base), scenarios: scenarios(base) };
  });

  const ranked = [...sectors].sort((x, y) => y.dR - x.dR);
  const rotation = { into: ranked.filter((s) => s.dR > 0).slice(0, 2), outOf: ranked.filter((s) => s.dR < 0).slice(-2).reverse() };

  const report: string[] = [];
  const act = markets.filter((m) => m.radar === "active").sort((x, y) => (y.mfis ?? 0) - (x.mfis ?? 0));
  const arm = markets.filter((m) => m.radar === "arming").sort((x, y) => y.opportunity - x.opportunity);
  if (macro.liquidity != null) report.push(`نقدینگی جهانی (تقریبی): ${macro.liquidityLabel} — ${macro.factors.D.text}، ${macro.factors.Y.text}.`);
  if (rotation.into.length) report.push(`قدرت نسبی در حال بهبود در ${rotation.into.map((s) => s.title).join(" و ")} می‌چرخد.`);
  if (rotation.outOf.length) report.push(`افت قدرت نسبی در ${rotation.outOf.map((s) => s.title).join(" و ")}.`);
  if (act.length) report.push(`چرخه فعال: ${act.slice(0, 4).map((m) => m.asset.name).join("، ")}.`);
  if (arm.length) report.push(`در آستانه فعال شدن: ${arm.slice(0, 4).map((m) => m.asset.name).join("، ")}.`);
  const fakes = markets.filter((m) => m.breakout && m.breakout.risk >= 55);
  if (fakes.length) report.push(`احتمال شکست کاذب: ${fakes.map((m) => m.asset.name).join("، ")}.`);

  return {
    tf,
    markets,
    pairs: pairRatios(byId, tf),
    macro,
    sectors,
    rotation,
    report,
    loaded: input.series.length,
    total: ASSETS.length,
  };
}

export { PHASE_META };
