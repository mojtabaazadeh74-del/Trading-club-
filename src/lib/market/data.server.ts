// Market data fetchers (server only).
// Crypto: Binance public data -> Kraken -> OKX.
// Spot metals & FX (free mode): Live institutional spot quotes (Swissquote BBO, Gold-API fallback)
// calibrated onto historical OHLC candles (Yahoo Finance, or PAXGUSDT fallback for gold).
// When TWELVE_DATA_API_KEY is configured, Twelve Data spot is used directly for metals/FX.
import type { Candle, ScalpTimeframe } from "@/lib/ta/types";
import { aggregate } from "@/lib/ta/indicators";
import type { Asset } from "./assets";

export type SourceInfo = {
  id: "binance" | "kraken" | "okx" | "twelvedata" | "swissquote" | "goldapi" | "yahoo";
  label: string;
  hasVolume: boolean;
};

const TTL: Record<string, number> = {
  "1m": 5,
  "5m": 8,
  "15m": 10,
  "1h": 30,
  "4h": 120,
  "1d": 300,
  "1w": 900,
};
const SPOT_TTL_SEC = 10;
const cache = new Map<string, { at: number; data: Candle[] }>();
const inflight = new Map<string, Promise<Candle[]>>();
const spotCache = new Map<string, { at: number; data: SpotQuote }>();
const spotInflight = new Map<string, Promise<SpotQuote>>();

type SpotQuote = { price: number; time: number; sourceId: "swissquote" | "goldapi"; label: string };

async function cached(
  key: string,
  ttlSec: number,
  load: () => Promise<Candle[]>,
): Promise<Candle[]> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlSec * 1000) return hit.data;
  const running = inflight.get(key);
  if (running) return running;
  const p = load()
    .then((data) => {
      cache.set(key, { at: Date.now(), data });
      return data;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function getJson(url: string, init?: RequestInit) {
  const res = await fetch(url, { signal: AbortSignal.timeout(12000), ...init });
  if (!res.ok) {
    const body = await res.text();
    throw new HttpError(res.status, `Data request failed [${res.status}]: ${body.slice(0, 200)}`);
  }
  return res.json();
}

// ---------- Free live spot quotes (Swissquote BBO + Gold-API fallback) ----------
const SWISSQUOTE_SPEC: Record<string, { pair: string; invert?: boolean }> = {
  gold: { pair: "XAU/USD" },
  silver: { pair: "XAG/USD" },
  platinum: { pair: "XPT/USD" },
  palladium: { pair: "XPD/USD" },
  eur: { pair: "EUR/USD" },
  jpy: { pair: "USD/JPY", invert: true },
  chf: { pair: "USD/CHF", invert: true },
};

const GOLD_API_SYM: Record<string, string> = {
  gold: "XAU",
  silver: "XAG",
};

const spotServedBy = new Map<string, "swissquote" | "goldapi">();

async function fetchSwissquoteSpot(assetId: string): Promise<SpotQuote> {
  const spec = SWISSQUOTE_SPEC[assetId];
  if (!spec) throw new Error(`No Swissquote symbol for ${assetId}`);
  const rows = (await getJson(
    `https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/${spec.pair}`,
  )) as Array<{ spreadProfilePrices?: Array<{ bid?: number; ask?: number }> }>;
  const prices = rows?.[0]?.spreadProfilePrices;
  const entry = prices?.find(
    (p) => Number.isFinite(p.bid) && Number.isFinite(p.ask) && (p.bid ?? 0) > 0 && (p.ask ?? 0) > 0,
  );
  if (!entry || entry.bid == null || entry.ask == null)
    throw new Error(`Swissquote: invalid quote for ${spec.pair}`);
  const mid = (entry.bid + entry.ask) / 2;
  const price = spec.invert ? 1 / mid : mid;
  if (!Number.isFinite(price) || price <= 0)
    throw new Error(`Swissquote: invalid price for ${spec.pair}`);
  return {
    price,
    time: Math.floor(Date.now() / 1000),
    sourceId: "swissquote",
    label: "اسپات زنده رایگان (Swissquote)",
  };
}

async function fetchGoldApiSpot(assetId: string): Promise<SpotQuote> {
  const sym = GOLD_API_SYM[assetId];
  if (!sym) throw new Error(`No Gold-API symbol for ${assetId}`);
  const j = (await getJson(`https://api.gold-api.com/price/${sym}`)) as {
    price?: number;
    updatedAt?: string;
  };
  const price = Number(j?.price);
  if (!Number.isFinite(price) || price <= 0) throw new Error(`Gold-API: invalid price for ${sym}`);
  const parsedTime =
    typeof j?.updatedAt === "string"
      ? Math.floor(Date.parse(j.updatedAt) / 1000)
      : Math.floor(Date.now() / 1000);
  return {
    price,
    time: Number.isFinite(parsedTime) ? parsedTime : Math.floor(Date.now() / 1000),
    sourceId: "goldapi",
    label: "اسپات زنده رایگان (Gold API)",
  };
}

async function fetchFreeSpotQuote(assetId: string): Promise<SpotQuote | null> {
  if (!SWISSQUOTE_SPEC[assetId]) return null;
  const hit = spotCache.get(assetId);
  if (hit && Date.now() - hit.at < SPOT_TTL_SEC * 1000) return hit.data;
  const running = spotInflight.get(assetId);
  if (running) return running;

  const p = (async () => {
    try {
      const q = await fetchSwissquoteSpot(assetId);
      spotServedBy.set(assetId, q.sourceId);
      spotCache.set(assetId, { at: Date.now(), data: q });
      return q;
    } catch {
      if (GOLD_API_SYM[assetId]) {
        const q = await fetchGoldApiSpot(assetId);
        spotServedBy.set(assetId, q.sourceId);
        spotCache.set(assetId, { at: Date.now(), data: q });
        return q;
      }
      throw new Error(`Spot quote unavailable for ${assetId}`);
    }
  })().finally(() => spotInflight.delete(assetId));

  spotInflight.set(assetId, p);
  try {
    return await p;
  } catch {
    return null;
  }
}

function calibrateToSpot(candles: Candle[], spot: SpotQuote, stripVolume: boolean): Candle[] {
  if (!candles.length) return candles;
  const last = candles[candles.length - 1];
  if (!last || !Number.isFinite(last.close) || last.close <= 0) return candles;
  const ratio = spot.price / last.close;
  // Guard against mismatched instruments (>12% divergence)
  if (!Number.isFinite(ratio) || ratio <= 0.88 || ratio >= 1.12) return candles;
  return candles.map((c, idx) => {
    const isLast = idx === candles.length - 1;
    const open = c.open * ratio;
    const close = isLast ? spot.price : c.close * ratio;
    const high = Math.max(c.high * ratio, open, close);
    const low = Math.min(c.low * ratio, open, close);
    return {
      time: c.time,
      open,
      high,
      low,
      close,
      volume: stripVolume ? 0 : c.volume,
      ...(c.buyVolume != null && !stripVolume ? { buyVolume: c.buyVolume } : {}),
    };
  });
}

// ---------- Binance ----------
const BINANCE_TF: Record<ScalpTimeframe, string> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "1h": "1h",
  "4h": "4h",
  "1d": "1d",
  "1w": "1w",
};

async function binance(symbol: string, tf: ScalpTimeframe): Promise<Candle[]> {
  const limit = tf === "1d" || tf === "1m" || tf === "5m" ? 1000 : 500;
  const rows = (await getJson(
    `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=${BINANCE_TF[tf]}&limit=${limit}`,
  )) as unknown[][];
  return rows.map((r) => ({
    time: Math.floor(Number(r[0]) / 1000),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
    buyVolume: Number(r[9]),
  }));
}

// ---------- Kraken (crypto fallback #1) ----------
const KRAKEN_TF: Record<ScalpTimeframe, number> = {
  "1m": 1,
  "5m": 5,
  "15m": 15,
  "1h": 60,
  "4h": 240,
  "1d": 1440,
  "1w": 10080,
};

async function kraken(pair: string, tf: ScalpTimeframe): Promise<Candle[]> {
  const j = await getJson(
    `https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${KRAKEN_TF[tf]}`,
  );
  if (Array.isArray(j?.error) && j.error.length) throw new Error(`Kraken: ${j.error.join(", ")}`);
  const key = Object.keys(j?.result ?? {}).find((k) => k !== "last");
  const rows = (key ? j.result[key] : []) as unknown[][];
  if (!rows.length) throw new Error(`Kraken: no data for ${pair}`);
  return rows.map((r) => ({
    time: Number(r[0]),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[6]),
  }));
}

// ---------- OKX (crypto fallback #2) ----------
const OKX_TF: Record<ScalpTimeframe, string> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "1h": "1H",
  "4h": "4H",
  "1d": "1D",
  "1w": "1W",
};

async function okx(inst: string, tf: ScalpTimeframe): Promise<Candle[]> {
  const j = await getJson(
    `https://www.okx.com/api/v5/market/candles?instId=${inst}&bar=${OKX_TF[tf]}&limit=300`,
  );
  if (j?.code !== "0") throw new Error(`OKX: ${j?.msg ?? "error"}`);
  const rows = (j.data ?? []) as string[][];
  if (!rows.length) throw new Error(`OKX: no data for ${inst}`);
  return rows
    .map((r) => ({
      time: Math.floor(Number(r[0]) / 1000),
      open: Number(r[1]),
      high: Number(r[2]),
      low: Number(r[3]),
      close: Number(r[4]),
      volume: Number(r[5]),
    }))
    .reverse();
}

// ---------- Crypto provider chain ----------
type CryptoProvider = { id: "binance" | "kraken" | "okx"; label: string };
const CRYPTO_PROVIDERS: CryptoProvider[] = [
  { id: "binance", label: "Binance (اسپات)" },
  { id: "kraken", label: "Kraken (اسپات)" },
  { id: "okx", label: "OKX (اسپات)" },
];
/** Providers that refused this server's region; skipped for a while to save outbound requests. */
const blockedUntil = new Map<string, number>();
const BLOCK_MS = 30 * 60 * 1000;
/** Last provider that actually served each asset, so the UI can show the real source. */
const servedBy = new Map<string, CryptoProvider>();

async function cryptoCandles(asset: Asset, tf: ScalpTimeframe): Promise<Candle[]> {
  let lastErr: unknown;
  for (const p of CRYPTO_PROVIDERS) {
    if ((blockedUntil.get(p.id) ?? 0) > Date.now()) continue;
    const sym = p.id === "binance" ? asset.binance : p.id === "kraken" ? asset.kraken : asset.okx;
    if (!sym) continue;
    try {
      const data = await cached(`${p.id}:${sym}:${tf}`, TTL[tf], () =>
        p.id === "binance" ? binance(sym, tf) : p.id === "kraken" ? kraken(sym, tf) : okx(sym, tf),
      );
      servedBy.set(asset.id, p);
      return data;
    } catch (e) {
      lastErr = e;
      if (e instanceof HttpError && [403, 418, 429, 451].includes(e.status))
        blockedUntil.set(p.id, Date.now() + BLOCK_MS);
      console.warn(`[market] ${p.id} failed for ${sym} ${tf}:`, e instanceof Error ? e.message : e);
    }
  }
  throw lastErr ?? new Error(`No crypto provider for ${asset.id}`);
}

// ---------- Yahoo ----------
async function yahoo(symbol: string, interval: string, range: string): Promise<Candle[]> {
  const j = await getJson(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`,
    { headers: { "User-Agent": "Mozilla/5.0 (compatible; MarketIntelligence/1.0)" } },
  );
  const r = j?.chart?.result?.[0];
  if (!r) throw new Error(`No data for ${symbol}`);
  const q = r.indicators.quote[0];
  const out: Candle[] = [];
  (r.timestamp as number[]).forEach((t, k) => {
    const o = q.open[k];
    const h = q.high[k];
    const l = q.low[k];
    const c = q.close[k];
    if ([o, h, l, c].some((x) => x == null)) return;
    out.push({ time: t, open: o, high: h, low: l, close: c, volume: q.volume[k] ?? 0 });
  });
  // Keep latest bar close aligned with Yahoo's live regularMarketPrice when newer or active
  const livePrice = Number(r?.meta?.regularMarketPrice);
  const liveTime = Number(r?.meta?.regularMarketTime);
  if (out.length > 0 && Number.isFinite(livePrice) && livePrice > 0) {
    const last = out[out.length - 1];
    if (last && (!Number.isFinite(liveTime) || liveTime >= last.time)) {
      out[out.length - 1] = {
        ...last,
        close: livePrice,
        high: Math.max(last.high, livePrice),
        low: Math.min(last.low, livePrice),
      };
    }
  }
  return out;
}

// ---------- Twelve Data ----------
async function twelve(
  symbol: string,
  interval: string,
  outputsize: number,
  key: string,
  gatewayAuth?: string,
): Promise<Candle[]> {
  const params = `symbol=${encodeURIComponent(symbol)}&interval=${interval}&outputsize=${outputsize}&timezone=UTC&order=ASC`;
  const j = await getJson(
    gatewayAuth
      ? `https://connector-gateway.lovable.dev/udc_twelve_data/time_series?${params}`
      : `https://api.twelvedata.com/time_series?${params}&apikey=${key}`,
    gatewayAuth
      ? { headers: { Authorization: `Bearer ${gatewayAuth}`, "X-Connection-Api-Key": key } }
      : undefined,
  );
  if (j.status === "error") throw new Error(`Twelve Data: ${j.message}`);
  type Row = {
    datetime: string;
    open: string;
    high: string;
    low: string;
    close: string;
    volume?: string;
  };
  if (!Array.isArray(j.values) || !j.values.length)
    throw new Error("داده نقدی کافی از Twelve Data دریافت نشد");
  const candles = (j.values as Row[]).map((v) => ({
    time: Math.floor(
      Date.parse(v.datetime.replace(" ", "T") + (v.datetime.length > 10 ? "Z" : "T00:00:00Z")) /
        1000,
    ),
    open: Number(v.open),
    high: Number(v.high),
    low: Number(v.low),
    close: Number(v.close),
    volume: 0, // OTC spot metals do not have centralized exchange volume.
  }));
  if (
    candles.some(
      (c) =>
        ![c.time, c.open, c.high, c.low, c.close].every(Number.isFinite) ||
        c.low <= 0 ||
        c.low > Math.min(c.open, c.close) ||
        c.high < Math.max(c.open, c.close),
    )
  )
    throw new Error("داده نقدی نامعتبر دریافت شد");
  return candles;
}

const fourHour = (t: number) => Math.floor(t / 14400);
const weekKey = (t: number) => Math.floor((Math.floor(t / 86400) + 3) / 7);
const tail = (c: Candle[], k = 500) => c.slice(-k);

const YAHOO_LABEL: Record<Asset["kind"], string> = {
  metal: "اسپات زنده رایگان",
  crypto: "Yahoo",
  index: "Yahoo (شاخص نقدی)",
  fx: "اسپات زنده (FX)",
  energy: "آتی NYMEX",
  bond: "آتی CBOT",
  commodity: "آتی CME/CBOT",
  macro: "Yahoo",
};

export function sourceFor(asset: Asset, twelveKey: string | undefined): SourceInfo {
  if (asset.id === "gold" || asset.id === "silver") {
    if (twelveKey)
      return { id: "twelvedata", label: "Twelve Data (نقدی USD/انس)", hasVolume: false };
    const provider = spotServedBy.get(asset.id) ?? "swissquote";
    return {
      id: provider,
      label:
        provider === "goldapi" ? "اسپات رایگان Gold API (XAU/XAG)" : "اسپات زنده رایگان (XAU/XAG)",
      hasVolume: false,
    };
  }
  if (asset.kind === "crypto") {
    const p = servedBy.get(asset.id) ?? CRYPTO_PROVIDERS[0];
    return { id: p.id, label: p.label, hasVolume: true };
  }
  if (twelveKey && asset.twelve)
    return { id: "twelvedata", label: "Twelve Data (اسپات)", hasVolume: false };
  if (SWISSQUOTE_SPEC[asset.id]) {
    return {
      id: "swissquote",
      label: asset.kind === "metal" ? "اسپات زنده رایگان (Swissquote)" : "اسپات زنده (Swissquote)",
      hasVolume: asset.kind === "metal" ? false : asset.hasVolume,
    };
  }
  return { id: "yahoo", label: YAHOO_LABEL[asset.kind], hasVolume: asset.hasVolume };
}

async function fetchYahooTimeframe(symbol: string, tf: ScalpTimeframe): Promise<Candle[]> {
  if (tf === "1m")
    return tail(await cached(`yh:${symbol}:1m`, TTL["1m"], () => yahoo(symbol, "1m", "5d")), 900);
  if (tf === "5m")
    return tail(await cached(`yh:${symbol}:5m`, TTL["5m"], () => yahoo(symbol, "5m", "1mo")), 900);
  if (tf === "15m")
    return tail(await cached(`yh:${symbol}:15m`, TTL["15m"], () => yahoo(symbol, "15m", "1mo")));
  if (tf === "1h" || tf === "4h") {
    const h1 = await cached(`yh:${symbol}:1h`, TTL["1h"], () => yahoo(symbol, "60m", "1y"));
    return tf === "1h" ? tail(h1) : tail(aggregate(h1, fourHour));
  }
  if (tf === "1d")
    return tail(await cached(`yh:${symbol}:1d`, TTL["1d"], () => yahoo(symbol, "1d", "5y")), 1000);
  return tail(await cached(`yh:${symbol}:1w`, TTL["1w"], () => yahoo(symbol, "1wk", "10y")));
}

export async function fetchCandles(
  asset: Asset,
  tf: ScalpTimeframe,
  twelveKey: string | undefined,
  gatewayAuth?: string,
): Promise<Candle[]> {
  if (asset.kind === "crypto") return cryptoCandles(asset, tf);

  if (twelveKey && asset.twelve) {
    const sym = asset.twelve;
    if (tf === "1m")
      return cached(`td:${gatewayAuth ? "gateway" : "direct"}:${sym}:1m`, TTL["1m"], () =>
        twelve(sym, "1min", 750, twelveKey, gatewayAuth),
      );
    if (tf === "5m")
      return cached(`td:${gatewayAuth ? "gateway" : "direct"}:${sym}:5m`, TTL["5m"], () =>
        twelve(sym, "5min", 750, twelveKey, gatewayAuth),
      );
    if (tf === "15m")
      return cached(`td:${gatewayAuth ? "gateway" : "direct"}:${sym}:15m`, TTL["15m"], () =>
        twelve(sym, "15min", 500, twelveKey, gatewayAuth),
      );
    if (tf === "1h" || tf === "4h") {
      const h1 = await cached(`td:${gatewayAuth ? "gateway" : "direct"}:${sym}:1h`, TTL["1h"], () =>
        twelve(sym, "1h", 2000, twelveKey, gatewayAuth),
      );
      return tf === "1h" ? tail(h1) : tail(aggregate(h1, fourHour));
    }
    const d1 = await cached(`td:${gatewayAuth ? "gateway" : "direct"}:${sym}:1d`, TTL["1d"], () =>
      twelve(sym, "1day", 2000, twelveKey, gatewayAuth),
    );
    return tf === "1d" ? tail(d1, 1000) : tail(aggregate(d1, weekKey));
  }

  // Free live spot metals (XAU/USD, XAG/USD, XPT/USD, XPD/USD) and FX (EUR, JPY, CHF)
  if (SWISSQUOTE_SPEC[asset.id]) {
    const sym = asset.yahoo;
    const [spot, baseCandles] = await Promise.all([
      fetchFreeSpotQuote(asset.id),
      sym
        ? fetchYahooTimeframe(sym, tf).catch(async (err) => {
            if (asset.id === "gold") {
              return cached(`binance:PAXGUSDT:${tf}`, TTL[tf], () => binance("PAXGUSDT", tf));
            }
            throw err;
          })
        : Promise.reject(new Error("منبع نمودار تعریف نشده است")),
    ]);
    if (asset.id === "gold" || asset.id === "silver") {
      if (!spot)
        throw new Error("قیمت اسپات زنده موقتاً در دسترس نیست؛ لطفاً چند لحظه دیگر تلاش کنید.");
      return calibrateToSpot(baseCandles, spot, true);
    }
    return spot ? calibrateToSpot(baseCandles, spot, asset.kind === "metal") : baseCandles;
  }

  const sym = asset.yahoo;
  if (!sym) throw new Error("منبع قیمت تعریف نشده است");
  return fetchYahooTimeframe(sym, tf);
}
