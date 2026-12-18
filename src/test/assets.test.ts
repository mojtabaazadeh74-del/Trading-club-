import { describe, expect, it } from "vitest";
import { ASSETS, GROUPS, assetsInGroup } from "@/lib/market/assets";

describe("asset list", () => {
  it("covers the 10 requested cryptos once each (Chainlink not duplicated)", () => {
    const crypto = ASSETS.filter((a) => a.kind === "crypto").map((a) => a.short).sort();
    expect(crypto).toEqual(["ADA", "AVAX", "BTC", "ETH", "LINK", "RENDER", "SOL", "SUI", "UNI", "XRP"]);
  });

  it("keeps gold, silver, platinum and palladium in the precious metals group", () => {
    expect(assetsInGroup("metals").map((a) => a.id)).toEqual(["gold", "silver", "platinum", "palladium"]);
  });

  it("covers every requested money-flow market family", () => {
    const ids = ASSETS.map((a) => a.id);
    for (const id of ["dxy", "ndx", "spx", "dji", "eur", "jpy", "chf", "oil", "natgas", "us10y", "us2y", "copper", "wheat", "corn"]) {
      expect(ids).toContain(id);
    }
  });

  it("places every asset in a defined group", () => {
    const ids = new Set<string>(GROUPS.map((g) => g.id));
    expect(ASSETS.every((a) => ids.has(a.group))).toBe(true);
  });
});
