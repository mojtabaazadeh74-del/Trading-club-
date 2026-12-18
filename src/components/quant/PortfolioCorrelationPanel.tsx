import { useMemo } from "react";
import { GitCompare, ShieldAlert } from "lucide-react";
import type { MarketFlow } from "@/lib/flow/engine";
import { buildCorrelationMatrix } from "@/lib/quant/correlation";
import { cn } from "@/lib/utils";

const fa = (x: number) =>
  x.toLocaleString("fa-IR", { maximumFractionDigits: 2, minimumFractionDigits: 2 });

export function PortfolioCorrelationPanel({ markets }: { markets: MarketFlow[] }) {
  const corr = useMemo(() => buildCorrelationMatrix(markets), [markets]);
  if (corr.assets.length < 3) return null;

  return (
    <section className="mt-8 border-t border-primary/25 pt-6">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-primary">Dynamic Portfolio Correlation</p>
          <h2 className="mt-1 text-lg font-bold md:text-xl">
            ماتریس همبستگی پویا و ریسک خوشه‌ای پرتفوی
          </h2>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <GitCompare className="size-4 text-primary" />
          <span className="text-muted-foreground">امتیاز تنوع‌پذیری سبد:</span>
          <b className="num text-sm text-primary">
            {corr.diversificationScore.toLocaleString("fa-IR")} از ۱۰۰
          </b>
        </div>
      </header>

      <div className="panel overflow-x-auto p-4">
        <table className="w-full min-w-[34rem] text-center text-xs">
          <thead>
            <tr className="border-b border-border/60 text-muted-foreground">
              <th className="py-2 text-right font-semibold">دارایی</th>
              {corr.assets.map((a) => (
                <th key={a.id} className="num px-1.5 py-2 font-semibold">
                  {a.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {corr.assets.map((rowAsset, i) => (
              <tr key={rowAsset.id} className="border-b border-border/40 last:border-0">
                <td className="py-2 text-right font-semibold text-foreground">{rowAsset.name}</td>
                {corr.matrix[i].map((val, j) => {
                  const isSelf = i === j;
                  const tone = isSelf
                    ? "bg-muted/40 text-muted-foreground"
                    : val >= 0.6
                      ? "bg-bull/20 text-bull font-bold"
                      : val <= -0.6
                        ? "bg-bear/20 text-bear font-bold"
                        : Math.abs(val) >= 0.35
                          ? "bg-primary/10 text-foreground"
                          : "text-muted-foreground";
                  return (
                    <td key={`${rowAsset.id}-${j}`} className={cn("num rounded px-1.5 py-2", tone)}>
                      {fa(val)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {corr.highPairs.length > 0 && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-caution/35 bg-caution/10 p-3 text-xs leading-6 text-muted-foreground">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-caution" />
          <div>
            <strong className="text-caution">هشدار همبستگی بالا (Cluster Risk): </strong>
            {corr.highPairs
              .slice(0, 4)
              .map((p) => `${p.a} و ${p.b} (${p.corr > 0 ? "+" : ""}${fa(p.corr)})`)
              .join(" · ")}{" "}
            — هم‌زمان با هم معامله‌های هم‌جهت روی این دارایی‌ها باز نکنید تا ریسک پرتفوی چندبرابر
            نشود.
          </div>
        </div>
      )}
    </section>
  );
}
