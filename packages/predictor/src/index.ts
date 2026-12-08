import type { PredictRequest, PredictResponse } from "@wl/shared";

export const MODEL_VERSION = "rules-v1";

type WlType = PredictRequest["wlType"];

/** Starting log-odds per waitlist type (hand-tuned; replaced by ML once outcomes exist). */
const TYPE_BASE: Record<WlType, number> = { GNWL: 2.2, RLWL: 1.4, PQWL: 0.6, TQWL: 0.0, RAC: 3.5 };
const TYPE_NAME: Record<WlType, string> = {
  GNWL: "General waitlist (GNWL)",
  RLWL: "Remote location waitlist (RLWL)",
  PQWL: "Pooled quota waitlist (PQWL)",
  TQWL: "Tatkal waitlist (TQWL)",
  RAC: "RAC (you can board)",
};
const CLASS_ADJ: Record<string, number> = {
  SL: 0.3, "3E": 0.1, "3A": 0, "2A": -0.2, "1A": -0.5, CC: 0, EC: -0.3, "2S": 0.2,
};

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const round = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;

export function daysBetween(travelDate: string, now: Date): number {
  const [y, m, d] = travelDate.split("-").map(Number) as [number, number, number];
  const travel = Date.UTC(y, m - 1, d);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.max(0, Math.round((travel - today) / 86_400_000));
}

/** Peak-demand windows (month*100+day). */
const PEAKS: { from: number; to: number; label: string }[] = [
  { from: 1220, to: 1231, label: "winter holidays" },
  { from: 101, to: 105, label: "winter holidays" },
  { from: 1015, to: 1115, label: "Diwali/Chhath season" },
  { from: 301, to: 325, label: "Holi season" },
  { from: 515, to: 620, label: "summer vacation" },
];

export function peakSeason(travelDate: string): string | null {
  const [, m, d] = travelDate.split("-").map(Number) as [number, number, number];
  const md = m * 100 + d;
  return PEAKS.find((p) => md >= p.from && md <= p.to)?.label ?? null;
}

interface Factor {
  label: string;
  logit: number;
}

export function predict(req: PredictRequest, now: Date = new Date()): PredictResponse {
  const days = daysBetween(req.travelDate, now);
  const season = peakSeason(req.travelDate);

  const factors: Factor[] = [
    { label: TYPE_NAME[req.wlType], logit: TYPE_BASE[req.wlType] - TYPE_BASE.GNWL },
    { label: `WL position ${req.wlPosition}`, logit: -0.55 * Math.log(req.wlPosition) },
    { label: `${days} day${days === 1 ? "" : "s"} left to travel`, logit: 0.25 * Math.log(1 + days) - 0.6 },
    { label: `${req.travelClass} class`, logit: CLASS_ADJ[req.travelClass] ?? 0 },
    { label: `${req.passengers} passenger${req.passengers === 1 ? "" : "s"} on the ticket`, logit: -0.25 * (req.passengers - 1) },
  ];
  if (season) factors.push({ label: `Peak travel: ${season}`, logit: -0.6 });

  const total = TYPE_BASE.GNWL + factors.reduce((s, f) => s + f.logit, 0);
  const p = Math.min(0.98, Math.max(0.02, sigmoid(total)));

  const reasons = factors
    .map((f) => ({ label: f.label, impact: round((sigmoid(total) - sigmoid(total - f.logit)) * 100, 1) }))
    .filter((r) => Math.abs(r.impact) >= 0.5)
    .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact))
    .slice(0, 3);

  const half = 0.15; // rules model: wide, honest uncertainty
  return {
    probability: round(p),
    range: [round(Math.max(0, p - half)), round(Math.min(1, p + half))],
    reasons,
    modelVersion: MODEL_VERSION,
  };
}
