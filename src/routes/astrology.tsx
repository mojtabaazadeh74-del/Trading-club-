import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { MoonStar, Orbit, Sparkles, TriangleAlert } from "lucide-react";
import { useAstro } from "@/lib/astro/useAstro";
import { ASSET_RULERS, KIND_GROUPS, PLANET, PLANETS, type AstroEvent, type PlanetId } from "@/lib/astro/meta";
import { ActiveAspects, EventRow, SkyTable, fmtAstroDate } from "@/components/market/AstroPanels";
import { Panel } from "@/components/market/Panels";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import zodiacImage from "@/assets/astro-zodiac-wheel.webp";
import moonImage from "@/assets/astro-moon-phases.webp";

export const Route = createFileRoute("/astrology")({
  head: () => ({
    meta: [
      { title: "تقویم استرولوژی بازار — گرفت‌ها، بازگشت سیارات و جنبه‌ها | تریدینگ کلاب" },
      {
        name: "description",
        content: "همه رویدادهای استرولوژی: گرفت‌ها، بازگشت و ایستگاه سیارات، جنبه‌ها، ورود به برج‌ها، فازهای ماه، ماه بدون مسیر و اعتدال‌ها، با تعبیر بازار.",
      },
      { property: "og:title", content: "تقویم استرولوژی بازار | تریدینگ کلاب" },
      {
        property: "og:description",
        content: "گرفت‌ها، بازگشت سیارات، جنبه‌ها، ورود به برج‌ها و فازهای ماه برای طلا، نقره و کریپتو — به‌عنوان فرضیه.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AstrologyPage,
});

const DAY = 86_400_000;
const WINDOWS = [
  { id: "past30", label: "۳۰ روز گذشته", from: -30, to: 0 },
  { id: "next30", label: "۳۰ روز آینده", from: 0, to: 30 },
  { id: "next90", label: "۹۰ روز آینده", from: 0, to: 90 },
  { id: "next180", label: "۶ ماه آینده", from: 0, to: 180 },
] as const;
const IMPORTANCE = [
  { id: 1, label: "همه" },
  { id: 2, label: "متوسط و مهم" },
  { id: 3, label: "فقط مهم" },
] as const;
const FOCUS = [
  { id: "all", label: "همه بازارها", rulers: [] as PlanetId[] },
  { id: "gold", label: "طلا", rulers: ASSET_RULERS["metal-gold"] },
  { id: "silver", label: "نقره", rulers: ASSET_RULERS["metal-silver"] },
  { id: "crypto", label: "کریپتو", rulers: ASSET_RULERS.crypto },
] as const;

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs transition-colors",
        on ? "border-primary/60 bg-primary/15 text-primary" : "border-border text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function AstrologyPage() {
  const { data, isError } = useAstro();
  const [now] = useState(() => Date.now());
  const [kinds, setKinds] = useState<Record<string, boolean>>(() => Object.fromEntries(KIND_GROUPS.map((g) => [g.id, g.defaultOn])));
  const [win, setWin] = useState<(typeof WINDOWS)[number]["id"]>("next90");
  const [minImp, setMinImp] = useState<1 | 2 | 3>(1);
  const [focus, setFocus] = useState<(typeof FOCUS)[number]["id"]>("all");
  const [planet, setPlanet] = useState<PlanetId | "all">("all");

  const filtered = useMemo(() => {
    if (!data) return [];
    const w = WINDOWS.find((x) => x.id === win)!;
    const from = now + w.from * DAY;
    const to = now + w.to * DAY;
    const allowed = new Set(KIND_GROUPS.filter((g) => kinds[g.id]).flatMap((g) => g.kinds));
    const rulers = FOCUS.find((f) => f.id === focus)!.rulers;
    const list = data.events.filter(
      (e) =>
        (e.end ?? e.time) >= from &&
        e.time <= to &&
        allowed.has(e.kind) &&
        e.importance >= minImp &&
        (planet === "all" || e.bodies.includes(planet)) &&
        (rulers.length === 0 || e.kind === "eclipse" || e.bodies.some((b) => rulers.includes(b))),
    );
    return w.from < 0 ? list.reverse() : list;
  }, [data, kinds, win, minImp, focus, planet, now]);

  const byMonth = useMemo(() => {
    const groups: { key: string; label: string; items: AstroEvent[] }[] = [];
    for (const e of filtered) {
      const label = new Date(e.time).toLocaleDateString("fa-IR", { month: "long", year: "numeric", timeZone: "Asia/Tehran" });
      const g = groups[groups.length - 1];
      if (g && g.label === label) g.items.push(e);
      else groups.push({ key: `${label}-${e.time}`, label, items: [e] });
    }
    return groups;
  }, [filtered]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:py-10">
      <section className="relative mb-6 overflow-hidden rounded-3xl gold-frame">
        <img
          src={zodiacImage}
          alt="چرخ طلایی زودیاک و سیارات در آسمان شب"
          width={1400}
          height={933}
          className="absolute inset-0 h-full w-full -scale-x-100 object-cover object-right opacity-90"
        />
        <div className="absolute inset-0 bg-astro-veil" />
        <div className="relative p-6 md:p-10 md:ps-10 md:pe-10 md:max-w-[58%]">
          <p className="eyebrow text-primary">Financial astrology</p>
          <h1 className="mt-2 text-2xl font-extrabold md:text-4xl">
            تقویم <span className="text-gold-gradient">استرولوژی</span> بازار
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-foreground/85">
            همه رویدادهای آسمان در یک‌جا: گرفت‌ها، بازگشت و ایستگاه سیارات، جنبه‌های سیاره‌ای، ورود به برج‌ها، فازهای ماه و سوپرمون،
            ماه بدون مسیر، حضیض و اوج ماه، و اعتدال‌ها. موقعیت‌ها با محاسبات نجومی دقیق (زودیاک استوایی، زمین‌مرکز) به‌دست می‌آیند.
          </p>
          <div className="mt-3 flex max-w-2xl gap-2 rounded-lg border border-caution/40 bg-background/70 p-3 text-xs leading-6 text-caution backdrop-blur-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            تعبیرهای بازار فرضیه‌اند و از سنت آسترو-ترید آمده‌اند؛ در امتیاز سیگنال تکنیکال اثری ندارند و باید با بک‌تست سنجیده شوند.
          </div>
        </div>
      </section>

      {isError && <p className="mb-4 text-sm text-bear">محاسبه رویدادها ناموفق بود. صفحه را دوباره باز کنید.</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:order-first">
          <div className="relative overflow-hidden rounded-2xl gold-frame">
            <img src={moonImage} alt="چرخه فازهای ماه با قاب طلایی" width={720} height={720} loading="lazy" className="aspect-[16/10] w-full object-cover object-top" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-background via-background/70 to-transparent p-4">
              <p className="eyebrow text-primary">Lunar cycle</p>
              <p className="mt-1 text-sm font-bold">{data ? `ماه امروز: ${data.sky.moonPhaseName}` : "چرخه ماه"}</p>
            </div>
          </div>
          <Panel title="آسمان همین حالا" eyebrow="Current sky">
            {data ? (
              <>
                <div className="mb-4 grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-muted/50 p-3">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MoonStar className="size-3.5" /> فاز ماه
                    </div>
                    <div className="mt-1 text-sm font-bold">{data.sky.moonPhaseName}</div>
                    <div className="num text-xs text-muted-foreground">{Math.round(data.sky.moonIllumination * 100)}% روشن</div>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-3">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Orbit className="size-3.5" /> شاخص تنش آسمان
                    </div>
                    <div className={cn("num mt-1 text-sm font-bold", data.sky.tension.score > 0 ? "text-bear" : data.sky.tension.score < 0 ? "text-bull" : "")}>
                      {data.sky.tension.score > 0 ? "+" : ""}
                      {data.sky.tension.score}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {data.sky.tension.tension} پرتنش · {data.sky.tension.harmony} هماهنگ
                    </div>
                  </div>
                </div>
                <RetroNow data={data.sky.positions.filter((p) => p.id !== "node" && p.id !== "sun" && p.id !== "moon" && p.retro).map((p) => p.name)} />
                <SkyTable sky={data.sky} />
              </>
            ) : (
              <Skeleton className="h-96" />
            )}
          </Panel>
          <Panel title="جنبه‌های فعال" eyebrow="Active aspects">
            {data ? <ActiveAspects sky={data.sky} limit={12} /> : <Skeleton className="h-40" />}
          </Panel>
          <Panel title="دوره‌های بازگشت سیارات" eyebrow="Retrograde periods">
            {data ? <RetroPeriods events={data.events} now={now} /> : <Skeleton className="h-40" />}
          </Panel>
        </div>

        <div className="order-first lg:order-none lg:col-span-2">
          <Panel title="تقویم رویدادها" eyebrow="Astro calendar">
            <div className="mb-4 space-y-3">
              <FilterRow label="بازه">
                {WINDOWS.map((w) => (
                  <Chip key={w.id} on={win === w.id} onClick={() => setWin(w.id)}>
                    {w.label}
                  </Chip>
                ))}
              </FilterRow>
              <FilterRow label="نوع رویداد">
                {KIND_GROUPS.map((g) => (
                  <Chip key={g.id} on={!!kinds[g.id]} onClick={() => setKinds((k) => ({ ...k, [g.id]: !k[g.id] }))}>
                    {g.label}
                  </Chip>
                ))}
              </FilterRow>
              <FilterRow label="اهمیت">
                {IMPORTANCE.map((i) => (
                  <Chip key={i.id} on={minImp === i.id} onClick={() => setMinImp(i.id)}>
                    {i.label}
                  </Chip>
                ))}
              </FilterRow>
              <FilterRow label="بازار">
                {FOCUS.map((f) => (
                  <Chip key={f.id} on={focus === f.id} onClick={() => setFocus(f.id)}>
                    {f.label}
                  </Chip>
                ))}
              </FilterRow>
              <FilterRow label="سیاره">
                <Chip on={planet === "all"} onClick={() => setPlanet("all")}>
                  همه
                </Chip>
                {PLANETS.map((p) => (
                  <Chip key={p} on={planet === p} onClick={() => setPlanet(p)}>
                    {PLANET[p].glyph} {PLANET[p].name}
                  </Chip>
                ))}
              </FilterRow>
            </div>

            {!data ? (
              <div className="space-y-2">
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Sparkles className="size-3.5 animate-pulse text-primary" /> در حال محاسبه موقعیت سیارات…
                </p>
                {[0, 1, 2, 3, 4].map((k) => (
                  <Skeleton key={k} className="h-16" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">با این فیلترها رویدادی نیست.</p>
            ) : (
              <div className="space-y-5">
                <p className="text-xs text-muted-foreground">{filtered.length.toLocaleString("fa-IR")} رویداد · زمان‌ها به وقت تهران</p>
                {byMonth.map((g) => (
                  <div key={g.key}>
                    <h3 className="sticky top-14 z-10 -mx-1 mb-1 rounded-md bg-card/95 px-1 py-1.5 text-sm font-bold text-primary backdrop-blur">{g.label}</h3>
                    <ul>
                      {g.items.map((e) => (
                        <EventRow key={e.id} e={e} now={now} />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-20 shrink-0 text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

function RetroNow({ data }: { data: string[] }) {
  return (
    <p className="mb-3 rounded-lg bg-muted/40 px-3 py-2 text-xs leading-6">
      {data.length ? (
        <>
          <span className="font-semibold text-bear">در حال بازگشت: </span>
          {data.join("، ")}
        </>
      ) : (
        <span className="text-bull">هیچ سیاره‌ای اکنون بازگشتی نیست.</span>
      )}
    </p>
  );
}

function RetroPeriods({ events, now }: { events: AstroEvent[]; now: number }) {
  const periods = useMemo(() => {
    const out: { planet: PlanetId; start: number | null; end: number | null }[] = [];
    for (const p of PLANETS) {
      const st = events.filter((e) => e.kind === "station" && e.bodies[0] === p);
      let open: number | null = null;
      for (const e of st) {
        const retro = e.glyph.endsWith("℞");
        if (retro) open = e.time;
        else {
          out.push({ planet: p, start: open, end: e.time });
          open = null;
        }
      }
      if (open != null) out.push({ planet: p, start: open, end: null });
    }
    return out
      .filter((x) => (x.end ?? Infinity) > now - 30 * DAY)
      .sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  }, [events, now]);
  if (!periods.length) return <p className="text-sm text-muted-foreground">دوره بازگشتی در بازه محاسبه نیست.</p>;
  return (
    <ul className="space-y-1.5">
      {periods.map((x) => {
        const active = (x.start ?? 0) <= now && (x.end ?? Infinity) >= now;
        return (
          <li key={`${x.planet}-${x.start}-${x.end}`} className={cn("rounded-md px-3 py-2 text-xs leading-6", active ? "bg-bear/10" : "bg-muted/40")}>
            <span className="font-semibold">
              {PLANET[x.planet].glyph} {PLANET[x.planet].name}
            </span>
            {active && <span className="ms-2 text-bear">فعال</span>}
            <div className="text-muted-foreground">
              از {x.start ? fmtAstroDate(x.start, false) : "پیش از بازه"} تا {x.end ? fmtAstroDate(x.end, false) : "پس از بازه"}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
