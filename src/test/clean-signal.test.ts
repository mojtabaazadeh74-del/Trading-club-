import { describe, expect, it } from 'vitest';
import { analyze, type TradePlan } from '@/lib/ta/signal';
import { assetConfirmation, cleanVerdict, cycleConfirmation, marketSelection, riskConfirmation, type RiskSettings } from '@/lib/market/clean-signal';
import { PAIRS, type PairResult } from '@/lib/flow/strength';
import { buildReport } from '@/lib/market/report';
import { closedSignalReport } from '@/lib/market/clean-report';
import { getAsset } from '@/lib/market/assets';
import type { Candle } from '@/lib/ta/types';

const plan: TradePlan = { side: 'buy', entry: 100, stop: 95, tp1: 105, tp2: 110, tp3: 115, risk: 5, pullbackEntry: null, notes: [] };
const risk: RiskSettings = { capital: '10000', riskPct: '1', entry: '', stop: '' };
const market = { mfis: 61, dR: 1, phase: 'expansion' as const, phaseAge: 2, opportunity: 60 };
const pairs: PairResult[] = PAIRS.map(p => ({ ...p, ratio: 2, changes: [1, 2, 3], trend: p.a === 'eth' ? -1 : 1, text: p.a === 'eth' ? p.down : p.up }));
const candles: Candle[] = Array.from({ length: 180 }, (_, i) => ({ time: 1700000000 + i * 3600, open: 100 + i, high: 102 + i, low: 99 + i, close: 101 + i, volume: 1000 }));
const analysis = { ...analyze(candles, '4h', null, { hasVolume: true, vwapAnchor: null }), direction: 'buy' as const, plan, snapshot: { ...analyze(candles, '4h', null, { hasVolume: true, vwapAnchor: null }).snapshot, atr: 10 }, structure: { ...analyze(candles, '4h', null, { hasVolume: true, vwapAnchor: null }).structure, events: [{ type: 'BOS' as const, dir: 1 as const, i: 179, time: candles[179].time, level: 100 }] } };
const analyses = { '1d': analysis, '4h': analysis, '1h': analysis };

describe('clean signal rules', () => {
  it('requires strength strictly above 60', () => {
    expect(marketSelection('btc', { ...market, mfis: 60 }, pairs).status).toBe('fail');
    expect(marketSelection('btc', market, pairs).status).toBe('pass');
  });
  it('requires increasing relative strength', () => {
    expect(marketSelection('btc', { ...market, dR: 0 }, pairs).status).toBe('fail');
    expect(marketSelection('btc', { ...market, dR: -1 }, pairs).status).toBe('fail');
  });
  it('uses BTC/GOLD context and cannot confirm missing or opposed ratios', () => {
    expect(marketSelection('btc', market, pairs.filter(p => p.b !== 'gold')).status).toBe('missing');
    expect(marketSelection('btc', market, pairs.map(p => p.b === 'gold' ? { ...p, trend: -1 } : p)).status).toBe('fail');
  });
  it('inverts the ratio direction for a denominator asset', () => {
    expect(marketSelection('gold', market, pairs).status).toBe('fail');
    expect(marketSelection('gold', market, pairs.map(p => p.b === 'gold' ? { ...p, trend: -1 } : p)).status).toBe('pass');
  });
  it('confirms expansion only with opportunity at least 60', () => {
    expect(cycleConfirmation(market).status).toBe('pass');
    expect(cycleConfirmation({ ...market, opportunity: 59 }).status).toBe('watch');
  });
  it('limits early trend to 10 consecutive bars', () => {
    expect(cycleConfirmation({ ...market, phase: 'trend', phaseAge: 10 }).status).toBe('pass');
    expect(cycleConfirmation({ ...market, phase: 'trend', phaseAge: 11 }).status).toBe('watch');
  });
  it('keeps accumulation under observation', () => expect(cycleConfirmation({ ...market, phase: 'accumulation', opportunity: 99 }).status).toBe('watch'));
  it.each(['distribution', 'markdown'] as const)('rejects %s even with high opportunity', phase => expect(cycleConfirmation({ ...market, phase, opportunity: 99 }).status).toBe('fail'));
  it('requires all daily, 4h and 1h directions to align with the buy plan', () => {
    expect(assetConfirmation(analyses, analysis, 100).status).toBe('pass');
    expect(assetConfirmation({ ...analyses, '1h': { ...analysis, direction: 'sell' } }, analysis, 100).status).toBe('fail');
    expect(assetConfirmation({ '1h': analysis, '4h': analysis }, analysis, 100).status).toBe('missing');
  });
  it('requires entry within 0.5 ATR of BOS/CHoCH or Camarilla', () => {
    expect(assetConfirmation(analyses, analysis, 105).status).toBe('pass');
    expect(assetConfirmation(analyses, analysis, 105.01).status).toBe('fail');
    const cam = { ...analysis, structure: { ...analysis.structure, events: [] }, levels: { basis: 'day' as const, standard: { P: 100, R1: 101, R2: 102, R3: 103, S1: 99, S2: 98, S3: 97 }, fib: { P: 100, R1: 101, R2: 102, R3: 103, S1: 99, S2: 98, S3: 97 }, woodie: { P: 100, R1: 101, R2: 102, R3: 103, S1: 99, S2: 98, S3: 97 }, camarilla: { H1: 101, H2: 102, H3: 103, H4: 104, L1: 99, L2: 98, L3: 97, L4: 96 }, weekly: null, prevDay: null, prevWeek: null, prevMonth: null, items: [{ key: 'cam-L3', label: 'کاماریلا L3', group: 'camarilla' as const, price: 100 }] } };
    expect(assetConfirmation(analyses, cam, 100).status).toBe('pass');
  });
  it('allows exactly 1 percent risk and rejects anything higher', () => {
    expect(riskConfirmation(plan, risk).status).toBe('pass');
    expect(riskConfirmation(plan, { ...risk, riskPct: '1.01' }).status).toBe('fail');
  });
  it('requires capital and a valid stop and target from the plan', () => {
    expect(riskConfirmation(plan, { ...risk, capital: '' }).status).toBe('missing');
    expect(riskConfirmation(null, risk).status).toBe('missing');
    expect(riskConfirmation({ ...plan, stop: 101 }, risk).status).toBe('fail');
    expect(riskConfirmation({ ...plan, tp1: 99 }, risk).status).toBe('fail');
    expect(riskConfirmation(plan, { ...risk, entry: '112' }).status).toBe('fail');
  });
  it('requires exactly four passed steps and never passes missing evidence', () => {
    const steps = [marketSelection('btc', market, pairs), cycleConfirmation(market), assetConfirmation(analyses, analysis, 100), riskConfirmation(plan, risk)];
    expect(cleanVerdict(steps)).toBe('pass');
    expect(cleanVerdict(steps.slice(0, 3))).toBe('missing');
    expect(cleanVerdict([...steps.slice(0, 3), riskConfirmation(null, risk)])).toBe('missing');
  });
  it('excludes forming candles from the shared checklist and trade plan report', () => {
    const asset = getAsset('btc'); if (!asset) throw new Error('missing BTC');
    const source = { id: 'test', label: 'test', hasVolume: true };
    const latest = candles[candles.length - 1];
    const report = { ...buildReport(asset, source, { '1h': candles }, {}), candles: { '1h': candles } };
    const now = latest.time + 1800;
    const a = closedSignalReport(report, now).tfs.find(t => t.tf === '1h')?.analysis;
    const changed = { ...report, candles: { '1h': [...candles.slice(0, -1), { ...latest, close: 100000, high: 100001 }] } };
    expect(closedSignalReport(changed, now).tfs.find(t => t.tf === '1h')?.analysis).toEqual(a);
    expect(a?.time).toBe(candles[candles.length - 2].time);
  });
});