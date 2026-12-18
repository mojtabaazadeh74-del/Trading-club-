import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpLeft,
  ChevronLeft,
  Download,
  Radar,
  Search,
  TriangleAlert,
} from "lucide-react";
import { useFlow } from "@/lib/flow/useFlow";
import type { FlowResult, MarketFlow } from "@/lib/flow/engine";
import { SECTORS } from "@/lib/market/assets";
import type { Timeframe } from "@/lib/ta/types";
import { fmtPct, fmtPrice } from "@/lib/market/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CreatorCredit } from "@/components/market/AppShell";
import { Sparkline } from "@/components/market/Sparkline";
import {
  faNum,
  FlowSkeleton,
  LoadBar,
  MarketLink,
  Meter,
  PhaseBadge,
  RadarColumns,
  SectionTitle,
  TfTabs,
  toneText,
} from "./FlowParts";
import candlesImage from "@/assets/gold-candles-hero.webp";
import bullImage from "@/assets/golden-bull.webp";
import duelImage from "@/assets/bull-bear-duel.jpg";
import { FederalMacro } from "./FederalMacro";
import { EconomicCalendarPanel } from "@/components/quant/EconomicCalendarPanel";
import { PortfolioCorrelationPanel } from "@/components/quant/PortfolioCorrelationPanel";

export function FlowDashboard({
  tf,
  mode,
}: {
  tf: Timeframe;
  mode: "overview" | "map" | "scanner";
}) {
  const { result, loaded, total, failed } = useFlow(tf);
  const title =
    mode === "overview"
      ? "تریدینگ کلاب"
      : mode === "map"
        ? "نقشه قدرت بازارها"
        : "رادار فرصت‌های آینده";
  const to = mode === "overview" ? "/" : mode === "map" ? "/flow-map" : "/scanner";
  return (
    <main className="mx-auto max-w-7xl px-4 pb-10 pt-5 md:pt-8">
      <section
        className={
          mode === "overview"
            ? "relative mb-6 flex flex-col overflow-hidden border-y border-primary/30 bg-background/85 lg:block lg:min-h-[34rem] xl:min-h-[37rem]"
            : "relative mb-6 min-h-[28rem] overflow-hidden border-y border-primary/30 bg-background/85 md:min-h-[34rem] lg:min-h-[38rem]"
        }
      >
        {mode !== "overview" && (
          <img
            src={candlesImage}
            alt="کندل‌های طلایی در بازار صعودی"
            width={1600}
            height={900}
            className="absolute inset-0 h-full w-full -scale-x-100 object-cover"
          />
        )}
        <div
          className={
            mode === "overview"
              ? "pointer-events-none absolute inset-0 hidden bg-candles-veil opacity-75 lg:block"
              : "pointer-events-none absolute inset-0 bg-candles-veil"
          }
        />
        <div
          className={
            mode === "overview"
              ? "relative z-10 flex flex-col justify-center px-5 pb-5 pt-7 md:px-8 md:pt-8 lg:min-h-[34rem] lg:max-w-md lg:py-10 xl:min-h-[37rem] xl:max-w-lg"
              : "relative flex min-h-[28rem] flex-col justify-center px-5 py-8 md:min-h-[34rem] md:px-8"
          }
        >
          <p className="eyebrow text-primary">
            {mode === "overview"
              ? "Money Flow Intelligence"
              : mode === "map"
                ? "Cross-market strength"
                : "Market Radar"}
          </p>
          <h1 className="mt-3 text-3xl font-extrabold text-gold-gradient md:text-4xl">{title}</h1>
          <p className="mt-3 max-w-md text-sm leading-7 text-foreground/85">
            {mode === "overview"
              ? "قدرت بازارها، نشانه‌های زودهنگام و مراحل چرخه در کنار هم؛ فراتر از جهت قیمت."
              : mode === "map"
                ? "کدام گروه تقویت می‌شود و کدام گروه از بازار عقب می‌ماند؟"
                : "چرخه‌های فعال، بازارهای در آستانه حرکت و مواردی که هنوز تأیید کافی ندارند."}
          </p>
          <CreatorCredit className="mt-4" />
          <div className="mt-5">
            <TfTabs tf={tf} to={to} />
          </div>
          {mode === "overview" && (
            <div className="mt-4 flex flex-wrap items-center gap-5">
              <Link
                to="/assistant"
                className="inline-flex items-center gap-2 text-sm font-semibold text-primary"
              >
                گفت‌وگو با دستیار هوشمند <ChevronLeft className="size-4" />
              </Link>
              <Link
                to="/backtest"
                className="inline-flex items-center gap-2 text-sm font-semibold text-foreground/85 hover:text-primary"
              >
                بک‌تست خودکار اسکلپ <ChevronLeft className="size-4" />
              </Link>
            </div>
          )}
        </div>
        {mode === "overview" && (
          <img
            src={duelImage}
            alt="درگیری گاو طلایی و خرس نقره‌ای، نماد بازار گاوی و خرسی"
            width={1600}
            height={912}
            className="block h-64 w-full object-cover object-left sm:h-88 md:h-[26rem] lg:absolute lg:inset-y-0 lg:left-0 lg:h-full lg:w-[74%] lg:object-cover lg:object-left lg:[mask-image:linear-gradient(to_right,black_74%,transparent_100%)] xl:w-[76%] xl:[mask-image:linear-gradient(to_right,black_76%,transparent_100%)]"
          />
        )}
      </section>
      {mode === "overview" && (
        <>
          <FederalMacro />
          <EconomicCalendarPanel compact />
        </>
      )}
      <LoadBar loaded={loaded} total={total} failed={failed} />
      {!result ? (
        <>
          <FlowSkeleton />
          <p className="mt-4 text-sm text-muted-foreground">
            {failed === total
              ? "دریافت بازارها ناموفق بود؛ دوباره تلاش کنید."
              : "در انتظار داده کافی برای مقایسه بازارها…"}
          </p>
        </>
      ) : (
        <>
          {mode === "overview" && <Overview result={result} />}
          {mode === "map" && (
            <>
              <RotationMap result={result} />
              <PortfolioCorrelationPanel markets={result.markets} />
            </>
          )}
          {mode === "scanner" && (
            <>
              <SectionTitle eyebrow="Market Radar" title="رادار بازار" />
              <RadarColumns markets={result.markets} />
            </>
          )}
          <section className="mt-8">
            <SectionTitle
              eyebrow="Opportunity Scanner"
              title={mode === "scanner" ? "اسکنر فرصت‌ها" : "رتبه‌بندی قدرت بازارها"}
            />
            <MarketTable markets={result.markets} scanner={mode === "scanner"} />
          </section>
          {mode !== "scanner" && (
            <section className="mt-8">
              <SectionTitle eyebrow="Relative ratios" title="نسبت‌های بین بازارها" />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {result.pairs.map((p) => (
                  <article key={p.label} className="panel p-4">
                    <h3 dir="ltr" className="num text-sm font-semibold text-primary">
                      {p.label}
                    </h3>
                    <div className="mt-2 flex justify-between text-[0.7rem] text-muted-foreground">
                      {[5, 20, 60].map((w, k) => (
                        <span key={w}>
                          {faNum(w)} کندل
                          <br />
                          <span
                            className={(p.changes[k] ?? 0) >= 0 ? "num text-bull" : "num text-bear"}
                          >
                            {fmtPct(p.changes[k])}
                          </span>
                        </span>
                      ))}
                    </div>
                    <p className="mt-3 text-xs leading-6">{p.text}</p>
                  </article>
                ))}
              </div>
            </section>
          )}
          <ResearchReport result={result} />
        </>
      )}
      <div className="mt-8 flex gap-2 border-t border-primary/20 pt-4 text-xs leading-6 text-muted-foreground">
        <TriangleAlert className="mt-1 size-4 shrink-0 text-caution" />
        <p>
          جریان پول واقعی از قیمت و حجم قابل اثبات نیست؛ F فعلاً نشانه حجمی است و L برآورد محدودِ
          دلار، بازده و استیبل‌کوین‌هاست. داده‌های FRED آمریکا مستقل نمایش داده می‌شوند؛ نقدینگی
          جهانی، ETF و جریان صرافی‌ها متصل نیستند. امتیازها احتمال خرید نیستند؛ آمار گذشته نیز مدل
          پیش‌بینی کالیبره‌شده نیست.
        </p>
      </div>
    </main>
  );
}

function Overview({ result: r }: { result: FlowResult }) {
  const m = r.macro;
  const stats = [
    ["شرایط نقدینگی · برآورد", faNum(m.liquidity), m.liquidityLabel],
    ["ترس و طمع کریپتو", faNum(m.fng?.v), m.fng?.label ?? "ناموجود"],
    ["شاخص دلار", fmtPrice(m.dxy?.price, 3), `۲۰ روز: ${fmtPct(m.dxy?.chg20)}`],
    [
      "بازده اوراق ۱۰ ساله",
      `${fmtPrice(m.tnx?.yield, 3)}٪`,
      `۲۰ روز: ${faNum(m.tnx?.chg20bp)} واحد پایه`,
    ],
    [
      "عرضه استیبل‌کوین دلاری",
      m.stable ? `${faNum(m.stable.usd / 1e9, 1)} میلیارد $` : "—",
      `۳۰ روز: ${fmtPct(m.stable?.chg30)}`,
    ],
  ];
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {stats.map(([label, value, sub]) => (
          <article key={label} className="panel p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-3 text-xl font-bold text-primary">{value}</p>
            <p className="mt-2 text-[0.7rem] text-muted-foreground">{sub}</p>
          </article>
        ))}
      </div>
      <section className="mt-8">
        <SectionTitle eyebrow="Early signals" title="رادار چرخه بازار">
          <Link
            to="/scanner"
            search={{ tf: r.tf }}
            className="inline-flex items-center gap-1 text-xs text-primary"
          >
            <Radar className="size-4" />
            اسکنر کامل
          </Link>
        </SectionTitle>
        <RadarColumns markets={r.markets} />
      </section>
      <section className="mt-8">
        <SectionTitle eyebrow="Sector strength" title="قدرت گروه‌های بازار" />
        <RotationMap result={r} compact />
      </section>
    </>
  );
}
function RotationMap({ result: r, compact = false }: { result: FlowResult; compact?: boolean }) {
  return (
    <section>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {r.sectors.map((s) => (
          <article key={s.id} className="panel p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">{s.title}</h3>
              {s.dR >= 0 ? (
                <ArrowUpLeft className="size-5 text-bull" />
              ) : (
                <ArrowDownLeft className="size-5 text-bear" />
              )}
            </div>
            <div className="mt-4 flex items-end justify-between">
              <span className="text-xs text-muted-foreground">قدرت نسبی</span>
              <span className="text-2xl font-bold">{faNum(s.R)}</span>
            </div>
            <Meter value={s.R} className="mt-2" />
            <p className={s.dR >= 0 ? "mt-2 text-xs text-bull" : "mt-2 text-xs text-bear"}>
              تغییر ۱۰ کندل: {faNum(s.dR)} امتیاز
            </p>
            {!compact && (
              <ul className="mt-3 space-y-2 border-t border-border pt-3">
                {r.markets
                  .filter((m) => m.asset.sector === s.id)
                  .sort((a, b) => (b.scores.R ?? 0) - (a.scores.R ?? 0))
                  .map((m) => (
                    <li key={m.asset.id}>
                      <MarketLink m={m} className="flex items-center justify-between text-xs">
                        <span>{m.asset.name}</span>
                        <span>{faNum(m.scores.R)}</span>
                      </MarketLink>
                    </li>
                  ))}
              </ul>
            )}
          </article>
        ))}
      </div>
      <p className="mt-3 text-xs leading-6 text-muted-foreground">
        تغییر قدرت نسبی، انتقال پول از یک بازار به بازار دیگر را اثبات نمی‌کند؛ این نقشه مقایسه
        عملکرد بازارهاست.
      </p>
    </section>
  );
}
function MarketTable({ markets, scanner }: { markets: MarketFlow[]; scanner: boolean }) {
  const [search, setSearch] = useState("");
  const [sector, setSector] = useState("all");
  const [sort, setSort] = useState(scanner ? "opportunity" : "R");
  const rows = markets
    .filter(
      (m) =>
        (sector === "all" || m.asset.sector === sector) &&
        `${m.asset.name} ${m.asset.ticker}`.toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "opportunity"
        ? b.opportunity - a.opportunity
        : sort === "MFIS"
          ? (b.mfis ?? 0) - (a.mfis ?? 0)
          : (b.scores.R ?? 0) - (a.scores.R ?? 0),
    );
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative min-w-40 flex-1">
          <Search className="absolute right-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="جستجوی دارایی"
            placeholder="نام یا نماد دارایی"
            className="pr-9"
          />
        </div>
        <select
          aria-label="گروه بازار"
          value={sector}
          onChange={(e) => setSector(e.target.value)}
          className="rounded-md border border-input bg-background px-3 text-xs"
        >
          <option value="all">همه گروه‌ها</option>
          {SECTORS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
        <select
          aria-label="مرتب‌سازی"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="rounded-md border border-input bg-background px-3 text-xs"
        >
          <option value="R">قدرت نسبی</option>
          <option value="MFIS">امتیاز چرخه</option>
          <option value="opportunity">امتیاز فرصت</option>
        </select>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border bg-background/75">
        <table className="w-full min-w-[760px] text-right text-xs">
          <thead className="border-b border-border bg-muted/60 text-muted-foreground">
            <tr>
              {[
                "دارایی",
                "قیمت",
                "چرخه",
                "قدرت نسبی",
                "امتیاز چرخه",
                "امتیاز فرصت",
                "آمار گذشته",
              ].map((h) => (
                <th key={h} className="px-4 py-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr
                key={m.asset.id}
                className="border-b border-border/60 last:border-0 hover:bg-muted/40"
              >
                <td className="px-4 py-3">
                  <MarketLink m={m} className="font-bold text-primary">
                    {m.asset.name}
                  </MarketLink>
                  <p className="num mt-1 text-[0.6rem] text-muted-foreground">{m.asset.ticker}</p>
                </td>
                <td className="num px-4 py-3">{fmtPrice(m.price, m.asset.decimals)}</td>
                <td className="px-4 py-3">
                  <PhaseBadge phase={m.phase} />
                </td>
                <td className="px-4 py-3">
                  {faNum(m.scores.R)}
                  <span className="mr-2 text-muted-foreground">({faNum(m.dR)})</span>
                </td>
                <td className={`px-4 py-3 font-bold ${toneText(m.band.tone)}`}>{faNum(m.mfis)}</td>
                <td className="px-4 py-3 font-bold">{faNum(m.opportunity)}</td>
                <td className="px-4 py-3">
                  {m.prob ? (
                    <span title="فراوانی پژوهشی؛ کالیبره نشده">
                      {faNum(m.prob.p)}٪
                      <span className="mr-2 text-muted-foreground">{faNum(m.prob.n)} نمونه</span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">نمونه ناکافی</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="p-5 text-sm text-muted-foreground">دارایی مطابق جستجو پیدا نشد.</p>
        )}
      </div>
    </>
  );
}
function ResearchReport({ result: r }: { result: FlowResult }) {
  function download() {
    const text = `تریدینگ کلاب — گزارش پژوهشی\n${r.tf}\n\n${r.report.join("\n")}\n\n${r.markets.map((m) => `${m.asset.name}: ${m.narrative}`).join("\n")}\n\nامتیازها احتمال نیستند؛ جریان حجمی، ورود پول واقعی را اثبات نمی‌کند.\nسازنده و برنامه‌نویس: مجتبی آزاده`;
    const u = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = u;
    a.download = `trading-club-${r.tf}.txt`;
    a.click();
    URL.revokeObjectURL(u);
  }
  return (
    <section className="relative mt-8 overflow-hidden border-y border-primary/25 bg-background/80 py-8">
      <img
        src={bullImage}
        alt="گاو طلایی، نماد بازار صعودی"
        width={720}
        height={720}
        loading="lazy"
        className="absolute left-0 top-0 hidden h-full w-64 object-contain object-left opacity-85 md:block lg:w-80"
      />
      <div className="relative md:pl-64 lg:pl-80">
        <SectionTitle eyebrow="Research briefing" title="گزارش بازار">
          <Button size="sm" variant="outline" onClick={download}>
            <Download className="size-4" />
            دریافت گزارش
          </Button>
        </SectionTitle>
        <ul className="space-y-2 text-sm leading-7">
          {r.report.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
        <p className="mt-4 text-xs leading-6 text-muted-foreground">
          آمار گذشته: رسیدن قیمت به ۲ ATR بالاتر، پیش از افت ۱٫۵ ATR، در ۲۰ کندل بعد؛ نمونه‌های
          هم‌پوشان و داده محدود. این فراوانی پژوهشی، احتمال آینده یا مدل یادگیری ماشین
          اعتبارسنجی‌شده نیست.
        </p>
      </div>
    </section>
  );
}
