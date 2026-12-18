// Live public economic calendar (ForexFactory weekly JSON) + active news shock window detector.
export type EconomicEvent = {
  id: string;
  title: string;
  country: string;
  timestamp: number;
  impact: "High" | "Medium" | "Low";
  forecast: string;
  previous: string;
  actual?: string;
};

export type CalendarSnapshot = {
  events: EconomicEvent[];
  activeWarning: EconomicEvent | null;
  updatedAt: number;
};

let cache: { at: number; data: CalendarSnapshot } | null = null;

export async function fetchEconomicCalendar(): Promise<CalendarSnapshot> {
  if (cache && Date.now() - cache.at < 15 * 60_000) return cache.data;

  try {
    const res = await fetch("https://nfs.faireconomy.media/ff_calendar_thisweek.json", {
      signal: AbortSignal.timeout(10000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; TradingClub/1.0)" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const raw = (await res.json()) as Array<{
      title?: string;
      country?: string;
      date?: string;
      impact?: string;
      forecast?: string;
      previous?: string;
      actual?: string;
    }>;

    const events: EconomicEvent[] = raw
      .map((e, idx) => {
        const ts = e.date ? Math.floor(Date.parse(e.date) / 1000) : NaN;
        const impact: EconomicEvent["impact"] =
          e.impact === "High" ? "High" : e.impact === "Medium" ? "Medium" : "Low";
        return {
          id: `${ts}-${idx}`,
          title: e.title ?? "",
          country: e.country ?? "",
          timestamp: ts,
          impact,
          forecast: e.forecast ?? "",
          previous: e.previous ?? "",
          ...(e.actual ? { actual: e.actual } : {}),
        };
      })
      .filter(
        (e) =>
          e.title && Number.isFinite(e.timestamp) && (e.impact === "High" || e.impact === "Medium"),
      )
      .sort((a, b) => a.timestamp - b.timestamp);

    const nowSec = Math.floor(Date.now() / 1000);
    // Warn if a High-impact USD or EUR event is within -1h to +4h
    const activeWarning =
      events.find(
        (e) =>
          e.impact === "High" &&
          (e.country === "USD" || e.country === "EUR") &&
          e.timestamp >= nowSec - 3600 &&
          e.timestamp <= nowSec + 4 * 3600,
      ) ?? null;

    const data: CalendarSnapshot = {
      events,
      activeWarning,
      updatedAt: nowSec,
    };
    cache = { at: Date.now(), data };
    return data;
  } catch {
    return {
      events: cache?.data.events ?? [],
      activeWarning: null,
      updatedAt: Math.floor(Date.now() / 1000),
    };
  }
}
