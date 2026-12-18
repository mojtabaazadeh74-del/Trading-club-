import { describe, expect, it } from "vitest";
import { buildCalendar } from "@/lib/astro/engine";

const DAY = 86_400_000;
const near = (ms: number, iso: string, tolHours = 2) => Math.abs(ms - Date.parse(iso)) < tolHours * 3_600_000;

describe("astrology engine", () => {
  const cal = buildCalendar(Date.UTC(2025, 8, 1), Date.UTC(2025, 11, 31), Date.UTC(2025, 10, 15));

  it("finds Mercury's Nov 2025 retrograde station (≈ 9 Nov 19:01 UTC) and direct station (≈ 29 Nov 17:38 UTC)", () => {
    const st = cal.events.filter((e) => e.kind === "station" && e.bodies[0] === "mercury");
    expect(st.some((e) => e.glyph.endsWith("℞") && near(e.time, "2025-11-09T19:01:00Z"))).toBe(true);
    expect(st.some((e) => e.glyph.endsWith("D") && near(e.time, "2025-11-29T17:38:00Z"))).toBe(true);
  });

  it("finds the total lunar eclipse of 7 Sep 2025", () => {
    expect(cal.events.some((e) => e.kind === "eclipse" && e.title.includes("ماه‌گرفتگی کامل") && near(e.time, "2025-09-07T18:12:00Z", 1))).toBe(true);
  });

  it("includes non-lunar event types, not just moon phases", () => {
    const kinds = new Set(cal.events.map((e) => e.kind));
    for (const k of ["eclipse", "station", "ingress", "aspect", "phase", "season", "voc"]) expect(kinds.has(k as never)).toBe(true);
  });

  it("shows Mercury as retrograde in the current sky on 15 Nov 2025", () => {
    expect(cal.sky.positions.find((p) => p.id === "mercury")?.retro).toBe(true);
    expect(cal.to - cal.from).toBeGreaterThan(100 * DAY);
  });
});
