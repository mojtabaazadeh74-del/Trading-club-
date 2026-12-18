import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Bell, BellRing, Cpu, FlaskConical, Layers, Trash2 } from "lucide-react";
import { getOrderFlow } from "@/lib/quant/quant.functions";
import { calibrateAssetRegime } from "@/lib/quant/calibration";
import {
  ALERT_KIND_LABEL,
  appendAlertHit,
  loadAlertRules,
  saveAlertRules,
  type AlertKind,
  type AlertRule,
} from "@/lib/quant/alerts";
import type { Analysis } from "@/lib/ta/signal";
import type { Candle, Timeframe } from "@/lib/ta/types";
import { fmtPct, fmtPrice } from "@/lib/market/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const fa = (x: number, d = 1) =>
  Number.isFinite(x)
    ? x.toLocaleString("fa-IR", { maximumFractionDigits: d, minimumFractionDigits: d })
    : "—";

const fmtUsdCompact = (x: number) => {
  const abs = Math.abs(x);
  const sgn = x < 0 ? "-" : "+";
  if (abs >= 1e9) return `${sgn}${(abs / 1e9).toFixed(2)}B$`;
  if (abs >= 1e6) return `${sgn}${(abs / 1e6).toFixed(1)}M$`;
  return `${sgn}$${Math.round(abs).toLocaleString("en-US")}`;
};

export function QuantMicrostructureSection({
  assetId,
  assetName,
  decimals,
  tf,
  candles,
  analysis,
  hasVolume,
}: {
  assetId: string;
  assetName: string;
  decimals: number;
  tf: Timeframe;
  candles: Candle[];
  analysis: Analysis | null;
  hasVolume: boolean;
}) {
  const flowQ = useQuery({
    queryKey: ["order-flow", assetId],
    queryFn: () => getOrderFlow({ data: { id: assetId } }),
    staleTime: 120_000,
    retry: 0,
  });

  const calibration = useMemo(
    () => (candles.length >= 95 ? calibrateAssetRegime(candles, tf, hasVolume) : null),
    [candles, tf, hasVolume],
  );

  // Smart real-time alert rules + evaluator
  const [rules, setRules] = useState<AlertRule[]>(() => loadAlertRules());
  const [kind, setKind] = useState<AlertKind>("pullback");
  const [targetPrice, setTargetPrice] = useState("");

  const assetRules = useMemo(() => rules.filter((r) => r.assetId === assetId), [rules, assetId]);

  useEffect(() => {
    if (!analysis || !assetRules.length) return;
    const now = Date.now();
    let changed = false;
    const updated = rules.map((r) => {
      if (!r.enabled || r.assetId !== assetId) return r;
      if (r.lastTriggeredAt && now - r.lastTriggeredAt < 10 * 60_000) return r;

      let hitTitle = "";
      let hitDetail = "";
      const atr = Math.max(analysis.regime.atr, analysis.price * 0.001);

      if (r.kind === "pullback" && analysis.plan?.pullbackEntry != null) {
        if (Math.abs(analysis.price - analysis.plan.pullbackEntry) <= 0.35 * atr) {
          hitTitle = `نقطه ورود پولبک ${r.assetName}`;
          hitDetail = `قیمت (${fmtPrice(analysis.price, decimals)}) به محدوده پولبک ${fmtPrice(analysis.plan.pullbackEntry, decimals)} رسید.`;
        }
      } else if (r.kind === "choch") {
        const recentChoch = analysis.structure.events.find(
          (e) => e.type === "CHoCH" && e.time >= analysis.time - 3600,
        );
        if (recentChoch) {
          hitTitle = `تغییر ساختار CHoCH در ${r.assetName}`;
          hitDetail = `تغییر ساختار ${recentChoch.dir > 0 ? "صعودی" : "نزولی"} در سطح ${fmtPrice(recentChoch.level, decimals)}`;
        }
      } else if (r.kind === "sweep") {
        const sw = analysis.structure.sweeps[analysis.structure.sweeps.length - 1];
        if (sw && sw.time >= analysis.time - 3600) {
          hitTitle = `جمع‌آوری نقدینگی ${r.assetName}`;
          hitDetail = `Sweep ${sw.dir > 0 ? "کف" : "سقف"} در تایم ${tf}`;
        }
      } else if (r.kind === "signal" && analysis.direction !== "neutral") {
        hitTitle = `سیگنال ${analysis.direction === "buy" ? "خرید" : "فروش"} ${r.assetName}`;
        hitDetail = `${analysis.label} (قدرت ${analysis.strength})`;
      } else if (r.kind === "price-above" && r.targetPrice && analysis.price >= r.targetPrice) {
        hitTitle = `شکست سقف هدف ${r.assetName}`;
        hitDetail = `قیمت از ${fmtPrice(r.targetPrice, decimals)} عبور کرد.`;
      } else if (r.kind === "price-below" && r.targetPrice && analysis.price <= r.targetPrice) {
        hitTitle = `افت به زیر سطح ${r.assetName}`;
        hitDetail = `قیمت به زیر ${fmtPrice(r.targetPrice, decimals)} رسید.`;
      }

      if (!hitTitle) return r;
      changed = true;
      toast.info(`${hitTitle} — ${hitDetail}`);
      appendAlertHit({
        id: `${r.id}-${Math.floor(now / 600_000)}`,
        ruleId: r.id,
        assetId,
        title: hitTitle,
        detail: hitDetail,
        time: now,
      });
      return { ...r, lastTriggeredAt: now };
    });

    if (changed) {
      setRules(updated);
      saveAlertRules(updated);
    }
  }, [analysis, assetId, assetRules.length, decimals, rules, tf]);

  function addRule() {
    const numTarget = Number(targetPrice);
    if (
      (kind === "price-above" || kind === "price-below") &&
      (!Number.isFinite(numTarget) || numTarget <= 0)
    ) {
      toast.error("برای هشدار قیمتی، سطح هدف معتبر وارد کنید.");
      return;
    }
    const next: AlertRule = {
      id: `${assetId}-${kind}-${Date.now()}`,
      assetId,
      assetName,
      tf,
      kind,
      ...(kind === "price-above" || kind === "price-below" ? { targetPrice: numTarget } : {}),
      enabled: true,
      createdAt: Date.now(),
    };
    const all = [next, ...rules];
    setRules(all);
    saveAlertRules(all);
    setTargetPrice("");
    toast.success("هشدار هوشمند ثبت شد.");
  }

  function removeRule(id: string) {
    const all = rules.filter((r) => r.id !== id);
    setRules(all);
    saveAlertRules(all);
  }

  const taker = flowQ.data?.taker ?? null;
  const etf = flowQ.data?.etf ?? null;

  return (
    <section className="mb-6 grid gap-4 lg:grid-cols-3">
      {/* 1. Real Order Flow & Institutional ETF */}
      <article className="panel p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <p className="eyebrow text-primary">Order Flow &amp; ETF</p>
            <h2 className="mt-1 text-base font-bold">جریان واقعی سفارشات و صندوق‌ها</h2>
          </div>
          <Layers className="size-4 text-primary" />
        </div>

        {taker ? (
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">فشار تیکر ۶ ساعته (OKX)</span>
              <span
                className={cn(
                  "font-bold",
                  taker.buyRatioPct >= 52.5
                    ? "text-bull"
                    : taker.buyRatioPct <= 47.5
                      ? "text-bear"
                      : "text-primary",
                )}
              >
                {taker.sentiment} ({fa(taker.buyRatioPct, 1)}٪ خرید)
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">خالص دلتای سفارشات</span>
              <span
                dir="ltr"
                className={cn("num font-bold", taker.netDeltaUsd >= 0 ? "text-bull" : "text-bear")}
              >
                {fmtUsdCompact(taker.netDeltaUsd)}
              </span>
            </div>
            {taker.longShortRatio != null && (
              <div className="flex items-center justify-between pb-1">
                <span className="text-muted-foreground">نسبت حساب‌های لانگ به شورت</span>
                <span className="num font-bold text-primary">{fa(taker.longShortRatio, 2)}</span>
              </div>
            )}
          </div>
        ) : null}

        {etf ? (
          <div className={cn("space-y-2 text-xs", taker && "mt-3 border-t border-border/60 pt-3")}>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{etf.name}</span>
              <span className="num font-bold">${etf.price}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">بازده روزانه / ۵ روزه</span>
              <span className="num">
                <span className={etf.chg1dPct >= 0 ? "text-bull" : "text-bear"}>
                  {fmtPct(etf.chg1dPct)}
                </span>{" "}
                · {fmtPct(etf.chg5dPct)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">حجم نسبی صندوق (RelVol)</span>
              <span className="num font-bold text-primary">
                {fa(etf.relVolume, 2)}x · {etf.flowSignal}
              </span>
            </div>
          </div>
        ) : null}

        {!taker && !etf && (
          <p className="text-xs leading-6 text-muted-foreground">
            {flowQ.isPending
              ? "در حال دریافت جریان سفارشات و صندوق ETF..."
              : "برای این دارایی داده تیکر یا ETF هم‌نام موجود نیست."}
          </p>
        )}
      </article>

      {/* 2. Adaptive ML Regime Calibration */}
      <article className="panel p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <p className="eyebrow text-primary">Adaptive Regime ML</p>
            <h2 className="mt-1 text-base font-bold">کالیبراسیون هوشمند و احتمال</h2>
          </div>
          <Cpu className="size-4 text-primary" />
        </div>

        {calibration ? (
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">احتمال کالیبره‌شده TP1 پیش از SL</span>
              <span className="num text-base font-extrabold text-primary">
                {calibration.calibratedTp1Prob}٪
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-border/60 pb-2">
              <span className="text-muted-foreground">رژیم و اعتبار نمونه</span>
              <span>
                {calibration.regimeLabel} · {calibration.confidenceLabel}
              </span>
            </div>
            <div className="space-y-1.5 pt-1">
              {calibration.weights.slice(0, 4).map((w) => (
                <div key={w.key} className="flex items-center justify-between text-[0.72rem]">
                  <span className="text-muted-foreground">{w.label}</span>
                  <span>
                    دقت <b className="num text-foreground">{w.hitRate}٪</b> · وزن بهینه{" "}
                    <b className="num text-primary">{w.adaptiveWeight}</b>
                  </span>
                </div>
              ))}
            </div>
            <Link
              to="/backtest"
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              <FlaskConical className="size-3.5" />
              بک‌تست خودکار اسکلپ و مونت‌کارلو ↗
            </Link>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            برای کالیبراسیون آماری حداقل به ۹۵ کندل بسته‌شده نیاز است.
          </p>
        )}
      </article>

      {/* 3. Smart Real-Time Entry Alerts */}
      <article className="panel p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <p className="eyebrow text-primary">Smart Alerts</p>
            <h2 className="mt-1 text-base font-bold">هشدار لحظه‌ای ورود و ساختار</h2>
          </div>
          {assetRules.length ? (
            <BellRing className="size-4 text-primary" />
          ) : (
            <Bell className="size-4 text-muted-foreground" />
          )}
        </div>

        <div className="space-y-2">
          <select
            aria-label="نوع هشدار هوشمند"
            value={kind}
            onChange={(e) => setKind(e.target.value as AlertKind)}
            className="block w-full rounded-lg border border-input bg-background px-2.5 py-2 text-xs"
          >
            {(Object.keys(ALERT_KIND_LABEL) as AlertKind[]).map((k) => (
              <option key={k} value={k}>
                {ALERT_KIND_LABEL[k]}
              </option>
            ))}
          </select>

          {(kind === "price-above" || kind === "price-below") && (
            <Input
              dir="ltr"
              type="number"
              step="any"
              placeholder="سطح قیمت هدف..."
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              className="h-8 text-xs"
            />
          )}

          <Button size="sm" className="w-full" onClick={addRule}>
            ثبت هشدار برای {assetName}
          </Button>
        </div>

        {assetRules.length > 0 && (
          <ul className="mt-3 space-y-1.5 border-t border-border/60 pt-2.5 text-xs">
            {assetRules.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2">
                <span className="truncate text-muted-foreground">
                  {ALERT_KIND_LABEL[r.kind]}
                  {r.targetPrice ? ` (${fmtPrice(r.targetPrice, decimals)})` : ""}
                </span>
                <button
                  type="button"
                  aria-label="حذف هشدار"
                  onClick={() => removeRule(r.id)}
                  className="text-bear hover:opacity-80"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </article>
    </section>
  );
}
