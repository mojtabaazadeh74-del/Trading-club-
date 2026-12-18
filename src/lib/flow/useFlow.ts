import { queryOptions, useQueries, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ASSETS } from "@/lib/market/assets";
import type { Timeframe } from "@/lib/ta/types";
import { getCot, getDerivatives, getFlowSeries, getMacroContext } from "./flow.functions";
import { type FlowResult } from "./engine";
import type { Derivatives, FlowSeries } from "./types";

const STALE: Record<Timeframe, number> = { "15m": 60_000, "1h": 120_000, "4h": 300_000, "1d": 600_000, "1w": 1_800_000 };

export const flowSeriesQuery = (id: string, tf: Timeframe) =>
  queryOptions({
    queryKey: ["flow-series", id, tf],
    queryFn: () => getFlowSeries({ data: { id, tf } }),
    staleTime: STALE[tf],
    retry: 1,
  });

export const macroCtxQuery = () =>
  queryOptions({ queryKey: ["flow-macro-ctx"], queryFn: () => getMacroContext(), staleTime: 30 * 60_000 });
export const cotQuery = () => queryOptions({ queryKey: ["flow-cot"], queryFn: () => getCot(), staleTime: 6 * 3600_000 });
export const derivQuery = (short: string, period: "1H" | "1D") =>
  queryOptions({ queryKey: ["flow-deriv", short, period], queryFn: () => getDerivatives({ data: { short, period } }), staleTime: 5 * 60_000, retry: 0 });

const CRYPTO = ASSETS.filter((a) => a.kind === "crypto");
const MACRO_IDS = ["dxy", "tnx", "vix", "spx"] as const;

export function useFlow(tf: Timeframe): { result: FlowResult | null; loaded: number; total: number; failed: number } {
  const series = useQueries({ queries: ASSETS.map((a) => flowSeriesQuery(a.id, tf)) });
  const macro = useQueries({ queries: MACRO_IDS.map((id) => flowSeriesQuery(id, "1d")) });
  const period = tf === "15m" || tf === "1h" ? "1H" : "1D";
  const deriv = useQueries({ queries: CRYPTO.map((a) => derivQuery(a.short, period)) });
  const ctx = useQuery(macroCtxQuery());
  const cot = useQuery(cotQuery());

  const okSeries = series.map((q) => q.data).filter((d): d is FlowSeries => !!d);
  const stamp = [
    ...series.map((q) => q.dataUpdatedAt),
    ...macro.map((q) => q.dataUpdatedAt),
    ...deriv.map((q) => q.dataUpdatedAt),
    ctx.dataUpdatedAt,
    cot.dataUpdatedAt,
  ].join(",");
  const failed = series.filter((q) => q.isError).length;

  const [result, setResult] = useState<FlowResult | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const request = useRef(0);
  useEffect(() => {
    const worker = new Worker(new URL("./flow.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    worker.onmessage = (e: MessageEvent<{id: number; result?: FlowResult}>) => {
      if (e.data.id === request.current) setResult(e.data.result ?? null);
    };
    return () => { worker.terminate(); workerRef.current = null; };
  }, []);
  useEffect(() => {
    if (okSeries.length < 6) { setResult(null); return; }
    const md = Object.fromEntries(MACRO_IDS.map((id, k) => [id, macro[k].data])) as Record<(typeof MACRO_IDS)[number], FlowSeries | undefined>;
    const dv: Record<string, Derivatives | undefined> = Object.fromEntries(CRYPTO.map((a, k) => [a.id, deriv[k].data]));
    const id = ++request.current;
    workerRef.current?.postMessage({ id, input: { tf, series: okSeries, macroDaily: md, ctx: ctx.data, cot: cot.data, deriv: dv } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tf, stamp]);

  return { result: result?.tf === tf ? result : null, loaded: okSeries.length, total: ASSETS.length, failed };
}
