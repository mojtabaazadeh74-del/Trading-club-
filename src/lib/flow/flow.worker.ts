import { computeFlow, type FlowInput } from './engine';
self.onmessage = (event: MessageEvent<{ id: number; input: FlowInput }>) => {
  try { self.postMessage({ id: event.data.id, result: computeFlow(event.data.input) }); }
  catch { self.postMessage({ id: event.data.id, error: 'محاسبه بازارها ناموفق بود' }); }
};
