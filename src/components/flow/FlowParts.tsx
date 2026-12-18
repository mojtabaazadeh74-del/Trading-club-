import { Link } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpLeft, Minus } from "lucide-react";
import type { ReactNode } from "react";
import { TF_LABEL, TIMEFRAMES, type Timeframe } from "@/lib/ta/types";
import { PHASE_META, type Phase } from "@/lib/flow/cycle";
import type { MarketFlow } from "@/lib/flow/engine";
import { cn } from "@/lib/utils";

export const parseTf = (x: unknown): Timeframe | undefined => (TIMEFRAMES.includes(x as Timeframe) ? (x as Timeframe) : undefined);
export const validateTfSearch = (s: Record<string, unknown>): { tf?: Timeframe } => {
  const tf = parseTf(s["tf"]);
  return tf ? { tf } : {};
};

export const faNum = (x: number | null | undefined, d = 0) =>
  x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("fa-IR", { maximumFractionDigits: d, minimumFractionDigits: d });

export const toneText = (t: string) =>
  t === "bull" ? "text-bull" : t === "bear" ? "text-bear" : t === "caution" ? "text-caution" : "text-neutral";
const toneChip = (t: string) =>
  t === "bull"
    ? "border-bull/40 bg-bull/12 text-bull"
    : t === "bear"
      ? "border-bear/40 bg-bear/12 text-bear"
      : t === "caution"
        ? "border-caution/40 bg-caution/12 text-caution"
        : "border-neutral/30 bg-neutral/10 text-neutral";

export function TfTabs({ tf, to }: { tf: Timeframe; to: "/" | "/flow-map" | "/scanner" }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl border border-primary/25 bg-background/60 p-1 backdrop-blur-sm">
      {TIMEFRAMES.map((t) => (
        <Link
          key={t}
          to={to}
          search={{ tf: t }}
          replace
          className={cn(
            "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
            t === tf ? "bg-gold-gradient text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {TF_LABEL[t]}
        </Link>
      ))}
    </div>
  );
}

export function PhaseBadge({ phase, className }: { phase: Phase; className?: string }) {
  const m = PHASE_META[phase];
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.7rem] font-semibold", toneChip(m.tone), className)}>
      {m.fa}
    </span>
  );
}

export function Meter({ value, className, tone }: { value: number | null; className?: string; tone?: string }) {
  const v = value == null ? 0 : Math.max(0, Math.min(100, value));
  const t = tone ?? (v >= 60 ? "bull" : v <= 40 ? "bear" : "neutral");
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)} dir="ltr">
      <div
        className={cn("h-full rounded-full", t === "bull" ? "bg-bull" : t === "bear" ? "bg-bear" : t === "gold" ? "bg-gold-gradient" : "bg-neutral")}
        style={{ width: `${v}%` }}
      />
    </div>
  );
}

export function ScoreRing({ value, label, size = 84 }: { value: number | null; label: string; size?: number }) {
  const r = 34;
  const C = 2 * Math.PI * r;
  const v = value == null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <div className="flex flex-col items-center gap-1">
      <svg viewBox="0 0 80 80" width={size} height={size} className="-rotate-90">
        <circle cx="40" cy="40" r={r} className="stroke-muted" strokeWidth="6" fill="none" />
        <circle
          cx="40"
          cy="40"
          r={r}
          className={v >= 60 ? "stroke-bull" : v <= 40 ? "stroke-bear" : "stroke-primary"}
          strokeWidth="6"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${(v / 100) * C} ${C}`}
        />
        <text x="40" y="46" textAnchor="middle" className="rotate-90 fill-foreground" style={{ transformOrigin: "40px 40px" }} fontSize="18" fontWeight="700">
          {value == null ? "—" : Math.round(value).toLocaleString("fa-IR")}
        </text>
      </svg>
      <span className="text-[0.7rem] text-muted-foreground">{label}</span>
    </div>
  );
}

export function FlowArrow({ flow, className }: { flow: MarketFlow["flow"]; className?: string }) {
  if (flow === "in") return <ArrowUpLeft className={cn("size-4 text-bull", className)} aria-label="ورود سرمایه" />;
  if (flow === "out") return <ArrowDownLeft className={cn("size-4 text-bear", className)} aria-label="خروج سرمایه" />;
  return <Minus className={cn("size-4 text-neutral", className)} aria-label="خنثی" />;
}

export function LoadBar({ loaded, total, failed }: { loaded: number; total: number; failed: number }) {
  if (loaded >= total) return null;
  return (
    <div className="mb-4 rounded-xl border border-primary/20 bg-card/60 p-3 text-xs text-muted-foreground">
      <div className="mb-2 flex items-center justify-between">
        <span>در حال دریافت داده بازارها…</span>
        <span className="num">
          {loaded}/{total}
          {failed ? ` · ${failed} ناموفق` : ""}
        </span>
      </div>
      <Meter value={(loaded / total) * 100} tone="gold" />
    </div>
  );
}

export function SectionTitle({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <header className="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="eyebrow text-primary">{eyebrow}</p>
        <h2 className="mt-1 text-lg font-bold md:text-xl">{title}</h2>
      </div>
      {children}
    </header>
  );
}

export function MarketLink({ m, children, className }: { m: MarketFlow; children: ReactNode; className?: string }) {
  return (
    <Link to="/asset/$id" params={{ id: m.asset.id }} className={className}>
      {children}
    </Link>
  );
}

export function FlowSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }, (_, k) => (
        <div key={k} className="h-12 animate-pulse rounded-lg bg-muted/50" />
      ))}
    </div>
  );
}

export function RadarColumns({ markets }: { markets: MarketFlow[] }) {
  const cols: { id: MarketFlow["radar"]; title: string; sub: string; tone: string }[] = [
    { id: "active", title: "چرخه فعال شده", sub: "جریان سرمایه و قدرت بازار تأیید می‌کنند", tone: "bull" },
    { id: "arming", title: "در آستانه فعال شدن", sub: "مهم‌ترین دسته: قبل از حرکت اصلی", tone: "caution" },
    { id: "notReady", title: "هنوز آماده نیست", sub: "نشانه‌های لازم برای تأیید وجود ندارد", tone: "neutral" },
  ];
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {cols.map((c) => {
        const list = markets
          .filter((m) => m.radar === c.id)
          .sort((a, b) => (c.id === "arming" ? b.opportunity - a.opportunity : (b.mfis ?? 0) - (a.mfis ?? 0)));
        return (
          <div key={c.id} className={cn("panel p-4", c.id === "arming" && "gold-frame")}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className={cn("text-sm font-bold", toneText(c.tone))}>{c.title}</h3>
                <p className="text-[0.7rem] text-muted-foreground">{c.sub}</p>
              </div>
              <span className="num rounded-full bg-muted px-2 py-0.5 text-xs">{list.length}</span>
            </div>
            <ul className="space-y-1.5">
              {list.slice(0, 10).map((m) => (
                <li key={m.asset.id}>
                  <MarketLink m={m} className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-2 text-sm transition-colors hover:bg-muted">
                    <span className="flex min-w-0 items-center gap-2">
                      <FlowArrow flow={m.flow} />
                      <span className="truncate font-medium">{m.asset.name}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <PhaseBadge phase={m.phase} />
                      <span className="num w-7 text-left text-xs font-semibold">{m.mfis ?? "—"}</span>
                    </span>
                  </MarketLink>
                </li>
              ))}
              {!list.length && <li className="text-xs text-muted-foreground">موردی نیست.</li>}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
