import type { FlowResult } from '@/lib/flow/engine';
import { MFIS_WEIGHTS, SCORE_LABEL, type ScoreKey } from '@/lib/flow/cycle';
import { faNum, Meter, PhaseBadge, SectionTitle, ScoreRing } from './FlowParts';
export function AssetFlow({ id, state }: { id: string; state: { result: FlowResult | null; loaded: number; total: number } }) {
  const { result, loaded, total } = state;
  const m = result?.markets.find(x=>x.asset.id===id);
  if (!m) return <section className="mb-5 border-y border-primary/20 py-4"><p className="text-sm text-muted-foreground">تحلیل چرخه: در انتظار داده کافی؛ {faNum(loaded)} از {faNum(total)} بازار دریافت شد.</p></section>;
  return <section className="mb-6 border-y border-primary/30 bg-background/70 py-5">
    <SectionTitle eyebrow="Asset Intelligence" title="هوشمندی چرخه بازار"><PhaseBadge phase={m.phase}/></SectionTitle>
    <div className="grid gap-5 lg:grid-cols-[1fr_240px]"><div><p className="text-sm leading-7">{m.narrative}</p><div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">{(Object.keys(MFIS_WEIGHTS) as ScoreKey[]).map(k=><div key={k}><div className="mb-1 flex justify-between text-xs"><span className="text-muted-foreground">{SCORE_LABEL[k]} · {MFIS_WEIGHTS[k]}٪</span><span>{faNum(m.scores[k])}</span></div><Meter value={m.scores[k]}/></div>)}</div></div><div className="flex items-center justify-center gap-4"><ScoreRing value={m.mfis} label="امتیاز چرخه"/><ScoreRing value={m.opportunity} label="امتیاز فرصت"/></div></div>
    <div className="mt-5 grid gap-4 md:grid-cols-2"><div><h3 className="mb-2 text-sm font-bold">شواهد فعلی</h3><ul className="space-y-1 text-xs leading-6 text-muted-foreground">{m.facts.map((x,k)=><li key={k}>{x.text}</li>)}</ul></div><div className="space-y-2 text-xs leading-6"><p className="text-bull"><strong>سناریوی صعودی: </strong>{m.scenarios.bull}</p><p className="text-bear"><strong>سناریوی نزولی: </strong>{m.scenarios.bear}</p><p className="text-caution"><strong>ابطال: </strong>{m.scenarios.invalidation}</p>{m.deriv&&<p className="text-muted-foreground">OKX · Funding: {faNum(m.deriv.funding==null?null:m.deriv.funding*100,4)}٪ · تغییر OI: {faNum(m.deriv.oiChange,1)}٪</p>}{m.cot&&<p className="text-muted-foreground">COT · موقعیت نسبی: {faNum(m.cot.index)} · تغییر ۴ هفته: {faNum(m.cot.change4w,1)}٪</p>}</div></div>
    {m.breakout&&<div className="mt-5 border-t border-border pt-4"><p className="text-sm font-bold text-caution">{m.breakout.verdict}</p><ul className="mt-2 grid gap-2 text-xs sm:grid-cols-2">{m.breakout.checks.map(c=><li key={c.label} className={c.status==='fail'?'text-bear':c.status==='pass'?'text-bull':'text-muted-foreground'}>{c.status==='pass'?'✓':c.status==='fail'?'×':'—'} {c.label}: {c.note}</li>)}</ul></div>}
    <p className="mt-4 text-xs leading-6 text-muted-foreground">F نشانه حجمی است، نه جریان واقعی ETF یا صرافی؛ L برآورد محدود است. امتیاز فرصت از امتیاز چرخه جداست و هیچ‌کدام احتمال خرید نیستند.</p>
  </section>;
}
