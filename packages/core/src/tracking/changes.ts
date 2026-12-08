export type AlertKind = "ODDS_CHANGED" | "WL_MOVED" | "CONFIRMED" | "MOVED_TO_RAC" | "CHART_PREPARED";

export interface TicketState {
  kind: "CNF" | "RAC" | "WL" | "OTHER";
  position: number | null;
  probability: number | null;
  chartPrepared: boolean;
  rawStatus: string;
}

export interface DetectedChange {
  type: AlertKind;
  message: string;
}

const pct = (p: number) => `${Math.round(p * 100)}%`;
const label = (s: TicketState) =>
  s.kind === "WL" ? `WL ${s.position}` : s.kind === "RAC" ? `RAC ${s.position ?? ""}`.trim() : s.rawStatus;

/** Compares two observations of a ticket. The first observation (prev = null) never alerts. */
export function detectChanges(prev: TicketState | null, next: TicketState, thresholdPoints: number): DetectedChange[] {
  if (!prev) return [];
  const out: DetectedChange[] = [];

  if (next.kind === "CNF" && prev.kind !== "CNF") {
    out.push({ type: "CONFIRMED", message: `Your ticket is confirmed! (${next.rawStatus})` });
  } else if (next.kind === "RAC" && prev.kind === "WL") {
    out.push({ type: "MOVED_TO_RAC", message: `Moved from ${label(prev)} to ${label(next)}. You can board.` });
  } else if (next.kind === "WL" && prev.kind === "WL" && next.position !== prev.position) {
    out.push({ type: "WL_MOVED", message: `Waitlist moved from ${label(prev)} to ${label(next)}.` });
  }

  const confirmed = out.some((c) => c.type === "CONFIRMED");
  if (!confirmed && prev.probability !== null && next.probability !== null) {
    const delta = Math.abs(next.probability - prev.probability) * 100;
    if (delta >= thresholdPoints) {
      out.push({
        type: "ODDS_CHANGED",
        message: `Confirmation chance changed from ${pct(prev.probability)} to ${pct(next.probability)}.`,
      });
    }
  }

  if (next.chartPrepared && !prev.chartPrepared) {
    out.push({ type: "CHART_PREPARED", message: `Chart prepared. Final status: ${label(next)}.` });
  }
  return out;
}
