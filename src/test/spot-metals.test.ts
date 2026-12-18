import { afterEach, describe, expect, it, vi } from "vitest";
import { getAsset } from "@/lib/market/assets";
import { TIMEFRAMES } from "@/lib/ta/types";
import { fetchCandles, sourceFor } from "@/lib/market/data.server";
afterEach(() => vi.unstubAllGlobals());
describe("spot metals safety", () => {
  it("routes configured spot access through the connector gateway", async () => {
    const a = getAsset("silver");
    if (!a) throw new Error("missing asset");
    const mock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            values: [
              { datetime: "2026-12-03 04:00:00", open: "40", high: "41", low: "39", close: "40.5" },
            ],
          }),
        ),
    );
    vi.stubGlobal("fetch", mock);
    const candles = await fetchCandles(a, "15m", "test-connection", "test-gateway");
    expect(candles[0]?.close).toBe(40.5);
    expect(mock.mock.calls[0]?.[0]).toContain(
      "connector-gateway.lovable.dev/udc_twelve_data/time_series",
    );
    expect(mock.mock.calls[0]?.[0]).not.toContain("apikey=");
  });
  for (const id of ["gold", "silver"]) {
    for (const tf of TIMEFRAMES)
      it(`${id} ${tf} calibrates free live spot quotes without needing a paid key`, async () => {
        const a = getAsset(id);
        if (!a) throw new Error("missing asset");
        const spotPrice = id === "gold" ? 3768.5 : 45.05;
        const futClose = id === "gold" ? 3790.0 : 45.25;
        const mock = vi.fn(async (url: string) => {
          if (url.includes("swissquote"))
            return new Response(
              JSON.stringify([
                { spreadProfilePrices: [{ bid: spotPrice - 0.2, ask: spotPrice + 0.2 }] },
              ]),
            );
          const now = Math.floor(Date.now() / 1000);
          return new Response(
            JSON.stringify({
              chart: {
                result: [
                  {
                    meta: { regularMarketPrice: futClose, regularMarketTime: now },
                    timestamp: [now - 3600, now],
                    indicators: {
                      quote: [
                        {
                          open: [futClose - 2, futClose - 1],
                          high: [futClose + 2, futClose + 1],
                          low: [futClose - 3, futClose - 2],
                          close: [futClose - 1, futClose],
                          volume: [100, 200],
                        },
                      ],
                    },
                  },
                ],
              },
            }),
          );
        });
        vi.stubGlobal("fetch", mock);
        const candles = await fetchCandles(a, tf, undefined);
        expect(candles.length).toBeGreaterThan(0);
        expect(candles.at(-1)?.close).toBeCloseTo(spotPrice, 4);
        expect(candles.at(-1)?.volume).toBe(0);
        expect(sourceFor(a, undefined).hasVolume).toBe(false);
      });
  }
  it("spot provider errors never trigger a Yahoo futures fallback", async () => {
    const a = getAsset("silver");
    if (!a) throw new Error("missing asset");
    const mock = vi.fn(
      async (_url: string) =>
        new Response(
          JSON.stringify({ status: "error", message: "symbol entitlement unavailable" }),
        ),
    );
    vi.stubGlobal("fetch", mock);
    await expect(fetchCandles(a, "15m", "test-only")).rejects.toThrow("Twelve Data");
    expect(mock).toHaveBeenCalledTimes(1);
    expect(String(mock.mock.calls[0]?.[0] ?? "")).not.toContain("yahoo");
  });
  it("reads USD-per-ounce spot OHLC without invented centralized volume", async () => {
    const a = getAsset("gold");
    if (!a) throw new Error("missing asset");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              values: [
                {
                  datetime: "2026-12-03 00:00:00",
                  open: "4100",
                  high: "4120",
                  low: "4090",
                  close: "4110",
                  volume: "987",
                },
              ],
            }),
          ),
      ),
    );
    const c = await fetchCandles(a, "1h", "test-only");
    expect(c[0]?.close).toBe(4110);
    expect(c[0]?.volume).toBe(0);
    expect(sourceFor(a, "test-only").hasVolume).toBe(false);
  });
});
