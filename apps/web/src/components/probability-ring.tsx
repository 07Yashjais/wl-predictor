"use client";

import { useT } from "@/lib/i18n";
import { pct, type Verdict } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONE_STROKE: Record<Verdict["tone"], string> = {
  good: "var(--status-good)",
  warning: "var(--status-warning)",
  critical: "var(--status-critical)",
};

/**
 * The chance as a ring that fills clockwise. The number in the middle carries the meaning;
 * the colour is a second cue and always comes with a written verdict next to it.
 */
export function ProbabilityRing({
  probability,
  tone,
  size = 132,
  className,
}: {
  probability: number;
  tone: Verdict["tone"];
  size?: number;
  className?: string;
}) {
  const t = useT();
  const stroke = 12;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const filled = Math.max(0, Math.min(1, probability)) * circumference;

  return (
    <div className={cn("relative shrink-0", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label={`${pct(probability)} chance of confirmation`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={TONE_STROKE[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          style={{ ["--ring-circumference" as string]: filled, animation: "ring-fill 0.9s cubic-bezier(0.22, 1, 0.36, 1) both" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-semibold leading-none tracking-tight tabular-nums">{pct(probability)}</span>
        <span className="mt-1 text-[0.7rem] font-medium uppercase tracking-wide text-muted-foreground">{t("chance")}</span>
      </div>
    </div>
  );
}
