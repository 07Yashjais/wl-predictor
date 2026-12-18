import type { OutcomeResult } from "@wl/db";

/** How a ticket turned out, as told by the user. One letter each so it fits in Telegram callback data (max 64 bytes). */
export const FEEDBACK_CODES: Record<string, OutcomeResult> = { C: "CONFIRMED", R: "RAC", W: "WAITLISTED", X: "CANCELLED" };

export const FEEDBACK_LABELS: Record<OutcomeResult, string> = {
  CONFIRMED: "✅ Confirmed",
  RAC: "🟡 Got RAC",
  WAITLISTED: "⏳ Stayed waitlisted",
  CANCELLED: "❌ Cancelled",
};

export const feedbackCallback = (trackId: string, result: OutcomeResult) => {
  const code = Object.entries(FEEDBACK_CODES).find(([, r]) => r === result)![0];
  return `fb:${trackId}:${code}`;
};

/** Reads "fb:<trackId>:<code>" back, or null if it isn't one. */
export function parseFeedbackCallback(data: string): { trackId: string; result: OutcomeResult } | null {
  const m = /^fb:([A-Za-z0-9]{1,40}):([A-Z])$/.exec(data);
  const result = m && FEEDBACK_CODES[m[2]];
  return m && result ? { trackId: m[1], result } : null;
}
