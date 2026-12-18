// Real order-flow microstructure (OKX taker buy/sell & long-short ratio) + institutional ETF flow proxies (GLD, SLV, IBIT).
import { getAsset } from "@/lib/market/assets";

export type TakerSummary = {
  buyUsd: number;
  sellUsd: number;
  buyRatioPct: number;
  netDeltaUsd: number;
  longShortRatio: number | null;
  sentiment: "فشار خرید تهاجمی" | "فشار فروش تهاجمی" | "متعادل";
  updatedAt: number;
};

export type EtfFlowProxy = {
  symbol: string;
  name: string;
  price: number;
  chg1dPct: number;
  chg5dPct: number;
  relVolume: number;
  flowSignal: "ورود حجم نهادی" | "خروج / عرضه نهادی" | "خنثی";
};

export type OrderFlowSnapshot = {
  assetId: string;
  taker: TakerSummary | null;
  etf: EtfFlowProxy | null;
};

const memo = new Map<string, { at: number; data: unknown }>();

async function cached<T>(key: string, ttlSec: number, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttlSec * 1000) return hit.data as T;
  const data = await load();
  memo.set(key, { at: Date.now(), data });
  return data;
}

async function getJson(url: string, headers?: Record<string, string>) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(10000),
    headers: { "User-Agent": "Mozilla/5.0 (compatible; TradingClub/1.0)", ...headers },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const ETF_MAP: Record<string, { symbol: string; name: string }> = {
  gold: { symbol: "GLD", name: "صندوق طلای SPDR (GLD)" },
  silver: { symbol: "SLV", name: "صندوق نقره iShares (SLV)" },
  btc: { symbol: "IBIT", name: "صندوق بیت‌کوین بلک‌راک (IBIT)" },
  eth: { symbol: "ETHA", name: "صندوق اتریوم بلک‌راک (ETHA)" },
  oil: { symbol: "USO", name: "صندوق نفت آمریکا (USO)" },
  ndx: { symbol: "QQQ", name: "صندوق نزدک Invesco (QQQ)" },
  spx: { symbol: "SPY", name: "صندوق S&P500 (SPY)" },
};

async function fetchOkxMicrostructure(short: string): Promise<TakerSummary | null> {
  const [takerRes, lsRes] = await Promise.allSettled([
    getJson(
      `https://www.okx.com/api/v5/rubik/stat/taker-volume?ccy=${short}&instType=CONTRACTS&period=1H`,
    ),
    getJson(
      `https://www.okx.com/api/v5/rubik/stat/contracts/long-short-account-ratio?ccy=${short}&period=1H`,
    ),
  ]);

  if (takerRes.status !== "fulfilled" || takerRes.value?.code !== "0") return null;
  const rows = (takerRes.value.data ?? []) as string[][];
  if (!rows.length) return null;

  // Sum latest 6 hours for stable taker pressure reading
  const recent = rows.slice(0, 6);
  let buyUsd = 0;
  let sellUsd = 0;
  for (const r of recent) {
    sellUsd += Number(r[1] ?? 0);
    buyUsd += Number(r[2] ?? 0);
  }
  const total = buyUsd + sellUsd;
  if (total <= 0) return null;

  const buyRatioPct = (buyUsd / total) * 100;
  const netDeltaUsd = buyUsd - sellUsd;
  const sentiment: TakerSummary["sentiment"] =
    buyRatioPct >= 52.5 ? "فشار خرید تهاجمی" : buyRatioPct <= 47.5 ? "فشار فروش تهاجمی" : "متعادل";

  let longShortRatio: number | null = null;
  if (lsRes.status === "fulfilled" && lsRes.value?.code === "0") {
    const lsRows = (lsRes.value.data ?? []) as string[][];
    const val = Number(lsRows[0]?.[1]);
    if (Number.isFinite(val) && val > 0) longShortRatio = val;
  }

  return {
    buyUsd,
    sellUsd,
    buyRatioPct: Number(buyRatioPct.toFixed(1)),
    netDeltaUsd,
    longShortRatio,
    sentiment,
    updatedAt: Math.floor(Number(rows[0]?.[0] ?? Date.now()) / 1000),
  };
}

async function fetchEtfProxy(assetId: string): Promise<EtfFlowProxy | null> {
  const spec = ETF_MAP[assetId];
  if (!spec) return null;
  try {
    const j = await getJson(
      `https://query1.finance.yahoo.com/v8/finance/chart/${spec.symbol}?interval=1d&range=1mo`,
    );
    const r = j?.chart?.result?.[0];
    const q = r?.indicators?.quote?.[0];
    const closes = ((q?.close ?? []) as (number | null)[]).filter(
      (x): x is number => x != null && Number.isFinite(x),
    );
    const vols = ((q?.volume ?? []) as (number | null)[]).filter(
      (x): x is number => x != null && Number.isFinite(x) && x > 0,
    );
    if (closes.length < 6 || vols.length < 6) return null;

    const last = closes[closes.length - 1];
    const prev1 = closes[closes.length - 2];
    const prev5 = closes[Math.max(0, closes.length - 6)];
    const avgVol = vols.slice(0, -1).reduce((s, x) => s + x, 0) / (vols.length - 1);
    const lastVol = vols[vols.length - 1];
    const relVolume = avgVol > 0 ? lastVol / avgVol : 1;
    const chg1dPct = prev1 > 0 ? ((last - prev1) / prev1) * 100 : 0;
    const chg5dPct = prev5 > 0 ? ((last - prev5) / prev5) * 100 : 0;

    let flowSignal: EtfFlowProxy["flowSignal"] = "خنثی";
    if (relVolume >= 1.15 && chg1dPct > 0.25) flowSignal = "ورود حجم نهادی";
    else if (relVolume >= 1.15 && chg1dPct < -0.25) flowSignal = "خروج / عرضه نهادی";

    return {
      symbol: spec.symbol,
      name: spec.name,
      price: Number(last.toFixed(2)),
      chg1dPct: Number(chg1dPct.toFixed(2)),
      chg5dPct: Number(chg5dPct.toFixed(2)),
      relVolume: Number(relVolume.toFixed(2)),
      flowSignal,
    };
  } catch {
    return null;
  }
}

export async function getOrderFlowSnapshot(assetId: string): Promise<OrderFlowSnapshot> {
  const asset = getAsset(assetId);
  if (!asset) return { assetId, taker: null, etf: null };

  return cached(`orderflow:${assetId}`, 180, async () => {
    const [taker, etf] = await Promise.all([
      asset.kind === "crypto" ? fetchOkxMicrostructure(asset.short) : Promise.resolve(null),
      fetchEtfProxy(asset.id),
    ]);
    return { assetId: asset.id, taker, etf };
  });
}
