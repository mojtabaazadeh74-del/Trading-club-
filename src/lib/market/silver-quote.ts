export type SilverQuote = { price: number; updatedAt: number; source: string; warning: string };

export function parseSilverQuote(value: unknown, now: number): SilverQuote {
  if (!value || typeof value !== 'object') throw new Error('Invalid silver quote');
  const row = value as Record<string, unknown>;
  const time = typeof row['updatedAt'] === 'string' ? Date.parse(row['updatedAt']) / 1000 : NaN;
  if (row['symbol'] !== 'XAG' || row['currency'] !== 'USD' || typeof row['price'] !== 'number' || !Number.isFinite(row['price']) || row['price'] <= 0 || !Number.isFinite(time) || time > now + 300 || now - time > 86400) throw new Error('Unavailable or stale silver reference quote');
  return { price: row['price'], updatedAt: time, source: 'Gold API · XAG/USD', warning: 'قیمت مرجع با دقت تأییدنشده؛ ممکن است با نرخ کارگزار اختلاف داشته باشد. فقط برای اطلاع؛ بدون سابقه OHLC معتبر، نمودار و سیگنال نقره فعال نیست.' };
}