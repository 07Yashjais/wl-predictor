import type { ParsedStatus } from "./types.js";

const WL_ALIASES: Record<string, "GNWL" | "RLWL" | "PQWL" | "TQWL"> = {
  GNWL: "GNWL", WL: "GNWL",
  RLWL: "RLWL", RSWL: "RLWL", RLGN: "RLWL",
  PQWL: "PQWL",
  TQWL: "TQWL", CKWL: "TQWL",
};

/**
 * Parses a current-status string such as "CNF/S4/42/MB", "RAC/12", "GNWL/37" or "WL/21".
 * `fallbackNumber` is used when the number is not inside the string (e.g. a separate berth-number field).
 * NOTE: WL string formats are inferred; verify against a real waitlisted PNR response.
 */
export function parseStatus(raw: string, fallbackNumber = 0): ParsedStatus {
  const m = /^\s*([A-Z]+)\b[\s/]*(\d+)?/i.exec(raw);
  if (!m) return { kind: "OTHER", raw };
  const word = m[1]!.toUpperCase();
  const num = m[2] ? Number(m[2]) : fallbackNumber > 0 ? fallbackNumber : null;

  if (word === "CNF") return { kind: "CNF" };
  if (word === "RAC") return { kind: "RAC", position: num };
  const wlType = WL_ALIASES[word];
  if (wlType && num) return { kind: "WL", wlType, position: num };
  return { kind: "OTHER", raw };
}
