import { describe, expect, it } from 'vitest';
import { parseSilverQuote } from '@/lib/market/silver-quote';
const now = Date.parse('2026-12-06T04:00:00Z') / 1000;
const quote = { symbol: 'XAG', currency: 'USD', price: 46.35, updatedAt: '2026-12-06T03:59:00Z' };
describe('limited silver reference', () => {
  it('preserves the XAG USD price as a separate reference with its timestamp', () => {
    const result = parseSilverQuote(quote, now);
    expect(result.price).toBe(46.35);
    expect(result.updatedAt).toBe(now - 60);
    expect('candles' in result).toBe(false);
  });
  it('rejects another instrument or currency', () => {
    expect(() => parseSilverQuote({ ...quote, symbol: 'XAU' }, now)).toThrow();
    expect(() => parseSilverQuote({ ...quote, currency: 'EUR' }, now)).toThrow();
  });
  it('does not publish invalid, stale or future reference prices', () => {
    expect(() => parseSilverQuote({ ...quote, price: 0 }, now)).toThrow();
    expect(() => parseSilverQuote({ ...quote, price: NaN }, now)).toThrow();
    expect(() => parseSilverQuote({ ...quote, updatedAt: '2026-12-04T03:59:00Z' }, now)).toThrow();
    expect(() => parseSilverQuote({ ...quote, updatedAt: '2026-12-07T03:59:00Z' }, now)).toThrow();
  });
});