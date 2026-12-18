import { createFileRoute } from '@tanstack/react-router';
import { FlowDashboard } from '@/components/flow/FlowDashboard';
import { validateTfSearch } from '@/components/flow/FlowParts';
export const Route = createFileRoute('/')({
  validateSearch: validateTfSearch,
  head: () => ({ meta: [
    { title: 'تریدینگ کلاب — هوشمندی چرخه و قدرت بازارها' },
    { name: 'description', content: 'نمای کلی قدرت نسبی، چرخه بازار، نشانه‌های حجم و فرصت‌های پژوهشی بازارهای جهانی در تریدینگ کلاب.' },
    { property: 'og:title', content: 'تریدینگ کلاب — نمای کلی بازار' },
    { property: 'og:description', content: 'رادار چرخه بازار، قدرت نسبی و شرایط نقدینگی با تحلیل چندتایم‌فریمی.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: Overview,
});
function Overview() { const { tf } = Route.useSearch(); return <FlowDashboard tf={tf ?? '1d'} mode="overview"/>; }
