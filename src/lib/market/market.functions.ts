import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { TIMEFRAMES, type Candle, type Timeframe } from "@/lib/ta/types";
import { CORE_ASSETS, getAsset, type Asset } from "./assets";
import { fetchCandles, sourceFor } from "./data.server";
import { buildReport, type AssetReport } from "./report";
import { fetchSilverReference } from "./silver.server";

async function loadAll(asset: Asset, twelveKey: string | undefined, gatewayAuth?: string) {
  const candles: Partial<Record<Timeframe, Candle[]>> = {};
  const errors: Partial<Record<Timeframe, string>> = {};
  const results = await Promise.allSettled(
    TIMEFRAMES.map((tf) => fetchCandles(asset, tf, twelveKey, gatewayAuth)),
  );
  results.forEach((r, k) => {
    const tf = TIMEFRAMES[k];
    if (r.status === "fulfilled") candles[tf] = r.value;
    else {
      console.error(`[market] ${asset.id} ${tf}:`, r.reason);
      errors[tf] =
        r.reason instanceof Error && /429/.test(r.reason.message)
          ? "تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید."
          : "دریافت داده این تایم‌فریم موقتاً ناموفق بود.";
    }
  });
  return { candles, errors };
}

export type OverviewItem = Omit<AssetReport, "tfs"> & {
  tfs: { tf: Timeframe; direction: string | null; strength: number | null; trend: string | null }[];
  primary: { label: string; direction: string; strength: number } | null;
};

function toOverview(report: AssetReport): OverviewItem {
  return {
    ...report,
    tfs: report.tfs.map((t) => ({
      tf: t.tf,
      direction: t.analysis?.direction ?? null,
      strength: t.analysis?.strength ?? null,
      trend: t.analysis?.trendState ?? null,
    })),
    primary: report.mtf.rows.length
      ? { label: report.mtf.label, direction: report.mtf.direction, strength: report.mtf.strength }
      : null,
  };
}

async function overviewFor(
  asset: Asset,
  twelveKey: string | undefined,
  gatewayAuth?: string,
): Promise<OverviewItem> {
  const { candles, errors } = await loadAll(asset, twelveKey, gatewayAuth);
  const source = sourceFor(asset, twelveKey);
  if (!Object.keys(candles).length) source.label = errors["1h"] || source.label;
  const report = buildReport(asset, source, candles, errors);
  if (asset.id === "silver" && report.price == null)
    report.referenceQuote = await fetchSilverReference();
  return toOverview(report);
}

/** One asset per call: keeps each request's outbound fetches small. */
export const getOverviewItem = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ id: z.string() }).parse(input))
  .handler(async ({ data }): Promise<OverviewItem> => {
    const asset = getAsset(data.id);
    if (!asset) throw new Error("دارایی پیدا نشد");
    const gatewayKey = process.env["UDC_TWELVE_DATA_API_KEY"];
    return overviewFor(
      asset,
      gatewayKey || process.env["TWELVE_DATA_API_KEY"],
      gatewayKey ? process.env["LOVABLE_API_KEY"] : undefined,
    );
  });

export const getCoreOverview = createServerFn({ method: "GET" }).handler(
  async (): Promise<OverviewItem[]> => {
    const gatewayKey = process.env["UDC_TWELVE_DATA_API_KEY"];
    return Promise.all(
      CORE_ASSETS.map((id) => {
        const asset = getAsset(id);
        if (!asset) throw new Error("دارایی پیدا نشد");
        return overviewFor(
          asset,
          gatewayKey || process.env["TWELVE_DATA_API_KEY"],
          gatewayKey ? process.env["LOVABLE_API_KEY"] : undefined,
        );
      }),
    );
  },
);

export type AssetDetail = AssetReport & { candles: Partial<Record<Timeframe, Candle[]>> };

export const getAssetDetail = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => z.object({ id: z.string() }).parse(input))
  .handler(async ({ data }): Promise<AssetDetail> => {
    const asset = getAsset(data.id);
    if (!asset) throw new Error("دارایی پیدا نشد");
    const gatewayKey = process.env["UDC_TWELVE_DATA_API_KEY"];
    const twelveKey = gatewayKey || process.env["TWELVE_DATA_API_KEY"];
    const gatewayAuth = gatewayKey ? process.env["LOVABLE_API_KEY"] : undefined;
    const { candles, errors } = await loadAll(asset, twelveKey, gatewayAuth);
    const report = buildReport(asset, sourceFor(asset, twelveKey), candles, errors);
    if (asset.id === "silver" && report.price == null)
      report.referenceQuote = await fetchSilverReference();
    const trimmed: Partial<Record<Timeframe, Candle[]>> = {};
    for (const tf of TIMEFRAMES) {
      const rows = candles[tf];
      if (rows) trimmed[tf] = rows.slice(-400);
    }
    return { ...report, candles: trimmed };
  });
