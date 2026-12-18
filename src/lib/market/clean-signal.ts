import type { MarketFlow } from '@/lib/flow/engine';
import { PAIRS, type PairResult } from '@/lib/flow/strength';
import { PHASE_META } from '@/lib/flow/cycle';
import type { Analysis, TradePlan } from '@/lib/ta/signal';
import { TF_LABEL, type Timeframe } from '@/lib/ta/types';

export const CLEAN_LIMITS = { strength: 60, opportunity: 60, earlyTrendBars: 10, nearAtr: 0.5, maxRiskPct: 1 } as const;
export type RiskSettings = { capital: string; riskPct: string; entry: string; stop: string };
export type StepStatus = 'pass' | 'fail' | 'watch' | 'missing';
export type CleanStep = { title: string; status: StepStatus; notes: string[] };
type CycleEvidence = Pick<MarketFlow, 'mfis' | 'dR' | 'phase' | 'phaseAge' | 'opportunity'>;
const fa = (x: number, digits = 1) => x.toLocaleString('fa-IR', { maximumFractionDigits: digits });
const valid = (x: number | null | undefined): x is number => typeof x === 'number' && Number.isFinite(x);

export function marketSelection(id: string, m: CycleEvidence | null, pairs: PairResult[]): CleanStep {
  const title = 'انتخاب بازار';
  if (!m || !valid(m.mfis) || !valid(m.dR)) return { title, status: 'missing', notes: ['قدرت چرخه یا تغییر قدرت نسبی در دسترس نیست.'] };
  const own = PAIRS.filter(p => p.a === id || p.b === id);
  const expected = own.length ? own : PAIRS.filter(p => p.a === 'btc' && p.b === 'gold');
  const available = expected.map(p => pairs.find(x => x.label === p.label));
  const notes = [`قدرت چرخه ${fa(m.mfis)} از ۱۰۰ · شرط: بیشتر از ۶۰`, `تغییر قدرت نسبی در ۱۰ کندل: ${fa(m.dR)} · شرط: مثبت`, ...expected.map((p, i) => {
    const pair = available[i];
    return pair ? `${p.label}: ${pair.text} · تغییر ۲۰ کندل ${pair.changes[1] == null ? 'ناموجود' : fa(pair.changes[1]) + '٪'}${own.length ? '' : ' · زمینه بازار'}` : `${p.label}: داده ناموجود`;
  })];
  const opposed = own.length > 0 && available.some(p => p && (p.a === id ? p.trend < 0 : p.trend > 0));
  if (m.mfis <= CLEAN_LIMITS.strength || m.dR <= 0 || opposed) return { title, status: 'fail', notes };
  if (available.some(p => !p || !valid(p.ratio) || !valid(p.changes[1]))) return { title, status: 'missing', notes };
  if (own.length && available.some(p => p?.trend === 0)) return { title, status: 'watch', notes };
  return { title, status: 'pass', notes };
}

export function cycleConfirmation(m: CycleEvidence | null): CleanStep {
  const title = 'تأیید چرخه';
  if (!m || !valid(m.opportunity)) return { title, status: 'missing', notes: ['چرخه و امتیاز فرصت هنوز در دسترس نیست.'] };
  const notes = [`فاز: ${PHASE_META[m.phase].fa}`, `امتیاز فرصت ${fa(m.opportunity)} از ۱۰۰ · حداقل ۶۰`, ...(m.phase === 'trend' ? [`سن فاز: ${fa(m.phaseAge, 0)} کندل؛ اوایل روند = حداکثر ۱۰ کندل متوالی (تعریف پژوهشی)`] : [])];
  if (m.phase === 'distribution' || m.phase === 'markdown') return { title, status: 'fail', notes };
  if (m.phase === 'accumulation' || m.phase === 'range') return { title, status: 'watch', notes };
  if (m.phase === 'trend' && !valid(m.phaseAge)) return { title, status: 'missing', notes };
  const early = m.phase === 'expansion' || (m.phase === 'trend' && m.phaseAge <= CLEAN_LIMITS.earlyTrendBars);
  return { title, status: early && m.opportunity >= CLEAN_LIMITS.opportunity ? 'pass' : 'watch', notes };
}

export function effectiveEntry(plan: TradePlan | null, risk: RiskSettings): number {
  return risk.entry.trim() ? Number(risk.entry) : plan?.entry ?? NaN;
}

export function assetConfirmation(analyses: Partial<Record<Timeframe, Analysis>>, current: Analysis | null, entry: number): CleanStep {
  const title = 'تحلیل دارایی';
  const frames: Timeframe[] = ['1d', '4h', '1h'];
  const notes = frames.map(tf => `${TF_LABEL[tf]}: ${analyses[tf]?.label ?? 'داده کافی نیست'}`);
  if (frames.some(tf => !analyses[tf]) || !current || !valid(entry)) return { title, status: 'missing', notes };
  const aligned = frames.every(tf => analyses[tf]?.direction === 'buy') && current.plan?.side === 'buy';
  const levels = [
    ...current.structure.events.filter(e => e.dir === 1).map(e => ({ label: e.type, price: e.level })),
    ...(current.levels?.items.filter(l => l.group === 'camarilla') ?? []),
  ].filter(l => valid(l.price) && l.price > 0);
  const atr = current.snapshot.atr;
  if (!valid(atr) || atr <= 0 || !levels.length) return { title, status: aligned ? 'missing' : 'fail', notes: [...notes, 'سطح BOS/CHoCH یا کاماریلا و ATR معتبر در دسترس نیست.'] };
  const nearest = [...levels].sort((a, b) => Math.abs(entry - a.price) - Math.abs(entry - b.price))[0];
  if (!nearest) return { title, status: 'missing', notes };
  const distance = Math.abs(entry - nearest.price) / atr;
  notes.push(`فاصله ورود از ${nearest.label}: ${fa(distance, 2)} ATR · حداکثر ۰٫۵ ATR (آستانه پژوهشی)`);
  return { title, status: aligned && distance <= CLEAN_LIMITS.nearAtr ? 'pass' : 'fail', notes };
}

export function riskConfirmation(plan: TradePlan | null, settings: RiskSettings): CleanStep {
  const title = 'مدیریت ریسک';
  if (!plan) return { title, status: 'missing', notes: ['برنامه معامله دارای حد ضرر و حد سود موجود نیست.'] };
  const entry = effectiveEntry(plan, settings);
  const stop = settings.stop.trim() ? Number(settings.stop) : plan.stop;
  const targets = [plan.tp1, plan.tp2, plan.tp3];
  const direction = plan.side === 'buy' ? 1 : -1;
  const validPlan = [entry, stop, ...targets].every(x => valid(x) && x > 0) && (entry - stop) * direction > 0 && targets.every(t => (t - entry) * direction > 0);
  if (!validPlan) return { title, status: 'fail', notes: ['ورود، حد ضرر یا حد سودها با جهت برنامه معامله سازگار نیست.'] };
  const capital = Number(settings.capital);
  const riskPct = Number(settings.riskPct);
  if (!settings.capital.trim() || !settings.riskPct.trim()) return { title, status: 'missing', notes: ['حد ضرر و سه هدف از برنامه معامله موجود است؛ سرمایه و درصد ریسک هنوز مشخص نیست.'] };
  if (!valid(capital) || capital <= 0 || !valid(riskPct) || riskPct <= 0) return { title, status: 'fail', notes: ['سرمایه و درصد ریسک باید عدد مثبت باشند.'] };
  const amount = capital * riskPct / 100;
  const quantity = amount / Math.abs(entry - stop);
  return { title, status: riskPct <= CLEAN_LIMITS.maxRiskPct ? 'pass' : 'fail', notes: [`ریسک برنامه‌ریزی‌شده ${fa(riskPct, 2)}٪ سرمایه · حداکثر ۱٪`, `زیان تا حد ضرر: ${fa(amount, 2)} دلار · حجم محاسبه‌شده ${fa(quantity, 6)} واحد`, 'ریسک با حجم محاسبه‌شده؛ کارمزد و لغزش اجرا لحاظ نشده‌اند.'] };
}

export function cleanVerdict(steps: CleanStep[]): StepStatus {
  if (steps.some(s => s.status === 'fail')) return 'fail';
  if (steps.some(s => s.status === 'missing')) return 'missing';
  if (steps.some(s => s.status === 'watch')) return 'watch';
  return steps.length === 4 ? 'pass' : 'missing';
}