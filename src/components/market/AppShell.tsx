import { Link } from "@tanstack/react-router";
import {
  Bot,
  BookOpen,
  CandlestickChart,
  FlaskConical,
  Gauge,
  LayoutGrid,
  MoonStar,
  Radar,
  Waypoints,
  type LucideIcon,
} from "lucide-react";
import bgImage from "@/assets/gold-candles-bg.jpg";

export function AppBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <img
        src={bgImage}
        alt=""
        width={1920}
        height={1088}
        className="h-full w-full object-cover opacity-75"
      />
      <div className="absolute inset-0 bg-backdrop-veil" />
    </div>
  );
}

const navCls =
  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-primary/80 transition-colors hover:text-primary [&.active]:bg-primary/15 [&.active]:text-primary [&.active_.lbl]:inline";

const NAV: {
  to:
    | "/"
    | "/flow-map"
    | "/scanner"
    | "/backtest"
    | "/markets"
    | "/astrology"
    | "/assistant"
    | "/journal";
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}[] = [
  { to: "/", label: "نمای کلی", icon: Gauge, exact: true },
  { to: "/flow-map", label: "نقشه جریان", icon: Waypoints },
  { to: "/scanner", label: "رادار فرصت", icon: Radar },
  { to: "/backtest", label: "بک‌تست اسکلپ", icon: FlaskConical },
  { to: "/markets", label: "بازارها", icon: LayoutGrid },
  { to: "/astrology", label: "استرولوژی", icon: MoonStar },
  { to: "/journal", label: "ژورنال", icon: BookOpen },
  { to: "/assistant", label: "دستیار هوشمند", icon: Bot },
];

export function AppHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-primary/20 bg-background/75 backdrop-blur-md">
      <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap py-2 md:flex-nowrap items-center justify-between gap-3 px-4">
        <Link to="/" className="flex shrink-0 items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-gold-gradient text-primary-foreground glow">
            <CandlestickChart className="size-4" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-sm font-extrabold text-gold-gradient">تریدینگ کلاب</span>
            <span className="num mt-0.5 text-[0.58rem] tracking-[0.3em] text-primary">
              TRADING CLUB
            </span>
          </span>
        </Link>
        <nav className="flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-full border border-primary/25 bg-card/60 p-1 [scrollbar-width:none]">
          {NAV.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              className={navCls}
              activeOptions={{ exact: !!n.exact }}
              title={n.label}
              aria-label={n.label}
            >
              <n.icon className="size-3.5" />
              <span className="lbl hidden lg:inline">{n.label}</span>
            </Link>
          ))}
        </nav>
      </div>
      <div className="gold-line opacity-60" />
    </header>
  );
}

export function CreatorCredit({ className = "" }: { className?: string }) {
  return (
    <p className={`inline-flex items-center gap-2 text-xs text-muted-foreground ${className}`}>
      <span className="h-px w-6 bg-primary/60" />
      سازنده و برنامه‌نویس:
      <span className="text-gold-gradient text-sm font-extrabold">مجتبی آزاده</span>
    </p>
  );
}

export function AppFooter() {
  return (
    <footer className="border-t border-primary/20 bg-background/70 backdrop-blur-sm">
      <div className="gold-line opacity-50" />
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 md:flex-row md:items-center md:justify-between">
        <div className="max-w-3xl text-xs leading-6 text-muted-foreground">
          <span className="font-semibold text-foreground">تریدینگ کلاب</span> یک ابزار کمک تحلیلی
          است و توصیه سرمایه‌گذاری نیست. سیگنال‌ها و درصدها احتمالاتی‌اند و وزن‌ها باید با بک‌تست
          تنظیم شوند. هیچ الگوریتمی نمی‌تواند با اطمینان بگوید پول فردا وارد کدام بازار می‌شود.
          تحلیل‌های استرولوژی فرضیه‌اند و در امتیازها اثری ندارند.
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1 rounded-xl border border-primary/30 bg-card/60 px-4 py-3 md:items-end">
          <span className="eyebrow text-primary">Designed &amp; developed by</span>
          <span className="text-gold-gradient text-lg font-extrabold">مجتبی آزاده</span>
          <span className="text-[0.7rem] text-muted-foreground">سازنده و برنامه‌نویس</span>
        </div>
      </div>
    </footer>
  );
}
