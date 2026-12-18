import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { OverviewItem } from "@/lib/market/market.functions";
import type { Asset } from "@/lib/market/assets";
import { fmtPct, fmtPrice, fmtTime } from "@/lib/market/format";
import { TF_LABEL, TIMEFRAMES } from "@/lib/ta/types";
import { SignalPill, dirBg } from "./SignalPill";
import { BiasBar } from "./StrengthGauge";
import { Sparkline } from "./Sparkline";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function AssetCard({ item, delay = 0 }: { item: OverviewItem; delay?: number }) {
  const { asset, primary } = item;
  const dir = (primary?.direction ?? "neutral") as "buy" | "sell" | "neutral";
  return (
    <Link
      to="/asset/$id"
      params={{ id: asset.id }}
      className="panel group block animate-rise p-4 transition-colors hover:border-primary/50"
      style={{ animationDelay: `${delay}ms` }}
    >
      <CardHead asset={asset}>
        {primary ? <SignalPill dir={dir} label={primary.label} size="sm" /> : <span className="text-xs text-caution">{item.referenceQuote ? 'فقط قیمت مرجع' : 'بدون داده'}</span>}
      </CardHead>

      <div className="mt-4 flex items-end justify-between gap-2">
        <div className="num text-2xl font-semibold">{fmtPrice(item.price ?? item.referenceQuote?.price ?? null, asset.decimals)}</div>
        <div className={cn("num text-sm font-medium", (item.change24h ?? 0) >= 0 ? "text-bull" : "text-bear")}>{fmtPct(item.change24h)}</div>
      </div>

      <Sparkline data={item.spark} className="mt-2" />

      <div className="mt-3">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="text-muted-foreground">قدرت سیگنال</span>
          <span className="num font-semibold">
            {primary?.strength ?? "—"}
            <span className="text-muted-foreground">/100</span>
          </span>
        </div>
        <BiasBar bias={item.mtf.bias} />
      </div>

      <div className="mt-4 grid grid-cols-5 gap-1">
        {item.tfs.map((t) => (
          <div key={t.tf} className="flex flex-col items-center gap-1 rounded-md bg-muted/50 py-1.5">
            <span className={cn("size-2 rounded-full", t.direction ? dirBg(t.direction) : "bg-border")} />
            <span className="text-[0.6rem] text-muted-foreground">{TF_LABEL[t.tf]}</span>
          </div>
        ))}
      </div>

      <p className={cn('mt-3 text-xs leading-6', item.referenceQuote ? 'text-caution' : 'line-clamp-2 text-muted-foreground')}>{item.referenceQuote?.warning ?? (item.price == null ? item.source.label : item.mtf.advice.text)}</p>

      <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-[0.7rem] text-muted-foreground">
        <span>
          {item.referenceQuote?.source ?? item.source.label} · {fmtTime(item.referenceQuote?.updatedAt ?? item.updatedAt)}
        </span>
        <ChevronLeft className="size-4 text-primary transition-transform group-hover:-translate-x-1" />
      </div>
    </Link>
  );
}

function CardHead({ asset, children }: { asset: Asset; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <div className="num text-xs font-semibold tracking-[0.2em] text-primary">{asset.short}</div>
        <div className="mt-0.5 text-base font-bold">{asset.name}</div>
      </div>
      {children}
    </div>
  );
}

export function AssetCardSkeleton({ asset, error }: { asset: Asset; error?: boolean }) {
  return (
    <Link to="/asset/$id" params={{ id: asset.id }} className="panel block p-4">
      <CardHead asset={asset}>
        {error ? <span className="text-xs text-bear">دریافت داده ناموفق</span> : <Skeleton className="h-5 w-20 rounded-full" />}
      </CardHead>
      <Skeleton className="mt-4 h-7 w-32" />
      <Skeleton className="mt-3 h-10 w-full" />
      <Skeleton className="mt-3 h-1.5 w-full" />
      <div className="mt-4 grid grid-cols-5 gap-1">
        {TIMEFRAMES.map((tf) => (
          <Skeleton key={tf} className="h-8" />
        ))}
      </div>
      <Skeleton className="mt-3 h-4 w-3/4" />
    </Link>
  );
}
