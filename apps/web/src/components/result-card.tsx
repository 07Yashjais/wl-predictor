"use client";

import { CircleAlertIcon, CircleCheckIcon, CircleXIcon } from "lucide-react";
import type { PredictResponse } from "@/lib/api";
import { pct, verdict, type Verdict } from "@/lib/format";
import { ShareButton } from "./share-button";
import { ProbabilityRing } from "./probability-ring";
import { T, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const TONE_ICON: Record<Verdict["tone"], React.ReactNode> = {
  good: <CircleCheckIcon className="size-4 text-status-good" aria-hidden />,
  warning: <CircleAlertIcon className="size-4 text-status-warning" aria-hidden />,
  critical: <CircleXIcon className="size-4 text-status-critical" aria-hidden />,
};

/** The chance as a ring, a plain-language verdict, the likely range, and what drives it. */
export function PredictionResult({ prediction, title }: { prediction: PredictResponse; title?: string }) {
  const { probability, range, reasons } = prediction;
  const v = verdict(probability);
  const t = useT();

  return (
    <div className="space-y-6">
      {title && <p className="text-sm font-medium text-muted-foreground">{t(title)}</p>}

      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        <ProbabilityRing probability={probability} tone={v.tone} />
        <div className="space-y-2 text-center sm:text-left">
          <p
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold",
              v.tone === "good" && "bg-status-good/12 text-[color-mix(in_oklch,var(--status-good),black_35%)] dark:text-status-good",
              v.tone === "warning" && "bg-status-warning/18 text-[color-mix(in_oklch,var(--status-warning),black_55%)] dark:text-status-warning",
              v.tone === "critical" && "bg-status-critical/12 text-[color-mix(in_oklch,var(--status-critical),black_25%)] dark:text-status-critical",
            )}
          >
            {TONE_ICON[v.tone]}
            {t(v.label)}
          </p>
          <p className="max-w-sm text-sm text-muted-foreground">{t(v.hint)}</p>
        </div>
      </div>

      <RangeMeter probability={probability} range={range} />
      {reasons.length > 0 && <Reasons reasons={reasons} />}

      <div className="flex justify-end">
        <ShareButton text={`My waitlisted ticket has about a ${pct(probability)} chance of confirming (${v.label}). Check yours:`} />
      </div>

      <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
        {t("An estimate from past patterns, not a guarantee.")} Model {prediction.modelVersion}.
      </p>
    </div>
  );
}

function RangeMeter({ probability, range: [lo, hi] }: { probability: number; range: [number, number] }) {
  const t = useT();
  return (
    <div className="space-y-1.5">
      <div
        className="relative h-2 rounded-full bg-viz-up/15"
        role="img"
        aria-label={`Likely between ${pct(lo)} and ${pct(hi)}, best estimate ${pct(probability)}`}
      >
        <div
          className="absolute inset-y-0 rounded-full bg-viz-up/40"
          style={{ left: `${lo * 100}%`, width: `${(hi - lo) * 100}%` }}
        />
        <div
          className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-viz-up"
          style={{ left: `${probability * 100}%` }}
        />
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>0%</span>
        <span>
          {t(`Likely between ${pct(lo)} and ${pct(hi)}`)}
        </span>
        <span>100%</span>
      </div>
    </div>
  );
}

function Reasons({ reasons }: { reasons: PredictResponse["reasons"] }) {
  const t = useT();
  const max = Math.max(...reasons.map((r) => Math.abs(r.impact)), 1);
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium"><T>What's affecting your chance</T></p>
      <ul className="space-y-3">
        {reasons.map((r) => {
          const up = r.impact > 0;
          const width = `${(Math.abs(r.impact) / max) * 50}%`;
          const value = `${up ? "+" : "−"}${Math.round(Math.abs(r.impact))} ${t("pts")}`;
          return (
            <li key={r.label} className="space-y-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span>{t(r.label)}</span>
                <span className="shrink-0 text-muted-foreground">
                  {value} <span className="sr-only">{up ? "raises" : "lowers"} your chance</span>
                </span>
              </div>
              {/* Diverging bar: lowers to the left of the centre line, raises to the right. */}
              <div className="relative h-2" aria-hidden>
                <div className="absolute inset-y-[-2px] left-1/2 w-px bg-border" />
                <div
                  className={cn("absolute inset-y-0", up ? "left-1/2 rounded-r-sm bg-viz-up" : "right-1/2 rounded-l-sm bg-viz-down")}
                  style={{ width }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground"><T>Points show how much each factor moves your chance up or down.</T></p>
    </div>
  );
}
