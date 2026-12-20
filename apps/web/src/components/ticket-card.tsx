"use client";

import { CalendarDaysIcon, TrainFrontIcon } from "lucide-react";
import { formatDate } from "@/lib/format";
import { T, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface TicketJourney {
  trainNumber: string;
  trainName: string;
  travelDate: string;
  from: string;
  to: string;
  travelClass: string;
  quota: string;
  chartPrepared?: boolean;
}

/**
 * A railway-ticket shaped card: a deep-blue header with the route, a perforated divider, then the content.
 * The header colours are fixed (not theme tokens) so it reads as a ticket in light and dark mode alike.
 */
export function TicketCard({ journey: j, children, className }: { journey: TicketJourney; children: React.ReactNode; className?: string }) {
  const t = useT();
  return (
    <article className={cn("animate-fade-up overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-foreground/10", className)}>
      <header className="bg-gradient-to-br from-[oklch(0.44_0.17_262)] to-[oklch(0.3_0.12_265)] p-5 text-white">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[0.7rem] font-medium uppercase tracking-wider text-white/70"><T>Train</T></p>
            <h2 className="truncate text-lg font-semibold leading-snug">
              <span className="tabular-nums">{j.trainNumber}</span> {j.trainName}
            </h2>
          </div>
          <p className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">
            <CalendarDaysIcon className="size-3.5" aria-hidden /> {formatDate(j.travelDate)}
          </p>
        </div>

        <div className="mt-5 flex items-center gap-3" aria-label={`From ${j.from} to ${j.to}`}>
          <p className="text-3xl font-semibold tracking-tight">{j.from}</p>
          <div className="relative flex-1 border-t-2 border-dashed border-white/40" aria-hidden>
            <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[oklch(0.37_0.15_264)] p-1.5 ring-2 ring-white/30">
              <TrainFrontIcon className="size-4" />
            </span>
          </div>
          <p className="text-3xl font-semibold tracking-tight">{j.to}</p>
        </div>

        <ul className="mt-4 flex flex-wrap gap-2 text-xs font-medium">
          <li className="rounded-full bg-white/15 px-2.5 py-1">{t(`Class ${j.travelClass}`)}</li>
          <li className="rounded-full bg-white/15 px-2.5 py-1">{t(`${j.quota} quota`)}</li>
          {j.chartPrepared != null && (
            <li className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1">
              <span className={cn("size-1.5 rounded-full", j.chartPrepared ? "bg-emerald-300" : "bg-amber-300")} aria-hidden />
              {t(j.chartPrepared ? "Chart prepared: final" : "Chart not prepared yet")}
            </li>
          )}
        </ul>
      </header>

      {/* Perforation: dashed line with a notch cut out on each side. */}
      <div className="relative h-0" aria-hidden>
        <span className="absolute -left-2.5 -top-2.5 size-5 rounded-full bg-background ring-1 ring-foreground/10 [clip-path:inset(0_0_0_50%)]" />
        <span className="absolute -right-2.5 -top-2.5 size-5 rounded-full bg-background ring-1 ring-foreground/10 [clip-path:inset(0_50%_0_0)]" />
        <div className="mx-5 border-t-2 border-dashed border-border" />
      </div>

      <div className="space-y-6 p-5">{children}</div>
    </article>
  );
}
