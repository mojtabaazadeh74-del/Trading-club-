// Smart real-time structure, pullback & macro-event alert rules (client-side localStorage).
export type AlertKind = "pullback" | "choch" | "sweep" | "signal" | "price-above" | "price-below";

export type AlertRule = {
  id: string;
  assetId: string;
  assetName: string;
  tf: string;
  kind: AlertKind;
  targetPrice?: number;
  enabled: boolean;
  createdAt: number;
  lastTriggeredAt?: number;
};

export type AlertHit = {
  id: string;
  ruleId: string;
  assetId: string;
  title: string;
  detail: string;
  time: number;
};

const RULES_KEY = "tc_smart_alerts_v1";
const HITS_KEY = "tc_smart_alert_hits_v1";

export function loadAlertRules(): AlertRule[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RULES_KEY);
    return raw ? (JSON.parse(raw) as AlertRule[]) : [];
  } catch {
    return [];
  }
}

export function saveAlertRules(rules: AlertRule[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RULES_KEY, JSON.stringify(rules.slice(0, 50)));
  } catch {
    // ignore storage quota
  }
}

export function loadAlertHits(): AlertHit[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HITS_KEY);
    return raw ? (JSON.parse(raw) as AlertHit[]) : [];
  } catch {
    return [];
  }
}

export function appendAlertHit(hit: AlertHit): AlertHit[] {
  const next = [hit, ...loadAlertHits().filter((h) => h.id !== hit.id)].slice(0, 30);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(HITS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export const ALERT_KIND_LABEL: Record<AlertKind, string> = {
  pullback: "ورود قیمت به محدوده پولبک",
  choch: "تغییر ساختار زودهنگام (CHoCH)",
  sweep: "جمع‌آوری نقدینگی (Liquidity Sweep)",
  signal: "صدور سیگنال خرید/فروش جدید",
  "price-above": "عبور قیمت به بالای سطح هدف",
  "price-below": "افت قیمت به زیر سطح هدف",
};
