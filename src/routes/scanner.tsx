import { createFileRoute } from '@tanstack/react-router';
import { FlowDashboard } from '@/components/flow/FlowDashboard';
import { validateTfSearch } from '@/components/flow/FlowParts';
export const Route = createFileRoute('/scanner')({
  validateSearch: validateTfSearch,
  head: () => ({ meta: [
    { title: 'رادار فرصت‌های آینده | تریدینگ کلاب' }, { name: 'description', content: 'اسکنر بازارهای فعال، در آستانه حرکت و بدون تأیید کافی با امتیاز فرصت جدا از امتیاز چرخه.' },
    { property: 'og:title', content: 'رادار فرصت‌های آینده | تریدینگ کلاب' }, { property: 'og:description', content: 'رتبه‌بندی فرصت‌های پژوهشی و نشانه‌های زودهنگام چرخه بازار.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }), component: Scanner,
});
function Scanner() { const { tf } = Route.useSearch(); return <FlowDashboard tf={tf ?? '1d'} mode="scanner"/>; }
