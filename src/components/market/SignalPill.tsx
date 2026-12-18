import { cva, type VariantProps } from "class-variance-authority";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

const pill = cva("inline-flex items-center gap-1 rounded-full border font-semibold whitespace-nowrap", {
  variants: {
    dir: {
      buy: "border-bull/40 bg-bull/12 text-bull",
      sell: "border-bear/40 bg-bear/12 text-bear",
      neutral: "border-neutral/30 bg-neutral/10 text-neutral",
    },
    size: { sm: "px-2 py-0.5 text-[0.7rem]", md: "px-3 py-1 text-xs", lg: "px-4 py-1.5 text-sm" },
  },
  defaultVariants: { dir: "neutral", size: "md" },
});

type Dir = "buy" | "sell" | "neutral";

export function SignalPill({
  dir,
  size,
  label,
  className,
}: { dir: Dir; label: string; className?: string } & Omit<VariantProps<typeof pill>, "dir">) {
  const Icon = dir === "buy" ? ArrowUpRight : dir === "sell" ? ArrowDownRight : Minus;
  return (
    <span className={cn(pill({ dir, size }), className)}>
      <Icon className="size-3.5" />
      {label}
    </span>
  );
}

export const dirText = (d: string | null | undefined) =>
  d === "buy" ? "text-bull" : d === "sell" ? "text-bear" : "text-neutral";
export const dirBg = (d: string | null | undefined) => (d === "buy" ? "bg-bull" : d === "sell" ? "bg-bear" : "bg-neutral");
