// Free context feeds for the money-flow engine (server only):
// alternative.me Fear & Greed, DefiLlama stablecoin supply, OKX derivatives, CFTC COT.
import type { CotMap, Derivatives, MacroContext, Point } from "./types";
import { ASSETS } from "@/lib/market/assets";

const memo = new Map<string, { at: number; data: unknown }>();
const running = new Map<string, Promise<unknown>>();

async function cached<T>(key: string, ttlSec: number, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttlSec * 1000) return hit.data as T;
  const r = running.get(key);
  if (r) return r as Promise<T>;
  const p = load()
    .then((data) => {
      memo.set(key, { at: Date.now(), data });
      return data;
    })
    .finally(() => running.delete(key));
  running.set(key, p);
  return p;
}

async function json(url: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(18000), headers: { "User-Agent": "Mozilla/5.0 (compatible; TradingClub/1.0)" } });
  if (!res.ok) throw new Error(`Request failed [${res.status}] ${url.split("?")[0]}`);
  return res.json();
}

export function macroContext(): Promise<MacroContext> {
  return cached("macro-ctx", 3600, async () => {
    const [fngR, stR] = await Promise.allSettled([
      json("https://api.alternative.me/fng/?limit=90"),
      json("https://stablecoins.llama.fi/stablecoincharts/all"),
    ]);
    const fng =
      fngR.status === "fulfilled"
        ? ((fngR.value?.data ?? []) as { value: string; value_classification: string; timestamp: string }[])
            .map((d) => ({ t: Number(d.timestamp), v: Number(d.value), label: d.value_classification }))
            .reverse()
        : [];
    const stablecoins: Point[] =
      stR.status === "fulfilled"
        ? ((stR.value ?? []) as { date: string; totalCirculatingUSD?: { peggedUSD?: number } }[])
            .slice(-200)
            .map((d) => ({ t: Number(d.date), v: Number(d.totalCirculatingUSD?.peggedUSD ?? 0) }))
            .filter((p) => p.v > 0)
        : [];
    if (fngR.status === "rejected") console.warn("[flow] fear&greed failed", fngR.reason);
    if (stR.status === "rejected") console.warn("[flow] stablecoins failed", stR.reason);
    return { fng, stablecoins };
  });
}

export function derivatives(short: string, period: "1H" | "1D"): Promise<Derivatives> {
  return cached(`deriv:${short}:${period}`, 300, async () => {
    const [fR, oR] = await Promise.allSettled([
      json(`https://www.okx.com/api/v5/public/funding-rate-history?instId=${short}-USDT-SWAP&limit=60`),
      json(`https://www.okx.com/api/v5/rubik/stat/contracts/open-interest-volume?ccy=${short}&period=${period}`),
    ]);
    const funding: Point[] =
      fR.status === "fulfilled" && fR.value?.code === "0"
        ? (fR.value.data as { fundingTime: string; realizedRate?: string; fundingRate: string }[])
            .map((d) => ({ t: Math.floor(Number(d.fundingTime) / 1000), v: Number(d.realizedRate ?? d.fundingRate) }))
            .reverse()
        : [];
    const oi =
      oR.status === "fulfilled" && oR.value?.code === "0"
        ? (oR.value.data as string[][])
            .map((r) => ({ t: Math.floor(Number(r[0]) / 1000), oi: Number(r[1]), vol: Number(r[2]) }))
            .reverse()
        : [];
    return { funding, oi };
  });
}

const COT_URL: Record<"disagg" | "tff", { ds: string; long: string; short: string }> = {
  disagg: { ds: "72hh-3qpy", long: "m_money_positions_long_all", short: "m_money_positions_short_all" },
  tff: { ds: "gpe5-46if", long: "lev_money_positions_long", short: "lev_money_positions_short" },
};

/** ~3 years of weekly COT rows for every market that has a CFTC contract. */
export function cotAll(): Promise<CotMap> {
  return cached("cot", 6 * 3600, async () => {
    const out: CotMap = {};
    const since = new Date(Date.now() - 3 * 365 * 86400_000).toISOString().slice(0, 10);
    await Promise.all(
      (["disagg", "tff"] as const).map(async (rep) => {
        const spec = COT_URL[rep];
        const list = ASSETS.filter((a) => a.cot?.report === rep);
        if (!list.length) return;
        const codes = list.map((a) => `'${a.cot?.code}'`).join(",");
        const where = encodeURIComponent(`cftc_contract_market_code in(${codes}) AND report_date_as_yyyy_mm_dd >= '${since}'`);
        const select = encodeURIComponent(`cftc_contract_market_code,report_date_as_yyyy_mm_dd,${spec.long},${spec.short},open_interest_all`);
        try {
          const rows = (await json(
            `https://publicreporting.cftc.gov/resource/${spec.ds}.json?$where=${where}&$select=${select}&$order=report_date_as_yyyy_mm_dd&$limit=10000`,
          )) as Record<string, string>[];
          for (const r of rows) {
            const a = list.find((x) => x.cot?.code === r["cftc_contract_market_code"]);
            if (!a) continue;
            (out[a.id] ??= []).push({
              t: Math.floor(Date.parse(r["report_date_as_yyyy_mm_dd"] + "Z") / 1000),
              net: Number(r[spec.long] ?? 0) - Number(r[spec.short] ?? 0),
              oi: Number(r["open_interest_all"] ?? 0),
            });
          }
        } catch (e) {
          console.warn(`[flow] COT ${rep} failed`, e instanceof Error ? e.message : e);
        }
      }),
    );
    return out;
  });
}
