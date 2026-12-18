// Market Cycle Engine: classifies each bar into a money-cycle phase, plus the separate
// cycle score (MFIS) and trading-opportunity score.
import { clamp, type Feat } from "./features";

export type Phase = "accumulation" | "expansion" | "trend" | "distribution" | "markdown" | "range";

export const PHASE_META: Record<Phase, { fa: string; en: string; tone: "bull" | "bear" | "neutral" | "caution"; blurb: string }> = {
  accumulation: { fa: "انباشت", en: "Accumulation", tone: "caution", blurb: "قیمت هنوز حرکت اصلی نکرده اما نشانه‌های ورود سرمایه دیده می‌شود" },
  expansion: { fa: "شروع حرکت", en: "Early Expansion", tone: "bull", blurb: "خروج از محدوده با تأیید قدرت نسبی و حجم" },
  trend: { fa: "روند اصلی", en: "Trend", tone: "bull", blurb: "روند مشخص و جریان سرمایه همچنان حامی" },
  distribution: { fa: "توزیع", en: "Distribution", tone: "bear", blurb: "قیمت بالاست اما قدرت نسبی و جریان سرمایه ضعیف می‌شود" },
  markdown: { fa: "افت / خروج سرمایه", en: "Markdown", tone: "bear", blurb: "روند نزولی و خروج سرمایه" },
  range: { fa: "رنج بی‌جهت", en: "Range", tone: "neutral", blurb: "نشانه روشنی از ورود یا خروج سرمایه نیست" },
};

/** Money Flow Intelligence Score weights (starting point; to be tuned with backtests). */
export const MFIS_WEIGHTS = { F: 25, R: 20, M: 20, V: 15, T: 10, L: 10 } as const;
export type ScoreKey = keyof typeof MFIS_WEIGHTS;
export type Scores = Record<ScoreKey, number | null>;

export const SCORE_LABEL: Record<ScoreKey, string> = {
  F: "نشانه جریان حجمی",
  R: "قدرت نسبی",
  M: "مومنتوم",
  V: "حجم معاملات",
  T: "تکنیکال",
  L: "شرایط کلان · برآورد",
};

/** Weighted average of the available components; missing ones have their weight redistributed. */
export function mfis(s: Scores): number | null {
  let sum = 0;
  let w = 0;
  for (const k of Object.keys(MFIS_WEIGHTS) as ScoreKey[]) {
    const v = s[k];
    if (v == null || !Number.isFinite(v)) continue;
    sum += v * MFIS_WEIGHTS[k];
    w += MFIS_WEIGHTS[k];
  }
  return w ? Math.round(sum / w) : null;
}

export function mfisBand(x: number | null): { fa: string; tone: "bull" | "bear" | "neutral" } {
  if (x == null) return { fa: "نامشخص", tone: "neutral" };
  if (x >= 80) return { fa: "قدرت بسیار بالا", tone: "bull" };
  if (x >= 60) return { fa: "قدرت", tone: "bull" };
  if (x >= 40) return { fa: "خنثی", tone: "neutral" };
  if (x >= 20) return { fa: "ضعف", tone: "bear" };
  return { fa: "ضعف شدید", tone: "bear" };
}

const num = (x: number | null | undefined) => (x != null && Number.isFinite(x) ? x : null);

export type BarView = {
  R: number | null;
  dR: number | null;
  F: number | null;
  dF: number | null;
  M: number | null;
  dM: number | null;
  V: number | null;
  rv: number | null;
  ext: number;
  trendUp: boolean;
  trendDn: boolean;
  adx: number;
  comp: boolean;
};

export function barView(f: Feat, i: number, R: number[], F: number[] | null): BarView {
  const a = f.atr[i] || 1;
  const slope = (f.ema50[i] - f.ema50[i - 5]) / a;
  const r = num(R[i]);
  const r10 = num(R[i - 10]);
  const fi = F ? num(F[i]) : null;
  const f10 = F ? num(F[i - 10]) : null;
  const m = num(f.M[i]);
  const m5 = num(f.M[i - 5]);
  return {
    R: r,
    dR: r != null && r10 != null ? r - r10 : null,
    F: fi,
    dF: fi != null && f10 != null ? fi - f10 : null,
    M: m,
    dM: m != null && m5 != null ? m - m5 : null,
    V: f.V ? num(f.V[i]) : null,
    rv: f.relVol ? num(f.relVol[i]) : null,
    ext: (f.c[i] - f.ema20[i]) / a,
    trendUp: f.c[i] > f.ema50[i] && f.ema50[i] > f.ema100[i] && slope > 0.05,
    trendDn: f.c[i] < f.ema50[i] && f.ema50[i] < f.ema100[i] && slope < -0.05,
    adx: Number.isFinite(f.adx[i]) ? f.adx[i] : 0,
    comp: f.rangeAtr[i] < 6,
  };
}

export function phaseScores(f: Feat, i: number, b: BarView): Record<Phase, number> {
  const c = f.c[i];
  const a = f.atr[i] || 1;
  const dR = b.dR ?? 0;
  const R = b.R ?? 50;
  const recentBullDiv = f.bullDiv.slice(Math.max(0, i - 10), i + 1).some(Boolean);
  const recentBearDiv = f.bearDiv.slice(Math.max(0, i - 5), i + 1).some(Boolean);

  let acc = 0;
  if ((!b.trendUp && !b.trendDn) || b.comp || b.adx < 20) acc += 25;
  if (Math.abs(c - f.ema50[i]) / a < 1.5) acc += 10;
  if (dR > 3) acc += 20;
  if (b.F != null) {
    if (b.F >= 55 || (b.dF ?? 0) > 5) acc += 20;
  } else if ((b.M ?? 50) >= 48 && (b.dM ?? 0) > 0) acc += 15;
  if (b.V != null && b.V >= 55) acc += 10;
  if (recentBullDiv || ((b.M ?? 50) < 55 && (b.dM ?? 0) > 4)) acc += 10;
  if (b.trendDn && b.adx > 25) acc -= 20;
  if (b.trendUp && b.ext > 1) acc -= 15;

  let exp = 0;
  const bu = f.breakUp[i];
  if (bu >= 0) {
    exp += 35;
    if (f.rangeAtr[Math.max(0, bu - 1)] < 7) exp += 10;
  }
  if (b.rv != null) {
    if (b.rv >= 1.3) exp += 15;
  } else if ((b.M ?? 0) > 60) exp += 8;
  if (dR > 0) exp += 15;
  if (b.F != null) {
    if (b.F >= 55) exp += 15;
  } else if (R >= 55) exp += 8;
  if ((b.M ?? 0) > 55) exp += 10;
  if (b.ext > 3) exp -= 15;
  if (bu < 0) exp = Math.min(exp, 40);

  let tr = 0;
  if (b.trendUp) tr += 35;
  if (b.adx > 22) tr += 15;
  if (R >= 55) tr += 15;
  if (b.F != null) {
    if (b.F >= 50) tr += 15;
  } else if ((b.M ?? 0) >= 55) tr += 10;
  if (c > f.ema20[i]) tr += 10;
  if (dR >= -3) tr += 10;
  if (!b.trendUp) tr = Math.min(tr, 45);

  let dis = 0;
  const nearHigh = c >= f.hiPrev[i] * 0.97;
  if (c > f.ema100[i] && nearHigh) dis += 20;
  if (dR < -5) dis += 20;
  if (recentBearDiv) dis += 15;
  if (f.flowDivBear[i] || (b.F != null && b.F < 48 && c > f.ema50[i])) dis += 20;
  if (b.ext > 3) dis += 10;
  if ((b.dM ?? 0) < -5 && (b.M ?? 0) > 50) dis += 10;
  if (c < f.ema100[i]) dis *= 0.5;

  let md = 0;
  if (b.trendDn) md += 40;
  if (R < 40) md += 15;
  if (b.F != null ? b.F < 45 : (b.M ?? 50) < 45) md += 15;
  if (c < f.ema20[i]) md += 10;
  if (b.adx > 22) md += 10;
  if (dR <= 0) md += 10;
  if (!b.trendDn) md = Math.min(md, 45);

  return { accumulation: clamp(acc), expansion: clamp(exp), trend: clamp(tr), distribution: clamp(dis), markdown: clamp(md), range: 44 };
}

export function pickPhase(s: Record<Phase, number>): { phase: Phase; conf: number } {
  const sorted = (Object.entries(s) as [Phase, number][]).sort((a, b) => b[1] - a[1]);
  const [top, second] = sorted;
  return { phase: top[0], conf: Math.round(clamp(top[1] - (second?.[1] ?? 0) + 40)) };
}

const PHASE_BASE: Record<Phase, number> = { accumulation: 60, expansion: 70, trend: 55, distribution: 25, markdown: 15, range: 40 };

/** Opportunity before macro and false-breakout adjustments (used for historical buckets). */
export function opportunityCore(phase: Phase, b: BarView): number {
  let x = PHASE_BASE[phase];
  x += clamp(b.dR ?? 0, -12, 12);
  x += b.F != null ? (b.F - 50) * 0.25 : ((b.M ?? 50) - 50) * 0.15;
  x -= Math.max(0, b.ext - 2) * 8;
  return clamp(x);
}

export function opportunity(core: number, L: number | null, fbRisk: number | null): number {
  let x = core;
  if (L != null) x += (L - 50) * 0.2;
  if (fbRisk != null && fbRisk >= 50) x -= (fbRisk - 50) * 0.4;
  return Math.round(clamp(x));
}

export type Fact = { text: string; tone: "bull" | "bear" | "neutral" };

const fa = (x: number, d = 0) => x.toLocaleString("fa-IR", { maximumFractionDigits: d, minimumFractionDigits: d });
const signed = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${fa(Math.abs(x))}`;

export function facts(f: Feat, i: number, b: BarView): Fact[] {
  const out: Fact[] = [];
  if (b.R != null)
    out.push({
      text: `قدرت نسبی ${fa(b.R)} از ۱۰۰${b.dR != null ? ` (تغییر ۱۰ کندل: ${signed(b.dR)})` : ""}`,
      tone: (b.dR ?? 0) > 2 ? "bull" : (b.dR ?? 0) < -2 ? "bear" : "neutral",
    });
  if (b.F != null)
    out.push({
      text: `نشانه حجمی (CMF/OBV) ${fa(b.F)} از ۱۰۰ — ${b.F >= 55 ? "فشار خرید" : b.F <= 45 ? "فشار فروش" : "خنثی"}`,
      tone: b.F >= 55 ? "bull" : b.F <= 45 ? "bear" : "neutral",
    });
  else out.push({ text: "منبع قیمت این بازار حجم واقعی ندارد؛ جریان سرمایه از قدرت نسبی و مومنتوم برآورد می‌شود", tone: "neutral" });
  out.push({
    text: b.trendUp ? "قیمت بالای EMA50 و EMA50 بالای EMA100 (روند صعودی)" : b.trendDn ? "قیمت زیر EMA50 و EMA50 زیر EMA100 (روند نزولی)" : "میانگین‌ها روند روشنی نشان نمی‌دهند",
    tone: b.trendUp ? "bull" : b.trendDn ? "bear" : "neutral",
  });
  out.push({ text: `ADX ${fa(b.adx)} — ${b.adx > 25 ? "روند قوی" : b.adx < 20 ? "بازار بدون روند" : "روند متوسط"}`, tone: "neutral" });
  if (b.comp) out.push({ text: "دامنه ۲۰ کندل اخیر فشرده است (آماده انبساط)", tone: "neutral" });
  if (f.breakUp[i] >= 0) out.push({ text: `خروج قیمت از سقف ۲۰ کندل قبل (${fa(i - f.breakUp[i])} کندل پیش)`, tone: "bull" });
  if (f.breakDn[i] >= 0) out.push({ text: `شکست کف ۲۰ کندل قبل (${fa(i - f.breakDn[i])} کندل پیش)`, tone: "bear" });
  if (b.rv != null) out.push({ text: `حجم ۵ کندل اخیر ${fa(b.rv, 1)} برابر میانگین`, tone: b.rv >= 1.3 ? "bull" : "neutral" });
  if (f.bearDiv.slice(Math.max(0, i - 5), i + 1).some(Boolean)) out.push({ text: "واگرایی منفی RSI در سقف قیمت", tone: "bear" });
  if (f.bullDiv.slice(Math.max(0, i - 10), i + 1).some(Boolean)) out.push({ text: "واگرایی مثبت RSI در کف قیمت", tone: "bull" });
  if (f.flowDivBear[i]) out.push({ text: "قیمت سقف جدید زده اما OBV تأیید نمی‌کند", tone: "bear" });
  if (b.ext > 3) out.push({ text: `قیمت ${fa(b.ext, 1)} ATR بالای EMA20 است (کشیدگی زیاد)`, tone: "bear" });
  return out;
}
