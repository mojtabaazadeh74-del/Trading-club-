import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock } from "lucide-react";
import { getEconomicCalendar } from "@/lib/quant/quant.functions";
import { cn } from "@/lib/utils";

const fmtEventTime = (sec: number) =>
  new Date(sec * 1000).toLocaleString("fa-IR", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export function EconomicCalendarPanel({ compact = false }: { compact?: boolean }) {
  const q = useQuery({
    queryKey: ["economic-calendar"],
    queryFn: () => getEconomicCalendar(),
    staleTime: 15 * 60_000,
    retry: 0,
  });

  const nowSec = Math.floor(Date.now() / 1000);
  const upcoming = (q.data?.events ?? [])
    .filter((e) => e.timestamp >= nowSec - 2 * 3600)
    .slice(0, compact ? 4 : 8);
  const warning = q.data?.activeWarning ?? null;

  return (
    <section className="mb-6 border-y border-primary/20 py-5">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="size-4 text-primary" />
          <h2 className="text-lg font-bold text-primary">تقویم اقتصادی زنده و ریسک خبر</h2>
        </div>
        <span className="text-xs text-muted-foreground">
          رویدادهای بااهمیت هفته (USD / EUR / GBP)
        </span>
      </header>

      {warning && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-caution/50 bg-caution/10 p-3 text-xs leading-6 text-caution"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <strong>هشدار نوسان خبر مهم:</strong> رویداد <b dir="ltr">{warning.title}</b> (
            {warning.country}) در <span className="num">{fmtEventTime(warning.timestamp)}</span>{" "}
            قرار دارد؛ پیش از خبر حجم اسکلپ را کاهش دهید.
          </div>
        </div>
      )}

      {q.isPending ? (
        <p className="text-xs text-muted-foreground">در حال دریافت تقویم اقتصادی...</p>
      ) : upcoming.length ? (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {upcoming.map((e) => (
            <article
              key={e.id}
              className="rounded-xl border border-border/70 bg-background/50 p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="num font-bold text-primary">{e.country}</span>
                <span
                  className={cn(
                    "font-semibold",
                    e.impact === "High" ? "text-bear" : "text-caution",
                  )}
                >
                  {e.impact === "High" ? "اهمیت بالا" : "اهمیت متوسط"}
                </span>
              </div>
              <p
                dir="ltr"
                className="mt-1.5 truncate font-semibold text-foreground"
                title={e.title}
              >
                {e.title}
              </p>
              <p className="num mt-1 text-[0.7rem] text-muted-foreground">
                {fmtEventTime(e.timestamp)}
              </p>
              {(e.forecast || e.previous || e.actual) && (
                <p className="num mt-1.5 text-[0.68rem] text-muted-foreground">
                  {e.actual ? `واقعی: ${e.actual} · ` : ""}
                  {e.forecast ? `پیش‌بینی: ${e.forecast}` : ""}
                  {e.forecast && e.previous ? " · " : ""}
                  {e.previous ? `قبلی: ${e.previous}` : ""}
                </p>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          در این بازه رویداد اقتصادی پُراهمیتی ثبت نشده است.
        </p>
      )}
    </section>
  );
}
