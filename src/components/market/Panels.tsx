import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Info, MinusCircle, XCircle } from "lucide-react";
import type { Analysis, Reason } from "@/lib/ta/signal";
import type { AssetReport } from "@/lib/market/report";
import { TF_LABEL, type Timeframe } from "@/lib/ta/types";
import { DIR_FA, TREND_FA, fmtCompact, fmtNum, fmtPct, fmtPrice } from "@/lib/market/format";
import { BASIS_LABEL } from "@/lib/ta/levels";
import { SignalPill, dirText } from "./SignalPill";
import { BiasBar } from "./StrengthGauge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { type RiskSettings, riskConfirmation } from '@/lib/market/clean-signal';

export function Panel({ title, eyebrow, children, className }: { title: string; eyebrow?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("panel p-4 md:p-5", className)}>
      <header className="mb-4">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2 className="mt-1 text-base font-bold">{title}</h2>
      </header>
      {children}
    </section>
  );
}

function Row({ k, v, tone }: { k: React.ReactNode; v: React.ReactNode; tone?: string | undefined }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/60 py-2 text-sm last:border-0">
      <span className="text-muted-foreground">{k}</span>
      <span className={cn("num font-medium", tone)}>{v}</span>
    </div>
  );
}

// ---------- Trade plan ----------
export function TradePlanCard({ a, decimals }: { a: Analysis; decimals: number }) {
  const p = a.plan;
  if (!p)
    return (
      <Panel title="برنامه معامله" eyebrow="Trade plan">
        <div className="flex gap-3 rounded-lg bg-muted/60 p-3 text-sm leading-7 text-muted-foreground">
          <Info className="mt-1 size-4 shrink-0 text-primary" />
          <span>
            در این تایم‌فریم سیگنال جهت‌دار صادر نشده (قدرت {a.strength} از ۱۰۰). {a.regime.type === "range" || a.regime.type === "squeeze" ? "بازار رنج است و برای جلوگیری از سیگنال اشتباه، حداقل قدرت ۵۰ لازم است." : "برای صدور سیگنال حداقل قدرت ۳۵ لازم است."}
          </span>
        </div>
      </Panel>
    );
  const pct = (x: number) => fmtPct(((x - p.entry) / p.entry) * 100);
  return (
    <Panel title="برنامه معامله" eyebrow="Trade plan">
      <div className="mb-3 flex items-center gap-2">
        <SignalPill dir={p.side} label={p.side === "buy" ? "ورود خرید" : "ورود فروش"} />
        <span className="text-xs text-muted-foreground">ریسک هر واحد: <span className="num">{fmtPrice(p.risk, decimals)}</span></span>
      </div>
      <Row k="نقطه ورود (بازار)" v={fmtPrice(p.entry, decimals)} />
      {p.pullbackEntry != null && <Row k="ورود در پولبک" v={fmtPrice(p.pullbackEntry, decimals)} tone="text-primary" />}
      <Row k="حد ضرر" v={<>{fmtPrice(p.stop, decimals)} <span className="text-xs opacity-70">{pct(p.stop)}</span></>} tone="text-bear" />
      <Row k="حد سود اول (1R)" v={<>{fmtPrice(p.tp1, decimals)} <span className="text-xs opacity-70">{pct(p.tp1)}</span></>} tone="text-bull" />
      <Row k="حد سود دوم (2R)" v={<>{fmtPrice(p.tp2, decimals)} <span className="text-xs opacity-70">{pct(p.tp2)}</span></>} tone="text-bull" />
      <Row k="حد سود سوم (3R)" v={<>{fmtPrice(p.tp3, decimals)} <span className="text-xs opacity-70">{pct(p.tp3)}</span></>} tone="text-bull" />
      {p.notes.length > 0 && (
        <ul className="mt-3 space-y-2">
          {p.notes.map((n) => (
            <li key={n} className="flex gap-2 text-xs leading-6 text-caution">
              <AlertTriangle className="mt-1 size-3.5 shrink-0" />
              {n}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[0.7rem] leading-5 text-muted-foreground">
        حد ضرر پشت آخرین کف/سقف معتبر (بین ۱ تا ۳ برابر ATR) و حد سودها بر اساس ضریب ریسک محاسبه شده‌اند.
      </p>
    </Panel>
  );
}

// ---------- Reasons ----------
export function ReasonsCard({ a }: { a: Analysis }) {
  const pro = a.reasons.filter((r) => (a.bias >= 0 ? r.dir > 0 : r.dir < 0));
  const con = a.reasons.filter((r) => (a.bias >= 0 ? r.dir < 0 : r.dir > 0));
  const info = a.reasons.filter((r) => r.dir === 0);
  const Item = ({ r, kind }: { r: Reason; kind: "pro" | "con" | "info" }) => {
    const Icon = kind === "pro" ? CheckCircle2 : kind === "con" ? XCircle : MinusCircle;
    return (
      <li className="flex gap-2 text-sm leading-7">
        <Icon className={cn("mt-1.5 size-4 shrink-0", kind === "info" ? "text-caution" : dirText(r.dir > 0 ? "buy" : "sell"))} />
        <span>{r.text}</span>
      </li>
    );
  };
  return (
    <Panel title="چرا این سیگنال؟" eyebrow="Explainability">
      <p className="mb-3 text-sm">
        <span className={cn("font-bold", dirText(a.direction))}>{a.label}</span>
        <span className="text-muted-foreground"> با قدرت </span>
        <span className="num font-bold">{a.strength}</span>
        <span className="text-muted-foreground"> از ۱۰۰</span>
      </p>
      {pro.length > 0 && (
        <>
          <h3 className="mb-1 text-xs font-semibold text-muted-foreground">دلایل موافق</h3>
          <ul className="mb-3">{pro.slice(0, 8).map((r) => <Item key={r.text} r={r} kind="pro" />)}</ul>
        </>
      )}
      {con.length > 0 && (
        <>
          <h3 className="mb-1 text-xs font-semibold text-muted-foreground">دلایل مخالف</h3>
          <ul className="mb-3">{con.slice(0, 6).map((r) => <Item key={r.text} r={r} kind="con" />)}</ul>
        </>
      )}
      {info.length > 0 && (
        <>
          <h3 className="mb-1 text-xs font-semibold text-muted-foreground">نکات</h3>
          <ul>{info.map((r) => <Item key={r.text} r={r} kind="info" />)}</ul>
        </>
      )}
    </Panel>
  );
}

// ---------- Category breakdown ----------
export function CategoryCard({ a }: { a: Analysis }) {
  return (
    <Panel title="امتیاز هر بخش" eyebrow="Score breakdown">
      <div className="space-y-3">
        {a.categories.map((c) => (
          <div key={c.key}>
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className={cn(!c.available && "text-muted-foreground line-through")}>{c.label}</span>
              <span className="num text-xs">
                <span className={c.points >= 0 ? "text-bull" : "text-bear"}>{c.points >= 0 ? "+" : ""}{c.points.toFixed(1)}</span>
                <span className="text-muted-foreground"> / {c.weight}</span>
              </span>
            </div>
            <BiasBar bias={c.score * 100} />
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2 text-sm">
        <span>جمع امتیاز</span>
        <span className={cn("num font-bold", a.bias >= 0 ? "text-bull" : "text-bear")}>{a.bias > 0 ? "+" : ""}{a.bias}</span>
      </div>
      <p className="mt-3 text-[0.7rem] leading-5 text-muted-foreground">
        وضعیت بازار: {a.regime.label}. در بازار رنج وزن پیوت‌ها بیشتر و وزن میانگین‌ها و روند کمتر می‌شود.
        {!a.hasVolume && " داده حجم برای این منبع موجود نیست و وزن آن بین بقیه بخش‌ها تقسیم شده است."}
      </p>
    </Panel>
  );
}

// ---------- MTF ----------
export function MtfCard({ report, onPick, active }: { report: AssetReport; onPick: (tf: Timeframe) => void; active: Timeframe }) {
  const toneClass = { bull: "border-bull/40 text-bull", bear: "border-bear/40 text-bear", caution: "border-caution/40 text-caution", neutral: "border-border text-foreground" }[report.mtf.advice.tone];
  return (
    <Panel title="تحلیل چندتایم‌فریمی" eyebrow="Multi-timeframe">
      <div className={cn("mb-4 rounded-lg border bg-muted/40 p-3 text-sm leading-7", toneClass)}>{report.mtf.advice.text}</div>
      <div className="overflow-hidden rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-start font-medium">تایم‌فریم</th>
              <th className="px-3 py-2 text-start font-medium">روند</th>
              <th className="px-3 py-2 text-start font-medium">سیگنال</th>
              <th className="px-3 py-2 text-end font-medium">قدرت</th>
            </tr>
          </thead>
          <tbody>
            {[...report.tfs].reverse().map((t) => (
              <tr
                key={t.tf}
                onClick={() => t.analysis && onPick(t.tf)}
                className={cn("cursor-pointer border-t border-border transition-colors hover:bg-accent/50", active === t.tf && "bg-accent/60")}
              >
                <td className="px-3 py-2">{TF_LABEL[t.tf]}</td>
                {t.analysis ? (
                  <>
                    <td className={cn("px-3 py-2", t.analysis.trendState === "up" ? "text-bull" : t.analysis.trendState === "down" ? "text-bear" : "text-neutral")}>
                      {TREND_FA[t.analysis.trendState]}
                    </td>
                    <td className={cn("px-3 py-2", dirText(t.analysis.direction))}>{DIR_FA[t.analysis.direction]}</td>
                    <td className="num px-3 py-2 text-end">{t.analysis.strength}</td>
                  </>
                ) : (
                  <td colSpan={3} className="px-3 py-2 text-xs text-bear">{t.error}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

// ---------- Indicators ----------
export function IndicatorsCard({ a, decimals }: { a: Analysis; decimals: number }) {
  const s = a.snapshot;
  const P = (v: number | null) => fmtPrice(v, decimals);
  const tone = (good: boolean | null) => (good == null ? undefined : good ? "text-bull" : "text-bear");
  const lv = a.levels;
  return (
    <Panel title="جزئیات اندیکاتورها" eyebrow="Technical engine">
      <Tabs defaultValue="ma" dir="rtl">
        <TabsList className="mb-3 flex h-auto w-full flex-wrap justify-start gap-1 bg-muted/60 p-1">
          <TabsTrigger value="ma" className="text-xs">میانگین‌ها</TabsTrigger>
          <TabsTrigger value="mom" className="text-xs">مومنتوم</TabsTrigger>
          <TabsTrigger value="lvl" className="text-xs">سطوح</TabsTrigger>
          <TabsTrigger value="trend" className="text-xs">روند و نوسان</TabsTrigger>
          <TabsTrigger value="vol" className="text-xs">حجم</TabsTrigger>
          <TabsTrigger value="pa" className="text-xs">پرایس اکشن</TabsTrigger>
        </TabsList>

        <TabsContent value="ma">
          {a.mas.map((m) => (
            <Row
              key={m.key}
              k={<span className="num">{m.label}</span>}
              v={<>{P(m.value)} <span className="text-xs opacity-70">{fmtPct(m.distPct)}</span></>}
              tone={m.value == null ? undefined : tone(a.price > m.value)}
            />
          ))}
          <p className="mt-2 text-[0.7rem] text-muted-foreground">درصد کنار هر عدد، فاصله قیمت فعلی از آن میانگین است.</p>
        </TabsContent>

        <TabsContent value="mom">
          <Row k="RSI 14" v={fmtNum(s.rsi)} tone={s.rsi == null ? undefined : s.rsi > 70 ? "text-caution" : s.rsi < 30 ? "text-caution" : tone(s.rsi > 50)} />
          <Row k="Stoch RSI (K / D)" v={`${fmtNum(s.stochK)} / ${fmtNum(s.stochD)}`} />
          <Row k="MACD" v={fmtNum(s.macd, decimals)} tone={s.macd == null ? undefined : tone(s.macd > 0)} />
          <Row k="خط سیگنال MACD" v={fmtNum(s.macdSignal, decimals)} />
          <Row k="هیستوگرام MACD" v={fmtNum(s.macdHist, decimals)} tone={s.macdHist == null ? undefined : tone(s.macdHist > 0)} />
          <Row k="CCI 20" v={fmtNum(s.cci)} />
          <Row k="Williams %R" v={fmtNum(s.willr)} />
          <Row k="ROC 12" v={fmtPct(s.roc)} tone={s.roc == null ? undefined : tone(s.roc > 0)} />
        </TabsContent>

        <TabsContent value="lvl">
          {lv ? (
            <div className="space-y-4">
              <p className="text-xs text-muted-foreground">مبنای پیوت‌ها: دوره {BASIS_LABEL[lv.basis]} قبل</p>
              <LevelGrid title="کاماریلا" entries={Object.entries(lv.camarilla)} price={a.price} P={P} />
              <LevelGrid title="پیوت استاندارد" entries={Object.entries(lv.standard)} price={a.price} P={P} />
              <LevelGrid title="فیبوناچی" entries={Object.entries(lv.fib)} price={a.price} P={P} />
              <LevelGrid title="وودی" entries={Object.entries(lv.woodie)} price={a.price} P={P} />
              <div>
                <h3 className="mb-1 text-xs font-semibold text-muted-foreground">سقف و کف دوره‌ها</h3>
                {lv.prevDay && <Row k="روز قبل" v={`${P(lv.prevDay.low)} — ${P(lv.prevDay.high)}`} />}
                {lv.prevWeek && <Row k="هفته قبل" v={`${P(lv.prevWeek.low)} — ${P(lv.prevWeek.high)}`} />}
                {lv.prevMonth && <Row k="ماه قبل" v={`${P(lv.prevMonth.low)} — ${P(lv.prevMonth.high)}`} />}
                {lv.weekly && <Row k="حمایت / مقاومت هفتگی" v={`${P(lv.weekly.S1)} — ${P(lv.weekly.R1)}`} />}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-bull/10 p-2.5">
                  <div className="text-muted-foreground">نزدیک‌ترین حمایت</div>
                  <div className="mt-1 font-semibold">{a.nearestSupport?.label ?? "—"}</div>
                  <div className="num text-bull">{P(a.nearestSupport?.price ?? null)}</div>
                </div>
                <div className="rounded-lg bg-bear/10 p-2.5">
                  <div className="text-muted-foreground">نزدیک‌ترین مقاومت</div>
                  <div className="mt-1 font-semibold">{a.nearestResistance?.label ?? "—"}</div>
                  <div className="num text-bear">{P(a.nearestResistance?.price ?? null)}</div>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">داده روزانه برای محاسبه سطوح در دسترس نیست.</p>
          )}
        </TabsContent>

        <TabsContent value="trend">
          <Row k="ADX 14" v={fmtNum(s.adx)} tone={s.adx == null ? undefined : s.adx >= 25 ? "text-primary" : undefined} />
          <Row k="+DI / −DI" v={`${fmtNum(s.pdi)} / ${fmtNum(s.mdi)}`} tone={s.pdi == null || s.mdi == null ? undefined : tone(s.pdi > s.mdi)} />
          <Row k="ATR 14" v={<>{P(s.atr)} <span className="text-xs opacity-70">{fmtNum(a.regime.atrPct, 2)}%</span></>} />
          <Row k="بولینگر (بالا / پایین)" v={`${P(s.bbUpper)} / ${P(s.bbLower)}`} />
          <Row k="کلتنر (بالا / پایین)" v={`${P(s.kcUpper)} / ${P(s.kcLower)}`} />
          <Row k="Supertrend" v={P(s.supertrend)} tone={s.supertrendDir == null ? undefined : tone(s.supertrendDir > 0)} />
          <Row k="Parabolic SAR" v={P(s.psar)} tone={s.psarDir == null ? undefined : tone(s.psarDir > 0)} />
          <Row k="ایچیموکو تنکان / کیجون" v={`${P(s.tenkan)} / ${P(s.kijun)}`} />
          <Row k="ابر ایچیموکو (A / B)" v={`${P(s.cloudA)} / ${P(s.cloudB)}`} />
          <Row k="وضعیت بازار" v={<span className="font-sans">{a.regime.label}</span>} />
        </TabsContent>

        <TabsContent value="vol">
          {a.hasVolume ? (
            <>
              <Row k="حجم آخرین کندل / میانگین ۲۰" v={`${fmtCompact(s.volume)} / ${fmtCompact(s.volumeAvg)}`} />
              <Row k="OBV نسبت به میانگین" v={s.obv != null && s.obvEma != null ? (s.obv > s.obvEma ? "بالاتر" : "پایین‌تر") : "—"} tone={s.obv == null || s.obvEma == null ? undefined : tone(s.obv > s.obvEma)} />
              <Row k="VWAP" v={P(s.vwap)} tone={s.vwap == null ? undefined : tone(a.price > s.vwap)} />
              <Row k="MFI 14" v={fmtNum(s.mfi)} />
              <Row k="Chaikin Money Flow" v={fmtNum(s.cmf, 3)} tone={s.cmf == null ? undefined : tone(s.cmf > 0)} />
              <Row k="دلتای حجم ۲۰ کندل" v={s.cvd20 == null ? "ناموجود" : fmtCompact(s.cvd20)} tone={s.cvd20 == null ? undefined : tone(s.cvd20 > 0)} />
            </>
          ) : (
            <p className="text-sm leading-7 text-muted-foreground">
              منبع داده اسپات طلا و نقره حجم متمرکز ندارد؛ اندیکاتورهای حجمی برای این دارایی محاسبه نمی‌شوند.
            </p>
          )}
          <p className="mt-2 text-[0.7rem] leading-5 text-muted-foreground">
            از روی حجم به‌تنهایی نمی‌توان ورود پول هوشمند یا فعالیت نهادهای بزرگ را قطعی تشخیص داد.
          </p>
        </TabsContent>

        <TabsContent value="pa">
          <Row k="ساختار بازار" v={<span className="font-sans">{a.structure.trend > 0 ? "صعودی" : a.structure.trend < 0 ? "نزولی" : "نامشخص"}</span>} tone={a.structure.trend === 0 ? undefined : tone(a.structure.trend > 0)} />
          <Row k="آخرین سقف / کف چرخشی" v={`${P(a.structure.lastSwingHigh)} / ${P(a.structure.lastSwingLow)}`} />
          <Row k="اوردر بلاک صعودی فعال" v={a.structure.bullOB ? `${P(a.structure.bullOB.bottom)} — ${P(a.structure.bullOB.top)}` : "—"} tone="text-bull" />
          <Row k="اوردر بلاک نزولی فعال" v={a.structure.bearOB ? `${P(a.structure.bearOB.bottom)} — ${P(a.structure.bearOB.top)}` : "—"} tone="text-bear" />
          <Row k="FVG های پرنشده" v={a.structure.fvgs.length} />
          <Row k="الگوی کندلی" v={<span className="font-sans">{a.structure.pattern?.name ?? "—"}</span>} />
          <div className="mt-3">
            <h3 className="mb-1 text-xs font-semibold text-muted-foreground">رویدادهای اخیر ساختار</h3>
            <div className="flex flex-wrap gap-1.5">
              {a.structure.events.slice(-6).reverse().map((e) => (
                <span key={`${e.i}-${e.type}`} className={cn("num rounded-md px-2 py-1 text-[0.7rem]", e.dir > 0 ? "bg-bull/12 text-bull" : "bg-bear/12 text-bear")}>
                  {e.type} {e.dir > 0 ? "↑" : "↓"} {P(e.level)}
                </span>
              ))}
            </div>
          </div>
          {a.structure.divergences.length > 0 && (
            <div className="mt-3 space-y-1">
              {a.structure.divergences.map((d) => (
                <div key={`${d.osc}-${d.kind}-${d.dir}`} className={cn("text-sm", d.dir > 0 ? "text-bull" : "text-bear")}>
                  واگرایی {d.kind === "regular" ? "معمولی" : "مخفی"} {d.dir > 0 ? "مثبت" : "منفی"} {d.osc}
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </Panel>
  );
}

function LevelGrid({ title, entries, price, P }: { title: string; entries: [string, number][]; price: number; P: (v: number | null) => string }) {
  const sorted = [...entries].sort((x, y) => y[1] - x[1]);
  return (
    <div>
      <h3 className="mb-1.5 text-xs font-semibold text-muted-foreground">{title}</h3>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {sorted.map(([k, v]) => (
          <div key={k} className={cn("flex items-center justify-between rounded-md px-2 py-1.5 text-xs", v > price ? "bg-bear/10" : "bg-bull/10")}>
            <span className="num text-muted-foreground">{k}</span>
            <span className="num">{P(v)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Risk calculator ----------
export function RiskCalculator({ a, decimals, unit, settings, onChange }: { a: Analysis; decimals: number; unit: string; settings: RiskSettings; onChange: (settings: RiskSettings) => void }) {
  const { capital, riskPct, entry, stop } = settings;
  const update = (key: keyof RiskSettings, value: string) => onChange({ ...settings, [key]: value });
  const e = Number(entry || a.plan?.entry || a.price);
  const sl = Number(stop || a.plan?.stop || a.price - (a.snapshot.atr ?? 0) * 1.5);
  const res = useMemo(() => {
    const cap = Number(capital);
    const rp = Number(riskPct);
    const perUnit = Math.abs(e - sl);
    if (![cap, rp, e, sl, perUnit].every(Number.isFinite) || cap <= 0 || rp <= 0 || e <= 0 || sl <= 0 || perUnit <= 0) return null;
    const riskAmount = (cap * rp) / 100;
    const qty = riskAmount / perUnit;
    return { riskAmount, qty, notional: qty * e, leverage: (qty * e) / cap };
  }, [capital, riskPct, e, sl]);
  return (
    <Panel title="مدیریت ریسک" eyebrow="Position sizing">
      <div className="grid grid-cols-2 gap-3">
        <Field label="سرمایه (دلار)" value={capital} onChange={value => update('capital', value)} />
        <Field label="ریسک هر معامله (٪)" value={riskPct} onChange={value => update('riskPct', value)} />
        <Field label="قیمت ورود" value={entry} onChange={value => update('entry', value)} placeholder={fmtPrice(e, decimals)} />
        <Field label="حد ضرر" value={stop} onChange={value => update('stop', value)} placeholder={fmtPrice(sl, decimals)} />
      </div>
      <p className={cn('mt-3 text-xs leading-6', riskConfirmation(a.plan, settings).status === 'fail' ? 'text-bear' : 'text-muted-foreground')}>حداکثر ریسک مجاز چک‌لیست: ۱٪ سرمایه؛ {riskConfirmation(a.plan, settings).notes[0]}</p>
      {res && (
        <div className="mt-4 rounded-lg bg-muted/60 p-3">
          <Row k="مبلغ در معرض ریسک" v={`$${fmtPrice(res.riskAmount, 2)}`} />
          <Row k={`حجم معامله (${unit})`} v={fmtNum(res.qty, res.qty < 1 ? 4 : 2)} tone="text-primary" />
          <Row k="ارزش معامله" v={`$${fmtPrice(res.notional, 0)}`} />
          <Row k="اهرم موردنیاز" v={`${fmtNum(res.leverage, 2)}x`} tone={res.leverage > 10 ? "text-bear" : undefined} />
        </div>
      )}
    </Panel>
  );
}

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Input aria-label={label} inputMode="decimal" dir="ltr" className="num bg-background" value={value} placeholder={placeholder} onChange={(ev) => onChange(ev.target.value.replace(/,/g, ""))} />
    </div>
  );
}
