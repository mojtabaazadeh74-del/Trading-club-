import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, MoonStar } from "lucide-react";
import { coreOverviewQuery, overviewItemQuery } from "@/lib/market/queries";
import type { OverviewItem } from "@/lib/market/market.functions";
import { ASSETS, GROUPS, assetsInGroup, type Asset } from "@/lib/market/assets";
import { AssetCard, AssetCardSkeleton } from "@/components/market/AssetCard";
import { useAstro } from "@/lib/astro/useAstro";
import { fmtTime } from "@/lib/market/format";
import bullImage from "@/assets/golden-bull.webp";
import { CreatorCredit } from "@/components/market/AppShell";

export const Route = createFileRoute("/markets")({
  head: () => ({
    meta: [
      { title: "بازارها و نمودارهای تریدینگ کلاب" },
      {
        name: "description",
        content:
          "وضعیت لحظه‌ای و قدرت سیگنال انس طلا، نقره، بیت‌کوین، اتریوم، سولانا، ریپل و دیگر ارزها با تحلیل چندتایم‌فریمی.",
      },
      { property: "og:title", content: "بازارهای تریدینگ کلاب" },
      {
        property: "og:description",
        content:
          "سیگنال امتیازی و تحلیل چندتایم‌فریمی برای طلا، نقره و ارزهای دیجیتال، دسته‌بندی‌شده.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: async ({ context }) => {
    const core = await context.queryClient.ensureQueryData(coreOverviewQuery());
    return { core };
  },
  component: Dashboard,
});

function Dashboard() {
  const { core } = Route.useLoaderData();
  const coreMap = new Map(core.map((c) => [c.asset.id, c] as const));
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:py-10">
      <Hero />
      <AstroTeaser />
      <div className="space-y-10">
        {GROUPS.map((g) => (
          <section key={g.id}>
            <header className="mb-3 flex items-end justify-between gap-3 border-b border-border/60 pb-2">
              <div>
                <p className="eyebrow">{g.eyebrow}</p>
                <h2 className="mt-1 text-lg font-bold">{g.title}</h2>
              </div>
              <p className="hidden text-xs text-muted-foreground sm:block">{g.blurb}</p>
            </header>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {assetsInGroup(g.id).map((a, k) => (
                <LiveCard key={a.id} asset={a} initial={coreMap.get(a.id)} delay={k * 60} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function LiveCard({
  asset,
  initial,
  delay,
}: {
  asset: Asset;
  initial: OverviewItem | undefined;
  delay: number;
}) {
  const q = useQuery({
    ...overviewItemQuery(asset.id),
    ...(initial ? { initialData: initial } : {}),
  });
  if (q.data) return <AssetCard item={q.data} delay={delay} />;
  return <AssetCardSkeleton asset={asset} error={q.isError} />;
}

function Hero() {
  return (
    <section className="relative mb-8 min-h-80 overflow-hidden border-y border-primary/25 bg-background/80 md:mb-10 md:min-h-[24rem]">
      <img
        src={bullImage}
        alt="گاو طلایی، نماد بازار گاوی"
        width={720}
        height={720}
        className="absolute bottom-0 left-0 h-72 w-64 object-contain object-left opacity-95 sm:h-full sm:w-[26rem] sm:opacity-100 md:w-[30rem]"
      />
      <div className="pointer-events-none absolute inset-0 hidden bg-candles-veil sm:block" />
      <div className="relative px-6 pb-72 pt-9 sm:py-12 md:px-10">
        <p className="eyebrow text-primary">Trading Club · Markets</p>
        <h1 className="mt-3 text-3xl font-extrabold text-gold-gradient">بازارهای تریدینگ کلاب</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          فلزات، کریپتو، شاخص‌ها، ارزها، انرژی، اوراق و کالاها
        </p>
        <CreatorCredit className="mt-5" />
      </div>
    </section>
  );
}

function AstroTeaser() {
  const { data } = useAstro();
  const now = Date.now();
  const next = data?.events.filter((e) => e.time > now && e.importance === 3).slice(0, 3) ?? [];
  return (
    <Link
      to="/astrology"
      className="panel group mb-10 flex flex-col gap-3 p-4 transition-colors hover:border-primary/50 md:flex-row md:items-center"
    >
      <div className="flex items-center gap-3 md:w-56">
        <span className="grid size-10 place-items-center rounded-xl bg-primary/15 text-primary">
          <MoonStar className="size-5" />
        </span>
        <div>
          <p className="eyebrow">Astro calendar</p>
          <p className="text-sm font-bold">رویدادهای مهم پیش رو</p>
        </div>
      </div>
      <div className="grid flex-1 gap-2 sm:grid-cols-3">
        {data
          ? next.map((e) => (
              <div key={e.id} className="rounded-lg bg-muted/50 px-3 py-2">
                <div className="text-sm font-semibold">
                  <span className="me-1.5 text-primary">{e.glyph}</span>
                  {e.title}
                </div>
                <div className="text-[0.7rem] text-muted-foreground">
                  {fmtTime(Math.floor(e.time / 1000))}
                </div>
              </div>
            ))
          : [0, 1, 2].map((k) => (
              <div key={k} className="h-12 animate-pulse rounded-lg bg-muted/50" />
            ))}
      </div>
      <ChevronLeft className="hidden size-5 text-primary transition-transform group-hover:-translate-x-1 md:block" />
    </Link>
  );
}
