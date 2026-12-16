const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-27" -> "27 Dec 2026" */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export const pct = (p: number) => `${Math.round(p * 100)}%`;

export type Verdict = { label: string; tone: "good" | "warning" | "critical"; hint: string };

/** Plain-language reading of a probability. Thresholds match how people decide whether to book a backup. */
export function verdict(p: number): Verdict {
  if (p >= 0.7) return { label: "Likely to confirm", tone: "good", hint: "Good chance. You can probably keep this ticket." };
  if (p >= 0.4) return { label: "Could go either way", tone: "warning", hint: "Consider a backup option, and track this ticket for changes." };
  return { label: "Unlikely to confirm", tone: "critical", hint: "Look for another train, class or date as a backup." };
}

/** Today in India (IST), as YYYY-MM-DD, for the date picker's minimum. */
export function todayIST(now = new Date()): string {
  return new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}
