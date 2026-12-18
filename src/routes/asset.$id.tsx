import { createFileRoute, notFound, Link, ClientOnly } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useMemo, useState } from "react";
import { ChevronRight, MoonStar } from "lucide-react";
import { assetQuery } from "@/lib/market/queries";
import { GROUPS, getAsset } from "@/lib/market/assets";
import { fmtPct, fmtPrice, fmtTime } from "@/lib/market/format";
import { TF_LABEL, TIMEFRAMES, type Timeframe } from "@/lib/ta/types";
import { SignalPill } from "@/components/market/SignalPill";
import { StrengthGauge } from "@/components/market/StrengthGauge";
import {
  CategoryCard,
  IndicatorsCard,
  MtfCard,
  Panel,
  ReasonsCard,
  RiskCalculator,
  TradePlanCard,
} from "@/components/market/Panels";
import { EventRow } from "@/components/market/AstroPanels";
import type { Overlays, ChartAstroMark } from "@/components/market/PriceChart";
import { useAstro } from "@/lib/astro/useAstro";
import { PLANET, rulersFor } from "@/lib/astro/meta";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { AssetFlow } from "@/components/flow/AssetFlow";
import { useFlow } from "@/lib/flow/useFlow";
import { CleanSignalChecklist } from "@/components/market/CleanSignalChecklist";
import { closedSignalReport } from "@/lib/market/clean-report";
import type { RiskSettings } from "@/lib/market/clean-signal";
import { QuantMicrostructureSection } from "@/components/quant/OrderFlowPanel";

const PriceChart = lazy(() => import("@/components/market/PriceChart"));

export const Route = createFileRoute("/asset/$id")({
  loader: async ({ context, params }) => {
    const asset = getAsset(params.id);
    if (!asset) throw notFound();
    const detail = await context.queryClient.ensureQueryData(assetQuery(params.id));
    return { detail, name: asset.name, ticker: asset.ticker };
  },
  head: ({ loaderData }) => {
    const title = loaderData
      ? `${loaderData.name} (${loaderData.ticker}) — تحلیل و سیگنال | تریدینگ کلاب`
      : "دارایی | تریدینگ کلاب";
    const desc = loaderData
      ? `نمودار، سیگنال امتیازی، دلایل، حد ضرر و حد سود و تحلیل چندتایم‌فریمی ${loaderData.name}.`
      : "تحلیل تکنیکال و سیگنال دارایی در تریدینگ کلاب.";
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(loaderData ? [] : [{ name: "robots", content: "noindex" }]),
      ],
    };
  },
  notFoundComponent: () => (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="text-xl font-bold">این دارایی پیدا نشد</h1>
      <Link to="/" className="mt-4 inline-block text-sm text-primary">
        بازگشت به بازارها
      </Link>
    </div>
  ),
  component: AssetPage,
});

const OVERLAY_LABELS: [keyof Overlays, string][] = [
  ["emas", "EMA ها"],
  ["bands", "بولینگر"],
  ["supertrend", "Supertrend"],
  ["vwap", "VWAP"],
  ["camarilla", "کاماریلا"],
  ["pivots", "پیوت"],
  ["structure", "BOS/CHoCH"],
  ["plan", "حد ضرر/سود"],
  ["astro", "رویدادهای آسترو"],
  ["rsi", "RSI"],
  ["macd", "MACD"],
];

function AssetPage() {
  const { id } = Route.useParams();
  const initial = Route.useLoaderData().detail;
  const { data } = useQuery({ ...assetQuery(id), initialData: initial });
  const report = data ?? initial;
  const { asset } = report;

  const firstOk =
    report.tfs.find((t) => t.tf === "4h" && t.analysis) ?? report.tfs.find((t) => t.analysis);
  const [tf, setTf] = useState<Timeframe>(firstOk?.tf ?? "4h");
  const flow = useFlow(tf);
  const [riskState, setRiskState] = useState<{ key: string; settings: RiskSettings }>({
    key: `${id}:${tf}`,
    settings: { capital: "", riskPct: "1", entry: "", stop: "" },
  });
  const risk: RiskSettings =
    riskState.key === `${id}:${tf}`
      ? riskState.settings
      : { ...riskState.settings, entry: "", stop: "" };
  const setRisk = (settings: RiskSettings) => setRiskState({ key: `${id}:${tf}`, settings });
  const signalReport = useMemo(() => closedSignalReport(report, Date.now() / 1000), [report]);
  const [overlays, setOverlays] = useState<Overlays>({
    emas: true,
    bands: false,
    supertrend: false,
    vwap: false,
    camarilla: true,
    pivots: false,
    structure: true,
    plan: true,
    astro: false,
    rsi: true,
    macd: false,
  });

  const current = signalReport.tfs.find((t) => t.tf === tf);
  const a = current?.analysis ?? null;
  const candles = report.candles[tf] ?? [];
  const groupTitle = GROUPS.find((g) => g.id === asset.group)?.title;

  const astro = useAstro();
  const astroMarks = useMemo<ChartAstroMark[]>(
    () =>
      (astro.data?.events ?? [])
        .filter((e) => e.importance === 3)
        .map((e) => ({ time: e.time, glyph: e.glyph })),
    [astro.data],
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
      >
        <ChevronRight className="size-3.5" />
        بازارها {groupTitle ? `· ${groupTitle}` : ""}
      </Link>

      <section className="panel mb-4 grid gap-4 p-4 md:grid-cols-[1fr_auto] md:p-6">
        <div>
          <p className="num text-xs font-semibold tracking-[0.25em] text-primary">{asset.ticker}</p>
          <h1 className="mt-1 text-2xl font-extrabold md:text-3xl">{asset.name}</h1>
          <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-2">
            <span className="num text-3xl font-semibold md:text-4xl">
              {fmtPrice(report.price ?? report.referenceQuote?.price ?? null, asset.decimals)}
            </span>
            {report.referenceQuote && (
              <span className="text-xs font-bold text-caution">قیمت مرجع · دقت تأییدنشده</span>
            )}
            <span
              className={cn(
                "num text-base font-medium",
                (report.change24h ?? 0) >= 0 ? "text-bull" : "text-bear",
              )}
            >
              {fmtPct(report.change24h)}{" "}
              <span className="font-sans text-xs text-muted-foreground">۲۴ ساعت</span>
            </span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {report.referenceQuote?.source ?? report.source.label} · آخرین به‌روزرسانی{" "}
            {fmtTime(report.referenceQuote?.updatedAt ?? report.updatedAt)}
          </p>
          {report.referenceQuote && (
            <p className="mt-3 max-w-2xl border-s-2 border-caution ps-3 text-sm leading-7 text-caution">
              {report.referenceQuote.warning}
            </p>
          )}
          <div
            className={cn(
              "mt-4 max-w-2xl rounded-lg border bg-muted/40 p-3 text-sm leading-7",
              report.mtf.advice.tone === "bull"
                ? "border-bull/40"
                : report.mtf.advice.tone === "bear"
                  ? "border-bear/40"
                  : report.mtf.advice.tone === "caution"
                    ? "border-caution/40"
                    : "border-border",
            )}
          >
            {report.price == null
              ? (current?.error ?? "داده کافی موجود نیست؛ سیگنال صادر نمی‌شود.")
              : report.mtf.advice.text}
          </div>
        </div>
        {report.price != null && (
          <div className="flex flex-col items-center justify-center gap-2">
            <StrengthGauge bias={report.mtf.bias} size={190} />
            <SignalPill dir={report.mtf.direction} label={report.mtf.label} size="lg" />
            <span className="text-xs text-muted-foreground">
              امتیاز ترکیبی <span className="num">{report.mtf.strength}</span> از ۱۰۰
            </span>
          </div>
        )}
      </section>

      <section className="panel mb-4 p-3 md:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1 rounded-lg bg-muted/60 p-1">
            {TIMEFRAMES.map((t) => {
              const r = report.tfs.find((x) => x.tf === t);
              return (
                <button
                  key={t}
                  type="button"
                  disabled={!r?.analysis}
                  onClick={() => setTf(t)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40",
                    tf === t
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {TF_LABEL[t]}
                </button>
              );
            })}
          </div>
          {a && <SignalPill dir={a.direction} label={`${a.label} · ${a.strength}`} />}
        </div>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {OVERLAY_LABELS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setOverlays((o) => ({ ...o, [k]: !o[k] }))}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[0.7rem] transition-colors",
                overlays[k]
                  ? "border-primary/60 bg-primary/15 text-primary"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <ClientOnly fallback={<Skeleton className="h-[340px] w-full" />}>
          <Suspense fallback={<Skeleton className="h-[340px] w-full" />}>
            {candles.length ? (
              <PriceChart
                candles={candles}
                analysis={a}
                decimals={asset.decimals}
                overlays={overlays}
                hasVolume={report.source.hasVolume}
                astro={astroMarks}
              />
            ) : (
              <div className="grid h-[340px] place-items-center text-sm text-bear">
                {current?.error ?? "داده‌ای برای این تایم‌فریم نیست"}
              </div>
            )}
          </Suspense>
        </ClientOnly>
        {overlays.astro && (
          <p className="mt-2 text-[0.7rem] text-muted-foreground">
            دایره‌های طلایی روی نمودار، رویدادهای مهم استرولوژی (گرفت‌ها، بازگشت سیارات، جنبه‌ها و
            ورود سیارات کند) هستند — فرضیه.
          </p>
        )}
      </section>

      <CleanSignalChecklist report={signalReport} tf={tf} flow={flow.result} risk={risk} />
      <AssetFlow id={id} state={flow} />
      <QuantMicrostructureSection
        assetId={asset.id}
        assetName={asset.name}
        decimals={asset.decimals}
        tf={tf}
        candles={candles}
        analysis={a}
        hasVolume={report.source.hasVolume}
      />

      {a ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <ReasonsCard a={a} />
            <IndicatorsCard a={a} decimals={asset.decimals} />
            <MtfCard report={signalReport} onPick={setTf} active={tf} />
          </div>
          <div className="space-y-4">
            <TradePlanCard a={a} decimals={asset.decimals} />
            <CategoryCard a={a} />
            <RiskCalculator
              a={a}
              decimals={asset.decimals}
              unit={asset.unit}
              settings={risk}
              onChange={setRisk}
            />
            <AssetAstro assetId={asset.id} kind={asset.kind} />
          </div>
        </div>
      ) : (
        <Panel title="تحلیل در دسترس نیست">
          <p className="text-sm text-muted-foreground">
            {current?.error ?? "داده کافی برای این تایم‌فریم موجود نیست."}
          </p>
        </Panel>
      )}
    </div>
  );
}

function AssetAstro({ assetId, kind }: { assetId: string; kind: string }) {
  const { data } = useAstro();
  const rulers = rulersFor(assetId, kind);
  const now = Date.now();
  const list = (data?.events ?? [])
    .filter((e) => e.time > now - 86_400_000 && e.time < now + 21 * 86_400_000)
    .filter(
      (e) => e.importance === 3 || (e.importance === 2 && e.bodies.some((b) => rulers.includes(b))),
    )
    .slice(0, 6);
  return (
    <Panel title="آسمان این دارایی (۳ هفته آینده)" eyebrow="Astro · hypothesis">
      <p className="mb-2 text-xs leading-6 text-muted-foreground">
        سیارات مرتبط در سنت آسترو-ترید:{" "}
        {rulers.map((r) => `${PLANET[r].glyph} ${PLANET[r].name}`).join("، ")}
      </p>
      {data ? (
        list.length ? (
          <ul>
            {list.map((e) => (
              <EventRow key={e.id} e={e} now={now} compact />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">رویداد مهمی در این بازه نیست.</p>
        )
      ) : (
        <div className="space-y-2">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      )}
      <Link
        to="/astrology"
        className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary"
      >
        <MoonStar className="size-3.5" />
        تقویم کامل استرولوژی
      </Link>
    </Panel>
  );
}
