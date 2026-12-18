// Multi-timeframe: combine per-timeframe analyses into one view and a plain-language advice.
import { TF_LABEL, type Timeframe } from "./types";
import { decideDirection, strengthLabel, type Direction } from "./signal";

export type TrendState = "up" | "down" | "flat";
export type Tone = "bull" | "bear" | "neutral" | "caution";

export const MTF_WEIGHTS: Record<Timeframe, number> = {
  "1w": 0.25,
  "1d": 0.25,
  "4h": 0.2,
  "1h": 0.15,
  "15m": 0.15,
};

export function mtfAdvice(states: Partial<Record<Timeframe, TrendState>>): { text: string; tone: Tone } {
  const w = states["1w"];
  const d = states["1d"];
  let major: TrendState | "mixed" = "mixed";
  if (w && d) {
    if (w === d) major = w;
    else if (w === "flat") major = d;
    else if (d === "flat") major = w;
  } else major = d ?? w ?? "mixed";

  const minors: Timeframe[] = ["4h", "1h", "15m"];
  const label = (tf: Timeframe) => TF_LABEL[tf];

  if (major === "up" || major === "down") {
    const fa = major === "up" ? "صعودی" : "نزولی";
    const opposite: TrendState = major === "up" ? "down" : "up";
    const against = minors.find((tf) => states[tf] === opposite);
    if (against)
      return {
        text:
          major === "up"
            ? `روند اصلی صعودی است؛ منتظر پایان اصلاح در تایم ${label(against)} باشید.`
            : `روند اصلی نزولی است؛ رشد فعلی در تایم ${label(against)} احتمالاً اصلاحی است. خرید خلاف روند پرریسک است.`,
        tone: "caution",
      };
    const flat = minors.find((tf) => states[tf] === "flat");
    if (flat)
      return {
        text: `روند اصلی ${fa} است؛ تایم ${label(flat)} در حال استراحت است. منتظر تأیید در این تایم باشید.`,
        tone: "caution",
      };
    return {
      text: `هم‌راستایی کامل ${fa} در همه تایم‌فریم‌ها — سیگنال‌های ${major === "up" ? "خرید" : "فروش"} در تایم پایین اعتبار بیشتری دارند.`,
      tone: major === "up" ? "bull" : "bear",
    };
  }
  if (major === "flat")
    return { text: "روند اصلی (روزانه و هفتگی) خنثی است؛ معامله در محدوده و با حجم کم توصیه می‌شود.", tone: "neutral" };
  return { text: "تایم‌فریم‌های اصلی هم‌جهت نیستند؛ تا روشن شدن جهت بازار احتیاط کنید.", tone: "neutral" };
}

export type MtfRow = { tf: Timeframe; bias: number; direction: Direction; trend: TrendState; strength: number };

export function mtfComposite(rows: MtfRow[]) {
  let sum = 0;
  let wsum = 0;
  for (const r of rows) {
    sum += r.bias * MTF_WEIGHTS[r.tf];
    wsum += MTF_WEIGHTS[r.tf];
  }
  const bias = wsum > 0 ? Math.round(sum / wsum) : 0;
  const direction = decideDirection(bias, "transition");
  const strength = Math.abs(bias);
  const states: Partial<Record<Timeframe, TrendState>> = {};
  for (const r of rows) states[r.tf] = r.trend;
  const advice = mtfAdvice(states);
  const label =
    direction === "neutral" ? "خنثی" : `${direction === "buy" ? "خرید" : "فروش"} ${strengthLabel(strength)}`;
  return { bias, strength, direction, label, advice };
}
