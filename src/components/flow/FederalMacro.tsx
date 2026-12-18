import { useQueries } from '@tanstack/react-query';
import { FED_SERIES } from '@/lib/flow/fred';
import { getFedSeries } from '@/lib/flow/fred.functions';
import { faNum } from './FlowParts';
export function FederalMacro(){
 const queries=useQueries({queries:FED_SERIES.map(s=>({queryKey:['fed-series',s.id],queryFn:()=>getFedSeries({data:{id:s.id}}),staleTime:3600000,retry:0}))});
 return <section className="mb-6 border-y border-primary/20 py-5"><header className="mb-4 flex flex-wrap justify-between gap-2"><h2 className="text-lg font-bold text-primary">نقدینگی و نرخ‌های آمریکا</h2><a href="https://fred.stlouisfed.org" target="_blank" rel="noreferrer" className="text-xs text-muted-foreground">منبع رسمی: FRED ↗</a></header><div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">{FED_SERIES.map((s,i)=>{const q=queries[i];const latest=q.data?.rows.at(-1);return <div key={s.id} className="border-r border-primary/25 pr-3"><p className="text-xs text-muted-foreground">{s.label}</p><p className="mt-2 text-lg font-bold">{latest?faNum(latest.value*s.scale,2):'—'} <span className="text-xs font-normal text-muted-foreground">{s.unit}</span></p><p className="mt-1 text-[0.7rem] text-muted-foreground">{latest?`تاریخ مشاهده: ${new Date(latest.time*1000).toLocaleDateString('fa-IR')}`:q.isPending?'در حال دریافت…':'داده ناموجود'}</p></div>})}</div><p className="mt-4 text-xs leading-6 text-muted-foreground">داده‌ها با تأخیر انتشار و قابل بازنگری‌اند؛ M2 فقط آمریکا است، نه نقدینگی جهانی. این شاخص‌ها مستقل از امتیاز فعلی نمایش داده می‌شوند.</p></section>;
}
