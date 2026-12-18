import { CheckCircle2, XCircle, Clock3, Eye } from 'lucide-react';
import type { AssetReport } from '@/lib/market/report';
import type { FlowResult } from '@/lib/flow/engine';
import { TF_LABEL, type Timeframe } from '@/lib/ta/types';
import type { Analysis } from '@/lib/ta/signal';
import { assetConfirmation, cleanVerdict, cycleConfirmation, effectiveEntry, marketSelection, riskConfirmation, type RiskSettings, type StepStatus } from '@/lib/market/clean-signal';

const STATES = {
  pass: { label: 'تأیید', tone: 'text-bull', icon: CheckCircle2 },
  fail: { label: 'رد', tone: 'text-bear', icon: XCircle },
  watch: { label: 'زیر نظر', tone: 'text-caution', icon: Eye },
  missing: { label: 'در انتظار داده', tone: 'text-muted-foreground', icon: Clock3 },
} satisfies Record<StepStatus, { label: string; tone: string; icon: typeof CheckCircle2 }>;
const VERDICT = { pass: 'چهار شرط تأیید شد؛ تضمین سود نیست', fail: 'سیگنال تمیز تأیید نشد', watch: 'فقط زیر نظر؛ تأیید ورود ندارد', missing: 'تأیید کامل ممکن نیست؛ داده یا سرمایه ناقص است' };

export function CleanSignalChecklist({ report, tf, flow, risk }: { report: AssetReport; tf: Timeframe; flow: FlowResult | null; risk: RiskSettings }) {
  const analyses: Partial<Record<Timeframe, Analysis>> = {};
  for (const row of report.tfs) if (row.analysis) analyses[row.tf] = row.analysis;
  const current = analyses[tf] ?? null;
  const m = flow?.tf === tf ? flow.markets.find(x => x.asset.id === report.asset.id) ?? null : null;
  const plan = current?.plan ?? null;
  const steps = [marketSelection(report.asset.id, m, flow?.pairs ?? []), cycleConfirmation(m), assetConfirmation(analyses, current, effectiveEntry(plan, risk)), riskConfirmation(plan, risk)];
  const verdict = cleanVerdict(steps);
  const passed = steps.filter(s => s.status === 'pass').length;
  return <section aria-label="چک‌لیست سیگنال تمیز" className="mb-6 border-y border-primary/30 bg-background/70 py-5">
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-lg font-bold text-primary">چک‌لیست «سیگنال تمیز»</h2><p className="mt-1 text-xs text-muted-foreground">چرخه {TF_LABEL[tf]} · هم‌جهتی روزانه، ۴ساعته و ۱ساعته · کندل‌های بسته‌شده · سناریوی خرید</p></div>
      <div className="text-sm"><bdi dir="ltr" className="font-bold">{passed.toLocaleString('fa-IR')} / ۴</bdi><p role="status" className={`mt-1 text-xs ${STATES[verdict].tone}`}>{VERDICT[verdict]}</p></div>
    </header>
    <ol className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
      {steps.map((step, i) => { const state = STATES[step.status]; const Icon = state.icon;
        return <li key={step.title} className="min-w-0 border-t border-border pt-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold">{(i + 1).toLocaleString('fa-IR')}. {step.title}</h3><span className={`inline-flex items-center gap-1 text-xs ${state.tone}`}><Icon className="size-3.5"/>{state.label}</span></div>
          <ul className="space-y-1 text-xs leading-6 text-muted-foreground">{step.notes.map(note => <li className="break-words" key={note}>{note}</li>)}</ul>
        </li>;
      })}
    </ol>
    <p className="mt-4 text-xs leading-6 text-muted-foreground">قدرت چرخه و امتیاز فرصت احتمال سود نیستند. وضعیت ریسک از ورودی‌های مدیریت ریسک و برنامه همان تایم‌فریم محاسبه می‌شود؛ معاملات واقعی بررسی نمی‌شوند.</p>
  </section>;
}