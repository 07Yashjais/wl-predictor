import type { Snapshot } from "./api";

export interface HistoryPoint {
  /** Check time in ms since epoch. */
  t: number;
  /** Waitlist position to plot. 0 once the ticket has left the waitlist (RAC or confirmed). */
  y: number;
  /** What the status was, e.g. "RLWL 12", "RAC 4", "Confirmed". */
  label: string;
  probability: number | null;
}

export function statusLabel(s: Pick<Snapshot, "statusKind" | "wlType" | "wlPosition">): string {
  switch (s.statusKind) {
    case "CNF":
      return "Confirmed";
    case "RAC":
      return s.wlPosition == null ? "RAC" : `RAC ${s.wlPosition}`;
    case "WL":
      return `${s.wlType && s.wlType !== "RAC" ? s.wlType : "WL"}${s.wlPosition == null ? "" : ` ${s.wlPosition}`}`;
    default:
      return "Other";
  }
}

/** Snapshots -> chart points, oldest first. WL checks without a position are skipped (nothing to plot). */
export function toPoints(snapshots: Snapshot[]): HistoryPoint[] {
  return snapshots
    .filter((s) => s.statusKind !== "OTHER" && !(s.statusKind === "WL" && s.wlPosition == null))
    .map((s) => ({
      t: Date.parse(s.checkedAt),
      y: s.statusKind === "WL" ? (s.wlPosition as number) : 0,
      label: statusLabel(s),
      probability: s.statusKind === "CNF" ? 1 : s.probability,
    }))
    .sort((a, b) => a.t - b.t);
}

/** Round axis ticks from 0 to at least `max`: steps of 1, 2, 5, 10, 20, 50... */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  // Positions are whole numbers, so never step by less than 1.
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag);
  const ticks: number[] = [];
  for (let v = 0; v < max + step; v += step) ticks.push(Math.round(v));
  return ticks;
}

const IST = "Asia/Kolkata";
const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: IST });
const timeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: IST });
const fullFmt = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: IST,
});

/** Axis label: the time if the whole chart spans under a day, else the date. */
export const axisTime = (t: number, spanMs: number) => (spanMs < 86_400_000 ? timeFmt : dayFmt).format(t);
/** Tooltip and table label, in IST. */
export const fullTime = (t: number) => fullFmt.format(t);
