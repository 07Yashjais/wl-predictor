import { createHash } from "node:crypto";

/** We never store raw PNRs, only a salted hash. */
export function hashPnr(pnr: string, salt = process.env.PNR_HASH_SALT ?? "dev-salt"): string {
  return createHash("sha256").update(`${salt}:${pnr}`).digest("hex");
}
