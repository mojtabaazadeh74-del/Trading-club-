import { afterEach, describe, expect, it, vi } from "vitest";
import { getAsset } from "@/lib/market/assets";
import { fetchCandles, sourceFor } from "@/lib/market/data.server";

const krakenBody = {
  error: [],
  result: { XXBTZUSD: [[1700000000, "100", "110", "90", "105", "101", "12.5", 7]], last: 1700000000 },
};

describe("crypto data fallback", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("serves crypto candles from Kraken when Binance refuses the region", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.includes("binance")
        ? new Response('{"msg":"restricted location"}', { status: 451 })
        : new Response(JSON.stringify(krakenBody), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const btc = getAsset("btc")!;
    const candles = await fetchCandles(btc, "4h", undefined);
    expect(candles).toHaveLength(1);
    expect(candles[0].close).toBe(105);
    expect(sourceFor(btc, undefined).id).toBe("kraken");
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes("pair=XBTUSD"))).toBe(true);
  });
});
