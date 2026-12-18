import { buildCalendar } from "./engine";

self.onmessage = (ev: MessageEvent<{ from: number; to: number; now: number }>) => {
  const { from, to, now } = ev.data;
  try {
    (self as unknown as Worker).postMessage({ ok: true, data: buildCalendar(from, to, now) });
  } catch (e) {
    (self as unknown as Worker).postMessage({ ok: false, error: e instanceof Error ? e.message : String(e) });
  }
};
