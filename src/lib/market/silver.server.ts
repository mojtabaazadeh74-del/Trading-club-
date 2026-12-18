import { parseSilverQuote, type SilverQuote } from './silver-quote';

export async function fetchSilverReference(): Promise<SilverQuote | null> {
  try {
    const response = await fetch('https://api.gold-api.com/price/XAG', { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Silver reference failed [${response.status}]: ${(await response.text()).slice(0, 200)}`);
    return parseSilverQuote(await response.json(), Date.now() / 1000);
  } catch (error) {
    console.warn('[silver reference]', error instanceof Error ? error.message : 'Unavailable');
    return null;
  }
}