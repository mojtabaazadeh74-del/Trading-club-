import { BAR_SEC } from '@/lib/flow/strength';
import { TIMEFRAMES, type Candle, type Timeframe } from '@/lib/ta/types';
import { buildReport } from './report';
import type { AssetDetail } from './market.functions';

export function closedSignalReport(report: AssetDetail, now: number) {
  const candles: Partial<Record<Timeframe, Candle[]>> = {};
  for (const tf of TIMEFRAMES) {
    const closed = (report.candles[tf] ?? []).filter(c => c.time + BAR_SEC[tf] <= now);
    const last = closed.at(-1);
    candles[tf] = last && now - last.time <= Math.max(4 * 86400, 3 * BAR_SEC[tf]) ? closed : [];
  }
  const errors = Object.fromEntries(report.tfs.filter(t => t.error).map(t => [t.tf, t.error])) as Partial<Record<Timeframe, string>>;
  return buildReport(report.asset, report.source, candles, errors);
}