import { ASPECTS, KIND_GROUPS, PLANET, SIGNS, formatDegree, type AstroEvent, type Sky } from "@/lib/astro/meta";
import { cn } from "@/lib/utils";

export const toneClass = (t: AstroEvent["tone"]) =>
  t === "harmony" ? "text-bull" : t === "tension" ? "text-bear" : t === "shift" ? "text-primary" : "text-neutral";

const kindLabel = (k: AstroEvent["kind"]) => KIND_GROUPS.find((g) => g.kinds.includes(k))?.label ?? "";

export function fmtAstroDate(ms: number, withTime = true) {
  return new Date(ms).toLocaleString("fa-IR", {
    weekday: "short",
    month: "long",
    day: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Asia/Tehran",
  });
}

export function relDays(ms: number, now: number) {
  const d = Math.round((ms - now) / 86_400_000);
  if (d === 0) return "امروز";
  if (d === 1) return "فردا";
  if (d === -1) return "دیروز";
  return d > 0 ? `${d.toLocaleString("fa-IR")} روز دیگر` : `${(-d).toLocaleString("fa-IR")} روز پیش`;
}

export function EventRow({ e, now, compact }: { e: AstroEvent; now: number; compact?: boolean }) {
  const past = e.time < now && (e.end ?? e.time) < now;
  return (
    <li className={cn("flex gap-3 border-b border-border/60 py-3 last:border-0", past && "opacity-60")}>
      <div className={cn("grid h-10 min-w-12 place-items-center rounded-lg bg-muted/60 px-1.5 text-base", toneClass(e.tone))}>{e.glyph}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-bold">{e.title}</span>
          {e.importance === 3 && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[0.62rem] font-semibold text-primary">مهم</span>}
          {!compact && <span className="text-[0.65rem] text-muted-foreground">{kindLabel(e.kind)}</span>}
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          {fmtAstroDate(e.time)}
          {e.end ? ` تا ${fmtAstroDate(e.end)}` : ""} · {relDays(e.time, now)}
        </div>
        {!compact && <div className="mt-1 text-xs text-muted-foreground">{e.detail}</div>}
        <p className="mt-1.5 text-xs leading-6 text-foreground/80">{e.note}</p>
      </div>
    </li>
  );
}

export function SkyTable({ sky }: { sky: Sky }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="bg-muted/60 text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 text-start font-medium">جرم</th>
            <th className="px-3 py-2 text-start font-medium">برج</th>
            <th className="px-3 py-2 text-start font-medium">درجه</th>
            <th className="px-3 py-2 text-end font-medium">حرکت</th>
          </tr>
        </thead>
        <tbody>
          {sky.positions.map((p) => (
            <tr key={p.id} className="border-t border-border">
              <td className="px-3 py-2">
                <span className="me-2 text-primary">{p.glyph}</span>
                {p.name}
              </td>
              <td className="px-3 py-2">
                <span className="me-1 text-muted-foreground">{SIGNS[p.sign].glyph}</span>
                {SIGNS[p.sign].name}
              </td>
              <td className="num px-3 py-2 text-xs">{formatDegree(p.degree)}</td>
              <td className={cn("px-3 py-2 text-end text-xs", p.id !== "node" && p.retro ? "text-bear" : "text-muted-foreground")}>
                {p.id === "node" ? "میانگین" : p.retro ? "بازگشتی ℞" : "مستقیم"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ActiveAspects({ sky, limit }: { sky: Sky; limit?: number }) {
  const list = sky.aspects.slice(0, limit ?? sky.aspects.length);
  if (!list.length) return <p className="text-sm text-muted-foreground">در این لحظه جنبه دقیقی (با اُرب کم) فعال نیست.</p>;
  return (
    <ul className="space-y-1.5">
      {list.map((x) => {
        const info = ASPECTS[x.aspect];
        return (
          <li key={`${x.a}-${x.b}-${x.aspect}`} className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2 text-sm">
            <span>
              <span className={cn("me-2", info.nature === "harmony" ? "text-bull" : info.nature === "tension" ? "text-bear" : "text-primary")}>
                {PLANET[x.a].glyph}
                {info.glyph}
                {PLANET[x.b].glyph}
              </span>
              {info.name} {PLANET[x.a].name} و {PLANET[x.b].name}
            </span>
            <span className="text-xs text-muted-foreground">
              اُرب <span className="num">{x.orb.toFixed(1)}°</span> · {x.applying ? "نزدیک‌شونده" : "دورشونده"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
