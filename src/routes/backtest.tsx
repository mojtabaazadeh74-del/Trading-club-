import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpLeft,
  BookPlus,
  Check,
  Download,
  LoaderCircle,
  Play,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ASSETS, type Asset, type AssetId } from "@/lib/market/assets";
import { SCALP_TIMEFRAMES, SCALP_TF_LABEL, type ScalpTimeframe } from "@/lib/ta/types";
import { fmtPct, fmtPrice } from "@/lib/market/format";
import { getBacktestSeries } from "@/lib/quant/quant.functions";
import {
  runScalpBacktest,
  type BacktestConfig,
  type ScalpMode,
  type ScalpTrade,
  type TpTarget,
} from "@/lib/quant/backtest";
import { calibrateAssetRegime } from "@/lib/quant/calibration";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/backtest")({
  head: () => ({
    meta: [
      { title: "بک‌تست خودکار اسکلپ و دقت سیگنال — تریدینگ کلاب" },
      {
        name: "description",
        content:
          "شبیه‌سازی و ثبت خودکار معاملات اسکلپی با نقاط ورود، حد ضرر، حد سود و سنجش دقت سیگنال‌ها و شبیه‌سازی مونت‌کارلو.",
      },
    ],
  }),
  component: BacktestPage,
});

const SCALP_TFS: ScalpTimeframe[] = SCALP_TIMEFRAMES;
const MODES: { id: ScalpMode; label: string; hint: string }[] = [
  { id: "scalp-fast", label: "اسکلپ سریع", hint: "پولبک روند با آستانه ADX۲۰ و ورودهای بیشتر" },
  { id: "balanced", label: "استاندارد", hint: "هم‌جهتی EMA/Supertrend با فیلتر کشیدگی و شیب روند" },
  { id: "strict", label: "فیلتر سخت‌گیر", hint: "روند قوی (ADX۲۶+) با تایید جریان حجم OBV" },
];
const TP_TARGETS: { id: TpTarget; label: string }[] = [
  { id: "tp1", label: "۱.۵۵R (TP1)" },
  { id: "tp2", label: "۲.۲R (TP2)" },
  { id: "tp3", label: "۳.۲R (TP3)" },
];

function defaultFeeBpsForAsset(kind: Asset["kind"]): string {
  if (kind === "fx") return "1";
  if (kind === "crypto") return "4";
  return "1.5";
}

const fa = (x: number, d = 1) =>
  Number.isFinite(x)
    ? x.toLocaleString("fa-IR", { maximumFractionDigits: d, minimumFractionDigits: d })
    : "—";

const fmtDate = (sec: number | null) =>
  sec
    ? new Date(sec * 1000).toLocaleString("fa-IR", {
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "فعال (باز)";

function BacktestPage() {
  const [assetId, setAssetId] = useState<AssetId>("gold");
  const [tf, setTf] = useState<ScalpTimeframe>("5m");
  const [mode, setMode] = useState<ScalpMode>("balanced");
  const [tpTarget, setTpTarget] = useState<TpTarget>("tp1");
  const [usePullback, setUsePullback] = useState(false);
  const [riskPct, setRiskPct] = useState("1");
  const [feeBps, setFeeBps] = useState(() => defaultFeeBpsForAsset("metal"));
  const [feeTouched, setFeeTouched] = useState(false);
  const [sideFilter, setSideFilter] = useState<"all" | "buy" | "sell" | "open">("all");
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [savingBatch, setSavingBatch] = useState(false);

  const asset = useMemo(() => ASSETS.find((a) => a.id === assetId) ?? ASSETS[0], [assetId]);

  function handleAssetChange(nextId: AssetId) {
    setAssetId(nextId);
    if (!feeTouched) {
      const next = ASSETS.find((a) => a.id === nextId);
      if (next) setFeeBps(defaultFeeBpsForAsset(next.kind));
    }
  }

  const query = useQuery({
    queryKey: ["backtest-series", assetId, tf],
    queryFn: () => getBacktestSeries({ data: { id: assetId, tf } }),
    staleTime: 60_000,
    retry: 1,
  });

  const config: BacktestConfig = useMemo(
    () => ({
      tf,
      mode,
      tpTarget,
      feeBps: Math.max(0, Number(feeBps) || 0),
      riskPerTradePct: Math.max(0.1, Math.min(5, Number(riskPct) || 1)),
      usePullback,
      allowOverlap: false,
      maxHoldBars: tf === "1m" ? 60 : tf === "5m" ? 48 : tf === "15m" ? 48 : tf === "1h" ? 36 : 24,
    }),
    [tf, mode, tpTarget, feeBps, riskPct, usePullback],
  );

  const result = useMemo(() => {
    if (!query.data?.candles.length) return null;
    return runScalpBacktest(
      query.data.candles,
      query.data.dailyCandles,
      query.data.hasVolume,
      config,
    );
  }, [query.data, config]);

  const calibration = useMemo(() => {
    if (!query.data?.candles.length) return null;
    return calibrateAssetRegime(query.data.candles, tf, query.data.hasVolume);
  }, [query.data, tf]);

  const filteredTrades = useMemo(() => {
    if (!result) return [];
    return result.trades.filter((t) => {
      if (sideFilter === "open") return t.status === "open";
      if (sideFilter === "buy") return t.side === "buy";
      if (sideFilter === "sell") return t.side === "sell";
      return true;
    });
  }, [result, sideFilter]);

  async function saveTradeToJournal(t: ScalpTrade) {
    try {
      const { error } = await supabase.from("trade_journal").insert({
        asset_id: asset.id,
        direction: t.side,
        entry: Number(t.entry.toFixed(asset.decimals)),
        stop: Number(t.stop.toFixed(asset.decimals)),
        target: Number(t.targetUsed.toFixed(asset.decimals)),
        status: t.status === "open" ? "open" : "closed",
        notes: `[بک‌تست اسکلپ ${SCALP_TF_LABEL[tf]} · قدرت ${t.strength}] دلایل: ${t.reasons.join(" | ")} · نتیجه: ${t.status === "open" ? "در جریان" : `${t.rMultiple}R`}`,
      });
      if (error) {
        toast.error("برای ذخیره در ژورنال ابتدا وارد حساب شوید یا اتصال را بررسی کنید.");
        return false;
      }
      setSavedIds((prev) => ({ ...prev, [t.id]: true }));
      return true;
    } catch {
      toast.error("ذخیره در ژورنال ناموفق بود.");
      return false;
    }
  }

  async function saveLatestBatch() {
    if (!result?.trades.length) return;
    setSavingBatch(true);
    const targets = result.trades.filter((t) => !savedIds[t.id]).slice(0, 10);
    let count = 0;
    for (const t of targets) {
      const ok = await saveTradeToJournal(t);
      if (ok) count++;
      else break;
    }
    setSavingBatch(false);
    if (count > 0) toast.success(`${count.toLocaleString("fa-IR")} معامله اسکلپ در ژورنال ثبت شد.`);
  }

  function exportCsv() {
    if (!result?.trades.length) return;
    const header = [
      "id",
      "asset",
      "tf",
      "side",
      "entryTime",
      "exitTime",
      "entry",
      "stop",
      "target",
      "exitPrice",
      "status",
      "rMultiple",
      "pnlPct",
      "strength",
      "reasons",
    ].join(",");
    const rows = result.trades.map((t) =>
      [
        t.id,
        asset.ticker,
        tf,
        t.side,
        new Date(t.entryTime * 1000).toISOString(),
        t.exitTime ? new Date(t.exitTime * 1000).toISOString() : "",
        t.entry,
        t.stop,
        t.targetUsed,
        t.exitPrice ?? "",
        t.status,
        t.rMultiple,
        t.pnlPct,
        t.strength,
        `"${t.reasons.join(" ; ").replace(/"/g, '""')}"`,
      ].join(","),
    );
    const csv = `\uFEFF${header}\n${rows.join("\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `scalp-backtest-${asset.id}-${tf}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="mx-auto max-w-7xl px-4 pb-14 pt-6 md:pt-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-primary/25 pb-5">
        <div>
          <p className="eyebrow text-primary">Walk-Forward Scalp Lab · Monte Carlo</p>
          <h1 className="mt-2 text-2xl font-extrabold text-gold-gradient md:text-3xl">
            آزمایشگاه بک‌تست خودکار اسکلپ و دقت سیگنال
          </h1>
          <p className="mt-2 max-w-2xl text-xs leading-6 text-muted-foreground">
            شبیه‌سازی علّی (بدون نگاه به آینده) روی کندل‌های واقعی بازار؛ هر معامله به‌صورت خودکار با
            نقطه ورود، حد ضرر، حد سود و دلایل کلیدی ثبت و ارزیابی می‌شود.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" disabled={!result?.trades.length} onClick={exportCsv}>
            <Download className="size-4" />
            خروجی CSV
          </Button>
          <Button
            size="sm"
            disabled={savingBatch || !result?.trades.length}
            onClick={() => void saveLatestBatch()}
          >
            {savingBatch ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <BookPlus className="size-4" />
            )}
            ثبت ۱۰ معامله اخیر در ژورنال
          </Button>
        </div>
      </header>

      {/* Controls */}
      <section className="panel mb-6 p-4 md:p-5">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
          <label className="text-xs lg:col-span-2">
            <span className="text-muted-foreground">انتخاب دارایی</span>
            <select
              aria-label="انتخاب دارایی بک‌تست"
              value={assetId}
              onChange={(e) => handleAssetChange(e.target.value as AssetId)}
              className="mt-1.5 block w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
            >
              {ASSETS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.ticker})
                </option>
              ))}
            </select>
          </label>

          <div className="text-xs lg:col-span-2">
            <span className="text-muted-foreground">تایم‌فریم اسکلپ</span>
            <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-muted/60 p-1 sm:flex">
              {SCALP_TFS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTf(t)}
                  className={cn(
                    "flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                    tf === t
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {SCALP_TF_LABEL[t]}
                </button>
              ))}
            </div>
            {tf === "1m" && (
              <p className="mt-1.5 text-[11px] leading-5 text-caution">
                در تایم ۱ دقیقه نویز و اثر اسپرد/کارمزد بالاست؛ دقت معاملات را حتماً با ۵ دقیقه
                مقایسه کنید.
              </p>
            )}
          </div>

          <div className="text-xs lg:col-span-2">
            <span className="text-muted-foreground">حساسیت ورود</span>
            <div className="mt-1.5 flex gap-1 rounded-lg bg-muted/60 p-1">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  title={m.hint}
                  onClick={() => setMode(m.id)}
                  className={cn(
                    "flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                    mode === m.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-4 border-t border-border/60 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="text-xs">
            <span className="text-muted-foreground">هدف حد سود</span>
            <div className="mt-1.5 flex gap-1 rounded-lg bg-muted/60 p-1">
              {TP_TARGETS.map((tp) => (
                <button
                  key={tp.id}
                  type="button"
                  onClick={() => setTpTarget(tp.id)}
                  className={cn(
                    "flex-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors",
                    tpTarget === tp.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tp.label}
                </button>
              ))}
            </div>
          </div>

          <div className="text-xs">
            <span className="text-muted-foreground">نوع نقطه ورود</span>
            <div className="mt-1.5 flex gap-1 rounded-lg bg-muted/60 p-1">
              <button
                type="button"
                title="ورود در قیمت بازگشایی کندل بعدی پس از تایید پولبک"
                onClick={() => setUsePullback(false)}
                className={cn(
                  "flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
                  !usePullback
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                ورود لحظه‌ای
              </button>
              <button
                type="button"
                title="ثبت سفارش محدود بین بسته شدن کندل و EMA 9"
                onClick={() => setUsePullback(true)}
                className={cn(
                  "flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
                  usePullback
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                ورود در پولبک
              </button>
            </div>
          </div>

          <label className="text-xs">
            <span className="text-muted-foreground">ریسک هر معامله (٪)</span>
            <Input
              dir="ltr"
              type="number"
              step="0.25"
              min="0.2"
              max="5"
              value={riskPct}
              onChange={(e) => setRiskPct(e.target.value)}
              className="mt-1.5 h-8"
            />
          </label>

          <label className="text-xs">
            <span className="text-muted-foreground">کارمزد و اسلیپیج (bps)</span>
            <Input
              dir="ltr"
              type="number"
              step="0.5"
              min="0"
              max="50"
              value={feeBps}
              onChange={(e) => {
                setFeeTouched(true);
                setFeeBps(e.target.value);
              }}
              className="mt-1.5 h-8"
            />
          </label>
        </div>

        {query.data && (
          <p className="mt-3 flex flex-wrap items-center gap-2 text-[0.72rem] text-muted-foreground">
            <span>منبع داده: {query.data.sourceLabel}</span>
            <span aria-hidden="true">·</span>
            <span>تعداد کندل بسته‌شده: {query.data.candles.length.toLocaleString("fa-IR")}</span>
            <span aria-hidden="true">·</span>
            <Link to="/asset/$id" params={{ id: assetId }} className="text-primary hover:underline">
              باز کردن صفحه تحلیل {asset.name} ↗
            </Link>
          </p>
        )}
      </section>

      {query.isPending && (
        <div className="panel flex items-center justify-center gap-3 py-16 text-sm text-muted-foreground">
          <LoaderCircle className="size-5 animate-spin text-primary" />
          در حال دریافت کندل‌های تاریخی و اجرای بک‌تست علّی...
        </div>
      )}

      {query.isError && (
        <div className="panel p-6 text-center text-sm text-caution">
          دریافت داده تاریخی این دارایی موقتاً ناموفق بود؛ لطفاً دارایی یا تایم‌فریم دیگری را امتحان
          کنید.
        </div>
      )}

      {result && (
        <>
          {/* KPI Grid */}
          <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <article className="panel p-4">
              <p className="text-xs text-muted-foreground">دقت کل سیگنال‌ها (Win Rate)</p>
              <p
                className={cn(
                  "num mt-2 text-2xl font-extrabold",
                  result.stats.winRate >= 50 ? "text-bull" : "text-caution",
                )}
              >
                {fa(result.stats.winRate, 1)}٪
              </p>
              <p className="mt-2 text-[0.72rem] text-muted-foreground">
                خرید: {fa(result.stats.buyWinRate, 0)}٪ (
                {result.stats.buyTotal.toLocaleString("fa-IR")}) · فروش:{" "}
                {fa(result.stats.sellWinRate, 0)}٪ ({result.stats.sellTotal.toLocaleString("fa-IR")}
                )
              </p>
            </article>

            <article className="panel p-4">
              <p className="text-xs text-muted-foreground">ضریب سود و امید ریاضی</p>
              <p className="num mt-2 text-2xl font-extrabold text-primary">
                PF {fa(result.stats.profitFactor, 2)}
              </p>
              <p className="mt-2 text-[0.72rem] text-muted-foreground">
                امید ریاضی: <span className="num">{fa(result.stats.expectancyR, 2)}R</span> · شارپ:{" "}
                <span className="num">{fa(result.stats.sharpe, 2)}</span>
              </p>
            </article>

            <article className="panel p-4">
              <p className="text-xs text-muted-foreground">بازده تجمعی و افت سرمایه</p>
              <p
                className={cn(
                  "num mt-2 text-2xl font-extrabold",
                  result.stats.totalReturnPct >= 0 ? "text-bull" : "text-bear",
                )}
              >
                {fmtPct(result.stats.totalReturnPct)}
              </p>
              <p className="mt-2 text-[0.72rem] text-muted-foreground">
                بیشترین افت (Max DD):{" "}
                <span className="num text-bear">{fa(result.stats.maxDrawdownPct, 1)}٪</span> · کل
                معاملات: {result.stats.total.toLocaleString("fa-IR")}
              </p>
            </article>

            <article className="panel gold-frame p-4">
              <p className="text-xs text-muted-foreground">
                مونت‌کارلو ({result.monteCarlo.runs.toLocaleString("fa-IR")} سناریو)
              </p>
              <p className="num mt-2 text-2xl font-extrabold text-primary">
                {fa(result.monteCarlo.probProfit, 0)}٪ شانس سود
              </p>
              <p className="mt-2 text-[0.72rem] text-muted-foreground">
                میانه: {fmtPct(result.monteCarlo.p50Pct)} · بدترین ۵٪:{" "}
                {fmtPct(result.monteCarlo.p5Pct)} · نیم-کلی:{" "}
                <span className="num font-bold text-primary">
                  {fa(result.stats.halfKellyPct, 2)}٪
                </span>
              </p>
            </article>
          </section>

          {/* Equity Curve */}
          {result.equity.length > 1 && (
            <section className="panel mb-6 p-4 md:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="eyebrow text-primary">Equity Curve · Compounded R</p>
                  <h2 className="mt-1 text-base font-bold">روند رشد سرمایه (از پایه ۱۰۰)</h2>
                </div>
                <span className="text-xs text-muted-foreground">
                  میانگین نگهداری هر اسکلپ: {fa(result.stats.avgBars, 1)} کندل
                </span>
              </div>
              <div className="h-56 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={result.equity}>
                    <defs>
                      <linearGradient id="eqGold" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="oklch(0.82 0.135 82)" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="oklch(0.82 0.135 82)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis
                      dataKey="time"
                      tickFormatter={(v: number) =>
                        new Date(v * 1000).toLocaleDateString("fa-IR", {
                          month: "2-digit",
                          day: "2-digit",
                        })
                      }
                      tick={{ fontSize: 10, fill: "#94a3b8" }}
                    />
                    <YAxis domain={["auto", "auto"]} tick={{ fontSize: 10, fill: "#94a3b8" }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "rgba(18, 20, 28, 0.94)",
                        borderColor: "rgba(212, 175, 55, 0.35)",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                      labelFormatter={(v: number) => fmtDate(v)}
                    />
                    <Area
                      type="monotone"
                      dataKey="equity"
                      name="سرمایه"
                      stroke="oklch(0.82 0.135 82)"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#eqGold)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {/* Trigger Attribution + ML Regime Calibration */}
          <section className="mb-6 grid gap-4 lg:grid-cols-2">
            <div className="panel p-4 md:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <p className="eyebrow text-primary">Trigger Attribution</p>
                  <h2 className="mt-1 text-base font-bold">دقت دلایل کلیدی ورود</h2>
                </div>
                <Activity className="size-4 text-primary" />
              </div>
              {result.triggers.length ? (
                <div className="space-y-2.5">
                  {result.triggers.map((tr) => (
                    <div
                      key={tr.reason}
                      className="flex items-center justify-between gap-3 border-b border-border/60 pb-2 text-xs last:border-0"
                    >
                      <span className="min-w-0 flex-1 truncate">{tr.reason}</span>
                      <span className="num shrink-0 text-muted-foreground">
                        {tr.wins.toLocaleString("fa-IR")}/{tr.total.toLocaleString("fa-IR")}
                      </span>
                      <span
                        className={cn(
                          "num w-14 shrink-0 text-left font-bold",
                          tr.winRate >= 55
                            ? "text-bull"
                            : tr.winRate < 45
                              ? "text-bear"
                              : "text-primary",
                        )}
                      >
                        {fa(tr.winRate, 0)}٪
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  برای استخراج آمار دلایل، حداقل به ۲ معامله بسته با هر دلیل نیاز است.
                </p>
              )}
            </div>

            {calibration && (
              <div className="panel p-4 md:p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="eyebrow text-primary">Adaptive Regime Calibration</p>
                    <h2 className="mt-1 text-base font-bold">
                      کالیبراسیون رژیم ({calibration.regimeLabel})
                    </h2>
                  </div>
                  <ShieldCheck className="size-4 text-primary" />
                </div>
                <p className="mb-3 text-xs leading-6 text-muted-foreground">
                  احتمال کالیبره‌شده رسیدن به TP1 قبل از SL در رژیم فعلی:{" "}
                  <strong className="num text-primary">{calibration.calibratedTp1Prob}٪</strong> ·{" "}
                  {calibration.confidenceLabel} ({calibration.regimeSamples.toLocaleString("fa-IR")}{" "}
                  نمونه هم‌رژیم)
                </p>
                <div className="space-y-2">
                  {calibration.weights.map((w) => (
                    <div
                      key={w.key}
                      className="flex items-center justify-between gap-3 border-b border-border/60 pb-1.5 text-xs last:border-0"
                    >
                      <span>{w.label}</span>
                      <span className="text-muted-foreground">
                        دقت <b className="num text-foreground">{w.hitRate}٪</b> · وزن پایه{" "}
                        <span className="num">{w.baseWeight}</span> ← بهینه{" "}
                        <b className="num text-primary">{w.adaptiveWeight}</b>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Auto-Recorded Scalp Trades Ledger */}
          <section className="panel p-4 md:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="eyebrow text-primary">Auto-Logged Scalp Ledger</p>
                <h2 className="mt-1 text-base font-bold">
                  لیست معاملات اسکلپ ثبت‌شده خودکار ({filteredTrades.length.toLocaleString("fa-IR")}
                  )
                </h2>
              </div>
              <div className="flex flex-wrap gap-1 rounded-lg bg-muted/60 p-1 text-xs">
                {[
                  { id: "all", label: "همه" },
                  { id: "buy", label: "فقط خرید (BUY)" },
                  { id: "sell", label: "فقط فروش (SELL)" },
                  { id: "open", label: "فعال (باز)" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSideFilter(f.id as typeof sideFilter)}
                    className={cn(
                      "rounded-md px-2.5 py-1 font-medium transition-colors",
                      sideFilter === f.id
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTrades.length ? (
              <div className="space-y-3">
                {filteredTrades.slice(0, 60).map((t) => {
                  const isBuy = t.side === "buy";
                  const tone =
                    t.status === "win"
                      ? "text-bull"
                      : t.status === "loss"
                        ? "text-bear"
                        : "text-primary";
                  return (
                    <article
                      key={t.id}
                      className="rounded-xl border border-border/70 bg-background/50 p-3.5 transition-colors hover:border-primary/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5 text-sm font-bold">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1",
                              isBuy ? "text-bull" : "text-bear",
                            )}
                          >
                            {isBuy ? (
                              <ArrowUpLeft className="size-4" />
                            ) : (
                              <ArrowDownLeft className="size-4" />
                            )}
                            {isBuy ? "خرید (BUY)" : "فروش (SELL)"}
                          </span>
                          <span className="text-xs font-normal text-muted-foreground">
                            · قدرت <b className="num text-foreground">{t.strength}</b> · {t.regime}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <span className={cn("num font-bold", tone)}>
                            {t.status === "win"
                              ? `سود +${fa(t.rMultiple, 2)}R (${fmtPct(t.pnlPct)})`
                              : t.status === "loss"
                                ? `حد ضرر ${fa(t.rMultiple, 2)}R (${fmtPct(t.pnlPct)})`
                                : `معامله باز ${fa(t.rMultiple, 2)}R`}
                          </span>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                            disabled={!!savedIds[t.id]}
                            onClick={() => void saveTradeToJournal(t)}
                          >
                            {savedIds[t.id] ? (
                              <>
                                <Check className="size-3.5 text-bull" />
                                ثبت شد
                              </>
                            ) : (
                              <>
                                <Play className="size-3.5 text-primary" />
                                ثبت در ژورنال
                              </>
                            )}
                          </Button>
                        </div>
                      </div>

                      <div className="mt-2.5 grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-5">
                        <div>
                          <span className="text-muted-foreground">ورود: </span>
                          <b className="num">{fmtPrice(t.entry, asset.decimals)}</b>
                        </div>
                        <div>
                          <span className="text-muted-foreground">حد ضرر: </span>
                          <b className="num text-bear">{fmtPrice(t.stop, asset.decimals)}</b>
                        </div>
                        <div>
                          <span className="text-muted-foreground">حد سود هدف: </span>
                          <b className="num text-bull">{fmtPrice(t.targetUsed, asset.decimals)}</b>
                        </div>
                        <div>
                          <span className="text-muted-foreground">زمان ورود: </span>
                          <span className="num">{fmtDate(t.entryTime)}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">نوسان (MFE / MAE): </span>
                          <span className="num">
                            +{fa(t.mfeR, 1)}R / -{fa(t.maeR, 1)}R
                          </span>
                        </div>
                      </div>

                      <div className="mt-2.5 border-t border-border/50 pt-2 text-xs text-muted-foreground">
                        <span className="font-semibold text-foreground/90">دلایل کلیدی ورود: </span>
                        {t.reasons.join(" · ")}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                <TrendingUp className="size-4" />
                در این فیلتر معامله‌ای ثبت نشد؛ حالت «اسکلپ سریع» یا فیلتر «همه» را انتخاب کنید.
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
