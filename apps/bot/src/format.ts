import type { PnrStatus } from "@wl/core";
import type { PredictResponse } from "@wl/shared";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-27" -> "27 Dec 2026" */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export const trainLabel = (j: { trainNumber: string; trainName: string | null }) =>
  `${j.trainNumber} ${j.trainName ?? ""}`.trim();

export const pct = (p: number) => `${Math.round(p * 100)}%`;

export function journeyLine(j: { trainNumber: string; trainName: string | null }) {
  return `🚆 ${trainLabel(j)}`;
}

export interface PassengerPrediction {
  serial: number;
  currentStatus: string;
  prediction: PredictResponse | null;
}

/** Reply to a PNR check: journey, each passenger's status and odds, and why. */
export function formatPnrReply(status: PnrStatus, passengers: PassengerPrediction[]): string {
  const lines = [
    journeyLine(status),
    `${formatDate(status.travelDate)} · ${status.from} → ${status.to} · ${status.travelClass} · ${status.quota}`,
    status.chartPrepared ? "📋 Chart prepared: this status is final" : "Chart not prepared yet",
    "",
  ];

  for (const p of passengers) {
    if (p.prediction) {
      const [lo, hi] = p.prediction.range;
      lines.push(`Passenger ${p.serial}: ${p.currentStatus} → ${pct(p.prediction.probability)} chance (${pct(lo)}–${pct(hi)})`);
    } else {
      lines.push(`Passenger ${p.serial}: ${p.currentStatus}${p.currentStatus.startsWith("CNF") ? " ✅" : ""}`);
    }
  }

  // Passengers on one PNR share the same factors, so explain the first prediction only.
  const explained = passengers.find((p) => p.prediction)?.prediction;
  if (explained && explained.reasons.length) {
    lines.push("", "Why:");
    for (const r of explained.reasons) lines.push(`• ${r.label} (${r.impact > 0 ? "+" : ""}${r.impact} pts)`);
    lines.push("", "This is an estimate, not a guarantee.");
  }
  return lines.join("\n");
}

export interface TrackSummary {
  trainNumber: string;
  trainName: string | null;
  travelDate: Date;
  currentStatus: string | null;
  lastProbability: number | null;
}

export function formatTrackList(tracks: TrackSummary[]): string {
  if (tracks.length === 0) return "You aren't tracking any tickets. Send me a PNR to start.";
  const lines = ["Tickets you're tracking:", ""];
  tracks.forEach((t, i) => {
    const odds = t.lastProbability == null ? "" : ` · ${pct(t.lastProbability)} chance`;
    lines.push(`${i + 1}. ${trainLabel(t)} · ${formatDate(t.travelDate.toISOString().slice(0, 10))}`);
    lines.push(`   ${t.currentStatus ?? "status pending"}${odds}`);
  });
  lines.push("", "Stop one with /stop <number>, e.g. /stop 1");
  return lines.join("\n");
}

export const HELP = [
  "Send me a 10-digit PNR and I'll tell you the chance your waitlisted ticket gets confirmed.",
  "",
  "Commands:",
  "/track <PNR> – watch a ticket and alert me when it moves",
  "/mytracks – tickets you're tracking",
  "/stop <number> – stop tracking one",
  "/alerts on|off – turn Telegram alerts on or off",
  "To get alerts for tickets you track on the website, press “Connect Telegram” on its My trips page.",
  "/deletedata – delete everything I have stored about you",
  "/help – this message",
  "",
  "Your PNR is never stored in readable form, and passenger names are never saved.",
].join("\n");
