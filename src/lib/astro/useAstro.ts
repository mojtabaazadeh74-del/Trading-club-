// Browser-only astrology calendar: computed in a Web Worker so the page stays responsive.
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useHydrated } from "@tanstack/react-router";
import type { AstroCalendar } from "./meta";

const DAY = 86_400_000;
export const ASTRO_PAST_DAYS = 400;
export const ASTRO_FUTURE_DAYS = 180;

async function compute(from: number, to: number, now: number): Promise<AstroCalendar> {
  if (typeof Worker !== "undefined") {
    try {
      return await new Promise<AstroCalendar>((resolve, reject) => {
        const w = new Worker(new URL("./astro.worker.ts", import.meta.url), { type: "module" });
        w.onmessage = (ev: MessageEvent<{ ok: boolean; data?: AstroCalendar; error?: string }>) => {
          w.terminate();
          if (ev.data.ok && ev.data.data) resolve(ev.data.data);
          else reject(new Error(ev.data.error ?? "astro worker failed"));
        };
        w.onerror = (e) => {
          w.terminate();
          reject(new Error(e.message || "astro worker failed"));
        };
        w.postMessage({ from, to, now });
      });
    } catch (e) {
      console.warn("[astro] worker unavailable, computing on main thread", e);
    }
  }
  const { buildCalendar } = await import("./engine");
  return buildCalendar(from, to, now);
}

export const astroQuery = () => {
  const now = Date.now();
  const dayKey = Math.floor(now / DAY);
  return queryOptions({
    queryKey: ["astro", dayKey],
    queryFn: () => compute((dayKey - ASTRO_PAST_DAYS) * DAY, (dayKey + ASTRO_FUTURE_DAYS) * DAY, now),
    staleTime: 60 * 60_000,
    gcTime: 6 * 60 * 60_000,
  });
};

export function useAstro() {
  const hydrated = useHydrated();
  return useQuery({ ...astroQuery(), enabled: hydrated });
}
