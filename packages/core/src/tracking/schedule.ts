import { daysBetween } from "@wl/predictor";

/**
 * Smart polling to save paid API calls:
 *  - more than 15 days before travel: once a day
 *  - 3 to 15 days before: every 6 hours
 *  - the last 2 days: every 2 hours
 */
export function pollIntervalHours(daysToTravel: number): number {
  if (daysToTravel > 15) return 24;
  if (daysToTravel >= 3) return 6;
  return 2;
}

/** When to check next, or null when there is nothing left to watch (chart prepared or travel date passed). */
export function computeNextPoll(now: Date, travelDate: string, chartPrepared: boolean): Date | null {
  if (chartPrepared || isPastTravel(now, travelDate)) return null;
  const hours = pollIntervalHours(daysBetween(travelDate, now));
  return new Date(now.getTime() + hours * 3_600_000);
}

export function isPastTravel(now: Date, travelDate: string): boolean {
  const today = now.toISOString().slice(0, 10);
  return travelDate < today;
}
