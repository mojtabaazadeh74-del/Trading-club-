import { cn } from "@/lib/utils";

/** Semicircle gauge for a bias in −100..100 (left = sell, right = buy). */
export function StrengthGauge({ bias, size = 180, className }: { bias: number; size?: number; className?: string }) {
  const r = 80;
  const cx = 100;
  const cy = 95;
  const angle = Math.PI * (1 - (bias + 100) / 200); // pi (sell) -> 0 (buy)
  const x = cx + r * Math.cos(angle);
  const y = cy - r * Math.sin(angle);
  const tone = bias >= 35 ? "text-bull" : bias <= -35 ? "text-bear" : "text-neutral";
  const arc = (from: number, to: number) => {
    const a0 = Math.PI * (1 - from);
    const a1 = Math.PI * (1 - to);
    return `M ${cx + r * Math.cos(a0)} ${cy - r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${cx + r * Math.cos(a1)} ${cy - r * Math.sin(a1)}`;
  };
  return (
    <svg viewBox="0 0 200 110" width={size} className={cn("overflow-visible", className)} direction="ltr">
      <path d={arc(0, 0.325)} className="stroke-bear" strokeWidth="10" fill="none" strokeLinecap="round" opacity="0.8" />
      <path d={arc(0.335, 0.665)} className="stroke-muted" strokeWidth="10" fill="none" />
      <path d={arc(0.675, 1)} className="stroke-bull" strokeWidth="10" fill="none" strokeLinecap="round" opacity="0.8" />
      <line x1={cx} y1={cy} x2={x} y2={y} className={cn("stroke-current", tone)} strokeWidth="3" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="6" className={cn("fill-current", tone)} />
      <text x="14" y="108" className="fill-muted-foreground" fontSize="9" fontFamily="var(--font-mono)">SELL</text>
      <text x="164" y="108" className="fill-muted-foreground" fontSize="9" fontFamily="var(--font-mono)">BUY</text>
    </svg>
  );
}

/** Horizontal centered bar for −100..100 */
export function BiasBar({ bias, className }: { bias: number; className?: string }) {
  const w = Math.min(Math.abs(bias), 100) / 2;
  return (
    <div className={cn("relative h-1.5 w-full overflow-hidden rounded-full bg-muted", className)} dir="ltr">
      <div className="absolute inset-y-0 left-1/2 w-px bg-border" />
      <div
        className={cn("absolute inset-y-0 rounded-full", bias >= 0 ? "bg-bull" : "bg-bear")}
        style={bias >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }}
      />
    </div>
  );
}
