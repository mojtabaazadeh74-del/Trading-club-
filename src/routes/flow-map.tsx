import { createFileRoute } from '@tanstack/react-router';
import { FlowDashboard } from '@/components/flow/FlowDashboard';
import { validateTfSearch } from '@/components/flow/FlowParts';
export const Route = createFileRoute('/flow-map')({
  validateSearch: validateTfSearch,
  head: () => ({ meta: [
    { title: 'نقشه قدرت بازارها | تریدینگ کلاب' }, { name: 'description', content: 'مقایسه قدرت گروه‌های فلزات، ارزها، سهام، کریپتو، انرژی و اوراق با نشانه‌های نسبی چرخه بازار.' },
    { property: 'og:title', content: 'نقشه قدرت بازارها | تریدینگ کلاب' }, { property: 'og:description', content: 'تقویت و تضعیف نسبی گروه‌های بازار در تایم‌فریم‌های مختلف.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' },
  ] }), component: FlowMap,
});
function FlowMap() { const { tf } = Route.useSearch(); return <FlowDashboard tf={tf ?? '1d'} mode="map"/>; }
