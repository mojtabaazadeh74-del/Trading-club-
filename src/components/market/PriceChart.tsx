// Browser-only: imported lazily behind <ClientOnly>.
import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import type { Candle } from "@/lib/ta/types";
import * as I from "@/lib/ta/indicators";
import type { Analysis } from "@/lib/ta/signal";

export type Overlays = {
  emas: boolean;
  bands: boolean;
  supertrend: boolean;
  vwap: boolean;
  camarilla: boolean;
  pivots: boolean;
  structure: boolean;
  plan: boolean;
  rsi: boolean;
  macd: boolean;
  astro: boolean;
};

export type ChartAstroMark = { time: number; glyph: string };
const NO_ASTRO: ChartAstroMark[] = [];

/** Resolve a CSS color token to rgba via a 1px canvas (handles oklch). */
function tokenColor(name: string, alpha = 1): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const cv = document.createElement("canvas");
  cv.width = cv.height = 1;
  const ctx = cv.getContext("2d");
  if (!ctx || !raw) return "rgba(128,128,128,1)";
  ctx.fillStyle = raw;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgba(${r},${g},${b},${alpha})`;
}

const line = (c: Candle[], v: number[]) =>
  c.flatMap((x, i) => (I.isNum(v[i]) ? [{ time: x.time as UTCTimestamp, value: v[i] }] : []));

export default function PriceChart({
  candles,
  analysis,
  decimals,
  overlays,
  hasVolume,
  astro = NO_ASTRO,
}: {
  astro?: ChartAstroMark[];
  candles: Candle[];
  analysis: Analysis | null;
  decimals: number;
  overlays: Overlays;
  hasVolume: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || candles.length === 0) return;
    const C = {
      bull: tokenColor("--bull"),
      bear: tokenColor("--bear"),
      bullSoft: tokenColor("--bull", 0.35),
      bearSoft: tokenColor("--bear", 0.35),
      text: tokenColor("--chart-text"),
      grid: tokenColor("--chart-grid"),
      gold: tokenColor("--primary"),
      c1: tokenColor("--chart-1"),
      c2: tokenColor("--chart-2"),
      c3: tokenColor("--chart-3"),
      c4: tokenColor("--chart-4"),
      c5: tokenColor("--chart-5"),
      band: tokenColor("--chart-band", 0.55),
      neutral: tokenColor("--neutral", 0.8),
    };
    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "rgba(0,0,0,0)" },
        textColor: C.text,
        fontFamily: "JetBrains Mono, monospace",
        fontSize: 10,
        panes: { separatorColor: C.grid, separatorHoverColor: C.grid },
      },
      grid: { vertLines: { color: C.grid }, horzLines: { color: C.grid } },
      rightPriceScale: { borderColor: C.grid },
      timeScale: { borderColor: C.grid, timeVisible: true, secondsVisible: false },
      crosshair: { mode: 0 },
      localization: { priceFormatter: (p: number) => p.toFixed(decimals) },
    });
    chartRef.current = chart;

    const close = candles.map((x) => x.close);
    const price = chart.addSeries(CandlestickSeries, {
      upColor: C.bull,
      downColor: C.bear,
      borderUpColor: C.bull,
      borderDownColor: C.bear,
      wickUpColor: C.bull,
      wickDownColor: C.bear,
      priceFormat: { type: "price", precision: decimals, minMove: 1 / 10 ** decimals },
    });
    price.setData(
      candles.map((x) => ({ time: x.time as UTCTimestamp, open: x.open, high: x.high, low: x.low, close: x.close })),
    );

    if (hasVolume) {
      const vol = chart.addSeries(HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" }, lastValueVisible: false, priceLineVisible: false });
      vol.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      vol.setData(candles.map((x) => ({ time: x.time as UTCTimestamp, value: x.volume, color: x.close >= x.open ? C.bullSoft : C.bearSoft })));
    }

    const addLine = (data: { time: UTCTimestamp; value: number }[], color: string, width: 1 | 2 = 1, style = LineStyle.Solid, pane = 0) => {
      const s = chart.addSeries(LineSeries, { color, lineWidth: width, lineStyle: style, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false }, pane);
      s.setData(data);
      return s;
    };

    if (overlays.emas) {
      addLine(line(candles, I.ema(close, 9)), C.c5, 1);
      addLine(line(candles, I.ema(close, 20)), C.c1, 1);
      addLine(line(candles, I.ema(close, 50)), C.c2, 2);
      addLine(line(candles, I.ema(close, 100)), C.c3, 1);
      addLine(line(candles, I.ema(close, 200)), C.c4, 2);
    }
    if (overlays.bands) {
      const bb = I.bollinger(close, 20, 2);
      addLine(line(candles, bb.upper), C.band, 1, LineStyle.Dotted);
      addLine(line(candles, bb.mid), C.band, 1, LineStyle.Dotted);
      addLine(line(candles, bb.lower), C.band, 1, LineStyle.Dotted);
    }
    if (overlays.supertrend) {
      const st = I.supertrend(candles, 10, 3);
      const s = chart.addSeries(LineSeries, { lineWidth: 2, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false });
      s.setData(candles.flatMap((x, i) => (I.isNum(st.line[i]) ? [{ time: x.time as UTCTimestamp, value: st.line[i], color: st.dir[i] > 0 ? C.bull : C.bear }] : [])));
    }
    if (overlays.vwap && hasVolume) {
      const tf = candles.length > 1 ? candles[1].time - candles[0].time : 3600;
      const anchor: I.Anchor = tf <= 3600 ? "day" : tf <= 14400 ? "week" : "month";
      addLine(line(candles, I.vwap(candles, anchor)), C.gold, 1, LineStyle.Dashed);
    }

    const lv = analysis?.levels;
    const priceLine = (p: number, title: string, color: string, style = LineStyle.Dashed) =>
      price.createPriceLine({ price: p, color, lineWidth: 1, lineStyle: style, axisLabelVisible: true, title });
    if (lv && overlays.camarilla) {
      priceLine(lv.camarilla.H4, "H4", C.bearSoft);
      priceLine(lv.camarilla.H3, "H3", C.bear);
      priceLine(lv.camarilla.L3, "L3", C.bull);
      priceLine(lv.camarilla.L4, "L4", C.bullSoft);
    }
    if (lv && overlays.pivots) {
      priceLine(lv.standard.P, "P", C.gold, LineStyle.Solid);
      priceLine(lv.standard.R1, "R1", C.neutral, LineStyle.Dotted);
      priceLine(lv.standard.S1, "S1", C.neutral, LineStyle.Dotted);
      priceLine(lv.standard.R2, "R2", C.neutral, LineStyle.Dotted);
      priceLine(lv.standard.S2, "S2", C.neutral, LineStyle.Dotted);
    }
    const plan = analysis?.plan;
    if (plan && overlays.plan) {
      priceLine(plan.stop, "SL", C.bear, LineStyle.Solid);
      priceLine(plan.tp1, "TP1", C.bull, LineStyle.Solid);
      priceLine(plan.tp2, "TP2", C.bull, LineStyle.Dashed);
      priceLine(plan.tp3, "TP3", C.bull, LineStyle.Dotted);
    }

    const markers: SeriesMarker<Time>[] = [];
    if (analysis && overlays.structure) {
      const first = candles[0].time;
      for (const e of analysis.structure.events.filter((e) => e.time >= first))
        markers.push({
          time: e.time as UTCTimestamp,
          position: e.dir > 0 ? "aboveBar" : "belowBar",
          shape: e.dir > 0 ? "arrowUp" : "arrowDown",
          color: e.dir > 0 ? C.bull : C.bear,
          text: e.type,
        });
    }
    if (overlays.astro && astro.length) {
      // Snap each event (ms) to the bar that contains it; skip events outside the loaded range.
      const first = candles[0].time;
      const lastT = candles[candles.length - 1].time;
      const step = candles.length > 1 ? candles[candles.length - 1].time - candles[candles.length - 2].time : 3600;
      let j = 0;
      for (const ev of [...astro].sort((a, b) => a.time - b.time)) {
        const t = Math.floor(ev.time / 1000);
        if (t < first || t > lastT + step) continue;
        while (j + 1 < candles.length && candles[j + 1].time <= t) j++;
        markers.push({ time: candles[j].time as UTCTimestamp, position: "aboveBar", shape: "circle", color: C.gold, text: ev.glyph });
      }
    }
    if (markers.length) {
      markers.sort((a, b) => (a.time as number) - (b.time as number));
      createSeriesMarkers(price, markers);
    }

    let pane = 1;
    if (overlays.rsi) {
      const r = addLine(line(candles, I.rsi(close, 14)), C.gold, 1, LineStyle.Solid, pane);
      r.createPriceLine({ price: 70, color: C.bearSoft, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" });
      r.createPriceLine({ price: 30, color: C.bullSoft, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" });
      chart.panes()[pane]?.setHeight(90);
      pane++;
    }
    if (overlays.macd) {
      const m = I.macd(close);
      const h = chart.addSeries(HistogramSeries, { lastValueVisible: false, priceLineVisible: false }, pane);
      h.setData(candles.flatMap((x, i) => (I.isNum(m.hist[i]) ? [{ time: x.time as UTCTimestamp, value: m.hist[i], color: m.hist[i] >= 0 ? C.bullSoft : C.bearSoft }] : [])));
      addLine(line(candles, m.line), C.c2, 1, LineStyle.Solid, pane);
      addLine(line(candles, m.signal), C.c4, 1, LineStyle.Solid, pane);
      chart.panes()[pane]?.setHeight(100);
    }

    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, candles.length - 120), to: candles.length + 3 });

    return () => {
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, analysis, decimals, overlays, hasVolume, astro]);

  const extra = (overlays.rsi ? 90 : 0) + (overlays.macd ? 100 : 0);
  return <div ref={ref} dir="ltr" className="w-full" style={{ height: 340 + extra }} />;
}

